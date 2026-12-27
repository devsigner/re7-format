// One case per rule, made by altering a valid example. Shared with the test of the web page.

import { loadExample, jsonOf, makeZip, zipOf } from './helpers.js';

const IMAGE = 'images/0d6a5c1e-3f0b-4b7e-8a55-6c1d2e9f4a10.jpg';

/** Alters a copy of an example, then zips it. */
const altered = (example, change, options) => () => {
  const files = loadExample(example);
  const replaced = change(files);
  return zipOf(replaced ?? files, options);
};
const share = (change, options) => altered('recipe-share', change, options);
const backup = (change) => altered('backup', change);
const recipe = (change) => share((files) => void change(files['recipes.json'].recipes[0], files));
const ingredient = (change) => share((files) => void change(files['ingredients.json'].ingredients[0], files));
const manifest = (change) => share((files) => void change(files['manifest.json']));
const userData = (change) => backup((files) => void change(files['userData.json'], files));
/** Replaces the zip entry of one file. */
const entry = (name, options, content) => () =>
  makeZip(Object.entries(loadExample('recipe-share')).map(([key, value]) => (key === name ? [key, content ?? value, options] : [key, value])));
const json = (change) => () => {
  const files = loadExample('recipe-share');
  delete files['recipes.json'].recipes[0].image;
  const document = { ...files['manifest.json'], ...files['ingredients.json'], ...files['recipes.json'] };
  document.counts.images = 0;
  return jsonOf(change(document) ?? document);
};
const truncated = (bytes) => () => share(() => {})().slice(0, bytes);

const R = 'recipes.json#/recipes/0';
const I = 'ingredients.json#/ingredients/0';

