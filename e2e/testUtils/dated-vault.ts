import { mkdirSync, readdirSync, statSync, utimesSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

/** How many notes were created in each of the eleven months before this one, the oldest first. The others are new. */
const NOTES_PER_MONTH = [1, 3, 1, 2, 4, 1, 0, 2, 3, 1, 2];

/** Local, as the daily notes are named. */
export function dayName(date: Date): string {
  const padded = (part: number) => String(part).padStart(2, '0');
  return `${date.getFullYear()}-${padded(date.getMonth() + 1)}-${padded(date.getDate())}`;
}

/** Gives the vault what depends on the day the specs run: daily notes, and notes created over the past year. */
export function dateVault(vaultDir: string, today: Date): { lastDaily: string; sixMonthsAgo: string } {
  const lastDaily = dayName(new Date(today.getFullYear(), today.getMonth(), today.getDate() - 2));
  const sixMonthsAgo = dayName(new Date(today.getFullYear(), today.getMonth() - 6, today.getDate()));
  mkdirSync(join(vaultDir, 'Journal'));
  writeFileSync(join(vaultDir, `Journal/${lastDaily}.md`), 'Read two chapters of [[Paper machines]].');
  writeFileSync(join(vaultDir, `Journal/${sixMonthsAgo}.md`), 'Écrit en français : déjà vu, œuvre. [[Mundaneum]]');
  createOverTheYear(vaultDir, today);
  return { lastDaily, sixMonthsAgo };
}

function createOverTheYear(vaultDir: string, today: Date): void {
  const notes = readdirSync(vaultDir, { recursive: true, encoding: 'utf8' })
    .filter((path) => path.endsWith('.md') && !path.startsWith('.'))
    .toSorted();
  for (const [month, count] of NOTES_PER_MONTH.entries()) {
    const created = new Date(today.getFullYear(), today.getMonth() - NOTES_PER_MONTH.length + month, 10);
    for (const note of notes.splice(0, count)) createdOn(join(vaultDir, note), created);
  }
}

/** macOS moves a file's creation back to its last change when that is earlier, and leaves it there afterwards. */
function createdOn(path: string, date: Date): void {
  const { mtime } = statSync(path);
  utimesSync(path, date, date);
  // Elsewhere the creation stays now, and Kasten takes the last change when it is earlier: the note keeps that date.
  if (process.platform === 'darwin') utimesSync(path, mtime, mtime);
}
