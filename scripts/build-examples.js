// Builds the example files from the unpacked folders of examples/.

import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { buffer } from 'node:stream/consumers';
import yazl from 'yazl';

const EXAMPLES = new URL('../examples/', import.meta.url);
// Fixed, so that rebuilding does not change the archives. A zip holds local times: `npm run examples` sets the time zone
const DATE = new Date('2026-12-27T10:00:00Z');

const archiveOf = (name) => {
  const folder = new URL(`${name}/`, EXAMPLES);
  const zip = new yazl.ZipFile();
  const files = readdirSync(folder, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && !entry.name.startsWith('.'))
    .map((entry) => (entry.parentPath.endsWith('images') ? `images/${entry.name}` : entry.name))
    .sort();
  for (const file of files) {
    // Images are already compressed
    zip.addBuffer(readFileSync(new URL(file, folder)), file, { mtime: DATE, mode: 0o100644, compress: file.endsWith('.json') });
  }
  zip.end();
  return buffer(zip.outputStream);
};

const jsonVariantOf = (name) => {
  const read = (file) => JSON.parse(readFileSync(new URL(`${name}/${file}`, EXAMPLES), 'utf8'));
  const { recipes } = read('recipes.json');
  // A JSON file cannot hold an image
  const withoutImages = recipes.map(({ image: _image, ...recipe }) => recipe);
  const manifest = read('manifest.json');
  return { ...manifest, counts: { ...manifest.counts, images: 0 }, ...read('ingredients.json'), recipes: withoutImages };
};

for (const name of ['recipe-share', 'backup']) writeFileSync(new URL(`${name}.re7`, EXAMPLES), await archiveOf(name));
writeFileSync(new URL('recipe-share.json', EXAMPLES), `${JSON.stringify(jsonVariantOf('recipe-share'), null, 2)}\n`);
