import { useMemo, type ReactNode } from 'react';
import {
  ProjectsHostProvider,
  type ProjectActions,
  type ProjectLinks,
  type ProjectsHost,
} from '@/features/projects/projects-host';
import type { ProjectsVault } from '../projects/answer';
import { createGeneralTemplateIn, createObsidianViewIn, createTaskTemplateIn } from '../projects/create-files';
import { createProjectIn } from '../projects/create-project';
import { createTaskIn } from '../projects/create-task';
import { deleteTaskIn, type DeletingVault } from '../projects/delete-task';
import { moveTaskIn } from '../projects/move-task';
import { saveColumnsIn } from '../projects/save-columns';
import { saveNoteIn } from '../projects/save-note';
import { noteHref, pageHref, pageOf, SETTINGS_HREF, type LinkTargets } from './links';
import { PROJECTS } from './pages';
import { PlainLink } from './PlainLink';

export interface PluginProjectsHostProps
  extends
    ProjectsVault,
    DeletingVault,
    Pick<LinkTargets, 'openPage'>,
    Required<Pick<ProjectsHost, 'followDialog' | 'followPanel'>> {
  /** Works the page out again, and answers once it is on screen. */
  redraw: () => Promise<void>;
  children: ReactNode;
}

/** What the plugin gives Kasten's project pages (its ADR 0041): the tab's own pages, and the vault through Obsidian. */
export function PluginProjectsHost({ children, ...given }: PluginProjectsHostProps) {
  const { liveIndex, vault, askToDelete, openPage, followDialog, followPanel, redraw } = given;
  const host = useMemo(
    (): ProjectsHost => ({
      Link: PlainLink,
      links: LINKS,
      open: (href) => {
        const page = pageOf(href);
        if (page) openPage(page, null);
      },
      actions: actionsOn({ liveIndex, vault, askToDelete }, redraw),
      // The tab asks, at every way out of the page: its question can wait for an answer, where this one cannot (0011).
      confirm: () => true,
      followDialog,
      followPanel,
    }),
    [liveIndex, vault, askToDelete, openPage, followDialog, followPanel, redraw],
  );
  return <ProjectsHostProvider value={host}>{children}</ProjectsHostProvider>;
}

function actionsOn(projects: ProjectsVault & DeletingVault, redraw: () => Promise<void>): ProjectActions {
  return {
    // Its board opens next, in place of the list.
    createProject: (name) => createProjectIn(projects, name),
    moveTask: (move) => onceDrawn(moveTaskIn(projects, move), redraw),
    createTask: (task) => onceDrawn(createTaskIn(projects, task), redraw),
    saveNote: (save) => onceDrawn(saveNoteIn(projects, save), redraw),
    deleteTask: ({ path }) => onceDrawn(deleteTaskIn(projects, path), redraw),
    saveColumns: (change) => onceDrawn(saveColumnsIn(projects, change), redraw),
    createObsidianView: (name) => onceDrawn(createObsidianViewIn(projects, name), redraw),
    createTaskTemplate: (name) => onceDrawn(createTaskTemplateIn(projects, name), redraw),
    createGeneralTemplate: () => onceDrawn(createGeneralTemplateIn(projects), redraw),
  };
}

/** An action answers once the page shows what it did, or what made it refuse: a card never goes back for an instant. */
async function onceDrawn<Answer>(action: Promise<Answer>, redraw: () => Promise<void>): Promise<Answer> {
  const answer = await action;
  await redraw();
  return answer;
}

const LINKS: ProjectLinks = {
  projects: pageHref(PROJECTS),
  project: (name, view) => pageHref({ page: 'project', name, view }),
  note: noteHref,
  obsidian: noteHref,
  settings: SETTINGS_HREF,
  peek: (name, view, path) => pageHref({ page: 'project', name, view, peek: path }),
};
