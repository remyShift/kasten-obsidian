import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { dayName } from './dated-vault';

export const DAY_FIRST_PROJECT = 'Opening night';
const FOLDER = `Projects/${DAY_FIRST_PROJECT}`;
export const dayFirstTaskPath = (title: string) => `${FOLDER}/${title}.md`;

/** `24-12-2026`, as many vaults write it. */
export const dayFirst = (date: Date) => dayName(date).split('-').toReversed().join('-');

/** Adds a project whose dates have the day first, but for one, as Obsidian's date property writes it. */
export function addDayFirstProject(vaultDir: string, today: Date): void {
  const day = (offset: number) => new Date(today.getFullYear(), today.getMonth(), today.getDate() + offset);
  const tasks = {
    'Hang the frames': ['status: To do', `start: ${dayFirst(day(-4))}`, `due: ${dayFirst(day(5))}`],
    'Light the room': ['status: In progress', `start: ${dayFirst(day(2))}`, `due: ${dayFirst(day(9))}`],
    'Print the tickets': ['status: Done', `due: ${dayName(day(-1))}`],
    'Thank the lenders': ['status: To do'],
  };
  mkdirSync(join(vaultDir, FOLDER), { recursive: true });
  for (const [title, properties] of Object.entries(tasks))
    writeFileSync(join(vaultDir, dayFirstTaskPath(title)), ['---', ...properties, '---', ''].join('\n'));
}
