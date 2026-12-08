import { Script } from 'node:vm';
import { basename, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { readTextTree, checkLanguage } from './check-language.mjs';
import { loadCatalog } from './schema.mjs';
import { loadProfile } from './profiles.mjs';

export function validateRuntimeFunction(code, path) {
  const errors = [];
  const name = basename(path, '.js');
  if (code.length > 5000) errors.push(`${path}: Runtime function exceeds 5000 characters.`);
  if (!new RegExp(`^\\s*function\\s+${name}\\s*\\(`).test(code)) errors.push(`${path}: Runtime function declaration must match its component name.`);
  if (/\b(import|export|require|fetch|XMLHttpRequest|WebSocket|process|globalThis|Deno|Bun)\b/.test(code) || /\b(URL|TextEncoder|TextDecoder)\s*\(/.test(code)) errors.push(`${path}: Runtime imports and network or host globals are not permitted.`);
  try { new Script(code, { filename: path }); } catch { errors.push(`${path}: Invalid runtime function syntax.`); }
  errors.push(...checkLanguage(code, path));
  return errors;
}

export async function validateSource() {
  const files = await readTextTree(new URL('../', import.meta.url), { source: true });
  const errors = [];
  const functionNames = new Set(Object.keys(files).filter((path) => /^tools\/reference-functions\/[^/]+\.js$/.test(path)).map((path) => basename(path, '.js')));
  for (const [path, text] of Object.entries(files)) {
    errors.push(...checkLanguage(text, path));
    if (path.endsWith('.json')) {
      try { JSON.parse(text); } catch { errors.push(`${path}: Invalid JSON.`); }
    }
    if (/^tools\/reference-functions\/[^/]+\.js$/.test(path)) {
      errors.push(...validateRuntimeFunction(text, path));
      for (const match of text.matchAll(/\biml\.(td[A-Za-z0-9_]+)\b/g)) {
        if (!functionNames.has(match[1])) errors.push(`${path}: Missing runtime dependency ${match[1]}.`);
      }
    }
  }
  if (errors.length) throw new Error(errors.join('\n'));
  loadProfile('test');
  loadProfile('production');
  const catalog = await loadCatalog();
  return { files: Object.keys(files).length, referenceFunctions: functionNames.size, customFunctions: 0, engines: catalog.engines.length, historicalScraperFixtures: catalog.scrapers.length, scraperCatalogMode: 'runtime' };
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  console.log(JSON.stringify(await validateSource()));
}
