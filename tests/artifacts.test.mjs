import test from 'node:test';
import assert from 'node:assert/strict';
import { loadProfile } from '../tools/profiles.mjs';
import { verifyApp, verifyParity } from '../tools/verify-artifacts.mjs';
import { validateRuntimeFunction, validateSource } from '../tools/validate.mjs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { dirname, join, relative, resolve } from 'node:path';

async function generated(environment = 'test') {
  const { generateApp } = await import('../tools/generate.mjs');
  return generateApp(loadProfile(environment));
}
async function withoutCustomFunctions() {
  const files = await generated();
  editJson(files, 'makecomapp.json', (manifest) => {
    for (const component of Object.values(manifest.components.function)) {
      for (const path of Object.values(component.codeFiles).filter(Boolean)) delete files[path];
    }
    manifest.components.function = {};
  });
  return files;
}
const editJson = (files, path, change) => {
  const value = JSON.parse(files[path]);
  change(value);
  files[path] = JSON.stringify(value);
};
// The packaging tests stage their fixtures under build/, which does not exist
// on a freshly cloned checkout. Create it so `npm test` is self-contained.
const projectRoot = fileURLToPath(new URL('../', import.meta.url));
await mkdir(resolve(projectRoot, 'build'), { recursive: true });
const manifestOf = (files) => JSON.parse(files['makecomapp.json']);

test('rejects an invented manifest before inspecting app components', async () => {
  await assert.rejects(() => verifyApp({ 'makecomapp.json': '{"invented":true}' }, 'test'), /official manifest/i);
});

test('validates both native apps against official manifest and complete supported scope', async () => {
  for (const environment of ['test', 'production']) {
    const report = await verifyApp(await generated(environment), environment);
    assert.equal(report.modules.length, 5);
    assert.equal(report.engines.length, 34);
    assert.equal(Object.hasOwn(report, 'scrapers'), false);
    const profile = loadProfile(environment);
    assert.deepEqual(report.scraperCatalog, { mode: 'runtime', endpoint: profile.apiOrigin + profile.sdkOperationsPath, productTypes: ['text'], executionPaths: ['/builder'], noFallback: true });
    assert.equal(report.customFunctions, 0);
  }
});

test('runtime catalog requires exactly its connected RPC components', async () => {
  for (const name of ['listScrapers', 'scraperFields']) {
    const missing = await generated();
    assert.ok(manifestOf(missing).components.rpc[name], `Missing generated RPC ${name}`);
    editJson(missing, 'makecomapp.json', (manifest) => { delete manifest.components.rpc[name]; });
    await assert.rejects(() => verifyApp(missing, 'test'), /rpc.*scope|scope.*rpc/i);
    const disconnected = await generated();
    editJson(disconnected, 'makecomapp.json', (manifest) => { manifest.components.rpc[name].connection = null; });
    await assert.rejects(() => verifyApp(disconnected, 'test'), /rpc.*connection|rpc.*metadata/i);
  }
});

test('runtime catalog rejects public discovery credentials and unsupported RPC methods', async () => {
  for (const name of ['listScrapers', 'scraperFields']) {
    const files = await generated();
    const rpc = manifestOf(files).components.rpc[name];
    assert.ok(rpc, `Missing generated RPC ${name}`);
    editJson(files, rpc.codeFiles.communication, (value) => {
      const request = [value].flat().find((step) => step.url);
      request.headers = { ...request.headers, Authorization: 'Bearer {{connection.apiKey}}' };
    });
    await assert.rejects(() => verifyApp(files, 'test'), /public.*authentication|discovery.*credential/i);
    const method = await generated();
    editJson(method, rpc.codeFiles.communication, (value) => { [value].flat().find((step) => step.url).method = 'POST'; });
    await assert.rejects(() => verifyApp(method, 'test'), /discovery.*GET|rpc.*request/i);
    const query = await generated();
    editJson(query, rpc.codeFiles.communication, (value) => {
      const request = [value].flat().find((step) => step.url);
      request.qs = { ...request.qs, api_key: '{{connection.apiKey}}' };
    });
    await assert.rejects(() => verifyApp(query, 'test'), /public.*authentication|discovery.*credential/i);
  }
});

