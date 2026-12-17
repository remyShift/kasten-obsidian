import { useMemo } from 'react';
import { NamePlate } from '@/features/shell/NamePlate';
import { TabStrip } from '@/features/shell/TabStrip';
import { useMessages } from '@/shared/i18n/I18nProvider';
import { noteCount } from '@/vault-index/graph-queries';
import type { FilledIndex } from '../live-index/live-index';
import { pageHref } from './links';
import { DESK, PROJECTS, type Page } from './pages';
import { PlainLink } from './PlainLink';

/** The plugin asks nobody's name: the plate reads KASTEN alone. */
const NO_OWNER = '';

/** The site's header, without what Obsidian already has: its search, its new note, its theme and its settings. */
export function PaneHeader({ page, index }: { page: Page; index: FilledIndex | null }) {
  const messages = useMessages();
  const count = useMemo(() => (index ? noteCount(index.db) : null), [index]);
  const tabs = [
    { href: pageHref(DESK), label: messages.sections.desk, current: page.page === 'desk' },
    { href: pageHref(PROJECTS), label: messages.sections.projects, current: page.page !== 'desk' },
  ];
  return (
    <header className="mx-auto max-w-page px-gutter pt-4.5">
      <NamePlate owner={NO_OWNER} noteCount={count} href={pageHref(DESK)} messages={messages} Link={PlainLink} />
      <TabStrip label={messages.header.sectionsLabel} tabs={tabs} Link={PlainLink} />
    </header>
  );
}
