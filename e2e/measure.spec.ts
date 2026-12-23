import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { test, type Page } from '@playwright/test';
import { dateVault } from './testUtils/dated-vault';
import { copyVault, installPlugin, openObsidian } from './testUtils/obsidian';

/** How long the index and the desk hold Obsidian's only thread, on a generated vault. Prints figures, checks none. */

const NOTES = 1_400;
const LINKS_PER_NOTE = 7;
const FOLDERS = 20;
/** How many of the notes are the tasks of one project, whose board is opened. */
const TASKS = 100;
const ROUNDS = 20;
/** Past the delay events wait for (`BATCH_DELAY_MS`), and the work they start. */
const ROUND_MS = 900;
/** From the index on, what the plugin does with an event is over by then. */
const AFTERMATH_MS = 200;

test('the index on a large vault', async () => {
  test.setTimeout(300_000);
  const source = join(import.meta.dirname, '../.cache-e2e/generated');
  generateVault(source);
  dateVault(source, new Date());
  const obsidian = await openObsidian(copyVault(source, 'measured'));
  const { page } = obsidian;
  try {
    await observe(page);
    const enabledAt = await page.evaluate(() => performance.now());
    await installPlugin(obsidian);
    await page.evaluate(() => app.commands.executeCommandById('kasten:open-desk'));
    await page.locator('.kasten-host').getByText('MOST CITED').waitFor();
    const first = (await measured(page)).find(({ name }) => name === 'kasten:rebuild');
    console.log(
      `first index: ${ms(first!.start + first!.duration - enabledAt)} after the plugin is turned on, of which ${ms(first!.held)} hold the thread (${ms(first!.duration)} for the index)`,
    );

    for (let round = 0; round < ROUNDS / 2; round += 1) {
      await page.evaluate(() => app.commands.executeCommandById('kasten:rebuild-index'));
      await page.waitForTimeout(ROUND_MS);
    }
    await report(page, 'rebuild', 'kasten:rebuild');

    await repeat(page, (round) =>
      app.vault.modify(app.vault.getFileByPath(`Folder 1/Note ${round * 20 + 1}.md`)!, `Changed ${round}. [[Note 3]]`),
    );
    await report(page, 'a note modified');
    await repeat(page, async (round) => void (await app.vault.create(`Created ${round}.md`, '[[Note 1]] [[Note 2]]')));
    await report(page, 'a note created');
    await repeat(page, (round) =>
      app.fileManager.renameFile(app.vault.getFileByPath(`Created ${round}.md`)!, `Renamed ${round}.md`),
    );
    await report(page, 'a note renamed');
    await repeat(page, (round) =>
      app.fileManager.renameFile(
        app.vault.getFolderByPath(round === 0 ? 'Folder 2' : `Moved ${round - 1}`)!,
        `Moved ${round}`,
      ),
    );
    await report(page, 'a folder of 70 notes renamed');

    await page.evaluate(() => app.workspace.getLeaf('tab').openFile(app.vault.getFileByPath('Folder 3/Note 3.md')!));
    await page.waitForTimeout(ROUND_MS);
    await measured(page);
    await repeat(page, (round) =>
      app.vault.modify(app.vault.getFileByPath(`Folder 1/Note ${round * 20 + 1}.md`)!, `Behind ${round}. [[Note 3]]`),
    );
    await report(page, 'a note modified, the desk behind a note');
    await page.evaluate(() => app.workspace.detachLeavesOfType('markdown'));

    await openBoard(page);
    await repeat(page, (round) =>
      app.vault.modify(app.vault.getFileByPath(`Folder 1/Note ${round * 20 + 1}.md`)!, `Again ${round}. [[Note 3]]`),
    );
    await report(page, 'a note modified, a board open');
    await repeat(page, (round) =>
      app.vault.process(app.vault.getFileByPath(`Projects/Big/Task ${round}.md`)!, (text) =>
        text.replace(/status: .*/, `status: ${['In progress', 'Done', 'To do'][round % 3]}`),
      ),
    );
    await report(page, 'a task of the board modified');

    await openBoard(page, { peek: `Projects/Big/Task ${TASKS - 1}.md` });
    await page.locator('.kasten-host .note-prose').waitFor();
    await repeat(page, (round) =>
      app.vault.modify(app.vault.getFileByPath(`Folder 1/Note ${round * 20 + 1}.md`)!, `Then ${round}. [[Note 3]]`),
    );
    await report(page, 'a note modified, a panel open');

    await measureRegisters(page);
    await measureCorkboard(page);

    await page.reload();
    await page.waitForFunction(() => performance.getEntriesByName('kasten:rebuild').length > 0);
    const startup = await page.evaluate(() => performance.getEntriesByName('kasten:rebuild').at(-1)!.duration);
    console.log(`index when Obsidian starts with the plugin on: holds the thread ${ms(startup)}`);
  } finally {
    await obsidian.close();
  }
});

