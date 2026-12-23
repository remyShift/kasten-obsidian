import type { PinnedProject } from '@/settings/settings';
import type { DrawerInput } from '@/vault-index/drawers';
import type { SettingsMessages } from './messages';
import { NO_PROJECT_CHOICES, readProjectChoices, type ProjectChoices } from './project-choices';
import {
  drawerFrom,
  folderFrom,
  isRecord,
  pinnedFrom,
  RefusedSetting,
  shelfFrom,
  valueOrRefusal,
  type ShelfInput,
} from './setting-rules';

/** What the plugin asks its user, kept in its `data.json`. Everything else comes from Obsidian (docs/adr/0006). */
export interface OwnSettings extends ProjectChoices {
  /** Their order gives their colour. Empty: one drawer per folder at the root of the vault. */
  drawers: DrawerInput[];
  excludedFolders: string[];
  shelves: ShelfInput[];
  /** The folders with a tab of their own, in the order of their tabs. */
  pinned: PinnedProject[];
}

export const NO_OWN_SETTINGS: OwnSettings = {
  ...{ drawers: [], excludedFolders: [], shelves: [], pinned: [] },
  ...NO_PROJECT_CHOICES,
};

export interface ReadSettings {
  settings: OwnSettings;
  /** Where each entry left out was, and why it was refused. */
  refused: string[];
}

/** Checked by hand: Kasten's schema would bring zod (docs/adr/0003). A refused entry does not take the others down. */
export function readOwnSettings(saved: unknown, messages: SettingsMessages): ReadSettings {
  const fields = isRecord(saved) ? saved : {};
  const drawers = readList(fields.drawers, drawerFrom);
  const excludedFolders = readList<string>(fields.excludedFolders, folderFrom);
  const shelves = readList(fields.shelves, shelfFrom);
  const pinned = readList(fields.pinned, pinnedFrom);
  const projects = readProjectChoices(fields);
  const reasonsOf = (name: keyof OwnSettings, refusals: Refusal[]) =>
    refusals.map(({ position, setting }) => {
      const place = position === null ? name : `${name}, ${position + 1}`;
      return `${place}: ${setting.reasonIn(messages)}`;
    });
  return {
    settings: {
      drawers: drawers.kept,
      excludedFolders: excludedFolders.kept,
      shelves: shelves.kept,
      pinned: pinned.kept,
      ...projects.choices,
    },
    refused: [
      ...reasonsOf('drawers', drawers.refusals),
      ...reasonsOf('excludedFolders', excludedFolders.refusals),
      ...reasonsOf('shelves', shelves.refusals),
      ...reasonsOf('pinned', pinned.refusals),
      ...projects.refusals.map(({ place, setting }) => `${place}: ${setting.reasonIn(messages)}`),
    ],
  };
}

interface Refusal {
  /** Null when the whole list was refused. */
  position: number | null;
  setting: RefusedSetting;
}

function readList<Entry>(
  list: unknown,
  entryFrom: (entry: unknown, kept: Entry[]) => Entry,
): { kept: Entry[]; refusals: Refusal[] } {
  if (list === undefined) return { kept: [], refusals: [] };
  if (!Array.isArray(list)) return { kept: [], refusals: [{ position: null, setting: NOT_A_LIST }] };
  const kept: Entry[] = [];
  const refusals: Refusal[] = [];
  list.forEach((entry: unknown, position) => {
    const read = valueOrRefusal(() => entryFrom(entry, kept));
    if (read instanceof RefusedSetting) refusals.push({ position, setting: read });
    else kept.push(read);
  });
  return { kept, refusals };
}

const NOT_A_LIST = new RefusedSetting((messages) => messages.notAList);
