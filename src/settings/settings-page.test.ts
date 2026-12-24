// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { GitProgram } from '../activity/git-program';
import { ArchivistChoicesStore } from '../archivist/archivist-choices';
import type { Language } from '@/shared/i18n/language';
import { FakeDevice } from '../testing/device';
import { settingsMessagesFor } from './messages';
import { NO_OWN_SETTINGS } from './own-settings';
import { SettingsStore } from './settings-store';
import { settingsPage } from './settings-page';

const en = settingsMessagesFor('en');

let store: SettingsStore;
const save = vi.fn<(saved: object) => Promise<void>>();
const applied = vi.fn();
const redraw = vi.fn();
/** The folder the user picks next, among those offered. */
let pick: (folders: string[]) => string;

const page = (language: Language = 'en') =>
  settingsPage({
    store,
    choices: new ArchivistChoicesStore(new FakeDevice()),
    gitProgram: new GitProgram(new FakeDevice()),
    messages: settingsMessagesFor(language),
    language,
    languageOfObsidian: 'en',
    folders: () => ['Archive', 'Home', 'Work', 'Work/To publish'],
    notes: () => [],
    deducedDateFormat: () => 'YYYY-MM-DD',
    pickFolder: (folders, picked) => picked(pick(folders)),
    redraw,
  });

type Item = ReturnType<typeof page>[number];
type List = Extract<Item, { type: 'list' }>;
type TabsList = Extract<List, { id: 'tabs' }>;
type FoldersList = Exclude<List, TabsList>;

const isList = (item: Item): item is List => 'type' in item && item.type === 'list';
const isTabs = (list: List): list is TabsList => list.id === 'tabs';

function listNamed(heading: string): FoldersList {
  const list = page().find((item) => isList(item) && item.heading === heading);
  if (!list || !isList(list) || isTabs(list)) throw new Error(`No list of folders named ${heading}`);
  return list;
}

/** What Obsidian calls once a row was dragged. */
function reorderingOf(heading: string) {
  const list = listNamed(heading);
  if (!('onReorder' in list)) throw new Error(`The rows of ${heading} have no handle`);
  return list.onReorder as (from: number, to: number) => void;
}

function tabsList(): TabsList {
  const list = page().filter(isList).find(isTabs);
  if (!list) throw new Error('No list of the tabs');
  return list;
}

interface TabRow {
  name: string;
  desc: string;
  shown: boolean;
  tooltip: string;
  turn: (shown: boolean) => void;
}

/** The rows of the tabs as Obsidian draws them: a name, what kind of tab it is, and a switch. */
const tabRows = () =>
  tabsList().items.map(({ name, desc, render }) => {
    const row: TabRow = { name, desc, shown: true, tooltip: '', turn: () => {} };
    render({
      setName: (named) => (row.name = named),
      addToggle: (fill) =>
        fill({
          setValue: (shown) => (row.shown = shown),
          setTooltip: (tooltip) => (row.tooltip = tooltip),
          onChange: (changed) => (row.turn = changed),
        }),
    });
    return row;
  });
const tabNames = () => tabRows().map(({ name, shown }) => (shown ? name : `(${name})`));

/** A row as Obsidian draws it: its fields, by the name the user reads, and the reason it shows. */
function rowOf(heading: string, position: number) {
  const list = listNamed(heading);
  if (list.id === 'excludedFolders') throw new Error(`The rows of ${heading} have no field`);
  const fields = new Map<string | null, { value: string; type: (value: string) => void }>();
  const row = { fields, reason: null as string | null };
  list.items[position]?.render({
    addText: (fill) => {
      const inputEl = document.createElement('input');
      let changed: (value: string) => void = () => {};
      fill({
        inputEl,
        setValue: (value) => (inputEl.value = value),
        setPlaceholder: (placeholder) => (inputEl.placeholder = placeholder),
        onChange: (callback) => (changed = callback),
      });
      fields.set(inputEl.getAttribute('aria-label'), { value: inputEl.value, type: (value) => changed(value) });
    },
    setErrorMessage: (reason) => (row.reason = reason),
  });
  return row;
}

beforeEach(() => {
  vi.clearAllMocks();
  save.mockResolvedValue();
  store = new SettingsStore({ save, apply: applied });
  store.load(null);
});

