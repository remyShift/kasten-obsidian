import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import {
  backToPane,
  CAPTURES,
  copyVault,
  installPlugin,
  openObsidian,
  openSettings,
  restartOnceSaved,
  TEST_VAULT,
  type OpenedObsidian,
} from './testUtils/obsidian';

/** A card written from the header or from the command, and filed in the vault (docs/adr/0010). */
test.describe.configure({ mode: 'serial' });

let obsidian: OpenedObsidian;
let page: Page;

test.beforeAll(async () => {
  const vault = copyVault(TEST_VAULT, 'new-card');
  mkdirSync(join(vault, '.obsidian'), { recursive: true });
  const newNotes = { newFileLocation: 'folder', newFileFolderPath: 'Ideas' };
  writeFileSync(join(vault, '.obsidian/app.json'), JSON.stringify(newNotes));
  writeFileSync(join(vault, 'Templates/Capture.md'), 'Filed as {{title}}.\n');
  obsidian = await openObsidian(vault);
  ({ page } = obsidian);
  await installPlugin(obsidian);
});

test.afterAll(async () => {
  await obsidian?.close();
});

const pane = () => page.locator('.kasten-host');
const dialog = () => pane().getByRole('dialog');
const written = (path: string) => readFileSync(join(obsidian.vaultDir, path), 'utf8');
const writeCard = () => page.evaluate(() => app.commands.executeCommandById('kasten:new-card'));

test('the command opens Kasten with the dialog, ready to type in, which Escape closes', async () => {
  await expect(pane()).toHaveCount(0);
  await writeCard();
  await expect(dialog().getByRole('textbox', { name: 'Title' })).toBeFocused();
  await page.keyboard.press('ControlOrMeta+p');
  await page.waitForTimeout(300);
  await expect(page.locator('.prompt')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(dialog()).toBeHidden();
  await expect(pane().getByText('ON THE PILE')).toBeVisible();
});

test('a card goes where Obsidian puts new notes, over the page the tab is on, and opens from its link', async () => {
  await pane().getByRole('link', { name: 'The registers' }).click();
  await writeCard();
  await expect(dialog().getByRole('textbox', { name: 'Title' })).toBeFocused();
  await page.keyboard.type('Why cards?');
  await page.keyboard.press('Tab');
  await page.keyboard.type('They move.');
  await dialog().getByRole('button', { name: 'File it' }).click();
  const link = dialog().getByRole('link', { name: 'Ideas/Why cards.md' });
  await expect(link).toBeVisible();
  expect(written('Ideas/Why cards.md')).toBe('They move.');
  await link.click();
  await expect.poll(() => page.evaluate(() => app.workspace.getActiveFile()?.path)).toBe('Ideas/Why cards.md');
  await backToPane(page);
  await expect(pane().getByRole('group', { name: 'Days with new cards' })).toBeVisible();
  await expect(dialog()).toBeHidden();
});

test('it never replaces a note, and starts from the template of the settings in their folder', async () => {
  await pane().getByRole('link', { name: 'The desk' }).click();
  await page.setViewportSize({ width: 1600, height: 1000 });
  await pane().getByRole('button', { name: '+ new card' }).click();
  await dialog().getByRole('textbox', { name: 'Title' }).fill('why cards');
  await dialog().getByRole('textbox', { name: 'Text' }).fill('One idea each, so that they can be moved.');
  await page.screenshot({ path: join(CAPTURES, 'new-card.png') });
  await dialog().getByRole('button', { name: 'File it' }).click();
  await expect(dialog().getByRole('alert')).toContainText('already goes by that name');
  await dialog().getByRole('button', { name: 'Cancel' }).click();
  expect(written('Ideas/Why cards.md')).toBe('They move.');

  const settings = await openSettings(page);
  const field = (name: string) =>
    settings.locator('.setting-item').filter({ has: settings.getByText(name, { exact: true }) });
  await field('Captures folder').locator('input').fill('Knowledge');
  await field('Capture template').locator('.combobox-button').click();
  await settings.keyboard.type('Templates/Capture');
  await expect(settings.locator('.suggestion-item').first()).toHaveText('Templates/Capture');
  await settings.keyboard.press('Enter');
  await expect(field('Capture template')).toContainText('Templates/Capture');
  await settings.close();
  await pane().getByRole('button', { name: '+ new card' }).click();
  // What was not filed is still there.
  await dialog().getByRole('textbox', { name: 'Title' }).fill('Later');
  await dialog().getByRole('button', { name: 'File it' }).click();
  await expect(dialog().getByRole('link', { name: 'Knowledge/Later.md' })).toBeVisible();
  expect(written('Knowledge/Later.md')).toBe('Filed as Later.\n\nOne idea each, so that they can be moved.');
  await dialog().getByRole('button', { name: 'Cancel' }).click();
});

test('it is in French and dark as Obsidian is, and its button stays in sight in a narrow pane', async () => {
  await page.evaluate(() => {
    localStorage.setItem('language', 'fr');
    app.changeTheme('obsidian');
  });
  await restartOnceSaved(obsidian, 'kasten-desk');
  await page.setViewportSize({ width: 700, height: 900 });
  await pane().getByRole('button', { name: '+ nouvelle fiche' }).click();
  await expect(dialog().getByRole('textbox', { name: 'Titre' })).toBeFocused();
  await page.keyboard.type('Une fiche, une idée');
  await page.screenshot({ path: join(CAPTURES, 'new-card-french-dark.png') });
  await page.keyboard.press('Escape');
  await expect(dialog()).toBeHidden();
  await page.screenshot({ path: join(CAPTURES, 'new-card-narrow.png') });
  expect(obsidian.errors).toEqual([]);
});
