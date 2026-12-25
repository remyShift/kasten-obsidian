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

const groups = (languageOfVault: Language = 'en') =>
  pluginGroups({
    store,
    messages: en,
    language: 'en',
    languageOfVault,
    folders: () => ['Offers', 'Week'],
    notes: () => [],
  });

/** What Obsidian does with a value typed in this field: it keeps it, or shows the reason it gets. */
function typeIn(key: string, value: string): string | undefined {
  const control = groups()
    .flatMap(({ items }) => items)
    .find((item) => item.control.key === key)?.control;
  if (!control || !('validate' in control)) throw new Error(`No field for ${key}`);
  const reason = control.validate(value);
  if (!reason) void chooseForPlugins(store, key, value);
  return reason;
}

describe('the settings of the tracking and of the timetable', () => {
  it('are a group each, with a switch alone until it is turned on', async () => {
    const shown = () =>
      groups().map(({ heading, items }) => [
        heading,
        items.filter((item) => !('visible' in item) || item.visible()).map(({ control }) => control.key),
      ]);
    expect(shown()).toEqual([
      ['Tracking', ['trackingOn']],
      ['Timetable', ['timetableOn']],
    ]);
    await chooseForPlugins(store, 'trackingOn', true);
    expect(chosenForPlugins(store, 'trackingOn')).toBe(true);
    expect(shown()).toEqual([
      ['Tracking', ['trackingOn', 'trackingFolder', 'trackingLabel']],
      ['Timetable', ['timetableOn']],
    ]);
  });

  it('start a page once it is on and has a folder, and keep the folder of one turned off', async () => {
    const started = () => pluginsOf(store.settings).map(({ id }) => id);
    typeIn('trackingFolder', 'Offers');
    expect(started()).toEqual([]);
    await chooseForPlugins(store, 'trackingOn', true);
    await chooseForPlugins(store, 'timetableOn', true);
    expect(started()).toEqual(['tracking']);
    await chooseForPlugins(store, 'trackingOn', false);
    expect(started()).toEqual([]);
    expect(store.settings.trackingFolder).toBe('Offers');
  });

  it('leave on a page set up before there was a switch', () => {
    store.load({ trackingFolder: 'Offers' });
    expect(store.settings).toMatchObject({ trackingOn: true, timetableOn: false });
    store.load({ trackingFolder: 'Offers', trackingOn: false });
    expect(store.settings.trackingOn).toBe(false);
    store.load({ trackingOn: 'yes' });
    expect(store.refusals.map(({ place }) => place)).toEqual(['trackingOn']);
  });

  it('keep a folder of the vault, a name and a note, and show them again', () => {
    void chooseForPlugins(store, 'timetableOn', true);
    expect(typeIn('timetableFolder', 'Week')).toBeUndefined();
    expect(typeIn('timetableLabel', ' My week ')).toBeUndefined();
    expect(typeIn('timetableNote', 'Term.md')).toBeUndefined();
    expect(chosenForPlugins(store, 'timetableNote')).toBe('Term');
    expect(chosenForPlugins(store, 'owner')).toBeUndefined();
    expect(save).toHaveBeenLastCalledWith({
      ...NO_OWN_SETTINGS,
      ...{ timetableOn: true, timetableFolder: 'Week', timetableLabel: 'My week', timetableNote: 'Term' },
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
    const placeholder = (language: Language) => {
      const control = groups(language)[1]?.items.at(-1)?.control;
      return control && 'placeholder' in control ? control.placeholder : undefined;
    };
    expect([placeholder('en'), placeholder('fr')]).toEqual(['Timetable', 'Emploi du temps']);
  });
});
