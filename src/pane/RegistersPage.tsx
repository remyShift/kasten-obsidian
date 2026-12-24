import { useMemo, useRef } from 'react';
import { Registers } from '@/features/registers/Registers';
import { getRegistersData } from '@/features/registers/registers-data';
import type { Language } from '@/shared/i18n/language';
import { sharedMessagesFor } from '@/shared/i18n/shared-messages';
import { creationsByFileDate } from '@/vault-index/day-counts';
import type { GitHistory } from '../activity/git-history';
import type { FilledIndex } from '../live-index/live-index';
import { timed } from '../live-index/timed';
import { VAULT_LINKS } from './links';
import { useGitDays } from './use-git-days';
import { useHeldWhileHidden } from './use-held-while-hidden';
import { useToday } from './use-today';

interface RegistersPageProps {
  index: FilledIndex;
  language: Language;
  files: string[];
  gitHistory: GitHistory;
}

/** The statistics of the vault. Its days count the notes changed when git tells them, else those created (docs/adr/0024). */
export function RegistersPage({ index, language, files, gitHistory }: RegistersPageProps) {
  const page = useRef<HTMLDivElement>(null);
  const { days, trouble } = useGitDays(gitHistory, language);
  const vault = useMemo(() => ({ index, files, days }), [index, files, days]);
  const { held } = useHeldWhileHidden(vault, page);
  const today = useToday();
  const registers = useMemo(() => {
    const { db, settings, drawers } = held.index;
    return timed('kasten:registers', () =>
      getRegistersData(db, settings, {
        ...{ drawers, today },
        activity: held.days?.activity ?? creationsByFileDate(db),
        attachments: held.files,
        // Among the files already.
        excludedNotes: [],
      }),
    );
  }, [held, today]);
  return (
    <div ref={page}>
      {trouble}
      <Registers
        {...{ registers, today }}
        links={VAULT_LINKS}
        messages={sharedMessagesFor(language)}
        counted={held.days ? 'activity' : 'creations'}
      />
    </div>
  );
}
