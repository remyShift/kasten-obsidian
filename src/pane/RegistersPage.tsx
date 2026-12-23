import { useMemo, useRef } from 'react';
import { Registers } from '@/features/registers/Registers';
import { getRegistersData } from '@/features/registers/registers-data';
import type { Language } from '@/shared/i18n/language';
import { sharedMessagesFor } from '@/shared/i18n/shared-messages';
import { creationsByFileDate } from '@/vault-index/day-counts';
import type { FilledIndex } from '../live-index/live-index';
import { timed } from '../live-index/timed';
import { VAULT_LINKS } from './links';
import { useHeldWhileHidden } from './use-held-while-hidden';
import { useToday } from './use-today';

interface RegistersPageProps {
  index: FilledIndex;
  language: Language;
  files: () => string[];
}

/** The statistics of the vault. Its days count the notes created: the plugin does not start git (docs/adr/0009). */
export function RegistersPage({ index, language, files }: RegistersPageProps) {
  const page = useRef<HTMLDivElement>(null);
  const { held } = useHeldWhileHidden(index, page);
  const today = useToday();
  const registers = useMemo(() => {
    const { db, settings, drawers } = held;
    return timed('kasten:registers', () =>
      getRegistersData(db, settings, {
        ...{ drawers, today },
        activity: creationsByFileDate(db),
        attachments: files(),
        // Among the files already.
        excludedNotes: [],
      }),
    );
  }, [held, today, files]);
  return (
    <div ref={page}>
      <Registers
        {...{ registers, today }}
        links={VAULT_LINKS}
        messages={sharedMessagesFor(language)}
        counted="creations"
      />
    </div>
  );
}