test('runtime submission rejects weakened identity guards and compiled scraper IDs', async () => {
  const guard = await generated();
  const path = manifestOf(guard).components.module.createScrapingTask.codeFiles.communication;
  editJson(guard, path, (steps) => {
    const identity = steps.find((step) => !step.url && step.response?.valid?.condition?.includes('temp.operations'));
    assert.ok(identity, 'Submission must guard the selected scraper identity');
    identity.response.valid.condition = '{{true}}';
  });
  await assert.rejects(() => verifyApp(guard, 'test'), /submission.*identity|submission.*guard/i);
  const compiled = await generated();
  editJson(compiled, path, (steps) => {
    const submission = steps.find((step) => step.method === 'POST');
    assert.ok(submission.body && typeof submission.body === 'object');
    submission.body.spider_id = 'legacy_compiled_scraper';
  });
  await assert.rejects(() => verifyApp(compiled, 'test'), /submission.*identity|submission.*body|compiled/i);
});

test('runtime catalog rejects fallback metadata and RPC output drift', async () => {
  const descriptor = await generated();
  editJson(descriptor, manifestOf(descriptor).generalCodeFiles.common, (common) => {
    assert.ok(common.scraperCatalog, 'Runtime catalog descriptor is required');
    common.scraperCatalog.noFallback = false;
  });
  await assert.rejects(() => verifyApp(descriptor, 'test'), /runtime.*catalog.*scope/i);
  const output = await generated();
  const rpc = manifestOf(output).components.rpc.listScrapers;
  assert.ok(rpc);
  editJson(output, rpc.codeFiles.communication, (value) => {
    const response = [value].flat().findLast((step) => step.response?.output)?.response;
    assert.ok(response, 'Catalog RPC must provide runtime options');
    response.output = [{ label: 'Legacy scraper', value: 'legacy_compiled_scraper' }];
  });
  await assert.rejects(() => verifyApp(output, 'test'), /rpc.*drift/i);
});

test('runtime submission rejects missing discovery, schema lookup, repeated POST and reordered discovery', async () => {
  const profile = loadProfile('test');
  for (const endpoint of [profile.apiOrigin + profile.sdkOperationsPath, profile.apiOrigin + profile.scraperParametersPath]) {
    const files = await generated();
    const path = manifestOf(files).components.module.createScrapingTask.codeFiles.communication;
    editJson(files, path, (steps) => {
      const index = steps.findIndex((step) => step.url === endpoint);
      assert.notEqual(index, -1, 'Submission must discover the current catalog and schema');
      steps.splice(index, 1);
    });
    await assert.rejects(() => verifyApp(files, 'test'), /submission.*discovery|submission.*request|submission.*catalog/i);
  }
  const duplicate = await generated();
  const path = manifestOf(duplicate).components.module.createScrapingTask.codeFiles.communication;
  editJson(duplicate, path, (steps) => { steps.push(steps.find((step) => step.method === 'POST')); });
  await assert.rejects(() => verifyApp(duplicate, 'test'), /submission.*branch|submission.*request/i);
  const reordered = await generated();
  editJson(reordered, path, (steps) => {
    const indexes = steps.flatMap((step, index) => step.url ? [index] : []);
    [steps[indexes[0]], steps[indexes[1]]] = [steps[indexes[1]], steps[indexes[0]]];
  });
  await assert.rejects(() => verifyApp(reordered, 'test'), /submission.*discovery|submission.*request|submission.*catalog/i);
});

test('runtime catalog rejects embedded fixed lists and malformed selector scope', async () => {
  for (const key of ['scrapers', 'nativeOptions']) {
    const files = await generated();
    editJson(files, manifestOf(files).generalCodeFiles.common, (common) => {
      if (key === 'scrapers') common.scrapers = { legacy_id: { id: 'legacy_id' } };
      else common.nativeOptions.scrapers = { legacy_id: {} };
    });
    await assert.rejects(() => verifyApp(files, 'test'), /compiled|fixed.*scraper|legacy.*scraper/i);
  }
  const files = await generated();
  const path = manifestOf(files).components.module.createScrapingTask.codeFiles.mappableParams;
  editJson(files, path, (fields) => { fields.find((field) => field.name === 'scraper').options = [{ value: 'legacy_id', label: 'Legacy' }]; });
  await assert.rejects(() => verifyApp(files, 'test'), /dynamic.*scraper|runtime.*scraper|scraper.*scope/i);
});

