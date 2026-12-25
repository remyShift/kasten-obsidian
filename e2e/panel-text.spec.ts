import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import {
  CAPTURES,
  copyVault,
  installPlugin,
  openObsidian,
  TEST_VAULT,
  type OpenedObsidian,
} from './testUtils/obsidian';
import { addProject, PROJECT, taskPath } from './testUtils/project-vault';

/** The text of a note changed from the panel: its checkboxes, and all of it in the editor (docs/adr/0026). */
test.describe.configure({ mode: 'serial' });

const TASK = 'Hang the frames';
/** Kasten's `accent-text` with the lamp on: the ink of a title in the editor. */
const TITLE_INK = 'rgb(176, 58, 8)';
const HEAD = '---\nstatus: To do\nowner:  Ada # until March\n---\n';
const TEXT = [
  '# Before the opening',
  '',
  '- [ ] Buy **twelve** hooks',
  '\t- [x] Ask the [framer](https://example.com)',
  '- [/] Half of the wall',
  '',
  '> [!note] On the day',
  '> - [ ] Bring a level',
  '',
  '![[Hall]]',
  '',
  '1. [ ] Hang them',
  '',
].join('\n');

let obsidian: OpenedObsidian;
let page: Page;

test.beforeAll(async () => {
  const vault = copyVault(TEST_VAULT, 'panel-text');
  addProject(vault, new Date());
  writeFileSync(join(vault, 'Ideas/Hall.md'), '- [ ] In the hall\n');
  writeFileSync(join(vault, taskPath(TASK)), HEAD + TEXT);
  obsidian = await openObsidian(vault);
  ({ page } = obsidian);
  await page.setViewportSize({ width: 1600, height: 1000 });
  await installPlugin(obsidian);
  await page.evaluate(
    (state) => app.workspace.getLeaf('tab').setViewState({ type: 'kasten-desk', state, active: true }),
    { page: 'project', name: PROJECT, view: 'board', peek: taskPath(TASK) },
  );
});

test.afterAll(async () => {
  await obsidian?.close();
});

const panel = (window = page) => window.locator('.kasten-host').getByRole('complementary');
const box = (name: string | RegExp) => panel().getByRole('checkbox', { name });
const editor = (window = page) => panel(window).getByRole('textbox', { name: 'The content as markdown' });
const edit = () => panel().getByRole('button', { name: 'Edit the content' }).click();
const onDisk = () => readFileSync(join(obsidian.vaultDir, taskPath(TASK)), 'utf8');
const changeOutside = (from: string, to: string) =>
  page.evaluate(
    ([path, before, after]) =>
      app.vault.process(app.vault.getFileByPath(path!)!, (text) => text.replace(before!, after!)),
    [taskPath(TASK), from, to],
  );
let text = TEXT;
const becomes = (from: string, to: string) => {
  text = text.replace(from, to);
  return expect.poll(onDisk).toBe(HEAD + text);
};

test('a box ticked changes one character of the note, wherever it is, and nothing of an embedded one', async () => {
  await box('Buy twelve hooks').click();
  await becomes('- [ ] Buy', '- [x] Buy');
  await expect(box('Buy twelve hooks')).toBeChecked();
  await box('Ask the framer').click();
  await becomes('- [x] Ask', '- [ ] Ask');
  await box('Bring a level').click();
  await becomes('- [ ] Bring', '- [x] Bring');
  await box('Hang them').focus();
  await page.keyboard.press('Space');
  await becomes('1. [ ] Hang', '1. [x] Hang');
  await expect(box('Hang them')).toBeFocused();
  await expect(panel().locator('.internal-embed input[type=checkbox]')).toBeDisabled();
  await expect(panel().locator('li[data-task="/"] > input')).toBeDisabled();
  expect(readFileSync(join(obsidian.vaultDir, 'Ideas/Hall.md'), 'utf8')).toBe('- [ ] In the hall\n');
});

test('boxes clicked one right after the other are all ticked', async () => {
  await panel().evaluate((node) => {
    const boxes = node.querySelectorAll<HTMLInputElement>('.note-prose input:not(:disabled)');
    for (const one of [...boxes].slice(0, 3)) one.click();
  });
  text = text.replace('- [x] Buy', '- [ ] Buy').replace('- [ ] Ask', '- [x] Ask');
  await becomes('- [x] Bring', '- [ ] Bring');
  await expect(panel().getByRole('alert')).toHaveCount(0);
});

test('a box added in Obsidian is ticked too, and those after it stay the right ones', async () => {
  await changeOutside('- [ ] Buy', '- [ ] Measure\n- [ ] Buy');
  await becomes('- [ ] Buy', '- [ ] Measure\n- [ ] Buy');
  await expect(box('Measure')).toBeVisible();
  await box('Buy twelve hooks').click();
  await becomes('- [ ] Buy', '- [x] Buy');
  await expect(panel().getByRole('alert')).toHaveCount(0);
  await page.screenshot({ path: join(CAPTURES, 'panel-boxes.png') });
});

