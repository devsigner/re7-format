# Changelog

Two things have versions here: the **format**, written in the `version` field of every `.re7` file, and this **repository** (specification text, schemas, examples, validator, web page).

## Format

[Section 12 of the specification](rfc/re7-format.md#12-versions) is the reference. In short:

### Version 4

- 20 new units: `cm`, `mm`, `pincée`, `louche`, `verre`, `tasse`, `goutte`, `filet`, `noix`, `gousse`, `tranche`, `feuille`, `brin`, `branche`, `botte`, `bouquet`, `sachet`, `boîte`, `pot`, `paquet`.

### Version 3

- New ingredient kind `drinks`.

### Version 2

- `userData.json`: adjustments of the shopping list are kept per unit family (`…:mass` instead of `…:g` and `…:kg`), in the base unit of the family.

### Version 1

- First version: zip archive, `manifest.json`, `ingredients.json`, `recipes.json`, `userData.json`, `images/`, and the JSON variant.

## Repository

### 1.1.3 (2026-12-28)

- Specification, import: a removed line of an ingredient that is not cumulative stays removed when the ingredient of the device is. The format version does not change.

### 1.1.2 (2026-12-27)

- Specification, conversion from version 1: a removed line whose `hiddenBaseAmount` is absent or `null` stays removed, also when merged with another.
- Specification, import: the keys of `shoppingAdjustments` follow the ingredient the import ends up with. The format version does not change.

### 1.1.1 (2026-12-27)

- Specification, appendix A: Re7 now refuses a share whose `slug`, `searchTerms` or `servingsKind` is not a string, and ignores such a value in a backup. The format version does not change.

### 1.1.0 (2026-12-27)

- Specification, schemas, validator and examples of version 4 of the format.

### 1.0.1 (2026-12-27)

- Specification: preparation and cooking times were already whole minutes; it now says how to round a decimal one (12.5 becomes 13). The format version does not change.

### 1.0.0 (2026-12-27)

First publication.

- Specification of versions 1 to 3 of the format.
- JSON Schemas of each file.
- Examples: a share, a backup and the JSON variant.
- `re7-validate`, a command line validator.
- [Web page](https://devsigner.github.io/re7-format/) in English and French, with a validator that runs in the browser.