test('release manifest describes runtime scraper scope without promoting historical fixtures', () => {
  const script = `
import importlib.util
import json
spec = importlib.util.spec_from_file_location('release_package', 'tools/package.py')
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)
release = json.loads((module.ROOT / 'config/release.json').read_text('utf-8'))
for environment in ['test', 'production']:
    profile = json.loads((module.ROOT / ('config/' + environment + '.json')).read_text('utf-8'))
    result = module.make_manifest(environment, release, {}, {'commit': 'a' * 40, 'dirty': True})
    assert 'scrapers' not in result, 'Historical fixture IDs must not define release scope'
    assert result['scraperCatalog'] == {'mode': 'runtime', 'endpoint': profile['apiOrigin'] + profile['sdkOperationsPath'], 'productTypes': ['text'], 'executionPaths': ['/builder'], 'noFallback': True}
production_readme = module.payload('production', release)['README.md'].decode('utf-8')
assert 'Production SDK catalog deployment and validation are pending.' in production_readme
assert 'The production app never uses test discovery endpoints.' in production_readme
print('Runtime catalog manifest checks passed.')
`;
  const output = execFileSync('python', ['-B', '-c', script], { cwd: fileURLToPath(new URL('../', import.meta.url)), encoding: 'utf8', windowsHide: true });
  assert.match(output, /checks passed/);
});

test('rejects unofficial manifest keys, bound origins, and escaping file references', async () => {
  const files = await generated();
  editJson(files, 'makecomapp.json', (manifest) => { manifest.name = 'invented'; });
  await assert.rejects(() => verifyApp(files, 'test'), /manifest/i);
  const bound = await generated();
  editJson(bound, 'makecomapp.json', (manifest) => { manifest.origins = [{ appId: 'private-id' }]; });
  await assert.rejects(() => verifyApp(bound, 'test'), /manifest|origin/i);
  const escape = await generated();
  editJson(escape, 'makecomapp.json', (manifest) => { manifest.generalCodeFiles.common = '../private.json'; });
  await assert.rejects(() => verifyApp(escape, 'test'), /reference|path/i);
});

test('rejects missing references, unused files, secret literals, and opposite endpoints', async () => {
  const missing = await generated();
  delete missing[manifestOf(missing).generalCodeFiles.common];
  await assert.rejects(() => verifyApp(missing, 'test'), /reference|missing/i);
  const unexpected = await generated();
  unexpected['tests/fixture.json'] = '{}';
  await assert.rejects(() => verifyApp(unexpected, 'test'), /unexpected|unreferenced/i);
  const secret = await generated();
  const commonPath = manifestOf(secret).generalCodeFiles.common;
  editJson(secret, commonPath, (common) => { common.apiKey = 'fixture-secret-must-never-ship'; });
  await assert.rejects(() => verifyApp(secret, 'test'), /secret|credential/i);
  const opposite = await generated();
  opposite[commonPath] += '\nhttps://api.thordata.com';
  await assert.rejects(() => verifyApp(opposite, 'test'), /profile|environment|JSON/i);
});

test('rejects redirects, retries and removed catalog fields', async () => {
  const redirect = await generated();
  const path = manifestOf(redirect).components.module.createScrapingTask.codeFiles.communication;
  editJson(redirect, path, (requests) => { requests.find((request) => request.url).followRedirects = true; });
  await assert.rejects(() => verifyApp(redirect, 'test'), /redirect/i);
  const retry = await generated();
  editJson(retry, path, (requests) => { requests.find((request) => request.url).repeat = {}; });
  await assert.rejects(() => verifyApp(retry, 'test'), /repeat|retry/i);
  const scope = await generated();
  editJson(scope, manifestOf(scope).generalCodeFiles.common, (common) => { delete common.engines.google; });
  await assert.rejects(() => verifyApp(scope, 'test'), /scope|catalog|engine/i);
  const fields = await generated();
  editJson(fields, manifestOf(fields).generalCodeFiles.common, (common) => { common.engines.google.fields.pop(); });
  await assert.rejects(() => verifyApp(fields, 'test'), /catalog|field/i);
});

