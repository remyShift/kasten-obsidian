import { useSyncExternalStore, type ReactNode } from 'react';
import type { ProjectsSource } from '@/features/projects/projects-data';
import type { ProjectsHost } from '@/features/projects/projects-host';
import { I18nProvider } from '@/shared/i18n/I18nProvider';
import type { Language } from '@/shared/i18n/language';
import type { FilledIndex, IndexSnapshot, LiveIndex, UnreadNote } from '../live-index/live-index';
import { DeskPage } from './DeskPage';
import { followLinks, type LinkTargets } from './links';
import { paneMessagesFor, type PaneMessages } from './messages';
import type { Page } from './pages';
import { PaneHeader } from './PaneHeader';
import { ProjectPage } from './ProjectPage';
import { ProjectsPage } from './ProjectsPage';

/** More would push the page out of sight. */
const NOTES_NAMED = 5;

export interface PaneProps
  extends LinkTargets, Pick<ProjectsSource, 'vault' | 'hasFile'>, Required<Pick<ProjectsHost, 'followDialog'>> {
  liveIndex: Pick<LiveIndex, 'subscribe' | 'getSnapshot' | 'rebuild' | 'catchUp'>;
  language: Language;
  openTodaysDaily: (event: MouseEvent) => Promise<void>;
}

type ShownPaneProps = PaneProps & { page: Page };

export function Pane(props: ShownPaneProps) {
  const { page, liveIndex, language } = props;
  const snapshot = useSyncExternalStore(liveIndex.subscribe, liveIndex.getSnapshot);
  const { index, problem } = snapshot;
  const messages = paneMessagesFor(language);
  const follow = followLinks(props);
  return (
    <I18nProvider language={language}>
      <div onClick={follow} onAuxClick={follow}>
        <PaneHeader page={page} index={index} />
        <Trouble snapshot={snapshot} messages={messages} rebuild={() => void liveIndex.rebuild()} />
        {index && <PageOfVault {...props} index={index} />}
        {!index && problem === null && <p className="eyebrow mx-auto max-w-page px-gutter pt-7">{messages.reading}</p>}
      </div>
    </I18nProvider>
  );
}

/** Only the page shown is worked out. */
function PageOfVault({ page, index, ...props }: ShownPaneProps & { index: FilledIndex }) {
  const { language, openTodaysDaily, liveIndex, vault, hasFile, openPage, followDialog } = props;
  if (page.page === 'desk') return <DeskPage {...{ index, language, openTodaysDaily }} />;
  const projects = { index, liveIndex, vault, hasFile, openPage, followDialog };
  if (page.page === 'projects') return <ProjectsPage {...projects} />;
  // Keyed by its name: Back can go from one project to another, whose board is not the first one's.
  return <ProjectPage key={page.name} project={page} language={language} {...projects} />;
}

interface TroubleProps {
  snapshot: IndexSnapshot;
  messages: PaneMessages;
  rebuild: () => void;
}

/** What keeps the index from holding the whole vault as it is now. */
function Trouble({ snapshot: { index, problem, unread }, messages, rebuild }: TroubleProps) {
  if (problem !== null)
    return (
      <Warning messages={messages} rebuild={rebuild}>
        {index ? messages.outdated : messages.unreadable}
        <span className="block text-13 text-muted">{problem}</span>
      </Warning>
    );
  if (unread.length === 0) return null;
  return (
    <Warning messages={messages} rebuild={rebuild}>
      <LeftOut notes={unread} messages={messages} />
    </Warning>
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
