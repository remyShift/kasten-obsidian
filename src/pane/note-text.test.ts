// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { noteHref } from './links';
import { forReading } from './note-text';

/** As Obsidian 1.x writes them. */
const internal = (link: string) =>
  `<a data-href="${link}" href="${link}" class="internal-link" target="_blank" rel="noopener nofollow">${link}</a>`;
const NOTES: Record<string, string> = {
  Lenders: 'Projects/Show/Lenders.md',
  'Lenders#Paris': 'Projects/Show/Lenders.md',
};

function read(html: string): HTMLElement {
  const text = document.createElement('div');
  text.innerHTML = html;
  forReading(text, (link) => NOTES[link] ?? null);
  return text;
}

describe('a link of a text', () => {
  it.each(['Lenders', 'Lenders#Paris'])('leads to its note, by the address the pane follows: %s', (link) => {
    const anchor = read(internal(link)).querySelector('a');
    expect(anchor?.getAttribute('href')).toBe(noteHref('Projects/Show/Lenders.md'));
    expect(anchor?.hasAttribute('target')).toBe(false);
  });

  it('leads nowhere when its note is missing, and looks it', () => {
    const anchor = read(internal('Gone')).querySelector('a');
    expect(anchor?.hasAttribute('href')).toBe(false);
    expect(anchor?.className).toContain('is-unresolved');
  });

  it('is left to Obsidian when it goes out of the vault', () => {
    const link = '<a class="external-link" href="https://example.com" target="_blank">site</a>';
    expect(read(link).innerHTML).toBe(link);
  });

  it.each([
    ['a tag', '<a href="#urgent" class="tag" target="_blank">#urgent</a>'],
    ['a footnote', '<a href="#fn-1" class="footnote-link" target="_blank">[1]</a>'],
  ])('leads nowhere when it is %s', (_, link) => {
    expect(read(link).querySelector('a')?.hasAttribute('href')).toBe(false);
  });
});

describe('a text only read', () => {
  it('has boxes that cannot be ticked, and buttons that do not send the form around it', () => {
    const text = read('<ul><li><input type="checkbox"> Print</li></ul><pre><button>Copy</button></pre>');
    expect(text.querySelector('input')?.disabled).toBe(true);
    expect(text.querySelector('button')?.type).toBe('button');
  });

  it('stays the same when it is made ready again, for what came in late', () => {
    const text = read(`${internal('Lenders')}<ul><li class="task-list-item"><input type="checkbox"> Print</li></ul>`);
    const before = text.innerHTML;
    forReading(text, (link) => NOTES[link] ?? null);
    expect(text.innerHTML).toBe(before);
  });
});