test('rejects every custom-function component in the native-only release', async () => {
  const files = await withoutCustomFunctions();
  editJson(files, 'makecomapp.json', (manifest) => {
    manifest.components.function.testCustom = { codeFiles: { code: 'functions/test-custom.js' } };
  });
  files['functions/test-custom.js'] = 'function testCustom() { return 1; }';
  await assert.rejects(() => verifyApp(files, 'test'), /custom-function components are not permitted/i);
});

test('rejects custom function calls even with no function components', async () => {
  const files = await withoutCustomFunctions();
  const path = manifestOf(files).components.module.runSerpQuery.codeFiles.communication;
  editJson(files, path, (requests) => { requests.find((request) => request.url).body = '{{tdSerp(parameters)}}'; });
  await assert.rejects(() => verifyApp(files, 'test'), /custom-function calls are not permitted/i);
});

test('validates local reference helpers without treating them as deployed functions', async () => {
  const report = await validateSource();
  assert.equal(report.referenceFunctions, 18);
  assert.equal(report.customFunctions, 0);
});

test('rejects requestless transport settings and missing preflight guards', async () => {
  const invalid = await generated();
  const path = manifestOf(invalid).components.module.createScrapingTask.codeFiles.communication;
  editJson(invalid, path, (steps) => { steps.find((step) => !step.url).method = 'POST'; });
  await assert.rejects(() => verifyApp(invalid, 'test'), /requestless/i);
  const unguarded = await generated();
  editJson(unguarded, path, (steps) => {
    for (const step of steps) if (!step.url && step.response?.valid) delete step.response.valid;
  });
  await assert.rejects(() => verifyApp(unguarded, 'test'), /guard|requestless/i);
});

test('rejects duplicate billable branches and wrong request-family authentication', async () => {
  const duplicate = await generated();
  const path = manifestOf(duplicate).components.module.createScrapingTask.codeFiles.communication;
  editJson(duplicate, path, (steps) => { steps.push(steps.find((step) => step.method === 'POST')); });
  await assert.rejects(() => verifyApp(duplicate, 'test'), /branch|submission/i);
  const authentication = await generated();
  editJson(authentication, path, (steps) => {
    const request = steps.find((step) => step.method === 'POST');
    delete request.headers.Authorization;
    request.headers.sign = '{{connection.apiKey}}';
  });
  await assert.rejects(() => verifyApp(authentication, 'test'), /authentication/i);
});

test('runtime validation rejects excessive size, imports, network globals and invalid syntax', () => {
  assert.deepEqual(validateRuntimeFunction('function tdSample() { return 1; }', 'tdSample.js'), []);
  assert.deepEqual(validateRuntimeFunction('function tdSample() { return Buffer.byteLength("text", "utf8"); }', 'tdSample.js'), []);
  for (const code of [' '.repeat(5001), 'import x from "x";', 'function tdSample() { return fetch("https://example.com"); }', 'function tdSample( {']) {
    assert.ok(validateRuntimeFunction(code, 'tdSample.js').length);
  }
});

test('build parity permits only approved profile and presentation differences', async () => {
  const testing = await generated('test');
  const production = await generated('production');
  await verifyParity(testing, production);
  const path = manifestOf(production).components.module.runSerpQuery.codeFiles.interface;
  editJson(production, path, (fields) => { fields.pop(); });
  await assert.rejects(() => verifyParity(testing, production), /parity/i);
});

