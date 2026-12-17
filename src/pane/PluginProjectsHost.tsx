import { useMemo, type ReactNode } from 'react';
import {
  ProjectsHostProvider,
  type ProjectActions,
  type ProjectLinks,
  type ProjectsHost,
} from '@/features/projects/projects-host';
import { createProjectIn, type ProjectsVault } from '../projects/create-project';
import { noteHref, pageHref, pageOf, type LinkTargets } from './links';
import { PROJECTS } from './pages';
import { PlainLink } from './PlainLink';

type PluginProjectsHostProps = ProjectsVault & Pick<LinkTargets, 'openPage'> & { children: ReactNode };

/** What the plugin gives Kasten's project pages (its ADR 0041): the tab's own pages, and the vault through Obsidian. */
export function PluginProjectsHost({ liveIndex, vault, openPage, children }: PluginProjectsHostProps) {
  const host = useMemo(
    (): ProjectsHost => ({
      Link: PlainLink,
      links: LINKS,
      open: (href) => {
        const page = pageOf(href);
        if (page) openPage(page, null);
      },
      actions: { ...ACTIONS_OF_THE_BOARD, createProject: (name) => createProjectIn({ liveIndex, vault }, name) },
      ...ASKED_BY_THE_PANEL,
    }),
    [liveIndex, vault, openPage],
  );
  return <ProjectsHostProvider value={host}>{children}</ProjectsHostProvider>;
}

const projectHref: ProjectLinks['project'] = (name, view) => pageHref({ page: 'project', name, view });

const LINKS: ProjectLinks = {
  projects: pageHref(PROJECTS),
  project: projectHref,
  note: noteHref,
  obsidian: noteHref,
  // Both are on a project's board alone, which is not drawn yet.
  settings: pageHref(PROJECTS),
  peek: projectHref,
};

/** The list of the projects asks for none of these: they come with the board and its panel. */
const notDrawnYet = () => Promise.reject(new Error('The board is not drawn yet'));

const ACTIONS_OF_THE_BOARD: Omit<ProjectActions, 'createProject'> = {
  moveTask: notDrawnYet,
  createTask: notDrawnYet,
  saveNote: notDrawnYet,
  deleteTask: null,
  saveColumns: notDrawnYet,
  createObsidianView: notDrawnYet,
  createTaskTemplate: notDrawnYet,
  createGeneralTemplate: notDrawnYet,
};

const ASKED_BY_THE_PANEL: Pick<ProjectsHost, 'confirm' | 'followPanel'> = {
  confirm: () => true,
  followPanel: () => () => {},
};