async function measureRegisters(page: Page): Promise<void> {
  await page.evaluate(() =>
    app.workspace
      .getLeavesOfType('kasten-desk')[0]!
      .setViewState({ type: 'kasten-desk', state: { page: 'registers' }, active: true }),
  );
  await page.locator('.kasten-host').getByRole('heading', { name: 'The registers' }).waitFor();
  await page.waitForTimeout(ROUND_MS);
  await measured(page);
  await repeat(page, (round) =>
    app.vault.modify(app.vault.getFileByPath(`Folder 1/Note ${round * 20 + 1}.md`)!, `Counted ${round}. [[Note 3]]`),
  );
  await report(page, 'a note modified, the registers open');
}

/** The whole vault on the corkboard: laid out piece by piece, then followed. */
async function measureCorkboard(page: Page): Promise<void> {
  const show = (centre: string, reach: object) =>
    page.evaluate(
      (state) =>
        app.workspace.getLeavesOfType('kasten-desk')[0]!.setViewState({ type: 'kasten-desk', state, active: true }),
      { page: 'corkboard', centre, ...reach },
    );
  const pane = page.locator('.kasten-host');
  await show('Folder 1/Note 1.md', { by: 'links', depth: 1 });
  await pane.getByRole('heading', { name: 'Note 1', exact: true }).waitFor();
  await page.waitForTimeout(ROUND_MS);
  await holds(page);

  const asked = Date.now();
  await show('Folder 1/Note 1.md', { by: 'folders', depth: 'all' });
  await pane.getByText('The whole vault').waitFor();
  const waited = Date.now() - asked;
  await page.waitForTimeout(ROUND_MS);
  console.log(
    `the whole vault pinned (${NOTES} notes): after ${ms(waited)}; longest holds ${await longestHolds(page)}`,
  );

  await show('Folder 3/Note 3.md', { by: 'folders', depth: 'all' });
  await pane.getByRole('heading', { name: 'Note 3', exact: true }).waitFor();
  await page.waitForTimeout(ROUND_MS);
  console.log(`the whole vault centred on another note: longest holds ${await longestHolds(page)}`);

  await measured(page);
  await repeat(page, (round) =>
    app.vault.process(app.vault.getFileByPath(`Folder 5/Note ${round * 20 + 5}.md`)!, (text) => `${text}\n${round}`),
  );
  await report(page, 'a note modified, the whole vault pinned');
  console.log(`its longest holds ${await longestHolds(page)}`);
  await repeat(page, (round) =>
    app.vault.process(app.vault.getFileByPath(`Folder 5/Note ${round * 20 + 5}.md`)!, (text) => `${text} [[Note 8]]`),
  );
  await report(page, 'a link added, the whole vault pinned');
  console.log(`its longest holds ${await longestHolds(page)}`);
}

async function openBoard(page: Page, panel: { peek?: string } = {}): Promise<void> {
  await page.evaluate(
    (state) =>
      app.workspace.getLeavesOfType('kasten-desk')[0]!.setViewState({ type: 'kasten-desk', state, active: true }),
    { page: 'project', name: 'Big', view: 'board', ...panel },
  );
  await page
    .locator('.kasten-host')
    .getByRole('article', { name: `Task ${TASKS - 1}`, exact: true })
    .waitFor();
  await page.waitForTimeout(ROUND_MS);
  await measured(page);
}

/** Runs the same edit on another note each round, each in a batch of its own. */
async function repeat(page: Page, edit: (round: number) => Promise<unknown>): Promise<void> {
  for (let round = 0; round < ROUNDS; round += 1) {
    await page.evaluate(edit, round);
    await page.waitForTimeout(ROUND_MS);
  }
}

interface Measure {
  name: string;
  start: number;
  duration: number;
  /** How long Obsidian answered nothing around it: the index, then the pane drawn again. */
  held: number;
  /** All the time it answered nothing from then on, in as many pieces: the browser's painting and collecting included. */
  heldInAll: number;
}

/** Collects the plugin's own measures, and beside them the gaps in a heartbeat, which show the thread held. */
async function observe(page: Page): Promise<void> {
  await page.evaluate((aftermath) => {
    const measures: Measure[] = [];
    const gaps: { start: number; end: number }[] = [];
    Object.assign(globalThis, { kastenMeasures: measures, kastenGaps: gaps });
    const heart = new MessageChannel();
    let lastBeat = performance.now();
    heart.port1.onmessage = () => {
      const now = performance.now();
      if (now - lastBeat > 1) gaps.push({ start: lastBeat, end: now });
      lastBeat = now;
      heart.port2.postMessage(null);
    };
    heart.port2.postMessage(null);
    new PerformanceObserver((list) => {
      for (const { name, startTime: start, duration } of list.getEntries()) {
        const gap = gaps.find((candidate) => candidate.start <= start && candidate.end >= start + duration);
        const measure = { name, start, duration, held: gap ? gap.end - gap.start : duration, heldInAll: 0 };
        measures.push(measure);
        window.setTimeout(() => {
          const own = gaps.filter(({ start: from, end }) => end >= start && from <= start + aftermath);
          measure.heldInAll = own.reduce((sum, { start: from, end }) => sum + end - from, 0);
        }, aftermath);
      }
    }).observe({ entryTypes: ['measure'] });
  }, AFTERMATH_MS);
}

