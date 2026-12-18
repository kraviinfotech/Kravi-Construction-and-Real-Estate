import test from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';

process.env.NODE_ENV = 'development';
const { app } = await import('../src/app.js');

test('allows local Vite origins on fallback ports during development', async () => {
  const response = await request(app)
    .options('/api/v1/companies/register')
    .set('Origin', 'http://localhost:5174')
    .set('Access-Control-Request-Method', 'POST');

  assert.equal(response.status, 204);
  assert.equal(response.headers['access-control-allow-origin'], 'http://localhost:5174');
});

test('does not allow arbitrary origins through the development CORS fallback', async () => {
  const response = await request(app)
    .options('/api/v1/companies/register')
    .set('Origin', 'https://untrusted.example')
    .set('Access-Control-Request-Method', 'POST');

  assert.equal(response.headers['access-control-allow-origin'], undefined);
});
