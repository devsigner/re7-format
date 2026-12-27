// Structure of a document: runs its JSON Schema and turns what Ajv reports into problems.
// Each function reports through `report(code, path, params)`.

export const isObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);

const parsePointer = (pointer) => pointer.split('/').slice(1).map((key) => key.replaceAll('~1', '/').replaceAll('~0', '~'));

// By the start of the pattern: the schemas are the only place where patterns are written
const PATTERN_CODES = { '\\S': 'blank-text', '^\\d{4}-': 'bad-date', '^images/': 'bad-image-path', '^https?://': 'bad-url' };

const patternCode = (pattern) => {
  const start = Object.keys(PATTERN_CODES).find((prefix) => pattern.startsWith(prefix));
  if (!start) throw new Error(`No problem code for the pattern ${pattern}`);
  return PATTERN_CODES[start];
};

const SCHEMA_ISSUES = {
  required: ({ params }) => ['missing-field', { field: params.missingProperty }],
  type: ({ params }) => ['wrong-type', { expected: [params.type].flat().join(' / ') }],
  enum: (_, value) => ['unknown-value', { value }],
  const: (_, value) => ['unknown-value', { value }],
  pattern: ({ params }, value) => [patternCode(params.pattern), { value }],
  minimum: ({ params }, value) => ['out-of-range', { value, bound: `≥ ${params.limit}` }],
  maximum: ({ params }, value) => ['out-of-range', { value, bound: `≤ ${params.limit}` }],
};

export const checkSchema = (check, document, report) => {
  if (check(document)) return;
  const { errors } = check;
  const wrongType = new Set(errors.filter(({ keyword }) => keyword === 'type').map(({ instancePath }) => instancePath));
  for (const error of errors) {
    // A value of the wrong type is not in the list of allowed values either: one problem, reported once
    if (error.keyword === 'enum' && wrongType.has(error.instancePath)) continue;
    const path = parsePointer(error.instancePath);
    const value = path.reduce((parent, key) => parent?.[key], document);
    const [code, params] = SCHEMA_ISSUES[error.keyword](error, value);
    report(code, path, params);
  }
};

const resolve = (schemas, schema) => (schema?.$ref ? schemas.common.$defs[schema.$ref.split('/').pop()] : schema);

/** Reports the fields that the schema does not describe: consumers ignore them. */
export const findUnknownFields = (schemas, rawSchema, value, report, path = []) => {
  const schema = resolve(schemas, rawSchema);
  if (Array.isArray(value) && schema?.items) {
    value.forEach((item, n) => findUnknownFields(schemas, schema.items, item, report, [...path, n]));
  } else if (isObject(value) && schema?.properties) {
    for (const [key, child] of Object.entries(value)) {
      if (Object.hasOwn(schema.properties, key)) findUnknownFields(schemas, schema.properties[key], child, report, [...path, key]);
      else report('unknown-field', [...path, key], { field: key });
    }
  }
};
