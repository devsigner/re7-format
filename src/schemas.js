// Shared by the command line and the page build, so that both check exactly the same rules.

import { _ } from 'ajv';
import names from 'ajv/dist/compile/names.js';

export const SCHEMA_NAMES = ['common', 'manifest', 'ingredients', 'recipes', 'user-data'];

/** Ajv gives up on a document beyond this number of errors: millions of them would fill the memory. */
export const MAX_SCHEMA_ERRORS = 10_000;

const N = names.default;

const stopWhenFlooded = {
  keyword: 'stopWhenFlooded',
  code: ({ gen, it }) =>
    gen.if(_`${N.errors} >= ${MAX_SCHEMA_ERRORS}`, () => {
      gen.assign(_`${it.validateName}.errors`, N.vErrors);
      gen.return(false);
    }),
};

/** The same schema, where each item of a list first checks the number of errors. */
const bounded = (schema) => {
  if (Array.isArray(schema)) return schema.map(bounded);
  if (typeof schema !== 'object' || schema === null) return schema;
  const copy = Object.fromEntries(Object.entries(schema).map(([key, value]) => [key, bounded(value)]));
  return copy.items ? { ...copy, items: { stopWhenFlooded: true, ...copy.items } } : copy;
};

/** Compiles the checks, by schema name. `Ajv`: the class to use; `options`: added to the ones of the format. */
export const compileSchemas = (Ajv, schemas, options = {}) => {
  // allErrors: the report lists every problem, not only the first one
  const ajv = new Ajv({
    allErrors: true,
    allowUnionTypes: true,
    strictTypes: false,
    strictRequired: false,
    ...options,
    keywords: [stopWhenFlooded],
    schemas: Object.values(schemas).map(bounded),
  });
  const ids = Object.fromEntries(Object.entries(schemas).filter(([name]) => name !== 'common').map(([name, { $id }]) => [name, $id]));
  return { ajv, ids };
};
