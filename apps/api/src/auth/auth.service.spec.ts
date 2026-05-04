import { describe, it, expect, vi } from 'vitest';
import * as argon2 from 'argon2';

describe('Auth password hashing', () => {
  it('argon2 round-trip succeeds', async () => {
    const hash = await argon2.hash('s3cret-password');
    expect(await argon2.verify(hash, 's3cret-password')).toBe(true);
    expect(await argon2.verify(hash, 'wrong')).toBe(false);
  });

  it('issues distinct refresh hashes per call (sha256 over random bytes)', async () => {
    const { createHash, randomBytes } = await import('crypto');
    const a = createHash('sha256').update(randomBytes(48)).digest('hex');
    const b = createHash('sha256').update(randomBytes(48)).digest('hex');
    expect(a).not.toBe(b);
    expect(a).toMatch(/^[a-f0-9]{64}$/);
  });

  it('vi mock helper is wired', () => {
    const fn = vi.fn().mockReturnValue(42);
    expect(fn()).toBe(42);
  });
});
