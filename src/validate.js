// Validates a .re7 archive, or its JSON variant, held in memory. Runs in Node and in browsers.

import { ArchiveError, IMAGE_PATH, JSON_FILES, LIMITS, isKnownMethod, isZip, listEntries, readEntry } from './archive.js';
import { FORMAT_VERSION, checkRules } from './rules.js';
import { checkSchema, findUnknownFields, isObject } from './structure.js';

const SCHEMA_OF = {
  'manifest.json': 'manifest',
  'ingredients.json': 'ingredients',
  'recipes.json': 'recipes',
  'userData.json': 'user-data',
};

const REQUIRED_FILES = JSON_FILES.filter((name) => name !== 'userData.json');

// Added by macOS when a folder is compressed: not worth a warning
const SYSTEM_FILE = /(^|\/)(__MACOSX\/|\.DS_Store$)/;

const NOT_READABLE_AS_RE7 = new Set(['not-re7', 'missing-version', 'newer-version', 'unsupported-version']);

// Problems listed for each code: a hostile file could hold millions
const MAX_PER_CODE = 1000;

const isUnsafePath = (name) =>
  name.startsWith('/') || name.includes('\\') || name.includes('\0') || /^[a-z]:\//i.test(name) || name.split('/').includes('..');

const startsWith = (bytes, signature, offset = 0) => signature.every((byte, n) => bytes[offset + n] === byte);
const RIFF = [0x52, 0x49, 0x46, 0x46];
const WEBP = [0x57, 0x45, 0x42, 0x50];

const imageType = (bytes) => {
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return 'jpg';
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return 'png';
  if (startsWith(bytes, RIFF) && startsWith(bytes, WEBP, 8)) return 'webp';
  return 'unknown';
};

const extensionOf = (name) => name.split('.').pop().toLowerCase().replace('jpeg', 'jpg');

const pointer = (path) => path.map((key) => `/${String(key).replaceAll('~', '~0').replaceAll('/', '~1')}`).join('');

const parseJson = (bytes) => {
  const hasBom = startsWith(bytes, [0xef, 0xbb, 0xbf]);
  // fatal: a broken encoding must not silently become « � »
  const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  return { value: JSON.parse(text), hasBom };
};

const readJsonFiles = async (bytes, entries, add) => {
  const documents = {};
  for (const name of JSON_FILES) {
    const entry = entries.get(name);
    if (!entry) continue;
    try {
      const { value, hasBom } = parseJson(await readEntry(bytes, entry));
      documents[name] = value;
      if (hasBom) add('warning', 'json-bom', name);
    } catch (error) {
      if (error instanceof ArchiveError) add('error', error.code, name, [], error.params);
      else add('error', 'invalid-json', name);
    }
  }
  return documents;
};

// One image at a time, never kept: an archive may hold 300 MB of them
const checkImages = async (bytes, entries, add) => {
  for (const [name, entry] of entries) {
    if (!IMAGE_PATH.test(name)) continue;
    try {
      const found = imageType(await readEntry(bytes, entry));
      if (found !== extensionOf(name)) add('warning', 'image-type-mismatch', name, [], { found });
    } catch (error) {
      if (!(error instanceof ArchiveError)) throw error;
      add('error', error.code, name, [], error.params);
    }
  }
};

/** Keeps the entries of the format, by name, and reports the others. Nothing is inflated here. */
const selectEntries = (list, add) => {
  const entries = new Map();
  const names = new Set();
  let total = 0;
  let images = 0;
  for (const entry of list) {
    const { name, size } = entry;
    const isJson = JSON_FILES.includes(name);
    const isImage = IMAGE_PATH.test(name);
    if (names.has(name)) {
      add('error', 'duplicate-file', name);
      continue;
    }
    names.add(name);
    if (!isJson && !isImage) {
      if (entry.encrypted) add('error', 'file-encrypted', name);
      if (!isKnownMethod(entry)) add('error', 'file-compression', name, [], { method: entry.method });
      if (isUnsafePath(name)) add('error', 'unsafe-path', name);
      else if (!name.endsWith('/') && !SYSTEM_FILE.test(name)) add('warning', 'unknown-file', name);
      continue;
    }
    entries.set(name, entry);
    total += size;
    if (isImage) images += 1;
    const limit = isJson ? LIMITS.jsonBytes : LIMITS.imageBytes;
    if (size > limit) throw new ArchiveError('file-too-large', { file: name, limit });
  }
  if (total > LIMITS.totalBytes) throw new ArchiveError('content-too-large', { limit: LIMITS.totalBytes });
  if (images > LIMITS.images) throw new ArchiveError('too-many-images', { limit: LIMITS.images });
  return entries;
};

const readArchive = async (bytes, add) => {
  if (bytes.length > LIMITS.archiveBytes) throw new ArchiveError('archive-too-large', { limit: LIMITS.archiveBytes });
  const list = listEntries(bytes);
  const entries = selectEntries(list, add);
  const missing = REQUIRED_FILES.filter((name) => !entries.has(name));
  if (missing.includes('manifest.json') && list.some(({ name }) => /^[^/]+\/manifest\.json$/.test(name))) add('error', 'nested-files', '');
  for (const name of missing) add('error', 'missing-file', name);
  const documents = await readJsonFiles(bytes, entries, add);
  await checkImages(bytes, entries, add);
  const images = new Set([...entries.keys()].filter((name) => IMAGE_PATH.test(name)));
  return { documents, archive: { images, hasUserData: entries.has('userData.json') } };
};