// [name, expected code, expected location, function returning the bytes]
export const ERRORS = [
  // File
  ['text file', 'unreadable', '', () => jsonOf('hello')],
  ['empty file', 'unreadable', '', () => new Uint8Array()],
  ['JSON that is not an object', 'not-re7', '', () => jsonOf([])],
  ['another JSON', 'not-re7', '', () => jsonOf({ name: 'x' })],
  ['bytes before the zip', 'unreadable', '', share(() => {}, { prefix: 'junk' })],
  // Zip
  ['truncated archive', 'zip-damaged', '', truncated(4000)],
  ['archive reduced to its signature', 'zip-damaged', '', truncated(4)],
  ['directory shorter than declared', 'zip-damaged', '', share(() => {}, { count: 9 })],
  ['last entry longer than the directory', 'zip-damaged', '', share(() => {}, { lastExtra: 256 })],
  ['ZIP64 archive', 'zip64', '', share(() => {}, { count: 0xffff })],
  ['ZIP64 entry', 'zip64', '', entry('recipes.json', { offset: 0xffffffff })],
  ['entry outside the file', 'file-damaged', 'recipes.json', entry('recipes.json', { offset: 0x7fffffff })],
  ['entry pointing at something else', 'file-damaged', 'recipes.json', entry('recipes.json', { offset: 5 })],
  ['encrypted entry', 'file-encrypted', 'recipes.json', entry('recipes.json', { flags: 0x801 })],
  ['unknown compression', 'file-compression', 'recipes.json', entry('recipes.json', { method: 12 })],
  ['size understated', 'file-damaged', 'recipes.json', entry('recipes.json', { size: 10 })],
  ['size overstated', 'file-damaged', 'recipes.json', entry('recipes.json', { size: 100_000 })],
  ['wrong size of a stored entry', 'file-damaged', IMAGE, entry(IMAGE, { method: 0, size: 10 })],
  ['wrong checksum', 'file-crc', IMAGE, entry(IMAGE, { crc: 1 })],
  ['corrupted deflate data', 'file-damaged', 'recipes.json', () => {
    const bytes = share(() => {})();
    const at = Buffer.from(bytes).indexOf('recipes.json') + 'recipes.json'.length;
    bytes.fill(0xff, at, at + 20);
    return bytes;
  }],
  ['JSON file too large', 'file-too-large', 'recipes.json', entry('recipes.json', { size: 21 * 1024 * 1024 })],
  ['image too large', 'file-too-large', IMAGE, entry(IMAGE, { size: 6 * 1024 * 1024 })],
  ['image too large in a folder with a capital', 'file-too-large', 'Images/big.jpg', () => makeZip([...Object.entries(loadExample('recipe-share')), ['Images/big.jpg', 'x', { size: 6 * 1024 * 1024 }]])],
  ['misplaced image in a folder with a capital', 'file-damaged', 'Images/y.jpg', () => makeZip([...Object.entries(loadExample('recipe-share')), ['Images/y.jpg', 'x', { offset: 0x7fffffff }]])],
  ['image path with a capital', 'bad-image-path', `${R}/image`, recipe((r) => void (r.image = 'Images/a.jpg'))],
  ['duplicate file', 'duplicate-file', 'recipes.json', () => {
    const entries = Object.entries(loadExample('recipe-share'));
    return makeZip([...entries, entries.find(([name]) => name === 'recipes.json')]);
  }],
  ['duplicate unknown file', 'duplicate-file', 'notes.txt', () => makeZip([...Object.entries(loadExample('recipe-share')), ['notes.txt', 'a'], ['notes.txt', 'b']])],
  ['encrypted unknown file', 'file-encrypted', 'notes.txt', () => makeZip([...Object.entries(loadExample('recipe-share')), ['notes.txt', 'a', { flags: 0x801 }]])],
  ['unknown file with an unknown compression', 'file-compression', 'notes.txt', () => makeZip([...Object.entries(loadExample('recipe-share')), ['notes.txt', 'a', { method: 12 }]])],
  ['path with a drive letter', 'unsafe-path', 'C:/evil', share((files) => ({ ...files, 'C:/evil': 'x' }))],
  ['path leaving the archive', 'unsafe-path', '../evil.txt', share((files) => ({ ...files, '../evil.txt': 'x' }))],
  ['absolute path', 'unsafe-path', '/etc/evil', share((files) => ({ ...files, '/etc/evil': 'x' }))],
  ['files in a folder', 'nested-files', '', share((files) => Object.fromEntries(Object.entries(files).map(([name, content]) => [`crepes/${name}`, content])))],
  ['missing file', 'missing-file', 'ingredients.json', share((files) => void delete files['ingredients.json'])],
  ['file name in capitals', 'missing-file', 'recipes.json', share(({ 'recipes.json': recipes, ...files }) => ({ ...files, 'Recipes.json': recipes }))],
  ['broken JSON', 'invalid-json', 'recipes.json', share((files) => ({ ...files, 'recipes.json': '{"recipes": [' }))],
  ['broken UTF-8', 'invalid-json', 'recipes.json', share((files) => ({ ...files, 'recipes.json': Uint8Array.from([0x22, 0xe9, 0x22]) }))],
  // Manifest
  ['wrong format', 'not-re7', '', manifest((m) => void (m.format = 'zip'))],
  ['no version', 'missing-version', '', manifest((m) => void delete m.version)],
  ['newer version', 'newer-version', '', manifest((m) => void (m.version = 5))],
  ['version 0', 'unsupported-version', '', manifest((m) => void (m.version = 0))],
  ['fractional version', 'unsupported-version', '', manifest((m) => void (m.version = 1.5))],
  ['unknown kind of file', 'unknown-value', 'manifest.json#/kind', manifest((m) => void (m.kind = 'menu'))],
  ['no export date', 'missing-field', 'manifest.json', manifest((m) => void delete m.exportedAt)],
  ['export on February 30', 'date-unknown-day', 'manifest.json#/exportedAt', manifest((m) => void (m.exportedAt = '2026-02-30T10:00:00Z'))],
  ['sender that is not an object', 'wrong-type', 'manifest.json#/sharedBy', manifest((m) => void (m.sharedBy = 'Camille'))],
  ['sender name that is not a string', 'wrong-type', 'manifest.json#/sharedBy/name', manifest((m) => void (m.sharedBy.name = 3))],
  ['wrong number of recipes', 'count-mismatch', 'manifest.json#/counts/recipes', manifest((m) => void (m.counts.recipes = 2))],
  ['wrong number of images', 'count-mismatch', 'manifest.json#/counts/images', manifest((m) => void (m.counts.images = 0))],
  // Ingredients
  ['bare list of ingredients', 'wrong-type', 'ingredients.json', share((files) => void (files['ingredients.json'] = []))],
  ['no list of ingredients', 'missing-field', 'ingredients.json', share((files) => void (files['ingredients.json'] = {}))],
  ['ingredient that is not an object', 'wrong-type', I, share((files) => void (files['ingredients.json'].ingredients[0] = 'Farine'))],
  ['ingredient without id', 'missing-field', I, ingredient((i) => void delete i.id)],
  ['blank ingredient name', 'blank-text', `${I}/name`, ingredient((i) => void (i.name = '  '))],
  ['unknown ingredient kind', 'unknown-value', `${I}/kind`, ingredient((i) => void (i.kind = 'boissons'))],
  ['cumulable as a string', 'wrong-type', `${I}/cumulable`, ingredient((i) => void (i.cumulable = 'yes'))],
  ['unknown allergen', 'unknown-value', `${I}/allergens/0`, ingredient((i) => void (i.allergens = ['celery']))],
  // Recipes
  ['slug that is not a string', 'wrong-type', `${I}/slug`, ingredient((i) => void (i.slug = 12))],
  ['search terms as a list', 'wrong-type', `${I}/searchTerms`, ingredient((i) => void (i.searchTerms = ['froment']))],
  ['bare list of recipes', 'wrong-type', 'recipes.json', share((files) => void (files['recipes.json'] = []))],
  ['no list of recipes', 'missing-field', 'recipes.json', share((files) => void (files['recipes.json'] = {}))],
  ['recipe that is not an object', 'wrong-type', R, share((files) => void (files['recipes.json'].recipes[0] = null))],
  ['recipe without id', 'missing-field', R, recipe((r) => void delete r.id)],
  ['duplicate recipe', 'duplicate-recipe', 'recipes.json#/recipes/1/id', share((files) => void files['recipes.json'].recipes.push(files['recipes.json'].recipes[0]))],
  ['empty title', 'blank-text', `${R}/title`, recipe((r) => void (r.title = ''))],
  ['author without tag', 'missing-field', `${R}/author`, recipe((r) => void delete r.author.tag)],
  ['author as a string', 'wrong-type', `${R}/author`, recipe((r) => void (r.author = 'Camille'))],
  ['no servings', 'out-of-range', `${R}/servings`, recipe((r) => void (r.servings = 0))],
  ['kind of servings that is not a string', 'wrong-type', `${R}/servingsKind`, recipe((r) => void (r.servingsKind = 4))],
  ['decimal preparation time', 'wrong-type', `${R}/prepTimeInMinutes`, recipe((r) => void (r.prepTimeInMinutes = 12.5))],
  ['negative cooking time', 'out-of-range', `${R}/cookTimeInMinutes`, recipe((r) => void (r.cookTimeInMinutes = -5))],
  ['too many servings', 'out-of-range', `${R}/servings`, recipe((r) => void (r.servings = 1001))],
  ['unknown course', 'unknown-value', `${R}/course`, recipe((r) => void (r.course = 'starter'))],
  ['week 54', 'out-of-range', `${R}/week`, recipe((r) => void (r.week = 54))],
  ['tag that is not a string', 'wrong-type', `${R}/tags/0`, recipe((r) => void (r.tags = [1]))],
  ['steps in one string', 'wrong-type', `${R}/steps`, recipe((r) => void (r.steps = 'Mélanger.'))],
  ['fractional rating', 'wrong-type', `${R}/averageRating`, recipe((r) => void (r.averageRating = 4.5))],
  ['no creation date', 'missing-field', R, recipe((r) => void delete r.createdAt)],
  ['date without a time zone', 'bad-date', `${R}/updatedAt`, recipe((r) => void (r.updatedAt = '2026-02-07T18:30:00'))],
  ['date in lower case', 'bad-date', `${R}/updatedAt`, recipe((r) => void (r.updatedAt = '2026-02-07t18:30:00z'))],
  ['day without a time', 'bad-date', `${R}/updatedAt`, recipe((r) => void (r.updatedAt = '2026-02-07'))],
  ['leap second', 'bad-date', `${R}/updatedAt`, recipe((r) => void (r.updatedAt = '2026-12-31T23:59:60Z'))],
  ['February 30', 'date-unknown-day', `${R}/updatedAt`, recipe((r) => void (r.updatedAt = '2026-02-30T10:00:00Z'))],
  ['image outside images/', 'bad-image-path', `${R}/image`, recipe((r) => void (r.image = 'photo.jpg'))],
  ['missing image', 'missing-image', `${R}/image`, recipe((r) => void (r.image = 'images/other.jpg'))],
  ['image without address', 'missing-field', `${R}/image`, recipe((r, files) => { r.image = {}; files['manifest.json'].counts.images = 0; })],
  ['image with a file address', 'bad-url', `${R}/image/url`, recipe((r, files) => { r.image = { url: 'file:///x.jpg' }; files['manifest.json'].counts.images = 0; })],
  ['recipe without ingredient list', 'missing-field', R, recipe((r) => void delete r.ingredients)],
  ['line that is not an object', 'wrong-type', `${R}/ingredients/0`, recipe((r) => void (r.ingredients[0] = 'Farine'))],
  ['line without ingredient', 'missing-field', `${R}/ingredients/0`, recipe((r) => void delete r.ingredients[0].ingredientId)],
  ['line without name', 'missing-field', `${R}/ingredients/0`, recipe((r) => void delete r.ingredients[0].name)],
  ['line without title', 'missing-field', `${R}/ingredients/0`, recipe((r) => void delete r.ingredients[0].title)],
  ['negative amount', 'out-of-range', `${R}/ingredients/0/amount`, recipe((r) => void (r.ingredients[0].amount = -1))],
  ['amount as a string', 'wrong-type', `${R}/ingredients/0/amount`, recipe((r) => void (r.ingredients[0].amount = '250'))],
  ['infinite amount', 'wrong-type', `${R}/ingredients/0/amount`, share((files) => ({ ...files, 'recipes.json': JSON.stringify(files['recipes.json']).replace('"amount":250', '"amount":1e999') }))],
  ['unknown unit', 'unknown-value', `${R}/ingredients/0/unit`, recipe((r) => void (r.ingredients[0].unit = 'cup'))],
  ['unit in decomposed form', 'unknown-value', `${R}/ingredients/0/unit`, recipe((r) => void (r.ingredients[0].unit = 'càc'.normalize('NFD')))],
  ['position out of range', 'out-of-range', `${R}/ingredients/0/position`, recipe((r) => void (r.ingredients[0].position = 10_001))],
  // Personal data
  ['personal data in a share', 'user-data-in-share', 'userData.json', share((files) => ({ ...files, 'userData.json': {} }))],
  ['personal data that is not an object', 'wrong-type', 'userData.json', backup((files) => void (files['userData.json'] = []))],
  ['menu that is not a list', 'wrong-type', 'userData.json#/menu', userData((u) => void (u.menu = {}))],
  ['100 meals', 'out-of-range', 'userData.json#/menu/0/counter', userData((u) => void (u.menu[0].counter = 100))],
  ['favourite without recipe', 'missing-field', 'userData.json#/favorites/0', userData((u) => void delete u.favorites[0].recipeId)],
  ['rating of 6', 'out-of-range', 'userData.json#/ratings/0/rating', userData((u) => void (u.ratings[0].rating = 6))],
  ['tick without ingredient', 'missing-field', 'userData.json#/recipeChecks/0', userData((u) => void delete u.recipeChecks[0].ingredientId)],
  ['article without id', 'missing-field', 'userData.json#/manualItems/0', userData((u) => void delete u.manualItems[0].id)],
  ['adjustment without hidden', 'missing-field', 'userData.json#/shoppingAdjustments/0', userData((u) => void delete u.shoppingAdjustments[0].hidden)],
  ['cupboard without unit', 'missing-field', 'userData.json#/cupboard/0', userData((u) => void delete u.cupboard[0].unit)],
  ['blank hidden author', 'blank-text', 'userData.json#/hiddenAuthors/0', userData((u) => void (u.hiddenAuthors = [' ']))],
  ['menu date without a time', 'bad-date', 'userData.json#/menu/0/addedAt', userData((u) => void (u.menu[0].addedAt = '2026-12-26'))],
  ['rating on February 30', 'date-unknown-day', 'userData.json#/ratings/0/ratedAt', userData((u) => void (u.ratings[0].ratedAt = '2026-02-30T10:00:00Z'))],
  // JSON variant
  ['JSON with an image path', 'image-in-json', '#/recipes/0/image', json((d) => void (d.recipes[0].image = IMAGE))],
  ['JSON share with personal data', 'user-data-in-share', '#/userData', json((d) => ({ ...d, userData: {} }))],
  ['JSON without recipes', 'missing-field', '', json((d) => void delete d.recipes)],
];