test('the boxes another plugin draws in a block of code are only read, and those of the note still ticked', async () => {
  await page.evaluate(() => {
    const kasten = app.plugins.plugins.kasten!;
    kasten.registerMarkdownCodeBlockProcessor('tasks-elsewhere', (_, element) => {
      const line = element.createEl('ul').createEl('li', { cls: 'task-list-item', attr: { 'data-task': '' } });
      line.createEl('input', { cls: 'task-list-item-checkbox', type: 'checkbox' });
      line.appendText('Elsewhere');
    });
  });
  const block = '```tasks-elsewhere\n```\n\n';
  await changeOutside('- [ ] Measure', `${block}- [ ] Measure`);
  await becomes('- [ ] Measure', `${block}- [ ] Measure`);
  await expect(panel().getByText('Elsewhere')).toBeVisible();
  await expect(panel().locator('.block-language-tasks-elsewhere input')).toBeDisabled();
  await box('Measure').click();
  await becomes('- [ ] Measure', '- [x] Measure');
  await expect(panel().getByRole('alert')).toHaveCount(0);
  await box('Measure').click();
  await becomes('- [x] Measure', '- [ ] Measure');
  await changeOutside(block, '');
  await becomes(block, '');
  await expect(panel().getByText('Elsewhere')).toHaveCount(0);
});

test('the text is edited in the panel with the colours of its markdown, and saved by its key', async () => {
  await edit();
  await expect(editor()).toBeFocused();
  const heading = editor().getByText('Before the opening');
  await expect(heading).toHaveCSS('color', TITLE_INK);
  await expect(editor().getByText('twelve')).toHaveCSS('font-weight', '700');
  await page.screenshot({ path: join(CAPTURES, 'panel-editor.png') });
  await page.evaluate(() => app.changeTheme('obsidian'));
  await expect(page.locator('.kasten-host .kasten-page')).toHaveCSS('background-color', 'rgb(40, 42, 54)');
  await page.screenshot({ path: join(CAPTURES, 'panel-editor-dark.png') });
  await page.evaluate(() => app.changeTheme('moonstone'));

  await editor().getByText('Measure').click();
  await page.keyboard.press('End');
  await page.keyboard.type(' twice');
  await page.keyboard.press('Enter');
  // A list goes on by itself, as in Obsidian.
  await page.keyboard.type('Then once more');
  await page.keyboard.press('Escape');
  await expect(editor()).toBeVisible();
  expect(onDisk()).toBe(HEAD + text);
  await page.keyboard.press('ControlOrMeta+s');
  await becomes('- [ ] Measure\n', '- [ ] Measure twice\n- [ ] Then once more\n');
  await expect(editor()).toHaveCount(0);
  await expect(box('Then once more')).toBeVisible();
});

test('a text changed meanwhile is not written over, and can be taken instead', async () => {
  await edit();
  await editor().getByText('Then once more').click();
  await page.keyboard.press('End');
  await page.keyboard.type('!');
  await changeOutside('Then once more', 'Then twice more');
  await becomes('Then once more', 'Then twice more');
  await panel().getByRole('button', { name: 'Save' }).click();
  await expect(panel().getByRole('alert')).toContainText('changed in Obsidian meanwhile');
  expect(onDisk()).toBe(HEAD + text);
  await page.screenshot({ path: join(CAPTURES, 'panel-editor-conflict.png') });
  await panel().getByRole('button', { name: 'Reload the content' }).click();
  await expect(editor()).toContainText('Then twice more');
  await panel().getByRole('button', { name: 'Save' }).click();
});

test('a tab moved to a window of its own keeps the text being typed, its colours and its key', async () => {
  if (!(await editor().count())) await edit();
  await editor().getByText('Then twice more').click();
  await page.keyboard.press('End');
  await page.keyboard.type(' at noon');
  const opened = page.context().waitForEvent('page');
  await page.evaluate(() => {
    const [leaf] = app.workspace.getLeavesOfType('kasten-desk');
    if (leaf) app.workspace.moveLeafToPopout(leaf);
  });
  const popout = await opened;
  await popout.setViewportSize({ width: 1300, height: 900 });
  await expect(editor(popout)).toContainText('Then twice more at noon');
  await expect(editor(popout).getByText('Before the opening')).toHaveCSS('color', TITLE_INK);
  await editor(popout).getByText('Then twice more').click();
  await popout.keyboard.press('End');
  await popout.keyboard.type(' sharp');
  await popout.keyboard.press('ControlOrMeta+s');
  await becomes('Then twice more', 'Then twice more at noon sharp');
});

test('nothing was logged as an error', () => {
  expect(obsidian.errors).toEqual([]);
});
