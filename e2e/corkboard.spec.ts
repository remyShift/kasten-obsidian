import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import {
  backToPane,
  CAPTURES,
  copyVault,
  installPlugin,
  openObsidian,
  restartOnceSaved,
  TEST_VAULT,
  type OpenedObsidian,
} from './testUtils/obsidian';

test.describe.configure({ mode: 'serial' });

/** Past the time a click waits for a second one. */
const CLICK_SETTLED_MS = 700;
/** Enough notes for the message to be seen while they are pinned. */
const CROWD = 1_200;

let obsidian: OpenedObsidian;
let page: Page;

test.beforeAll(async () => {
  obsidian = await openObsidian(copyVault(TEST_VAULT, 'corkboard'));
  ({ page } = obsidian);
  await page.setViewportSize({ width: 1600, height: 1000 });
  await installPlugin(obsidian);
  await command('kasten:open-desk');
  // Before the vault is read, a click on the tab of the corkboard cannot name its note.
  await page.locator('.kasten-host').getByText('MOST CITED').waitFor();
});

test.afterAll(async () => {
  await obsidian?.close();
});

/** What the pane draws, in Obsidian's main window or in one of its own. */
const drawnIn = (window: Page) => {
  const pane = window.locator('.kasten-host');
  const board = pane.getByRole('group', { name: /^Corkboard centered on/ });
  return {
    pane,
    board,
    centre: pane.getByRole('heading', { level: 1 }),
    card: (title: string) => board.getByRole('link', { name: new RegExp(`^${title},`) }),
    /** The part of the board in sight. */
    sight: async () => (await board.getAttribute('viewBox'))!.split(' ').map(Number),
  };
};
const main = () => drawnIn(page);
const command = (id: string) => page.evaluate((name) => app.commands.executeCommandById(name), id);
const openFile = () => page.evaluate(() => app.workspace.getActiveFile()?.path ?? null);
const tabStates = () =>
  page.evaluate(() => app.workspace.getLeavesOfType('kasten-desk').map((leaf) => leaf.getViewState().state));
/** As the command palette asks each command whether to list it. */
const isOffered = () =>
  page.evaluate(() => app.commands.commands['kasten:show-on-corkboard']!.checkCallback!(true) === true);
const on = (centre: string) => ({ page: 'corkboard', centre, by: 'links', depth: 1 });
const CATALOGUE = 'Knowledge/Card catalogue.md';
const MUNDANEUM = 'Knowledge/Mundaneum.md';

test('the tab opens the corkboard on the most cited note, as tall as the pane', async () => {
  const { pane, board, centre, card } = main();
  await pane.getByRole('link', { name: 'The corkboard' }).click();
  await expect(centre).toHaveText('Card catalogue');
  await expect(card('Mundaneum')).toBeVisible();
  await expect.poll(tabStates).toEqual([on(CATALOGUE)]);
  const leftBelow = await pane.locator('.kasten-scroll').evaluate((node) => node.scrollHeight - node.clientHeight);
  expect(leftBelow).toBe(0);
  expect((await board.boundingBox())!.height).toBeGreaterThan(600);
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: join(CAPTURES, 'corkboard.png') });
  await page.evaluate(() => app.changeTheme('obsidian'));
  await expect(pane.locator('.kasten-page')).toHaveCSS('background-color', 'rgb(40, 42, 54)');
  await page.screenshot({ path: join(CAPTURES, 'corkboard-dark.png') });
  await page.evaluate(() => app.changeTheme('moonstone'));
});

test('in a narrow pane what steers the board is above it, and its drawers under it', async () => {
  const { pane, board } = main();
  await page.evaluate(async () => {
    await app.workspace.getLeaf('split').openFile(app.vault.getFileByPath('Welcome.md')!);
  });
  const topOf = async (name: string) => (await pane.getByText(name).first().boundingBox())!.y;
  await expect.poll(async () => (await topOf('By folders')) < (await board.boundingBox())!.y).toBe(true);
  const { y, height } = (await board.boundingBox())!;
  expect(await topOf('Knowledge')).toBeGreaterThan(y + height);
  await page.screenshot({ path: join(CAPTURES, 'corkboard-narrow.png') });
  await page.evaluate(() => app.workspace.detachLeavesOfType('markdown'));
  await expect.poll(async () => (await topOf('By folders')) < (await board.boundingBox())!.y).toBe(false);
});

test('a click centres a card, and Back and Forward follow the walk', async () => {
  const { centre, card } = main();
  await card('Mundaneum').click();
  await expect(centre).toHaveText('Mundaneum');
  await card('Paul Otlet').click();
  await expect(centre).toHaveText('Paul Otlet');
  await command('app:go-back');
  await expect(centre).toHaveText('Mundaneum');
  await command('app:go-back');
  await expect(centre).toHaveText('Card catalogue');
  await command('app:go-forward');
  await expect(centre).toHaveText('Mundaneum');
  await command('app:go-back');
  await expect(centre).toHaveText('Card catalogue');
});

