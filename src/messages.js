// One sentence per problem code, in English and in French.

const MAX_VALUE_LENGTH = 60;

// Values come from the file being checked: always shortened, and shown as text only
const quote = (value) => {
  const text = typeof value === 'string' ? value : JSON.stringify(value) ?? String(value);
  return text.length > MAX_VALUE_LENGTH ? `${text.slice(0, MAX_VALUE_LENGTH)}…` : text;
};

const megabytes = (bytes) => Math.round(bytes / 1024 / 1024);

const en = {
  unreadable: () => 'Neither a .re7 archive nor a readable JSON file.',
  'not-re7': () => 'Not a .re7 file: "format" must be "re7".',
  'missing-version': () => '"version" is missing or is not a number.',
  'newer-version': (p) => `Version ${quote(p.value)} is newer than the version this validator knows (${p.supported}).`,
  'unsupported-version': (p) => `Version ${quote(p.value)} does not exist.`,
  'archive-too-large': (p) => `File larger than ${megabytes(p.limit)} MB.`,
  'content-too-large': (p) => `Content larger than ${megabytes(p.limit)} MB once decompressed.`,
  'file-too-large': (p) => `Larger than ${megabytes(p.limit)} MB once decompressed.`,
  'too-many-images': (p) => `More than ${p.limit} images.`,
  'zip-damaged': () => 'Damaged or truncated zip archive.',
  'zip-multipart': () => 'Zip archive split into several parts.',
  zip64: () => 'ZIP64 archive: this extension is not allowed.',
  'file-damaged': () => 'Damaged file: its content does not match what the archive declares.',
  'file-crc': () => 'Damaged file: wrong checksum (CRC-32).',
  'file-encrypted': () => 'Encrypted file.',
  'file-compression': (p) => `Unsupported compression method (${p.method}): use stored or deflate.`,
  'duplicate-file': () => 'Present several times in the archive.',
  'unsafe-path': () => 'Unsafe path: absolute, or leaving the archive.',
  'nested-files': () => 'The files are in a folder: they must be at the root of the archive.',
  'missing-file': () => 'Required file missing from the archive.',
  'invalid-json': () => 'Not a valid JSON file in UTF-8.',
  'missing-field': (p) => `Required field missing: "${quote(p.field)}".`,
  'wrong-type': (p) => `Wrong type: expected ${p.expected}.`,
  'unknown-value': (p) => `Value not allowed: "${quote(p.value)}".`,
  'blank-text': () => 'Empty text.',
  'bad-date': (p) => `Invalid date: "${quote(p.value)}". Expected for example 2026-12-27T10:00:00Z.`,
  'date-unknown-day': (p) => `This day does not exist: "${quote(p.value)}".`,
  'bad-image-path': (p) => `Invalid image path: "${quote(p.value)}". Expected images/<name>.jpg, .png or .webp.`,
  'bad-url': (p) => `Invalid address: "${quote(p.value)}". Expected http:// or https://.`,
  'out-of-range': (p) => `Out of range: ${quote(p.value)} (expected ${p.bound}).`,
  'duplicate-recipe': (p) => `Several recipes have the same id: "${quote(p.value)}".`,
  'missing-image': (p) => `Image missing from the archive: "${quote(p.value)}".`,
  'image-in-json': () => 'A JSON file cannot hold an image: use { "url": … }.',
  'count-mismatch': (p) => `Incomplete file: ${p.declared} declared, ${p.found} found.`,
  'user-data-in-share': () => 'A share ("kind": "recipes") must not contain personal data.',
  'json-bom': () => 'Starts with a byte order mark (BOM), which should be removed.',
  'unknown-file': () => 'Unknown file, ignored on import.',
  'unknown-field': (p) => `Unknown field, ignored on import: "${quote(p.field)}".`,
  'orphan-image': () => 'No recipe uses this image.',
  'image-type-mismatch': (p) => `The content does not match the extension (found: ${p.found}).`,
  'id-not-uuid': (p) => `This id is not a UUID: "${quote(p.value)}".`,
  'slug-mismatch': (p) => `Slug "${quote(p.value)}" differs from the one computed from the name: "${quote(p.expected)}".`,
  'empty-slug': (p) => `The slug of this name is empty: "${quote(p.value)}". The ingredient cannot be told apart by its name.`,
  'same-slug': (p) => `Another ingredient has the same slug (${quote(p.slug)}): "${quote(p.value)}". An import may merge them.`,
  'step-not-one-line': () => 'A step should be one line of text, neither empty nor holding a line break.',
  'duplicate-ingredient': (p) => `Several ingredients have the same id: "${quote(p.value)}".`,
  'unused-ingredient': () => 'No recipe of this share uses this ingredient.',
  'ingredient-not-in-catalogue': (p) => `Ingredient missing from ingredients.json: "${quote(p.value)}".`,
  'author-tag-prefix': (p) => `An author tag should start with "@": "${quote(p.value)}".`,
  'kind-needs-version-3': (p) => `"${p.value}" exists since version 3 only.`,
  'unit-needs-version-4': (p) => `"${p.value}" exists since version 4 only.`,
  'backup-without-user-data': () => 'A backup should contain personal data (userData.json).',
  'unknown-recipe': (p) => `No recipe of this file has this id: "${quote(p.value)}".`,
  'missing-date': () => 'Date missing.',
  'unknown-item-unit': (p) => `Unknown unit: "${quote(p.value)}".`,
  'unknown-item-kind': (p) => `Unknown category, read as "grocery": "${quote(p.value)}".`,
  'legacy-line-key': (p) => `Line key ending with a unit: "${quote(p.value)}". Since version 2 it ends with a unit family.`,
};

