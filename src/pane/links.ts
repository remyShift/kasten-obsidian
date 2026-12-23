import type { MouseEvent as ReactMouseEvent } from 'react';
import type { VaultLinks } from '@/features/shell/link';
import { drawerOn, pageFrom, type Page } from './pages';
import { PlainLink } from './PlainLink';

const MIDDLE_BUTTON = 1;
/** Never the start of a note's address, whose slashes are encoded. */
const PAGE_PREFIX = '#/';
/** Nor is this one's, where a `?` would be encoded too. */
export const SETTINGS_HREF = '#?settings';

/**
 * Kasten draws plain links, and Obsidian opens notes by their path and pages by the tab's state: the address carries
 * one or the other, and is never followed.
 */
export const noteHref = (path: string) => `#${encodeURIComponent(path)}`;
export const pageHref = (page: Page) => `${PAGE_PREFIX}${encodeURIComponent(JSON.stringify(page))}`;

/** For the pages that list notes and folders. */
export const VAULT_LINKS: VaultLinks = {
  Link: PlainLink,
  noteHref,
  folderHref: (folder) => pageHref(drawerOn(folder)),
};

/** Null for the address of a note. */
export function pageOf(href: string): Page | null {
  if (!href.startsWith(PAGE_PREFIX)) return null;
  return pageFrom(JSON.parse(decodeURIComponent(href.slice(PAGE_PREFIX.length))));
}

export interface LinkTargets {
  /** The event tells where to open it: here, or in a new tab with Cmd held down. Without one, in the tab it is asked from. */
  openNote: (path: string, event: MouseEvent | null) => void;
  openPage: (page: Page, event: MouseEvent | null) => void;
  /** The plugin's own, in Obsidian's settings. */
  openSettings: () => void;
}

/** For the clicks of any button on what holds the links: opens what the one clicked leads to. */
export function followLinks({ openNote, openPage, openSettings }: LinkTargets) {
  return (event: ReactMouseEvent<HTMLElement>) => {
    if (event.type === 'auxclick' && event.button !== MIDDLE_BUTTON) return;
    const href = (event.target as Element).closest('a')?.getAttribute('href');
    // Out of the vault, in the text of a note: Obsidian's window opens it in the browser, as it does elsewhere.
    if (!href?.startsWith('#')) return;
    // A card of the corkboard keeps its click, until it knows whether a second one follows.
    if (event.defaultPrevented) return;
    event.preventDefault();
    if (href === SETTINGS_HREF) return openSettings();
    openHref(href, { openNote, openPage }, event.nativeEvent);
  };
}

/** Opens the page or the note an address carries. */
export function openHref(
  href: string,
  { openNote, openPage }: Pick<LinkTargets, 'openNote' | 'openPage'>,
  event: MouseEvent | null,
): void {
  const page = pageOf(href);
  if (page) openPage(page, event);
  else openNote(decodeURIComponent(href.slice(1)), event);
}
