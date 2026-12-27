// Rules that a JSON Schema cannot express: calendar, links between files, and every warning.
// Each rule reports through `add(severity, code, file, path, params)`.

import { IMAGE_PATH } from './archive.js';

export const FORMAT_VERSION = 3;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CONVERTIBLE_UNITS = ['g', 'kg', 'ml', 'cl', 'dl', 'l', 'càc', 'càs'];

const isObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);
const isText = (value) => typeof value === 'string' && value.trim() !== '';

/** Items of a list that are objects, with their index; anything else is reported by the schema. */
const objects = (list) => (Array.isArray(list) ? [...list.entries()].filter(([, item]) => isObject(item)) : []);

export const slugify = (text) =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

/** The schema checks the shape of a date; this tells whether the day exists (no February 30). */
export const dayExists = (date) => {
  const [year, month, day] = date.slice(0, 10).split('-').map(Number);
  const probe = new Date(Date.UTC(2000, month - 1, day));
  // setUTCFullYear: Date.UTC reads the years 0 to 99 as 1900 to 1999
  probe.setUTCFullYear(year, month - 1, day);
  return probe.getUTCMonth() === month - 1 && probe.getUTCDate() === day;
};

const checkDay = (add, file, path, value, looksLikeDate) => {
  if (typeof value === 'string' && looksLikeDate(value) && !dayExists(value)) add('error', 'date-unknown-day', file, path, { value });
};

const checkManifest = ({ manifest, looksLikeDate }, add) => {
  checkDay(add, 'manifest.json', ['exportedAt'], manifest.exportedAt, looksLikeDate);
};

const checkKindVersion = (add, version, file, path, kind) => {
  if (kind === 'drinks' && version < 3) add('warning', 'kind-needs-version-3', file, path, { value: kind });
};

const checkIngredients = ({ manifest, ingredients, recipes, userData }, add) => {
  const used = new Set([
    ...objects(recipes?.recipes).flatMap(([, recipe]) => objects(recipe.ingredients).map(([, line]) => line.ingredientId)),
    ...objects(userData?.manualItems).map(([, item]) => item.ingredientId),
    ...objects(userData?.cupboard).map(([, item]) => item.ingredientId),
  ]);
  const seen = new Set();
  for (const [n, ingredient] of objects(ingredients?.ingredients)) {
    const at = (key) => ['ingredients', n, key];
    const warn = (code, key, params) => add('warning', code, 'ingredients.json', at(key), params);
    checkKindVersion(add, manifest.version, 'ingredients.json', at('kind'), ingredient.kind);
    if (isText(ingredient.id)) {
      if (!UUID.test(ingredient.id)) warn('id-not-uuid', 'id', { value: ingredient.id });
      if (seen.has(ingredient.id)) warn('duplicate-ingredient', 'id', { value: ingredient.id });
      else if (manifest.kind === 'recipes' && !used.has(ingredient.id)) warn('unused-ingredient', 'id', { value: ingredient.id });
      seen.add(ingredient.id);
    }
    if (isText(ingredient.name) && typeof ingredient.slug === 'string' && ingredient.slug !== slugify(ingredient.name)) {
      warn('slug-mismatch', 'slug', { value: ingredient.slug, expected: slugify(ingredient.name) });
    }
  }
};

const checkImage = ({ archive }, add, path, image, referenced) => {
  if (typeof image !== 'string') return;
  referenced.push(image);
  if (!IMAGE_PATH.test(image)) return;
  if (!archive) add('error', 'image-in-json', 'recipes.json', path, { value: image });
  else if (!archive.images.has(image)) add('error', 'missing-image', 'recipes.json', path, { value: image });
};

