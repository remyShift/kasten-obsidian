import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { dayName } from './testUtils/dated-vault';
import {
  backToPane,
  CAPTURES,
  copyVault,
  installPlugin,
  openObsidian,
  TEST_VAULT,
  type OpenedObsidian,
} from './testUtils/obsidian';
import {
  addIllustratedTask,
  addProject,
  DRAWING,
  EMBEDDING,
  ILLUSTRATED,
  ILLUSTRATED_TEXT,
  ODD_TASK,
  PROJECT,
  taskPath,
} from './testUtils/project-vault';

test.describe.configure({ mode: 'serial' });

let obsidian: OpenedObsidian;
let page: Page;
const TODAY = new Date();
const WIDE = { width: 1600, height: 1000 };

test.beforeAll(async () => {
  const vaultDir = copyVault(TEST_VAULT, 'panel');
  addProject(vaultDir, TODAY);
  addIllustratedTask(vaultDir);
  // What is deleted stays in this copy: nothing goes to the trash of the machine.
  writeFileSync(join(vaultDir, '.obsidian/app.json'), JSON.stringify({ trashOption: 'local' }));
  obsidian = await openObsidian(vaultDir);
  ({ page } = obsidian);
  await page.setViewportSize(WIDE);
  await installPlugin(obsidian);
  await page.evaluate(() => app.commands.executeCommandById('kasten:open-projects'));
  await page
    .locator('.kasten-host main')
    .getByRole('link', { name: new RegExp(`^${PROJECT}`) })
    .click();
});

test.afterAll(async () => {
  await obsidian?.close();
});

/** What the pane draws, in Obsidian's main window or in one of its own. */
const drawnIn = (window: Page) => {
  const pane = window.locator('.kasten-host');
  return {
    pane,
    panel: pane.getByRole('complementary'),
    board: pane.getByRole('group', { name: `Board of the ${PROJECT} project` }),
    column: (name: string) => pane.getByRole('region', { name: new RegExp(`^${name},`) }),
    card: (title: string) => pane.getByRole('article', { name: title, exact: true }),
    status: pane.getByRole('complementary').getByRole('combobox', { name: 'Status' }),
  };
};
const main = () => drawnIn(page);
const inVault = (path: string) => readFileSync(join(obsidian.vaultDir, path), 'utf8');
const onDisk = (title: string) => inVault(taskPath(title));
const openFile = () => page.evaluate(() => app.workspace.getActiveFile()?.path ?? null);
const goBack = () => page.evaluate(() => void app.commands.executeCommandById('app:go-back'));
const openCard = async (title: string, window = page) => {
  await drawnIn(window)
    .pane.getByRole('link', { name: `Details of ${title}` })
    .click();
  await expect(drawnIn(window).panel.getByRole('heading', { name: title })).toBeVisible();
};
const closePanel = (window = page) => drawnIn(window).panel.getByRole('link', { name: 'Close the panel' }).click();
/** Obsidian's own windows over the page, in whichever of its windows they opened. */
const modals = () =>
  obsidian.page
    .context()
    .pages()
    .map((window) => window.locator('.modal'));
async function modal(): Promise<Locator> {
  await expect.poll(async () => (await Promise.all(modals().map((one) => one.count()))).join('')).toContain('1');
  for (const one of modals()) if (await one.count()) return one;
  throw new Error('No window of Obsidian is open');
}

test('a card opens its panel beside the board, which Back and the cross close', async () => {
  const { panel, board } = main();
  await openCard(ILLUSTRATED);
  await expect(board).toBeVisible();
  await goBack();
  await expect(panel).toHaveCount(0);
  await expect(board).toBeVisible();
  await openCard(ILLUSTRATED);
  await closePanel();
  await expect(panel).toHaveCount(0);
});

