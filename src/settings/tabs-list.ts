import { arrangedTabs } from '@/settings/header-tabs';
import type { Language } from '@/shared/i18n/language';
import { tabsOf, type TabbedFolders } from '../pane/tabs';
import type { SettingsMessages } from './messages';
import type { OwnSettings } from './own-settings';
import { pluginsOf } from './plugin-choices';
import type { SettingsStore } from './settings-store';

export interface TabsListOptions {
  store: SettingsStore;
  messages: SettingsMessages;
  language: Language;
  redraw: () => void;
}

/** What the list uses of a row and of a switch of Obsidian's (its `Setting` and `ToggleComponent`). */
interface SwitchRow {
  setName: (name: string) => unknown;
  addToggle: (fill: (toggle: Switch) => unknown) => unknown;
}
interface Switch {
  setValue: (on: boolean) => unknown;
  setTooltip: (tooltip: string) => unknown;
  onChange: (changed: (on: boolean) => void) => unknown;
}

export const tabbedFolders = (own: OwnSettings): TabbedFolders => ({ pinned: own.pinned, plugins: pluginsOf(own) });

/** Every tab of the pane, to move and to hide (docs/adr/0021). A change keeps the names of the tabs there are, and no other. */
export function tabsList({ store, messages, language, redraw }: TabsListOptions) {
  // Asked for again by each action: a switch turned since the page was drawn does not draw it again.
  const tabs = () => arrangedTabs(tabsOf(tabbedFolders(store.settings), language), store.settings.tabs);
  const keep = (next: { id: string; hidden: boolean }[]) =>
    void store.change({
      tabs: { order: next.map(({ id }) => id), hidden: next.filter(({ hidden }) => hidden).map(({ id }) => id) },
    });
  return {
    type: 'list' as const,
    id: 'tabs' as const,
    heading: messages.tabs,
    items: tabs().map(({ id, label, kind, hidden }) => ({
      id,
      name: label,
      desc: messages.tabKinds[kind],
      render: (row: SwitchRow) => {
        row.addToggle((toggle) => {
          toggle.setValue(!hidden);
          toggle.setTooltip(messages.showTab(label));
          toggle.onChange((shown) => keep(tabs().map((tab) => (tab.id === id ? { ...tab, hidden: !shown } : tab))));
        });
        // The name of a tab can be typed beside.
        return store.follow(id, () => row.setName(tabs().find((tab) => tab.id === id)?.label ?? label));
      },
    })),
    onReorder: (from: number, to: number) => {
      const moved = tabs().slice(from, from + 1);
      keep(
        tabs()
          .toSpliced(from, 1)
          .toSpliced(to, 0, ...moved),
      );
      redraw();
    },
  };
}
