import { useMemo, useRef } from 'react';
import { PinnedFolder } from '@/features/pinned/PinnedFolder';
import { pinnedView } from '@/features/pinned/pinned-view';
import type { Language } from '@/shared/i18n/language';
import { sharedMessagesFor } from '@/shared/i18n/shared-messages';
import type { FilledIndex } from '../live-index/live-index';
import { pageHref, VAULT_LINKS } from './links';
import { paneMessagesFor } from './messages';
import { MissingPage } from './MissingPage';
import { drawerOn, pinnedOn, type PinnedPlace } from './pages';
import { useHeldWhileHidden } from './use-held-while-hidden';

interface PinnedTabPageProps {
  place: PinnedPlace;
  index: FilledIndex;
  language: Language;
}

/** The folder of a pinned tab, or one under it (docs/adr/0018). */
export function PinnedTabPage({ place, index, language }: PinnedTabPageProps) {
  const page = useRef<HTMLDivElement>(null);
  const { held } = useHeldWhileHidden(index, page);
  return (
    <div ref={page}>
      <ShownFolder {...{ place, language }} index={held} />
    </div>
  );
}

function ShownFolder({ place: { tab, folder }, index, language }: PinnedTabPageProps) {
  const pinned = index.settings.projects.pinned.find((one) => one.folder === tab);
  const view = useMemo(() => (pinned ? pinnedView(index, pinned, folder) : null), [index, pinned, folder]);
  const messages = sharedMessagesFor(language);
  const name = folder.slice(folder.lastIndexOf('/') + 1);
  if (!pinned) {
    const { notPinned, seeInDrawer } = paneMessagesFor(language);
    const drawer = { href: pageHref(drawerOn(folder)), label: seeInDrawer };
    return <MissingPage name={name} message={notPinned} instead={drawer} />;
  }
  if (!view) {
    const top = { href: pageHref(pinnedOn(tab)), label: pinned.label };
    return <MissingPage name={name} message={messages.drawer.notFound} instead={top} />;
  }
  const links = { ...VAULT_LINKS, folderHref: (below: string) => pageHref(pinnedOn(tab, below)) };
  return <PinnedFolder view={view} links={links} messages={messages} />;
}
