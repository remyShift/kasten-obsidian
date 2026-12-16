import { describe, expect, it } from 'vitest';
import { todaysDaily, UnusableDailyError, type DailyVault } from './todays-daily';

const NOW = new Date('2026-12-16T09:05');

class WritableVault implements DailyVault {
  readonly created: Record<string, string> = {};

  constructor(
    private readonly contents: Record<string, string>,
    private readonly emptyFolders: string[] = [],
  ) {}

  notes() {
    return Object.keys(this.contents);
  }

  folders() {
    const parents = this.notes().flatMap((path) => {
      const segments = path.split('/').slice(0, -1);
      return segments.map((_, depth) => segments.slice(0, depth + 1).join('/'));
    });
    return [...parents, ...this.emptyFolders];
  }

  read(path: string) {
    return Promise.resolve(this.contents[path] ?? '');
  }

  create(path: string, content: string) {
    this.created[path] = content;
    return Promise.resolve();
  }
}

const settings = (daily: Partial<{ folder: string; pathFormat: string; locale: string }> = {}, template?: string) => ({
  daily: { folder: 'Journal', pathFormat: 'YYYY-MM-DD', locale: 'en', ...daily },
  dailyTemplate: template ?? null,
});

describe("today's daily", () => {
  it('is the one already there, and nothing is written', async () => {
    const vault = new WritableVault({ 'Journal/2026-12-16.md': 'Already started.' });
    expect(await todaysDaily(vault, settings(), NOW)).toBe('Journal/2026-12-16.md');
    expect(vault.created).toEqual({});
  });

  it('is found where its owner filed it, and whatever the case of its name', async () => {
    const filed = new WritableVault({ 'Journal/2026/12 December/2026-12-16.md': '' });
    expect(await todaysDaily(filed, settings(), NOW)).toBe('Journal/2026/12 December/2026-12-16.md');
    const named = new WritableVault({ 'journal/16 December.md': '' });
    expect(await todaysDaily(named, settings({ pathFormat: 'DD MMMM' }), NOW)).toBe('journal/16 December.md');
    expect([filed.created, named.created]).toEqual([{}, {}]);
  });

  it('is created from the template, named in the language of Obsidian', async () => {
    const vault = new WritableVault({ 'Templates/Daily.md': '# {{date:dddd D MMMM}}\n\n{{title}} {{time}}' });
    const french = settings({ pathFormat: 'YYYY/MMMM/DD-MM-YYYY', locale: 'fr' }, 'Templates/Daily');
    expect(await todaysDaily(vault, french, NOW)).toBe('Journal/2026/décembre/16-12-2026.md');
    expect(vault.created).toEqual({
      'Journal/2026/décembre/16-12-2026.md': '# mercredi 16 décembre\n\n16-12-2026 09:05',
    });
  });

  it('is created empty without a template, in the folder that is there whatever its case', async () => {
    const vault = new WritableVault({}, ['journal', 'journal/2026']);
    expect(await todaysDaily(vault, settings({ pathFormat: 'YYYY/MM/DD' }), NOW)).toBe('journal/2026/12/16.md');
    expect(vault.created).toEqual({ 'journal/2026/12/16.md': '' });
  });

  it.each([
    ['the vault has no daily notes', { daily: null, dailyTemplate: null }, 'off'],
    ['the template it names is gone', settings({}, 'Templates/Daily'), 'noTemplate'],
    ['its format leads out of the vault', settings({ folder: '', pathFormat: '[../]YYYY-MM-DD' }), 'badPath'],
    ['its format leads to a hidden folder', settings({ folder: '.journal' }), 'badPath'],
  ] as const)('is refused, and nothing is written, when %s', async (_, refused, reason) => {
    const vault = new WritableVault({ 'Note.md': '' });
    await expect(todaysDaily(vault, refused, NOW)).rejects.toEqual(new UnusableDailyError(reason));
    expect(vault.created).toEqual({});
  });
});
