import { describe, expect, it } from 'vitest';
import { assertStrongJwtSecret, isInternalAddress } from './security';

describe('assertStrongJwtSecret', () => {
  it('rejects missing, short and placeholder secrets', () => {
    expect(() => assertStrongJwtSecret('JWT_SECRET', undefined)).toThrow();
    expect(() => assertStrongJwtSecret('JWT_SECRET', 'short')).toThrow();
    expect(() => assertStrongJwtSecret('JWT_SECRET', 'dev_secret_change_me')).toThrow();
    expect(() => assertStrongJwtSecret('JWT_SECRET', 'change_this_to_a_long_random_secret')).toThrow();
    expect(() => assertStrongJwtSecret('JWT_SECRET', 'REPLACE_WITH_A_RANDOM_SECRET_VALUE')).toThrow();
  });

  it('accepts a sufficiently long random secret', () => {
    const secret = 'a1b2c3d4'.repeat(8);
    expect(assertStrongJwtSecret('JWT_SECRET', secret)).toBe(secret);
  });

  it('does not include the secret value in validation errors', () => {
    const secret = 'short_secret_value_that_must_not_be_echoed';
    try {
      assertStrongJwtSecret('JWT_REFRESH_SECRET', secret.slice(0, 10));
      throw new Error('Expected validation to fail');
    } catch (error) {
      expect((error as Error).message).not.toContain(secret.slice(0, 10));
    }
  });
});

describe('isInternalAddress', () => {
  it('allows loopback, private IPv4 and unique-local IPv6 addresses', () => {
    expect(isInternalAddress('127.0.0.1')).toBe(true);
    expect(isInternalAddress('::1')).toBe(true);
    expect(isInternalAddress('::ffff:192.168.1.10')).toBe(true);
    expect(isInternalAddress('10.0.0.4')).toBe(true);
    expect(isInternalAddress('172.16.0.2')).toBe(true);
    expect(isInternalAddress('fdaa:0:1234::a')).toBe(true);
  });

  it('rejects public addresses and missing values', () => {
    expect(isInternalAddress('8.8.8.8')).toBe(false);
    expect(isInternalAddress(undefined)).toBe(false);
  });
});
