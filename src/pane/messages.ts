import type { DeskData } from '@/features/desk/desk-data';
import type { Language } from '@/shared/i18n/language';
import { sharedMessagesFor, type SharedMessages } from '@/shared/i18n/shared-messages';
import type { TickRefusal } from '../projects/tick-box';
import type { DailyTrouble } from '../daily/todays-daily';
import type { PluginId } from '../settings/plugin-choices';

const fr = {
  name: 'Kasten',
  openDesk: "Ouvrir l'accueil",
  openDrawer: 'Ouvrir les dossiers',
  openCorkboard: 'Ouvrir le graphe',
  openProjects: 'Ouvrir les projets',
  askArchivist: "Demander à l'assistant",
  openRegisters: 'Ouvrir les statistiques',
  openPinned: (label: string) => `Ouvrir « ${label} »`,
  writeCard: 'Écrire une nouvelle fiche',
  pluginNames: { tracking: 'Suivi', timetable: 'Emploi du temps' } satisfies Record<PluginId, string>,
  openPlugin: { tracking: 'Ouvrir le suivi', timetable: "Ouvrir l'emploi du temps" } satisfies Record<PluginId, string>,
  /** As the plugin itself would name it. */
  timetableNote: 'Emploi du temps',
  noFolder: "Cette page est éteinte, ou n'a pas de dossier.",
  excludedNotes:
    "Kasten laisse ses notes de côté : les réglages les excluent, ou leur dossier est celui des modèles d'Obsidian.",
  openSettings: 'Ouvrir les réglages',
  showOnCorkboard: 'Voir la note dans le graphe',
  rebuildIndex: 'Relire tout le vault',
  reading: 'Lecture du vault…',
  unreadable: "Le vault n'a pas pu être lu.",
  outdated: "L'index ne suit plus le vault : ce qui s'affiche date d'avant.",
  gitUnread: "L'historique git n'a pas pu être lu : les jours sont comptés d'après les dates des fichiers.",
  tryAgain: 'Réessayer',
  leftOut: (count: number) =>
    count > 1
      ? `${count.toLocaleString('fr')} notes illisibles manquent dans Kasten.`
      : 'Une note illisible manque dans Kasten.',
  andMore: (count: number) => `et ${count.toLocaleString('fr')} de plus`,
  missingNote: "Cette note n'est plus dans le vault.",
  notTicked: {
    changed: "La note vient de changer : rien n'a été coché. Recommence.",
    gone: "Cette note n'est plus dans le vault : rien n'a été coché.",
    failed: "Impossible de cocher cette case d'ici : rien n'a été écrit. Ouvre la note.",
  } satisfies Record<TickRefusal, string>,
  mostCited: 'Voir la note la plus citée',
  placing: (count: number) => `Épinglage de ${count.toLocaleString('fr')} fiches…`,
  missingProject: "Ce projet n'est plus dans le vault.",
  notPinned: "Ce dossier n'a plus d'onglet à lui.",
  seeInDrawer: 'Le voir dans les dossiers',
  leaveUnsaved: sharedMessagesFor('fr').projects.leaveUnsaved,
  stay: 'Continuer la modification',
  leave: 'Abandonner',
  settingsElsewhere: 'Ces réglages sont dans Réglages → Kasten.',
  settingsNotSaved: "Les réglages de Kasten n'ont pas pu être enregistrés.",
  openLastDaily: 'Ouvrir la dernière',
  dailyTrouble: {
    off: 'Les notes quotidiennes ne sont pas activées dans Obsidian.',
    noTemplate: "Son modèle, choisi dans les réglages d'Obsidian, n'est pas dans le vault.",
    badPath: "Son format, choisi dans les réglages d'Obsidian, ne donne pas un chemin visible du vault.",
  } satisfies Record<DailyTrouble, string>,
};

export type PaneMessages = typeof fr;

const en: PaneMessages = {
  name: 'Kasten',
  openDesk: 'Open the home page',
  openDrawer: 'Open the folders',
  openCorkboard: 'Open the graph',
  openProjects: 'Open the projects',
  askArchivist: 'Ask the assistant',
  openRegisters: 'Open the statistics',
  openPinned: (label) => `Open “${label}”`,
  writeCard: 'Write a new card',
  pluginNames: { tracking: 'Tracking', timetable: 'Timetable' },
  openPlugin: { tracking: 'Open the tracking', timetable: 'Open the timetable' },
  timetableNote: 'Timetable',
  noFolder: 'This page is turned off, or has no folder.',
  excludedNotes:
    "Kasten leaves its notes out: the settings exclude them, or their folder is the one of Obsidian's templates.",
  openSettings: 'Open the settings',
  showOnCorkboard: 'See the note in the graph',
  rebuildIndex: 'Read the whole vault again',
  reading: 'Reading the vault…',
  unreadable: 'The vault could not be read.',
  outdated: 'The index no longer follows the vault: what you see dates from before.',
  gitUnread: 'The git history could not be read: the days are counted from the dates of the files.',
  tryAgain: 'Try again',
  leftOut: (count) =>
    count === 1
      ? 'One note that cannot be read is missing from Kasten.'
      : `${count.toLocaleString('en')} notes that cannot be read are missing from Kasten.`,
  andMore: (count) => `and ${count.toLocaleString('en')} more`,
  missingNote: 'This note is no longer in the vault.',
  notTicked: {
    changed: 'The note has just changed: nothing was ticked. Try again.',
    gone: 'This note is no longer in the vault: nothing was ticked.',
    failed: "This box can't be ticked from here: nothing was written. Open the note.",
  },
  mostCited: 'See the most cited note',
  placing: (count) => `Pinning ${count.toLocaleString('en')} cards…`,
  missingProject: 'This project is no longer in the vault.',
  notPinned: 'This folder no longer has a tab of its own.',
  seeInDrawer: 'See it in the folders',
  leaveUnsaved: sharedMessagesFor('en').projects.leaveUnsaved,
  stay: 'Keep editing',
  leave: 'Drop them',
  settingsElsewhere: 'These settings are in Settings → Kasten.',
  settingsNotSaved: "Kasten's settings could not be saved.",
  openLastDaily: 'Open the last one',
  dailyTrouble: {
    off: 'Daily notes are not turned on in Obsidian.',
    noTemplate: "Its template, chosen in Obsidian's settings, is not in the vault.",
    badPath: "Its format, chosen in Obsidian's settings, does not give a visible path of the vault.",
  },
};

const MESSAGES: Record<Language, PaneMessages> = { fr, en };

export function paneMessagesFor(language: Language): PaneMessages {
  return MESSAGES[language];
}

/**
 * Kasten's strings for the desk, but one: the daily card's link is named for the site, which opens Obsidian. Here it
 * leads to today's daily once there is one, and to the last one before that.
 */
export function deskMessagesFor(language: Language, daily: DeskData['daily']): SharedMessages {
  const messages = sharedMessagesFor(language);
  const dailyOpen = daily?.exists ? messages.desk.dailyToday : MESSAGES[language].openLastDaily;
  return { ...messages, desk: { ...messages.desk, dailyOpen } };
}
