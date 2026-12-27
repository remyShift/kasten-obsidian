import { useSyncExternalStore } from 'react';
import type { NoteEditingAccess } from '@/authoring/vault-access';
import { I18nProvider } from '@/shared/i18n/I18nProvider';
import type { FilledIndex, IndexSnapshot, LiveIndex, UnreadNote } from '../live-index/live-index';
import type { GitHistory } from '../activity/git-history';
import type { Archivist } from '../archivist/archivist';
import type { FileCard } from '../capture/card-filing';
import type { OwnSettings } from '../settings/own-settings';
import { ArchivistPage } from './ArchivistPage';
import { CorkboardPage } from './CorkboardPage';
import { DeskPage } from './DeskPage';
import { DrawerPage } from './DrawerPage';
import { followLinks, type LinkTargets } from './links';
import { paneMessagesFor, type PaneMessages } from './messages';
import { withMostCited } from './most-cited';
import type { CardDialog } from './NewCard';
import { pluginOn, type Page } from './pages';
import { PaneHeader } from './PaneHeader';
import { PinnedTabPage } from './PinnedTabPage';
import { PluginPage } from './PluginPage';
import { ProjectPage, type ProjectPageProps } from './ProjectPage';
import { ProjectsPage } from './ProjectsPage';
import { RegistersPage } from './RegistersPage';
import { tabIdOf } from './tabs';
import { Warning } from './Warning';

const FILLS_THE_PANE: ReadonlySet<string> = new Set([tabIdOf(pluginOn('timetable'))]);
const NOTES_NAMED = 5;

export interface PaneProps
  extends LinkTargets, Omit<ProjectPageProps, 'index' | 'project' | 'openPage' | 'liveIndex' | 'moves'> {
  liveIndex: Pick<LiveIndex, 'subscribe' | 'getSnapshot' | 'rebuild' | 'catchUp'>;
  openTodaysDaily: (event: MouseEvent) => Promise<void>;
  archivist: Archivist;
  vault: NoteEditingAccess;
  openLink: (url: string) => void;
  fileCard: FileCard;
  gitHistory: GitHistory;
  ownSettings: () => OwnSettings;
  keepPage: (page: Page) => void;
}

export interface ShownPaneProps extends PaneProps {
  page: Page;
  moves: number;
  visits: number;
  cardDialog: CardDialog;
}

export function Pane(props: ShownPaneProps) {
  const { page, liveIndex, language, cardDialog, fileCard, followDialog } = props;
  const snapshot = useSyncExternalStore(liveIndex.subscribe, liveIndex.getSnapshot);
  const { index, problem, files } = snapshot;
  const messages = paneMessagesFor(language);
  const follow = followLinks({
    ...props,
    openPage: (next, event) => props.openPage(withMostCited(next, index), event),
  });
  return (
    <I18nProvider language={language}>
      <div
        onClick={follow}
        onAuxClick={follow}
        className={FILLS_THE_PANE.has(tabIdOf(page)) ? 'flex h-[100cqh] flex-col *:w-full' : ''}
      >
        <div>
          <PaneHeader
            {...{ page, index, language }}
            ownSettings={props.ownSettings}
            newCard={{ cardDialog, fileCard, followDialog }}
          />
          <Trouble snapshot={snapshot} messages={messages} rebuild={() => void liveIndex.rebuild()} />
        </div>
        {index && <PageOfVault {...props} {...{ index, files }} />}
        {!index && problem === null && <p className="eyebrow mx-auto max-w-page px-gutter pt-7">{messages.reading}</p>}
      </div>
    </I18nProvider>
  );
}

function PageOfVault({ page, moves, visits, ...props }: ShownPaneProps & { index: FilledIndex; files: string[] }) {
  const { index, language, openTodaysDaily, files, texts, archivist, gitHistory, keepPage, ...projects } = props;
  const { openNote, openPage } = props;
  if (page.page === 'desk') return <DeskPage {...{ index, language, gitHistory, openTodaysDaily, openPage }} />;
  if (page.page === 'archivist')
    return <ArchivistPage key={visits} place={page} {...{ index, language, archivist, keepPage }} />;
  if (page.page === 'drawer') return <DrawerPage folder={page.folder} {...{ index, language }} />;
  if (page.page === 'pinned') return <PinnedTabPage place={page} {...{ index, language }} />;
  if (page.page === 'registers') return <RegistersPage {...{ index, language, files, gitHistory }} />;
  if (page.page === 'corkboard') {
    // The board is measured by the window it was first drawn in: in another one it is drawn anew.
    return <CorkboardPage key={moves} place={page} {...{ index, language, openNote, openPage }} />;
  }
  if (page.page === 'plugin') {
    const { liveIndex, vault, openLink } = props;
    return <PluginPage place={page} {...{ index, language, liveIndex, vault, openNote, openLink }} />;
  }
  if (page.page === 'projects') return <ProjectsPage index={index} {...projects} />;
  return <ProjectPage key={page.name} project={page} {...{ index, language, texts, moves }} {...projects} />;
}

interface TroubleProps {
  snapshot: IndexSnapshot;
  messages: PaneMessages;
  rebuild: () => void;
}

function Trouble({ snapshot: { index, problem, unread }, messages, rebuild }: TroubleProps) {
  if (problem !== null)
    return (
      <Warning act={rebuild} action={messages.rebuildIndex}>
        {index ? messages.outdated : messages.unreadable}
        <span className="block text-13 text-muted">{problem}</span>
      </Warning>
    );
  if (unread.length === 0) return null;
  return (
    <Warning act={rebuild} action={messages.rebuildIndex}>
      <LeftOut notes={unread} messages={messages} />
    </Warning>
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
