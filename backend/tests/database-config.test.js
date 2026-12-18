import test from 'node:test';
import assert from 'node:assert/strict';

process.env.NODE_ENV = 'development';
process.env.MONGODB_DATABASE = 'construction';
const { env } = await import('../src/config/env.js');

test('uses the configured separate development database name', () => {
  assert.equal(env.mongoDatabase, 'construction');
});
