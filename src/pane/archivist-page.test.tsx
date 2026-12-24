// @vitest-environment jsdom
import { act } from 'react';
import { fireEvent, waitFor, within } from '@testing-library/dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Archivist } from '../archivist/archivist';
import type { LiveIndex } from '../live-index/live-index';
import { NO_OWN_SETTINGS } from '../settings/own-settings';
import { archivistOf, filingIn } from '../testing/archivist';
import { noGit } from '../testing/no-git';
import { layOutByHand } from '../testing/layout';
import type { FakeVault } from '../testing/fake-vault';
import { liveVault } from '../testing/live-vault';
import { NO_TEXTS } from '../testing/no-texts';
import { noteHref, pageHref } from './links';
import { mountPane, type MountedPane } from './mount-pane';
import { ARCHIVIST, ASK, DESK, PROJECTS, answerOn, questionOn, type Page } from './pages';

const NOTES = {
  'Knowledge/CQRS.md': 'Reads are kept apart from writes.',
  'Knowledge/Garden.md': 'Tomatoes want sun.',
};

let files: FakeVault;
let liveIndex: LiveIndex;
let archivist: Archivist;
let host: HTMLElement;
let pane: MountedPane;
const openPage = vi.fn<(page: Page, event: MouseEvent | null) => void>();
const keepPage = vi.fn<(page: Page) => void>();

beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  layOutByHand();
  openPage.mockReset();
  keepPage.mockReset();
});

afterEach(async () => {
  act(() => pane.unmount());
  host.remove();
  liveIndex.close();
  await archivist.close();
  vi.unstubAllGlobals();
});

async function opened(page: Page) {
  const live = await liveVault(NOTES);
  ({ files, liveIndex } = live);
  archivist = archivistOf(live.projects);
  host = document.body.appendChild(document.createElement('div'));
  pane = mountPane(host, {
    css: '',
    language: 'en',
    ...live.projects,
    archivist,
    fileCard: filingIn(live.projects),
    texts: NO_TEXTS,
    followDialog: () => () => {},
    followPanel: () => () => {},
    hasFile: (path) => files.files().includes(path),
    askToDelete: () => Promise.resolve(false),
    openTodaysDaily: () => Promise.resolve(),
    openSettings: () => {},
    openNote: () => {},
    openPage,
    keepPage,
    gitHistory: noGit(),
    openLink: () => {},
    ownSettings: () => NO_OWN_SETTINGS,
  });
  show(page);
}

const show = (page: Page) => act(() => pane.show(page));

function drawn() {
  const page = host.shadowRoot?.querySelector<HTMLElement>('.kasten-page');
  if (!page) throw new Error('The pane drew nothing');
  return within(page);
}

const field = () => drawn().getByLabelText<HTMLInputElement>('Your question');
const press = (name: string) => act(async () => void fireEvent.click(drawn().getByRole('button', { name })));
const until = (check: () => void) => act(() => waitFor(check));
const region = (name: string) => within(drawn().getByRole('region', { name }));

async function askFor(question: string) {
  act(() => void fireEvent.change(field(), { target: { value: question } }));
  await press('Ask');
}

const answers = (text: string, arrival = Promise.resolve()) => {
  const line = `data: ${JSON.stringify({ choices: [{ delta: { content: text } }] })}\n\ndata: [DONE]\n\n`;
  vi.stubGlobal('fetch', () => arrival.then(() => new Response(line)));
  const { choices } = archivist;
  act(() => choices.change({ ...choices.choices, localUrl: 'http://127.0.0.1:1/', defaultMode: 'local' }));
};

describe('the card of the desk', () => {
  it('takes the question to the page of the archivist, which waits for a click to ask it', async () => {
    await opened(DESK);
    const card = drawn().getByLabelText("Ask away, I'll rummage through the drawer.");
    act(() => void fireEvent.change(card, { target: { value: ' Which reads? ' } }));
    act(() => void fireEvent.submit(card.closest('form') as HTMLFormElement));
    expect(openPage).toHaveBeenCalledExactlyOnceWith(questionOn('Which reads?'), null);
    show(questionOn('Which reads?'));
    expect(field().value).toBe('Which reads?');
    expect(archivist.history.latest()).toEqual([]);
  });
});

