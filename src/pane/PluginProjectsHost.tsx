import { useMemo, type ReactNode } from 'react';
import {
  ProjectsHostProvider,
  type ProjectActions,
  type ProjectLinks,
  type ProjectsHost,
} from '@/features/projects/projects-host';
import { createProjectIn, type ProjectsVault } from '../projects/create-project';
import { createTaskIn } from '../projects/create-task';
import { moveTaskIn } from '../projects/move-task';
import { noteHref, pageHref, pageOf, type LinkTargets } from './links';
import { PROJECTS } from './pages';
import { PlainLink } from './PlainLink';

interface PluginProjectsHostProps extends ProjectsVault, Pick<LinkTargets, 'openPage'> {
  /** Works the page out again, and answers once it is on screen. */
  redraw: () => Promise<void>;
  children: ReactNode;
}

/** What the plugin gives Kasten's project pages (its ADR 0041): the tab's own pages, and the vault through Obsidian. */
export function PluginProjectsHost({ liveIndex, vault, openPage, redraw, children }: PluginProjectsHostProps) {
  const host = useMemo((): ProjectsHost => {
    const projects = { liveIndex, vault };
    return {
      Link: PlainLink,
      links: LINKS,
      open: (href) => {
        const page = pageOf(href);
        if (page) openPage(page, null);
      },
      actions: {
        ...ACTIONS_TO_COME,
        createProject: (name) => createProjectIn(projects, name),
        moveTask: (move) => onceDrawn(moveTaskIn(projects, move), redraw),
        createTask: (task) => onceDrawn(createTaskIn(projects, task), redraw),
      },
      ...ASKED_BY_THE_PANEL,
    };
  }, [liveIndex, vault, openPage, redraw]);
  return <ProjectsHostProvider value={host}>{children}</ProjectsHostProvider>;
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
  // Nothing of the plugin's opens its settings yet.
  settings: pageHref(PROJECTS),
  // The note itself, until its panel is drawn here.
  peek: (_name, _view, path) => noteHref(path),
};

/** The buttons of a project's header, which only say that it failed, and its panel. */
const failed = () => Promise.resolve({ ok: false, refused: 'failed' } as const);

const ACTIONS_TO_COME = {
  saveNote: failed,
  deleteTask: null,
  saveColumns: failed,
  createObsidianView: failed,
  createTaskTemplate: failed,
  createGeneralTemplate: failed,
} satisfies Partial<ProjectActions>;

const ASKED_BY_THE_PANEL: Pick<ProjectsHost, 'confirm' | 'followPanel'> = {
  confirm: () => true,
  followPanel: () => () => {},
};