const fr = {
  unreadable: () => 'Ni une archive .re7, ni un fichier JSON lisible.',
  'not-re7': () => 'Ce n’est pas un fichier .re7 : « format » doit valoir « re7 ».',
  'missing-version': () => '« version » est absent ou n’est pas un nombre.',
  'newer-version': (p) => `La version ${quote(p.value)} est plus récente que celle que ce validateur connaît (${p.supported}).`,
  'unsupported-version': (p) => `La version ${quote(p.value)} n’existe pas.`,
  'archive-too-large': (p) => `Fichier de plus de ${megabytes(p.limit)} Mo.`,
  'content-too-large': (p) => `Contenu de plus de ${megabytes(p.limit)} Mo une fois décompressé.`,
  'file-too-large': (p) => `Plus de ${megabytes(p.limit)} Mo une fois décompressé.`,
  'too-many-images': (p) => `Plus de ${p.limit} images.`,
  'zip-damaged': () => 'Archive zip abîmée ou tronquée.',
  'zip-multipart': () => 'Archive zip découpée en plusieurs parties.',
  zip64: () => 'Archive ZIP64 : cette extension n’est pas autorisée.',
  'file-damaged': () => 'Fichier abîmé : son contenu ne correspond pas à ce que l’archive annonce.',
  'file-crc': () => 'Fichier abîmé : somme de contrôle fausse (CRC-32).',
  'file-encrypted': () => 'Fichier chiffré.',
  'file-compression': (p) => `Compression non prise en charge (${p.method}) : utilisez stored ou deflate.`,
  'duplicate-file': () => 'Présent plusieurs fois dans l’archive.',
  'unsafe-path': () => 'Chemin dangereux : absolu, ou qui sort de l’archive.',
  'nested-files': () => 'Les fichiers sont dans un dossier : ils doivent être à la racine de l’archive.',
  'missing-file': () => 'Fichier obligatoire absent de l’archive.',
  'invalid-json': () => 'Ce n’est pas un fichier JSON valide en UTF-8.',
  'missing-field': (p) => `Champ obligatoire absent : « ${quote(p.field)} ».`,
  'wrong-type': (p) => `Mauvais type : ${p.expected} attendu.`,
  'unknown-value': (p) => `Valeur non autorisée : « ${quote(p.value)} ».`,
  'blank-text': () => 'Texte vide.',
  'bad-date': (p) => `Date invalide : « ${quote(p.value)} ». Exemple attendu : 2026-12-27T10:00:00Z.`,
  'date-unknown-day': (p) => `Ce jour n’existe pas : « ${quote(p.value)} ».`,
  'bad-image-path': (p) => `Chemin d’image invalide : « ${quote(p.value)} ». Attendu : images/<nom>.jpg, .png ou .webp.`,
  'bad-url': (p) => `Adresse invalide : « ${quote(p.value)} ». Attendu : http:// ou https://.`,
  'out-of-range': (p) => `Hors limites : ${quote(p.value)} (attendu ${p.bound}).`,
  'duplicate-recipe': (p) => `Plusieurs recettes ont le même identifiant : « ${quote(p.value)} ».`,
  'missing-image': (p) => `Image absente de l’archive : « ${quote(p.value)} ».`,
  'image-in-json': () => 'Un fichier JSON ne peut pas contenir d’image : utilisez { "url": … }.',
  'count-mismatch': (p) => `Fichier incomplet : ${p.declared} annoncé, ${p.found} trouvé.`,
  'user-data-in-share': () => 'Un partage (« kind » : « recipes ») ne doit pas contenir de données personnelles.',
  'json-bom': () => 'Commence par une marque d’ordre des octets (BOM), à retirer.',
  'unknown-file': () => 'Fichier inconnu, ignoré à l’import.',
  'unknown-field': (p) => `Champ inconnu, ignoré à l’import : « ${quote(p.field)} ».`,
  'orphan-image': () => 'Aucune recette n’utilise cette image.',
  'image-type-mismatch': (p) => `Le contenu ne correspond pas à l’extension (trouvé : ${p.found}).`,
  'id-not-uuid': (p) => `Cet identifiant n’est pas un UUID : « ${quote(p.value)} ».`,
  'slug-mismatch': (p) => `Le slug « ${quote(p.value)} » diffère de celui calculé depuis le nom : « ${quote(p.expected)} ».`,
  'empty-slug': (p) => `Le slug de ce nom est vide : « ${quote(p.value)} ». Le nom ne suffit pas à distinguer l’ingrédient.`,
  'same-slug': (p) => `Un autre ingrédient a le même slug (${quote(p.slug)}) : « ${quote(p.value)} ». Un import peut les fusionner.`,
  'step-not-one-line': () => 'Une étape devrait être une ligne de texte, ni vide ni avec un retour à la ligne.',
  'duplicate-ingredient': (p) => `Plusieurs ingrédients ont le même identifiant : « ${quote(p.value)} ».`,
  'unused-ingredient': () => 'Aucune recette de ce partage n’utilise cet ingrédient.',
  'ingredient-not-in-catalogue': (p) => `Ingrédient absent de ingredients.json : « ${quote(p.value)} ».`,
  'author-tag-prefix': (p) => `Un tag d’auteur devrait commencer par « @ » : « ${quote(p.value)} ».`,
  'kind-needs-version-3': (p) => `« ${p.value} » n’existe que depuis la version 3.`,
  'unit-needs-version-4': (p) => `« ${p.value} » n’existe que depuis la version 4.`,
  'backup-without-user-data': () => 'Une sauvegarde devrait contenir les données personnelles (userData.json).',
  'unknown-recipe': (p) => `Aucune recette du fichier n’a cet identifiant : « ${quote(p.value)} ».`,
  'missing-date': () => 'Date absente.',
  'unknown-item-unit': (p) => `Unité inconnue : « ${quote(p.value)} ».`,
  'unknown-item-kind': (p) => `Rayon inconnu, lu comme « grocery » : « ${quote(p.value)} ».`,
  'legacy-line-key': (p) => `Clé de ligne finissant par une unité : « ${quote(p.value)} ». Depuis la version 2, elle finit par une famille d’unité.`,
};

export const MESSAGES = { en, fr };

export const messageOf = ({ code, params }, language = 'en') => MESSAGES[language][code](params);

/** Groups the issues of the same severity and code, so that a repeated warning takes one place. */
export const groupIssues = (issues) => {
  const groups = new Map();
  for (const issue of issues) {
    const key = `${issue.severity} ${issue.code}`;
    if (!groups.has(key)) groups.set(key, { severity: issue.severity, code: issue.code, issues: [] });
    groups.get(key).issues.push(issue);
  }
  return [...groups.values()];
};
