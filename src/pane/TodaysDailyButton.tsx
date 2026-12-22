import { createContext, useContext, useState, type MouseEvent as ReactMouseEvent } from 'react';
import type { DailyButtonProps } from '@/features/desk/DailyCard';
import type { SharedMessages } from '@/shared/i18n/shared-messages';
import { UnusableDailyError } from '../daily/todays-daily';
import type { PaneMessages } from './messages';

interface DailyActions {
  /** Opens today's daily, created if it is missing; fails with the reason it could not. */
  open: (event: MouseEvent) => Promise<void>;
  isThere: boolean;
  messages: { pane: PaneMessages; desk: SharedMessages['desk'] };
}

/** `Desk` gives its daily button no more than a class: the rest reaches it from the pane this way. */
export const DailyContext = createContext<DailyActions | null>(null);

/** Nothing once today's daily is there: the card's own link opens it, and a second button would do the same. */
export function TodaysDailyButton({ className, first }: DailyButtonProps) {
  const daily = useContext(DailyContext);
  const [state, setState] = useState<{ isOpening: boolean; failure: string | null }>({
    isOpening: false,
    failure: null,
  });
  if (!daily || daily.isThere) return null;

  const { pane, desk } = daily.messages;
  const open = async (event: ReactMouseEvent) => {
    setState({ isOpening: true, failure: null });
    const failure = await daily.open(event.nativeEvent).then(
      () => null,
      (error: unknown) => reasonOf(error, pane),
    );
    setState({ isOpening: false, failure });
  };
  return (
    <>
      <button type="button" className={className} onClick={(event) => void open(event)} disabled={state.isOpening}>
        {first ? desk.dailyFirst : desk.dailyToday}
      </button>
      {state.failure !== null && (
        <p role="alert" className="my-4 basis-full">
          {desk.dailyFailed} {state.failure}
        </p>
      )}
    </>
  );
}

function reasonOf(error: unknown, messages: PaneMessages): string {
  if (error instanceof UnusableDailyError) return messages.dailyTrouble[error.trouble];
  return error instanceof Error ? error.message : String(error);
}
