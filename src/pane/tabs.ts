import { pinnedTabId, pluginTabId, SECTION_TABS, type SectionTab } from '@/settings/header-tabs';
import type { PinnedProject, PluginSettings } from '@/settings/settings';
import type { Language } from '@/shared/i18n/language';
import { sharedMessagesFor } from '@/shared/i18n/shared-messages';
import { isPluginId } from '../settings/plugin-choices';
import { paneMessagesFor } from './messages';
import { ARCHIVIST, CORKBOARD, DESK, drawerOn, pinnedOn, pluginOn, PROJECTS, REGISTERS, type Page } from './pages';

export interface PaneTab {
  id: string;
  label: string;
  kind: 'section' | 'pinned' | 'plugin';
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

export interface TabbedFolders {
  pinned: PinnedProject[];
  plugins: Pick<PluginSettings, 'id' | 'tabLabel'>[];
}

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

export function tabIdOf(page: Page): string {
  if (page.page === 'pinned') return pinnedTabId(page.tab);
  if (page.page === 'plugin') return pluginTabId(page.id);
  return page.page === 'project' ? PROJECTS.page : page.page;
}