test('release archives are deterministic and reject unexpected entries and content changes', () => {
  const script = `
import importlib.util
from pathlib import Path
from tempfile import TemporaryDirectory
from zipfile import ZipFile
spec = importlib.util.spec_from_file_location('release_package', 'tools/package.py')
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)
entries = {'README.md': b'English release instructions', 'app/makecomapp.json': b'{}'}
timestamp = '2026-11-20T00:00:00Z'
with TemporaryDirectory(dir='build') as directory:
    first, second = Path(directory) / 'first.zip', Path(directory) / 'second.zip'
    module.write_archive(first, entries, timestamp)
    module.write_archive(second, entries, timestamp)
    assert first.read_bytes() == second.read_bytes()
    module.verify_archive(first, entries, timestamp)
    with ZipFile(first, 'a') as archive:
        archive.writestr('tests/private.json', '{}')
    try:
        module.verify_archive(first, entries, timestamp)
    except ValueError:
        pass
    else:
        raise AssertionError('Unexpected archive entries must fail')
    changed = dict(entries)
    changed['README.md'] = b'Changed release instructions'
    try:
        module.verify_archive(second, changed, timestamp)
    except ValueError:
        pass
    else:
        raise AssertionError('Archive content changes must fail')
print('Deterministic archive and negative integrity checks passed.')
`;
  const output = execFileSync('python', ['-B', '-c', script], { cwd: fileURLToPath(new URL('../', import.meta.url)), encoding: 'utf8', windowsHide: true });
  assert.match(output, /checks passed/);
});

test('recovery recipes are included and hashed without claiming importable blueprints', () => {
  const script = `
import importlib.util
import json
from pathlib import Path
from tempfile import TemporaryDirectory
spec = importlib.util.spec_from_file_location('release_package', 'tools/package.py')
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)
original_root = module.ROOT
with TemporaryDirectory(dir='build') as directory:
    root = Path(directory)
    module.ROOT = root
    for name in ['build/test/app', 'config', 'schemas', 'blueprints', 'assets']:
        (root / name).mkdir(parents=True, exist_ok=True)
    manifest = {'origins': [], 'generalCodeFiles': {}, 'components': {'function': {}}}
    (root / 'build/test/app/makecomapp.json').write_text(json.dumps(manifest), encoding='utf-8')
    for name in ['README.md', 'CHANGELOG.md', 'blueprints/README.md']:
        (root / name).write_text('English recovery recipes', encoding='utf-8')
    (root / 'assets/icon.svg').write_text('<svg xmlns="http://www.w3.org/2000/svg"></svg>', encoding='utf-8')
    (root / 'assets/icon.png').write_bytes(b'\\x89PNG\\r\\n\\x1a\\n')
    for name in ['config/test.json', 'config/release.json', 'schemas/schema-lock.json']:
        (root / name).write_bytes((original_root / name).read_bytes())
    release = json.loads((root / 'config/release.json').read_text('utf-8'))
    entries = module.payload('test', release)
    assert entries['blueprints/README.md'] == b'English recovery recipes'
    result = module.make_manifest('test', release, entries, {'commit': 'a' * 40, 'dirty': True})
    assert result['blueprints']['included'] is False
    assert result['blueprints']['validated'] is False
    assert result['recipes'] == {'included': True, 'files': ['blueprints/README.md'], 'importable': False}
    assert result['files']['blueprints/README.md'] == module.sha256(entries['blueprints/README.md'])
    archive = root / 'recipes.zip'
    module.write_archive(archive, entries, release['archiveTimestamp'])
    module.verify_archive(archive, entries, release['archiveTimestamp'])
    changed = dict(entries)
    changed['blueprints/README.md'] = b'Changed recipe'
    try:
        module.verify_archive(archive, changed, release['archiveTimestamp'])
    except ValueError:
        pass
    else:
        raise AssertionError('Recipe integrity changes must fail')
print('Recipe inclusion, metadata, and integrity checks passed.')
`;
  const output = execFileSync('python', ['-B', '-c', script], { cwd: fileURLToPath(new URL('../', import.meta.url)), encoding: 'utf8', windowsHide: true });
  assert.match(output, /checks passed/);
});

