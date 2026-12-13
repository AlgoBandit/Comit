import { randomBytes } from 'node:crypto';
import { base32, fromBase32, open, seal, totpAt, verifyTotp } from '../src/admin/totp.js';

describe('TOTP (RFC 6238 vectors, SHA-1)', () => {
  const secret = Buffer.from('12345678901234567890');
  it.each([
    [59, '94287082'],
    [1111111109, '07081804'],
    [1234567890, '89005924'],
    [20000000000, '65353130'],
  ])('time %i → %s', (t, code) => {
    expect(totpAt(secret, Math.floor(t / 30), 8)).toBe(code);
  });

  it('accepts ±1 step only, and base32 round-trips', () => {
    const now = 1_800_000_000_000;
    const step = Math.floor(now / 30_000);
    expect(verifyTotp(secret, totpAt(secret, step + 1), now)).toBe(step + 1);
    expect(verifyTotp(secret, totpAt(secret, step + 2), now)).toBeNull();
    expect(base32(secret)).toBe('GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ');
    expect(fromBase32(base32(secret))).toEqual(secret);
  });

  it('sealed secrets open only with the right key and are not tamperable', () => {
    const key = randomBytes(32);
    const sealed = seal(key, secret);
    expect(open(key, sealed)).toEqual(secret);
    expect(() => open(randomBytes(32), sealed)).toThrow();
    const parts = sealed.split('.');
    parts[2] = Buffer.from('x').toString('base64url');
    expect(() => open(key, parts.join('.'))).toThrow();
  });
});
