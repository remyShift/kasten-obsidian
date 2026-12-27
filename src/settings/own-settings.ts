import type { TabsLayout } from '@/settings/header-tabs';
import type { PinnedProject } from '@/settings/settings';
import type { DrawerInput } from '@/vault-index/drawers';
import { NO_PLUGIN_CHOICES, readPluginChoices, type PluginChoices } from './plugin-choices';
import { NO_PROJECT_CHOICES, readProjectChoices, type ProjectChoices } from './project-choices';
import { readList, type Refusal } from './saved-values';
import {
  drawerFrom,
  folderFrom,
  isRecord,
  pinnedFrom,
  RefusedSetting,
  shelfFrom,
  tabIdFrom,
  type ShelfInput,
} from './setting-rules';
import { NO_VAULT_CHOICES, readVaultChoices, type VaultChoices } from './vault-choices';

export interface OwnSettings extends VaultChoices, ProjectChoices, PluginChoices {
  drawers: DrawerInput[];
  excludedFolders: string[];
  shelves: ShelfInput[];
  pinned: PinnedProject[];
  tabs: TabsLayout;
}

export const NO_OWN_SETTINGS: OwnSettings = {
  ...{ drawers: [], excludedFolders: [], shelves: [], pinned: [], tabs: { order: [], hidden: [] } },
  ...NO_VAULT_CHOICES,
  ...NO_PROJECT_CHOICES,
  ...NO_PLUGIN_CHOICES,
};

export interface ReadSettings {
  settings: OwnSettings;
  refusals: Refusal[];
}

/** Checked by hand: Kasten's schema would bring zod (docs/adr/0003). A refused entry does not take the others down. */
export function readOwnSettings(saved: unknown): ReadSettings {
  const fields = isRecord(saved) ? saved : {};
  const drawers = readList('drawers', fields.drawers, drawerFrom);
  const excludedFolders = readList<string>('excludedFolders', fields.excludedFolders, folderFrom);
  const shelves = readList('shelves', fields.shelves, shelfFrom);
  const pinned = readList('pinned', fields.pinned, pinnedFrom);
  const tabs = readTabs(fields.tabs);
  const vault = readVaultChoices(fields);
  const projects = readProjectChoices(fields);
  const plugins = readPluginChoices(fields);
  const refusals = [drawers, excludedFolders, shelves, pinned, tabs, vault, projects, plugins].flatMap(
    (read) => read.refusals,
  );
  return {
    settings: {
      drawers: drawers.kept,
      excludedFolders: excludedFolders.kept,
      shelves: shelves.kept,
      pinned: pinned.kept,
      tabs: tabs.kept,
      ...vault.choices,
      ...projects.choices,
      ...plugins.choices,
    },
    refusals,
  };
}

function readTabs(saved: unknown): { kept: TabsLayout; refusals: Refusal[] } {
  if (saved !== undefined && !isRecord(saved))
    return { kept: NO_OWN_SETTINGS.tabs, refusals: [{ place: 'tabs', setting: NOT_THE_TABS }] };
  const order = readList('tabs.order', saved?.order, tabIdFrom);
  const hidden = readList('tabs.hidden', saved?.hidden, tabIdFrom);
  return { kept: { order: order.kept, hidden: hidden.kept }, refusals: [...order.refusals, ...hidden.refusals] };
}

const NOT_THE_TABS = new RefusedSetting((messages) => messages.notTheTabs);
