import type { MouseEvent as ReactMouseEvent } from 'react';
import type { VaultLinks } from '@/features/shell/link';
import { drawerOn, pageFrom, type Page } from './pages';
import { PlainLink } from './PlainLink';

const MIDDLE_BUTTON = 1;
/** Never the start of a note's address, whose slashes are encoded. */
const PAGE_PREFIX = '#/';
/** Nor is this one's, where a `?` would be encoded too. */
export const SETTINGS_HREF = '#?settings';

export const noteHref = (path: string) => `#${encodeURIComponent(path)}`;
export const pageHref = (page: Page) => `${PAGE_PREFIX}${encodeURIComponent(JSON.stringify(page))}`;

export const VAULT_LINKS: VaultLinks = {
  Link: PlainLink,
  noteHref,
  folderHref: (folder) => pageHref(drawerOn(folder)),
};

export function pageOf(href: string): Page | null {
  if (!href.startsWith(PAGE_PREFIX)) return null;
  return pageFrom(JSON.parse(decodeURIComponent(href.slice(PAGE_PREFIX.length))));
}

export interface LinkTargets {
  openNote: (path: string, event: MouseEvent | null) => void;
  openPage: (page: Page, event: MouseEvent | null) => void;
  openSettings: () => void;
}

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

export function openHref(
  href: string,
  { openNote, openPage }: Pick<LinkTargets, 'openNote' | 'openPage'>,
  event: MouseEvent | null,
): void {
  const page = pageOf(href);
  if (page) openPage(page, event);
  else openNote(decodeURIComponent(href.slice(1)), event);
}
