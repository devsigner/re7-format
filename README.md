<img src="site/logo.svg" alt="" width="96">

# The `.re7` format

A `.re7` file carries cooking recipes, with their ingredients and pictures, from one application to another. It is a zip archive of a few JSON files and an `images/` folder.

- **[Specification](rfc/re7-format.md)**: every file, every field, every rule.
- **[Web page](https://devsigner.github.io/re7-format/)**: presentation, and a validator that runs in your browser.
- **[Examples](examples)**: a [share](examples/recipe-share), a [backup](examples/backup), and the same share as [one JSON file](examples/recipe-share.json).
- **[JSON Schemas](schemas)** of each file.
- **[Changelog](CHANGELOG.md)**

## Validate a file

On the [web page](https://devsigner.github.io/re7-format/), or on the command line with Node 22 or later:

```sh
git clone https://github.com/devsigner/re7-format.git
cd re7-format
npm install --omit=dev
node bin/re7-validate.js examples/recipe-share.re7
```

```
✔ examples/recipe-share.re7: valid
  archive, recipes, version 3: 1 recipe(s), 5 ingredient(s), 1 image(s)
```

| Option | Effect |
|---|---|
| `--json` | Prints the full report as JSON. |
| `--strict` | Treats warnings as errors. |

The exit code is 0 for a valid file, 1 for an invalid one, 2 for a wrong usage or an unreadable file.

An **error** breaks a MUST of the specification. A **warning** points at a SHOULD that is not followed: the file can still be imported.

## Development

```sh
npm install
npm test                                  # schemas, rules, command line
npx playwright install chromium webkit    # once
npm run test:page                         # web page, in real browsers
npm run examples                          # rebuild examples/*.re7 from their folders
npm run dev                               # web page on a local server
```

To change the format itself, follow the [checklist](.claude/skills/re7-format-change/SKILL.md): it is also a skill for coding agents.

## License

© 2026 Cedric Darricau.

- Code, schemas and examples: [MIT](LICENSE).
- Specification, texts and logo: [CC BY 4.0](LICENSE-docs).
