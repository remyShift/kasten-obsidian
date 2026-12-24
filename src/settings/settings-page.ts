import type { DrawerInput } from '@/vault-index/drawers';
import type { ArchivistChoicesStore } from '../archivist/archivist-choices';
import type { GitProgram } from '../activity/git-program';
import { activityGroup } from './activity-group';
import { archivistGroup } from './archivist-group';
import type { OwnSettings } from './own-settings';
import type { SettingsMessages } from './messages';
import { pluginGroups, type PluginGroupsOptions } from './plugins-group';
import { projectsGroup, type ProjectsGroupOptions } from './projects-group';
import { drawerFrom, pinnedFrom, RefusedSetting, shelfFrom, valueOrRefusal, type ShelfInput } from './setting-rules';
import type { SettingsStore } from './settings-store';
import { vaultGroup } from './vault-group';
import { tabsList, type TabsListOptions } from './tabs-list';

export interface SettingsPageOptions extends ProjectsGroupOptions, PluginGroupsOptions, TabsListOptions {
  /** Both kept apart from the store: they stay on this computer. */
  choices: ArchivistChoicesStore;
  gitProgram: GitProgram;
  /** Asks the user for one of these folders. */
  pickFolder: (folders: string[], picked: (folder: string) => void) => void;
  /** Draws the page again, once its lists have changed. */
  redraw: () => void;
}

/** What the page uses of a row and of a text field of Obsidian's (its `Setting` and `TextComponent`). */
export interface SettingRow {
  addText: (fill: (text: TextField) => unknown) => unknown;
  setErrorMessage: (reason: string | null) => unknown;
}
export interface TextField {
  inputEl: HTMLInputElement;
  setValue: (value: string) => unknown;
  setPlaceholder: (placeholder: string) => unknown;
  onChange: (changed: (value: string) => void) => unknown;
}

/**
 * What the settings tab shows, in the shape Obsidian draws by itself (its `getSettingDefinitions`): `src/obsidian/settings-tab.ts` only
 * hands it over.
 */
export function settingsPage(options: SettingsPageOptions) {
  const { store, messages } = options;
  const reasons = store.refusals.map(({ place, setting }) => `${place}: ${setting.reasonIn(messages)}`);
  const refused = reasons.length > 0 ? [{ name: messages.refused, desc: reasons.join('\n') }] : [];
  return [
    ...refused,
    languageRow(messages),
    orderedList(options, {
      list: 'drawers',
      texts: { heading: messages.drawers, emptyState: messages.drawersEmpty, add: messages.addDrawer },
      detail: { field: 'key', name: messages.letter, example: ({ label }) => label.slice(0, 1).toUpperCase() },
    }),
    orderedList(options, {
      list: 'shelves',
      texts: { heading: messages.shelves, emptyState: messages.shelvesEmpty, add: messages.addShelf },
      detail: { field: 'dateFormat', name: messages.shelfDateFormat, example: () => messages.shelfDateFormatExample },
    }),
    namedList(options, {
      list: 'pinned',
      texts: { heading: messages.pinned, emptyState: messages.pinnedEmpty, add: messages.addPinned },
    }),
    tabsList(options),
    excludedList(options),
    vaultGroup(options),
    projectsGroup(options),
    ...pluginGroups(options),
    activityGroup(options),
    archivistGroup(options),
    { name: messages.fromObsidian, desc: messages.fromObsidianHint },
  ];
}

/** First, for who does not read the language they find. */
const languageRow = (messages: SettingsMessages) => ({
  name: messages.language,
  desc: messages.languageHint,
  control: { type: 'dropdown' as const, key: 'language' as const, options: messages.languages },
});

/** The lists whose entries are a folder with a name. */
type NamedList = 'drawers' | 'shelves' | 'pinned';
type NamedEntry = DrawerInput & ShelfInput;

interface EntryField {
  field: 'label' | 'key' | 'dateFormat';
  /** What the user reads when they point at the field. */
  name: string;
  /** Shown while the field is empty. */
  example: (entry: NamedEntry) => string;
}

interface NamedListShape {
  list: NamedList;
  texts: ListTexts;
  /** What an entry may have beside its name. */
  detail?: EntryField;
}

interface ListTexts {
  heading: string;
  emptyState: string;
  add: string;
}

