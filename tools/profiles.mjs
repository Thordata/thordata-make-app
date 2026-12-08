import { readFileSync } from 'node:fs';

const paths = Object.freeze({
  serpSchemaPath: '/serp/playground/schema',
  scraperOperationsPath: '/web-scraper/schema/operations',
  scraperParametersPath: '/web-scraper/schema/parameters',
  sdkOperationsPath: '/web-scraper/sdk/operations',
  builderPath: '/builder',
  taskStatusPath: '/api/web-scraper-api/tasks-status',
  taskDownloadPath: '/api/web-scraper-api/tasks-download',
  downloadPath: '/download',
  connectionCheckPath: '/mcp/serp/statistics',
});
const environments = Object.freeze({
  test: { label: 'Thordata Test', slug: 'thordata-test', apiOrigin: 'http://api-dev-test.thordata.com', scraperOrigin: 'http://serp-dev-test.thordata.com', serpPath: '/request_testasdadsa' },
  production: { label: 'Thordata', slug: 'thordata', apiOrigin: 'https://api.thordata.com', scraperOrigin: 'https://scraperapi.thordata.com', serpPath: '/request' },
});

export function validateProfile(profile) {
  if (!profile || !Object.hasOwn(environments, profile.environment)) throw new Error('Invalid profile environment');
  const expected = { environment: profile.environment, ...environments[profile.environment], ...paths };
  if (Object.keys(profile).length !== Object.keys(expected).length || Object.entries(expected).some(([key, value]) => profile[key] !== value)) {
    throw new Error('Invalid profile: endpoint configuration differs from the approved environment');
  }
  return Object.freeze({ ...profile });
}

export function loadProfile(environment) {
  if (!Object.hasOwn(environments, environment)) throw new Error('Unknown environment');
  return validateProfile(JSON.parse(readFileSync(new URL(`../config/${environment}.json`, import.meta.url), 'utf8')));
}
