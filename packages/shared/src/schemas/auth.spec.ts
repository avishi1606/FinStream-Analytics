import { describe, it, expect } from 'vitest';
import { loginSchema, registerSchema } from './auth';

describe('auth schemas', () => {
  it('loginSchema accepts valid input', () => {
    expect(loginSchema.parse({ email: 'a@b.com', password: 'x' })).toBeDefined();
  });

  it('loginSchema rejects bad email', () => {
    expect(() => loginSchema.parse({ email: 'nope', password: 'x' })).toThrow();
  });

  it('registerSchema enforces password length', () => {
    expect(() =>
      registerSchema.parse({ email: 'a@b.com', password: 'short' }),
    ).toThrow();
    expect(
      registerSchema.parse({ email: 'a@b.com', password: 'longenough' }),
    ).toBeDefined();
  });
});
