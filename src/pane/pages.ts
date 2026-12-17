import type { ProjectView } from '@/features/projects/projects-host';
import { isRecord } from '../settings/setting-rules';

/** What the Kasten tab shows. Obsidian keeps it as the tab's state, in its history and from one session to the next. */
export type Page = { page: 'desk' } | { page: 'projects' } | ProjectPlace;

export interface ProjectPlace {
  page: 'project';
  /** The project's folder, without the path of the projects folder. */
  name: string;
  view: ProjectView;
  /** The path of the note open in the panel, when one is. */
  peek?: string;
}

export const DESK: Page = { page: 'desk' };
export const PROJECTS: Page = { page: 'projects' };

/** The page of a saved state, the desk when it names none: up to 0.1.3, a tab had no page. */
export function pageFrom(state: unknown): Page {
  if (!isRecord(state)) return DESK;
  if (state.page === 'projects') return PROJECTS;
  if (state.page !== 'project' || typeof state.name !== 'string' || !state.name) return DESK;
  const place: ProjectPlace = { page: 'project', name: state.name, view: 'board' };
  if (state.view === 'timeline') place.view = 'timeline';
  if (typeof state.peek === 'string' && state.peek) place.peek = state.peek;
  return place;
}

export function samePage(one: Page, other: Page): boolean {
  if (one.page !== 'project' || other.page !== 'project') return one.page === other.page;
  return one.name === other.name && one.view === other.view && one.peek === other.peek;
}

/** What the panel opens beside: it stays as far down as it was when a note opens there, or closes. */
export function withoutPanel(page: Page): Page {
  return page.page === 'project' ? { page: 'project', name: page.name, view: page.view } : page;
}
