import { createHash } from 'node:crypto';
import { chmodSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { CAPTURES, copyVault, installPlugin, openObsidian, TEST_VAULT, type OpenedObsidian } from './obsidian';

test.describe.configure({ mode: 'serial' });

let obsidian: OpenedObsidian;
let page: Page;
let obsidianStylesBefore: Record<string, string>;
let vaultBefore: Record<string, string>;

test.beforeAll(async () => {
  const vaultDir = copyVault(TEST_VAULT, 'vault');
  vaultBefore = notesOf(vaultDir);
  obsidian = await openObsidian(vaultDir);
  ({ page } = obsidian);
  obsidianStylesBefore = await page.evaluate(obsidianStyles);
  await installPlugin(obsidian);
  await page.evaluate(() => app.commands.executeCommandById('kasten:open-desk'));
});

test.afterAll(async () => {
  await obsidian?.close();
});

// Playwright's locators look inside open shadow roots.
const pane = () => page.locator('.kasten-host');
const recent = () => pane().getByRole('region', { name: 'Last changed notes' }).getByRole('listitem');
const drawers = () => pane().getByRole('region', { name: 'Drawers' }).getByRole('listitem');

test('the pane shows the vault, without the templates', async () => {
  await expect(pane().getByText('8 notes')).toBeVisible();
  await expect(drawers()).toHaveText(['Knowledge3', 'Journal2', 'Projects2']);
  await expect(recent()).toHaveCount(5);
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: join(CAPTURES, 'light.png') });
});

test('reading the vault wrote nothing into it', async () => {
  await page.evaluate(() => app.commands.executeCommandById('kasten:rebuild-index'));
  await page.waitForTimeout(1_000);
  expect(notesOf(obsidian.vaultDir)).toEqual(vaultBefore);
});

test("the pane has Kasten's style, and Obsidian keeps its own", async () => {
  const drawn = await pane()
    .locator('.kasten-page')
    .evaluate((element) => {
      const { backgroundColor, fontFamily, color } = getComputedStyle(element);
      return { backgroundColor, color, fontFamily };
    });
  expect(drawn.backgroundColor).toBe('rgb(230, 223, 209)');
  expect(drawn.color).toBe('rgb(29, 26, 22)');
  expect(drawn.fontFamily).toContain('Kasten Courier Prime');
  const loaded = await page.evaluate(() =>
    [...document.fonts].filter(({ status }) => status === 'loaded').map(({ family }) => family.replaceAll('"', '')),
  );
  expect(loaded).toEqual(expect.arrayContaining(['Kasten Courier Prime', 'Kasten Space Grotesk']));
  expect(await page.evaluate(obsidianStyles)).toEqual(obsidianStylesBefore);
});

test("the pane follows Obsidian's theme", async () => {
  const desk = () => pane().locator('.kasten-page');
  await page.evaluate(() => app.changeTheme('obsidian'));
  await expect(desk()).toHaveCSS('background-color', 'rgb(40, 42, 54)');
  await page.screenshot({ path: join(CAPTURES, 'dark.png') });
  await page.evaluate(() => app.changeTheme('moonstone'));
  await expect(desk()).toHaveCSS('background-color', 'rgb(230, 223, 209)');
});

test('the pane follows its own width, not the window', async () => {
  const cards = pane().locator('section');
  const onOneRow = async () => {
    const [first, second] = await cards.evaluateAll((elements) =>
      elements.map((element) => element.getBoundingClientRect().top),
    );
    return first === second;
  };
  await page.setViewportSize({ width: 1600, height: 1000 });
  await expect.poll(onOneRow).toBe(true);
  await page.screenshot({ path: join(CAPTURES, 'wide.png') });
  await page.evaluate(async () => {
    await app.workspace.getLeaf('split').openFile(app.vault.getFileByPath('Welcome.md')!);
  });
  await expect.poll(onOneRow).toBe(false);
  await page.screenshot({ path: join(CAPTURES, 'narrow.png') });
});

test('a note created, modified, renamed then deleted in Obsidian reaches the pane', async () => {
  await page.evaluate(async () => void (await app.vault.create('Inbox.md', 'A thought.')));
  await expect(pane().getByText('9 notes')).toBeVisible();
  await expect(recent().first()).toHaveText('Inbox');

  await page.evaluate(() => app.vault.modify(app.vault.getFileByPath('Knowledge/Zettelkasten.md')!, 'Changed.'));
  await expect(recent().first()).toHaveText('Zettelkasten');

  await page.evaluate(() => app.fileManager.renameFile(app.vault.getFileByPath('Inbox.md')!, 'Journal/Thought.md'));
  await expect(recent().nth(1)).toHaveText('Thought');
  await expect(drawers()).toHaveText(['Journal3', 'Knowledge3', 'Projects2']);

  await page.evaluate(() => app.vault.delete(app.vault.getFileByPath('Journal/Thought.md')!));
  await expect(pane().getByText('8 notes')).toBeVisible();
});

