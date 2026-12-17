import { noteHref } from './links';

export interface NoteText {
  path: string;
  /** Without the properties. */
  markdown: string;
}

/** A note's text as Obsidian draws it (docs/adr/0013). */
export interface DrawnText {
  /** Filled at once, but for what Obsidian adds later: formulas, notes embedded in it. */
  element: HTMLElement;
  /** Once all is there, the rules its formulas need, which Obsidian keeps in its own document; empty without a formula. */
  mathCss: Promise<string>;
  /** Stops what Obsidian keeps running in it. */
  close: () => void;
}

export interface TextDrawer {
  draw: (text: NoteText) => DrawnText;
  /** The path of the note a link of this text leads to, null when there is none. */
  linkedNote: (link: string, from: string) => string | null;
}

/**
 * Makes a text drawn by Obsidian one that is only read: its links take the addresses the pane follows, and nothing in it
 * writes or sends the form it is in. Done again when Obsidian adds to it late, as it does for an embedded note.
 */
export function forReading(text: HTMLElement, linkedNote: (link: string) => string | null): void {
  for (const link of text.querySelectorAll('a')) aim(link, linkedNote);
  for (const box of text.querySelectorAll<HTMLInputElement>('input[type="checkbox"]')) box.disabled = true;
  for (const button of text.querySelectorAll('button')) button.type = 'button';
}

function aim(link: HTMLAnchorElement, linkedNote: (link: string) => string | null): void {
  const target = link.classList.contains('internal-link') ? link.dataset.href : undefined;
  if (target === undefined) {
    // A tag or a footnote: the pane would take its address for a note's.
    if (link.getAttribute('href')?.startsWith('#')) link.removeAttribute('href');
    return;
  }
  link.removeAttribute('target');
  const path = linkedNote(target);
  link.classList.toggle('is-unresolved', path === null);
  if (path === null) link.removeAttribute('href');
  else link.setAttribute('href', noteHref(path));
}
