import type { Language } from '@/shared/i18n/language';

const fr = {
  drawers: 'Tiroirs',
  drawersEmpty: 'Un tiroir par dossier à la racine du vault. Ajoute le premier pour choisir les tiens.',
  addDrawer: 'Ajouter un tiroir',
  excluded: 'Dossiers exclus',
  excludedEmpty: "Aucun. Le dossier des modèles d'Obsidian est déjà laissé de côté.",
  addExcluded: 'Exclure un dossier',
  shelves: 'Étagères',
  shelvesEmpty: 'Aucune. Une étagère montre sur le bureau les notes rangées directement dans un dossier.',
  addShelf: 'Ajouter une étagère',
  pickFolder: 'Choisis un dossier',
  label: 'Nom',
  letter: 'Lettre de ses fiches',
  dateFormat: 'Format de la date qui ouvre le nom des notes : celles dont la date est passée sont signalées',
  dateFormatExample: 'Date, ex. DD-MM-YYYY',
  fromObsidian: "Le reste vient d'Obsidian",
  fromObsidianHint: 'Daily, dossier des modèles, langue et thème suivent les réglages de ton vault.',
  refused: 'Réglages refusés',
  notAList: "Ce n'est pas une liste.",
  notAnEntry: 'Il faut un dossier et un nom.',
  noFolder: 'Il manque le dossier.',
  notInVault: (folder: string) => `« ${folder} » ne désigne pas un dossier visible du vault.`,
  alreadyListed: (folder: string) => `« ${folder} » est déjà dans la liste.`,
  noLabel: 'Il faut un nom.',
  labelTaken: (label: string) => `Un autre porte déjà le nom « ${label} ».`,
  oneLetter: 'Une seule lettre.',
  notADateFormat: (format: string) => `« ${format} » n'est pas un format de date, comme DD-MM-YYYY.`,
};

export type SettingsMessages = typeof fr;

const en: SettingsMessages = {
  drawers: 'Drawers',
  drawersEmpty: 'One drawer per folder at the root of the vault. Add a first one to choose your own.',
  addDrawer: 'Add a drawer',
  excluded: 'Excluded folders',
  excludedEmpty: "None. Obsidian's templates folder is already left out.",
  addExcluded: 'Exclude a folder',
  shelves: 'Shelves',
  shelvesEmpty: 'None. A shelf shows on the desk the notes filed directly in a folder.',
  addShelf: 'Add a shelf',
  pickFolder: 'Pick a folder',
  label: 'Name',
  letter: 'Letter on its cards',
  dateFormat: 'Format of the date that starts the name of its notes: those past their date are flagged',
  dateFormatExample: 'Date, e.g. DD-MM-YYYY',
  fromObsidian: 'The rest comes from Obsidian',
  fromObsidianHint: 'Daily notes, templates folder, language and theme follow the settings of your vault.',
  refused: 'Settings refused',
  notAList: 'This is not a list.',
  notAnEntry: 'It takes a folder and a name.',
  noFolder: 'The folder is missing.',
  notInVault: (folder) => `“${folder}” names no visible folder of the vault.`,
  alreadyListed: (folder) => `“${folder}” is already in the list.`,
  noLabel: 'It takes a name.',
  labelTaken: (label) => `Another one is already named “${label}”.`,
  oneLetter: 'One letter only.',
  notADateFormat: (format) => `“${format}” is not a date format, such as DD-MM-YYYY.`,
};

const MESSAGES: Record<Language, SettingsMessages> = { fr, en };

export function settingsMessagesFor(language: Language): SettingsMessages {
  return MESSAGES[language];
}
