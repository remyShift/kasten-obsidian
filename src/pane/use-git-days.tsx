import { useEffect, useSyncExternalStore, type ReactNode } from 'react';
import type { Language } from '@/shared/i18n/language';
import type { GitDays, GitHistory } from '../activity/git-history';
import { paneMessagesFor } from './messages';
import { Warning } from './Warning';

export function useGitDays(history: GitHistory, language: Language): { days: GitDays | null; trouble: ReactNode } {
  const { days, problem } = useSyncExternalStore(history.subscribe, history.getSnapshot);
  useEffect(() => void history.look(), [history]);
  if (problem === null) return { days, trouble: null };
  const messages = paneMessagesFor(language);
  const trouble = (
    <Warning act={() => void history.lookAgain()} action={messages.tryAgain}>
      {messages.gitUnread}
      <span className="block text-13 wrap-anywhere text-muted">{problem}</span>
    </Warning>
  );
  return { days, trouble };
}
