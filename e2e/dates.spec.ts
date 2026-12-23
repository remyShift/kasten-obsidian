import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { addDayFirstProject, DAY_FIRST_PROJECT, dayFirst, dayFirstTaskPath } from './testUtils/day-first-project';
import { dayName } from './testUtils/dated-vault';
import {
  CAPTURES,
  copyVault,
  installPlugin,
  openObsidian,
  TEST_VAULT,
  type OpenedObsidian,
} from './testUtils/obsidian';

/** A vault that writes its dates with the day first (docs/adr/0020). */
test.describe.configure({ mode: 'serial' });

let obsidian: OpenedObsidian;
let page: Page;
const TODAY = new Date();

test.beforeAll(async () => {
  const vault = copyVault(TEST_VAULT, 'dates');
  addDayFirstProject(vault, TODAY);
  obsidian = await openObsidian(vault);
  ({ page } = obsidian);
  await page.setViewportSize({ width: 1600, height: 1000 });
  await installPlugin(obsidian);
  await page.evaluate(
    (state) => app.workspace.getLeaf('tab').setViewState({ type: 'kasten-desk', state, active: true }),
    { page: 'project', name: DAY_FIRST_PROJECT, view: 'timeline' },
  );
});

test.afterAll(async () => {
  await obsidian?.close();
});

const pane = () => page.locator('.kasten-host');
const panel = () => pane().getByRole('complementary');
/** The bar of a task, whose name holds its dates. */
const bar = (title: string) => pane().getByRole('link', { name: new RegExp(`^${title}, `) });
const settingsFile = () => join(obsidian.vaultDir, '.obsidian/plugins/kasten/data.json');
const onDisk = (title: string) => readFileSync(join(obsidian.vaultDir, dayFirstTaskPath(title)), 'utf8');
const inDays = (offset: number) => new Date(TODAY.getFullYear(), TODAY.getMonth(), TODAY.getDate() + offset);

test('the timeline has a bar for the tasks dated with the day first, without any setting', async () => {
  for (const title of ['Hang the frames', 'Light the room', 'Print the tickets'])
    await expect(bar(title)).toBeVisible();
  await expect(pane().getByText('No date (1)')).toBeVisible();
  await page.screenshot({ path: join(CAPTURES, 'timeline-day-first.png') });
  expect(existsSync(settingsFile())).toBe(false);
});

test('the panel shows such a date in a date field, keeps its format once changed, and writes a new one alike', async () => {
  await bar('Hang the frames').click();
  await panel()
    .getByRole('button', { name: /^PROPERTIES/ })
    .click();
  await expect(panel().getByLabel('start', { exact: true })).toHaveValue(dayName(inDays(-4)));
  await panel()
    .getByLabel('start', { exact: true })
    .fill(dayName(inDays(-3)));
  await panel().getByRole('button', { name: 'Add a property' }).click();
  await panel().getByLabel('Name').fill('seen');
  await panel().getByLabel('Type').selectOption({ label: 'Date' });
  await panel().getByRole('button', { name: 'Add', exact: true }).click();
  await panel().getByLabel('seen', { exact: true }).fill(dayName(TODAY));
  await page.screenshot({ path: join(CAPTURES, 'panel-day-first.png') });
  await panel().getByRole('button', { name: 'Save' }).click();
  await expect
    .poll(() => onDisk('Hang the frames'))
    .toBe(
      `---\nstatus: To do\nstart: ${dayFirst(inDays(-3))}\ndue: ${dayFirst(inDays(5))}\nseen: ${dayFirst(TODAY)}\n---\n`,
    );
  await panel().getByRole('link', { name: 'Close the panel' }).click();
  await expect(panel()).toHaveCount(0);
});

test('the settings show the format read in the notes, refuse one that is none, and the one typed wins', async () => {
  const opened = page.context().waitForEvent('page');
  await page.evaluate(() => {
    app.setting.open();
    app.setting.openTabById('kasten');
  });
  const settings = await opened;
  await settings.waitForLoadState();
  const row = settings.locator('.setting-item').filter({ has: settings.getByText('Date format', { exact: true }) });
  const field = row.locator('input');
  const fill = async (value: string) => {
    await field.fill(value);
    await field.blur();
  };
  await expect(field).toHaveValue('');
  await expect(field).toHaveAttribute('placeholder', 'DD-MM-YYYY');
  await fill('MMMM YYYY');
  await expect(row).toContainText('has to write a whole day and nothing else');
  await row.scrollIntoViewIfNeeded();
  await settings.screenshot({ path: join(CAPTURES, 'settings-date-format.png') });
  expect(existsSync(settingsFile())).toBe(false);

  await fill('YYYY/MM/DD');
  await expect(bar('Light the room')).toHaveCount(0);
  await expect(pane().getByText('No date (3)')).toBeVisible();
  await expect(bar('Print the tickets')).toBeVisible();
  await expect.poll(() => readFileSync(settingsFile(), 'utf8')).toContain('"dateFormat": "YYYY/MM/DD"');
  await fill('');
  await expect(bar('Light the room')).toBeVisible();
  await settings.close();
});

test('nothing was logged as an error', () => {
  expect(obsidian.errors).toEqual([]);
});