test('a note written by another program reaches the pane', async () => {
  writeFileSync(join(obsidian.vaultDir, 'From outside.md'), 'Written by a script.');
  await expect(recent().first()).toHaveText('From outside');
  await page.evaluate(() => app.vault.delete(app.vault.getFileByPath('From outside.md')!));
  await expect(pane().getByText('8 notes')).toBeVisible();
});

test('a folder renamed then deleted is one update each', async () => {
  const updates = await countUpdates(page);
  await page.evaluate(() => app.fileManager.renameFile(app.vault.getFolderByPath('Journal')!, 'Diary'));
  await expect(drawers()).toHaveText(['Knowledge3', 'Diary2', 'Projects2']);
  expect(await updates()).toBe(1);
  await page.evaluate(() => app.vault.delete(app.vault.getFolderByPath('Diary')!, true));
  await expect(drawers()).toHaveText(['Knowledge3', 'Projects2']);
  await expect(pane().getByText('6 notes')).toBeVisible();
  expect(await updates()).toBe(2);
});

test('an update that fails leaves the last index shown and says so, and a rebuild catches up', async () => {
  const unreadable = join(obsidian.vaultDir, 'Locked.md');
  writeFileSync(unreadable, 'Nobody reads this.', { mode: 0o000 });
  const alert = pane().getByRole('alert');
  await expect(alert).toContainText('no longer follows the vault');
  await expect(pane().getByText('6 notes')).toBeVisible();
  await page.screenshot({ path: join(CAPTURES, 'outdated.png') });
  chmodSync(unreadable, 0o644);
  await alert.getByRole('button', { name: 'Read the whole vault again' }).click();
  await expect(alert).toHaveCount(0);
  await expect(pane().getByText('7 notes')).toBeVisible();
});

test('the pane keeps its style in a window of its own', async () => {
  const opened = page.context().waitForEvent('page');
  await page.evaluate(() => {
    const [leaf] = app.workspace.getLeavesOfType('kasten-desk');
    if (leaf) app.workspace.moveLeafToPopout(leaf);
  });
  const popout = await opened;
  const desk = popout.locator('.kasten-host .kasten-page');
  await expect(desk).toHaveCSS('background-color', 'rgb(230, 223, 209)');
  await expect(popout.locator('.kasten-host').getByText('7 notes')).toBeVisible();
  const closed = popout.waitForEvent('close');
  await page.evaluate(() => app.workspace.detachLeavesOfType('kasten-desk'));
  await closed;
});

test('the plugin can be turned off with its pane open, and on again', async () => {
  await page.evaluate(() => app.commands.executeCommandById('kasten:open-desk'));
  await expect(pane().getByText('7 notes')).toBeVisible();
  await page.evaluate(() => app.plugins.disablePluginAndSave('kasten'));
  await expect(pane()).toHaveCount(0);
  await page.evaluate(async () => void (await app.vault.create('While off.md', '')));
  await page.evaluate(() => app.plugins.enablePluginAndSave('kasten'));
  await page.evaluate(() => app.commands.executeCommandById('kasten:open-desk'));
  await expect(pane().getByText('8 notes')).toBeVisible();
});

test('nothing was logged as an error, but the note that could not be read', () => {
  expect(obsidian.errors.filter((error) => !error.includes('Locked.md'))).toEqual([]);
});

/** Every file of the vault but Obsidian's own, which it writes as its windows move. */
function notesOf(vaultDir: string): Record<string, string> {
  const files = readdirSync(vaultDir, { recursive: true, withFileTypes: true }).filter((entry) => entry.isFile());
  const paths = files.map((entry) => join(entry.parentPath, entry.name)).filter((path) => !path.includes('.obsidian'));
  return Object.fromEntries(paths.map((path) => [path, createHash('sha1').update(readFileSync(path)).digest('hex')]));
}

async function countUpdates(window: Page): Promise<() => Promise<number>> {
  await window.evaluate(() => {
    Object.assign(globalThis, { kastenUpdates: 0 });
    new PerformanceObserver((list) => {
      const counter = globalThis as unknown as { kastenUpdates: number };
      counter.kastenUpdates += list.getEntriesByName('kasten:update').length;
    }).observe({ entryTypes: ['measure'] });
  });
  return () => window.evaluate(() => (globalThis as unknown as { kastenUpdates: number }).kastenUpdates);
}

function obsidianStyles(): Record<string, string> {
  const selectors = ['body', '.workspace-ribbon', '.nav-files-container', '.nav-file-title', '.workspace-tab-header'];
  const names = ['fontFamily', 'fontSize', 'color', 'backgroundColor', 'padding', 'lineHeight', 'boxSizing'] as const;
  const styles: Record<string, string> = {};
  for (const selector of selectors) {
    const element = document.querySelector(selector);
    if (!element) continue;
    const computed = getComputedStyle(element);
    for (const name of names) styles[`${selector} ${name}`] = computed[name];
  }
  return styles;
}
