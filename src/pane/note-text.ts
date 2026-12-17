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
  /**
   * The rules the formulas there now need, which Obsidian keeps in its own document; empty without a formula. To ask
   * again when some are added: each sign has a rule of its own.
   */
  mathCss: () => Promise<string>;
  /** Stops what Obsidian keeps running in it. */
  close: () => void;
}

export interface TextDrawer {
  draw: (text: NoteText) => DrawnText;
  /** The path of the note a link of this text leads to, null when there is none. */
  linkedNote: (link: string, from: string) => string | null;
}

interface TextSource extends Pick<TextDrawer, 'linkedNote'> {
  /** Of the note whose text it is. */
  path: string;
}

/**
 * Makes a text drawn by Obsidian one that is only read: its links take the addresses the pane follows, and nothing in it
 * writes or sends the form it is in. Done again when Obsidian adds to it late, as it does for an embedded note.
 */
export function forReading(text: HTMLElement, source: TextSource): void {
  for (const link of text.querySelectorAll('a')) aim(link, source);
  for (const box of text.querySelectorAll<HTMLInputElement>('input[type="checkbox"]')) box.disabled = true;
  for (const button of text.querySelectorAll('button')) button.type = 'button';
}

function aim(link: HTMLAnchorElement, source: TextSource): void {
  const target = link.classList.contains('internal-link') ? link.dataset.href : undefined;
  if (target === undefined) {
    // A tag or a footnote: the pane would take its address for a note's.
    if (link.getAttribute('href')?.startsWith('#')) link.removeAttribute('href');
    return;
  }
  link.removeAttribute('target');
  const path = source.linkedNote(target, noteHolding(link, source));
  link.classList.toggle('is-unresolved', path === null);
  if (path === null) link.removeAttribute('href');
  else link.setAttribute('href', noteHref(path));
}

/** The path of the note an element is written in: the one embedded around it, if any, else the one whose text it is. */
function noteHolding(element: Element, source: TextSource): string {
  const embed = element.parentElement?.closest('.internal-embed[src]');
  if (!embed) return source.path;
  const around = noteHolding(embed, source);
  return source.linkedNote(embed.getAttribute('src') ?? '', around) ?? around;
}
