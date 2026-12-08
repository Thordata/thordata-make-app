import test from 'node:test';
import assert from 'node:assert/strict';
import { generateApp } from '../tools/generate.mjs';
import { loadProfile } from '../tools/profiles.mjs';

// Make rejects SDK code files above 1 MB per file, measured after decompression.
const MAX_CODE_FILE_BYTES = 1_000_000;

function strings(value, path = '', output = []) {
  if (typeof value === 'string') output.push({ value, location: path });
  else if (Array.isArray(value)) value.forEach((entry, index) => strings(entry, `${path}[${index}]`, output));
  else if (value && typeof value === 'object') for (const [key, entry] of Object.entries(value)) strings(entry, `${path}.${key}`, output);
  return output;
}

async function applications() {
  const output = [];
  for (const environment of ['test', 'production']) output.push({ environment, files: await generateApp(loadProfile(environment)) });
  return output;
}

test('IML never relies on backslash escapes inside string literals', async () => {
  for (const { environment, files } of await applications()) {
    for (const [path, contents] of Object.entries(files)) {
      if (!path.endsWith('.json')) continue;
      for (const { value, location } of strings(JSON.parse(contents))) {
        assert.ok(!value.includes('\\"'), `${environment}:${path}${location} contains an escaped double quote, which Make IML does not decode`);
        assert.ok(!value.includes("\\'"), `${environment}:${path}${location} contains an escaped single quote; keep literal payloads free of apostrophes instead`);
        for (const match of value.matchAll(/parseJSON\(([^)]*)\)/g)) {
          const argument = match[1].trim();
          if (argument.startsWith('"')) assert.fail(`${environment}:${path}${location} passes a double-quoted literal to parseJSON: ${match[0]}`);
          if (argument.startsWith("'")) {
            const literal = argument.slice(1, argument.lastIndexOf("'"));
            assert.doesNotThrow(() => JSON.parse(literal), `${environment}:${path}${location} passes an invalid JSON literal to parseJSON: ${match[0]}`);
          }
        }
      }
    }
  }
});

test('generated code files stay below the Make per-file upload limit', async () => {
  for (const { environment, files } of await applications()) {
    for (const [path, contents] of Object.entries(files)) {
      const bytes = Buffer.byteLength(contents, 'utf8');
      assert.ok(bytes < MAX_CODE_FILE_BYTES, `${environment}:${path} is ${bytes} bytes and would be rejected by the Make SDK uploader`);
    }
  }
});
