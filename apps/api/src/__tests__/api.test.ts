import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { buildApp } from '../app.js';

describe('API app smoke tests', () => {
  it('responds to /health without authentication', async () => {
    const app = buildApp();
    const res = await app.inject({ method: 'GET', url: '/health' });
    assert.equal(res.statusCode, 200);
    assert.deepEqual(res.json(), { status: 'ok' });
    await app.close();
  });

  it('rejects unauthenticated access to protected routes', async () => {
    const app = buildApp();
    const res = await app.inject({ method: 'GET', url: '/api/items' });
    assert.equal(res.statusCode, 401);
    await app.close();
  });

  it('validates login payload before hitting database', async () => {
    const app = buildApp();
    const res = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { phone: '1', pin: '1' },
    });
    assert.equal(res.statusCode, 400);
    await app.close();
  });
});