test('a double click opens the note in the tab, without centring it, and Back returns to the board', async () => {
  const { centre, card } = main();
  await card('Mundaneum').dblclick();
  await expect.poll(openFile).toBe(MUNDANEUM);
  await page.waitForTimeout(CLICK_SETTLED_MS);
  await backToPane(page);
  await expect(centre).toHaveText('Card catalogue');
  expect(await tabStates()).toEqual([on(CATALOGUE)]);
});

test('Cmd and a click, or the middle button, open the board of a card in a new tab', async () => {
  for (const options of [{ modifiers: ['ControlOrMeta' as const] }, { button: 'middle' as const }]) {
    await main().card('Mundaneum').click(options);
    await expect.poll(tabStates).toEqual([on(CATALOGUE), on(MUNDANEUM)]);
    await page.evaluate(() => app.workspace.getLeavesOfType('kasten-desk')[1]!.detach());
    await expect(main().centre).toHaveText('Card catalogue');
  }
  await page.waitForTimeout(CLICK_SETTLED_MS);
  expect(await tabStates()).toEqual([on(CATALOGUE)]);
});

test('the board is dragged, zoomed and moved by the keys, and a drag centres nothing', async () => {
  await steer(page);
  await page.waitForTimeout(CLICK_SETTLED_MS);
  expect(await tabStates()).toEqual([on(CATALOGUE)]);
});

test('the mode and the reach are in the tab, which opens again on them', async () => {
  const { pane, centre } = main();
  await pane.getByRole('link', { name: 'By folders' }).click();
  await expect(pane.getByText('The Knowledge folder')).toBeVisible();
  await pane.getByRole('link', { name: 'Whole vault' }).click();
  await expect(pane.getByText('The whole vault')).toBeVisible();
  const state = { ...on(CATALOGUE), by: 'folders', depth: 'all' };
  await expect.poll(tabStates).toEqual([state]);
  await page.screenshot({ path: join(CAPTURES, 'corkboard-vault.png') });
  await restartOnceSaved(obsidian, '"depth": "all"');
  await expect(centre).toHaveText('Card catalogue');
  await expect(pane.getByText('The whole vault')).toBeVisible();
  expect(await tabStates()).toEqual([state]);
});

test('the command shows the note in front, and is not there without one', async () => {
  expect(await isOffered()).toBe(false);
  await page.evaluate(() =>
    app.workspace.getLeaf('tab').openFile(app.vault.getFileByPath('Knowledge/Zettelkasten.md')!),
  );
  expect(await isOffered()).toBe(true);
  await command('kasten:show-on-corkboard');
  await expect(main().centre).toHaveText('Zettelkasten');
  await expect.poll(tabStates).toEqual([on('Knowledge/Zettelkasten.md')]);
  await page.evaluate(() => app.workspace.detachLeavesOfType('markdown'));
  await command('app:go-back');
  await expect(main().pane.getByText('The whole vault')).toBeVisible();
});

test('the board follows the vault, keeps its place in sight, and says when its note is gone', async () => {
  const { pane, centre, card, board, sight } = main();
  await page.evaluate(async () => void (await app.vault.create('Inbox.md', '[[Card catalogue]]')));
  await page.evaluate(() => app.workspace.getLeaf('tab').openFile(app.vault.getFileByPath('Inbox.md')!));
  await expect.poll(isOffered).toBe(true);
  await command('kasten:show-on-corkboard');
  await expect(centre).toHaveText('Inbox');
  await board.focus();
  await page.keyboard.press('+');
  const zoomed = await sight();
  await page.evaluate(() => app.vault.modify(app.vault.getFileByPath('Inbox.md')!, '[[Card catalogue]] [[Memex]]'));
  await expect(card('Memex')).toBeVisible();
  expect((await sight())[2]).toBeCloseTo(zoomed[2]!, 0);
  await page.evaluate(() => app.vault.delete(app.vault.getFileByPath('Inbox.md')!));
  await expect(pane.getByRole('alert')).toHaveText('This note is no longer in the vault.');
  await pane.getByRole('link', { name: 'See the most cited note' }).click();
  await expect(centre).toHaveText('Card catalogue');
  expect(existsSync(join(obsidian.vaultDir, 'Inbox.md'))).toBe(false);
});

