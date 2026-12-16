import { renderDailyTemplate } from '@/authoring/templates';
import type { VaultSettings } from '@/settings/settings';
import { vaultSegments } from '@/shared/vault-path';
import { dailyNotePath, findTodaysDaily } from '@/vault-index/daily';

/** What finding and creating a daily needs from the vault. `src/main.ts` gives it through the Obsidian API. */
export interface DailyVault {
  /** The path of every note there is now, those the index leaves out too. */
  notes: () => string[];
  folders: () => string[];
  read: (path: string) => Promise<string>;
  /** Creates the note, and the folders it needs. It fails when the note exists: nothing is ever written over. */
  create: (path: string, content: string) => Promise<void>;
}

/** The vault has no daily notes, names a template it does not hold, or a path outside its visible folders. */
export type DailyTrouble = 'off' | 'noTemplate' | 'badPath';

export class UnusableDailyError extends Error {
  constructor(readonly trouble: DailyTrouble) {
    super(`The daily cannot be created: ${trouble}`);
  }
}

/**
 * The path of today's daily: the one already there, else a new one, filled from the template as Obsidian's Daily notes
 * do. That is the only thing the plugin writes (docs/adr/0005).
 */
export async function todaysDaily(
  vault: DailyVault,
  { daily, dailyTemplate }: Pick<VaultSettings, 'daily' | 'dailyTemplate'>,
  now: Date,
): Promise<string> {
  if (!daily) throw new UnusableDailyError('off');
  const notes = vault.notes();
  const path = dailyNotePath(now, daily);
  const existing = findTodaysDaily(notes, daily, now) ?? sameName(notes, path);
  if (existing) return existing;
  if (!vaultSegments(path)) throw new UnusableDailyError('badPath');

  const template = dailyTemplate && sameName(notes, noteFile(dailyTemplate));
  if (dailyTemplate && !template) throw new UnusableDailyError('noTemplate');
  const format = daily.pathFormat.split('/').at(-1) ?? daily.pathFormat;
  const content = template
    ? renderDailyTemplate(await vault.read(template), { date: now, now, format, locale: daily.locale })
    : '';
  const created = inExistingFolders(path, vault.folders());
  await vault.create(created, content);
  return created;
}

const noteFile = (path: string) => (path.toLowerCase().endsWith('.md') ? path : `${path}.md`);

/** macOS and Windows take two names that differ by their case for the same file. */
function sameName(paths: string[], wanted: string): string | undefined {
  const name = wanted.normalize('NFC').toLowerCase();
  return paths.find((path) => path.normalize('NFC').toLowerCase() === name);
}

/** The path with each of its folders written as the one already there: Obsidian would fail to create its namesake. */
function inExistingFolders(path: string, folders: string[]): string {
  const segments = path.split('/');
  return segments.reduce((parent, segment, depth) => {
    const next = parent ? `${parent}/${segment}` : segment;
    return depth < segments.length - 1 ? (sameName(folders, next) ?? next) : next;
  }, '');
}