/** With a handle on each row. The pinned folders have none: the list of the tabs orders them (docs/adr/0021). */
function orderedList(options: SettingsPageOptions, shape: NamedListShape) {
  const { store, redraw } = options;
  const { list } = shape;
  return {
    ...namedList(options, shape),
    onReorder: (from: number, to: number) => {
      const entries = entriesOf(store, list);
      void store.change({ [list]: entries.toSpliced(from, 1).toSpliced(to, 0, ...entries.slice(from, from + 1)) });
      redraw();
    },
  };
}

function namedList(options: SettingsPageOptions, { list, texts, detail }: NamedListShape) {
  const { store, messages } = options;
  // Asked for again by each action: a name typed since the page was drawn does not draw it again.
  const entries = () => entriesOf(store, list);
  const label: EntryField = { field: 'label', name: messages.label, example: () => messages.label };
  const add = (folder: string) => {
    const name = folder.split('/').at(-1) ?? folder;
    const isTaken = entries().some((entry) => entry.label === name);
    return { [list]: [...entries(), { folder, label: isTaken ? folder : name }] };
  };
  return {
    ...listOfFolders(options, { list, texts, folders: () => entries().map(({ folder }) => folder), add }),
    items: entries().map(({ folder }, position) => ({
      id: folder,
      name: folder,
      render: (row: SettingRow) =>
        fillRow(options, row, { list, position, fields: detail ? [label, detail] : [label] }),
    })),
  };
}

function excludedList(options: SettingsPageOptions) {
  const { store, messages } = options;
  const folders = () => store.settings.excludedFolders;
  return {
    ...listOfFolders(options, {
      list: 'excludedFolders',
      texts: { heading: messages.excluded, emptyState: messages.excludedEmpty, add: messages.addExcluded },
      folders,
      add: (folder) => ({ excludedFolders: [...folders(), folder] }),
    }),
    items: folders().map((folder) => ({ name: folder })),
  };
}

type ListOfFolders = NamedList | 'excludedFolders';

interface FolderList<List extends ListOfFolders> {
  list: List;
  texts: ListTexts;
  folders: () => string[];
  /** The settings with one more folder in the list. */
  add: (folder: string) => Partial<OwnSettings>;
}

/** What the lists share: a folder is added by picking it, never typed, and removed from its row. */
function listOfFolders<List extends ListOfFolders>(
  options: SettingsPageOptions,
  { list, texts, folders, add }: FolderList<List>,
) {
  const { store, pickFolder, redraw } = options;
  const change = (changes: Partial<OwnSettings>) => {
    void store.change(changes);
    redraw();
  };
  return {
    type: 'list' as const,
    id: list,
    heading: texts.heading,
    emptyState: texts.emptyState,
    addItem: {
      name: texts.add,
      action: () => {
        const offered = options.folders().filter((folder) => !folders().includes(folder));
        pickFolder(offered, (folder) => change(add(folder)));
      },
    },
    onDelete: (position: number) => change({ [list]: store.settings[list].toSpliced(position, 1) }),
  };
}

interface RowContent {
  list: NamedList;
  position: number;
  fields: EntryField[];
}

/** One text field per value. A value that breaks a rule stays in its field, with the reason, and is not kept. */
function fillRow({ store, messages }: SettingsPageOptions, row: SettingRow, { list, position, fields }: RowContent) {
  const reasons = new Map<EntryField['field'], string>();
  for (const { field, name, example } of fields) {
    const entry = entriesOf(store, list)[position];
    if (!entry) return;
    row.addText((text) => {
      text.setPlaceholder(example(entry));
      text.setValue(entry[field] ?? '');
      text.inputEl.setAttribute('aria-label', name);
      text.onChange((value) => {
        const changes = valueOrRefusal(() => withValue(entriesOf(store, list), { list, position, field, value }));
        if (changes instanceof RefusedSetting) reasons.set(field, changes.reasonIn(messages));
        else {
          reasons.delete(field);
          void store.change(changes);
        }
        row.setErrorMessage([...reasons.values()][0] ?? null);
      });
    });
  }
}

const entriesOf = (store: SettingsStore, list: NamedList): NamedEntry[] => store.settings[list];

const ENTRY_RULES = { drawers: drawerFrom, shelves: shelfFrom, pinned: pinnedFrom };

interface TypedValue {
  list: NamedList;
  position: number;
  field: EntryField['field'];
  value: string;
}

/** The list with this value in one of its entries; throws the `RefusedSetting` of the rule it breaks. */
function withValue(entries: NamedEntry[], { list, position, field, value }: TypedValue): Partial<OwnSettings> {
  const others = entries.filter((_, other) => other !== position);
  const entry = ENTRY_RULES[list]({ ...entries[position], [field]: value }, others);
  return { [list]: entries.with(position, entry) };
}