const checkRecipes = (context, add) => {
  const { recipes, ingredients, looksLikeDate } = context;
  const catalogue = new Set(objects(ingredients?.ingredients).map(([, ingredient]) => ingredient.id));
  const seen = new Set();
  const referenced = [];
  for (const [n, recipe] of objects(recipes?.recipes)) {
    const at = (...keys) => ['recipes', n, ...keys];
    if (isText(recipe.id)) {
      if (!UUID.test(recipe.id)) add('warning', 'id-not-uuid', 'recipes.json', at('id'), { value: recipe.id });
      if (seen.has(recipe.id)) add('error', 'duplicate-recipe', 'recipes.json', at('id'), { value: recipe.id });
      seen.add(recipe.id);
    }
    if (isText(recipe.author?.tag) && !recipe.author.tag.startsWith('@')) {
      add('warning', 'author-tag-prefix', 'recipes.json', at('author', 'tag'), { value: recipe.author.tag });
    }
    for (const key of ['createdAt', 'updatedAt']) checkDay(add, 'recipes.json', at(key), recipe[key], looksLikeDate);
    checkImage(context, add, at('image'), recipe.image, referenced);
    for (const [k, line] of objects(recipe.ingredients)) {
      if (isText(line.ingredientId) && !catalogue.has(line.ingredientId)) {
        add('warning', 'ingredient-not-in-catalogue', 'recipes.json', at('ingredients', k, 'ingredientId'), { value: line.ingredientId });
      }
    }
  }
  return { recipeIds: seen, referenced };
};

// Declared counts reveal an incomplete archive
const checkCounts = ({ manifest, archive }, add, { recipeIds, referenced }) => {
  const { recipes, images } = isObject(manifest.counts) ? manifest.counts : {};
  const compare = (key, declared, found) => {
    if (Number.isInteger(declared) && declared !== found) add('error', 'count-mismatch', 'manifest.json', ['counts', key], { declared, found });
  };
  compare('recipes', recipes, recipeIds.size);
  if (archive) compare('images', images, referenced.length);
};

const checkOrphanImages = ({ archive }, add, { referenced }) => {
  if (!archive) return;
  const known = new Set(referenced);
  for (const name of archive.images) if (!known.has(name)) add('warning', 'orphan-image', name, []);
};

const checkItem = ({ manifest, units, kinds }, add, path, item) => {
  if (typeof item.unit === 'string' && !units.includes(item.unit)) {
    add('warning', 'unknown-item-unit', 'userData.json', [...path, 'unit'], { value: item.unit });
  }
  if (typeof item.kind === 'string' && !kinds.includes(item.kind)) {
    add('warning', 'unknown-item-kind', 'userData.json', [...path, 'kind'], { value: item.kind });
  }
  checkKindVersion(add, manifest.version, 'userData.json', [...path, 'kind'], item.kind);
};

const checkUserData = (context, add, { recipeIds }) => {
  const { manifest, userData, looksLikeDate } = context;
  if (!isObject(userData)) return;
  for (const [list, dateKey] of [['menu', 'addedAt'], ['favorites', 'addedAt'], ['ratings', 'ratedAt'], ['recipeChecks', null]]) {
    for (const [n, entry] of objects(userData[list])) {
      if (isText(entry.recipeId) && !recipeIds.has(entry.recipeId)) {
        add('warning', 'unknown-recipe', 'userData.json', [list, n, 'recipeId'], { value: entry.recipeId });
      }
      if (!dateKey) continue;
      if (entry[dateKey] === undefined || entry[dateKey] === null) add('warning', 'missing-date', 'userData.json', [list, n, dateKey]);
      checkDay(add, 'userData.json', [list, n, dateKey], entry[dateKey], looksLikeDate);
    }
  }
  for (const list of ['manualItems', 'cupboard']) {
    for (const [n, item] of objects(userData[list])) checkItem(context, add, [list, n], item);
  }
  for (const [n, { lineKey }] of objects(userData.shoppingAdjustments)) {
    const separator = typeof lineKey === 'string' ? lineKey.lastIndexOf(':') : -1;
    if (manifest.version >= 2 && separator > 0 && CONVERTIBLE_UNITS.includes(lineKey.slice(separator + 1))) {
      add('warning', 'legacy-line-key', 'userData.json', ['shoppingAdjustments', n, 'lineKey'], { value: lineKey });
    }
  }
};

export const checkRules = (context, add) => {
  const { manifest, userData, archive } = context;
  checkManifest(context, add);
  checkIngredients(context, add);
  const found = checkRecipes(context, add);
  checkCounts(context, add, found);
  checkOrphanImages(context, add, found);
  // In an archive the file itself is forbidden in a share, whatever it holds
  const hasUserData = archive ? archive.hasUserData : userData !== undefined && userData !== null;
  if (manifest.kind === 'recipes' && hasUserData) add('error', 'user-data-in-share', 'userData.json', []);
  if (manifest.kind === 'backup' && !hasUserData) add('warning', 'backup-without-user-data', 'manifest.json', ['kind']);
  checkUserData(context, add, found);
};
