import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { LIMITS } from '../src/archive.js';
import { MESSAGES, messageOf } from '../src/messages.js';
import { validate } from '../src/node.js';
import { dayExists, slugify } from '../src/rules.js';
import { ACCEPTED, ERRORS, WARNINGS } from './cases.js';
import { ROOT, loadExample, makeZip, zipOf } from './helpers.js';

const find = (report, code, location) => report.issues.find((issue) => issue.code === code && issue.location === location);
const describeIssues = (report) => JSON.stringify(report.issues, null, 1);

describe('examples', () => {
  for (const name of ['recipe-share.re7', 'backup.re7', 'recipe-share.json']) {
    it(`${name} is valid, without any warning`, async () => {
      const report = await validate(new Uint8Array(readFileSync(new URL(`examples/${name}`, ROOT))));
      assert.deepEqual(report.issues, []);
      assert.equal(report.valid, true);
    });
  }

  it('summarizes the backup', async () => {
    const { summary } = await validate(zipOf(loadExample('backup')));
    assert.deepEqual(summary, { container: 'archive', kind: 'backup', version: 3, recipes: 2, ingredients: 9, images: 2, remoteImages: 0 });
  });
});

describe('errors', () => {
  for (const [name, code, location, build] of ERRORS) {
    it(`${name}: ${code}`, async () => {
      const report = await validate(build());
      assert.equal(report.valid, false);
      assert.equal(find(report, code, location)?.severity, 'error', describeIssues(report));
    });
  }

  it('reports nothing else about a newer version', async () => {
    const files = loadExample('recipe-share');
    files['manifest.json'].version = 4;
    files['recipes.json'].recipes[0].title = '';
    const report = await validate(zipOf({ ...files, 'notes.txt': 'x' }));
    assert.deepEqual(report.issues.map(({ code }) => code), ['newer-version']);
  });

  it('reports every problem of a file, errors first', async () => {
    const files = loadExample('recipe-share');
    Object.assign(files['recipes.json'].recipes[0], { title: '', servings: 0, id: 'crepes' });
    const { issues } = await validate(zipOf(files));
    assert.deepEqual(issues.map(({ code }) => code), ['blank-text', 'out-of-range', 'id-not-uuid']);
  });

  it('does not blame the other files for a missing or broken one', async () => {
    const codes = async (change) => {
      const files = loadExample('backup');
      change(files);
      return (await validate(zipOf(files))).issues.map(({ code }) => code);
    };
    assert.deepEqual(await codes((files) => { files['recipes.json'] = '{'; }), ['invalid-json']);
    assert.deepEqual(await codes((files) => { delete files['recipes.json']; }), ['missing-file']);
    assert.deepEqual(await codes((files) => { delete files['ingredients.json']; }), ['missing-file']);
    assert.deepEqual(await codes((files) => { files['recipes.json'].recipes.push(files['recipes.json'].recipes[0]); files['manifest.json'].counts = { recipes: 3, images: 3 }; }), ['duplicate-recipe']);
  });

  it('survives a small file holding millions of errors', async () => {
    const files = loadExample('recipe-share');
    const flood = (item) => `[${`${item},`.repeat(5_000_000)}${item}]`;
    const nested = JSON.stringify({ recipes: [{ ...files['recipes.json'].recipes[0], tags: ['FLOOD'] }] }).replace('["FLOOD"]', flood(0));
    for (const recipes of [`{"recipes":${flood(0)}}`, `{"recipes":${flood('{}')}}`, nested]) {
      const report = await validate(zipOf({ ...files, 'recipes.json': recipes }));
      assert.equal(report.valid, false);
      assert.equal(report.truncated, true);
      assert.ok(report.issues.length < 10_000);
    }
  });

  it('refuses a content too large in total, and too many images, from the declared sizes', async () => {
    const images = (count, size) =>
      Array.from({ length: count }, (_, n) => [`images/${n}.jpg`, 'x', { method: 0, size }]);
    const codes = async (entries) => (await validate(makeZip(entries))).issues.map(({ code }) => code);
    assert.deepEqual(await codes(images(61, LIMITS.imageBytes)), ['content-too-large']);
    assert.deepEqual(await codes(images(LIMITS.images + 1, 1)), ['too-many-images']);
  });

  it('refuses a file larger than the limits', async () => {
    const archive = new Uint8Array(LIMITS.archiveBytes + 1);
    archive.set([0x50, 0x4b, 0x03, 0x04]);
    assert.equal((await validate(archive)).issues[0].code, 'archive-too-large');
    assert.equal((await validate(new Uint8Array(LIMITS.jsonVariantBytes + 1))).issues[0].code, 'archive-too-large');
  });
});

describe('warnings', () => {
  for (const [name, code, location, build] of WARNINGS) {
    it(`${name}: ${code}`, async () => {
      const report = await validate(build());
      assert.equal(report.valid, true, describeIssues(report));
      assert.equal(find(report, code, location)?.severity, 'warning', describeIssues(report));
    });
  }
});

describe('accepted files', () => {
  for (const [name, build] of ACCEPTED) {
    it(name, async () => {
      const report = await validate(build());
      assert.equal(report.valid, true, describeIssues(report));
    });
  }
});

describe('messages', () => {
  it('has the same codes in English and in French', () => {
    assert.deepEqual(Object.keys(MESSAGES.fr), Object.keys(MESSAGES.en));
  });

  it('has a case for every code, except the one that only a crafted header triggers', async () => {
    const tested = new Set([...ERRORS, ...WARNINGS].map(([, code]) => code));
    const elsewhere = ['archive-too-large', 'content-too-large', 'too-many-images', 'zip-multipart'];
    assert.deepEqual(Object.keys(MESSAGES.en).filter((code) => !tested.has(code)).sort(), elsewhere);
  });

  it('writes a sentence for every reported problem', async () => {
    for (const [name, , , build] of [...ERRORS, ...WARNINGS]) {
      for (const issue of (await validate(build())).issues) {
        for (const language of ['en', 'fr']) assert.doesNotMatch(messageOf(issue, language), /undefined|\[object/, name);
      }
    }
  });
});

it('refuses an archive split into several parts', async () => {
  const bytes = zipOf(loadExample('recipe-share'));
  bytes[bytes.length - 22 + 4] = 1;
  assert.equal((await validate(bytes)).issues[0].code, 'zip-multipart');
});

it('knows which days exist', () => {
  assert.equal(dayExists('2024-02-29T00:00:00Z'), true);
  assert.equal(dayExists('2026-02-29T00:00:00Z'), false);
  assert.equal(dayExists('2026-04-31T00:00:00Z'), false);
  assert.equal(dayExists('0050-01-31T00:00:00Z'), true);
});

it('computes slugs', () => {
  assert.equal(slugify('  Crème fraîche (30 %) '), 'creme-fraiche-30');
});
