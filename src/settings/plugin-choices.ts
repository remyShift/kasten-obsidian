import { noteFileName } from '@/authoring/note-name';
import type { PluginSettings } from '@/settings/settings';
import { readChoices, type ReadChoices, type Rules } from './saved-values';
import { folderFrom, RefusedSetting, textOf } from './setting-rules';

/** Kasten's two official plugins, which this one draws as pages of its own (docs/adr/0023). */
export const PLUGIN_IDS = ['tracking', 'timetable'] as const;
export type PluginId = (typeof PLUGIN_IDS)[number];

export const isPluginId = (id: unknown): id is PluginId => PLUGIN_IDS.some((known) => known === id);

/** What the user chose for them. Turned off or without a folder, a page has no tab, reads nothing and writes nothing. */
export interface PluginChoices {
  trackingOn: boolean;
  trackingFolder: string;
  /** Empty: the name of the page. */
  trackingLabel: string;
  timetableOn: boolean;
  timetableFolder: string;
  timetableLabel: string;
  /** The name of its note, without `.md`. Empty: the plugin's, in Obsidian's language. */
  timetableNote: string;
}

export const NO_PLUGIN_CHOICES: PluginChoices = {
  ...{ trackingOn: false, trackingFolder: '', trackingLabel: '' },
  ...{ timetableOn: false, timetableFolder: '', timetableLabel: '', timetableNote: '' },
};

const folderOrNone = (value: unknown) => textOf(value) && folderFrom(value, []);

const RULES: Rules<PluginChoices> = {
  trackingOn: switchFrom,
  trackingFolder: folderOrNone,
  trackingLabel: textOf,
  timetableOn: switchFrom,
  timetableFolder: folderOrNone,
  timetableLabel: textOf,
  timetableNote: noteNameFrom,
};

/** The choices with this one made; throws the `RefusedSetting` of the rule it breaks. */
export const withPluginChoice = (choices: PluginChoices, key: keyof PluginChoices, value: unknown): PluginChoices => ({
  ...choices,
  [key]: RULES[key](value),
});

export const readPluginChoices = (saved: Record<string, unknown>): ReadChoices<PluginChoices> =>
  readChoices(RULES, NO_PLUGIN_CHOICES, { ...switchesOf(saved), ...saved });

/** 0.8.0 had no switch: a page was on once it had a folder, and stays so. */
const switchesOf = ({ trackingFolder, timetableFolder }: Record<string, unknown>) => ({
  trackingOn: textOf(trackingFolder) !== '',
  timetableOn: textOf(timetableFolder) !== '',
});

function switchFrom(value: unknown): boolean {
  if (typeof value !== 'boolean') throw new RefusedSetting((messages) => messages.notAChoice);
  return value;
}

/** A name and not a path: the note is in the folder itself. */
function noteNameFrom(value: unknown): string {
  const name = textOf(value).replace(/\.md$/i, '').normalize('NFC');
  if (name && noteFileName(name) !== `${name}.md`) throw new RefusedSetting((messages) => messages.notANoteName(name));
  return name;
}

/** Those turned on that have a folder, as Kasten's settings hold a plugin. No file of theirs is loaded: `hash` stays empty. */
export function pluginsOf(choices: PluginChoices): PluginSettings[] {
  const { trackingFolder, trackingLabel, timetableFolder, timetableLabel, timetableNote } = choices;
  const all: (PluginSettings & { id: PluginId })[] = [
    { id: 'tracking', folder: trackingFolder, tabLabel: trackingLabel, hash: '', settings: {} },
    {
      ...{ id: 'timetable', folder: timetableFolder, tabLabel: timetableLabel, hash: '' },
      settings: { note: timetableNote },
    },
  ];
  return all.filter(({ id, folder }) => choices[`${id}On`] && folder !== '');
}
