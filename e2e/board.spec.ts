import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { dayName } from './testUtils/dated-vault';
import {
  CAPTURES,
  copyVault,
  installPlugin,
  openObsidian,
  TEST_VAULT,
  type OpenedObsidian,
} from './testUtils/obsidian';
import { addProject, BARE_PROJECT, ODD_TASK, PROJECT, taskPath } from './testUtils/project-vault';

test.describe.configure({ mode: 'serial' });

let obsidian: OpenedObsidian;
let page: Page;
const TODAY = new Date();

test.beforeAll(async () => {
  const vaultDir = copyVault(TEST_VAULT, 'board');
  addProject(vaultDir, TODAY);
  obsidian = await openObsidian(vaultDir);
  ({ page } = obsidian);
  await page.setViewportSize({ width: 1600, height: 1000 });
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
    column: (name: string) => pane.getByRole('region', { name: new RegExp(`^${name},`) }),
    card: (title: string) => pane.getByRole('article', { name: title, exact: true }),
  };
};
const main = () => drawnIn(page);
const onDisk = (title: string) => readFileSync(join(obsidian.vaultDir, taskPath(title)));
const today = () => dayName(TODAY);
/** In source mode, where the properties are typed as text: elsewhere they are a form of Obsidian's. */
const openBeside = (title: string) =>
  page.evaluate(async (path) => {
    const leaf = app.workspace.getLeaf('split');
    await leaf.openFile(app.vault.getFileByPath(path)!, { state: { mode: 'source', source: true } });
  }, taskPath(title));
const closeNotes = () => page.evaluate(() => app.workspace.detachLeavesOfType('markdown'));
const goBack = () => page.evaluate(() => void app.commands.executeCommandById('app:go-back'));
const inVault = (path: string) => readFileSync(join(obsidian.vaultDir, path), 'utf8');
const openFile = () => page.evaluate(() => app.workspace.getActiveFile()?.path ?? null);

test("a project's board has its columns in their colours, and its cards", async () => {
  const { pane, column, card } = main();
  await expect(pane.getByRole('heading', { name: PROJECT })).toBeVisible();
  await expect(column('To do').getByRole('article')).toHaveCount(5);
  await expect(column('In progress').getByRole('article')).toHaveCount(1);
  await expect(column('Done').getByRole('article')).toHaveCount(2);
  await expect(column('To do')).toHaveAttribute('data-color', 'orange');
  await expect(card('Ask the lenders')).toContainText('1');
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: join(CAPTURES, 'board.png') });
  await page.evaluate(() => app.changeTheme('obsidian'));
  await expect(pane.locator('.kasten-page')).toHaveCSS('background-color', 'rgb(40, 42, 54)');
  await page.screenshot({ path: join(CAPTURES, 'board-dark.png') });
  await page.evaluate(() => app.changeTheme('moonstone'));
});

test('a card moved has its status and its history written, not another byte, and never goes back', async () => {
  const { column, card } = main();
  const columnsSeen = await followCard(page, 'Print the labels');
  await card('Print the labels').dragTo(column('Done'));
  await expect(column('Done').getByRole('article', { name: 'Print the labels' })).toBeVisible();
  await expect(card('Print the labels').locator('xpath=..')).not.toHaveAttribute('data-pending');
  expect(await columnsSeen()).toEqual(['To do', 'Done']);
  const moved = ODD_TASK.replace('status: To do\r\ndue', 'status: Done\r\ndue').replace(
    '- 2026-12-01 To do\r\n',
    `- 2026-12-01 To do\r\n- ${today()} Done\r\n`,
  );
  expect(onDisk('Print the labels').equals(Buffer.from(moved))).toBe(true);
});

test('a card whose status changed meanwhile is not written, and the board says it and follows', async () => {
  const { pane, column, card } = main();
  await hold(page, card('Paint the sign'), column('Done'));
  await page.evaluate(async (path) => {
    await app.vault.process(app.vault.getFileByPath(path)!, (text) => text.replace('To do', 'In progress'));
  }, taskPath('Paint the sign'));
  const changed = onDisk('Paint the sign');
  await page.mouse.up();
  await expect(pane.getByRole('alert')).toContainText('moved in Obsidian meanwhile');
  await expect(column('In progress').getByRole('article', { name: 'Paint the sign' })).toBeVisible();
  expect(onDisk('Paint the sign').equals(changed)).toBe(true);
});

