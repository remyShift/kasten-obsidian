import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import {
  CAPTURES,
  copyVault,
  installPlugin,
  openObsidian,
  restartOnceSaved,
  TEST_VAULT,
  type OpenedObsidian,
} from './testUtils/obsidian';

test.describe.configure({ mode: 'serial' });

let obsidian: OpenedObsidian;
let page: Page;

test.beforeAll(async () => {
  obsidian = await openObsidian(copyVault(TEST_VAULT, 'tabs'));
  ({ page } = obsidian);
  await installPlugin(obsidian);
  await page.evaluate(() => app.commands.executeCommandById('kasten:open-desk'));
});

test.afterAll(async () => {
  await obsidian?.close();
});

const pane = () => page.locator('.kasten-host');
const header = () => pane().getByRole('navigation', { name: /Sections|Rubriques/ });
const tabs = () => header().getByRole('link');
const saved = () =>
  JSON.parse(readFileSync(join(obsidian.vaultDir, '.obsidian/plugins/kasten/data.json'), 'utf8')) as object;

/** Obsidian opens its settings in a window of their own. */
async function openTabsSettings() {
  const opened = page.context().waitForEvent('page');
  await page.evaluate(() => {
    app.setting.open();
    app.setting.openTabById('kasten');
  });
  const settings = await opened;
  await settings.waitForLoadState();
  const list = settings.locator('.setting-group').filter({ hasText: /Header tabs|Onglets de l'en-tête/ });
  await list.scrollIntoViewIfNeeded();
  return { settings, list, row: (name: string) => list.locator('.setting-item').filter({ hasText: name }) };
}

test('the settings hide a tab and move another, and the header follows', async () => {
  const { settings, list, row } = await openTabsSettings();
  await list.getByLabel('Show “The corkboard” in the header').click();
  await expect(tabs()).toHaveText(['The desk', 'The drawer', 'The projects', 'The archivist', 'The registers']);
  await row('The registers').locator('.mod-drag-handle').hover();
  await settings.mouse.down();
  await row('The desk').hover({ position: { x: 20, y: 2 } });
  await row('The desk').hover({ position: { x: 20, y: 1 } });
  await settings.mouse.up();
  const shown = ['The registers', 'The desk', 'The drawer', 'The projects', 'The archivist'];
  await expect(tabs()).toHaveText(shown);
  await expect(() =>
    expect(saved()).toMatchObject({
      tabs: { order: ['registers', 'desk', 'drawer', 'corkboard', 'projects', 'archivist'], hidden: ['corkboard'] },
    }),
  ).toPass();
  await settings.screenshot({ path: join(CAPTURES, 'settings-tabs.png') });
  await settings.close();
  await page.screenshot({ path: join(CAPTURES, 'tabs.png') });
});

test('a hidden page opens from its command, with no tab for it', async () => {
  await page.evaluate(() => app.workspace.openLinkText('Welcome', '', true));
  await expect.poll(() => page.evaluate(() => app.commands.executeCommandById('kasten:show-on-corkboard'))).toBe(true);
  await expect(pane().getByRole('heading', { name: 'Welcome' }).first()).toBeVisible();
  await expect(tabs()).toHaveCount(5);
  await expect(header().locator('[aria-current=page]')).toHaveCount(0);
});

test('the tabs are kept from one session to the next, dark and in French', async () => {
  await page.evaluate(() => {
    localStorage.setItem('language', 'fr');
    app.changeTheme('obsidian');
  });
  await restartOnceSaved(obsidian, 'kasten-desk');
  await expect(tabs()).toHaveText(['Les registres', 'Le bureau', 'Le tiroir', 'Les projets', "L'archiviste"]);
  const { settings, list } = await openTabsSettings();
  await expect(list.getByLabel("Afficher « Le liège » dans l'en-tête").locator('input')).not.toBeChecked();
  await settings.screenshot({ path: join(CAPTURES, 'settings-tabs-french-dark.png') });
  await settings.close();
});
