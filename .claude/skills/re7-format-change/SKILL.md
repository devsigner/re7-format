---
name: re7-format-change
description: Change or correct the .re7 format in this repository, keeping the specification, schemas, validator, examples, web page and changelog in step. Load it for any new field, value, limit, rule or version of the format, any correction of the specification, and whenever an application that reads or writes .re7 files changes its behaviour.
---

# Changing the .re7 format

This repository is the reference of the format. It must always describe the latest version, corrections included: an application never ships a change of the format that is not described here.

## 1. Which kind of change?

| Change | Format `version` | Repository version |
|---|---|---|
| New field, new value in a closed list, new file, different meaning, stricter or looser rule | **+1** | minor |
| Correction of the text, the schemas or the validator, when files and applications do not change | same | patch |
| Web page, tests, tooling | same | patch, or none |

When the specification and the reference application disagree, find out which one is wrong before writing anything. If the application is wrong, it is corrected there; Appendix A may mention the gap.

## 2. What to update

Every line that applies, in the same pull request or commit series:

- [ ] `rfc/re7-format.md`: tables, rules, algorithms, extracts; the header (version, date); section 12 (what the version changes, how to convert from the previous one); Appendix A.
- [ ] `schemas/*.schema.json`: structure and closed lists; the maximum of `version` in `manifest.schema.json`.
- [ ] `src/rules.js`: `FORMAT_VERSION`, and the rules a schema cannot express. A value that exists only since a version is a warning in older files (see `checkKindVersion`).
- [ ] `src/messages.js`: one message per new code, in English and in French.
- [ ] `examples/`: edit the unpacked folders, then `npm run examples`. New files use the latest version.
- [ ] `test/cases.js`: one case per new rule, plus an accepted file of the previous version.
- [ ] `site/`: only if the presentation or the short example changes.
- [ ] `CHANGELOG.md`: **Format** for a new version, **Repository** for every release; `version` in `package.json`, then `npm install --package-lock-only`.

Older versions stay valid. Never edit what a published version means: add a version.

## 3. Check

```sh
npm test
npm run test:page
```

Tests compare the specification with the schemas (closed lists, fields, limits, extracts), so a forgotten place usually fails. They cannot tell whether the **meaning** is right: compare with the code of the reference application, and run its real import on `test/cases.js`. A file it refuses must never be valid here.

## 4. This repository is public

- No private repository, local path, personal data, e-mail address, key, or private API. This holds for commit messages too.
- Examples are invented. Never add a real archive, even as a test.
- A push to `main` publishes the web page: it needs the agreement of the maintainer.
