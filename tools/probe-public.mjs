import { loadProfile } from './profiles.mjs';

const reports = await Promise.all(['test', 'production'].flatMap(environment => {
  const profile = loadProfile(environment);
  return [profile.serpSchemaPath + '?lang=en', profile.scraperOperationsPath, profile.sdkOperationsPath].map(async path => {
    const url = profile.apiOrigin + path;
    try {
      const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(15000) });
      const body = await response.json();
      return { environment, url, httpStatus: response.status, code: body.code, resource: body.data?.resource || 'serp', engines: body.data?.categories?.reduce((sum, category) => sum + category.engines.length, 0) || 0, operations: body.data?.operations?.length || 0 };
    } catch {
      return { environment, url, error: 'Public endpoint request did not complete successfully.' };
    }
  });
}));
console.log(JSON.stringify(reports, null, 2));
