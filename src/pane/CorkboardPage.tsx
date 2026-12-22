import { memo, useCallback, useRef } from 'react';
import { Corkboard } from '@/features/corkboard/Corkboard';
import type { Language } from '@/shared/i18n/language';
import { useSharedMessages } from '@/shared/i18n/I18nProvider';
import type { FilledIndex } from '../live-index/live-index';
import { openHref, pageHref, type LinkTargets } from './links';
import { paneMessagesFor } from './messages';
import { MissingPage } from './MissingPage';
import { CORKBOARD, type CorkboardPlace } from './pages';
import { PlainLink } from './PlainLink';
import { useCorkboard } from './use-corkboard';
import { useHeldWhileHidden } from './use-held-while-hidden';

export interface CorkboardPageProps extends Pick<LinkTargets, 'openNote' | 'openPage'> {
  place: CorkboardPlace;
  index: FilledIndex;
  language: Language;
}

/** Drawn again only for another view: its props are the same from one update of the index to the next. */
const SteadyCorkboard = memo(Corkboard);

export function CorkboardPage({ place, index, language, openNote, openPage }: CorkboardPageProps) {
  const page = useRef<HTMLDivElement>(null);
  const view = useCorkboard(useHeldWhileHidden(index, page), place);
  const open = useCallback((href: string) => openHref(href, { openNote, openPage }, null), [openNote, openPage]);
  return (
    <div ref={page}>
      {view && (
        <main className="mx-auto max-w-page px-gutter pt-5 pb-4.5 [--board-height:max(320px,calc(100cqh-190px))] max-lg:[--board-height:max(320px,calc(100cqh-350px))]">
          <SteadyCorkboard view={view} Link={PlainLink} open={open} />
        </main>
      )}
      {!view && (place.centre ? <MissingCentre path={place.centre} language={language} /> : <NoLinks />)}
    </div>
  );
}

function MissingCentre({ path, language }: { path: string; language: Language }) {
  const messages = paneMessagesFor(language);
  const name = path.slice(path.lastIndexOf('/') + 1).replace(/\.md$/, '');
  const instead = { href: pageHref(CORKBOARD), label: messages.mostCited };
  return <MissingPage name={name} message={messages.missingNote} instead={instead} />;
}

function NoLinks() {
  const copy = useSharedMessages().corkboard;
  return (
    <main className="mx-auto max-w-page px-gutter pt-5 pb-16">
      <p className="card my-4 px-5.5 py-5">{copy.emptyVault}</p>
    </main>
  );
}
