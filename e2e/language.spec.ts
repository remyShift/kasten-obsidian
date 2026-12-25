import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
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

/** The plugin in one language, and Obsidian, with what is written in the vault, in the other (docs/adr/0022). */
test.describe.configure({ mode: 'serial' });

let obsidian: OpenedObsidian;
let page: Page;
const TODAY = new Date();
const monthIn = (language: string) => new Intl.DateTimeFormat(language, { month: 'long' }).format(TODAY);

test.beforeAll(async () => {
  const vault = copyVault(TEST_VAULT, 'language');
  mkdirSync(join(vault, '.obsidian'), { recursive: true });
  writeFileSync(join(vault, '.obsidian/daily-notes.json'), JSON.stringify({ folder: 'Journal', format: 'MMMM/D' }));
  obsidian = await openObsidian(vault);
  ({ page } = obsidian);
  await installPlugin(obsidian);
  await page.evaluate(() => app.commands.executeCommandById('kasten:open-desk'));
});

test.afterAll(async () => {
  await obsidian?.close();
});

const pane = () => page.locator('.kasten-host');
const field = (settings: Page, name: string) =>
  settings.locator('.setting-item').filter({ has: settings.getByText(name, { exact: true }) });
const commandName = () => page.evaluate(() => app.commands.commands['kasten:open-desk']?.name);
const saved = () => readFileSync(join(obsidian.vaultDir, '.obsidian/plugins/kasten/data.json'), 'utf8');

test('the pane and the settings change at once, the names Kasten gives in the vault do not', async () => {
  await expect(pane().getByText('ON THE PILE')).toBeVisible();
  const settings = await openSettings(page);
  await expect(field(settings, 'Language').getByRole('combobox')).toHaveValue('obsidian');
  await field(settings, 'Language').getByRole('combobox').selectOption('fr');
  await expect(pane().getByText('SUR LA PILE')).toBeVisible();
  await expect(field(settings, 'Langue').getByRole('combobox')).toHaveValue('fr');
  await expect(settings.getByText('Un tiroir par dossier à la racine du vault.')).toBeVisible();
  await expect(settings.getByText('One drawer per folder')).toHaveCount(0);
  await settings.setViewportSize({ width: 900, height: 700 });
  await settings.screenshot({ path: join(CAPTURES, 'settings-language.png') });
  await expect(field(settings, 'Dossier des tâches').locator('input')).toHaveAttribute('placeholder', 'Tasks');
  await expect(() => expect(JSON.parse(saved())).toMatchObject({ language: 'fr' })).toPass();
  await settings.close();
  await page.screenshot({ path: join(CAPTURES, 'language.png') });
});

test("today's daily is still named after Obsidian's month", async () => {
  await pane()
    .getByRole('button', { name: /Commencer la première|Daily du jour/ })
    .click();
  const daily = `Journal/${monthIn('en')}/${TODAY.getDate()}.md`;
  await expect.poll(() => page.evaluate(() => app.workspace.getActiveFile()?.path)).toBe(daily);
  expect(existsSync(join(obsidian.vaultDir, 'Journal', monthIn('fr')))).toBe(false);
  await backToPane(page);
  await expect(pane().getByText('Déjà commencé')).toBeVisible();
});

test('the commands follow once Obsidian has started again', async () => {
  expect(await commandName()).toContain('Open the home page');
  await restartOnceSaved(obsidian, 'kasten-desk');
  expect(await commandName()).toContain("Ouvrir l'accueil");
  await expect(pane().getByText('SUR LA PILE')).toBeVisible();
});

test('the plugin speaks English in a French Obsidian, whose columns stay French, and dark', async () => {
  const settings = await openSettings(page);
  await field(settings, 'Langue').getByRole('combobox').selectOption('en');
  await expect(field(settings, 'Language')).toBeVisible();
  await settings.close();
  await expect(() => expect(JSON.parse(saved())).toMatchObject({ language: 'en' })).toPass();
  await page.evaluate(() => {
    localStorage.setItem('language', 'fr');
    app.changeTheme('obsidian');
  });
  await restartOnceSaved(obsidian, 'kasten-desk');
  await pane().getByRole('link', { name: 'Projects' }).click();
  await pane()
    .getByRole('link', { name: /^Exhibition/ })
    .click();
  await expect(pane().getByRole('heading', { name: 'À faire' })).toBeVisible();
  await expect(pane().getByRole('link', { name: 'Projects', exact: true })).toBeVisible();
  await page.screenshot({ path: join(CAPTURES, 'language-english-in-french.png') });
});
