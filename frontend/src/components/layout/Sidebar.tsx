import { NavLink, Link } from 'react-router-dom';
import { ArrowRight, ClipboardCheck, LayoutDashboard, Search, Settings, type LucideIcon } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { ROLE_LABELS, initials } from '../../lib/format';

interface SidebarLink {
  to: string;
  label: string;
  roles: Array<'DEPOSITANTE' | 'REVISOR' | 'ADMIN'>;
  icon: LucideIcon;
  end?: boolean;
}

const links: SidebarLink[] = [
  { to: '/dashboard',        label: 'Mis depósitos',      roles: ['DEPOSITANTE'],                     icon: LayoutDashboard, end: true },
  { to: '/dashboard/review', label: 'Bandeja de revisión', roles: ['REVISOR', 'ADMIN'],                icon: ClipboardCheck },
  { to: '/dashboard/admin',  label: 'Administración',      roles: ['ADMIN'],                           icon: Settings },
];

export default function Sidebar() {
  const { user } = useAuth();
  return (
    <aside className="w-full shrink-0 md:sticky md:top-24 md:w-72 md:self-start">
      <div className="dashboard-aside relative overflow-hidden border-white/10 bg-gradient-to-br from-[#64141A] via-[#3D0F10] to-[#25090B] shadow-[0_24px_60px_-28px_rgba(37,9,11,.8)]">
        <div className="pointer-events-none absolute inset-x-10 top-0 h-px bg-gradient-to-r from-transparent via-gold-300/70 to-transparent" aria-hidden="true" />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 hidden h-64 bg-[url('/unior-campus.webp')] bg-cover bg-center opacity-25 md:block" aria-hidden="true" />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 hidden h-64 bg-gradient-to-t from-[#8A1424] via-[#4A1214]/85 to-transparent md:block" aria-hidden="true" />
        <div className="relative z-10">
        <Link
          to="/"
          aria-label="Ir al inicio del Repositorio Institucional UNIOR"
          className="group mb-4 flex min-h-12 items-center rounded-xl px-1 py-1 focus-visible:ring-gold-300 focus-visible:ring-offset-[#3d0f10]"
        >
          <img
            src="/unior-logo-light.png"
            alt="Universidad Privada de Oruro"
            width={400}
            height={177}
            className="h-11 w-auto max-w-[190px] object-contain object-left transition-opacity group-hover:opacity-85"
          />
          <ArrowRight className="ml-auto h-4 w-4 shrink-0 text-white/40 transition-all group-hover:translate-x-0.5 group-hover:text-gold-200" aria-hidden="true" />
        </Link>

        <div className="relative overflow-hidden rounded-2xl border border-white/10 bg-gradient-to-br from-white/[0.09] to-white/[0.03] px-3.5 py-3.5 shadow-inner shadow-white/[0.03] sm:px-4 sm:py-4">
          <div className="pointer-events-none absolute -right-6 -top-8 h-20 w-20 rounded-full bg-gold-400/10 blur-2xl" aria-hidden="true" />
          <div className="pointer-events-none absolute -right-8 -top-10 h-24 w-24 rounded-full border border-gold-400/20" aria-hidden="true" />
          <div className="relative flex items-center gap-3">
            <span
              className="relative flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#D71936] to-[#8A1424] font-display text-sm font-bold text-white shadow-brand ring-1 ring-gold-300/40"
              aria-hidden="true"
            >
              {initials(user?.fullName)}
            </span>
            <div className="min-w-0">
              <p className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-gold-200">Mi cuenta</p>
              <p className="mt-1 truncate text-base font-bold text-white">{user?.fullName}</p>
              <span className="mt-1.5 inline-flex max-w-full items-center rounded-full border border-gold-300/20 bg-gold-300/10 px-2.5 py-1 text-[11px] font-semibold text-gold-100">
                {user ? ROLE_LABELS[user.role] : ''}
              </span>
            </div>
          </div>
        </div>

        <p className="mb-1.5 mt-4 flex items-center gap-2 px-2 text-[11px] font-extrabold uppercase tracking-[0.14em] text-white/80">
          <span className="h-1.5 w-1.5 rounded-full bg-gold-300" aria-hidden="true" />
          Navegación
        </p>
        <nav className="flex gap-1 overflow-x-auto overscroll-x-contain rounded-2xl border border-white/[0.07] bg-black/[0.12] p-1.5 shadow-inner shadow-black/10 [scrollbar-color:rgba(255,255,255,0.35)_transparent] [scrollbar-width:thin] md:flex-col md:overflow-visible" aria-label="Secciones del panel">
          {links.filter((link) => user && link.roles.includes(user.role)).map((link) => {
            const Icon = link.icon;
            return (
              <NavLink
                key={link.to}
                to={link.to}
                end={link.end}
                className={({ isActive }) =>
                  `group relative flex min-h-12 shrink-0 items-center gap-2.5 rounded-xl border px-3 py-2.5 text-sm font-semibold transition-all duration-200 focus-visible:ring-gold-300 focus-visible:ring-offset-[#3d0f10] md:w-full md:gap-3 ${
                    isActive
                      ? 'border-white/10 bg-gradient-to-r from-[#A80F26] to-[#D01835] text-white shadow-[0_8px_20px_-10px_rgba(215,25,54,.9)] after:absolute after:bottom-0 after:left-3 after:right-3 after:h-0.5 after:rounded-full after:bg-gold-300 md:after:bottom-2 md:after:left-0 md:after:right-auto md:after:top-2 md:after:h-auto md:after:w-1'
                      : 'border-transparent text-white/70 hover:border-white/[0.08] hover:bg-white/[0.07] hover:text-white'
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition-colors duration-200 ${
                      isActive ? 'bg-white/15 text-gold-100' : 'text-white/55 group-hover:text-white'
                    }`}>
                      <Icon className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <span className="whitespace-nowrap">{link.label}</span>
                  </>
                )}
              </NavLink>
            );
          })}
        </nav>

        <div className="my-3 h-px bg-gradient-to-r from-transparent via-white/15 to-transparent" aria-hidden="true" />
        <Link
          to="/search"
          className="group flex min-h-12 items-center gap-3 rounded-xl border border-gold-300/15 bg-gradient-to-r from-gold-300/[0.08] to-transparent px-3 py-2 text-sm font-semibold text-white/85 transition-all duration-200 focus-visible:ring-gold-300 focus-visible:ring-offset-[#3d0f10] hover:border-gold-300/30 hover:from-gold-300/[0.14] hover:text-white"
        >
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gold-300/10 text-gold-200 transition-colors group-hover:bg-gold-300/20">
            <Search className="h-4 w-4" aria-hidden="true" />
          </span>
          <span>Buscar documentos</span>
          <ArrowRight className="ml-auto h-4 w-4 text-gold-200/60 transition-transform group-hover:translate-x-0.5 group-hover:text-gold-200" aria-hidden="true" />
        </Link>
        <div className="hidden px-3 pb-2 pt-16 text-center md:block">
          <p className="font-display text-xl font-bold tracking-wide text-white">UNIOR</p>
          <p className="mt-0.5 font-display text-sm italic text-white/85">Conocimiento que inspira</p>
          <p className="mt-3 text-[10px] leading-4 text-white/70">Repositorio institucional · Metadatos Dublin Core</p>
        </div>
        </div>
      </div>
    </aside>
  );
}
