import { beforeEach, describe, expect, it, vi } from 'vitest';
import { settingsMessagesFor } from './messages';
import { SettingsStore } from './settings-store';
import { languageOfVault, spokenLanguage } from './vault-choices';
import { chooseForVault, chosenForVault, vaultGroup } from './vault-group';

const en = settingsMessagesFor('en');
const save = vi.fn<(saved: object) => Promise<void>>();
let store: SettingsStore;

beforeEach(() => {
  save.mockReset().mockResolvedValue();
  store = new SettingsStore({ save, apply: () => {} });
  store.load(null);
});

const group = () =>
  vaultGroup({
    store,
    messages: en,
    folders: () => ['Boîte', 'Templates'],
    notes: () => ['Templates/Capture.md'],
  });

/** What Obsidian does with a value typed in the field of this name: it keeps it, or shows the reason it gets. */
function typeIn(name: string, value: string): string | undefined {
  const control = group().items.find((item) => item.name === name)?.control;
  if (!control) throw new Error(`No field named ${name}`);
  const reason = 'validate' in control ? control.validate(value) : undefined;
  if (!reason) void chooseForVault(store, control.key, value);
  return reason;
}

describe('the settings of the vault', () => {
  it('keep the name for the plate, and show it again', () => {
    expect(typeIn(en.owner, ' Sam ')).toBeUndefined();
    expect(store.settings.owner).toBe('Sam');
    expect(save).toHaveBeenCalledWith(store.settings);
    expect(chosenForVault(store, 'owner')).toBe('Sam');
    expect(chosenForVault(store, 'aSettingOfAnotherVersion')).toBeUndefined();
  });

  it("keep the language of the plugin, which is Obsidian's until one is chosen", async () => {
    expect(chosenForVault(store, 'language')).toBe('obsidian');
    expect(spokenLanguage(store.settings, 'fr')).toBe('fr');
    await chooseForVault(store, 'language', 'en');
    expect(chosenForVault(store, 'language')).toBe('en');
    expect(spokenLanguage(store.settings, 'fr')).toBe('en');
    expect(save).toHaveBeenLastCalledWith(expect.objectContaining({ language: 'en' }));
  });

  it("keep the language of the vault, which is Obsidian's until one is chosen, and leave the plugin's", async () => {
    expect(chosenForVault(store, 'vaultLanguage')).toBe('obsidian');
    expect(languageOfVault(store.settings, 'de')).toBe('de');
    await chooseForVault(store, 'vaultLanguage', 'fr');
    expect(chosenForVault(store, 'vaultLanguage')).toBe('fr');
    expect(languageOfVault(store.settings, 'de')).toBe('fr');
    expect(spokenLanguage(store.settings, 'en')).toBe('en');
  });

  it('keep the folder and the format of the daily notes', () => {
    expect(typeIn(en.dailyFolder, 'Boîte')).toBeUndefined();
    expect(typeIn(en.dailyFormat, ' YYYY/MMMM/DD-MM-YYYY ')).toBeUndefined();
    const kept = { dailyFolder: 'Boîte', dailyFormat: 'YYYY/MMMM/DD-MM-YYYY' };
    expect(store.settings).toMatchObject(kept);
    expect(typeIn(en.dailyFolder, 'Journal')).toBe(en.noSuchFolder('Journal'));
    expect(store.settings).toMatchObject(kept);
    expect(typeIn(en.dailyFolder, '')).toBeUndefined();
    expect(typeIn(en.dailyFormat, '')).toBeUndefined();
    expect(store.settings).toMatchObject({ dailyFolder: '', dailyFormat: '' });
  });

  it.each(['YYYY-MM-DD', 'dddd D MMMM YYYY', 'YYYY/MMMM/DD-MM-YYYY'])(
    'take %s, which names each day apart',
    (format) => {
      expect(typeIn(en.dailyFormat, format)).toBeUndefined();
      expect(store.settings.dailyFormat).toBe(format);
    },
  );

  it.each([
    'MMMM YYYY',
    'DD',
    'dddd',
    'dddd DD',
    'dddd DD MMMM',
    'MM-DD',
    'YYYY/MM/DD',
    'YYYY-MM-DD HH[h]',
    'HH/YYYY-MM-DD',
    '[Journal]',
    '../DD-MM-YYYY',
    '[.hidden]/DD-MM-YYYY',
  ])('refuse %s, whose note does not tell its day from the others, or is not shown', (format) => {
    expect(typeIn(en.dailyFormat, format)).toBe(en.notADailyFormat(format));
    expect(store.settings.dailyFormat).toBe('');
  });

  it('keep a pattern per line, without the empty lines', () => {
    expect(typeIn(en.excludedPatterns, '**/_template.md\n\n Work/*.draft.md \n')).toBeUndefined();
    expect(store.settings.excludedPatterns).toEqual(['**/_template.md', 'Work/*.draft.md']);
    expect(chosenForVault(store, 'excludedPatterns')).toBe('**/_template.md\nWork/*.draft.md');
    expect(typeIn(en.excludedPatterns, '')).toBeUndefined();
    expect(store.settings.excludedPatterns).toEqual([]);
  });

  it('keep the folder and the template of the cards, each one the vault holds', () => {
    expect(typeIn(en.captureFolder, 'Boîte'.normalize('NFD'))).toBeUndefined();
    expect(typeIn(en.captureTemplate, 'Templates/Capture')).toBeUndefined();
    const kept = { captureFolder: 'Boîte', captureTemplate: 'Templates/Capture' };
    expect(store.settings).toMatchObject(kept);
    expect(typeIn(en.captureFolder, 'Inbox')).toBe(en.noSuchFolder('Inbox'));
    expect(typeIn(en.captureFolder, '../Other')).toBe(en.notInVault('../Other'));
    expect(typeIn(en.captureTemplate, 'Capture')).toBe(en.noSuchNote('Capture'));
    expect(store.settings).toMatchObject(kept);
  });

  it('refuse a pattern that would bring notes back, say why, and keep those before', () => {
    typeIn(en.excludedPatterns, 'Log.md');
    expect(typeIn(en.excludedPatterns, 'Log.md\n!Work/Log.md')).toBe(en.bringsBack('!Work/Log.md'));
    expect(store.settings.excludedPatterns).toEqual(['Log.md']);
  });
});
