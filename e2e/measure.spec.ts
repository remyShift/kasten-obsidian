import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { test, type Page } from '@playwright/test';
import { dateVault } from './testUtils/dated-vault';
import { copyVault, installPlugin, openObsidian } from './testUtils/obsidian';

/** How long the index and the desk hold Obsidian's only thread, on a generated vault. Prints figures, checks none. */

const NOTES = 1_400;
const LINKS_PER_NOTE = 7;
const FOLDERS = 20;
const ROUNDS = 20;
/** Past the delay events wait for (`BATCH_DELAY_MS`), and the work they start. */
const ROUND_MS = 900;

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

    await page.reload();
    await page.waitForFunction(() => performance.getEntriesByName('kasten:rebuild').length > 0);
    const startup = await page.evaluate(() => performance.getEntriesByName('kasten:rebuild').at(-1)!.duration);
    console.log(`index when Obsidian starts with the plugin on: holds the thread ${ms(startup)}`);
  } finally {
    await obsidian.close();
  }
});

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
}

/** Collects the plugin's own measures, and beside them the gaps in a heartbeat, which show the thread held. */
async function observe(page: Page): Promise<void> {
  await page.evaluate(() => {
    const measures: Measure[] = [];
    const gaps: { start: number; end: number }[] = [];
    Object.assign(globalThis, { kastenMeasures: measures });
    const heart = new MessageChannel();
    let lastBeat = performance.now();
    heart.port1.onmessage = () => {
      const now = performance.now();
      if (now - lastBeat > 2) gaps.push({ start: lastBeat, end: now });
      lastBeat = now;
      heart.port2.postMessage(null);
    };
    heart.port2.postMessage(null);
    new PerformanceObserver((list) => {
      for (const { name, startTime: start, duration } of list.getEntries()) {
        const gap = gaps.find((candidate) => candidate.start <= start && candidate.end >= start + duration);
        measures.push({ name, start, duration, held: gap ? gap.end - gap.start : duration });
      }
      gaps.length = 0;
    }).observe({ entryTypes: ['measure'] });
  });
}

/** The measures since the last call. */
function measured(page: Page): Promise<Measure[]> {
  return page.evaluate(() => (globalThis as unknown as { kastenMeasures: Measure[] }).kastenMeasures.splice(0));
}

async function report(page: Page, label: string, name = 'kasten:update'): Promise<void> {
  const measures = await measured(page);
  const spread = (of: string, key: 'duration' | 'held') => {
    const unsorted = measures.filter((measure) => measure.name === of).map((measure) => measure[key]);
    const sorted = unsorted.toSorted((first, second) => first - second);
    return `median ${ms(sorted[Math.floor(sorted.length / 2)] ?? NaN)}, longest ${ms(sorted.at(-1) ?? NaN)}`;
  };
  const times = measures.filter((measure) => measure.name === name).length;
  console.log(
    `${label} (${times}): index ${spread(name, 'duration')}; desk ${spread('kasten:desk', 'duration')}; ` +
      `thread held ${spread(name, 'held')}`,
  );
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
    const path = join(folder, `Folder ${note % FOLDERS}`, `Note ${note}.md`);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, `---\nstatus: kept\n---\n# Note ${note}\n\n${text}\n\n${links.join(' ')}\n`);
  }
}
