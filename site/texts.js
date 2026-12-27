// Texts of the page. The English ones that never change are in index.html, so that the page reads without JavaScript.
// Backquotes mark code.

export const PAGE_FR = {
  title: '.re7, le format d’échange de recettes',
  tagline: 'Le format d’échange de recettes',
  version: 'Version',
  aboutTitle: 'Un fichier, des recettes entières',
  about:
    'Un fichier `.re7` transporte des recettes de cuisine, avec leurs ingrédients et leurs photos, d’une application à une autre. C’est une simple archive zip : quelques fichiers JSON et un dossier `images/`.',
  shareTitle: 'Partage',
  share: 'Une ou plusieurs recettes à donner à quelqu’un. Jamais de données personnelles.',
  backupTitle: 'Sauvegarde',
  backup: 'Toute une bibliothèque, avec le menu, les favoris, les notes et la liste de courses de son propriétaire.',
  specification: 'Lire la spécification (en anglais)',
  repository: 'Dépôt',
  changelog: 'Changelog',
  exampleTitle: 'Un court exemple',
  example: 'Une recette, partagée avec sa photo :',
  excerpt: '(extrait)',
  download: 'Télécharger cet exemple',
  validateTitle: 'Valider un fichier',
  privacy: 'La vérification se fait dans votre navigateur. Votre fichier n’est envoyé nulle part.',
  unsupported: 'Ce navigateur est trop ancien pour le validateur. Mettez-le à jour, ou utilisez la ligne de commande.',
  choose: 'Choisissez un fichier, ou déposez-le ici',
  accepted: 'Une archive `.re7` (100 Mo au plus) ou sa variante `.json` (30 Mo)',
  sample: 'Essayer avec l’exemple',
  codeLicense: 'Code, schémas et exemples :',
  textLicense: 'Spécification, textes et logo :',
  thirdParty: 'Mentions des composants tiers',
};

const plural = (count, one, many) => `${count} ${count === 1 ? one : many}`;
const pluriel = (count, one, many) => `${count} ${count < 2 ? one : many}`;

export const REPORT = {
  en: {
    checking: (name) => `Checking ${name}…`,
    valid: (name) => `${name} is valid.`,
    validWithWarnings: (name, warnings) => `${name} is valid, with ${plural(warnings, 'warning', 'warnings')}.`,
    invalid: (name, errors) => `${name} is not valid: ${plural(errors, 'error', 'errors')}.`,
    failed: 'The file could not be read.',
    errors: 'Errors',
    warnings: 'Warnings',
    warningsHint: 'The file can still be imported.',
    truncated: 'Too many problems: some are not counted.',
    more: (count) => `and ${count} more`,
    fields: { container: 'Container', kind: 'Kind', version: 'Version', recipes: 'Recipes', ingredients: 'Ingredients', images: 'Images' },
    values: { archive: 'archive', json: 'JSON', recipes: 'share', backup: 'backup' },
    remote: (count) => `${count} remote`,
  },
  fr: {
    checking: (name) => `Vérification de ${name}…`,
    valid: (name) => `${name} est conforme.`,
    validWithWarnings: (name, warnings) => `${name} est conforme, avec ${pluriel(warnings, 'avertissement', 'avertissements')}.`,
    invalid: (name, errors) => `${name} n’est pas conforme : ${pluriel(errors, 'erreur', 'erreurs')}.`,
    failed: 'Le fichier n’a pas pu être lu.',
    errors: 'Erreurs',
    warnings: 'Avertissements',
    warningsHint: 'Le fichier peut quand même être importé.',
    truncated: 'Trop de problèmes : certains ne sont pas comptés.',
    more: (count) => `et ${count} de plus`,
    fields: { container: 'Contenant', kind: 'Type', version: 'Version', recipes: 'Recettes', ingredients: 'Ingrédients', images: 'Images' },
    values: { archive: 'archive', json: 'JSON', recipes: 'partage', backup: 'sauvegarde' },
    remote: (count) => `${count} à distance`,
  },
};
