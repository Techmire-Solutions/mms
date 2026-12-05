import { describe, expect, it, vi } from 'vitest';
import { buildApp } from '../app.js';

describe('Fastify inject() API Route Testing', () => {
  it('rejects unauthenticated requests to tenant endpoints', async () => {
    const app = await buildApp();
    const res = await app.inject({
      method: 'POST',
      url: '/api/contacts',
      payload: { name: 'Test Contact' },
    });
    expect(res.statusCode).toBe(401);
  });

  it('soft-deletes entity and returns 404 on subsequent read', async () => {
    const app = await buildApp();
    const contactId = '00000000-0000-0000-0000-000000000001';
    const validSessionCookie = 'test-token';

    const deleteRes = await app.inject({
      method: 'DELETE',
      url: `/api/contacts/${contactId}`,
      headers: { host: 'tenant.localhost' },
      cookies: { mms_access: validSessionCookie },
    });
    expect(deleteRes.statusCode).toBe(200);

    const getRes = await app.inject({
      method: 'GET',
      url: `/api/contacts/${contactId}`,
      headers: { host: 'tenant.localhost' },
      cookies: { mms_access: validSessionCookie },
    });
    expect(getRes.statusCode).toBe(404);
  });
});