test('a note open beside the board, typed in and not saved yet, loses nothing to a move', async () => {
  const { pane, column, card } = main();
  await openBeside('Paint the sign');
  await typeOver('One coat', 'Two thin coats');
  expect(onDisk('Paint the sign').toString()).toContain('One coat');
  // To a column in sight: the board shares the window with the note.
  await card('Paint the sign').dragTo(column('To do'));
  await expect(column('To do').getByRole('article', { name: 'Paint the sign' })).toBeVisible();
  await expect(card('Paint the sign').locator('xpath=..')).not.toHaveAttribute('data-pending');
  await expect(pane.getByRole('alert')).toHaveCount(0);
  const written = onDisk('Paint the sign').toString();
  expect(written).toContain('Two thin coats');
  expect(written).toContain(`status: To do\n`);
  expect(written).toContain(`- ${today()} To do\n`);
  await expect.poll(textTyped).toBe(written);
});

test('a status typed in an open note and not saved yet wins over a move', async () => {
  const { pane, column, card } = main();
  await hold(page, card('Paint the sign'), column('In progress'));
  await typeOver('status: To do', 'status: Done');
  await page.mouse.up();
  await expect(pane.getByRole('alert')).toContainText('moved in Obsidian meanwhile');
  await expect(column('Done').getByRole('article', { name: 'Paint the sign' })).toBeAttached();
  const written = onDisk('Paint the sign').toString();
  expect(written).toContain('status: Done\n');
  expect(written).not.toContain('In progress');
  await closeNotes();
});

test('a byte order mark stays, and a note that is not UTF-8 is refused and left as it was', async () => {
  const { pane, column, card } = main();
  await card('Marked by Windows').dragTo(column('Done'));
  await expect(column('Done').getByRole('article', { name: 'Marked by Windows' })).toBeVisible();
  const expected = `﻿---\nstatus: Done\nhistory:\n  - ${today()} Done\n---\n`;
  expect(onDisk('Marked by Windows').equals(Buffer.from(expected))).toBe(true);

  const before = onDisk('Typed long ago');
  await card('Typed long ago').dragTo(column('Done'));
  await expect(pane.getByRole('alert')).toContainText("properties can't be read");
  await expect(column('To do').getByRole('article', { name: 'Typed long ago' })).toBeVisible();
  expect(onDisk('Typed long ago').equals(before)).toBe(true);
});

