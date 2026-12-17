// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { noteHref } from './links';
import { forReading } from './note-text';

/** As Obsidian 1.x writes them. */
const internal = (link: string) =>
  `<a data-href="${link}" href="${link}" class="internal-link" target="_blank" rel="noopener nofollow">${link}</a>`;
const NOTES: Record<string, string> = {
  Glass: 'Ideas/Glass.md',
  Lenders: 'Projects/Show/Lenders.md',
  'Lenders#Paris': 'Projects/Show/Lenders.md',
};

const TASK = 'Projects/Show/Labels.md';
/** As written in the task, or in the note embedded in it, from which the same link leads elsewhere. */
const linkedNote = (link: string, from: string) =>
  from === TASK ? (NOTES[link] ?? null) : (EMBEDDED[`${from} > ${link}`] ?? null);

const EMBEDDED: Record<string, string> = {
  'Ideas/Glass.md > ./Thickness.md': 'Ideas/Thickness.md',
  'Ideas/Glass.md > Cut': 'Ideas/Cut.md',
  'Ideas/Cut.md > ./Saw.md': 'Ideas/Saw.md',
};

function read(html: string): HTMLElement {
  const text = document.createElement('div');
  text.innerHTML = html;
  forReading(text, { path: TASK, linkedNote });
  return text;
}

describe('a link of a text', () => {
  it.each(['Lenders', 'Lenders#Paris'])('leads to its note, by the address the pane follows: %s', (link) => {
    const anchor = read(internal(link)).querySelector('a');
    expect(anchor?.getAttribute('href')).toBe(noteHref('Projects/Show/Lenders.md'));
    expect(anchor?.hasAttribute('target')).toBe(false);
  });

  it('is looked up from the note it is written in, when that one is embedded, or embedded in an embedded one', () => {
    const embed = (note: string, html: string) => `<span class="internal-embed" src="${note}">${html}</span>`;
    const text = read(embed('Glass', `${internal('./Thickness.md')}${embed('Cut', internal('./Saw.md'))}`));
    expect([...text.querySelectorAll('a')].map((link) => link.getAttribute('href'))).toEqual([
      noteHref('Ideas/Thickness.md'),
      noteHref('Ideas/Saw.md'),
    ]);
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
    forReading(text, { path: TASK, linkedNote });
    expect(text.innerHTML).toBe(before);
  });
});
