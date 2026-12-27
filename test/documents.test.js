// The specification, the schemas and the examples must tell the same story.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { IMAGE_PATH, LIMITS, listEntries, readEntry } from '../src/archive.js';
import { schemas, validate } from '../src/node.js';
import { FORMAT_VERSION, slugify } from '../src/rules.js';
import { ROOT, jsonOf, loadExample, readText, zipOf } from './helpers.js';

const rfc = readText('rfc/re7-format.md');
const extract = (name) => JSON.parse(rfc.split(`<!-- example: ${name} -->`)[1].match(/```json\n([\s\S]*?)```/)[1]);
const firstColumn = (marker) =>
  rfc.split(`<!-- ${marker} -->`)[1].split('\n\n')[0].trim().split('\n').slice(2).map((row) => row.match(/^\| `([^`]+)`/)[1]);
const section = (title) => rfc.split(new RegExp(`^#{2,3} ${title}`, 'm'))[1].split(/^## /m)[0];

describe('specification', () => {
  it('has valid extracts', async () => {
    const image = Object.entries(loadExample('recipe-share')).find(([name]) => name.startsWith('images/'));
    const common = { 'ingredients.json': extract('ingredients'), 'recipes.json': extract('recipes'), [image[0]]: image[1] };
    const share = await validate(zipOf({ 'manifest.json': extract('manifest'), ...common }));
    assert.deepEqual(share.issues, []);
    const backup = await validate(zipOf({ 'manifest.json': { ...extract('manifest'), kind: 'backup' }, ...common, 'userData.json': extract('user-data') }));
    assert.deepEqual(backup.issues, []);
    assert.deepEqual((await validate(jsonOf(extract('json')))).issues, []);
  });

  for (const list of ['unit', 'course', 'kind', 'allergen']) {
    it(`lists the same values as the schema: ${list}`, () => {
      assert.deepEqual(firstColumn(`list: ${list}`), schemas.common.$defs[list].enum.filter((value) => value !== null));
    });
  }

  it('has the same patterns wherever one is written twice', () => {
    const { date, optionalDate } = schemas.common.$defs;
    assert.equal(optionalDate.pattern, date.pattern);
    const inSchema = new RegExp(schemas.recipes.properties.recipes.items.properties.image.pattern);
    for (const path of ['images/a.jpg', 'images/A_b-1.x.JPEG', 'images/a.webp', 'images/a.PnG', 'images/a.gif', 'images/é.jpg', 'images/a/b.jpg', 'images/.jpg', 'a.jpg']) {
      assert.equal(inSchema.test(path), IMAGE_PATH.test(path), path);
    }
    // Known difference: see IMAGE_PATH
    assert.equal(inSchema.test('Images/a.jpg'), false);
    assert.equal(IMAGE_PATH.test('Images/a.jpg'), true);
  });

  it('computes the slugs it shows', () => {
    const rows = rfc.split('<!-- slugs -->')[1].split('\n\n')[0].trim().split('\n').slice(2);
    assert.ok(rows.length > 2);
    for (const row of rows) {
      const [, name, slug] = row.match(/^\| `(.+?)` \| `(.+?)` \|/);
      assert.equal(slugify(name), slug);
    }
  });

  it('documents every field of the schemas', () => {
    const fields = (schema) =>
      Object.entries(schema?.properties ?? {}).flatMap(([name, child]) => [name, ...fields(child), ...fields(child.items)]);
    const tables = { manifest: '3\\. ', ingredients: '4\\. ', recipes: '5\\. ', 'user-data': '6\\. ' };
    for (const [name, title] of Object.entries(tables)) {
      const text = section(title);
      for (const field of fields(schemas[name])) assert.match(text, new RegExp(`[\`.]${field}\``), `${name}: ${field}`);
    }
  });

  it('states the limits and the version the validator applies', () => {
    const limits = section('14\\.1 Limits');
    for (const [label, bytes] of [['Archive', 'archiveBytes'], ['Each JSON file, decompressed', 'jsonBytes'], ['Each image, decompressed', 'imageBytes'], ['Whole known content, decompressed', 'totalBytes'], ['JSON variant', 'jsonVariantBytes']]) {
      assert.ok(limits.includes(`| ${label} | ${LIMITS[bytes] / 1024 / 1024} MB |`), label);
    }
    assert.ok(limits.includes(`| Images | ${LIMITS.images} |`));
    assert.ok(rfc.includes(`| Format version | **${FORMAT_VERSION}** |`));
    assert.equal(schemas.manifest.properties.version.maximum, FORMAT_VERSION);
  });

  it('has no broken internal link', () => {
    const anchors = new Set([...rfc.matchAll(/^#+ (.+)$/gm)].map(([, title]) => title.toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu, '').replace(/ /g, '-')));
    for (const [, anchor] of rfc.matchAll(/\]\(#([^)]+)\)/g)) assert.ok(anchors.has(anchor), anchor);
  });
});

describe('example archives', () => {
  for (const name of ['recipe-share', 'backup']) {
    it(`${name}.re7 holds the files of its folder`, async () => {
      const bytes = new Uint8Array(readFileSync(new URL(`examples/${name}.re7`, ROOT)));
      const content = {};
      for (const entry of listEntries(bytes)) {
        const data = await readEntry(bytes, entry);
        content[entry.name] = entry.name.endsWith('.json') ? JSON.parse(new TextDecoder().decode(data)) : Buffer.from(data);
      }
      assert.deepEqual(content, loadExample(name));
    });
  }

  it('recipe-share.json holds the same recipe, without its image', () => {
    const files = loadExample('recipe-share');
    const document = JSON.parse(readText('examples/recipe-share.json'));
    const [{ image, ...recipe }] = files['recipes.json'].recipes;
    assert.ok(image);
    assert.deepEqual(document.recipes, [recipe]);
    assert.deepEqual(document.ingredients, files['ingredients.json'].ingredients);
  });
});
