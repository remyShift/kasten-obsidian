import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { dateVault } from './testUtils/dated-vault';
import {
  backToPane,
  CAPTURES,
  copyVault,
  installPlugin,
  openObsidian,
  restartOnceSaved,
  TEST_VAULT,
  type OpenedObsidian,
} from './testUtils/obsidian';

/** The pages that only read the vault: the drawer, the registers and the pinned tabs. */
test.describe.configure({ mode: 'serial' });

let obsidian: OpenedObsidian;
let page: Page;

test.beforeAll(async () => {
  const vault = copyVault(TEST_VAULT, 'reading-pages');
  dateVault(vault, new Date());
  obsidian = await openObsidian(vault);
  ({ page } = obsidian);
  await page.setViewportSize({ width: 1600, height: 1000 });
  await installPlugin(obsidian);
  await command('kasten:open-desk');
});

test.afterAll(async () => {
  await obsidian?.close();
});

const command = (id: string) => page.evaluate((name) => app.commands.executeCommandById(name), id);
const pane = () => page.locator('.kasten-host');
const drawers = () => pane().getByRole('navigation', { name: 'Drawers' });
const path = () => pane().getByRole('navigation', { name: 'Card path' });
const openFile = () => page.evaluate(() => app.workspace.getActiveFile()?.path ?? null);
const tabState = () => page.evaluate(() => app.workspace.getLeavesOfType('kasten-desk')[0]!.getViewState().state);
const capture = (name: string) => page.screenshot({ path: join(CAPTURES, `${name}.png`) });

test('the drawer goes down the folders, opens a note, and Back goes all the way up', async () => {
  await pane().getByRole('link', { name: 'The drawer' }).click();
  await expect.poll(tabState).toEqual({ page: 'drawer', folder: '' });
  await expect(pane().getByRole('link', { name: 'Welcome' })).toBeVisible();
  await capture('drawer-root');
  await drawers()
    .getByRole('link', { name: /Projects/ })
    .click();
  await pane()
    .getByRole('link', { name: /^Exhibition/ })
    .click();
  await expect.poll(tabState).toEqual({ page: 'drawer', folder: 'Projects/Exhibition' });
  await expect(path()).toHaveText('Projects › Exhibition');
  await pane().getByRole('link', { name: 'Lenders' }).click();
  await expect.poll(openFile).toBe('Projects/Exhibition/Lenders.md');
  await backToPane(page);
  await expect(path()).toHaveText('Projects › Exhibition');
  await command('app:go-back');
  await expect(path()).toHaveText('Projects');
  await command('app:go-back');
  await expect(path()).toHaveCount(0);
});

test('the folder is in the tab, which opens again on it', async () => {
  await drawers()
    .getByRole('link', { name: /Knowledge/ })
    .click();
  await expect(path()).toHaveText('Knowledge');
  await capture('drawer');
  await restartOnceSaved(obsidian, '"folder": "Knowledge"');
  await expect(path()).toHaveText('Knowledge');
});

test('a folder that left the vault says so, and leads back to the whole vault', async () => {
  const folder = join(obsidian.vaultDir, 'Passing');
  mkdirSync(folder);
  writeFileSync(join(folder, 'By.md'), '');
  await drawers()
    .getByRole('link', { name: /Passing/ })
    .click();
  await expect(path()).toHaveText('Passing');
  await page.evaluate(() => app.vault.delete(app.vault.getFolderByPath('Passing')!, true));
  await expect(pane().getByRole('alert')).toHaveText("This folder isn't in the drawer.");
  await pane().getByRole('link', { name: 'The whole vault' }).click();
  await expect(pane().getByRole('link', { name: 'Welcome' })).toBeVisible();
});

test('the registers count the vault, stamp the days notes were created, and follow the vault', async () => {
  await pane().getByRole('link', { name: 'The registers' }).click();
  await expect.poll(tabState).toEqual({ page: 'registers' });
  const notes = pane().getByRole('group', { name: 'Cards', exact: true });
  const before = await page.evaluate(
    () => app.vault.getMarkdownFiles().filter((file) => !file.path.startsWith('Templates/')).length,
  );
  await expect(notes).toContainText(String(before));
  await expect(pane().getByRole('region', { name: /THE CARDS CREATED SINCE/ })).toBeVisible();
  await expect(pane().getByText(/visit/)).toHaveCount(0);
  await page.evaluate(() => document.fonts.ready);
  await capture('registers');
  await page.evaluate(async () => void (await app.vault.create('Fresh.md', '[[Not written yet]]')));
  await expect(notes).toContainText(String(before + 1));
  await expect(pane().getByRole('region', { name: 'CARDS TO WRITE' }).getByText('Not written yet')).toBeVisible();
  await page.evaluate(async () => void (await app.vault.create('Templates/Not written yet.md', '')));
  await expect(pane().getByText('Not written yet'), 'it is there, though left out of the index').toHaveCount(0);
});

