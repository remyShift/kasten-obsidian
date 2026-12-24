import { useSyncExternalStore, type ReactNode } from 'react';
import { defaultCentre } from '@/features/corkboard/corkboard-data';
import type { NoteEditingAccess } from '@/authoring/vault-access';
import { I18nProvider } from '@/shared/i18n/I18nProvider';
import type { FilledIndex, IndexSnapshot, LiveIndex, UnreadNote } from '../live-index/live-index';
import type { Archivist } from '../archivist/archivist';
import type { FileCard } from '../capture/card-filing';
import type { OwnSettings } from '../settings/own-settings';
import { ArchivistPage } from './ArchivistPage';
import { CorkboardPage } from './CorkboardPage';
import { DeskPage } from './DeskPage';
import { DrawerPage } from './DrawerPage';
import { followLinks, type LinkTargets } from './links';
import { paneMessagesFor, type PaneMessages } from './messages';
import type { CardDialog } from './NewCard';
import { corkboardOn, pluginOn, type Page } from './pages';
import { PaneHeader } from './PaneHeader';
import { PinnedTabPage } from './PinnedTabPage';
import { PluginPage } from './PluginPage';
import { ProjectPage, type ProjectPageProps } from './ProjectPage';
import { ProjectsPage } from './ProjectsPage';
import { RegistersPage } from './RegistersPage';
import { tabIdOf } from './tabs';

/** The pages that share out the height of the pane rather than go down as far as they need. */
const FILLS_THE_PANE: ReadonlySet<string> = new Set([tabIdOf(pluginOn('timetable'))]);
/** More would push the page out of sight. */
const NOTES_NAMED = 5;

export interface PaneProps extends LinkTargets, Omit<ProjectPageProps, 'index' | 'project' | 'openPage' | 'liveIndex'> {
  liveIndex: Pick<LiveIndex, 'subscribe' | 'getSnapshot' | 'rebuild' | 'catchUp'>;
  openTodaysDaily: (event: MouseEvent) => Promise<void>;
  archivist: Archivist;
  /** Also gives a note to be edited, for the plugins (docs/adr/0023). */
  vault: NoteEditingAccess;
  /** An `http` or `https` address, in the browser. */
  openLink: (url: string) => void;
  fileCard: FileCard;
  /** The settings of the plugin, as they are now. */
  ownSettings: () => OwnSettings;
  /** What the page shows has become this one, without going to it: the tab comes back to it. */
  keepPage: (page: Page) => void;
}

export interface ShownPaneProps extends PaneProps {
  page: Page;
  /** How many times the tab went from a window to another. */
  moves: number;
  /** How many times a page was gone to. */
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
    openPage: (next, event) => props.openPage(index ? withCentre(next, index) : next, event),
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

/**
 * The tab of the corkboard names no note: the most cited one is looked for at the click, then kept in the tab's state,
 * so that Back finds the same board, whatever is cited most by then.
 */
function withCentre(page: Page, { db }: FilledIndex): Page {
  if (page.page !== 'corkboard' || page.centre) return page;
  const centre = defaultCentre(db);
  return centre ? corkboardOn(centre) : page;
}

/** Only the page shown is worked out. */
function PageOfVault({ page, moves, visits, ...props }: ShownPaneProps & { index: FilledIndex; files: string[] }) {
  const { index, language, openTodaysDaily, files, texts, archivist, keepPage, ...projects } = props;
  const { openNote, openPage } = props;
  if (page.page === 'desk') return <DeskPage {...{ index, language, openTodaysDaily, openPage }} />;
  // Keyed by the visit: the tab is kept on the answer to a question, while the page it was asked from is still there.
  if (page.page === 'archivist')
    return <ArchivistPage key={visits} place={page} {...{ index, language, archivist, keepPage }} />;
  if (page.page === 'drawer') return <DrawerPage folder={page.folder} {...{ index, language }} />;
  if (page.page === 'pinned') return <PinnedTabPage place={page} {...{ index, language }} />;
  if (page.page === 'registers') return <RegistersPage {...{ index, language, files }} />;
  if (page.page === 'corkboard') {
    // The board is measured by the window it was first drawn in: in another one it is drawn anew.
    return <CorkboardPage key={moves} place={page} {...{ index, language, openNote, openPage }} />;
  }
  if (page.page === 'plugin') {
    const { liveIndex, vault, openLink } = props;
    return <PluginPage place={page} {...{ index, language, liveIndex, vault, openNote, openLink }} />;
  }
  if (page.page === 'projects') return <ProjectsPage index={index} {...projects} />;
  // Keyed by its name: Back can go from one project to another, whose board is not the first one's.
  return <ProjectPage key={page.name} project={page} {...{ index, language, texts }} {...projects} />;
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