/** The measures since the last call. */
function measured(page: Page): Promise<Measure[]> {
  return page.evaluate(() => (globalThis as unknown as { kastenMeasures: Measure[] }).kastenMeasures.splice(0));
}

/** How long Obsidian answered nothing, each time since the last call. */
function holds(page: Page): Promise<number[]> {
  return page.evaluate(() => {
    const { kastenGaps } = globalThis as unknown as { kastenGaps: { start: number; end: number }[] };
    return kastenGaps.splice(0).map(({ start, end }) => end - start);
  });
}

async function longestHolds(page: Page): Promise<string> {
  const longest = (await holds(page)).toSorted((first, second) => second - first).slice(0, 5);
  return longest.map(ms).join(', ');
}

async function report(page: Page, label: string, name = 'kasten:update'): Promise<void> {
  const measures = await measured(page);
  const spread = (what: string, of: string, key: 'duration' | 'held' | 'heldInAll') => {
    const unsorted = measures.filter((measure) => measure.name === of).map((measure) => measure[key]);
    const sorted = unsorted.toSorted((first, second) => first - second);
    if (sorted.length === 0) return [];
    return [`${what} median ${ms(sorted[Math.floor(sorted.length / 2)]!)}, longest ${ms(sorted.at(-1)!)}`];
  };
  const times = measures.filter((measure) => measure.name === name).length;
  const spreads = [
    ...spread('index', name, 'duration'),
    ...spread('desk', 'kasten:desk', 'duration'),
    ...spread('registers', 'kasten:registers', 'duration'),
    ...spread('corkboard', 'kasten:corkboard', 'duration'),
    ...spread('thread held', name, 'held'),
    ...spread('in all', name, 'heldInAll'),
  ];
  console.log(`${label} (${times}): ${spreads.join('; ')}`);
}

const ms = (duration: number) => `${duration.toFixed(1)} ms`;

/** The same notes on every run: a few paragraphs, a property, and links to other notes. Daily notes are on. */
function generateVault(folder: string): void {
  rmSync(folder, { recursive: true, force: true });
  mkdirSync(join(folder, '.obsidian'), { recursive: true });
  writeFileSync(join(folder, '.obsidian/daily-notes.json'), JSON.stringify({ folder: 'Journal' }));
  const words = 'index card drawer catalogue label paper shelf archive reader librarian'.split(' ');
  for (let note = 0; note < NOTES; note += 1) {
    const links = Array.from({ length: LINKS_PER_NOTE }, (_, link) => `[[Note ${(note * 31 + link * 197) % NOTES}]]`);
    const text = Array.from({ length: 250 }, (_, word) => words[(note * 7 + word * word) % words.length]).join(' ');
    if (note >= NOTES - TASKS) writeTask(folder, note - (NOTES - TASKS), `${text}\n\n${links.join(' ')}\n`);
    else
      writeIn(
        folder,
        `Folder ${note % FOLDERS}/Note ${note}.md`,
        `---\nstatus: kept\n---\n# Note ${note}\n\n${text}\n\n${links.join(' ')}\n`,
      );
  }
  writeIn(
    folder,
    'Projects/Big/Big.md',
    '---\ncolumns: [To do, In progress, Done]\ntemplate: "[[Own template]]"\n---\n',
  );
  writeIn(folder, 'Projects/Own template.md', '---\nowner: Ada\n---\n');
  writeIn(folder, 'Projects/Task template.md', '---\nstatus:\n---\n');
}

function writeTask(folder: string, task: number, body: string): void {
  const status = ['To do', 'In progress', 'Done'][task % 3];
  const parent = task % 5 === 0 ? [] : [`parent: "[[Task ${task - (task % 5)}]]"`];
  const properties = [`status: ${status}`, 'start: 2026-12-01', 'due: 2026-12-20', 'owner: Ada', ...parent];
  writeIn(folder, `Projects/Big/Task ${task}.md`, ['---', ...properties, '---', body].join('\n'));
}

function writeIn(folder: string, path: string, text: string): void {
  mkdirSync(dirname(join(folder, path)), { recursive: true });
  writeFileSync(join(folder, path), text);
}