test('both fit a narrow pane, and the dark theme', async () => {
  await page.setViewportSize({ width: 760, height: 1000 });
  const scroller = pane().locator('.kasten-scroll');
  const overflow = () => scroller.evaluate((node) => node.scrollWidth - node.clientWidth);
  await expect.poll(overflow).toBe(0);
  await pane().getByRole('link', { name: 'The desk' }).click();
  await expect.poll(tabState).toEqual({ page: 'desk' });
  await page.evaluate(() =>
    app.workspace
      .getLeavesOfType('kasten-desk')[0]!
      .setViewState({ type: 'kasten-desk', state: { page: 'registers' }, active: true }),
  );
  const tab = pane().getByRole('link', { name: 'The registers' });
  await expect(tab, 'the tab of the page is in sight').toBeInViewport({ ratio: 0.9 });
  await capture('registers-narrow');
  await pane().getByRole('link', { name: 'The drawer' }).click();
  await drawers()
    .getByRole('link', { name: /Projects/ })
    .click();
  await expect.poll(overflow).toBe(0);
  await capture('drawer-narrow');
  await page.setViewportSize({ width: 1600, height: 1000 });
  await page.evaluate(() => app.changeTheme('obsidian'));
  await expect(pane().locator('.kasten-page')).toHaveCSS('background-color', 'rgb(40, 42, 54)');
  await pane().getByRole('link', { name: 'The registers' }).click();
  await expect(pane().getByRole('heading', { level: 1, name: 'The registers' })).toBeVisible();
  await capture('registers-dark');
});

test.describe('a pinned tab', () => {
  const settingsFile = () => join(obsidian.vaultDir, '.obsidian/plugins/kasten/data.json');
  const pin = (pinned: { folder: string; label: string }[]) =>
    writeFileSync(settingsFile(), JSON.stringify({ pinned }));
  const tab = (name: string) => pane().getByRole('navigation', { name: 'Sections' }).getByRole('link', { name });

  test('opens its folder, goes down it, and Back comes up again', async () => {
    await page.evaluate(() => app.changeTheme('moonstone'));
    pin([
      { folder: 'Projects', label: 'Under way' },
      { folder: 'Knowledge', label: 'What I know' },
    ]);
    await tab('What I know').click();
    await expect.poll(tabState).toEqual({ page: 'pinned', tab: 'Knowledge', folder: 'Knowledge' });
    await expect(pane().getByRole('heading', { level: 1, name: 'What I know' })).toBeVisible();
    await expect(pane().getByRole('link', { name: 'Memex' })).toBeVisible();
    await capture('pinned');
    await tab('Under way').click();
    await pane()
      .getByRole('link', { name: /^Exhibition/ })
      .click();
    await expect(path()).toHaveText('Under way › Exhibition');
    await capture('pinned-below');
    await pane().getByRole('link', { name: 'Lenders' }).click();
    await expect.poll(openFile).toBe('Projects/Exhibition/Lenders.md');
    await backToPane(page);
    await expect(path()).toHaveText('Under way › Exhibition');
    await command('app:go-back');
    await expect(path()).toHaveCount(0);
    await expect(pane().getByRole('heading', { level: 1, name: 'Under way' })).toBeVisible();
  });

  test('is opened again where it was, and is in sight in a narrow pane', async () => {
    await page.setViewportSize({ width: 760, height: 1000 });
    await pane()
      .getByRole('link', { name: /^Exhibition/ })
      .click();
    await expect(path()).toHaveText('Under way › Exhibition');
    await restartOnceSaved(obsidian, '"folder": "Projects/Exhibition"');
    await expect(path()).toHaveText('Under way › Exhibition');
    await expect(tab('Under way')).toBeInViewport({ ratio: 0.9 });
    await capture('pinned-narrow');
    await page.setViewportSize({ width: 1600, height: 1000 });
  });

  test('says so once it is no longer pinned, and leads to its folder in the drawer', async () => {
    pin([]);
    await expect(pane().getByRole('alert')).toHaveText('This folder no longer has a tab of its own.');
    await capture('pinned-gone');
    await pane().getByRole('link', { name: 'See it in the folders' }).click();
    await expect(path()).toHaveText('Projects › Exhibition');
  });
});

test('nothing was logged as an error', () => {
  expect(obsidian.errors).toEqual([]);
});
