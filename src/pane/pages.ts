import { isDeepStrictEqual } from 'node:util';
import { parseScope, type Scope } from '@/features/corkboard/corkboard-data';
import type { ProjectView } from '@/features/projects/projects-host';
import { isPluginId, type PluginId } from '../settings/plugin-choices';
import { isRecord } from '../settings/setting-rules';

export type Page =
  | { page: 'desk' }
  | DrawerPlace
  | CorkboardPlace
  | { page: 'projects' }
  | ProjectPlace
  | ArchivistPlace
  | { page: 'registers' }
  | PinnedPlace
  | PluginPlace;

export interface DrawerPlace {
  page: 'drawer';
  folder: string;
}

export interface PinnedPlace {
  page: 'pinned';
  tab: string;
  folder: string;
}

export interface PluginPlace {
  page: 'plugin';
  id: PluginId;
}

export interface CorkboardPlace extends Scope {
  page: 'corkboard';
  centre?: string;
}

export interface ArchivistPlace {
  page: 'archivist';
  question?: string;
  answer?: number;
}

export interface ProjectPlace {
  page: 'project';
  name: string;
  view: ProjectView;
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
export const pluginOn = (id: PluginId): PluginPlace => ({ page: 'plugin', id });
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
  if (state.page === 'plugin') return isPluginId(state.id) ? pluginOn(state.id) : DESK;
  if (state.page === 'corkboard') return corkboardFrom(state);
  if (state.page === 'archivist') return archivistFrom(state);
  return state.page === 'project' ? projectFrom(state) : DESK;
}

function projectFrom({ name, view, peek }: Record<string, unknown>): Page {
  if (typeof name !== 'string' || !name) return DESK;
  const place: ProjectPlace = { page: 'project', name, view: view === 'timeline' ? 'timeline' : 'board' };
  if (typeof peek === 'string' && peek) place.peek = peek;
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

const textOf = (value: unknown) => (typeof value === 'string' || typeof value === 'number' ? String(value) : undefined);

export const samePage = (one: Page, other: Page): boolean => isDeepStrictEqual(named(one), named(other));

const named = (page: Page) => Object.fromEntries(Object.entries(page).filter(([, value]) => value !== undefined));

export function withoutPanel(page: Page): Page {
  return page.page === 'project' ? { page: 'project', name: page.name, view: page.view } : page;
}
