import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Language } from '@/shared/i18n/language';
import { settingsMessagesFor } from './messages';
import { NO_OWN_SETTINGS } from './own-settings';
import { pluginsOf } from './plugin-choices';
import { chooseForPlugins, chosenForPlugins, pluginGroups } from './plugins-group';
import { SettingsStore } from './settings-store';

const en = settingsMessagesFor('en');
const save = vi.fn<(saved: object) => Promise<void>>();
let store: SettingsStore;

beforeEach(() => {
  save.mockReset().mockResolvedValue();
  store = new SettingsStore({ save, apply: () => {} });
  store.load(null);
});

const groups = (languageOfObsidian: Language = 'en') =>
  pluginGroups({
    store,
    messages: en,
    language: 'en',
    languageOfObsidian,
    folders: () => ['Offers', 'Week'],
    notes: () => [],
  });

/** What Obsidian does with a value typed in this field: it keeps it, or shows the reason it gets. */
function typeIn(key: string, value: string): string | undefined {
  const control = groups()
    .flatMap(({ items }) => items)
    .find((item) => item.control.key === key)?.control;
  if (!control) throw new Error(`No field for ${key}`);
  const reason = control.validate(value);
  if (!reason) void chooseForPlugins(store, key, value);
  return reason;
}

describe('the settings of the tracking and of the timetable', () => {
  it('are a group each, and start neither', () => {
    expect(groups().map(({ heading }) => heading)).toEqual(['Tracking', 'Timetable']);
    expect(pluginsOf(store.settings)).toEqual([]);
  });

  it('keep a folder of the vault, a name and a note, and show them again', () => {
    expect(typeIn('timetableFolder', 'Week')).toBeUndefined();
    expect(typeIn('timetableLabel', ' My week ')).toBeUndefined();
    expect(typeIn('timetableNote', 'Term.md')).toBeUndefined();
    expect(chosenForPlugins(store, 'timetableNote')).toBe('Term');
    expect(chosenForPlugins(store, 'owner')).toBeUndefined();
    expect(save).toHaveBeenLastCalledWith({
      ...NO_OWN_SETTINGS,
      ...{ timetableFolder: 'Week', timetableLabel: 'My week', timetableNote: 'Term' },
    });
    expect(pluginsOf(store.settings)).toEqual([
      { id: 'timetable', folder: 'Week', tabLabel: 'My week', hash: '', settings: { note: 'Term' } },
    ]);
  });

  it.each([
    ['trackingFolder', 'Nowhere', en.noSuchFolder('Nowhere')],
    ['trackingFolder', '../Out', en.notInVault('../Out')],
    ['timetableNote', 'Week/Term', en.notANoteName('Week/Term')],
  ])('refuse %s: %s, and say why', (key, value, reason) => {
    expect(typeIn(key, value)).toBe(reason);
    expect(store.settings).toEqual(NO_OWN_SETTINGS);
  });

  it("show in grey the note in Obsidian's language, which names it", () => {
    const placeholder = (language: Language) => groups(language)[1]?.items.at(-1)?.control.placeholder;
    expect([placeholder('en'), placeholder('fr')]).toEqual(['Timetable', 'Emploi du temps']);
  });
});