test('a large board says it is being pinned over the last one, then stays while it changes', async () => {
  const { pane, centre, board, sight } = main();
  const crowd = join(obsidian.vaultDir, 'Crowd');
  mkdirSync(crowd);
  for (let note = 0; note < CROWD; note += 1) {
    writeFileSync(join(crowd, `Pin ${note}.md`), `[[Pin ${Math.floor(note / 8)}]] [[Pin ${(note * 7) % CROWD}]]`);
  }
  // The index hears of the last notes a little later than Obsidian: the plate counts those it holds.
  await expect
    .poll(async () => cardsFiled(await pane.locator('.kasten-page').innerText()), { timeout: 30_000 })
    .toBeGreaterThan(CROWD);
  const pinning = pane.getByRole('status').filter({ hasText: 'Pinning' });
  const state = { page: 'corkboard', centre: 'Crowd/Pin 0.md', by: 'folders', depth: 1 };
  await page.evaluate(
    (crowded) => app.workspace.getLeavesOfType('kasten-desk')[0]!.setViewState({ type: 'kasten-desk', state: crowded }),
    state,
  );
  await expect(pinning).toHaveText(`Pinning ${CROWD.toLocaleString('en')} cards…`);
  await expect(centre).toHaveText('Card catalogue');
  await expect(pinning).toHaveCSS('opacity', '1');
  await page.screenshot({ path: join(CAPTURES, 'corkboard-pinning.png') });
  await expect(centre).toHaveText('Pin 0');
  await expect(pinning).toHaveCount(0);
  await page.screenshot({ path: join(CAPTURES, 'corkboard-large.png') });

  await board.focus();
  await page.keyboard.press('+');
  const [left, top, width] = await sight();
  const strings = await board.innerHTML();
  await page.evaluate(() => app.vault.modify(app.vault.getFileByPath('Crowd/Pin 900.md')!, 'No link any more.'));
  await expect.poll(() => board.innerHTML()).not.toBe(strings);
  expect((await sight()).slice(0, 3)).toEqual([left, top, width]);
  await command('app:go-back');
  await expect(centre).toHaveText('Card catalogue');
});

test('the board works the same in a window of its own', async () => {
  const opened = page.context().waitForEvent('page');
  await page.evaluate(() => {
    app.workspace.detachLeavesOfType('markdown');
    app.workspace.moveLeafToPopout(app.workspace.getLeavesOfType('kasten-desk')[0]!);
  });
  const popout = await opened;
  const { centre, card, board } = drawnIn(popout);
  await expect(card('Mundaneum')).toBeVisible();
  // A window of its own opens at one size or another, and can still be taking it: the board would be fitted again.
  // No box yet is neither tall nor low.
  const height = async () => (await board.boundingBox())?.height ?? NaN;
  await popout.setViewportSize({ width: 1300, height: 900 });
  await expect.poll(height).toBeGreaterThan(500);
  await steer(popout);
  await popout.setViewportSize({ width: 1300, height: 600 });
  await expect.poll(height).toBeLessThan(400);
  await fillsItsFrame(popout);
  await card('Mundaneum').click();
  await expect(centre).toHaveText('Mundaneum');
  const closed = popout.waitForEvent('close');
  await page.evaluate(() => app.workspace.detachLeavesOfType('kasten-desk'));
  await closed;
});

test('nothing was logged as an error', () => {
  expect(obsidian.errors).toEqual([]);
});

const cardsFiled = (text: string) => Number(/([\d,]+) cards, filed/.exec(text)?.[1]?.replace(',', '') ?? 0);

/**
 * The board is measured a moment after it is drawn, and each time its window is resized. In a window that has just
 * opened, it can have no box yet.
 */
async function fillsItsFrame(window: Page): Promise<void> {
  const { board, sight } = drawnIn(window);
  await expect
    .poll(async () => {
      const [, , width = 0, height = 0] = await sight();
      const frame = await board.boundingBox();
      return frame ? width / height / (frame.width / frame.height) : 0;
    })
    .toBeCloseTo(1, 1);
}

/** Each way to move the board, from a board fitted to the pane and back to it. */
async function steer(window: Page): Promise<void> {
  const { pane, board, sight } = drawnIn(window);
  await fillsItsFrame(window);
  const fitted = await sight();
  const { x, y, width, height } = (await board.boundingBox())!;
  const moved = async () => (await sight()).join(' ') !== fitted.join(' ');
  const fit = async () => {
    await window.keyboard.press('0');
    await expect.poll(sight).toEqual(fitted);
  };
  await board.focus();
  for (const key of ['+', '-']) {
    await window.keyboard.press(key);
    if (key === '+') await expect.poll(async () => (await sight())[2]).toBeLessThan(fitted[2]!);
  }
  await window.keyboard.press('+');
  await window.keyboard.press('ArrowRight');
  await expect.poll(async () => (await sight())[0]).toBeGreaterThan(fitted[0]!);
  await fit();

  await window.mouse.move(x + width / 2, y + height / 2);
  await window.mouse.wheel(0, -300);
  await expect.poll(async () => (await sight())[2]).toBeLessThan(fitted[2]!);
  const zoomed = await sight();
  await window.mouse.down();
  await window.mouse.move(x + width / 2 - 120, y + height / 2 - 60, { steps: 5 });
  await window.mouse.up();
  await expect.poll(async () => (await sight())[0]).toBeGreaterThan(zoomed[0]!);
  await pane.getByRole('button', { name: 'See the whole board' }).click();
  await expect.poll(moved).toBe(false);
}