describe('the settings page', () => {
  it('offers the languages first, each by its own name, and tells its refusals in the one chosen', () => {
    expect(page()[0]).toMatchObject({
      name: 'Language',
      control: { type: 'dropdown', options: { obsidian: 'Same as Obsidian', fr: 'Français', en: 'English' } },
    });
    store.load({ drawers: 'auto' });
    expect(page('fr').slice(0, 2)).toMatchObject([{ desc: "drawers: Ce n'est pas une liste." }, { name: 'Langue' }]);
  });

  it('adds a picked folder under its own name, saves it, applies it, and no longer offers it', () => {
    pick = () => 'Work/To publish';
    listNamed(en.shelves).addItem.action();
    expect(store.settings.shelves).toEqual([{ folder: 'Work/To publish', label: 'To publish' }]);
    expect(save).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ shelves: store.settings.shelves }));
    expect(applied).toHaveBeenCalledOnce();
    expect(redraw).toHaveBeenCalledOnce();
    const offered = vi.fn(() => 'Home');
    pick = offered;
    listNamed(en.shelves).addItem.action();
    expect(offered).toHaveBeenCalledWith(['Archive', 'Home', 'Work']);
  });

  it('gives a folder whose name is taken its whole path as a name', () => {
    store.load({ shelves: [{ folder: 'Home', label: 'To publish' }] });
    pick = () => 'Work/To publish';
    listNamed(en.shelves).addItem.action();
    expect(store.settings.shelves[1]).toEqual({ folder: 'Work/To publish', label: 'Work/To publish' });
  });

  it('removes and reorders the entries', () => {
    store.load({ drawers: ['Home', 'Work', 'Archive'].map((folder) => ({ folder, label: folder })) });
    reorderingOf(en.drawers)(2, 0);
    expect(store.settings.drawers.map(({ folder }) => folder)).toEqual(['Archive', 'Home', 'Work']);
    listNamed(en.drawers).onDelete(1);
    expect(store.settings.drawers.map(({ folder }) => folder)).toEqual(['Archive', 'Work']);
  });

  it('pins a folder, which has a name and nothing else to fill in', () => {
    pick = () => 'Work/To publish';
    listNamed(en.pinned).addItem.action();
    const { fields } = rowOf(en.pinned, 0);
    expect([...fields.keys()]).toEqual([en.label]);
    fields.get(en.label)?.type('Posts');
    expect(store.settings.pinned).toEqual([{ folder: 'Work/To publish', label: 'Posts' }]);
  });

  it('lists every tab, those of the pinned folders after the pages, each with a switch', () => {
    store.load({ pinned: [{ folder: 'Home', label: 'At home' }] });
    expect(tabRows()).toMatchObject([
      { name: 'The desk', desc: en.tabKinds.section, shown: true, tooltip: en.showTab('The desk') },
      { name: 'The drawer' },
      { name: 'The corkboard' },
      { name: 'The projects' },
      { name: 'The archivist' },
      { name: 'The registers' },
      { name: 'At home', desc: en.tabKinds.pinned, shown: true },
    ]);
  });

  it('moves a tab and hides another, and keeps the names of the tabs there are', () => {
    store.load({ tabs: { order: ['plugin:gone'], hidden: ['pinned:Gone'] } });
    tabsList().onReorder(5, 0);
    expect(redraw).toHaveBeenCalledOnce();
    tabRows()[3]?.turn(false);
    const order = ['registers', 'desk', 'drawer', 'corkboard', 'projects', 'archivist'];
    expect(store.settings.tabs).toEqual({ order, hidden: ['corkboard'] });
    expect(tabNames()).toEqual([
      ...['The registers', 'The desk', 'The drawer', '(The corkboard)', 'The projects', 'The archivist'],
    ]);
    tabRows()[3]?.turn(true);
    expect(store.settings.tabs).toEqual({ order, hidden: [] });
  });

  it('names a pinned tab as it is typed, without drawing the page again', () => {
    store.load({ pinned: [{ folder: 'Home', label: 'Home' }] });
    const rows = tabRows();
    rowOf(en.pinned, 0).fields.get(en.label)?.type('At home');
    expect(rows.map(({ name }) => name).slice(-2)).toEqual(['The registers', 'At home']);
    expect(redraw).not.toHaveBeenCalled();
  });

  it('leaves alone the rows of a page drawn before, which Obsidian may close without a word', () => {
    store.load({ pinned: [{ folder: 'Home', label: 'Home' }] });
    const former = tabRows();
    const shown = tabRows();
    rowOf(en.pinned, 0).fields.get(en.label)?.type('At home');
    expect([former.at(-1)?.name, shown.at(-1)?.name]).toEqual(['Home', 'At home']);
  });

  it('has one place to order the pinned tabs: the list of all the tabs', () => {
    expect(listNamed(en.pinned)).not.toHaveProperty('onReorder');
    expect(listNamed(en.shelves)).toHaveProperty('onReorder');
  });

  it('puts a folder pinned since the tabs were moved last, and shown', () => {
    store.load({ tabs: { order: ['registers'], hidden: ['desk'] } });
    pick = () => 'Home';
    listNamed(en.pinned).addItem.action();
    expect(tabNames().at(-1)).toBe('Home');
  });

  it('excludes a folder, shown by its path', () => {
    pick = () => 'Archive';
    listNamed(en.excluded).addItem.action();
    expect(store.settings.excludedFolders).toEqual(['Archive']);
    expect(listNamed(en.excluded).items.map(({ name }) => name)).toEqual(['Archive']);
  });

  it('renames a drawer and gives it a letter, then takes the letter back', () => {
    store.load({ drawers: [{ folder: 'Work', label: 'Work' }] });
    const { fields } = rowOf(en.drawers, 0);
    fields.get(en.label)?.type('At work');
    fields.get(en.letter)?.type('W');
    expect(store.settings.drawers).toEqual([{ folder: 'Work', label: 'At work', key: 'W' }]);
    expect(rowOf(en.drawers, 0).fields.get(en.letter)?.value).toBe('W');
    fields.get(en.letter)?.type('');
    expect(store.settings.drawers).toEqual([{ folder: 'Work', label: 'At work' }]);
  });

  it.each([
    { list: en.drawers, field: en.label, value: ' ', reason: en.noLabel },
    { list: en.drawers, field: en.label, value: 'Home', reason: en.labelTaken('Home') },
    { list: en.drawers, field: en.letter, value: 'Wo', reason: en.oneLetter },
    { list: en.pinned, field: en.label, value: 'Home', reason: en.labelTaken('Home') },
    { list: en.shelves, field: en.shelfDateFormat, value: 'soon', reason: en.notADateFormat('soon') },
  ])('refuses "$value" in $list, says why, and keeps the value before', ({ list, field, value, reason }) => {
    const named = ['Work', 'Home'].map((folder) => ({ folder, label: folder }));
    store.load({ drawers: named, shelves: named, pinned: named });
    const { settings } = store;
    const row = rowOf(list, 0);
    row.fields.get(field)?.type(value);
    expect(row.reason).toBe(reason);
    expect(store.settings).toBe(settings);
    expect(save).not.toHaveBeenCalled();
  });

  it('keeps a name typed since the page was drawn when a folder is added, moved or removed', () => {
    store.load({ drawers: ['Work', 'Archive'].map((folder) => ({ folder, label: folder })) });
    const drawn = listNamed(en.drawers);
    if (drawn.id !== 'drawers') throw new Error('Not the drawers');
    rowOf(en.drawers, 0).fields.get(en.label)?.type('Office');
    pick = () => 'Home';
    drawn.addItem.action();
    expect(store.settings.drawers.map(({ label }) => label)).toEqual(['Office', 'Archive', 'Home']);

    const reorder = reorderingOf(en.drawers);
    rowOf(en.drawers, 2).fields.get(en.label)?.type('House');
    reorder(2, 0);
    expect(store.settings.drawers.map(({ label }) => label)).toEqual(['House', 'Office', 'Archive']);

    const last = listNamed(en.drawers);
    rowOf(en.drawers, 1).fields.get(en.label)?.type('At work');
    last.onDelete(2);
    expect(store.settings.drawers.map(({ label }) => label)).toEqual(['House', 'At work']);
  });

  it('keeps saying what is wrong in a field while another one is right', () => {
    store.load({ drawers: [{ folder: 'Work', label: 'Work' }] });
    const row = rowOf(en.drawers, 0);
    row.fields.get(en.letter)?.type('Wo');
    row.fields.get(en.label)?.type('At work');
    expect(row.reason).toBe(en.oneLetter);
    row.fields.get(en.letter)?.type('W');
    expect(row.reason).toBeNull();
    expect(store.settings.drawers).toEqual([{ folder: 'Work', label: 'At work', key: 'W' }]);
  });

  it('shows what it refused in data.json, which the next change leaves behind, and keeps what it does not know', () => {
    store.load({ drawers: [{ folder: '../Other', label: 'Other' }], fromALaterVersion: true });
    expect(page()[0]).toMatchObject({ name: en.refused, desc: `drawers, 1: ${en.notInVault('../Other')}` });
    pick = () => 'Work';
    listNamed(en.drawers).addItem.action();
    expect(save).toHaveBeenCalledWith({
      ...NO_OWN_SETTINGS,
      drawers: [{ folder: 'Work', label: 'Work' }],
      fromALaterVersion: true,
    });
    expect(page()[0]).not.toMatchObject({ name: en.refused });
  });
});
