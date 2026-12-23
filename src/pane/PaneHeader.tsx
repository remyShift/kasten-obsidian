import { useLayoutEffect, useMemo, useRef } from 'react';
import { NamePlate } from '@/features/shell/NamePlate';
import { TabStrip } from '@/features/shell/TabStrip';
import { useSharedMessages } from '@/shared/i18n/I18nProvider';
import { noteCount } from '@/vault-index/graph-queries';
import type { FilledIndex } from '../live-index/live-index';
import { pageHref } from './links';
import { ARCHIVIST, CORKBOARD, DESK, drawerOn, pinnedOn, PROJECTS, REGISTERS, type Page } from './pages';
import { PlainLink } from './PlainLink';

/** The plugin asks nobody's name: the plate reads KASTEN alone. */
const NO_OWNER = '';

/** The site's header, without what Obsidian already has: its search, its new note, its theme and its settings. */
export function PaneHeader({ page, index }: { page: Page; index: FilledIndex | null }) {
  const messages = useSharedMessages();
  const count = useMemo(() => (index ? noteCount(index.db) : null), [index]);
  const tabs = [
    { href: pageHref(DESK), label: messages.sections.desk, current: page.page === 'desk' },
    { href: pageHref(drawerOn('')), label: messages.sections.drawer, current: page.page === 'drawer' },
    { href: pageHref(CORKBOARD), label: messages.sections.corkboard, current: page.page === 'corkboard' },
    {
      href: pageHref(PROJECTS),
      label: messages.sections.projects,
      current: page.page === 'projects' || page.page === 'project',
    },
    { href: pageHref(ARCHIVIST), label: messages.sections.archivist, current: page.page === 'archivist' },
    { href: pageHref(REGISTERS), label: messages.sections.registers, current: page.page === 'registers' },
    ...pinnedTabs(page, index),
  ];
  // Not the page alone: a pinned tab is there only once the vault is read.
  const current = tabs.find((tab) => tab.current)?.href;
  const header = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    if (header.current) showCurrentTab(header.current);
  }, [current]);
  return (
    <header ref={header} className="mx-auto max-w-page px-gutter pt-4.5">
      <NamePlate owner={NO_OWNER} noteCount={count} href={pageHref(DESK)} messages={messages} Link={PlainLink} />
      <TabStrip label={messages.header.sectionsLabel} tabs={tabs} Link={PlainLink} />
    </header>
  );
}

/** After Kasten's pages, as on the site when its config gives no order. */
function pinnedTabs(page: Page, index: FilledIndex | null) {
  const pinned = index?.settings.projects.pinned ?? [];
  return pinned.map(({ folder, label }) => ({
    href: pageHref(pinnedOn(folder)),
    label,
    current: page.page === 'pinned' && page.tab === folder,
  }));
}

/** In a narrow pane the tabs scroll sideways. Without `scrollIntoView`, which moves all that scrolls around them too. */
function showCurrentTab(header: HTMLElement): void {
  const tab = header.querySelector('nav [aria-current=page]');
  const strip = tab?.closest('nav');
  if (!tab || !strip) return;
  const [shown, whole] = [strip.getBoundingClientRect(), tab.getBoundingClientRect()];
  strip.scrollLeft += Math.max(0, whole.right - shown.right) + Math.min(0, whole.left - shown.left);
}
