import { describe, expect, it } from 'vitest';
import { FakeVault } from '../testing/fake-vault';
import { vaultAccess } from '../vault-access/vault-access';
import { todaysDaily, UnusableDailyError, type DailyVault } from './todays-daily';

const NOW = new Date('2026-12-16T09:05');

/** A vault holding these notes, and those created in it since. */
function vaultWith(notes: Record<string, string>, emptyFolders: string[] = []) {
  const files = new FakeVault(notes, emptyFolders);
  const vault: DailyVault = { ...vaultAccess(files), notes: () => files.files() };
  const created = () =>
    Object.fromEntries(Object.entries(files.contents).filter(([path]) => !Object.hasOwn(notes, path)));
  return { vault, created };
}

const settings = (daily: Partial<{ folder: string; pathFormat: string; locale: string }> = {}, template?: string) => ({
  daily: { folder: 'Journal', pathFormat: 'YYYY-MM-DD', locale: 'en', ...daily },
  dailyTemplate: template ?? null,
});

describe("today's daily", () => {
  it('is the one already there, and nothing is written', async () => {
    const { vault, created } = vaultWith({ 'Journal/2026-12-16.md': 'Already started.' });
    expect(await todaysDaily(vault, settings(), NOW)).toBe('Journal/2026-12-16.md');
    expect(created()).toEqual({});
  });

  it('is found where its owner filed it, and whatever the case of its name', async () => {
    const filed = vaultWith({ 'Journal/2026/12 December/2026-12-16.md': '' });
    expect(await todaysDaily(filed.vault, settings(), NOW)).toBe('Journal/2026/12 December/2026-12-16.md');
    const named = vaultWith({ 'journal/16 December.md': '' });
    expect(await todaysDaily(named.vault, settings({ pathFormat: 'DD MMMM' }), NOW)).toBe('journal/16 December.md');
    expect([filed.created(), named.created()]).toEqual([{}, {}]);
  });

  it('is created from the template, named in the language of Obsidian', async () => {
    const { vault, created } = vaultWith({ 'Templates/Daily.md': '# {{date:dddd D MMMM}}\n\n{{title}} {{time}}' });
    const french = settings({ pathFormat: 'YYYY/MMMM/DD-MM-YYYY', locale: 'fr' }, 'Templates/Daily');
    expect(await todaysDaily(vault, french, NOW)).toBe('Journal/2026/décembre/16-12-2026.md');
    expect(created()).toEqual({
      'Journal/2026/décembre/16-12-2026.md': '# mercredi 16 décembre\n\n16-12-2026 09:05',
    });
  });

  it('is created empty without a template, in the folder that is there whatever its case', async () => {
    const { vault, created } = vaultWith({}, ['journal', 'journal/2026']);
    expect(await todaysDaily(vault, settings({ pathFormat: 'YYYY/MM/DD' }), NOW)).toBe('journal/2026/12/16.md');
    expect(created()).toEqual({ 'journal/2026/12/16.md': '' });
  });

  it.each([
    ['the vault has no daily notes', { daily: null, dailyTemplate: null }, 'off'],
    ['the template it names is gone', settings({}, 'Templates/Daily'), 'noTemplate'],
    ['its format leads out of the vault', settings({ folder: '', pathFormat: '[../]YYYY-MM-DD' }), 'badPath'],
    ['its format leads to a hidden folder', settings({ folder: '.journal' }), 'badPath'],
  ] as const)('is refused, and nothing is written, when %s', async (_, refused, reason) => {
    const { vault, created } = vaultWith({ 'Note.md': '' });
    await expect(todaysDaily(vault, refused, NOW)).rejects.toEqual(new UnusableDailyError(reason));
    expect(created()).toEqual({});
  });
});
