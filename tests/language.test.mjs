import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, mkdir, mkdtemp, writeFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { checkLanguage, scanLanguageTree } from '../tools/check-language.mjs';

const fixture = JSON.parse(await readFile(new URL('./fixtures/unicode/roundtrip.json', import.meta.url), 'utf8'));
const character = fixture.query[0];
const escaped = '\\' + 'u' + character.charCodeAt(0).toString(16);
const supplementary = fixture.records[1].title.slice(0, 2);

test('accepts English authored text and non-Han Unicode punctuation', () => {
  assert.deepEqual(checkLanguage('Search queries - complete results', 'src/labels.json'), []);
});

test('rejects literal Han in comments, labels, hints and errors', () => {
  for (const name of ['comment.js', 'label.json', 'hint.json', 'error.js']) {
    assert.ok(checkLanguage(character, name).some((message) => message.includes(name)));
  }
  assert.ok(checkLanguage(supplementary, 'src/label.json').length);
});

test('rejects escaped Han and supplementary characters after decoding', () => {
  assert.ok(checkLanguage(escaped, 'src/label.json').length);
  assert.ok(checkLanguage('\\' + escaped, 'src/label.json').length);
  const pair = [...supplementary.split('')].map((unit) => '\\' + 'u' + unit.charCodeAt(0).toString(16)).join('');
  assert.ok(checkLanguage(pair, 'src/error.js').length);
  const point = '\\' + 'u{' + supplementary.codePointAt(0).toString(16) + '}';
  assert.ok(checkLanguage(point, 'src/error.js').length);
});

test('rejects decimal and hexadecimal HTML entities, including nested entities', () => {
  const decimal = '&#' + character.codePointAt(0) + ';';
  const hex = '&#x' + supplementary.codePointAt(0).toString(16) + ';';
  assert.ok(checkLanguage(decimal, 'docs/SETUP.md').length);
  assert.ok(checkLanguage(hex, 'docs/SETUP.md').length);
  assert.ok(checkLanguage(decimal.replace('&', '&amp;'), 'docs/SETUP.md').length);
});

test('rejects constant character construction that conceals authored Han text', () => {
  const basic = 'String.' + 'fromCharCode(' + character.charCodeAt(0) + ')';
  const extended = 'String.' + 'fromCodePoint(0x' + supplementary.codePointAt(0).toString(16) + ')';
  assert.ok(checkLanguage(basic, 'src/labels.js').length);
  assert.ok(checkLanguage(extended, 'src/labels.js').length);
});

test('allows fixture data only through explicit source-tree exclusions', async () => {
  const base = new URL('../build/', import.meta.url);
  await mkdir(base, { recursive: true });
  const directory = await mkdtemp(new URL('language-test-', base));
  try {
    await mkdir(join(directory, 'tests/fixtures/unicode'), { recursive: true });
    await writeFile(join(directory, 'tests/fixtures/unicode/input.json'), JSON.stringify(fixture));
    await writeFile(join(directory, 'tests/authored.test.mjs'), character);
    await writeFile(join(directory, 'RESEARCH.md'), character);
    const errors = await scanLanguageTree(directory, { source: true });
    assert.equal(errors.length, 1);
    assert.match(errors[0], /authored\.test\.mjs/);
    assert.equal((await scanLanguageTree(directory)).length, 3);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test('excludes raw evidence in source mode while checking authored evidence summaries', async () => {
  const base = new URL('../build/', import.meta.url);
  await mkdir(base, { recursive: true });
  const directory = await mkdtemp(new URL('language-evidence-test-', base));
  try {
    await mkdir(join(directory, 'docs/evidence/raw'), { recursive: true });
    const screenshot = Buffer.concat([Buffer.from([255, 216]), Buffer.from(character), Buffer.from([255, 217])]);
    await writeFile(join(directory, 'docs/evidence/raw/native-proof.jpg'), screenshot);
    await writeFile(join(directory, 'docs/evidence/summary.md'), character);
    const errors = await scanLanguageTree(directory, { source: true });
    assert.equal(errors.length, 1);
    assert.match(errors[0], /docs\/evidence\/summary\.md/);
    // Binary screenshots are skipped instead of being decoded as authored text.
    assert.equal((await scanLanguageTree(directory)).length, 1);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
