import { noteFileName } from '@/authoring/note-name';
import type { PluginSettings } from '@/settings/settings';
import { readChoices, type ReadChoices, type Rules } from './saved-values';
import { folderFrom, RefusedSetting, textOf } from './setting-rules';

export const PLUGIN_IDS = ['tracking', 'timetable'] as const;
export type PluginId = (typeof PLUGIN_IDS)[number];

export const isPluginId = (id: unknown): id is PluginId => PLUGIN_IDS.some((known) => known === id);

export interface PluginChoices {
  trackingOn: boolean;
  trackingFolder: string;
  trackingLabel: string;
  timetableOn: boolean;
  timetableFolder: string;
  timetableLabel: string;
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

function noteNameFrom(value: unknown): string {
  const name = textOf(value).replace(/\.md$/i, '').normalize('NFC');
  if (name && noteFileName(name) !== `${name}.md`) throw new RefusedSetting((messages) => messages.notANoteName(name));
  return name;
}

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
