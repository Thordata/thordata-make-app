import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';

test('profile implementation is present', () => {
  assert.ok(existsSync(new URL('../tools/profiles.mjs', import.meta.url)), 'Implement the profile boundary');
});

test('profiles use exact, isolated service addresses', async () => {
  const { loadProfile, validateProfile } = await import('../tools/profiles.mjs');
  const testProfile = loadProfile('test');
  const production = loadProfile('production');
  assert.equal(testProfile.scraperOrigin, 'http://serp-dev-test.thordata.com');
  assert.equal(testProfile.apiOrigin, 'http://api-dev-test.thordata.com');
  assert.equal(testProfile.serpPath, '/request_testasdadsa');
  assert.equal(production.scraperOrigin, 'https://scraperapi.thordata.com');
  assert.equal(production.apiOrigin, 'https://api.thordata.com');
  assert.equal(production.serpPath, '/request');
  assert.equal(testProfile.taskStatusPath, '/api/web-scraper-api/tasks-status');
  assert.ok(Object.isFrozen(testProfile));
  assert.throws(() => loadProfile('staging'), /Unknown environment/);
  assert.throws(() => validateProfile({ ...testProfile, apiOrigin: production.apiOrigin }), /Invalid profile/);
  assert.throws(() => validateProfile({ ...production, scraperOrigin: 'http://scraperapi.thordata.com' }), /Invalid profile/);
  assert.throws(() => validateProfile({ ...testProfile, serpPath: '/request' }), /Invalid profile/);
  assert.throws(() => validateProfile({ ...production, apiOrigin: undefined }), /Invalid profile/);
  assert.throws(() => validateProfile({ ...production, extraHost: 'https://example.com' }), /Invalid profile/);
});
