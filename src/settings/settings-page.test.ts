// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ArchivistChoicesStore } from '../archivist/archivist-choices';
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

const page = () =>
  settingsPage({
    store,
    choices: new ArchivistChoicesStore(new FakeDevice()),
    messages: en,
    folders: () => ['Archive', 'Home', 'Work', 'Work/To publish'],
    notes: () => [],
    deducedDateFormat: () => 'YYYY-MM-DD',
    pickFolder: (folders, picked) => picked(pick(folders)),
    redraw,
  });

function listNamed(heading: string) {
  const list = page().find((item) => 'heading' in item && item.heading === heading);
  if (!list || !('type' in list) || list.type !== 'list') throw new Error(`No list named ${heading}`);
  return list;
}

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
  store = new SettingsStore({ messages: en, save, apply: applied });
  store.load(null);
});

describe('the settings page', () => {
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
    const drawers = listNamed(en.drawers);
    if (drawers.id === 'drawers') drawers.onReorder(2, 0);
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

    const redrawn = listNamed(en.drawers);
    if (redrawn.id !== 'drawers') throw new Error('Not the drawers');
    rowOf(en.drawers, 2).fields.get(en.label)?.type('House');
    redrawn.onReorder(2, 0);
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
