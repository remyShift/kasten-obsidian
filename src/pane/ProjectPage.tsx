import { useCallback } from 'react';
import { ProjectBoard } from '@/features/projects/ProjectBoard';
import { ProjectTimeline } from '@/features/projects/ProjectTimeline';
import { boardView, type BoardView } from '@/features/projects/projects-data';
import type { Language } from '@/shared/i18n/language';
import { useMessages } from '@/shared/i18n/I18nProvider';
import { pageHref } from './links';
import { paneMessagesFor } from './messages';
import type { TextDrawer } from './note-text';
import { PROJECTS, type ProjectPlace } from './pages';
import { PlainLink } from './PlainLink';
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
    <PluginProjectsHost {...given} redraw={redraw}>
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
  const copy = useMessages().projects;
  return (
    <main className="mx-auto max-w-page px-gutter pt-5 pb-16">
      <PlainLink href={pageHref(PROJECTS)} className="text-14">
        {copy.allProjects}
      </PlainLink>
      <h1 className="mt-2 font-grotesk text-32 font-bold tracking-tight">{name}</h1>
      <p role="alert" className="kraft mt-5 px-3.5 py-2.5 text-14">
        {paneMessagesFor(language).missingProject}
      </p>
    </main>
  );
}
