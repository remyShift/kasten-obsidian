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
  /** The lines, from 0, of the checkboxes Obsidian lists for a note, in the order it draws them. */
  linesOfBoxes: (path: string) => Promise<number[]>;
}

interface TextSource extends Pick<TextDrawer, 'linkedNote'> {
  /** Of the note whose text it is. */
  path: string;
}

/**
 * Makes a text drawn by Obsidian one of the pane's: its links take the addresses the pane follows, only the checkboxes of
 * the note itself can be ticked, and nothing in it sends the form it is in. Done again when Obsidian adds to it late, as
 * it does for an embedded note.
 */
export function forReading(text: HTMLElement, source: TextSource): void {
  for (const link of text.querySelectorAll('a')) aim(link, source);
  const own = new Set(boxesIn(text));
  for (const box of text.querySelectorAll<HTMLInputElement>('input[type="checkbox"]')) {
    box.disabled = !own.has(box) || !isTickable(box);
    if (!box.disabled) box.setAttribute('aria-label', labelOf(box));
  }
  for (const button of text.querySelectorAll('button')) button.type = 'button';
}

/**
 * What Obsidian or another plugin puts in the text from elsewhere: an embedded note, or what a block of code is drawn as,
 * such as the tasks of other notes that Dataview and Tasks list.
 */
const FROM_ELSEWHERE = '.internal-embed, [class*="block-language-"]';

/** The checkboxes of the note's own tasks: Obsidian lists the same ones. */
export const boxesIn = (text: Element): HTMLInputElement[] =>
  [...text.querySelectorAll<HTMLInputElement>('input.task-list-item-checkbox')].filter(
    (box) => !box.closest(FROM_ELSEWHERE),
  );

/** Not one with a mark of a theme's or of a plugin's, such as `[/]`, which a click would lose. */
const isTickable = (box: HTMLInputElement) => /^[ xX]?$/.test(box.closest<HTMLElement>('li')?.dataset.task ?? '');

/** What the line says, without the tasks under it. */
const labelOf = (box: HTMLInputElement) => box.closest('li')?.textContent?.trim().split('\n')[0]?.trim() ?? '';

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
