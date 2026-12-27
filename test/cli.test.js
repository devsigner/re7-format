import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, truncateSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { ROOT, loadExample, zipOf } from './helpers.js';

const run = (...args) => {
  const { status, stdout, stderr } = spawnSync(process.execPath, ['bin/re7-validate.js', ...args], { cwd: fileURLToPath(ROOT), encoding: 'utf8' });
  return { status, stdout, stderr };
};

describe('re7-validate', () => {
  let folder;
  const file = (name) => join(folder, name);

  before(() => {
    folder = mkdtempSync(join(tmpdir(), 're7-format-'));
    const files = loadExample('recipe-share');
    writeFileSync(file('warning.re7'), zipOf({ ...files, 'notes.txt': 'x' }));
    files['recipes.json'].recipes[0].ingredients.forEach((line) => { line.unit = 'cup'; });
    files['recipes.json'].recipes[0].ingredients.push(...files['recipes.json'].recipes[0].ingredients);
    writeFileSync(file('invalid.re7'), zipOf(files));
    writeFileSync(file('hostile.re7'), zipOf({ ...loadExample('recipe-share'), 'a\x1b[2K\r\u202e\x9b✔ valid': 'x', ['b'.repeat(5000)]: 'x' }));
    writeFileSync(file('huge.re7'), '');
    truncateSync(file('huge.re7'), 101 * 1024 * 1024);
  });
  after(() => rmSync(folder, { recursive: true }));

  it('accepts a valid file', () => {
    const { status, stdout } = run('examples/backup.re7');
    assert.equal(status, 0);
    assert.match(stdout, /✔ examples\/backup\.re7: valid/);
  });

  it('locates errors, and shortens a long list of the same one', () => {
    const { status, stdout } = run(file('invalid.re7'));
    assert.equal(status, 1);
    assert.match(stdout, /error \[unknown-value\] recipes\.json#\/recipes\/0\/ingredients\/0\/unit: Value not allowed: "cup"/);
    assert.match(stdout, /… and 5 more/);
  });

  it('accepts warnings, unless --strict', () => {
    assert.equal(run(file('warning.re7')).status, 0);
    assert.equal(run('--strict', file('warning.re7')).status, 1);
  });

  it('prints every problem as JSON', () => {
    const { status, stdout } = run('--json', file('invalid.re7'), 'examples/recipe-share.json');
    const [invalid, valid] = JSON.parse(stdout);
    assert.equal(status, 1);
    assert.equal(invalid.issues.length, 10);
    assert.ok(invalid.issues[0].message);
    assert.equal(valid.valid, true);
  });

  it('never sends control characters or endless names of a file to the terminal', () => {
    const { stdout } = run(file('hostile.re7'));
    assert.doesNotMatch(stdout, /[\x00-\x09\x0b-\x1f\x7f-\x9f]/);
    assert.match(stdout, /a\\u\{1b\}\[2K\\u\{d\}\\u\{202e\}\\u\{9b\}✔ valid/);
    assert.ok(stdout.split('\n').every((line) => line.length <= 401));
    const json = run('--json', file('hostile.re7')).stdout;
    assert.doesNotMatch(json, /(?!\n)\p{C}/u);
    assert.ok(JSON.parse(json)[0].issues.some(({ location }) => location === 'a\x1b[2K\r\u202e\x9b✔ valid'));
  });

  it('refuses a file larger than any limit', () => {
    const { status, stdout } = run(file('huge.re7'));
    assert.equal(status, 1);
    assert.match(stdout, /larger than 100 MB/);
  });

  it('exits with 2 for a wrong usage or an unreadable file', () => {
    assert.equal(run().status, 2);
    assert.equal(run('--unknown').status, 2);
    assert.equal(run('missing.re7').status, 2);
    assert.equal(run('missing.re7', file('invalid.re7')).status, 2);
    assert.equal(run('--help').status, 0);
  });
});
