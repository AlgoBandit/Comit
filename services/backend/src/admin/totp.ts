import {
  createCipheriv,
  createDecipheriv,
  createHmac,
  randomBytes,
  timingSafeEqual,
} from 'node:crypto';

const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export function base32(buf: Buffer): string {
  let bits = 0;
  let value = 0;
  let out = '';
  for (const byte of buf) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += B32[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += B32[(value << (5 - bits)) & 31];
  return out;
}

export function fromBase32(s: string): Buffer {
  let bits = 0;
  let value = 0;
  const out: number[] = [];
  for (const ch of s.replace(/=+$/, '').toUpperCase()) {
    const i = B32.indexOf(ch);
    if (i < 0) throw new Error('bad base32');
    value = (value << 5) | i;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

/** RFC 6238 (HMAC-SHA1, 30 s steps), the default every authenticator app supports. */
export function totpAt(secret: Buffer, step: number, digits = 6): string {
  const msg = Buffer.alloc(8);
  msg.writeBigUInt64BE(BigInt(step));
  const h = createHmac('sha1', secret).update(msg).digest();
  const offset = h[h.length - 1]! & 15;
  const bin = h.readUInt32BE(offset) & 0x7fffffff;
  return String(bin % 10 ** digits).padStart(digits, '0');
}

export const currentStep = (now = Date.now()) => Math.floor(now / 30_000);

/**
 * Returns the matching step (±1 for clock drift) or null. The caller stores it and refuses
 * any step not newer than the last one, so a code can't be replayed.
 */
export function verifyTotp(secret: Buffer, code: string, now = Date.now()): number | null {
  const step = currentStep(now);
  for (const s of [step - 1, step, step + 1]) {
    const expected = Buffer.from(totpAt(secret, s));
    const given = Buffer.from(code);
    if (given.length === expected.length && timingSafeEqual(given, expected)) return s;
  }
  return null;
}

export const newTotpSecret = () => randomBytes(20);

export const otpauthUrl = (email: string, secret: Buffer) =>
  `otpauth://totp/${encodeURIComponent(`COMMIT Admin:${email}`)}?secret=${base32(secret)}&issuer=${encodeURIComponent('COMMIT Admin')}`;

// ---------- secrets at rest: AES-256-GCM with ADMIN_SECRET_KEY ----------

export function seal(key: Buffer, plain: Buffer): string {
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', key, iv);
  const body = Buffer.concat([c.update(plain), c.final()]);
  return [
    'v1',
    iv.toString('base64url'),
    body.toString('base64url'),
    c.getAuthTag().toString('base64url'),
  ].join('.');
}

export function open(key: Buffer, sealed: string): Buffer {
  const [v, iv, body, tag] = sealed.split('.');
  if (v !== 'v1' || !iv || !body || !tag) throw new Error('bad sealed value');
  const d = createDecipheriv('aes-256-gcm', key, Buffer.from(iv, 'base64url'));
  d.setAuthTag(Buffer.from(tag, 'base64url'));
  return Buffer.concat([d.update(Buffer.from(body, 'base64url')), d.final()]);
}
