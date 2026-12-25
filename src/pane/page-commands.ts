import { pinnedTabId } from '@/settings/header-tabs';
import type { PinnedProject } from '@/settings/settings';
import type { LiveIndex } from '../live-index/live-index';
import type { OwnSettings } from '../settings/own-settings';
import type { PaneMessages } from './messages';
import { ASK, CORKBOARD, DESK, drawerOn, pinnedOn, PROJECTS, REGISTERS, type Page } from './pages';

/** A command of Obsidian's that opens a page (docs/adr/0027). */
export interface PageCommand {
  /** Obsidian keeps a hotkey under it: changed, the user's hotkey is lost. */
  id: string;
  name: string;
  page: Page;
}

export function pageCommands(messages: PaneMessages): PageCommand[] {
  return [
    { id: 'open-desk', name: messages.openDesk, page: DESK },
    { id: 'open-drawer', name: messages.openDrawer, page: drawerOn('') },
    { id: 'open-corkboard', name: messages.openCorkboard, page: CORKBOARD },
    { id: 'open-projects', name: messages.openProjects, page: PROJECTS },
    { id: 'ask-archivist', name: messages.askArchivist, page: ASK },
    { id: 'open-registers', name: messages.openRegisters, page: REGISTERS },
  ];
}

interface PinnedTabsOptions {
  liveIndex: Pick<LiveIndex, 'getSnapshot' | 'subscribe'>;
  /** Those in force, while the vault is not read yet. */
  ownSettings: () => OwnSettings;
  messages: PaneMessages;
  commands: { add: (command: PageCommand) => void; remove: (id: string) => void };
}

/**
 * Gives each pinned tab its command, and keeps them in step with the settings the vault was last read with, as the
 * header does: a command given sooner would lead to a page that does not know its folder yet.
 */
export function followPinnedTabs({ liveIndex, ownSettings, messages, commands }: PinnedTabsOptions): () => void {
  let labels = new Map<string, string>();
  const follow = () => {
    const { index } = liveIndex.getSnapshot();
    const { pinned } = index ? index.settings.projects : ownSettings();
    const next = new Map(pinned.map(({ folder, label }) => [folder, label]));
    const changed = ([folder, label]: [string, string]) => next.get(folder) !== label;
    for (const [folder] of [...labels].filter(changed)) commands.remove(pinnedCommandId(folder));
    for (const tab of pinned) if (labels.get(tab.folder) !== tab.label) commands.add(pinnedCommand(tab, messages));
    labels = next;
  };
  follow();
  return liveIndex.subscribe(follow);
}

const pinnedCommand = ({ folder, label }: PinnedProject, messages: PaneMessages): PageCommand => ({
  id: pinnedCommandId(folder),
  name: messages.openPinned(label),
  page: pinnedOn(folder),
});

/** From the folder, which a new label does not change. */
const pinnedCommandId = (folder: string) => `open-${pinnedTabId(folder)}`;