test('a bar of the timeline opens it too', async () => {
  const { pane, panel } = main();
  await pane.getByRole('link', { name: 'Timeline' }).click();
  await pane.getByRole('link', { name: /^Ask the lenders/ }).click();
  await expect(panel.getByRole('heading', { name: 'Ask the lenders' })).toBeVisible();
  await expect(pane.getByRole('region', { name: `Timeline of the ${PROJECT} project` })).toBeVisible();
  await closePanel();
  await expect(panel).toHaveCount(0);
  await pane.getByRole('link', { name: 'Board', exact: true }).click();
  await expect(main().board).toBeVisible();
});

test('the text of a note is drawn in the style of the site, formulas included', async () => {
  const { panel, pane } = main();
  await openCard(ILLUSTRATED);
  const text = panel.locator('.note-prose').first();
  await expect(text.getByRole('link', { name: 'Card catalogue' }).first()).toBeVisible();
  await expect(text.getByText('Three tables along the')).toBeVisible();
  for (const box of await text.getByRole('checkbox').all()) await expect(box).toBeEnabled();
  await expect(text.getByText('12.5')).toHaveCSS('text-align', 'right');
  await expect(text.getByText('Measure the wall')).toHaveCSS('text-decoration-line', 'line-through');
  await expect(text.getByRole('link', { name: 'Card catalogue' }).first()).toHaveCSS('border-bottom-style', 'solid');
  await expect(text.getByText('A note never written')).toHaveCSS('border-bottom-style', 'dashed');
  await expect(text.locator('.math mjx-container')).toBeVisible();
  // Without MathJax's own rules, a fraction reads as two numbers side by side.
  const fraction = text.locator('mjx-mfrac');
  await expect(fraction).toBeVisible();
  const [over, under] = await fraction.evaluate((node) =>
    ['mjx-num', 'mjx-den'].map((part) => node.querySelector(part)!.getBoundingClientRect().top),
  );
  expect(under! - over!).toBeGreaterThan(5);
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: join(CAPTURES, 'panel.png') });
  await panel.evaluate((node) => node.scrollTo(0, node.scrollHeight));
  await page.screenshot({ path: join(CAPTURES, 'panel-text.png') });
  await page.evaluate(() => app.changeTheme('obsidian'));
  await expect(pane.locator('.kasten-page')).toHaveCSS('background-color', 'rgb(40, 42, 54)');
  await page.screenshot({ path: join(CAPTURES, 'panel-text-dark.png') });
  await panel.evaluate((node) => node.scrollTo(0, 0));
  await page.screenshot({ path: join(CAPTURES, 'panel-dark.png') });
  await page.evaluate(() => app.changeTheme('moonstone'));
  expect(onDisk(ILLUSTRATED)).toContain(ILLUSTRATED_TEXT);
});

test('an embedded note has the rules of its formulas, and links that start from its own folder', async () => {
  const { panel } = main();
  await openCard(EMBEDDING);
  const signs = panel.locator('mjx-container mjx-c');
  await expect(signs.first()).toBeVisible();
  // Each sign has a rule of its own, whose padding is its width: without it, the signs run into each other.
  const widths = () =>
    signs.evaluateAll((all) =>
      all.map((sign) => {
        const { paddingLeft, paddingRight } = getComputedStyle(sign);
        return parseFloat(paddingLeft) + parseFloat(paddingRight) > 0;
      }),
    );
  await expect.poll(widths).toEqual([true, true]);
  await page.screenshot({ path: join(CAPTURES, 'panel-embedded.png') });
  await panel.getByRole('link', { name: 'thick' }).click();
  await expect.poll(openFile).toBe('Ideas/Frames/Thickness.md');
  await backToPane(page);
  await panel.getByRole('link', { name: DRAWING }).click();
  await expect.poll(openFile).toBe(`Ideas/Frames/${DRAWING}`.normalize('NFC'));
  await backToPane(page);
  await openCard(ILLUSTRATED);
});

test('the panel is as tall as the pane and scrolls by itself', async () => {
  const { panel, pane } = main();
  const [inPanel, inPane] = [(await panel.boundingBox())!, (await pane.boundingBox())!];
  expect(inPanel.height).toBeLessThanOrEqual(inPane.height - 32);
  expect(await panel.evaluate((node) => node.scrollHeight > node.clientHeight)).toBe(true);
});

