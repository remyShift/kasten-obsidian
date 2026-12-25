// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { SECTION_TABS } from '@/settings/header-tabs';
import type { LiveIndex } from '../live-index/live-index';
import { NO_OWN_SETTINGS, type OwnSettings } from '../settings/own-settings';
import { liveVault } from '../testing/live-vault';
import { paneMessagesFor } from './messages';
import { followPinnedTabs, pageCommands, type PageCommand } from './page-commands';
import { pinnedOn } from './pages';
import { tabIdOf } from './tabs';

const en = paneMessagesFor('en');
const NOTES = { 'Work/Hub.md': '', 'Work/Clients/Acme.md': '', 'Home/Fan.md': '' };

describe('the commands of the pages', () => {
  it('open every page that has a tab, each once', () => {
    expect(pageCommands(en).map(({ page }) => tabIdOf(page))).toEqual([...SECTION_TABS]);
  });

  it('keep the ids that hotkeys were given to', () => {
    const ids = pageCommands(en).map(({ id }) => id);
    expect(ids).toEqual(expect.arrayContaining(['open-desk', 'open-projects', 'ask-archivist']));
  });

  it.each([
    [
      'fr' as const,
      [
        ...["Ouvrir l'accueil", 'Ouvrir les dossiers', 'Ouvrir le graphe', 'Ouvrir les projets'],
        ...["Demander à l'assistant", 'Ouvrir les statistiques'],
      ],
    ],
    [
      'en' as const,
      [
        ...['Open the home page', 'Open the folders', 'Open the graph', 'Open the projects'],
        ...['Ask the assistant', 'Open the statistics'],
      ],
    ],
  ])('are named in the language of the plugin: %s', (language, names) => {
    expect(pageCommands(paneMessagesFor(language)).map(({ name }) => name)).toEqual(names);
  });
});

describe('the commands of the pinned tabs', () => {
  /** What the palette offers, by the id a hotkey is kept under. */
  let offered: Map<string, PageCommand>;
  /** The settings as they are now. */
  let own: Pick<OwnSettings, 'pinned' | 'tabs'>;
  const commands = {
    add: (command: PageCommand) => void offered.set(command.id, command),
    remove: (id: string) => void offered.delete(id),
  };
  const names = () => [...offered.values()].map(({ name }) => name);

  const follow = (liveIndex: Pick<LiveIndex, 'getSnapshot' | 'subscribe'>) =>
    followPinnedTabs({ liveIndex, ownSettings: () => ({ ...NO_OWN_SETTINGS, ...own }), messages: en, commands });
  async function following(pinned: OwnSettings['pinned']) {
    own.pinned = pinned;
    const { files, liveIndex } = await liveVault(NOTES, { own });
    return { files, liveIndex, stop: follow(liveIndex) };
  }

  beforeEach(() => {
    offered = new Map();
    own = { pinned: [], tabs: { order: [], hidden: [] } };
  });

  it('open the folder pinned, under the label of its tab', async () => {
    await following([{ folder: 'Work/Clients', label: 'My clients' }]);
    expect([...offered.values()]).toEqual([
      { id: 'open-pinned:Work/Clients', name: 'Open “My clients”', page: pinnedOn('Work/Clients') },
    ]);
  });

  it('are there before the vault is read, as the tabs are', async () => {
    own.pinned = [{ folder: 'Work', label: 'At work' }];
    const unread = { index: null, problem: null, unread: [], files: [] };
    follow({ getSnapshot: () => unread, subscribe: () => () => {} });
    expect(names()).toEqual(['Open “At work”']);
  });

  it('come with a folder pinned meanwhile, and go with one unpinned', async () => {
    const { liveIndex } = await following([{ folder: 'Work', label: 'At work' }]);
    own.pinned = [
      { folder: 'Work', label: 'At work' },
      { folder: 'Home', label: 'At home' },
    ];
    await liveIndex.rebuild();
    expect(names()).toEqual(['Open “At work”', 'Open “At home”']);
    own.pinned = [{ folder: 'Home', label: 'At home' }];
    await liveIndex.rebuild();
    expect(names()).toEqual(['Open “At home”']);
  });

  it('take the new label of a tab, under the same id so its hotkey stays', async () => {
    const { liveIndex } = await following([{ folder: 'Work', label: 'At work' }]);
    const before = [...offered.keys()];
    own.pinned = [{ folder: 'Work', label: 'Office' }];
    await liveIndex.rebuild();
    expect(names()).toEqual(['Open “Office”']);
    expect([...offered.keys()]).toEqual(before);
  });

  it('wait for the vault to be read with the new settings, or their page would not know the folder', async () => {
    await following([]);
    own.pinned = [{ folder: 'Work', label: 'At work' }];
    expect(names()).toEqual([]);
  });

  it('stay when their tab is hidden', async () => {
    own.tabs.hidden = ['pinned:Work'];
    await following([{ folder: 'Work', label: 'At work' }]);
    expect(names()).toEqual(['Open “At work”']);
  });

  it('are not given again when a note changes', async () => {
    const { files, liveIndex } = await following([{ folder: 'Work', label: 'At work' }]);
    const [given] = offered.values();
    files.write('Work/New.md', '');
    await liveIndex.catchUp();
    expect([...offered.values()]).toEqual([given]);
    expect([...offered.values()][0]).toBe(given);
  });

  it('follow nothing more once the plugin is turned off', async () => {
    const { liveIndex, stop } = await following([]);
    stop();
    own.pinned = [{ folder: 'Work', label: 'At work' }];
    await liveIndex.rebuild();
    expect(names()).toEqual([]);
  });
});