/** Splits the JSON variant into the documents an archive would hold. */
const readJsonVariant = (bytes, add) => {
  if (bytes.length > LIMITS.jsonVariantBytes) throw new ArchiveError('archive-too-large', { limit: LIMITS.jsonVariantBytes });
  let parsed;
  try {
    parsed = parseJson(bytes);
  } catch {
    throw new ArchiveError('unreadable');
  }
  if (parsed.hasBom) add('warning', 'json-bom', '');
  if (!isObject(parsed.value)) throw new ArchiveError('not-re7');
  // `extensions` is reserved and ignored
  const { ingredients, recipes, userData, extensions: _reserved, ...manifest } = parsed.value;
  return {
    documents: {
      'manifest.json': manifest,
      'ingredients.json': ingredients === undefined ? {} : { ingredients },
      'recipes.json': recipes === undefined ? {} : { recipes },
      ...(userData === undefined || userData === null ? {} : { 'userData.json': userData }),
    },
  };
};

const versionProblem = (version) => {
  if (typeof version !== 'number') return ['missing-version', {}];
  if (version > FORMAT_VERSION) return ['newer-version', { value: version, supported: FORMAT_VERSION }];
  if (version < 1 || !Number.isInteger(version)) return ['unsupported-version', { value: version }];
  return null;
};

const summarize = (documents, archive) => {
  const manifest = documents['manifest.json'];
  const recipes = documents['recipes.json']?.recipes;
  const ingredients = documents['ingredients.json']?.ingredients;
  const remoteImages = Array.isArray(recipes) ? recipes.filter((recipe) => isObject(recipe?.image)).length : 0;
  return {
    container: archive ? 'archive' : 'json',
    kind: typeof manifest.kind === 'string' ? manifest.kind : null,
    version: manifest.version,
    recipes: Array.isArray(recipes) ? recipes.length : 0,
    ingredients: Array.isArray(ingredients) ? ingredients.length : 0,
    images: archive ? archive.images.size : 0,
    remoteImages,
  };
};

/**
 * `checks`: compiled schemas by name; `schemas`: the same schemas as plain objects.
 * The caller compiles them, since a web page must not (no eval under its security policy).
 */
export const createValidator = ({ checks, schemas }) => {
  const looksLikeDate = (value) => new RegExp(schemas.common.$defs.date.pattern).test(value);

  const run = async (bytes, add) => {
    const { documents, archive } = isZip(bytes) ? await readArchive(bytes, add) : readJsonVariant(bytes, add);
    const manifest = documents['manifest.json'];
    if (manifest === undefined) return null;
    if (!isObject(manifest) || manifest.format !== 're7') throw new ArchiveError('not-re7');
    const versionError = versionProblem(manifest.version);
    // Rules of an unknown version are unknown too: nothing else can be said
    if (versionError) throw new ArchiveError(...versionError);

    for (const [name, document] of Object.entries(documents)) {
      const schema = SCHEMA_OF[name];
      checkSchema(checks[schema], document, (code, path, params) => add('error', code, name, path, params));
      findUnknownFields(schemas, schemas[schema], document, (code, path, params) => add('warning', code, name, path, params));
    }
    checkRules(
      {
        manifest,
        ingredients: documents['ingredients.json'],
        recipes: documents['recipes.json'],
        userData: documents['userData.json'],
        archive,
        looksLikeDate,
        units: schemas.common.$defs.unit.enum,
        kinds: schemas.common.$defs.kind.enum,
      },
      add,
    );
    return summarize(documents, archive);
  };

  return async (bytes) => {
    const issues = [];
    const counts = new Map();
    let truncated = false;
    const inArchive = isZip(bytes);
    const location = (file, path) => {
      if (inArchive) return path.length > 0 ? `${file}#${pointer(path)}` : file;
      const full = file === 'userData.json' ? ['userData', ...path] : path;
      return full.length > 0 ? `#${pointer(full)}` : '';
    };
    const add = (severity, code, file, path = [], params = {}) => {
      const count = (counts.get(code) ?? 0) + 1;
      counts.set(code, count);
      if (count > MAX_PER_CODE) {
        truncated = true;
        return;
      }
      issues.push({ severity, code, location: location(file, path), params });
    };
    let summary = null;
    try {
      summary = await run(bytes, add);
    } catch (error) {
      if (!(error instanceof ArchiveError)) throw error;
      // Not a file this specification describes: anything found so far would be misleading
      if (NOT_READABLE_AS_RE7.has(error.code)) {
        issues.length = 0;
        truncated = false;
      }
      const { file = '', ...params } = error.params;
      add('error', error.code, file, [], params);
    }
    issues.sort((a, b) => a.severity.localeCompare(b.severity));
    return { valid: issues.every(({ severity }) => severity !== 'error'), summary, truncated, issues };
  };
};
