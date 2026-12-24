import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';
import type { ArchivistEvent } from '@/archivist/ask';
import { FakeDevice } from '../testing/device';
import { liveVault } from '../testing/live-vault';
import { NO_OWN_SETTINGS } from '../settings/own-settings';
import { readVaultSettings } from '../settings/vault-settings';
import { AnswerHistory } from './answer-history';
import { Archivist } from './archivist';
import { ArchivistChoicesStore, type ArchivistChoices } from './archivist-choices';

const program = (name: string) => fileURLToPath(new URL(`../../e2e/programs/${name}.mjs`, import.meta.url));
const FAKE_CLAUDE = program('fake-claude');
const NOTES = {
  'Knowledge/CQRS.md': '---\ntags: [ddd]\n---\nReads are kept apart from writes.',
  'Knowledge/Garden.md': 'Tomatoes want sun.',
};

let archivist: Archivist | undefined;
// The index waits by the timers of the window; the rest runs programs, which jsdom gets in the way of.
beforeEach(() => void vi.stubGlobal('window', globalThis));
afterEach(async () => {
  await archivist?.close();
  vi.unstubAllGlobals();
});

async function hired(chosen: Partial<ArchivistChoices> = {}, newNoteFolder = 'Inbox') {
  const { files, projects } = await liveVault(NOTES);
  const device = new FakeDevice();
  const choices = new ArchivistChoicesStore(device);
  choices.change({ ...choices.choices, ...chosen });
  const history = new AnswerHistory(device);
  const own = { ...NO_OWN_SETTINGS };
  const readSettings = () => readVaultSettings(() => Promise.resolve(null), { locale: 'en', own });
  archivist = new Archivist({ ...projects, choices, history, newNoteFolder: () => newNoteFolder, readSettings });
  return { archivist, files, history, choices, own };
}

/** `servers` gives the process of each search server a question went to. */
async function withSearchServer() {
  const folder = mkdtempSync(join(tmpdir(), 'kasten-search-'));
  onTestFinished(() => rmSync(folder, { recursive: true }));
  const log = join(folder, 'processes');
  const servers = () => (existsSync(log) ? readFileSync(log, 'utf8').trim().split('\n').map(Number) : []);
  const search = { searchCommand: program('fake-search'), searchTool: 'any' };
  return { ...(await hired({ ...search, searchArguments: `Knowledge/Garden.md\n${log}` })), servers };
}

async function eventsOf(events: AsyncIterable<ArchivistEvent>): Promise<ArchivistEvent[]> {
  const all: ArchivistEvent[] = [];
  for await (const event of events) all.push(event);
  return all;
}

const never = () => new AbortController().signal;
const textOf = (events: ArchivistEvent[]) =>
  events.flatMap((event) => (event.type === 'text' ? [event.text] : [])).join('');

const isRunning = (pid: number) => {
  try {
    return process.kill(pid, 0);
  } catch {
    return false;
  }
};

