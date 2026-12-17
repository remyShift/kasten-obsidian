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
import { moveTaskIn } from '../projects/move-task';
import { saveColumnsIn } from '../projects/save-columns';
import { noteHref, pageHref, pageOf, SETTINGS_HREF, type LinkTargets } from './links';
import { PROJECTS } from './pages';
import { PlainLink } from './PlainLink';

export interface PluginProjectsHostProps
  extends ProjectsVault, Pick<LinkTargets, 'openPage'>, Required<Pick<ProjectsHost, 'followDialog'>> {
  /** Works the page out again, and answers once it is on screen. */
  redraw: () => Promise<void>;
  children: ReactNode;
}

/** What the plugin gives Kasten's project pages (its ADR 0041): the tab's own pages, and the vault through Obsidian. */
export function PluginProjectsHost({ children, ...given }: PluginProjectsHostProps) {
  const { liveIndex, vault, openPage, followDialog, redraw } = given;
  const host = useMemo(
    (): ProjectsHost => ({
      Link: PlainLink,
      links: LINKS,
      open: (href) => {
        const page = pageOf(href);
        if (page) openPage(page, null);
      },
      actions: actionsOn({ liveIndex, vault }, redraw),
      followDialog,
      ...ASKED_BY_THE_PANEL,
    }),
    [liveIndex, vault, openPage, followDialog, redraw],
  );
  return <ProjectsHostProvider value={host}>{children}</ProjectsHostProvider>;
}

function actionsOn(projects: ProjectsVault, redraw: () => Promise<void>): ProjectActions {
  return {
    ...OF_THE_PANEL,
    // Its board opens next, in place of the list.
    createProject: (name) => createProjectIn(projects, name),
    moveTask: (move) => onceDrawn(moveTaskIn(projects, move), redraw),
    createTask: (task) => onceDrawn(createTaskIn(projects, task), redraw),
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
  // The note itself, until its panel is drawn here.
  peek: (_name, _view, path) => noteHref(path),
};

/** Nothing asks for these before the panel is drawn here. */
const OF_THE_PANEL: Pick<ProjectActions, 'saveNote' | 'deleteTask'> = {
  saveNote: () => Promise.resolve({ ok: false, refused: 'failed' }),
  deleteTask: null,
};

const ASKED_BY_THE_PANEL: Pick<ProjectsHost, 'confirm' | 'followPanel'> = {
  confirm: () => true,
  followPanel: () => () => {},
};