test('a task created starts from both templates, and a name already taken is refused', async () => {
  const { column, card } = main();
  const nameOne = async (title: string) => {
    await column('In progress').getByRole('button', { name: '+ task' }).click();
    await page.keyboard.type(title);
    await page.keyboard.press('Enter');
  };
  await nameOne('Hang: the posters');
  await expect(card('Hang the posters')).toBeVisible();
  const created = onDisk('Tasks/Hang the posters').toString();
  expect(created).toContain('owner: Ada');
  expect(created).toContain('status: In progress');
  expect(created).toContain(`created: "${today()}"`);
  expect(created).toMatch(/---\n# Hang the posters\n/);

  await nameOne('hang THE posters');
  await expect(column('In progress').getByRole('alert')).toContainText('already goes by that name');
  await column('In progress').getByRole('button', { name: 'Cancel' }).click();
});

test('a card opens its note in the tab, and Back returns to the board', async () => {
  await main().pane.getByRole('link', { name: 'Details of Hang the posters' }).click();
  await expect.poll(openFile).toBe(taskPath('Tasks/Hang the posters'));
  await goBack();
  await expect(main().card('Hang the posters')).toBeVisible();
});

test('the timeline has a bar for each dated task, around today, and the others in a list', async () => {
  const { pane } = main();
  await pane.getByRole('link', { name: 'Timeline' }).click();
  const chart = pane.getByRole('region', { name: `Timeline of the ${PROJECT} project` });
  await expect(chart.getByRole('link', { name: /^Ask the lenders/ })).toBeInViewport();
  await page.screenshot({ path: join(CAPTURES, 'timeline.png') });
  const scroller = chart.locator('[data-scroller]');
  const before = await scroller.evaluate((element) => element.scrollLeft);
  const box = (await scroller.boundingBox())!;
  await page.mouse.move(box.x + 600, box.y + box.height - 30);
  await page.mouse.down();
  await page.mouse.move(box.x + 400, box.y + box.height - 30, { steps: 5 });
  await page.mouse.up();
  expect(await scroller.evaluate((element) => element.scrollLeft)).toBe(before + 200);
  await chart.getByRole('button', { name: 'Month' }).click();
  await expect(chart.getByRole('link', { name: /^Ask the lenders/ })).toBeInViewport();
  await pane.getByRole('link', { name: 'Board' }).click();
  await expect(main().column('To do')).toBeVisible();
});

test("the columns and their colours are set in a dialog, which changes their lines of the project's note alone", async () => {
  const { pane, column } = main();
  const before = onDisk(PROJECT).toString();
  await pane.getByRole('button', { name: 'Columns' }).click();
  const dialog = pane.getByRole('dialog', { name: 'Board columns' });
  await expect(dialog).toBeVisible();
  await page.screenshot({ path: join(CAPTURES, 'board-columns.png') });
  await dialog.getByRole('combobox', { name: 'Colour of To do' }).selectOption('purple');
  await dialog.getByRole('button', { name: '+ column' }).click();
  await dialog.getByRole('textbox', { name: 'Column 4' }).fill('On hold');
  await page.keyboard.press('Enter');
  await expect(dialog).toBeHidden();
  await expect(column('To do')).toHaveAttribute('data-color', 'purple');
  await expect(column('On hold')).toBeVisible();
  expect(onDisk(PROJECT).toString()).toBe(
    before
      .replace('columns: [To do, In progress, Done]', 'columns:\n  - To do\n  - In progress\n  - Done\n  - On hold')
      .replace(/colors: .*/, 'colors:\n  - "To do: purple"\n  - "In progress: blue"\n  - "Done: green"'),
  );
});

test("Obsidian's shortcuts wait until the dialog is closed, which Escape does", async () => {
  await pressBehindDialog(page);
});

test('columns changed meanwhile are not written over, and the dialog says it', async () => {
  const { pane, column } = main();
  await pane.getByRole('button', { name: 'Columns' }).click();
  const dialog = pane.getByRole('dialog');
  await page.evaluate(async (path) => {
    await app.vault.process(app.vault.getFileByPath(path)!, (text) => text.replace('- On hold', '- Waiting'));
  }, taskPath(PROJECT));
  const changed = onDisk(PROJECT);
  await dialog.getByRole('textbox', { name: 'Column 4' }).fill('Later');
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expect(dialog.getByRole('alert')).toContainText('changed in Obsidian meanwhile');
  await expect(column('Waiting')).toBeAttached();
  expect(onDisk(PROJECT).equals(changed)).toBe(true);
  await dialog.getByRole('button', { name: 'Cancel' }).click();
});

test('a project without them gets its Bases file and its template, which open in Obsidian', async () => {
  const { pane } = main();
  await pane.getByRole('link', { name: /All projects/ }).click();
  await pane
    .locator('main')
    .getByRole('link', { name: new RegExp(`^${BARE_PROJECT}`) })
    .click();
  await pane.getByRole('button', { name: 'Create a template for this project' }).click();
  await pane.getByRole('link', { name: `Task template - ${BARE_PROJECT}` }).click();
  await expect.poll(openFile).toBe(`Templates/Task template - ${BARE_PROJECT}.md`);
  await goBack();
  const folder = `Projects/${BARE_PROJECT}`.normalize('NFD');
  expect(inVault(`${folder}/${BARE_PROJECT}.md`)).toContain(
    `template: "[[Templates/Task template - ${BARE_PROJECT}]]"`,
  );

  await pane.getByRole('button', { name: 'Create the Obsidian view' }).click();
  await pane.getByRole('link', { name: /^Obsidian view/ }).click();
  await expect(page.locator('.workspace-leaf.mod-active .bases-view')).toBeVisible();
  await goBack();
  await expect(pane.getByRole('heading', { name: BARE_PROJECT })).toBeVisible();
});

test('the general template is created in a vault without one', async () => {
  const { pane } = main();
  await page.evaluate(() => app.vault.delete(app.vault.getFileByPath('Projects/Task template.md')!));
  await pane.getByRole('button', { name: 'Create “Task template” in Projects' }).click();
  await expect(pane.getByRole('link', { name: 'Task template', exact: true })).toBeVisible();
  expect(inVault('Projects/Task template.md')).toBe('---\nstatus:\ncreated: "{{date}}"\nstart:\ndue:\n---\n');
});

test('a task starts from the template created when the timeline reads the date it was created on', async () => {
  const { pane, column, card } = main();
  const settingsFile = join(obsidian.vaultDir, '.obsidian/plugins/kasten/data.json');
  const before = existsSync(settingsFile) ? readFileSync(settingsFile) : null;
  writeFileSync(settingsFile, JSON.stringify({ timelineStart: 'created', columns: ['To do', 'Packed'] }));
  await expect(column('Packed')).toBeVisible();
  await page.evaluate(() => app.vault.delete(app.vault.getFileByPath('Projects/Task template.md')!));
  await pane.getByRole('button', { name: 'Create “Task template” in Projects' }).click();
  await expect(pane.getByRole('link', { name: 'Task template', exact: true })).toBeVisible();
  expect(inVault('Projects/Task template.md')).toBe('---\nstatus:\ncreated: "{{date}}"\ndue:\n---\n');

  await column('Packed').getByRole('button', { name: '+ task' }).click();
  await page.keyboard.type('Weigh the bags');
  await page.keyboard.press('Enter');
  await expect(card('Weigh the bags')).toBeVisible();
  await pane.getByRole('link', { name: 'Timeline' }).click();
  await expect(pane.getByRole('link', { name: /^Weigh the bags/ })).toBeInViewport();
  await goBack();

  if (before) writeFileSync(settingsFile, before);
  else rmSync(settingsFile);
  await expect(column('Packed')).toContainText('Weigh the bags');
});

test("the header leads to the plugin's settings, or says where they are when Obsidian does not open them", async () => {
  const { pane } = main();
  const opened = page.context().waitForEvent('page');
  await pane.getByRole('link', { name: 'change' }).click();
  const settings = await opened;
  await expect(settings.getByText('Excluded folders')).toBeVisible();
  await settings.close();

  await page.evaluate(() => {
    const { setting } = app;
    Object.assign(app, { setting: undefined });
    window.setTimeout(() => Object.assign(app, { setting }), 1_000);
  });
  await pane.getByRole('link', { name: 'change' }).click();
  await expect(page.locator('.notice')).toContainText('Settings → Kasten');
  await page.waitForFunction(() => app.setting !== undefined);
  await goBack();
  await goBack();
  await expect(pane.getByRole('heading', { name: PROJECT })).toBeVisible();
});

test('in a narrow pane, the columns keep their width and scroll', async () => {
  await openBeside('Room plan');
  await page.setViewportSize({ width: 1200, height: 900 });
  const { column } = main();
  const widths = await Promise.all(
    ['To do', 'In progress', 'Done'].map((name) => column(name).evaluate((node) => node.getBoundingClientRect().width)),
  );
  for (const width of widths) expect(width).toBeGreaterThanOrEqual(240);
  const scrolls = await column('To do').evaluate(
    ({ parentElement }) => parentElement!.scrollWidth > parentElement!.clientWidth,
  );
  expect(scrolls).toBe(true);
  await page.screenshot({ path: join(CAPTURES, 'board-narrow.png') });
  await closeNotes();
  await page.setViewportSize({ width: 1600, height: 1000 });
});

test('in a window of its own, a card moves and the timeline is drawn', async () => {
  const opened = page.context().waitForEvent('page');
  await page.evaluate(() => {
    const [leaf] = app.workspace.getLeavesOfType('kasten-desk');
    if (leaf) app.workspace.moveLeafToPopout(leaf);
  });
  const popout = await opened;
  const { pane, column, card } = drawnIn(popout);
  await popout.setViewportSize({ width: 1300, height: 900 });
  const columnsSeen = await followCard(popout, 'Insure the cards');
  await card('Insure the cards').dragTo(column('Done'));
  await expect(column('Done').getByRole('article', { name: 'Insure the cards' })).toBeVisible();
  await expect(card('Insure the cards').locator('xpath=..')).not.toHaveAttribute('data-pending');
  expect(await columnsSeen()).toEqual(['To do', 'Done']);
  expect(onDisk('Insure the cards').toString()).toContain('status: Done');
  await pressBehindDialog(popout);
  await pane.getByRole('link', { name: 'Timeline' }).click();
  await expect(pane.getByRole('link', { name: /^Insure the cards/ })).toBeInViewport();
  const closed = popout.waitForEvent('close');
  await page.evaluate(() => app.workspace.detachLeavesOfType('kasten-desk'));
  await closed;
});

test('nothing was logged as an error', () => {
  expect(obsidian.errors).toEqual([]);
});

/** Every column the card is drawn in from now on, frame by frame. The answer stops it. */
async function followCard(window: Page, title: string): Promise<() => Promise<string[]>> {
  await window.evaluate((name) => {
    const seen: string[] = [];
    const follow = { seen, isOn: true };
    Object.assign(globalThis, { kastenFollow: follow });
    const look = () => {
      const root = document.querySelector('.kasten-host')?.shadowRoot;
      const drawn = root
        ?.querySelector(`article[aria-label="${name}"]`)
        ?.closest('section')
        ?.getAttribute('aria-label');
      const column = drawn?.replace(/, \d+ cards?$/, '') ?? 'nowhere';
      if (column !== seen.at(-1)) seen.push(column);
      if (follow.isOn) requestAnimationFrame(look);
    };
    look();
  }, title);
  return () =>
    window.evaluate(() => {
      const { kastenFollow } = globalThis as unknown as { kastenFollow: { seen: string[]; isOn: boolean } };
      kastenFollow.isOn = false;
      return kastenFollow.seen;
    });
}

/** Cmd+P with the dialog of the columns open, then once Escape has closed it. */
async function pressBehindDialog(window: Page): Promise<void> {
  const { pane } = drawnIn(window);
  const palettes = () => Promise.all([page, window].map((one) => one.locator('.prompt').count()));
  await pane.getByRole('button', { name: 'Columns' }).click();
  await expect(pane.getByRole('dialog')).toBeVisible();
  await window.keyboard.press('ControlOrMeta+p');
  await window.waitForTimeout(300);
  expect(await palettes()).toEqual([0, 0]);
  await window.keyboard.press('Escape');
  await expect(pane.getByRole('dialog')).toBeHidden();
  await window.keyboard.press('ControlOrMeta+p');
  await expect.poll(async () => (await palettes()).some((count) => count > 0)).toBe(true);
  for (const one of [page, window]) if (await one.locator('.prompt').count()) await one.keyboard.press('Escape');
  await expect.poll(palettes).toEqual([0, 0]);
}

/** Picks a card up and holds it over a column, until the mouse is let go. */
async function hold(window: Page, card: Locator, column: Locator) {
  await card.hover();
  await window.mouse.down();
  await column.hover();
  // The first move only starts the drag: the column is told of the next one.
  await column.hover();
}

interface OpenEditor {
  getValue: () => string;
  offsetToPos: (offset: number) => unknown;
  replaceRange: (text: string, from: unknown, to: unknown) => void;
}

const textTyped = () =>
  page.evaluate(() => {
    const { editor } = app.workspace.getLeavesOfType('markdown')[0]!.view as unknown as { editor: OpenEditor };
    return editor.getValue();
  });

/** Types over a text of the open note, which Obsidian saves two seconds later. */
async function typeOver(typedOver: string, typed: string): Promise<void> {
  await page.evaluate(
    ([before, after]) => {
      const { editor } = app.workspace.getLeavesOfType('markdown')[0]!.view as unknown as { editor: OpenEditor };
      const start = editor.getValue().indexOf(before!);
      editor.replaceRange(after!, editor.offsetToPos(start), editor.offsetToPos(start + before!.length));
    },
    [typedOver, typed],
  );
  expect(await textTyped()).toContain(typed);
}
