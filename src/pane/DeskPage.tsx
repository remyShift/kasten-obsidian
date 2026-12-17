import { useMemo } from 'react';
import { Desk } from '@/features/desk/Desk';
import type { Language } from '@/shared/i18n/language';
import type { FilledIndex } from '../live-index/live-index';
import { noteHref } from './links';
import { deskMessagesFor, paneMessagesFor } from './messages';
import { DailyContext, TodaysDailyButton } from './TodaysDailyButton';
import { useDesk } from './use-desk';

interface DeskPageProps {
  index: FilledIndex;
  language: Language;
  openTodaysDaily: (event: MouseEvent) => Promise<void>;
}

export function DeskPage({ index, language, openTodaysDaily }: DeskPageProps) {
  const { desk, today } = useDesk(index);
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
      <Desk
        desk={desk}
        today={today}
        messages={deskMessagesFor(language, desk.daily)}
        noteHref={noteHref}
        obsidianHref={noteHref}
        DailyButton={TodaysDailyButton}
      />
    </DailyContext>
  );
}
