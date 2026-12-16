import type { MouseEvent as ReactMouseEvent } from 'react';

const MIDDLE_BUTTON = 1;

/** The desk draws plain links, and Obsidian opens notes by their path: the address carries it, and is never followed. */
export const noteHref = (path: string) => `#${encodeURIComponent(path)}`;

/** For the clicks of any button on what holds the links: opens the note of the one clicked. */
export function followNoteLinks(openNote: (path: string, event: MouseEvent) => void) {
  return (event: ReactMouseEvent<HTMLElement>) => {
    if (event.type === 'auxclick' && event.button !== MIDDLE_BUTTON) return;
    const href = (event.target as Element).closest('a')?.getAttribute('href');
    if (!href) return;
    event.preventDefault();
    openNote(decodeURIComponent(href.slice(1)), event.nativeEvent);
  };
}
