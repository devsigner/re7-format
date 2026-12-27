// Validator for Node: schemas are read from disk and compiled when the module is loaded.

import { readFileSync } from 'node:fs';
import Ajv2020 from 'ajv/dist/2020.js';
import { SCHEMA_NAMES, compileSchemas } from './schemas.js';
import { createValidator } from './validate.js';

export const schemas = Object.fromEntries(
  SCHEMA_NAMES.map((name) => [name, JSON.parse(readFileSync(new URL(`../schemas/${name}.schema.json`, import.meta.url), 'utf8'))]),
);

const { ajv, ids } = compileSchemas(Ajv2020, schemas);
const checks = Object.fromEntries(Object.entries(ids).map(([name, id]) => [name, ajv.getSchema(id)]));

/** (bytes: Uint8Array) => Promise<{ valid, summary, truncated, issues }> */
export const validate = createValidator({ checks, schemas });
