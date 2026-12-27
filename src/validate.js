// Validates a .re7 archive, or its JSON variant, held in memory. Runs in Node and in browsers.

import { ArchiveError, IMAGE_PATH, JSON_FILES, LIMITS, isZip, listEntries, readEntry } from './archive.js';
import { FORMAT_VERSION, checkRules } from './rules.js';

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

const isObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);

const isUnsafePath = (name) =>
  name.startsWith('/') || name.includes('\\') || name.includes('\0') || /^[a-z]:/i.test(name) || name.split('/').includes('..');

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

const patternCode = (pattern) => {
  if (pattern === '\\S') return 'blank-text';
  if (pattern.startsWith('^images/')) return 'bad-image-path';
  if (pattern.startsWith('^https')) return 'bad-url';
  return 'bad-date';
};

/** Value found at a JSON pointer, shown in the messages. */
const valueAt = (document, instancePath) =>
  instancePath.split('/').slice(1).reduce((value, key) => value?.[key.replaceAll('~1', '/').replaceAll('~0', '~')], document);

const SCHEMA_ISSUES = {
  required: ({ params }) => ['missing-field', { field: params.missingProperty }],
  type: ({ params }) => ['wrong-type', { expected: [params.type].flat().join(' / ') }],
  enum: (_, value) => ['unknown-value', { value }],
  const: (_, value) => ['unknown-value', { value }],
  pattern: ({ params }, value) => [patternCode(params.pattern), { value }],
  minimum: ({ params }, value) => ['out-of-range', { value, bound: `≥ ${params.limit}` }],
  maximum: ({ params }, value) => ['out-of-range', { value, bound: `≤ ${params.limit}` }],
};

const resolve = (schemas, schema) => {
  if (!schema?.$ref) return schema;
  return schemas.common.$defs[schema.$ref.split('/').pop()];
};

/** Reports the fields that the schema does not describe: consumers ignore them. */
const findUnknownFields = (schemas, rawSchema, value, path, report) => {
  const schema = resolve(schemas, rawSchema);
  if (Array.isArray(value) && schema?.items) {
    value.forEach((item, n) => findUnknownFields(schemas, schema.items, item, [...path, n], report));
  } else if (isObject(value) && schema?.properties) {
    for (const [key, child] of Object.entries(value)) {
      if (Object.hasOwn(schema.properties, key)) findUnknownFields(schemas, schema.properties[key], child, [...path, key], report);
      else report([...path, key], key);
    }
  }
};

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

  const checkSchema = (name, document, add) => {
    const check = checks[SCHEMA_OF[name]];
    if (check(document)) return;
    const wrongType = new Set(check.errors.filter(({ keyword }) => keyword === 'type').map(({ instancePath }) => instancePath));
    for (const error of check.errors) {
      // A value of the wrong type is not in the list of allowed values either: one problem, reported once
      if (error.keyword === 'enum' && wrongType.has(error.instancePath)) continue;
      const [code, params] = SCHEMA_ISSUES[error.keyword](error, valueAt(document, error.instancePath));
      const path = error.instancePath.split('/').slice(1).map((key) => key.replaceAll('~1', '/').replaceAll('~0', '~'));
      add('error', code, name, path, params);
    }
  };

  const run = async (bytes, add) => {
    const { documents, archive } = isZip(bytes) ? await readArchive(bytes, add) : readJsonVariant(bytes, add);
    const manifest = documents['manifest.json'];
    if (manifest === undefined) return null;
    if (!isObject(manifest) || manifest.format !== 're7') throw new ArchiveError('not-re7');
    const versionError = versionProblem(manifest.version);
    // Rules of an unknown version are unknown too: nothing else can be said
    if (versionError) throw new ArchiveError(...versionError);

    for (const [name, document] of Object.entries(documents)) {
      checkSchema(name, document, add);
      findUnknownFields(schemas, schemas[SCHEMA_OF[name]], document, [], (path, field) => add('warning', 'unknown-field', name, path, { field }));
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
    const inArchive = isZip(bytes);
    const location = (file, path) => {
      if (inArchive) return path.length > 0 ? `${file}#${pointer(path)}` : file;
      const full = file === 'userData.json' ? ['userData', ...path] : path;
      return full.length > 0 ? `#${pointer(full)}` : '';
    };
    const add = (severity, code, file, path = [], params = {}) => {
      issues.push({ severity, code, location: location(file, path), params });
    };
    let summary = null;
    try {
      summary = await run(bytes, add);
    } catch (error) {
      if (!(error instanceof ArchiveError)) throw error;
      // Not a file this specification describes: anything found so far would be misleading
      if (NOT_READABLE_AS_RE7.has(error.code)) issues.length = 0;
      const { file = '', ...params } = error.params;
      add('error', error.code, file, [], params);
    }
    issues.sort((a, b) => a.severity.localeCompare(b.severity));
    return { valid: issues.every(({ severity }) => severity !== 'error'), summary, issues };
  };
};