describe('a question to the archivist', () => {
  it('finds the notes that hold its words when no program is set up, and keeps the answer', async () => {
    const { archivist, history } = await hired();
    expect(archivist.modes).toEqual(['search']);
    const events = await eventsOf(archivist.ask({ question: 'Which reads?', mode: 'search' }, never()));
    expect(events.map(({ type }) => type)).toEqual(['sources', 'done']);
    const [kept] = history.latest();
    expect(kept?.question).toBe('Which reads?');
    expect(history.read(kept?.id ?? 0)?.sources).toEqual([
      { path: 'Knowledge/CQRS.md', title: 'CQRS', cited: false, snippet: 'Reads are kept apart from writes.' },
    ]);
  });

  it('is answered by claude, from the notes, with a link to the one it cites', async () => {
    const { archivist } = await hired({ claudeCommand: FAKE_CLAUDE });
    expect(archivist.modes).toEqual(['search', 'claude']);
    const events = await eventsOf(archivist.ask({ question: 'Which reads?', mode: 'claude' }, never()));
    expect(textOf(events)).toContain('See **[[CQRS]]**:');
    expect(events.at(-1)).toMatchObject({ type: 'done', links: { cqrs: 'Knowledge/CQRS.md' } });
  });

  it('runs claude beside itself, where nobody else writes instructions, and off the API key', async () => {
    vi.stubEnv('ANTHROPIC_API_KEY', 'sk-test');
    const { archivist } = await hired({ claudeCommand: FAKE_CLAUDE });
    const events = await eventsOf(archivist.ask({ question: 'FAKE_WHERE', mode: 'claude' }, never()));
    vi.unstubAllEnvs();
    expect(JSON.parse(textOf(events))).toMatchObject({ folder: dirname(FAKE_CLAUDE), key: false });
  });

  it('is answered by the model behind the address chosen', async () => {
    const answer = new Response('data: {"choices":[{"delta":{"content":"Apart."}}]}\n\ndata: [DONE]\n\n');
    const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(answer);
    vi.stubGlobal('fetch', fetch);
    const { archivist } = await hired({ localUrl: 'http://127.0.0.1:11434/v1/chat/completions' });
    expect(textOf(await eventsOf(archivist.ask({ question: 'reads', mode: 'local' }, never())))).toBe('Apart.');
    expect(fetch).toHaveBeenCalledOnce();
    expect(fetch.mock.calls[0]?.[0]).toBe('http://127.0.0.1:11434/v1/chat/completions');
  });

  it('looks for notes by meaning with the search server, which full text would not find', async () => {
    const search = { searchCommand: program('fake-search'), searchArguments: 'Knowledge/Garden.md', searchTool: 'any' };
    const { archivist } = await hired(search);
    const events = await eventsOf(archivist.ask({ question: 'vegetables', mode: 'search' }, never()));
    expect(events[0]).toMatchObject({ type: 'sources', sources: [{ path: 'Knowledge/Garden.md' }] });
  });

  it('leaves the search server open for the next question, until its settings change', async () => {
    const { archivist, choices, servers } = await withSearchServer();
    await eventsOf(archivist.ask({ question: 'vegetables', mode: 'search' }, never()));
    choices.change({ ...choices.choices, instructions: 'Be brief.' });
    expect(servers().map(isRunning)).toEqual([true]);
    choices.change({ ...choices.choices, searchArguments: 'Knowledge/CQRS.md' });
    await vi.waitFor(() => expect(servers().map(isRunning)).toEqual([false]));
  });

  it.each(['the plugin stops', 'the settings change'])(
    'leaves no search server when %s during a search',
    async (when) => {
      const { archivist, choices, servers } = await withSearchServer();
      const events = eventsOf(archivist.ask({ question: 'FAKE_SLOW', mode: 'search' }, never()));
      await vi.waitFor(() => expect(servers()).toHaveLength(1));
      if (when === 'the plugin stops') void archivist.close();
      else choices.change({ ...choices.choices, searchArguments: 'Knowledge/CQRS.md' });
      await events;
      await vi.waitFor(() => expect(servers().filter(isRunning)).toEqual([]));
    },
  );

  it.each(['the user', 'the plugin'])('stops with %s, the program with it, and is not kept', async (stopper) => {
    const { archivist, history } = await hired({ claudeCommand: FAKE_CLAUDE });
    const user = new AbortController();
    const events = archivist.ask({ question: 'FAKE_WHERE FAKE_SLOW', mode: 'claude' }, user.signal);
    let pid = 0;
    for await (const event of events) {
      if (event.type !== 'text') continue;
      pid = (JSON.parse(event.text) as { process: number }).process;
      expect(isRunning(pid)).toBe(true);
      if (stopper === 'the user') user.abort();
      else void archivist.close();
    }
    await vi.waitFor(() => expect(isRunning(pid)).toBe(false));
    expect(history.latest()).toEqual([]);
  });

  it('is refused for a mode that is not set up', async () => {
    const { archivist } = await hired();
    const [event] = await eventsOf(archivist.ask({ question: 'reads', mode: 'claude' }, never()));
    expect(event?.type).toBe('error');
  });
});

describe('a draft', () => {
  it('becomes a note where Obsidian puts new ones', async () => {
    const { archivist, files } = await hired();
    const filed = await archivist.file({ title: 'What is CQRS?', body: 'Apart.\n' });
    expect(filed).toMatchObject({ ok: true, path: 'Inbox/What is CQRS.md' });
    expect(files.contents['Inbox/What is CQRS.md']).toBe('Apart.\n');
  });

  it('starts from the template chosen just before, though the vault was not read again since', async () => {
    const { archivist, files, own } = await hired();
    files.write('Templates/Capture.md', 'From {{title}}.');
    own.captureTemplate = 'Templates/Capture';
    await archivist.file({ title: 'Now', body: 'Text.' });
    expect(files.contents['Inbox/Now.md']).toBe('From Now.\n\nText.');
  });

  it('goes at the top of the vault when that is where Obsidian puts new notes', async () => {
    const { archivist } = await hired({}, '/');
    expect(await archivist.file({ title: 'Top', body: '' })).toMatchObject({ ok: true, path: 'Top.md' });
  });

  it('never replaces a note, and needs a title that makes a name', async () => {
    const { archivist, files } = await hired({}, 'Knowledge');
    expect(await archivist.file({ title: 'cqrs', body: 'x' })).toEqual({ ok: false, refused: 'exists' });
    expect(await archivist.file({ title: ' ?? ', body: 'x' })).toEqual({ ok: false, refused: 'invalid-title' });
    expect(files.contents['Knowledge/CQRS.md']).toBe(NOTES['Knowledge/CQRS.md']);
  });
});
