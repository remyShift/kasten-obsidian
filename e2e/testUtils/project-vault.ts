import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { dayName } from './dated-vault';

export const PROJECT = 'Open drawers';
const FOLDER = `Projects/${PROJECT}`;
export const taskPath = (title: string) => `${FOLDER}/${title}.md`;

/** Written as no tool would: what a move must leave alone, down to its line endings and its spaces. */
export const ODD_TASK = [
  '---',
  'owner:   "Ada"   # until March',
  'status: To do',
  "due: '2027-01-15'",
  'tags: [print,   labels]',
  'history:',
  '- 2026-12-01 To do',
  '---',
  '',
  'status: To do is also in the text.  ',
  '\t- [ ] déjà vu 🗃️',
  '',
].join('\r\n');

/** A project without a Bases file nor a template, its accents apart from their letters, as some disks and programs write them. */
export const BARE_PROJECT = 'Été à Séoul';
const BARE_FOLDER = `Projects/${BARE_PROJECT.normalize('NFD')}`;

const BYTE_ORDER_MARK = '﻿';

/** Adds a project to a copy of the test vault: tasks in each column, on the timeline, and some hard to write into. */
export function addProject(vaultDir: string, today: Date): void {
  const day = (offset: number) => dayName(new Date(today.getFullYear(), today.getMonth(), today.getDate() + offset));
  const task = (properties: string[], body = '') => ['---', ...properties, '---', body].join('\n');
  const notes: Record<string, string | Buffer> = {
    [PROJECT]: task([
      'columns: [To do, In progress, Done]',
      'colors: ["To do: orange", "In progress: blue", "Done: green"]',
      'template: "[[Drawer task]]"',
    ]),
    'Print the labels': ODD_TASK,
    'Ask the lenders': task([
      'status: In progress',
      `start: ${day(-6)}`,
      `due: ${day(2)}`,
      'owner: Paul',
      'history:',
      `  - ${day(-6)} In progress`,
    ]),
    'Write to the museum': task([
      'status: Done',
      `start: ${day(-8)}`,
      `due: ${day(-5)}`,
      'parent: "[[Ask the lenders]]"',
    ]),
    'Insure the cards': task(['status: To do', `start: ${day(3)}`, `due: ${day(7)}`, 'parent: "[[Ask the lenders]]"']),
    'Pick the room': task(['status: Done', `start: ${day(-12)}`, `due: ${day(-9)}`]),
    'Paint the sign': task(['status: To do', `start: ${day(6)}`, `due: ${day(12)}`], 'One coat, then two.'),
    'Marked by Windows': `${BYTE_ORDER_MARK}${task(['status: To do'])}`,
    'Typed long ago': Buffer.from(task(['status: To do'], 'déjà vu'), 'latin1'),
    'Room plan': 'Three tables along the [[Card catalogue]].',
  };
  for (const [title, text] of Object.entries(notes)) writeNote(vaultDir, taskPath(title), text);
  writeNote(vaultDir, `${BARE_FOLDER}/Pack.md`, task(['status: To do']));
  writeNote(vaultDir, 'Projects/Task template.md', task(['status:', 'created: "{{date}}"', 'start:', 'due:']));
  writeNote(vaultDir, 'Templates/Drawer task.md', task(['owner: Ada'], '# {{title}}\n'));
}

/** A task with something of all that Obsidian draws, whose text is read in the panel. */
export const ILLUSTRATED = 'Choose the frames';
export const ILLUSTRATED_TEXT = [
  'Two sizes, as for the [[Card catalogue]] and [the lenders](Ask%20the%20lenders.md), not [[A note never written]].',
  'Prices are on [the site](https://example.com/frames). #frames[^1]',
  '',
  '- [x] Measure the wall',
  '\t- [ ] Both sides of it',
  '- [ ] Order the glass',
  '',
  '| Frame | Price |',
  '| ----- | ----: |',
  '| Oak   |  12.5 |',
  '| Ash   |     9 |',
  '',
  '> [!tip] Cheaper by ten',
  '> The framer takes a tenth off.',
  '',
  'The margin is $\\frac{25}{2n}$ on each side.',
  '',
  '```js',
  'const frames = 12;',
  '```',
  '',
  '![[Room plan]]',
  '',
  '[^1]: Asked twice.',
  '',
].join('\n');

/** A task whose text is another note, in another folder: its formula and its links are that note's. */
export const EMBEDDING = 'Order the glass';

/** Not a note, and its accents apart from their letters, as some disks and programs write them. */
export const DRAWING = 'Découpe.canvas'.normalize('NFD');

export function addIllustratedTask(vaultDir: string): void {
  writeNote(vaultDir, taskPath(EMBEDDING), '---\nstatus: To do\n---\n![[Glass]]\n');
  writeNote(vaultDir, 'Ideas/Frames/Glass.md', `As [thick](./Thickness.md) as $\\sqrt{\\beta}$: [[${DRAWING}]].\n`);
  writeNote(vaultDir, `Ideas/Frames/${DRAWING}`, '{}');
  writeNote(vaultDir, 'Ideas/Frames/Thickness.md', 'Two millimetres.');
  writeNote(vaultDir, taskPath(ILLUSTRATED), `---\nstatus: To do\nowner: Paul\n---\n${ILLUSTRATED_TEXT}`);
}

function writeNote(vaultDir: string, path: string, text: string | Buffer): void {
  mkdirSync(dirname(join(vaultDir, path)), { recursive: true });
  writeFileSync(join(vaultDir, path), text);
}