test('a link of the text opens its note, and one to a missing note creates nothing', async () => {
  const text = main().panel.locator('.note-prose').first();
  const notes = () => page.evaluate(() => app.vault.getFiles().length);
  const before = await notes();
  await text.getByText('A note never written').click();
  await text.getByText('#frames').click();
  await page.waitForTimeout(500);
  expect(await notes()).toBe(before);
  expect(await page.evaluate(() => app.workspace.getLeavesOfType('kasten-desk').length)).toBe(1);
  await expect(main().panel).toBeVisible();

  await text.getByRole('link', { name: 'the lenders' }).click();
  await expect.poll(openFile).toBe(taskPath('Ask the lenders'));
  await backToPane(page);
  await expect(main().panel.getByRole('heading', { name: ILLUSTRATED })).toBeVisible();
  const embedded = text.locator('.markdown-embed').getByRole('link', { name: 'Card catalogue' });
  await embedded.click();
  await expect.poll(openFile).toBe('Knowledge/Card catalogue.md');
  await backToPane(page);
  // Its name is its address, which Obsidian writes as its label.
  const external = text.getByText('the site');
  await expect(external).toHaveAttribute('href', 'https://example.com/frames');
  await expect(external).toHaveAttribute('target', '_blank');
});

test('the note itself opens in the tab, and Back returns to the board with its panel', async () => {
  await main()
    .panel.getByRole('link', { name: /^Open the card/ })
    .click();
  await expect.poll(openFile).toBe(taskPath(ILLUSTRATED));
  await backToPane(page);
  await expect(main().panel.getByRole('heading', { name: ILLUSTRATED })).toBeVisible();
  await expect(main().board).toBeVisible();
});

test('a note of the project opens in the panel too', async () => {
  const { pane, panel } = main();
  await pane.getByText('Notes (2)').click();
  await pane.getByRole('link', { name: 'Room plan' }).click();
  await expect(panel.getByRole('heading', { name: 'Room plan' })).toBeVisible();
  await expect(panel.getByText('Three tables along the')).toBeVisible();
  await expect(panel.getByRole('button', { name: 'Edit the content' })).toBeVisible();
  await pane.getByText('Notes (2)').click();
});

test('a status saved writes its lines and not another byte, and the card follows', async () => {
  const { panel, status, column } = main();
  await openCard('Print the labels');
  await status.selectOption('In progress');
  await panel.getByRole('button', { name: 'Save' }).click();
  await expect(column('In progress').getByRole('article', { name: 'Print the labels' })).toBeVisible();
  expect(onDisk('Print the labels')).toBe(
    ODD_TASK.replace('status: To do\r\ndue', 'status: In progress\r\ndue').replace(
      '- 2026-12-01 To do\r\n',
      `- 2026-12-01 To do\r\n- ${dayName(TODAY)} In progress\r\n`,
    ),
  );
  await expect(panel.getByRole('alert')).toHaveCount(0);
});

test('properties changed meanwhile are not written over, and the panel shows them', async () => {
  const { panel, status } = main();
  await status.selectOption('Done');
  await page.evaluate(async (path) => {
    await app.vault.process(app.vault.getFileByPath(path)!, (text) => text.replace('status: In', 'status: Not in'));
  }, taskPath('Print the labels'));
  const changed = onDisk('Print the labels');
  await panel.getByRole('button', { name: 'Save' }).click();
  await expect(panel.getByRole('alert')).toContainText('changed in Obsidian meanwhile');
  await expect(status).toHaveValue('Not in progress');
  expect(onDisk('Print the labels')).toBe(changed);
});

test('Cmd+S saves from a field of the panel, and Escape closes it from outside one', async () => {
  await useKeys(page, 'Paint the sign');
});

