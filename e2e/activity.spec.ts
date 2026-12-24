import { execFileSync } from 'node:child_process';
import { renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { dayName } from './testUtils/dated-vault';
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

/** The days counted from the history of git (docs/adr/0024). */
test.describe.configure({ mode: 'serial' });

let obsidian: OpenedObsidian;
let page: Page;
let vault: string;
const GIT = execFileSync('which', ['git'], { encoding: 'utf8' }).trim();
const TODAY = new Date();
const daysAgo = (days: number) => dayName(new Date(TODAY.getFullYear(), TODAY.getMonth(), TODAY.getDate() - days));

test.beforeAll(async () => {
  vault = copyVault(TEST_VAULT, 'activity');
  git('init', '-q');
  commit('Projects', daysAgo(200));
  commit('Recipes', daysAgo(90));
  commit('Knowledge', daysAgo(40));
  commit('.', daysAgo(12));
  obsidian = await openObsidian(vault);
  ({ page } = obsidian);
  await page.setViewportSize({ width: 1500, height: 1000 });
  await installPlugin(obsidian);
  await page.evaluate(() => app.commands.executeCommandById('kasten:open-desk'));
});

test.afterAll(async () => {
  await obsidian?.close();
});

const git = (...args: string[]) => execFileSync(GIT, ['-C', vault, ...args], { stdio: 'pipe' });
function commit(path: string, day: string) {
  git('add', '--', path, ':!.obsidian');
  const who = ['-c', 'user.name=Sam', '-c', 'user.email=sam@example.com'];
  git(...who, 'commit', '-qm', 'Kept', `--date=${day}T12:00:00`);
}

const pane = () => page.locator('.kasten-host');
const activeDays = () => pane().getByRole('group', { name: /Active days|Jours actifs/ });
const comeBack = () => page.evaluate(() => window.dispatchEvent(new Event('focus')));

test('the dates of the files count until git is named, and nothing is said of it', async () => {
  await pane().getByRole('link', { name: 'The registers' }).click();
  await expect(pane().getByRole('group', { name: 'Days with new cards' })).toContainText('1');
  await expect(pane().getByRole('alert')).toHaveCount(0);
});

test('the registers and the loan card count from the history once its program is named', async () => {
  const settings = await openSettings(page);
  const group = settings.locator('.setting-group').filter({ has: settings.getByText('Activity', { exact: true }) });
  const reason = group.getByText('It takes the whole path of the program');
  await group.locator('input').fill('git');
  await expect(reason).toBeVisible();
  await group.locator('input').fill(GIT);
  await group.locator('input').blur();
  await expect(reason).toBeHidden();
  await group.screenshot({ path: join(CAPTURES, 'settings-activity.png') });
  await settings.close();
  await comeBack();
  await expect(activeDays()).toContainText('4');
  await page.screenshot({ path: join(CAPTURES, 'registers-git.png') });
  await pane().getByRole('link', { name: 'The desk' }).click();
  const month = new Intl.DateTimeFormat('en', { month: 'long', year: 'numeric' }).format(new Date(daysAgo(200)));
  await expect(pane().getByTitle(new RegExp(`created in ${month}$`))).not.toHaveText('');
  await page.screenshot({ path: join(CAPTURES, 'desk-git.png') });
});

test('a new commit counts when the user comes back', async () => {
  await pane().getByRole('link', { name: 'The registers' }).click();
  await expect(activeDays()).toContainText('4');
  writeFileSync(join(vault, 'Welcome.md'), 'Changed.');
  commit('Welcome.md', daysAgo(3));
  await comeBack();
  await expect(activeDays()).toContainText('5');
});

test('a history that cannot be read is said on the page, dark and in French, and can be tried again', async () => {
  await page.evaluate(() => {
    localStorage.setItem('language', 'fr');
    app.changeTheme('obsidian');
  });
  renameSync(join(vault, '.git'), join(vault, '../activity-git'));
  await restartOnceSaved(obsidian, 'registers');
  await expect(pane().getByRole('alert')).toContainText("L'historique git n'a pas pu être lu");
  await expect(pane().getByRole('group', { name: 'Jours avec du neuf' })).toBeVisible();
  await page.screenshot({ path: join(CAPTURES, 'registers-git-unread.png') });
  renameSync(join(vault, '../activity-git'), join(vault, '.git'));
  await pane().getByRole('button', { name: 'Réessayer' }).click();
  await expect(pane().getByRole('alert')).toHaveCount(0);
  await expect(activeDays()).toContainText('5');
});
