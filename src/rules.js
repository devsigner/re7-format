// Rules that a JSON Schema cannot express: calendar, links between files, and every warning.
// Each rule reports through `add(severity, code, file, path, params)`.

import { IMAGE_PATH } from './archive.js';
import { isObject } from './structure.js';

export const FORMAT_VERSION = 4;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CONVERTIBLE_UNITS = ['g', 'kg', 'ml', 'cl', 'dl', 'l', 'càc', 'càs', 'cm', 'mm'];

const UNITS_SINCE_VERSION_4 = [
  'cm', 'mm', 'pincée', 'louche', 'verre', 'tasse', 'goutte', 'filet', 'noix', 'gousse', 'tranche',
  'feuille', 'brin', 'branche', 'botte', 'bouquet', 'sachet', 'boîte', 'pot', 'paquet',
];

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

const checkUnitVersion = (add, version, file, path, unit) => {
  if (version < 4 && UNITS_SINCE_VERSION_4.includes(unit)) add('warning', 'unit-needs-version-4', file, path, { value: unit });
};

/** Two names with the same slug are one ingredient on import; an empty slug tells nothing apart. */
const checkSlugOf = (name, id, idBySlug, warn) => {
  const slug = slugify(name);
  if (slug === '') warn('empty-slug', 'name', { value: name });
  else if (idBySlug.has(slug) && idBySlug.get(slug) !== id) warn('same-slug', 'name', { value: name, slug });
  else idBySlug.set(slug, id);
};

const checkIngredients = ({ manifest, ingredients, recipes, userData }, add) => {
  const used = new Set([
    ...objects(recipes?.recipes).flatMap(([, recipe]) => objects(recipe.ingredients).map(([, line]) => line.ingredientId)),
    ...objects(userData?.manualItems).map(([, item]) => item.ingredientId),
    ...objects(userData?.cupboard).map(([, item]) => item.ingredientId),
  ]);
  const seen = new Set();
  const idBySlug = new Map();
  for (const [n, ingredient] of objects(ingredients?.ingredients)) {
    const at = (key) => ['ingredients', n, key];
    const warn = (code, key, params) => add('warning', code, 'ingredients.json', at(key), params);
    checkKindVersion(add, manifest.version, 'ingredients.json', at('kind'), ingredient.kind);
    if (isText(ingredient.id)) {
      if (!UUID.test(ingredient.id)) warn('id-not-uuid', 'id', { value: ingredient.id });
      if (seen.has(ingredient.id)) warn('duplicate-ingredient', 'id', { value: ingredient.id });
      else if (manifest.kind === 'recipes' && Array.isArray(recipes?.recipes) && !used.has(ingredient.id)) warn('unused-ingredient', 'id', { value: ingredient.id });
      seen.add(ingredient.id);
    }
    if (isText(ingredient.name) && isText(ingredient.id)) checkSlugOf(ingredient.name, ingredient.id, idBySlug, warn);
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

const checkSteps = (add, path, steps) => {
  if (!Array.isArray(steps)) return;
  steps.forEach((step, n) => {
    if (typeof step === 'string' && (step.trim() === '' || /[\r\n]/.test(step))) add('warning', 'step-not-one-line', 'recipes.json', [...path, n]);
  });
};

/** Reports an `ingredientId` that the catalogue does not hold. Without a readable catalogue, nothing can be said. */
const checkInCatalogue = ({ ingredients }, add) => {
  const list = ingredients?.ingredients;
  const catalogue = new Set(objects(list).map(([, ingredient]) => ingredient.id));
  return (file, path, { ingredientId }) => {
    if (Array.isArray(list) && isText(ingredientId) && !catalogue.has(ingredientId)) {
      add('warning', 'ingredient-not-in-catalogue', file, [...path, 'ingredientId'], { value: ingredientId });
    }
  };
};

const checkRecipes = (context, add, checkIngredientId) => {
  const { manifest, recipes, looksLikeDate } = context;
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
    checkSteps(add, at('steps'), recipe.steps);
    for (const [k, line] of objects(recipe.ingredients)) {
      checkIngredientId('recipes.json', at('ingredients', k), line);
      checkUnitVersion(add, manifest.version, 'recipes.json', at('ingredients', k, 'unit'), line.unit);
    }
  }
  return { count: recipes.recipes.length, recipeIds: seen, referenced };
};

// Declared counts reveal an incomplete archive
const checkCounts = ({ manifest, archive }, add, { count, referenced }) => {
  const { recipes, images } = isObject(manifest.counts) ? manifest.counts : {};
  const compare = (key, declared, found) => {
    if (Number.isInteger(declared) && declared !== found) add('error', 'count-mismatch', 'manifest.json', ['counts', key], { declared, found });
  };
  compare('recipes', recipes, count);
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
  checkUnitVersion(add, manifest.version, 'userData.json', [...path, 'unit'], item.unit);
};

const checkUserData = (context, add, checkIngredientId, found) => {
  const { manifest, userData, looksLikeDate } = context;
  if (!isObject(userData)) return;
  for (const [list, dateKey] of [['menu', 'addedAt'], ['favorites', 'addedAt'], ['ratings', 'ratedAt'], ['recipeChecks', null]]) {
    for (const [n, entry] of objects(userData[list])) {
      if (found && isText(entry.recipeId) && !found.recipeIds.has(entry.recipeId)) {
        add('warning', 'unknown-recipe', 'userData.json', [list, n, 'recipeId'], { value: entry.recipeId });
      }
      if (list === 'recipeChecks') checkIngredientId('userData.json', [list, n], entry);
      if (!dateKey) continue;
      if (entry[dateKey] === undefined || entry[dateKey] === null) add('warning', 'missing-date', 'userData.json', [list, n, dateKey]);
      checkDay(add, 'userData.json', [list, n, dateKey], entry[dateKey], looksLikeDate);
    }
  }
  for (const list of ['manualItems', 'cupboard']) {
    for (const [n, item] of objects(userData[list])) {
      checkItem(context, add, [list, n], item);
      checkIngredientId('userData.json', [list, n], item);
    }
  }
  for (const [n, { lineKey }] of objects(userData.shoppingAdjustments)) {
    const separator = typeof lineKey === 'string' ? lineKey.lastIndexOf(':') : -1;
    if (manifest.version >= 2 && separator > 0 && CONVERTIBLE_UNITS.includes(lineKey.slice(separator + 1))) {
      add('warning', 'legacy-line-key', 'userData.json', ['shoppingAdjustments', n, 'lineKey'], { value: lineKey });
    }
  }
};

export const checkRules = (context, add) => {
  const { manifest, recipes, userData, archive } = context;
  const checkIngredientId = checkInCatalogue(context, add);
  checkManifest(context, add);
  checkIngredients(context, add);
  // Without a readable list of recipes, comparing it with the rest would only add false problems
  const found = Array.isArray(recipes?.recipes) ? checkRecipes(context, add, checkIngredientId) : null;
  if (found) {
    checkCounts(context, add, found);
    checkOrphanImages(context, add, found);
  }
  // In an archive the file itself is forbidden in a share, whatever it holds
  const hasUserData = archive ? archive.hasUserData : userData !== undefined && userData !== null;
  if (manifest.kind === 'recipes' && hasUserData) add('error', 'user-data-in-share', 'userData.json', []);
  if (manifest.kind === 'backup' && !hasUserData) add('warning', 'backup-without-user-data', 'manifest.json', ['kind']);
  checkUserData(context, add, checkIngredientId, found);
};