export const WARNINGS = [
  ['byte order mark', 'json-bom', 'manifest.json', share((files) => ({ ...files, 'manifest.json': `\ufeff${JSON.stringify(files['manifest.json'])}` }))],
  ['unknown file', 'unknown-file', 'notes.txt', share((files) => ({ ...files, 'notes.txt': 'x' }))],
  ['image of another type', 'unknown-file', 'images/a.gif', share((files) => ({ ...files, 'images/a.gif': 'GIF89a' }))],
  ['unknown field', 'unknown-field', `${R}/calories`, recipe((r) => void (r.calories = 300))],
  ['unknown nested field', 'unknown-field', `${R}/ingredients/1/brand`, recipe((r) => void (r.ingredients[1].brand = 'x'))],
  ['unused image', 'orphan-image', 'images/other.jpg', share((files) => ({ ...files, 'images/other.jpg': files[IMAGE] }))],
  ['PNG named .jpg', 'image-type-mismatch', IMAGE, share((files) => ({ ...files, [IMAGE]: Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]) }))],
  ['recipe id that is not a UUID', 'id-not-uuid', `${R}/id`, recipe((r) => void (r.id = 'crepes'))],
  ['ingredient id that is not a UUID', 'id-not-uuid', `${I}/id`, share((files) => {
    files['ingredients.json'].ingredients[0].id = 'farine';
    files['recipes.json'].recipes[0].ingredients[0].ingredientId = 'farine';
  })],
  ['repaired slug', 'slug-mismatch', 'ingredients.json#/ingredients/1/slug', share((files) => void (files['ingredients.json'].ingredients[1].slug = 'oeufs'))],
  ['duplicate ingredient', 'duplicate-ingredient', 'ingredients.json#/ingredients/5/id', share((files) => void files['ingredients.json'].ingredients.push(files['ingredients.json'].ingredients[0]))],
  ['unused ingredient', 'unused-ingredient', 'ingredients.json#/ingredients/0/id', recipe((r) => void r.ingredients.shift())],
  ['ingredient missing from the catalogue', 'ingredient-not-in-catalogue', `${R}/ingredients/0/ingredientId`, share((files) => void files['ingredients.json'].ingredients.shift())],
  ['author tag without @', 'author-tag-prefix', `${R}/author/tag`, recipe((r) => void (r.author.tag = 'camille'))],
  ['drinks in version 2', 'kind-needs-version-3', `${I}/kind`, share((files) => { files['manifest.json'].version = 2; files['ingredients.json'].ingredients[0].kind = 'drinks'; })],
  ['pinch in version 3', 'unit-needs-version-4', `${R}/ingredients/4/unit`, share((files) => void (files['manifest.json'].version = 3))],
  ['tin among the free articles of version 3', 'unit-needs-version-4', 'userData.json#/manualItems/0/unit', backup((files) => { files['manifest.json'].version = 3; files['userData.json'].manualItems[0].unit = 'boîte'; })],
  ['slice in the cupboard of version 3', 'unit-needs-version-4', 'userData.json#/cupboard/0/unit', backup((files) => { files['manifest.json'].version = 3; files['userData.json'].cupboard[0].unit = 'tranche'; })],
  ['backup without personal data', 'backup-without-user-data', 'manifest.json#/kind', backup((files) => void delete files['userData.json'])],
  ['drinks article in version 2', 'kind-needs-version-3', 'userData.json#/manualItems/0/kind', backup((files) => void (files['manifest.json'].version = 2))],
  ['cupboard with an unknown ingredient', 'ingredient-not-in-catalogue', 'userData.json#/cupboard/0/ingredientId', userData((u) => void (u.cupboard[0].ingredientId = 'x'))],
  ['tick with an unknown ingredient', 'ingredient-not-in-catalogue', 'userData.json#/recipeChecks/0/ingredientId', userData((u) => void (u.recipeChecks[0].ingredientId = 'x'))],
  ['name with an empty slug', 'empty-slug', `${I}/name`, ingredient((i) => void (i.name = '寿司'))],
  ['two names with the same slug', 'same-slug', 'ingredients.json#/ingredients/1/name', share((files) => void (files['ingredients.json'].ingredients[1].name = 'FARINE DE BLE'))],
  ['empty step', 'step-not-one-line', `${R}/steps/0`, recipe((r) => void (r.steps[0] = ' '))],
  ['step holding a line break', 'step-not-one-line', `${R}/steps/1`, recipe((r) => void (r.steps[1] = 'a\nb'))],
  ['unknown file with a colon', 'unknown-file', 'a:b.txt', share((files) => ({ ...files, 'a:b.txt': 'x' }))],
  ['favourite of an unknown recipe', 'unknown-recipe', 'userData.json#/favorites/0/recipeId', userData((u) => void (u.favorites[0].recipeId = 'x'))],
  ['menu without a date', 'missing-date', 'userData.json#/menu/0/addedAt', userData((u) => void delete u.menu[0].addedAt)],
  ['unknown unit in the cupboard', 'unknown-item-unit', 'userData.json#/cupboard/0/unit', userData((u) => void (u.cupboard[0].unit = 'g.'))],
  ['unknown kind of article', 'unknown-item-kind', 'userData.json#/manualItems/0/kind', userData((u) => void (u.manualItems[0].kind = 'Boissons'))],
  ['line key of version 1', 'legacy-line-key', 'userData.json#/shoppingAdjustments/0/lineKey', userData((u) => void (u.shoppingAdjustments[0].lineKey = 'x:kg'))],
  ['line key ending with a length unit', 'legacy-line-key', 'userData.json#/shoppingAdjustments/0/lineKey', userData((u) => void (u.shoppingAdjustments[0].lineKey = 'x:cm'))],
];

