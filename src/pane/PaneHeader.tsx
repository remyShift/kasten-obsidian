import { useLayoutEffect, useMemo, useRef } from 'react';
import { NamePlate } from '@/features/shell/NamePlate';
import { TabStrip } from '@/features/shell/TabStrip';
import { arrangedTabs } from '@/settings/header-tabs';
import { useSharedMessages } from '@/shared/i18n/I18nProvider';
import type { Language } from '@/shared/i18n/language';
import { noteCount } from '@/vault-index/graph-queries';
import type { FilledIndex } from '../live-index/live-index';
import type { OwnSettings } from '../settings/own-settings';
import { tabbedFolders } from '../settings/tabs-list';
import { pageHref } from './links';
import { NewCard, type NewCardProps } from './NewCard';
import { DESK, type Page } from './pages';
import { PlainLink } from './PlainLink';
import { tabIdOf, tabsOf } from './tabs';

interface PaneHeaderProps {
  page: Page;
  index: FilledIndex | null;
  language: Language;
  /** Those in force, while the vault is not read yet: a hidden tab would show for an instant. */
  ownSettings: () => OwnSettings;
  newCard: NewCardProps;
}

/** The site's header, without what Obsidian already has: its search, its theme and its settings. */
export function PaneHeader({ page, index, language, ownSettings, newCard }: PaneHeaderProps) {
  const messages = useSharedMessages();
  const count = useMemo(() => (index ? noteCount(index.db) : null), [index]);
  const { owner, layout, folders } = index ? readSettings(index) : chosenSettings(ownSettings());
  const current = tabIdOf(page);
  const tabs = arrangedTabs(tabsOf(folders, language), layout)
    .filter(({ hidden }) => !hidden)
    .map((tab) => ({ href: pageHref(tab.page), label: tab.label, current: tab.id === current }));
  const header = useRef<HTMLElement>(null);
  const strip = tabs.map(({ href }) => href).join();
  useLayoutEffect(() => {
    if (header.current) showCurrentTab(header.current);
  }, [current, strip]);
  return (
    <header ref={header} className="mx-auto max-w-page px-gutter pt-4.5">
      <div className="flex flex-wrap items-center justify-between gap-3.5">
        <NamePlate {...{ owner, messages }} noteCount={count} href={pageHref(DESK)} Link={PlainLink} />
        <NewCard {...newCard} />
      </div>
      <TabStrip label={messages.header.sectionsLabel} tabs={tabs} Link={PlainLink} />
    </header>
  );
}

const readSettings = ({ settings: { owner, tabs, projects, plugins } }: FilledIndex) => ({
  ...{ owner, layout: tabs },
  folders: { pinned: projects.pinned, plugins },
});

const chosenSettings = (own: OwnSettings) => ({ owner: own.owner, layout: own.tabs, folders: tabbedFolders(own) });

/** In a narrow pane the tabs scroll sideways. Without `scrollIntoView`, which moves all that scrolls around them too. */
function showCurrentTab(header: HTMLElement): void {
  const tab = header.querySelector('nav [aria-current=page]');
  const strip = tab?.closest('nav');
  if (!tab || !strip) return;
  const [shown, whole] = [strip.getBoundingClientRect(), tab.getBoundingClientRect()];
  strip.scrollLeft += Math.max(0, whole.right - shown.right) + Math.min(0, whole.left - shown.left);
}
