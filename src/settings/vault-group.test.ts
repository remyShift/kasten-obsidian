import { beforeEach, describe, expect, it, vi } from 'vitest';
import { settingsMessagesFor } from './messages';
import { SettingsStore } from './settings-store';
import { spokenLanguage } from './vault-choices';
import { chooseForVault, chosenForVault, vaultGroup } from './vault-group';

const en = settingsMessagesFor('en');
const save = vi.fn<(saved: object) => Promise<void>>();
let store: SettingsStore;

beforeEach(() => {
  save.mockReset().mockResolvedValue();
  store = new SettingsStore({ save, apply: () => {} });
  store.load(null);
});

/** What Obsidian does with a value typed in the field of this name: it keeps it, or shows the reason it gets. */
function typeIn(name: string, value: string): string | undefined {
  const control = vaultGroup({ store, messages: en }).items.find((item) => item.name === name)?.control;
  if (!control) throw new Error(`No field named ${name}`);
  const reason = control.validate(value);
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

  it('keep a pattern per line, without the empty lines', () => {
    expect(typeIn(en.excludedPatterns, '**/_template.md\n\n Work/*.draft.md \n')).toBeUndefined();
    expect(store.settings.excludedPatterns).toEqual(['**/_template.md', 'Work/*.draft.md']);
    expect(chosenForVault(store, 'excludedPatterns')).toBe('**/_template.md\nWork/*.draft.md');
    expect(typeIn(en.excludedPatterns, '')).toBeUndefined();
    expect(store.settings.excludedPatterns).toEqual([]);
  });

  it('refuse a pattern that would bring notes back, say why, and keep those before', () => {
    typeIn(en.excludedPatterns, 'Log.md');
    expect(typeIn(en.excludedPatterns, 'Log.md\n!Work/Log.md')).toBe(en.bringsBack('!Work/Log.md'));
    expect(store.settings.excludedPatterns).toEqual(['Log.md']);
  });
});
