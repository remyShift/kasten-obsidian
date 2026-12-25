import { mkdirSync, utimesSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import {
  CAPTURES,
  copyVault,
  installPlugin,
  openObsidian,
  openSettings,
  restartOnceSaved,
  TEST_VAULT,
  type OpenedObsidian,
} from './testUtils/obsidian';

/** The settings of the vault as a whole (docs/adr/0006). */
test.describe.configure({ mode: 'serial' });

/** The group is captured whole, and is taller than the window Obsidian opens. */
const ROOM_FOR_THE_GROUP = { width: 900, height: 1200 };
const IN_A_MINUTE = new Date(Date.now() + 60_000);

let obsidian: OpenedObsidian;
let page: Page;

test.beforeAll(async () => {
  const vault = copyVault(TEST_VAULT, 'vault-settings');
  for (const folder of ['Ideas', 'Recipes/Soups']) {
    const template = join(vault, folder, '_template.md');
    mkdirSync(join(vault, folder), { recursive: true });
    writeFileSync(template, 'To copy.');
    // The rest of the vault was copied a moment before, too close to tell which changed last: these top the pile.
    utimesSync(template, IN_A_MINUTE, IN_A_MINUTE);
  }
  obsidian = await openObsidian(vault);
  ({ page } = obsidian);
  await installPlugin(obsidian);
  await page.evaluate(() => app.commands.executeCommandById('kasten:open-desk'));
});

test.afterAll(async () => {
  await obsidian?.close();
});

const pane = () => page.locator('.kasten-host');
const templates = () => pane().getByRole('link', { name: '_template' });
const field = (settings: Page, name: string) =>
  settings.locator('.setting-item').filter({ has: settings.getByText(name, { exact: true }) });

test('the plate takes the name typed, and a pattern leaves out the notes of a name wherever they are', async () => {
  await expect(templates().first()).toBeVisible();
  const settings = await openSettings(page);
  await settings.setViewportSize(ROOM_FOR_THE_GROUP);
  await field(settings, 'Name on the plate').locator('input').fill('Sam');
  const patterns = field(settings, 'Excluded notes');
  await patterns.locator('textarea').fill('!Work/**');
  await expect(patterns).toContainText('it cannot bring some back');
  await expect(templates().first()).toBeVisible();
  await patterns.locator('textarea').fill('**/_template.md');
  await expect(templates()).toHaveCount(0);
  await expect(pane().getByText('KASTEN · SAM')).toBeVisible();
  const pick = async (name: string, path: string) => {
    await field(settings, name).locator('.combobox-button').click();
    await settings.keyboard.type(path);
    await expect(settings.locator('.suggestion-item').first()).toHaveText(path);
    await settings.keyboard.press('Enter');
  };
  await field(settings, 'Captures folder').locator('input').fill('Nowhere');
  await expect(field(settings, 'Captures folder')).toContainText('The vault has no folder “Nowhere”.');
  await field(settings, 'Captures folder').locator('input').fill('Ideas');
  await pick('Capture template', 'Templates/Daily');
  const group = settings.locator('.setting-group').filter({ has: settings.getByText('The vault', { exact: true }) });
  await group.screenshot({ path: join(CAPTURES, 'settings-vault.png') });
  await settings.close();
  await page.screenshot({ path: join(CAPTURES, 'plate.png') });
});

test('both are kept from one session to the next, dark and in French', async () => {
  await page.evaluate(() => {
    localStorage.setItem('language', 'fr');
    app.changeTheme('obsidian');
  });
  await restartOnceSaved(obsidian, 'kasten-desk');
  await expect(pane().getByText('KASTEN · SAM')).toBeVisible();
  await expect(pane().getByText('SUR LA PILE')).toBeVisible();
  await expect(templates()).toHaveCount(0);
  const settings = await openSettings(page);
  await settings.setViewportSize(ROOM_FOR_THE_GROUP);
  await expect(field(settings, 'Notes exclues').locator('textarea')).toHaveValue('**/_template.md');
  await expect(field(settings, 'Dossier des captures').locator('input')).toHaveValue('Ideas');
  await expect(field(settings, 'Modèle de capture')).toContainText('Templates/Daily');
  const group = settings.locator('.setting-group').filter({ has: settings.getByText('Le vault', { exact: true }) });
  await group.screenshot({ path: join(CAPTURES, 'settings-vault-french-dark.png') });
  await settings.close();
});
