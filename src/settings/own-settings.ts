import type { TabsLayout } from '@/settings/header-tabs';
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
  tabIdFrom,
  valueOrRefusal,
  type ShelfInput,
} from './setting-rules';

/** What the plugin asks its user, kept in its `data.json`. Everything else comes from Obsidian (docs/adr/0006). */
export interface OwnSettings extends ProjectChoices {
  /** Their order gives their colour. Empty: one drawer per folder at the root of the vault. */
  drawers: DrawerInput[];
  excludedFolders: string[];
  shelves: ShelfInput[];
  /** The folders with a tab of their own, in the order of their tabs when `tabs` gives none. */
  pinned: PinnedProject[];
  /** The order of the tabs and those hidden, by their names (docs/adr/0021). */
  tabs: TabsLayout;
}

export const NO_OWN_SETTINGS: OwnSettings = {
  ...{ drawers: [], excludedFolders: [], shelves: [], pinned: [], tabs: { order: [], hidden: [] } },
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
  const tabs = readTabs(fields.tabs);
  const projects = readProjectChoices(fields);
  const reasonsOf = (name: string, refusals: Refusal[]) =>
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
      tabs: tabs.kept,
      ...projects.choices,
    },
    refused: [
      ...reasonsOf('drawers', drawers.refusals),
      ...reasonsOf('excludedFolders', excludedFolders.refusals),
      ...reasonsOf('shelves', shelves.refusals),
      ...reasonsOf('pinned', pinned.refusals),
      ...tabs.refusals.flatMap(({ place, refusals }) => reasonsOf(place, refusals)),
      ...projects.refusals.map(({ place, setting }) => `${place}: ${setting.reasonIn(messages)}`),
    ],
  };
}

function readTabs(saved: unknown): { kept: TabsLayout; refusals: { place: string; refusals: Refusal[] }[] } {
  if (saved !== undefined && !isRecord(saved)) {
    const refused = { position: null, setting: NOT_THE_TABS };
    return { kept: NO_OWN_SETTINGS.tabs, refusals: [{ place: 'tabs', refusals: [refused] }] };
  }
  const order = readList(saved?.order, tabIdFrom);
  const hidden = readList(saved?.hidden, tabIdFrom);
  return {
    kept: { order: order.kept, hidden: hidden.kept },
    refusals: [
      { place: 'tabs.order', refusals: order.refusals },
      { place: 'tabs.hidden', refusals: hidden.refusals },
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
const NOT_THE_TABS = new RefusedSetting((messages) => messages.notTheTabs);
