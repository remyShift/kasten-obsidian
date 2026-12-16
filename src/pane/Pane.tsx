import { useMemo, useSyncExternalStore, type ReactNode } from 'react';
import { Desk } from '@/features/desk/Desk';
import type { DeskData } from '@/features/desk/desk-data';
import type { Language } from '@/shared/i18n/language';
import type { LiveIndex, UnreadNote } from '../live-index/live-index';
import { deskMessagesFor, paneMessagesFor, type PaneMessages } from './messages';
import { followNoteLinks, noteHref } from './note-links';
import { DailyContext, TodaysDailyButton } from './TodaysDailyButton';
import { useDesk, type ReadCreations } from './use-desk';

/** More would push the desk out of sight. */
const NOTES_NAMED = 5;

export interface PaneProps {
  liveIndex: Pick<LiveIndex, 'subscribe' | 'getSnapshot' | 'rebuild'>;
  language: Language;
  /** The event tells where to open the note: here, or in a new tab with Cmd held down. */
  openNote: (path: string, event: MouseEvent) => void;
  openTodaysDaily: (event: MouseEvent) => Promise<void>;
  readCreations: ReadCreations;
}

export function Pane({ liveIndex, language, readCreations, ...actions }: PaneProps) {
  const { index, problem, unread } = useSyncExternalStore(liveIndex.subscribe, liveIndex.getSnapshot);
  const shown = useDesk(index, readCreations);
  const messages = paneMessagesFor(language);
  const warn = (children: ReactNode) => (
    <Warning messages={messages} rebuild={() => void liveIndex.rebuild()}>
      {children}
    </Warning>
  );
  return (
    <>
      {problem !== null &&
        warn(
          <>
            {index ? messages.outdated : messages.unreadable}
            <span className="block text-13 text-muted">{problem}</span>
          </>,
        )}
      {problem === null && unread.length > 0 && warn(<LeftOut notes={unread} messages={messages} />)}
      {shown && <DeskOfVault {...shown} {...actions} language={language} />}
      {!shown && problem === null && <p className="eyebrow px-gutter pt-7">{messages.reading}</p>}
    </>
  );
}

type DeskOfVaultProps = { desk: DeskData; today: Date } & Pick<PaneProps, 'language' | 'openNote' | 'openTodaysDaily'>;

function DeskOfVault({ desk, today, language, openNote, openTodaysDaily }: DeskOfVaultProps) {
  const messages = deskMessagesFor(language, desk.daily);
  const followLinks = followNoteLinks(openNote);
  const isThere = desk.daily?.exists ?? false;
  const daily = useMemo(
    () => ({
      open: openTodaysDaily,
      isThere,
      messages: { pane: paneMessagesFor(language), desk: deskMessagesFor(language, null).desk },
    }),
    [openTodaysDaily, isThere, language],
  );
  return (
    <DailyContext value={daily}>
      <div onClick={followLinks} onAuxClick={followLinks}>
        <Desk
          desk={desk}
          today={today}
          messages={messages}
          noteHref={noteHref}
          obsidianHref={noteHref}
          DailyButton={TodaysDailyButton}
        />
      </div>
    </DailyContext>
  );
}

function Warning({
  messages,
  rebuild,
  children,
}: {
  messages: PaneMessages;
  rebuild: () => void;
  children: ReactNode;
}) {
  return (
    <div className="mx-auto max-w-page px-gutter pt-7">
      <div role="alert" className="kraft flex flex-wrap items-center gap-4 border-t-6 border-t-stamp px-5 py-4">
        <div className="min-w-0 flex-[1_1_300px]">{children}</div>
        <button type="button" className="btn" onClick={rebuild}>
          {messages.rebuildIndex}
        </button>
      </div>
    </div>
  );
}

function LeftOut({ notes, messages }: { notes: UnreadNote[]; messages: PaneMessages }) {
  const others = notes.length - NOTES_NAMED;
  return (
    <>
      <p>{messages.leftOut(notes.length)}</p>
      <ul className="mt-1 text-13 text-muted">
        {notes.slice(0, NOTES_NAMED).map(({ path, reason }) => (
          <li key={path} title={reason} className="wrap-anywhere">
            {path}
          </li>
        ))}
        {others > 0 && <li>{messages.andMore(others)}</li>}
      </ul>
    </>
  );
}
