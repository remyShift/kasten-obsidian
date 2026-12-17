import { renderDailyTemplate } from '@/authoring/templates';
import type { VaultAccess } from '@/authoring/vault-access';
import type { VaultSettings } from '@/settings/settings';
import { vaultSegments } from '@/shared/vault-path';
import { dailyNotePath, findTodaysDaily } from '@/vault-index/daily';

/** What finding and creating a daily needs from the vault. */
export interface DailyVault extends Pick<VaultAccess, 'readNote' | 'createNote' | 'findPath'> {
  /** The path of every note there is now, those the index leaves out too. */
  notes: () => string[];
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
 * do (docs/adr/0005).
 */
export async function todaysDaily(
  vault: DailyVault,
  { daily, dailyTemplate }: Pick<VaultSettings, 'daily' | 'dailyTemplate'>,
  now: Date,
): Promise<string> {
  if (!daily) throw new UnusableDailyError('off');
  const path = dailyNotePath(now, daily);
  const existing = findTodaysDaily(vault.notes(), daily, now) ?? (await vault.findPath(path));
  if (existing) return existing;
  if (!vaultSegments(path)) throw new UnusableDailyError('badPath');

  const template = dailyTemplate && (await vault.readNote(noteFile(dailyTemplate)));
  if (dailyTemplate && template === null) throw new UnusableDailyError('noTemplate');
  const format = daily.pathFormat.split('/').at(-1) ?? daily.pathFormat;
  const content = template ? renderDailyTemplate(template, { date: now, now, format, locale: daily.locale }) : '';
  return vault.createNote(path, content);
}

const noteFile = (path: string) => (path.toLowerCase().endsWith('.md') ? path : `${path}.md`);
