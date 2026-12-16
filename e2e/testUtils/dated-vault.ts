import { execFileSync } from 'node:child_process';
import { mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

/** How many notes were first committed in each of the last twelve months, the oldest first. */
const NOTES_PER_MONTH = [1, 3, 1, 2, 4, 1, 0, 2, 3, 1, 2];

/** Local, as the daily notes are named. */
export function dayName(date: Date): string {
  const padded = (part: number) => String(part).padStart(2, '0');
  return `${date.getFullYear()}-${padded(date.getMonth() + 1)}-${padded(date.getDate())}`;
}

/** Gives the vault what depends on the day the specs run: daily notes, and a git history over the past year. */
export function dateVault(vaultDir: string, today: Date): { lastDaily: string; sixMonthsAgo: string } {
  const lastDaily = dayName(new Date(today.getFullYear(), today.getMonth(), today.getDate() - 2));
  const sixMonthsAgo = dayName(new Date(today.getFullYear(), today.getMonth() - 6, today.getDate()));
  mkdirSync(join(vaultDir, 'Journal'));
  writeFileSync(join(vaultDir, `Journal/${lastDaily}.md`), 'Read two chapters of [[Paper machines]].');
  writeFileSync(join(vaultDir, `Journal/${sixMonthsAgo}.md`), 'Écrit en français : déjà vu, œuvre. [[Mundaneum]]');
  commitOverTheYear(vaultDir, today);
  return { lastDaily, sixMonthsAgo };
}

function commitOverTheYear(vaultDir: string, today: Date): void {
  const notes = readdirSync(vaultDir, { recursive: true, encoding: 'utf8' })
    .filter((path) => path.endsWith('.md') && !path.startsWith('.'))
    .toSorted();
  git(vaultDir, ['init', '-q']);
  for (const [month, count] of NOTES_PER_MONTH.entries()) {
    const added = notes.splice(0, count);
    if (added.length === 0) continue;
    git(vaultDir, ['add', '--', ...added]);
    commit(vaultDir, new Date(today.getFullYear(), today.getMonth() - NOTES_PER_MONTH.length + month, 10));
  }
  git(vaultDir, ['add', '--', ...notes]);
  commit(vaultDir, today);
}

function commit(vaultDir: string, date: Date): void {
  const env = { GIT_AUTHOR_DATE: date.toISOString(), GIT_COMMITTER_DATE: date.toISOString() };
  git(vaultDir, ['-c', 'user.name=Test', '-c', 'user.email=test@example.com', 'commit', '-q', '-m', 'Notes'], env);
}

/** Without the machine's own git config, which could sign the commits, nor a clean-up still running once it is done. */
function git(vaultDir: string, args: string[], env: Record<string, string> = {}): void {
  execFileSync('git', ['-C', vaultDir, '-c', 'gc.auto=0', '-c', 'maintenance.auto=false', ...args], {
    env: { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_SYSTEM: '/dev/null', ...env },
  });
}