const APP_DATES = { createdAt: '2026-02-06T09:00:00.123Z', updatedAt: '2026-02-07T18:30:00.456Z' };

// Files as the known producers write them, with invented data
export const ACCEPTED = [
  ['nulls for absent fields, milliseconds', backup((files) => {
    Object.assign(files['recipes.json'].recipes[0], APP_DATES, { prepTimeInMinutes: null, cookTimeInMinutes: null, week: null, averageRating: null });
    files['manifest.json'].sharedBy = null;
  })],
  ['version 3 without the units of version 4', share((files) => {
    files['manifest.json'].version = 3;
    files['recipes.json'].recipes[0].ingredients[4].unit = 'piece';
  })],
  ['version 1, streamed sizes, manifest last, offset dates', () => {
    const files = loadExample('backup');
    const { 'manifest.json': head, ...others } = files;
    Object.assign(head, { version: 1, exportedAt: '2026-12-27T11:00:00+01:00' });
    Object.assign(files['ingredients.json'].ingredients[5], { kind: 'drinks', slug: 'tomates---a1b2' });
    files['recipes.json'].recipes[0].author.tag = '@AnneSophie';
    files['userData.json'].shoppingAdjustments[0].lineKey = 'x:kg';
    return makeZip([...Object.entries(others), ['manifest.json', head]].map(([name, content]) => [name, content, { streamed: true }]));
  }],
  ['stored entries dated 1980, dates without fractions', () =>
    makeZip(Object.entries(loadExample('recipe-share')).map(([name, content]) => [name, content, { method: 0 }]), { date: 0x21 })],
  ['folder entries and macOS files', share((files) => ({ ...files, 'images/': '', '__MACOSX/._recipes.json': 'x', 'images/.DS_Store': 'x' }))],
  ['remote image in an archive', recipe((r, files) => { r.image = { url: 'https://example.com/a.jpg' }; files['manifest.json'].counts.images = 0; delete files[IMAGE]; })],
  ['image used twice', share((files) => {
    const [first] = files['recipes.json'].recipes;
    files['recipes.json'].recipes.push({ ...first, id: '0d6a5c1e-3f0b-4b7e-8a55-6c1d2e9f4a12' });
    files['manifest.json'].counts = { recipes: 2, images: 2 };
  })],
  ['empty line title', recipe((r) => void (r.ingredients[0].title = ''))],
  ['empty share', () => {
    const files = loadExample('recipe-share');
    return zipOf({ 'manifest.json': { ...files['manifest.json'], counts: null }, 'ingredients.json': { ingredients: [] }, 'recipes.json': { recipes: [] } });
  }],
  ['JSON variant with reserved extensions', json((d) => ({ ...d, extensions: { example: { a: 1 } } }))],
];
