import { pinnedTabId, pluginTabId, SECTION_TABS, type SectionTab } from '@/settings/header-tabs';
import type { PinnedProject, PluginSettings } from '@/settings/settings';
import type { Language } from '@/shared/i18n/language';
import { sharedMessagesFor } from '@/shared/i18n/shared-messages';
import { isPluginId } from '../settings/plugin-choices';
import { paneMessagesFor } from './messages';
import { ARCHIVIST, CORKBOARD, DESK, drawerOn, pinnedOn, pluginOn, PROJECTS, REGISTERS, type Page } from './pages';

export interface PaneTab {
  /** What the settings order and hide it by (docs/adr/0021). */
  id: string;
  label: string;
  kind: 'section' | 'pinned' | 'plugin';
  /** The one it opens. */
  page: Page;
}

const SECTION_PAGES: Record<SectionTab, Page> = {
  desk: DESK,
  drawer: drawerOn(''),
  corkboard: CORKBOARD,
  projects: PROJECTS,
  archivist: ARCHIVIST,
  registers: REGISTERS,
};

/** What the settings give a tab of its own. */
export interface TabbedFolders {
  pinned: PinnedProject[];
  plugins: Pick<PluginSettings, 'id' | 'tabLabel'>[];
}

/**
 * Every tab there is, those the settings hide too, in the order they have when the settings give none. The header and
 * the settings both start from here: a new kind of tab is added here, and in `tabIdOf`.
 */
export function tabsOf({ pinned, plugins }: TabbedFolders, language: Language): PaneTab[] {
  const { sections } = sharedMessagesFor(language);
  const { pluginNames } = paneMessagesFor(language);
  return [
    ...SECTION_TABS.map((id) => ({ id, label: sections[id], kind: 'section' as const, page: SECTION_PAGES[id] })),
    ...pinned.map(({ folder, label }) => ({
      id: pinnedTabId(folder),
      label,
      kind: 'pinned' as const,
      page: pinnedOn(folder),
    })),
    ...plugins.flatMap(({ id, tabLabel }) =>
      isPluginId(id)
        ? [{ id: pluginTabId(id), label: tabLabel || pluginNames[id], kind: 'plugin' as const, page: pluginOn(id) }]
        : [],
    ),
  ];
}

/** The tab a page is under. */
export function tabIdOf(page: Page): string {
  if (page.page === 'pinned') return pinnedTabId(page.tab);
  if (page.page === 'plugin') return pluginTabId(page.id);
  return page.page === 'project' ? PROJECTS.page : page.page;
}
