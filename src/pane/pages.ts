import type { ProjectView } from '@/features/projects/projects-host';
import { isRecord } from '../settings/setting-rules';

/** What the Kasten tab shows. Obsidian keeps it as the tab's state, in its history and from one session to the next. */
export type Page = { page: 'desk' } | { page: 'projects' } | ProjectPlace;

export interface ProjectPlace {
  page: 'project';
  /** The project's folder, without the path of the projects folder. */
  name: string;
  view: ProjectView;
}

export const DESK: Page = { page: 'desk' };
export const PROJECTS: Page = { page: 'projects' };

/** The page of a saved state, the desk when it names none: up to 0.1.3, a tab had no page. */
export function pageFrom(state: unknown): Page {
  if (!isRecord(state)) return DESK;
  if (state.page === 'projects') return PROJECTS;
  if (state.page !== 'project' || typeof state.name !== 'string' || !state.name) return DESK;
  return { page: 'project', name: state.name, view: state.view === 'timeline' ? 'timeline' : 'board' };
}

export function samePage(one: Page, other: Page): boolean {
  if (one.page !== 'project' || other.page !== 'project') return one.page === other.page;
  return one.name === other.name && one.view === other.view;
}
