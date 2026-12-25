import { readFileSync, writeFileSync } from 'node:fs';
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

/** Every page and every pinned tab opens from the command palette, whatever the header shows (docs/adr/0027). */
test.describe.configure({ mode: 'serial' });

const PINNED = 'kasten:open-pinned:Knowledge';
const ALL_PAGES = ['desk', 'drawer', 'corkboard', 'projects', 'archivist', 'registers'];

let obsidian: OpenedObsidian;
let page: Page;

test.beforeAll(async () => {
  obsidian = await openObsidian(copyVault(TEST_VAULT, 'commands'));
  ({ page } = obsidian);
  await installPlugin(obsidian);
  await command('kasten:open-desk');
  await pane().getByText('MOST CITED').waitFor();
});

test.afterAll(async () => {
  await obsidian?.close();
});

const pane = () => page.locator('.kasten-host');
const command = (id: string) => page.evaluate((name) => app.commands.executeCommandById(name), id);
const states = () =>
  page.evaluate(() => app.workspace.getLeavesOfType('kasten-desk').map((leaf) => leaf.getViewState().state));
const nameOf = (id: string) => page.evaluate((one) => app.commands.commands[one]?.name ?? null, id);
const settingsFile = () => join(obsidian.vaultDir, '.obsidian/plugins/kasten/data.json');
const saved = () => JSON.parse(readFileSync(settingsFile(), 'utf8')) as object;
const syncSettings = (changes: object) => writeFileSync(settingsFile(), JSON.stringify({ ...saved(), ...changes }));

/** What the palette lists for these words. */
async function searchPalette(words: string) {
  await command('command-palette:open');
  await page.locator('.prompt-input').fill(words);
  return page.locator('.prompt .suggestion-item');
}
async function pickInPalette(name: string) {
  await (await searchPalette(name)).filter({ hasText: name }).first().click();
  await expect(page.locator('.prompt')).toHaveCount(0);
}

test('the palette opens each page, in the one tab there is', async () => {
  const pages: [string, object][] = [
    ['Open the folders', { page: 'drawer', folder: '' }],
    ['Open the graph', { page: 'corkboard', centre: 'Knowledge/Card catalogue.md', by: 'links', depth: 1 }],
    ['Open the projects', { page: 'projects' }],
    ['Ask the assistant', { page: 'archivist', question: '' }],
    ['Open the statistics', { page: 'registers' }],
    ['Open the home page', { page: 'desk' }],
  ];
  for (const [name, state] of pages) {
    await pickInPalette(name);
    await expect.poll(states, name).toEqual([state]);
  }
});

test('the corkboard asked for twice stays where it is, so Back leaves it at once', async () => {
  await command('kasten:open-corkboard');
  await expect.poll(states).toMatchObject([{ page: 'corkboard' }]);
  await command('kasten:open-corkboard');
  await command('app:go-back');
  await expect.poll(states).toEqual([{ page: 'desk' }]);
});

test('a folder pinned in the settings has its command at once, which a hotkey can open', async () => {
  expect(await nameOf(PINNED)).toBeNull();
  const settings = await openSettings(page);
  await settings.getByLabel('Pin a folder').click();
  await settings.locator('.prompt-input').fill('Knowledge');
  await settings.locator('.prompt-input').press('Enter');
  await expect.poll(() => nameOf(PINNED)).toBe('Kasten: Open “Knowledge”');
  await page.evaluate((id) => {
    app.hotkeyManager.setHotkeys(id, [{ modifiers: ['Mod', 'Shift'], key: 'L' }]);
    app.hotkeyManager.bake();
  }, PINNED);

  const list = settings.locator('.setting-group').filter({ has: settings.getByText('Pinned tabs', { exact: true }) });
  await list.getByLabel('Name').fill('What I know');
  await expect.poll(() => nameOf(PINNED)).toBe('Kasten: Open “What I know”');
  await settings.close();
  await page.bringToFront();
  await page.keyboard.press('ControlOrMeta+Shift+L');
  await expect.poll(states).toEqual([{ page: 'pinned', tab: 'Knowledge', folder: 'Knowledge' }]);
  await expect(pane().getByRole('heading', { level: 1, name: 'What I know' })).toBeVisible();
  const found = await searchPalette('Kasten open');
  await expect(found.filter({ hasText: 'Open “What I know”' })).toBeVisible();
  await page.screenshot({ path: join(CAPTURES, 'commands.png') });
  await page.keyboard.press('Escape');
});

test('settings synced from elsewhere rename the command, add another, then take both away', async () => {
  await expect(() => expect(saved()).toMatchObject({ pinned: [{ label: 'What I know' }] })).toPass();
  syncSettings({
    pinned: [
      { folder: 'Knowledge', label: 'All I know' },
      { folder: 'Projects', label: 'Under way' },
    ],
  });
  await expect.poll(() => nameOf(PINNED)).toBe('Kasten: Open “All I know”');
  await pickInPalette('Open “Under way”');
  await expect.poll(states).toEqual([{ page: 'pinned', tab: 'Projects', folder: 'Projects' }]);
  syncSettings({ pinned: [] });
  await expect.poll(() => nameOf(PINNED)).toBeNull();
  expect(await nameOf('kasten:open-pinned:Projects')).toBeNull();
  await expect(await searchPalette('Under way')).toHaveCount(0);
  await page.keyboard.press('Escape');
});

test('the pages whose tabs are hidden still open from their commands', async () => {
  const hidden = [...ALL_PAGES, 'pinned:Knowledge'];
  syncSettings({ pinned: [{ folder: 'Knowledge', label: 'What I know' }], tabs: { order: [], hidden } });
  await expect(pane().getByRole('navigation', { name: 'Sections' }).getByRole('link')).toHaveCount(0);
  for (const [id, shown] of [
    ['kasten:open-drawer', 'drawer'],
    ['kasten:open-corkboard', 'corkboard'],
    ['kasten:open-projects', 'projects'],
    ['kasten:ask-archivist', 'archivist'],
    ['kasten:open-registers', 'registers'],
    [PINNED, 'pinned'],
    ['kasten:open-desk', 'desk'],
  ] as const) {
    await command(id);
    await expect.poll(states).toMatchObject([{ page: shown }]);
  }
});

test('nothing was logged as an error', () => {
  expect(obsidian.errors).toEqual([]);
});
