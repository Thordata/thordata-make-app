import { readFile, readdir } from 'node:fs/promises';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export function excludedSourcePath(path) {
  const name = path.replaceAll('\\', '/');
  return name === 'RESEARCH.md'
    || name === 'tools/vendor/makecomapp.schema.json'
    || /^(node_modules|build|dist|\.git)\//.test(name)
    || /^tests\/fixtures\/(unicode|invalid)\//.test(name)
    || /^docs\/evidence\/raw\//.test(name)
    || /^deployments\/[^/]+\.local\.json$/.test(name);
}

function decodeAuthoredText(text) {
  const character = (number, original) => Number.isInteger(number) && number >= 0 && number <= 0x10ffff ? String.fromCodePoint(number) : original;
  return text
    .replace(/String\.(fromCharCode|fromCodePoint)\(\s*((?:0x[0-9a-f]+|[0-9]+)(?:\s*,\s*(?:0x[0-9a-f]+|[0-9]+))*)\s*\)/gi, (all, method, argumentsText) => {
      const values = argumentsText.split(',').map((number) => Number(number.trim()));
      if (method.toLowerCase() === 'fromcharcode') return String.fromCharCode(...values);
      return values.map((number) => character(number, all)).join('');
    })
    .replace(/\\u\{([0-9a-f]{1,6})\}/gi, (all, digits) => character(parseInt(digits, 16), all))
    .replace(/\\u([0-9a-f]{4})/gi, (all, digits) => character(parseInt(digits, 16), all))
    .replace(/&#x([0-9a-f]+);?/gi, (all, digits) => character(parseInt(digits, 16), all))
    .replace(/&#([0-9]+);?/g, (all, digits) => character(Number(digits), all))
    .replace(/&amp;/gi, '&')
    .replace(/&bsol;/gi, '\\');
}

export function checkLanguage(text, path = '<text>') {
  let current = text;
  for (let pass = 0; pass <= 12; pass += 1) {
    if (/\p{Script=Han}/u.test(current)) return [`${path}: English authored text required; Han characters found${pass ? ' after decoding' : ''}.`];
    const decoded = decodeAuthoredText(current);
    if (decoded === current) break;
    current = decoded;
  }
  return [];
}

export function isBinaryPath(path) {
  return /\.(?:png|jpe?g|gif|ico|webp|bmp|zip|gz|woff2?|ttf|otf|pdf)$/i.test(path);
}

export async function readTextTree(directory, { source = false } = {}) {
  const root = directory instanceof URL ? fileURLToPath(directory) : resolve(directory);
  const files = {};
  async function visit(current) {
    for (const entry of (await readdir(current, { withFileTypes: true })).sort((a, b) => a.name.localeCompare(b.name))) {
      const absolute = join(current, entry.name);
      const path = relative(root, absolute).replaceAll('\\', '/');
      if (source && excludedSourcePath(path + (entry.isDirectory() ? '/' : ''))) continue;
      if (entry.isSymbolicLink()) throw new Error(`Symbolic links are not permitted: ${path}`);
      if (entry.isDirectory()) await visit(absolute);
      else if (entry.isFile() && !isBinaryPath(path)) files[path] = await readFile(absolute, 'utf8');
    }
  }
  await visit(root);
  return files;
}

export async function scanLanguageTree(directory, options = {}) {
  return Object.entries(await readTextTree(directory, options)).flatMap(([path, text]) => checkLanguage(text, path));
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const errors = await scanLanguageTree(new URL('../', import.meta.url), { source: true });
  if (errors.length) throw new Error(errors.join('\n'));
  console.log('Authored source language checks passed.');
}