test('a sub-task added from the panel names its parent', async () => {
  const { panel, card } = main();
  await openCard('Paint the sign');
  await panel.getByRole('button', { name: '+ sub-task' }).click();
  await page.keyboard.type('Buy the brushes');
  await page.keyboard.press('Enter');
  await expect(card('Buy the brushes')).toBeVisible();
  expect(onDisk('Tasks/Buy the brushes')).toContain(`parent: "[[${taskPath('Paint the sign').replace('.md', '')}`);
});

test('changes not saved yet are asked about before a link, the ribbon or a command drops them', async () => {
  const { panel, status, pane, board } = main();
  await status.selectOption('Done');
  const leaveBy = async (way: () => Promise<unknown>, answer: 'Keep editing' | 'Drop them') => {
    await way();
    const question = await modal();
    await expect(question).toContainText("aren't saved");
    if (answer === 'Drop them') await page.screenshot({ path: join(CAPTURES, 'panel-unsaved.png') });
    await question.getByRole('button', { name: answer }).click();
    await expect(question).toHaveCount(0);
  };
  const ways = [
    () => pane.getByRole('link', { name: 'Timeline' }).click(),
    () => pane.getByRole('link', { name: `Details of ${ILLUSTRATED}` }).click(),
    () => pane.getByRole('link', { name: 'The desk' }).click(),
    () => panel.getByRole('link', { name: /^Open the card/ }).click(),
    () => closePanel(),
    () => page.getByLabel('Open the home page').first().click(),
    () => page.evaluate(() => void app.commands.executeCommandById('kasten:open-projects')),
  ];
  for (const way of ways) {
    await leaveBy(way, 'Keep editing');
    await expect(panel.getByRole('heading', { name: 'Paint the sign' })).toBeVisible();
    await expect(status).toHaveValue('Done');
  }
  await pane.getByRole('link', { name: 'Details of Paint the sign' }).click();
  await page.waitForTimeout(300);
  await expect(page.locator('.modal')).toHaveCount(0);
  await leaveBy(closePanel, 'Drop them');
  await expect(panel).toHaveCount(0);
  await expect(board).toBeVisible();
  expect(onDisk('Paint the sign')).toContain('status: In progress');
});

test('the settings open without a question, since nothing is left', async () => {
  const { panel, status, pane } = main();
  await openCard('Paint the sign');
  await status.selectOption('Done');
  const opened = page.context().waitForEvent('page');
  await pane.getByRole('link', { name: 'change' }).click();
  await (await opened).close();
  await expect(page.locator('.modal')).toHaveCount(0);
  await expect(status).toHaveValue('Done');
  await status.selectOption('In progress');
  await closePanel();
  await expect(panel).toHaveCount(0);
});

test("a task is deleted once Obsidian's question is answered, where its settings say, unless it has sub-tasks", async () => {
  const { panel, card } = main();
  const remove = () => panel.getByRole('button', { name: 'Delete the task' }).click();
  await openCard('Ask the lenders');
  await remove();
  await expect(panel.getByRole('alert')).toContainText('still has sub-tasks');

  await openCard('Pick the room');
  await remove();
  const question = await modal();
  await page.screenshot({ path: join(CAPTURES, 'panel-delete.png') });
  await question.getByRole('button', { name: 'Cancel' }).click();
  await expect(question).toHaveCount(0);
  await expect(panel.getByRole('button', { name: 'Delete the task' })).toBeEnabled();
  expect(onDisk('Pick the room')).toContain('status: Done');

  await remove();
  await (await modal()).getByRole('button', { name: /^Delete/ }).click();
  await expect(panel).toHaveCount(0);
  await expect(card('Pick the room')).toHaveCount(0);
  expect(existsSync(join(obsidian.vaultDir, taskPath('Pick the room')))).toBe(false);
  expect(existsSync(join(obsidian.vaultDir, '.trash/Pick the room.md'))).toBe(true);
});

test('in a narrow pane, the panel takes the place of the board', async () => {
  const { panel, board } = main();
  await openCard(ILLUSTRATED);
  await page.setViewportSize({ width: 1180, height: 900 });
  await expect(board).toBeHidden();
  await expect(panel.getByText('Two sizes')).toBeVisible();
  await page.screenshot({ path: join(CAPTURES, 'panel-narrow.png') });
  await closePanel();
  await expect(board).toBeVisible();
  await page.setViewportSize(WIDE);
});

