import { useCallback } from 'react';
import { ProjectBoard } from '@/features/projects/ProjectBoard';
import { ProjectTimeline } from '@/features/projects/ProjectTimeline';
import { boardView, type BoardView } from '@/features/projects/projects-data';
import type { Language } from '@/shared/i18n/language';
import { useSharedMessages } from '@/shared/i18n/I18nProvider';
import { pageHref } from './links';
import { paneMessagesFor } from './messages';
import type { TextDrawer } from './note-text';
import { MissingPage } from './MissingPage';
import { PROJECTS, type ProjectPlace } from './pages';
import { PluginProjectsHost } from './PluginProjectsHost';
import type { ProjectsPageProps } from './ProjectsPage';
import { useOpenedNote, type PanelNote } from './use-opened-note';
import { useToday } from './use-today';
import { useWorkedOut } from './use-worked-out';

export interface ProjectPageProps extends ProjectsPageProps {
  project: ProjectPlace;
  language: Language;
  texts: TextDrawer;
}

/** A project's board or timeline, and its panel. Going from one to the other works nothing out again. */
export function ProjectPage({ project, language, texts, index, hasFile, ...given }: ProjectPageProps) {
  const { vault } = given;
  const { name, view, peek } = project;
  const workOut = useCallback(() => {
    const { db, settings } = index;
    return boardView({ db, settings, vault, hasFile }, name);
  }, [index, vault, hasFile, name]);
  const { shown, redraw } = useWorkedOut(workOut);
  const panel = useOpenedNote({ board: shown?.result ?? null, peek, vault, texts });
  if (!shown) return null;
  if (!shown.result) return <MissingProject name={name} language={language} />;
  return (
    <PluginProjectsHost {...given} index={index} redraw={redraw}>
      <View board={shown.result} view={view} panel={panel} dates={index.settings.projects.timeline} />
    </PluginProjectsHost>
  );
}

interface ViewProps {
  board: BoardView;
  view: ProjectPlace['view'];
  panel: PanelNote;
  dates: { start: string; end: string };
}

function View({ board, view, panel, dates }: ViewProps) {
  const today = useToday();
  if (view === 'timeline') return <ProjectTimeline board={board} dates={dates} today={today} {...panel} />;
  return <ProjectBoard board={board} {...panel} />;
}

/** A tab can come back to a project that was renamed or deleted since. */
function MissingProject({ name, language }: { name: string; language: Language }) {
  const copy = useSharedMessages().projects;
  const back = { href: pageHref(PROJECTS), label: copy.allProjects };
  return <MissingPage name={name} message={paneMessagesFor(language).missingProject} instead={back} />;
}
