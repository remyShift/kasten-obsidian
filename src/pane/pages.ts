import { parseScope, type Scope } from '@/features/corkboard/corkboard-data';
import type { ProjectView } from '@/features/projects/projects-host';
import { isRecord } from '../settings/setting-rules';

/** What the Kasten tab shows. Obsidian keeps it as the tab's state, in its history and from one session to the next. */
export type Page =
  | { page: 'desk' }
  | DrawerPlace
  | CorkboardPlace
  | { page: 'projects' }
  | ProjectPlace
  | ArchivistPlace
  | { page: 'registers' }
  | PinnedPlace;

export interface DrawerPlace {
  page: 'drawer';
  /** From the vault's root, which is ''. */
  folder: string;
}

export interface PinnedPlace {
  page: 'pinned';
  /** The folder pinned in the settings: the one name of the tab that its label does not change. */
  tab: string;
  /** The one shown: the tab's, or one under it. */
  folder: string;
}

export interface CorkboardPlace extends Scope {
  page: 'corkboard';
  /** The path of the note in the middle. The most cited one without it, as when the vault was not read yet. */
  centre?: string;
}

export interface ArchivistPlace {
  page: 'archivist';
  /** Written in the form, for the user to ask. Empty, the form waits for it. */
  question?: string;
  /** The number of an answer of the history. */
  answer?: number;
}

export interface ProjectPlace {
  page: 'project';
  /** The project's folder, without the path of the projects folder. */
  name: string;
  view: ProjectView;
  /** The path of the note open in the panel, when one is. */
  peek?: string;
}

export const DESK: Page = { page: 'desk' };
export const PROJECTS = { page: 'projects' } satisfies Page;
export const REGISTERS: Page = { page: 'registers' };
export const ARCHIVIST: ArchivistPlace = { page: 'archivist' };
export const ASK: ArchivistPlace = { page: 'archivist', question: '' };
export const CORKBOARD: CorkboardPlace = { page: 'corkboard', by: 'links', depth: 1 };

export const drawerOn = (folder: string): DrawerPlace => ({ page: 'drawer', folder });
export const pinnedOn = (tab: string, folder = tab): PinnedPlace => ({ page: 'pinned', tab, folder });
export const corkboardOn = (centre: string): CorkboardPlace => ({ ...CORKBOARD, centre });
export const questionOn = (question: string): ArchivistPlace => ({ page: 'archivist', question });
export const answerOn = (answer: number): ArchivistPlace => ({ page: 'archivist', answer });

/** The page of a saved state, the desk when it names none: up to 0.1.3, a tab had no page. */
export function pageFrom(state: unknown): Page {
  if (!isRecord(state)) return DESK;
  if (state.page === 'projects') return PROJECTS;
  if (state.page === 'registers') return REGISTERS;
  if (state.page === 'drawer') return drawerOn(typeof state.folder === 'string' ? state.folder : '');
  if (state.page === 'pinned') return pinnedFrom(state);
  if (state.page === 'corkboard') return corkboardFrom(state);
  if (state.page === 'archivist') return archivistFrom(state);
  if (state.page !== 'project' || typeof state.name !== 'string' || !state.name) return DESK;
  const place: ProjectPlace = { page: 'project', name: state.name, view: 'board' };
  if (state.view === 'timeline') place.view = 'timeline';
  if (typeof state.peek === 'string' && state.peek) place.peek = state.peek;
  return place;
}

function pinnedFrom({ tab, folder }: Record<string, unknown>): Page {
  if (typeof tab !== 'string' || !tab) return DESK;
  return typeof folder === 'string' ? pinnedOn(tab, folder) : pinnedOn(tab);
}

function archivistFrom({ question, answer }: Record<string, unknown>): ArchivistPlace {
  if (typeof answer === 'number') return answerOn(answer);
  return typeof question === 'string' ? questionOn(question) : ARCHIVIST;
}

function corkboardFrom(state: Record<string, unknown>): CorkboardPlace {
  const { by, depth, centre } = state;
  const place: CorkboardPlace = { page: 'corkboard', ...parseScope(textOf(by), textOf(depth)) };
  if (typeof centre === 'string' && centre) place.centre = centre;
  return place;
}

/** As the site reads it in an address, where everything is text. */
const textOf = (value: unknown) => (typeof value === 'string' || typeof value === 'number' ? String(value) : undefined);

export function samePage(one: Page, other: Page): boolean {
  if (one.page === 'project' && other.page === 'project')
    return one.name === other.name && one.view === other.view && one.peek === other.peek;
  if (one.page === 'drawer' && other.page === 'drawer') return one.folder === other.folder;
  if (one.page === 'pinned' && other.page === 'pinned') return one.tab === other.tab && one.folder === other.folder;
  if (one.page === 'corkboard' && other.page === 'corkboard')
    return one.centre === other.centre && one.by === other.by && one.depth === other.depth;
  if (one.page === 'archivist' && other.page === 'archivist')
    return one.question === other.question && one.answer === other.answer;
  return one.page === other.page;
}

/** What the panel opens beside: it stays as far down as it was when a note opens there, or closes. */
export function withoutPanel(page: Page): Page {
  return page.page === 'project' ? { page: 'project', name: page.name, view: page.view } : page;
}
