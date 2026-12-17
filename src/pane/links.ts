import type { MouseEvent as ReactMouseEvent } from 'react';
import { pageFrom, type Page } from './pages';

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

/** Null for the address of a note. */
export function pageOf(href: string): Page | null {
  if (!href.startsWith(PAGE_PREFIX)) return null;
  return pageFrom(JSON.parse(decodeURIComponent(href.slice(PAGE_PREFIX.length))));
}

export interface LinkTargets {
  /** The event tells where to open it: here, or in a new tab with Cmd held down. */
  openNote: (path: string, event: MouseEvent) => void;
  /** Without an event, the page goes in the tab it is asked from. */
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
    event.preventDefault();
    if (href === SETTINGS_HREF) return openSettings();
    const page = pageOf(href);
    if (page) openPage(page, event.nativeEvent);
    else openNote(decodeURIComponent(href.slice(1)), event.nativeEvent);
  };
}
