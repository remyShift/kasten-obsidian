import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import {
  CAPTURES,
  copyVault,
  installPlugin,
  openObsidian,
  openSettings,
  TEST_VAULT,
  type OpenedObsidian,
} from './testUtils/obsidian';

/** A French vault in an English Obsidian, whose settings keep the daily notes side by side (docs/adr/0025). */
test.describe.configure({ mode: 'serial' });

let obsidian: OpenedObsidian;
let page: Page;
const TODAY = new Date();
const two = (count: number) => String(count).padStart(2, '0');
const DAY = `${two(TODAY.getDate())}-${two(TODAY.getMonth() + 1)}-${TODAY.getFullYear()}`;
const MONTH = new Intl.DateTimeFormat('fr', { month: 'long' }).format(TODAY);

test.beforeAll(async () => {
  const vault = copyVault(TEST_VAULT, 'dailies');
  const settings = { folder: 'Journal', format: 'DD-MM-YYYY', template: 'Templates/Daily' };
  mkdirSync(join(vault, '.obsidian'), { recursive: true });
  writeFileSync(join(vault, '.obsidian/daily-notes.json'), JSON.stringify(settings));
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
const saved = () => readFileSync(join(obsidian.vaultDir, '.obsidian/plugins/kasten/data.json'), 'utf8');

test('the vault gets a language and a path for its daily notes, and the names in grey follow at once', async () => {
  const settings = await openSettings(page);
  await settings.setViewportSize({ width: 900, height: 1000 });
  const tasks = field(settings, 'Tasks folder').locator('input');
  await expect(tasks).toHaveAttribute('placeholder', 'Tasks');
  await field(settings, 'Language of the vault').getByRole('combobox').selectOption('fr');
  await expect(tasks).toHaveAttribute('placeholder', 'Tâches');
  await expect(field(settings, 'Language').getByRole('combobox')).toHaveValue('obsidian');

  const format = field(settings, 'Format of the daily notes');
  await format.locator('input').fill('MMMM YYYY');
  await expect(format).toContainText('has to say the day, the month and the year');
  await format.locator('input').fill('YYYY/MMMM/DD-MM-YYYY');
  await expect(() =>
    expect(JSON.parse(saved())).toMatchObject({ vaultLanguage: 'fr', dailyFormat: 'YYYY/MMMM/DD-MM-YYYY' }),
  ).toPass();
  await format.scrollIntoViewIfNeeded();
  await settings.screenshot({ path: join(CAPTURES, 'settings-dailies.png') });
  await settings.close();
});

test("today's daily goes in the folder of its French month, under Obsidian's own folder and from its template", async () => {
  await pane()
    .getByRole('button', { name: /Start the first one|Today's daily/ })
    .click();
  const daily = `Journal/${TODAY.getFullYear()}/${MONTH}/${DAY}.md`;
  await expect.poll(() => page.evaluate(() => app.workspace.getActiveFile()?.path)).toBe(daily);
  expect(readFileSync(join(obsidian.vaultDir, daily), 'utf8')).not.toBe('');
  expect(obsidian.errors).toEqual([]);
});
