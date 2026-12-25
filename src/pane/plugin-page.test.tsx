// @vitest-environment jsdom
import { act } from 'react';
import { fireEvent, waitFor, within } from '@testing-library/dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Language } from '@/shared/i18n/language';
import type { LiveIndex } from '../live-index/live-index';
import { NO_OWN_SETTINGS, type OwnSettings } from '../settings/own-settings';
import { archivistOf, filingIn } from '../testing/archivist';
import { noGit } from '../testing/no-git';
import type { FakeVault } from '../testing/fake-vault';
import { layOutByHand, type Layout } from '../testing/layout';
import { liveVault } from '../testing/live-vault';
import { NO_TEXTS } from '../testing/no-texts';
import { mountPane, type MountedPane } from './mount-pane';
import { DESK, pluginOn, type Page } from './pages';

const WEEK = [
  '| Time | Mon | Tue | Wed | Thu | Fri | Sat | Sun |',
  '| --- | --- | --- | --- | --- | --- | --- | --- |',
  '| 09:00-12:00 | Write | | | | | | |',
  '',
].join('\n');
const NOTES = {
  'Offers/Acme.md': '---\nstatus: Found\nhistory:\n  - 2026-12-12 Found\n---\n',
  'Offers/Offers.md': '---\ncolumns:\n  - Found\n  - Applied\n---\n',
  'Week/Timetable.md': WEEK,
  'Elsewhere.md': '',
};
const SET_UP = { trackingOn: true, trackingFolder: 'Offers', timetableOn: true, timetableFolder: 'Week' };

let files: FakeVault;
let liveIndex: LiveIndex;
let host: HTMLElement;
let pane: MountedPane;
let layout: Layout;
const openNote = vi.fn();
const openPage = vi.fn<(page: Page, event: MouseEvent | null) => void>();
const openLink = vi.fn();
const openSettings = vi.fn();

beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  Element.prototype.scrollTo = () => {};
  Element.prototype.scrollIntoView = () => {};
  layout = layOutByHand();
  vi.clearAllMocks();
});

afterEach(() => {
  act(() => pane.unmount());
  host.remove();
  liveIndex.close();
  vi.unstubAllGlobals();
});

interface Opening {
  own?: Partial<OwnSettings>;
  language?: Language;
  locale?: string;
  notes?: Record<string, string>;
}

async function opened(page: Page, { own = SET_UP, language = 'en', locale = 'en', notes = NOTES }: Opening = {}) {
  const live = await liveVault(notes, { own, locale, emptyFolders: ['Week'] });
  ({ files, liveIndex } = live);
  host = document.body.appendChild(document.createElement('div'));
  pane = mountPane(host, {
    css: '',
    language,
    ...live.projects,
    archivist: archivistOf(live.projects),
    fileCard: filingIn(live.projects),
    gitHistory: noGit(),
    ownSettings: () => ({ ...NO_OWN_SETTINGS, ...own }),
    keepPage: () => {},
    texts: NO_TEXTS,
    followDialog: () => () => {},
    followPanel: () => () => {},
    hasFile: () => false,
    askToDelete: () => Promise.resolve(false),
    openTodaysDaily: () => Promise.resolve(),
    ...{ openNote, openPage, openLink, openSettings },
  });
  await act(async () => pane.show(page));
}

function drawn() {
  const page = host.shadowRoot?.querySelector<HTMLElement>('.kasten-page');
  if (!page) throw new Error('The pane drew nothing');
  return within(page);
}
const tabs = () =>
  within(drawn().getByRole('navigation', { name: 'Sections' }))
    .getAllByRole('link')
    .map((tab) => tab.textContent);
const status = () => drawn().getByRole<HTMLSelectElement>('combobox', { name: 'Status of Acme' });
const changeOutside = (path: string, text: string) =>
  act(async () => {
    files.write(path, text);
    await liveIndex.catchUp();
  });