test('selected test packaging and verification preserve production while the default checks both environments', async () => {
  const project = fileURLToPath(new URL('../', import.meta.url));
  const build = resolve(project, 'build');
  const fixture = await mkdtemp(join(build, 'package-isolation-'));
  const digest = (value) => createHash('sha256').update(value).digest('hex');
  const write = async (path, contents) => {
    const destination = join(fixture, path);
    await mkdir(dirname(destination), { recursive: true });
    await writeFile(destination, contents);
  };
  const run = (command, arguments_) => execFileSync(command, arguments_, { cwd: fixture, encoding: 'utf8', windowsHide: true, stdio: 'pipe' });
  const packageScript = `
import importlib.util
spec = importlib.util.spec_from_file_location('release_package', 'tools/package.py')
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)
module.source_provenance = lambda: {'commit': 'a' * 40, 'dirty': True}
`;
  try {
    for (const directory of ['tools', 'config', 'schemas', 'src/catalog', 'assets']) await cp(join(project, directory), join(fixture, directory), { recursive: true });
    const release = JSON.parse(await readFile(join(fixture, 'config/release.json'), 'utf8'));
    release.version = '9.8.7';
    await write('config/release.json', JSON.stringify(release));
    for (const [path, contents] of Object.entries(await generated('test'))) await write(`build/test/app/${path}`, contents);
    for (const path of ['README.md', 'CHANGELOG.md', 'blueprints/README.md']) await write(path, 'English release fixture.\n');
    const productionBuild = 'Production build must remain untouched.\n';
    const productionArchive = Buffer.from('Existing production archive bytes');
    const productionName = 'thordata-make-production-0.1.0.zip';
    const productionChecksum = `${digest(productionArchive)}  ${productionName}`;
    await write('build/production/app/makecomapp.json', productionBuild);
    await write(`dist/${productionName}`, productionArchive);
    await write('dist/thordata-make-production-0.1.0/release-manifest.json', 'Existing production metadata.\n');
    await write('dist/SHA256SUMS', productionChecksum + '\n');

    run('python', ['-B', '-c', packageScript + "module.package_all('test')\nmodule.verify_all('test')"]);
    assert.equal(await readFile(join(fixture, 'build/production/app/makecomapp.json'), 'utf8'), productionBuild);
    assert.deepEqual(await readFile(join(fixture, `dist/${productionName}`)), productionArchive);
    assert.equal(await readFile(join(fixture, 'dist/thordata-make-production-0.1.0/release-manifest.json'), 'utf8'), 'Existing production metadata.\n');
    assert.ok((await readFile(join(fixture, 'dist/SHA256SUMS'), 'utf8')).split('\n').includes(productionChecksum));
    await assert.rejects(() => readFile(join(fixture, 'dist/thordata-make-production-9.8.7.zip')), { code: 'ENOENT' });

    const selected = JSON.parse(run('node', ['tools/verify-artifacts.mjs', '--environment', 'test', '--archives']));
    assert.deepEqual(selected.map((report) => report.environment), ['test']);
    assert.throws(() => run('node', ['tools/verify-artifacts.mjs']), /Invalid JSON/);
    assert.throws(() => run('python', ['-B', 'tools/package.py', '--verify']), /Required release directory is missing/);
    assert.throws(() => run('node', ['tools/verify-artifacts.mjs', '--environment', 'invalid']), /environment|profile/i);
    assert.throws(() => run('python', ['-B', 'tools/package.py', '--environment', 'invalid']), /invalid choice/);

    for (const [path, contents] of Object.entries(await generated('production'))) await write(`build/production/app/${path}`, contents);
    run('python', ['-B', '-c', packageScript + 'module.package_all()\nmodule.verify_all()']);
    const both = JSON.parse(run('node', ['tools/verify-artifacts.mjs', '--archives']));
    assert.deepEqual(both.map((report) => report.environment), ['test', 'production']);
    assert.deepEqual(await readFile(join(fixture, `dist/${productionName}`)), productionArchive);
    assert.ok((await readFile(join(fixture, 'dist/SHA256SUMS'), 'utf8')).split('\n').includes(productionChecksum));

    await write(`dist/${productionName}`, 'Changed historical archive');
    assert.throws(() => run('python', ['-B', 'tools/package.py', '--verify', '--environment', 'test']), /SHA256SUMS mismatch/);
  } finally {
    assert.equal(dirname(fixture), build);
    assert.ok(relative(build, fixture).startsWith('package-isolation-'));
    await rm(fixture, { recursive: true, force: true });
  }
});