test('in a window of its own, the panel has its keys, its questions and its formulas', async () => {
  await openCard(ILLUSTRATED);
  const opened = page.context().waitForEvent('page');
  await page.evaluate(() => {
    const [leaf] = app.workspace.getLeavesOfType('kasten-desk');
    if (leaf) app.workspace.moveLeafToPopout(leaf);
  });
  const popout = await opened;
  await popout.setViewportSize({ width: 1300, height: 900 });
  // Obsidian opens its questions in the last window to be told it has the focus. Playwright makes every window believe it
  // has it, so none is told: a click by hand does.
  await popout.evaluate(() => void window.dispatchEvent(new Event('focus')));
  const { panel, status, card } = drawnIn(popout);
  await panel.locator('mjx-mfrac').scrollIntoViewIfNeeded();
  await popout.screenshot({ path: join(CAPTURES, 'panel-popout.png') });
  await page.evaluate(() => app.changeTheme('obsidian'));
  await expect(drawnIn(popout).pane.locator('.kasten-page')).toHaveCSS('background-color', 'rgb(40, 42, 54)');
  await popout.setViewportSize({ width: 860, height: 900 });
  await expect(drawnIn(popout).board).toBeHidden();
  await popout.screenshot({ path: join(CAPTURES, 'panel-popout-narrow-dark.png') });
  await page.evaluate(() => app.changeTheme('moonstone'));
  await popout.setViewportSize({ width: 1300, height: 900 });
  await closePanel(popout);
  await useKeys(popout, 'Insure the cards');

  await openCard('Insure the cards', popout);
  await status.selectOption('Done');
  await closePanel(popout);
  const leaving = popout.locator('.modal');
  await expect(leaving).toContainText("aren't saved");
  await leaving.getByRole('button', { name: 'Drop them' }).click();
  await expect(panel).toHaveCount(0);

  await openCard('Insure the cards', popout);
  await panel.getByRole('button', { name: 'Delete the task' }).click();
  const deleting = popout.locator('.modal');
  await expect(deleting).toBeVisible();
  await deleting.getByRole('button', { name: /^Delete/ }).click();
  await expect(card('Insure the cards')).toHaveCount(0);
  await expect(panel).toHaveCount(0);
  const closed = popout.waitForEvent('close');
  await page.evaluate(() => app.workspace.detachLeavesOfType('kasten-desk'));
  await closed;
});

test('a tab left with its panel open comes back with it when Obsidian starts again', async () => {
  await page.evaluate(
    (state) => app.workspace.getLeaf('tab').setViewState({ type: 'kasten-desk', state, active: true }),
    { page: 'project', name: PROJECT, view: 'board', peek: taskPath(ILLUSTRATED) },
  );
  await expect(main().panel).toBeVisible();
  await page.evaluate(() => (app.workspace as unknown as { saveLayout: () => Promise<void> }).saveLayout());
  await page.reload();
  await expect(main().panel.getByRole('heading', { name: ILLUSTRATED })).toBeVisible({ timeout: 30_000 });
});

test('nothing was logged as an error', () => {
  expect(obsidian.errors).toEqual([]);
});

/** Changes a task's status and saves it by its key, then closes its panel by its own. */
async function useKeys(window: Page, title: string): Promise<void> {
  const { panel, status } = drawnIn(window);
  await openCard(title, window);
  await status.focus();
  await status.selectOption('In progress');
  await window.keyboard.press('ControlOrMeta+s');
  await expect.poll(() => onDisk(title)).toContain('status: In progress');
  await status.focus();
  await window.keyboard.press('Escape');
  await window.waitForTimeout(300);
  await expect(panel).toBeVisible();
  await panel.getByRole('heading', { name: title }).click();
  await window.keyboard.press('Escape');
  await expect(panel).toHaveCount(0);
}