describe('the tabs of the tracking and of the timetable', () => {
  it('come after the pages of Kasten once they have a folder, under their own names or the ones chosen', async () => {
    await opened(DESK, { own: { ...SET_UP, trackingLabel: 'Job search' } });
    expect(tabs().slice(-3)).toEqual(['The registers', 'Job search', 'Timetable']);
    fireEvent.click(drawn().getByRole('link', { name: 'Job search' }));
    expect(openPage).toHaveBeenCalledExactlyOnceWith(pluginOn('tracking'), expect.anything());
  });

  it('are not there without one, and the page says so and leads to the settings', async () => {
    await opened(pluginOn('tracking'), { own: {} });
    expect(tabs()).not.toContain('Tracking');
    expect(drawn().getByRole('alert').textContent).toBe('This page is turned off, or has no folder.');
    fireEvent.click(drawn().getByRole('link', { name: 'Choose one in the settings' }));
    expect(openSettings).toHaveBeenCalledOnce();
  });

  it.each<[string, Page, Partial<OwnSettings>]>([
    ['the folder of the tracking', pluginOn('tracking'), { excludedFolders: ['Offers'] }],
    ['the note of the timetable', pluginOn('timetable'), { excludedPatterns: ['**/Timetable.md'] }],
  ])('show nothing, and offer to write nothing, when the settings leave out %s', async (_, page, left) => {
    await opened(page, { own: { ...SET_UP, ...left } });
    expect(drawn().getByRole('alert').textContent).toContain('Kasten leaves its notes out');
    expect(drawn().queryByRole('button', { name: 'Create the timetable' })).toBeNull();
  });
});

describe('the tracking', () => {
  it('shows the notes of its folder by the day they arrived, and is the current tab', async () => {
    await opened(pluginOn('tracking'));
    expect(drawn().getByRole('heading', { level: 1, name: 'Tracking' })).toBeTruthy();
    expect(status().value).toBe('Found');
    expect(drawn().getByRole('link', { name: 'Tracking' }).getAttribute('aria-current')).toBe('page');
  });

  it('writes the status chosen, with its line of history', async () => {
    await opened(pluginOn('tracking'));
    fireEvent.change(status(), { target: { value: 'Applied' } });
    await waitFor(() =>
      expect(files.contents['Offers/Acme.md']).toMatch(/status: Applied[^]*- "?\d{4}-\d\d-\d\d Applied/),
    );
    await act(async () => {});
  });

  it('follows its folder, and only once it is in sight', async () => {
    await opened(pluginOn('tracking'));
    await changeOutside('Offers/Acme.md', '---\nstatus: Applied\n---\n');
    await waitFor(() => expect(status().value).toBe('Applied'));
    act(() => layout.resize(0, 0));
    await changeOutside('Offers/Acme.md', '---\nstatus: Found\n---\n');
    expect(status().value).toBe('Applied');
    await act(async () => layout.resize(800, 600));
    await waitFor(() => expect(status().value).toBe('Found'));
  });

  it('opens a note where the click says', async () => {
    await opened(pluginOn('tracking'));
    fireEvent.click(drawn().getByRole('link', { name: 'Acme' }), { metaKey: true });
    expect(openNote).toHaveBeenCalledExactlyOnceWith('Offers/Acme.md', expect.objectContaining({ metaKey: true }));
  });
});

describe('the timetable', () => {
  const slot = (name: RegExp) => drawn().getByRole('button', { name });

  it('shows the week of its note, and follows it', async () => {
    await opened(pluginOn('timetable'));
    expect(slot(/^Write, Monday/)).toBeTruthy();
    await changeOutside('Week/Timetable.md', WEEK.replace('Write', 'Read'));
    await waitFor(() => expect(slot(/^Read, Monday/)).toBeTruthy());
  });

  it("creates its note under the name Obsidian's language gives it, whichever the plugin speaks", async () => {
    await opened(pluginOn('timetable'), { locale: 'fr', language: 'en', notes: { 'Elsewhere.md': '' } });
    await act(async () => void fireEvent.click(drawn().getByRole('button', { name: 'Create the timetable' })));
    await waitFor(() => expect(Object.keys(files.contents)).toContain('Week/Emploi du temps.md'));
    await waitFor(() => expect(drawn().getByRole('region', { name: 'Your typical week' })).toBeTruthy());
  });

  it('is drawn again in the language chosen', async () => {
    await opened(pluginOn('timetable'));
    await act(async () => pane.speak('fr'));
    await waitFor(() => expect(slot(/^Write, Lundi/i)).toBeTruthy());
    expect(drawn().getByRole('heading', { level: 1, name: 'Emploi du temps' })).toBeTruthy();
  });
});
