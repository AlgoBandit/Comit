import { describe, expect, it } from 'vitest';
import { logSafeUrl } from '../src/app.module.js';

describe('request log paths', () => {
  it('drop query strings (search text) and invitation tokens', () => {
    expect(logSafeUrl('/api/v1/commitments?q=pay%20Anna%20back&limit=20')).toBe(
      '/api/v1/commitments',
    );
    expect(logSafeUrl('/api/v1/invitations/abcDEF123_-xyz/accept')).toBe(
      '/api/v1/invitations/:token/accept',
    );
    expect(logSafeUrl('/api/v1/invitations/abcDEF123_-xyz')).toBe('/api/v1/invitations/:token');
    expect(logSafeUrl('/api/v1/admin/users?q=someone@example.com')).toBe('/api/v1/admin/users');
    expect(logSafeUrl('/api/v1/commitments/0190-x/invitations')).toBe(
      '/api/v1/commitments/0190-x/invitations',
    );
  });
});
