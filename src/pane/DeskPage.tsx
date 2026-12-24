import { useMemo, useRef } from 'react';
import { AskCard } from '@/features/desk/AskCard';
import { Desk } from '@/features/desk/Desk';
import type { Language } from '@/shared/i18n/language';
import type { GitHistory } from '../activity/git-history';
import type { FilledIndex } from '../live-index/live-index';
import { noteHref } from './links';
import { AskContext, AskForm } from './AskForm';
import { deskMessagesFor, paneMessagesFor } from './messages';
import type { Page } from './pages';
import { DailyContext, TodaysDailyButton } from './TodaysDailyButton';
import { useDesk } from './use-desk';
import { useGitDays } from './use-git-days';
import { useHeldWhileHidden } from './use-held-while-hidden';

interface DeskPageProps {
  index: FilledIndex;
  language: Language;
  gitHistory: GitHistory;
  openTodaysDaily: (event: MouseEvent) => Promise<void>;
  openPage: (page: Page, event: MouseEvent | null) => void;
}

export function DeskPage({ index, language, gitHistory, openTodaysDaily, openPage }: DeskPageProps) {
  const page = useRef<HTMLDivElement>(null);
  const { days, trouble } = useGitDays(gitHistory, language);
  const { held } = useHeldWhileHidden(
    useMemo(() => ({ index, days }), [index, days]),
    page,
  );
  const { desk, today } = useDesk(held.index, held.days?.creations);
  const isThere = desk.daily?.exists ?? false;
  const daily = useMemo(
    () => ({
      open: openTodaysDaily,
      isThere,
      messages: { pane: paneMessagesFor(language), desk: deskMessagesFor(language, null).desk },
    }),
    [openTodaysDaily, isThere, language],
  );
  const messages = deskMessagesFor(language, desk.daily);
  return (
    <div ref={page}>
      {trouble}
      <DailyContext value={daily}>
        <Desk
          desk={desk}
          today={today}
          messages={messages}
          noteHref={noteHref}
          obsidianHref={noteHref}
          DailyButton={TodaysDailyButton}
          questionCard={
            <AskContext value={openPage}>
              <AskCard messages={messages} Form={AskForm} />
            </AskContext>
          }
        />
      </DailyContext>
    </div>
  );
}
