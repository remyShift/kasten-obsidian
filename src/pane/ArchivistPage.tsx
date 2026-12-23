import { useMemo, useState, useSyncExternalStore } from 'react';
import { answerLinks } from '@/archivist/ask';
import { Archivist as ArchivistDesk, type ShownAnswer } from '@/features/archivist/Archivist';
import type { ArchivistHost } from '@/features/archivist/archivist-host';
import { formatDate } from '@/shared/dates';
import type { Language } from '@/shared/i18n/language';
import { sharedMessagesFor } from '@/shared/i18n/shared-messages';
import type { Archivist } from '../archivist/archivist';
import type { FilledIndex } from '../live-index/live-index';
import { AnswerText } from './AnswerText';
import { noteHref, pageHref } from './links';
import { answerOn, questionOn, type ArchivistPlace, type Page } from './pages';
import { PlainLink } from './PlainLink';

interface ArchivistPageProps {
  place: ArchivistPlace;
  index: FilledIndex;
  language: Language;
  archivist: Archivist;
  keepPage: (page: Page) => void;
}

/** The archivist, asked in the plugin itself (docs/adr/0019). */
export function ArchivistPage({ place, index, language, archivist, keepPage }: ArchivistPageProps) {
  const { history, choices } = archivist;
  useSyncExternalStore(choices.subscribe, () => choices.choices);
  const answers = useSyncExternalStore(history.subscribe, history.getSnapshot);
  const host = useHost({ archivist, keepPage, strictLineBreaks: index.settings.strictLineBreaks });
  const [entry] = useState(() => shownAnswer(archivist, place.answer));
  const { dates, locale } = sharedMessagesFor(language);
  const past = useMemo(
    () =>
      answers.map(({ id, question, mode }) => ({
        ...{ id, question, mode },
        when: formatDate(new Date(id), dates.stamp, locale),
      })),
    [answers, dates, locale],
  );
  return (
    <ArchivistDesk
      host={host}
      modes={archivist.modes}
      defaultMode={archivist.defaultMode}
      initialQuestion={place.question ?? null}
      entry={entry}
      history={past}
    />
  );
}

interface HostOptions {
  archivist: Archivist;
  keepPage: (page: Page) => void;
  strictLineBreaks: boolean;
}

function useHost({ archivist, keepPage, strictLineBreaks }: HostOptions): ArchivistHost {
  return useMemo(
    () => ({
      Link: PlainLink,
      noteHref,
      answerHref: (id) => pageHref(answerOn(id)),
      AnswerText: (props) => <AnswerText {...props} strictLineBreaks={strictLineBreaks} />,
      ask: (asked, signal) => {
        // Not on the answer before it, which could then not be opened from the list.
        keepPage(questionOn(asked.question));
        return archivist.ask(asked, signal);
      },
      onAnswered: (id) => keepPage(answerOn(id)),
      file: (draft) => archivist.file(draft),
    }),
    [archivist, keepPage, strictLineBreaks],
  );
}

/** Null too for an answer that left the history since. Its links lead where they would now. */
function shownAnswer(archivist: Archivist, id: number | undefined): ShownAnswer | null {
  const kept = id === undefined ? null : archivist.history.read(id);
  if (!kept) return null;
  const { question, mode, answer, sources } = kept;
  return { question, mode, answer, sources, links: answerLinks(answer, archivist.noteResolver()) };
}
