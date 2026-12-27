# The `.re7` Recipe Exchange Format

| | |
|---|---|
| Format version | **4** |
| Status | Stable |
| Date | 2026-12-28 |
| Author | Cedric Darricau |
| License | [CC BY 4.0](../LICENSE-docs) |

## Abstract

A `.re7` file carries cooking recipes, their ingredients and their pictures from one application to another. It is a zip archive holding a few JSON files and an `images/` folder. The same format serves two purposes: sharing recipes, and backing up a whole library with the personal data of its owner.

This document describes everything needed to write or read a `.re7` file.

It is written in the style of an RFC, but it is not a document of the IETF. The media type it uses is not registered with IANA.

## Contents

1. [Introduction](#1-introduction)
2. [Container](#2-container)
3. [`manifest.json`](#3-manifestjson)
4. [`ingredients.json`](#4-ingredientsjson)
5. [`recipes.json`](#5-recipesjson)
6. [`userData.json`](#6-userdatajson)
7. [`images/`](#7-images)
8. [Closed lists](#8-closed-lists)
9. [Rules between files](#9-rules-between-files)
10. [Algorithms](#10-algorithms)
11. [JSON variant](#11-json-variant)
12. [Versions](#12-versions)
13. [Import](#13-import)
14. [Security and privacy](#14-security-and-privacy)
15. [Creating an archive step by step](#15-creating-an-archive-step-by-step)

[Appendix A. What the Re7 application tolerates](#appendix-a-what-the-re7-application-tolerates)

## 1. Introduction

### 1.1 Requirement words

The key words "MUST", "MUST NOT", "SHOULD", "SHOULD NOT" and "MAY" are to be interpreted as described in [BCP 14](https://www.rfc-editor.org/info/bcp14) when, and only when, they appear in capitals.

### 1.2 Terms

- **Producer**: software that writes a `.re7` file.
- **Consumer**: software that reads one. **Re7** is the reference consumer.
- **Share**: a file whose `kind` is `recipes`. It holds recipes, and never personal data.
- **Backup**: a file whose `kind` is `backup`. It also holds the personal data of its owner.
- **Catalogue**: the list of ingredients in `ingredients.json`.

### 1.3 Conventions of the tables

- **Required** "yes": the field MUST be present and MUST NOT be `null`.
- **Required** "no": the field MAY be absent. `null` means the same as absent.
- **Text**: a string holding at least one character that is not white space.
- **String**: any string, possibly empty.
- **Integer**: a JSON number without a fractional part.
- **Date**: see [1.4](#14-dates).

Consumers MUST ignore fields they do not know. Producers SHOULD NOT add any.

### 1.4 Dates

A date is a string following [RFC 3339](https://www.rfc-editor.org/rfc/rfc3339), with these restrictions:

- the form is `YYYY-MM-DDThh:mm:ss`, then an optional fraction of 1 to 9 digits, then `Z` or an offset `+hh:mm` or `-hh:mm`;
- `T` and `Z` MUST be upper case, and the time zone MUST be present;
- the day MUST exist (no February 30), and seconds go from `00` to `59` (no leap second).

Valid: `2026-12-27T10:00:00Z`, `2026-12-27T11:00:00.250+01:00`. Invalid: `2026-12-27`, `2026-12-27T10:00:00`.

## 2. Container

A `.re7` file is a zip archive:

```
crepes.re7
├── manifest.json       what the file is: format, version, kind, origin
├── ingredients.json    catalogue of the ingredients used by the recipes
├── recipes.json        the recipes
├── userData.json       backup only
└── images/
    └── 0d6a5c1e-3f0b-4b7e-8a55-6c1d2e9f4a10.jpg
```

| File | Share | Backup |
|---|---|---|
| `manifest.json` | required | required |
| `ingredients.json` | required | required |
| `recipes.json` | required | required |
| `userData.json` | forbidden | recommended |
| `images/*` | optional | optional |

### 2.1 Zip rules

- The file MUST start with the bytes `50 4B 03 04`. Nothing may come before the first entry.
- Entries MUST be stored (method 0) or compressed with deflate (method 8). JSON files SHOULD be compressed. Images SHOULD be stored, since they are already compressed.
- The archive MUST NOT be encrypted, split into several parts, or need the ZIP64 extension to be read.
- The sizes and the CRC-32 of the central directory MUST be correct. A producer writing in streaming MAY leave them out of the local headers.
- Files MUST be at the root of the archive, as shown above, and not inside a parent folder.
- Names are case-sensitive, and MUST be unique. Those of the format only use ASCII characters; any other name SHOULD be in UTF-8.
- A name MUST NOT be absolute (`/…`, `C:/…`), hold a backslash or a NUL character, or hold a `..` segment.
- Consumers MUST ignore folder entries, whose name ends with `/`. Producers need not write any.
- The order of the entries has no meaning.
- Consumers MUST ignore files they do not know, without decompressing them. Producers SHOULD NOT add any.

### 2.2 JSON files

JSON files MUST be encoded in UTF-8. They SHOULD NOT start with a byte order mark.

### 2.3 Identification

| | |
|---|---|
| Extension | `.re7` |
| Media type | `application/vnd.re7+zip` |
| Apple uniform type identifier | `eu.re7.recipes`, conforming to `public.zip-archive` |

The file name is free. Recommended names are the slug of the title for one recipe (`crepes.re7`), and a dated name otherwise (`re7-recettes-2026-12-27.re7`).

## 3. `manifest.json`

| Field | Type | Required | Meaning |
|---|---|---|---|
| `format` | `"re7"` | yes | Identifies the format. |
| `version` | integer | yes | Version of the format, from 1 to 3. New files SHOULD use 3. See [12](#12-versions). |
| `kind` | `"recipes"` or `"backup"` | yes | Share or backup. |
| `exportedAt` | date | yes | When the file was written. |
| `sharedBy` | object | no | Who sent the file. |
| `sharedBy.name` | string | no | Name chosen by the sender, shown to the receiver. |
| `sharedBy.app` | string | no | Name of the producer. |
| `sharedBy.appVersion` | string | no | Version of the producer. |
| `counts` | object | no | Used to detect an incomplete file. Producers SHOULD write it. |
| `counts.recipes` | integer ≥ 0 | no | Number of recipes. |
| `counts.images` | integer ≥ 0 | no | Number of recipes whose `image` is a path. See [9](#9-rules-between-files). |

`sharedBy` is a declaration: nothing proves it.

<!-- example: manifest -->
```json
{
  "format": "re7",
  "version": 4,
  "kind": "recipes",
  "exportedAt": "2026-12-27T10:00:00Z",
  "sharedBy": { "name": "Camille", "app": "Example", "appVersion": "1.0.0" },
  "counts": { "recipes": 1, "images": 1 }
}
```

## 4. `ingredients.json`

The root is an object with one field, `ingredients`. It is not a bare list.

| Field | Type | Required | Meaning |
|---|---|---|---|
| `ingredients` | list of objects | yes | The catalogue. It MAY be empty. |

Each ingredient:

| Field | Type | Required | When absent | Meaning |
|---|---|---|---|---|
| `id` | text | yes | | Stable identifier. SHOULD be a UUID. SHOULD be unique in the list. |
| `name` | text | yes | | Name of the product, without quantity: `Farine de blé`. |
| `slug` | string | no | computed from `name` | Simplified name. SHOULD be the one of [10.1](#101-slug). |
| `kind` | [kind](#83-ingredient-kinds) | no | `grocery` | Aisle in the shopping list. |
| `cumulable` | boolean | no | `true` | Whether quantities add up in the shopping list. `false` for salt or oil: several recipes need them, but one purchase is enough. |
| `allergens` | list of [allergens](#84-allergens) | no | empty | Allergens the product contains. |
| `searchTerms` | string | no | none | Other names, separated by commas: `farine, farine blanche`. |

The catalogue of a share SHOULD list only the ingredients its recipes use. The catalogue of a backup also lists those of `manualItems` and `cupboard`.

The allergens of a recipe are those of its ingredients. They are never stored in the recipe.

<!-- example: ingredients -->
```json
{
  "ingredients": [
    {
      "id": "5b1f0c52-6a0e-4c1b-9d0a-2f6f3a7f1c01",
      "name": "Farine de blé",
      "slug": "farine-de-ble",
      "kind": "grocery",
      "cumulable": true,
      "allergens": ["gluten"],
      "searchTerms": "farine, farine blanche"
    }
  ]
}
```

## 5. `recipes.json`

The root is an object with one field, `recipes`. It is not a bare list.

| Field | Type | Required | Meaning |
|---|---|---|---|
| `recipes` | list of objects | yes | The recipes. It MAY be empty. |

### 5.1 Recipe

| Field | Type | Required | When absent | Meaning |
|---|---|---|---|---|
| `id` | text | yes | | Stable identifier, unique in the file. SHOULD be a UUID. The same recipe MUST keep the same `id` from one export to the next. |
| `title` | text | yes | | Title. |
| `author` | object | yes | | Who wrote the recipe. |
| `author.name` | text | yes | | Name shown. |
| `author.tag` | text | yes | | Identifier of the author, SHOULD start with `@`. See [10.2](#102-author-tag). |
| `week` | integer, 1 to 53 | no | no week | Week the recipe is planned for. See [5.3](#53-week). |
| `servings` | integer, 1 to 1000 | yes | | Number of servings. |
| `servingsKind` | string | no | none | What `servings` counts: `personnes`, `crêpes`. |
| `course` | [course](#82-courses) | yes | | Type of dish. |
| `prepTimeInMinutes` | integer ≥ 0 | no | unknown | Preparation time, in whole minutes. See [5.6](#56-times). |
| `cookTimeInMinutes` | integer ≥ 0 | no | unknown | Cooking time, in whole minutes. See [5.6](#56-times). |
| `tags` | list of strings | no | empty | Free labels. |
| `steps` | list of strings | no | empty | Instructions. See [5.4](#54-steps). |
| `image` | string or object | no | no image | Picture. See [5.5](#55-image). |
| `image.url` | string | yes, in an object | | Address of a remote image, starting with `http://` or `https://`. |
| `ingredients` | list of objects | yes | | Ingredient lines. See [5.2](#52-ingredient-line). It MAY be empty. |
| `averageRating` | integer, 1 to 5 | no | no rating | Average rating when the file was written. |
| `createdAt` | date | yes | | When the recipe was created. |
| `updatedAt` | date | yes | | When the recipe last changed. It decides whether an import replaces a known recipe. See [13](#13-import). |

### 5.2 Ingredient line

| Field | Type | Required | Meaning |
|---|---|---|---|
| `ingredientId` | text | yes | `id` of an ingredient of the catalogue. |
| `name` | text | yes | Name of the product, so that the line can be read alone. |
| `title` | string | yes | The line as the reader sees it: `250 g de farine de blé`. It MAY be empty. |
| `amount` | number ≥ 0 | yes | Quantity, for `servings` servings. |
| `unit` | [unit](#81-units) | yes | Unit of `amount`. |
| `position` | integer, 0 to 10000 | yes | Order of the line, starting at 0. |

- **No quantity** ("salt"): write `amount` 1 and `unit` `piece`, and keep the wording in `title`.
- **Unit outside the list** ("a punnet"): use the closest unit, `piece` by default, and keep the wording in `title`: `1 barquette de fraises`.
- An ingredient missing from the catalogue is allowed but discouraged: the consumer creates it from `name`, in the `grocery` aisle.

### 5.3 Week

Re7 groups recipes by week. The number is the ISO 8601 week, except that a recipe week starts on **Friday**: from Friday to Sunday, it is the number of the current ISO week plus one, and never more than 53. Producers without this notion SHOULD leave the field out.

### 5.4 Steps

Each string is one line of the instructions, in reading order. A string SHOULD NOT hold a line break, and SHOULD NOT be empty. Leading spaces, which nest Markdown lists, may be lost when Re7 exports the recipe again.

Lines MAY use Markdown: headings (`## La pâte`), bold, italic, lists, quotes and code. Raw HTML, images and tables SHOULD NOT be used: Re7 does not render them. Links are reduced to their text.

Each line is a paragraph of its own, except consecutive lines of a list, a quote or a code block, which belong together.

### 5.5 Image

`image` takes one of two forms:

- **a path in the archive**: `"images/0d6a5c1e-3f0b-4b7e-8a55-6c1d2e9f4a10.jpg"`. The file MUST be in the archive. See [7](#7-images);
- **a remote address**: `{ "url": "https://example.com/crepes.jpg" }`. The address MUST start with `http://` or `https://`, and SHOULD use `https://`. The consumer MAY download it, and imports the recipe without a picture when it cannot.

### 5.6 Times

`prepTimeInMinutes` and `cookTimeInMinutes` are whole numbers of minutes. A producer that holds a decimal time MUST round it to the nearest minute, halves up: 12.5 becomes 13. An unknown time is absent or `null`, not `0`.

A consumer that accepts a decimal time anyway SHOULD round it the same way, and MUST NOT write it back as it is.

### 5.7 Example

<!-- example: recipes -->
```json
{
  "recipes": [
    {
      "id": "0d6a5c1e-3f0b-4b7e-8a55-6c1d2e9f4a10",
      "title": "Crêpes",
      "author": { "name": "Camille", "tag": "@camille" },
      "week": 6,
      "servings": 4,
      "servingsKind": "personnes",
      "course": "dessert",
      "prepTimeInMinutes": 10,
      "cookTimeInMinutes": 20,
      "tags": ["facile", "goûter"],
      "steps": [
        "## La pâte",
        "Mélanger la farine, le sucre et le sel, puis ajouter les œufs.",
        "Verser le lait **petit à petit** en fouettant."
      ],
      "image": "images/0d6a5c1e-3f0b-4b7e-8a55-6c1d2e9f4a10.jpg",
      "ingredients": [
        {
          "ingredientId": "5b1f0c52-6a0e-4c1b-9d0a-2f6f3a7f1c01",
          "name": "Farine de blé",
          "title": "250 g de farine de blé",
          "amount": 250,
          "unit": "g",
          "position": 0
        }
      ],
      "averageRating": 5,
      "createdAt": "2026-02-06T09:00:00Z",
      "updatedAt": "2026-02-07T18:30:00Z"
    }
  ]
}
```

## 6. `userData.json`

This file belongs to backups. A share MUST NOT contain it: the menu, ratings and shopping list of the sender do not travel with a recipe.

The root is an object. Every list is optional, and an absent list is an empty one.

| Field | Content |
|---|---|
| `menu` | Recipes planned for the week. |
| `favorites` | Favourite recipes. |
| `ratings` | Ratings given by the owner. |
| `recipeChecks` | Ingredients ticked while cooking. |
| `manualItems` | Articles added by hand to the shopping list. |
| `shoppingAdjustments` | Changes made to computed lines of the shopping list. |
| `cupboard` | What the owner already has. |
| `hiddenAuthors` | Tags of the authors whose recipes are hidden (list of texts). |

The shopping list itself is not stored: it is computed from the menu and from these lists.

### 6.1 `menu`, `favorites`, `ratings`, `recipeChecks`

| Field | In | Type | Required | Meaning |
|---|---|---|---|---|
| `recipeId` | all four | text | yes | `id` of a recipe of the file. Entries for a recipe that is neither in the file nor in the library of the consumer are ignored. |
| `counter` | `menu` | integer, 0 to 99 | yes | Number of meals. 0 means not on the menu: the entry is ignored. |
| `rating` | `ratings` | integer, 1 to 5 | yes | Rating. |
| `ingredientId` | `recipeChecks` | text | yes | `id` of the ticked ingredient. |
| `addedAt` | `menu`, `favorites` | date | no | When the entry was added. SHOULD be present: it gives the order. |
| `ratedAt` | `ratings` | date | no | When the rating was given. SHOULD be present. |

### 6.2 `manualItems` and `cupboard`

| Field | Type | Required | Meaning |
|---|---|---|---|
| `id` | text | yes, `manualItems` only | Identifier of the article. |
| `name` | text | yes | Name. |
| `ingredientId` | string | no | `id` of an ingredient of the catalogue. Absent or `null` for a free article. |
| `kind` | string | no | [Kind](#83-ingredient-kinds) of the article. Anything else is read as `grocery`. |
| `amount` | number | yes | Quantity. |
| `unit` | string | yes | SHOULD be a [unit](#81-units). |

### 6.3 `shoppingAdjustments`

| Field | Type | Required | Meaning |
|---|---|---|---|
| `lineKey` | text | yes | Which line of the shopping list changes. See [10.3](#103-line-key). |
| `delta` | number | yes | Added to the computed quantity, in the unit given in [10.3](#103-line-key). It MAY be negative. |
| `hidden` | boolean | yes | Whether the owner removed the line. |
| `hiddenBaseAmount` | number | no | Computed quantity when the line was removed, in the same unit as `delta`. The line comes back when the computed quantity exceeds it. When absent, the line stays hidden whatever the quantity: producers SHOULD write it when `hidden` is `true`. |

### 6.4 Example

<!-- example: user-data -->
```json
{
  "menu": [{ "recipeId": "0d6a5c1e-3f0b-4b7e-8a55-6c1d2e9f4a10", "counter": 2, "addedAt": "2026-12-26T18:00:00Z" }],
  "favorites": [{ "recipeId": "0d6a5c1e-3f0b-4b7e-8a55-6c1d2e9f4a10", "addedAt": "2026-07-04T08:00:00Z" }],
  "ratings": [{ "recipeId": "0d6a5c1e-3f0b-4b7e-8a55-6c1d2e9f4a10", "rating": 4, "ratedAt": "2026-02-08T20:00:00Z" }],
  "recipeChecks": [
    { "recipeId": "0d6a5c1e-3f0b-4b7e-8a55-6c1d2e9f4a10", "ingredientId": "5b1f0c52-6a0e-4c1b-9d0a-2f6f3a7f1c01" }
  ],
  "manualItems": [
    { "id": "7c9e6679-7425-40de-944b-e07fc1f90a02", "name": "Papier cuisson", "ingredientId": null, "kind": "droguery", "amount": 1, "unit": "piece" }
  ],
  "shoppingAdjustments": [
    { "lineKey": "5b1f0c52-6a0e-4c1b-9d0a-2f6f3a7f1c01:mass", "delta": 500, "hidden": false },
    { "lineKey": "free:papier cuisson:piece", "delta": 0, "hidden": true, "hiddenBaseAmount": 1 }
  ],
  "cupboard": [{ "name": "Sucre", "ingredientId": null, "kind": "grocery", "amount": 1, "unit": "càs" }],
  "hiddenAuthors": ["@sacha"]
}
```

## 7. `images/`

- The path is `images/<name>.<extension>`, directly in `images/`, without a subfolder.
- `<name>` MUST use only ASCII letters, digits, `.`, `_` and `-`. By convention it is the `id` of the recipe.
- `<extension>` is `jpg`, `jpeg`, `png` or `webp`, in lower or upper case.
- The content SHOULD match the extension: consumers rely on it to choose the media type.
- Every image SHOULD be used by a recipe.

Images are binary files, never base64. An image MUST NOT exceed 5 MB. Re7 displays images at most 800 pixels wide or high, so larger ones only make the file heavier.

## 8. Closed lists

Any other value in these lists is an error. Values are case-sensitive.

### 8.1 Units

<!-- list: unit -->
| Value | Meaning | Family | In base unit |
|---|---|---|---|
| `piece` | piece, or no unit | `piece` | |
| `g` | gram | `mass` | 1 g |
| `kg` | kilogram | `mass` | 1000 g |
| `ml` | millilitre | `volume` | 1 ml |
| `cl` | centilitre | `volume` | 10 ml |
| `dl` | decilitre | `volume` | 100 ml |
| `l` | litre | `volume` | 1000 ml |
| `cm` | centimetre | `length` | 10 mm |
| `mm` | millimetre | `length` | 1 mm |
| `càc` | teaspoon (*cuillère à café*) | `spoon` | 1 càc |
| `càs` | tablespoon (*cuillère à soupe*) | `spoon` | 3 càc |
| `quelques` | a few | `quelques` | |
| `pincée` | pinch | `pincée` | |
| `poignée` | handful | `poignée` | |
| `louche` | ladle | `louche` | |
| `verre` | glass | `verre` | |
| `tasse` | cup | `tasse` | |
| `goutte` | drop | `goutte` | |
| `filet` | drizzle of a liquid | `filet` | |
| `noix` | knob of a fat | `noix` | |
| `gousse` | clove or pod | `gousse` | |
| `tranche` | slice | `tranche` | |
| `feuille` | leaf or sheet | `feuille` | |
| `brin` | sprig | `brin` | |
| `branche` | branch or stalk | `branche` | |
| `botte` | bunch of vegetables or herbs | `botte` | |
| `bouquet` | bunch of herbs | `bouquet` | |
| `sachet` | sachet or bag | `sachet` | |
| `boîte` | tin or box | `boîte` | |
| `pot` | pot or jar | `pot` | |
| `paquet` | packet | `paquet` | |

The values are French words in the singular, whatever the amount: 2 slices are `"amount": 2, "unit": "tranche"`. Their plural is a matter of display. `cm`, `mm` and every value from `pincée` on, except `poignée`, exist since version 4.

A unit whose family is itself is never converted nor added to another one: glasses, cups and tins have no fixed size.

Two words have another meaning in French, which is **not** a unit here:

- `filet` is a drizzle of a liquid (`1 filet d’huile`). Fillets of fish or meat are pieces: `2 filets de poulet` is 2 `piece`.
- `noix` is a knob of a fat (`1 noix de beurre`). Nuts and scallops are pieces: `3 noix` is 3 `piece`.

Accents MUST be in composed form (Unicode NFC): the `à` of `càc` is the single character U+00E0.

### 8.2 Courses

<!-- list: course -->
| Value | Meaning |
|---|---|
| `appetizer` | with drinks, before the meal |
| `breakfast` | breakfast |
| `entree` | **starter** (French *entrée*), not the main course |
| `main` | main course |
| `dessert` | dessert |

### 8.3 Ingredient kinds

<!-- list: kind -->
| Value | Meaning |
|---|---|
| `grocery` | dry goods |
| `fruits_and_vegetables` | fruit and vegetables |
| `fish_meat` | fish and meat |
| `dairy_products` | dairy products |
| `frozen_products` | frozen products |
| `drinks` | drinks, since version 3 |
| `droguery` | household products |

### 8.4 Allergens

<!-- list: allergen -->
| Value | Meaning |
|---|---|
| `gluten` | gluten |
| `cows_milk` | cow's milk |
| `eggs` | eggs |
| `peanuts` | peanuts |
| `tree_nuts` | tree nuts |
| `soy` | soy |
| `fish` | fish |
| `shellfish` | crustaceans |

## 9. Rules between files

- Two recipes MUST NOT have the same `id`.
- Every image path used by a recipe MUST exist in the archive.
- `counts.recipes`, when present, MUST be the number of recipes.
- `counts.images`, when present, MUST be the number of **recipes** whose `image` is a path. Remote images and unused files do not count, and an image used by two recipes counts twice.
- A share MUST NOT contain `userData.json`.
- `ingredientId` SHOULD refer to an ingredient of the catalogue.
- `recipeId` in `userData.json` SHOULD refer to a recipe of the file.

## 10. Algorithms

### 10.1 Slug

A slug is used to recognize the same ingredient under two identifiers. From a name:

1. decompose the text (Unicode NFD) and remove the combining marks U+0300 to U+036F;
2. convert to lower case;
3. replace every run of characters other than `a` to `z` and `0` to `9` with one `-`;
4. remove `-` at both ends.

<!-- slugs -->
| Name | Slug |
|---|---|
| `Farine de blé` | `farine-de-ble` |
| `Huile d’olive` | `huile-d-olive` |
| `Bœuf haché` | `b-uf-hache` |
| `Œufs` | `ufs` |

Step 1 does not split `œ` or `æ`, which are letters and not accented characters. The result looks odd, but it SHOULD NOT be "repaired" to `boeuf-hache`: the ingredient would no longer be recognized.

Two names with the same slug, such as `Crème fraîche` and `Creme fraiche`, stand for the same ingredient. A name without any letter from `a` to `z` or digit, such as `寿司`, has an empty slug: all such names look the same, so producers SHOULD avoid them.

### 10.2 Author tag

The tag identifies an author. Consumers MUST compare tags as they are, without changing case or accents. A producer MUST give the same author the same tag in every export.

How the tag is built is free. Re7 takes the slug of the name, removes every `-` and puts `@` in front: `Anne-Sophie B.` becomes `@annesophieb`.

### 10.3 Line key

The shopping list has one line per ingredient and unit family, so that 500 g and 1 kg add up. The key of a line is:

| Line | Key | Example |
|---|---|---|
| Ingredient | `<ingredientId>:<family>` | `5b1f0c52-6a0e-4c1b-9d0a-2f6f3a7f1c01:mass` |
| Ingredient whose `cumulable` is `false` | `<ingredientId>` | `5b1f0c52-6a0e-4c1b-9d0a-2f6f3a7f1c05` |
| Free article | `free:<normalized name>:<family>` | `free:papier cuisson:piece` |

Families are those of [8.1](#81-units). The normalized name has no combining marks (step 1 of the slug), no spaces at both ends, single spaces inside, and is in lower case.

`delta` and `hiddenBaseAmount` are in the base unit of the family: gram for `mass`, millilitre for `volume`, millimetre for `length`, teaspoon for `spoon`, the unit itself otherwise. Adding 500 g of flour is `"delta": 500`, and adding 1 kg is `"delta": 1000`.

The line of an ingredient whose `cumulable` is `false` has no family. Its two values are in the unit of the line, which is the unit of its first ingredient line, without any conversion: 2 `càs` of oil count for 2, not 6. The quantity shown never exceeds 1.

## 11. JSON variant

The content of an archive MAY be written as a single JSON object, in a `.json` file. It is meant for exchanges between programs. Archives are preferred for files given to people.

- The fields of `manifest.json` are at the root, next to `ingredients`, `recipes` and `userData`.
- `ingredients` and `recipes` are the lists themselves.
- No image can be embedded: `image` MUST be a remote address, or be absent.
- `counts.images` is not checked.
- The root field `extensions` is reserved. Producers SHOULD NOT write it, and consumers MUST ignore it.

<!-- example: json -->
```json
{
  "format": "re7",
  "version": 4,
  "kind": "recipes",
  "exportedAt": "2026-12-27T10:00:00Z",
  "ingredients": [{ "id": "5b1f0c52-6a0e-4c1b-9d0a-2f6f3a7f1c06", "name": "Tomates", "slug": "tomates", "kind": "fruits_and_vegetables" }],
  "recipes": [
    {
      "id": "0d6a5c1e-3f0b-4b7e-8a55-6c1d2e9f4a11",
      "title": "Salade de tomates",
      "author": { "name": "Sacha", "tag": "@sacha" },
      "servings": 2,
      "course": "entree",
      "image": { "url": "https://example.com/salade.jpg" },
      "ingredients": [
        {
          "ingredientId": "5b1f0c52-6a0e-4c1b-9d0a-2f6f3a7f1c06",
          "name": "Tomates",
          "title": "600 g de tomates",
          "amount": 600,
          "unit": "g",
          "position": 0
        }
      ],
      "createdAt": "2026-07-03T09:00:00Z",
      "updatedAt": "2026-07-03T09:00:00Z"
    }
  ]
}
```

A consumer tells the two apart by the content: a file starting with `50 4B 03 04` is an archive.

## 12. Versions

Every change of the format increments `version`, even the addition of a field or of a value in a closed list.

- A consumer MUST refuse a version newer than those it knows, and SHOULD ask its user to update it.
- A consumer SHOULD accept older versions, and convert them.
- A new producer SHOULD write version 4.

| Version | Change | Conversion from the previous version |
|---|---|---|
| 1 | First version. | |
| 2 | `shoppingAdjustments`: one line per unit **family**, quantities in the base unit. | See below. |
| 3 | New ingredient kind `drinks`. | Nothing but the version. |
| 4 | 20 new [units](#81-units): lengths, kitchen measures, portions and containers. | Nothing but the version. |

**From 1 to 2.** In version 1, a line key ends with a unit: `<ingredientId>:kg` or `free:<name>:cl`. For each adjustment whose key ends with a unit of the families `mass`, `volume` or `spoon`:

1. replace the unit with its family: `…:kg` becomes `…:mass`;
2. convert `delta` and `hiddenBaseAmount` to the base unit;
3. merge the adjustments that now share the same key: add their `delta`; the line is hidden only if all were, and in that case add their `hiddenBaseAmount`. If one of them has no `hiddenBaseAmount`, or `null`, write no `hiddenBaseAmount` in the merged adjustment: reading it as 0 would bring the removed line back.

Some files of version 1 use the kind `drinks`. Consumers SHOULD accept it.

**From 3 to 4.** A producer that uses one of these units MUST write version 4: a consumer of version 3 refuses the whole file. Consumers SHOULD NOT guess a new unit from the `title` of an older line: `2 filets de poulet` in `piece` is right.

## 13. Import

This section describes how Re7 imports a file, so that producers know what to expect.

1. **Validation.** An invalid file is refused as a whole, and nothing is written.
2. **Preview.** The user sees who the file comes from and what it will change, then confirms.
3. **Ingredients.** Each one is looked up by `id`, then by the slug of its `name`. Otherwise it is created. Two ingredients of the file whose names have the same slug may therefore become one. An ingredient the user has renamed or replaced is still recognized. The keys of `shoppingAdjustments` follow the ingredient this step ends up with, in the form its `cumulable` calls for ([10.3](#103-line-key)):
   - `cumulable` is `true`, removed line without a family: it becomes one removed line per family, each with its computed quantity as `hiddenBaseAmount`. The families and quantities are those that the recipes on the menu and the `manualItems` of the file ask of the ingredient of the file, before it is matched. The line is dropped instead when it was already back on the list, that is when the sum of these quantities, without any conversion, exceeds its own `hiddenBaseAmount`.
   - `cumulable` is `true`, changed quantity without a family: it is dropped.
   - `cumulable` is `false`, adjustment with a family: it is dropped unless `hidden` is `true`, because its `delta` is not in the unit of that line.
   - Any other adjustment is kept.

   Adjustments that now share a key are merged as in [12](#12-versions).
4. **Recipes.** An unknown `id` is added. A known `id` is replaced only if `updatedAt` is more recent than the local one, unless the user asks to replace everything. When the new version has no `image`, the local picture is kept.
5. **Personal data.** Those of a backup replace the data of the device.
6. Everything is written, or nothing.

Hence, for producers:

- keep the `id` of a recipe and of an ingredient from one export to the next, otherwise each import creates a copy;
- move `updatedAt` forward when a recipe changes, otherwise the correction is ignored.

## 14. Security and privacy

### 14.1 Limits

A file received from someone is not trusted. Producers MUST stay within these limits, and consumers SHOULD enforce them. 1 MB is 1,048,576 bytes.

| What | Limit |
|---|---|
| Archive | 100 MB |
| Each JSON file, decompressed | 20 MB |
| Each image, decompressed | 5 MB |
| Whole known content, decompressed | 300 MB |
| Images | 5000 |
| JSON variant | 30 MB |

### 14.2 Reading an archive

- Check the declared sizes before decompressing, and stop as soon as an entry exceeds what it declares ("zip bomb").
- Never write an entry to disk under the name it carries.
- Show titles, names and steps as text. A step may contain HTML, which MUST NOT be interpreted.
- Downloading a remote image reveals the network address of the reader to the server that hosts it.

### 14.3 Trust

`sharedBy` and author tags are not authenticated: anyone can write any name.

### 14.4 Personal data

A backup holds the habits of its owner: menus, ratings, shopping list, hidden authors. It is neither encrypted nor signed. Applications SHOULD make clear that a backup is not meant to be shared.

Images may carry metadata, such as the place where a photo was taken. Producers SHOULD remove it.

## 15. Creating an archive step by step

1. Create a folder with `manifest.json`, `ingredients.json` and `recipes.json`. The [example](../examples/recipe-share) is a good start.
2. Give the recipe and each ingredient a UUID, and keep them for later exports.
3. List each product once in `ingredients.json`, then refer to it from the lines of the recipe.
4. Put the picture in `images/`, named after the `id` of the recipe, and write its path in `image`.
5. Set `counts` in the manifest.
6. Compress the **content** of the folder, not the folder itself:

   ```sh
   cd my-recipe
   rm -f ../my-recipe.re7
   zip -X ../my-recipe.re7 manifest.json ingredients.json recipes.json images/*
   ```

   `rm` matters: `zip` adds to an existing archive, which would keep a picture you have removed. `-X` leaves out system attributes that have no use here. Without a picture, leave out `images/*`.
7. Check the result on the [web page](https://devsigner.github.io/re7-format/), or with the [command line](../README.md#validate-a-file) of this repository:

   ```sh
   node bin/re7-validate.js my-recipe.re7
   ```

## Appendix A. What the Re7 application tolerates

Re7 accepts some files that break a rule of this document. Producers MUST NOT rely on it. A file that follows this document is accepted by Re7.

| Rule | What Re7 does |
|---|---|
| Date form ([1.4](#14-dates)) | Accepts whatever the JavaScript engine of the device can parse, which varies. |
| Unique names, safe paths, ZIP64, sizes and CRC-32 ([2.1](#21-zip-rules)) | Keeps one of the duplicates, ignores unsafe paths, reads ZIP64, checks neither CRC-32 nor every declared size. |
| UTF-8 ([2.2](#22-json-files)) | Replaces invalid bytes. |
| Type of `counts` | Ignores `counts` when it is not an object. |
| Type of `slug`, `searchTerms` and `servingsKind` in a backup | Ignores a value that is not a string. In a share, it refuses the file. |
| Units of version 4 in an older file ([12](#12-versions)) | Accepts them. |
| Whole minutes ([5.6](#56-times)) | Rounds a decimal time, and reads a negative one, or one that is not a number, as unknown. |
| Dates, `kind`, `ingredientId` and `hiddenBaseAmount` in `userData.json` | Not checked. |
