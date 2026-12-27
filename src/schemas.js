// Shared by the command line and the page build, so that both check exactly the same rules.

export const SCHEMA_NAMES = ['common', 'manifest', 'ingredients', 'recipes', 'user-data'];

// allErrors: the report lists every problem, not only the first one
export const AJV_OPTIONS = { allErrors: true, allowUnionTypes: true, strictTypes: false, strictRequired: false };
