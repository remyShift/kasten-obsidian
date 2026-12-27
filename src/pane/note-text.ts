import { noteHref } from './links';

export interface NoteText {
  path: string;
  markdown: string;
}

export interface DrawnText {
  element: HTMLElement;
  mathCss: () => Promise<string>;
  close: () => void;
}

export interface TextDrawer {
  draw: (text: NoteText) => DrawnText;
  linkedNote: (link: string, from: string) => string | null;
  linesOfBoxes: (path: string) => Promise<number[]>;
}

interface TextSource extends Pick<TextDrawer, 'linkedNote'> {
  path: string;
}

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

export const boxesIn = (text: Element): HTMLInputElement[] =>
  [...text.querySelectorAll<HTMLInputElement>('input.task-list-item-checkbox')].filter(
    (box) => !box.closest(FROM_ELSEWHERE),
  );

/** Not one with a mark of a theme's or of a plugin's, such as `[/]`, which a click would lose. */
const isTickable = (box: HTMLInputElement) => /^[ xX]?$/.test(box.closest<HTMLElement>('li')?.dataset.task ?? '');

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

function noteHolding(element: Element, source: TextSource): string {
  const embed = element.parentElement?.closest('.internal-embed[src]');
  if (!embed) return source.path;
  const around = noteHolding(embed, source);
  return source.linkedNote(embed.getAttribute('src') ?? '', around) ?? around;
}
