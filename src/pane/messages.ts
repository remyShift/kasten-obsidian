import type { Language } from '@/shared/i18n/language';

const fr = {
  name: 'Kasten',
  openPane: 'Ouvrir le bureau',
  rebuildIndex: 'Relire tout le vault',
  reading: 'Lecture du vault…',
  notes: (count: number) => `${count.toLocaleString('fr')} ${count > 1 ? 'notes' : 'note'}`,
  lastChanged: 'Dernières notes modifiées',
  drawers: 'Tiroirs',
  unreadable: "Le vault n'a pas pu être lu.",
  outdated: "L'index ne suit plus le vault : ce qui s'affiche date d'avant.",
};

export type PaneMessages = typeof fr;

const en: PaneMessages = {
  name: 'Kasten',
  openPane: 'Open the desk',
  rebuildIndex: 'Read the whole vault again',
  reading: 'Reading the vault…',
  notes: (count) => `${count.toLocaleString('en')} ${count === 1 ? 'note' : 'notes'}`,
  lastChanged: 'Last changed notes',
  drawers: 'Drawers',
  unreadable: 'The vault could not be read.',
  outdated: 'The index no longer follows the vault: what you see dates from before.',
};

const MESSAGES: Record<Language, PaneMessages> = { fr, en };

export function paneMessagesFor(language: Language): PaneMessages {
  return MESSAGES[language];
}
