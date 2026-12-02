import { randomUUID } from 'crypto';
import bcrypt from 'bcryptjs';
import { prisma } from '../../config/prisma';
import { signAccessToken, signRefreshToken, verifyRefreshToken, verifyRefreshTokenForLogout } from '../../middlewares/auth.middleware';
import { AppError, UnauthorizedError, ForbiddenError } from '../../shared/errors';
import { Role } from '../../shared/constants';
import { LoginDto, RefreshDto } from './auth.dto';

function createRefreshSession(user: { id: string; email: string; role: string }) {
  const id = randomUUID();
  const payload = { id: user.id, email: user.email, role: user.role as Role };
  const refreshToken = signRefreshToken(payload, id);
  const decoded = verifyRefreshToken(refreshToken);
  if (typeof decoded.exp !== 'number') throw new AppError('No se pudo emitir el refresh token', 500, 'TOKEN_ISSUE_ERROR');

  return {
    refreshToken,
    session: {
      id,
      userId: user.id,
      expiresAt: new Date(decoded.exp * 1000),
    },
  };
}

export class AuthService {
  async login(dto: LoginDto) {
    const user = await prisma.user.findUnique({ where: { email: dto.email } });
    if (!user || !user.isActive) throw new UnauthorizedError('Credenciales inválidas');
    const ok = await bcrypt.compare(dto.password, user.passwordHash);
    if (!ok) throw new UnauthorizedError('Credenciales inválidas');

    const payload = { id: user.id, email: user.email, role: user.role as Role };
    const token = signAccessToken(payload);
    const refresh = createRefreshSession(user);
    const now = new Date();
    await prisma.$transaction(async (tx) => {
      await tx.user.update({ where: { id: user.id }, data: { lastLoginAt: now } });
      await tx.refreshSession.deleteMany({
        where: { userId: user.id, OR: [{ expiresAt: { lte: now } }, { revokedAt: { not: null } }] },
      });
      await tx.refreshSession.create({ data: refresh.session });
    });

    return {
      token,
      refreshToken: refresh.refreshToken,
      user: { id: user.id, email: user.email, fullName: user.fullName, role: user.role },
    };
  }

  async refresh(dto: RefreshDto) {
    let decoded;
    try {
      decoded = verifyRefreshToken(dto.refreshToken);
    } catch {
      throw new UnauthorizedError('Refresh token inválido o expirado');
    }
    if (decoded.type !== 'refresh' || typeof decoded.jti !== 'string') {
      throw new UnauthorizedError('Refresh token inválido o expirado');
    }

    const user = await prisma.user.findUnique({ where: { id: String(decoded.sub) } });
    if (!user || !user.isActive) throw new ForbiddenError('Usuario inactivo o inexistente');

    const payload = { id: user.id, email: user.email, role: user.role as Role };
    const token = signAccessToken(payload);
    const nextRefresh = createRefreshSession(user);
    const now = new Date();

    await prisma.$transaction(async (tx) => {
      const consumed = await tx.refreshSession.updateMany({
        where: {
          id: decoded.jti,
          userId: user.id,
          revokedAt: null,
          expiresAt: { gt: now },
        },
        data: { revokedAt: now },
      });
      if (consumed.count !== 1) throw new UnauthorizedError('Refresh token ya utilizado o revocado');

      await tx.refreshSession.create({ data: nextRefresh.session });
      await tx.refreshSession.deleteMany({
        where: { userId: user.id, OR: [{ expiresAt: { lte: now } }, { revokedAt: { not: null } }] },
      });
    });

    return {
      token,
      refreshToken: nextRefresh.refreshToken,
      user: { id: user.id, email: user.email, fullName: user.fullName, role: user.role },
    };
  }

  async logout(dto: RefreshDto) {
    let decoded;
    try {
      decoded = verifyRefreshTokenForLogout(dto.refreshToken);
    } catch {
      throw new UnauthorizedError('Refresh token inválido');
    }
    if (decoded.type !== 'refresh' || typeof decoded.jti !== 'string') {
      throw new UnauthorizedError('Refresh token inválido');
    }

    await prisma.refreshSession.updateMany({
      where: { id: decoded.jti, userId: String(decoded.sub), revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  async me(userId: string) {
    const user = await prisma.user.findUnique({ where: { id: userId }, select: { id: true, email: true, fullName: true, role: true, isActive: true } });
    if (!user || !user.isActive) throw new UnauthorizedError('Usuario no autorizado');
    return user;
  }
}
