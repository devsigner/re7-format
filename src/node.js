// Validator for Node: schemas are read from disk and compiled when the module is loaded.

import { readFileSync } from 'node:fs';
import Ajv2020 from 'ajv/dist/2020.js';
import { AJV_OPTIONS, SCHEMA_NAMES } from './schemas.js';
import { createValidator } from './validate.js';

export const schemas = Object.fromEntries(
  SCHEMA_NAMES.map((name) => [name, JSON.parse(readFileSync(new URL(`../schemas/${name}.schema.json`, import.meta.url), 'utf8'))]),
);

const ajv = new Ajv2020({ ...AJV_OPTIONS, schemas: Object.values(schemas) });
const checks = Object.fromEntries(SCHEMA_NAMES.map((name) => [name, ajv.getSchema(schemas[name].$id)]));

/** (bytes: Uint8Array) => Promise<{ valid, summary, issues }> */
export const validate = createValidator({ checks, schemas });