describe('the page of the archivist', () => {
  it('has its tab between the projects and the registers', async () => {
    await opened(ARCHIVIST);
    const tabs = within(drawn().getByRole('navigation', { name: 'Sections' })).getAllByRole('link');
    const labels = tabs.map((tab) => tab.textContent);
    expect(labels.slice(labels.indexOf('The archivist') - 1).slice(0, 3)).toEqual([
      'The projects',
      'The archivist',
      'The registers',
    ]);
    expect(drawn().getByRole('link', { current: 'page' }).getAttribute('href')).toBe(pageHref(ARCHIVIST));
  });

  it('offers only what is set up, and follows the settings', async () => {
    await opened(ARCHIVIST);
    expect(drawn().getAllByRole('radio')).toHaveLength(1);
    answers('');
    expect(drawn().getAllByRole('radio')).toHaveLength(2);
  });

  it('waits for the question with its field focused when it is asked for by the command', async () => {
    await opened(ASK);
    expect(host.shadowRoot?.activeElement).toBe(field());
  });

  it('leads to the notes found, and the tab keeps the answer in place of the question', async () => {
    await opened(ARCHIVIST);
    await askFor('Which reads?');
    await until(() => expect(archivist.history.latest()).toHaveLength(1));
    expect(region('SOURCES').getByRole('link').getAttribute('href')).toBe(noteHref('Knowledge/CQRS.md'));
    const [kept] = archivist.history.latest();
    await until(() => expect(keepPage).toHaveBeenLastCalledWith(answerOn(kept?.id ?? 0)));
  });

  it('keeps the tab on a question while it is answered, and no longer on the answer before it', async () => {
    await opened(ARCHIVIST);
    await askFor('Which reads?');
    await until(() => expect(keepPage).toHaveBeenCalledTimes(2));
    answers('Never.', new Promise(() => {}));
    act(() => void fireEvent.click(drawn().getByRole('radio', { name: 'Local model' })));
    await askFor('Which writes?');
    expect(keepPage).toHaveBeenLastCalledWith(questionOn('Which writes?'));
  });

  it('draws the answer of a model, whose links lead to its notes', async () => {
    await opened(ARCHIVIST);
    answers('See **[[CQRS]]**.');
    show(ASK);
    await askFor('Which reads?');
    await until(() => expect(drawn().getByRole('link', { name: 'CQRS' })).toBeTruthy());
    expect(drawn().getByRole('link', { name: 'CQRS' }).getAttribute('href')).toBe(noteHref('Knowledge/CQRS.md'));
  });

  it('reads an answer again, whose links follow the vault', async () => {
    await opened(ARCHIVIST);
    const answer = 'See [[CQRS]] and [[Gone]].';
    const id = archivist.history.save({ question: 'Which reads?', answer, mode: 'claude', sources: [] });
    show(answerOn(id));
    expect(field().value).toBe('Which reads?');
    expect(drawn().getByText('Gone').getAttribute('href')).toBeNull();
    expect(drawn().getByText('CQRS').getAttribute('href')).toBe(noteHref('Knowledge/CQRS.md'));
  });

  it('is blank for an answer that is no longer kept', async () => {
    await opened(answerOn(12));
    expect(field().value).toBe('');
  });

  it('starts afresh each time it is opened, though the tab was kept on an answer', async () => {
    await opened(ARCHIVIST);
    await askFor('Which reads?');
    await until(() => expect(archivist.history.latest()).toHaveLength(1));
    show(ARCHIVIST);
    expect(field().value).toBe('');
    expect(region('ALREADY ASKED').getByRole('link').textContent).toContain('Which reads?');
  });

  it('lists an answer that came once the page was left', async () => {
    await opened(ARCHIVIST);
    const arrival = Promise.withResolvers<void>();
    answers('Apart.', arrival.promise);
    show(ASK);
    await askFor('Which reads?');
    show(PROJECTS);
    show(ARCHIVIST);
    expect(drawn().getByText('No questions yet.')).toBeTruthy();
    arrival.resolve();
    await until(() => expect(region('ALREADY ASKED').getByRole('link').textContent).toContain('Which reads?'));
    expect(keepPage).toHaveBeenCalledExactlyOnceWith(questionOn('Which reads?'));
  });

  it('files a draft once it was read over', async () => {
    await opened(ARCHIVIST);
    answers('Apart.');
    show(ASK);
    await askFor('Which reads?');
    await until(() => expect(drawn().getByRole('button', { name: 'Turn it into a card' })).toBeTruthy());
    await press('Turn it into a card');
    expect(files.files()).toHaveLength(2);
    await press('File it');
    await until(() => expect(files.contents['Inbox/Which reads.md']).toContain('Apart.'));
    await until(() => expect(drawn().getByText(/Card filed/)).toBeTruthy());
    const note = drawn().getByRole('link', { name: 'Inbox/Which reads.md' });
    expect(note.getAttribute('href')).toBe(noteHref('Inbox/Which reads.md'));
  });
});
