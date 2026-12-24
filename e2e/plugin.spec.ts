import { createHash } from 'node:crypto';
import { chmodSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { dateVault, dayName } from './testUtils/dated-vault';
import {
  backToPane,
  CAPTURES,
  copyVault,
  installPlugin,
  openObsidian,
  restart,
  TEST_VAULT,
  type OpenedObsidian,
} from './testUtils/obsidian';

test.describe.configure({ mode: 'serial' });

let obsidian: OpenedObsidian;
let page: Page;
let obsidianStylesBefore: Record<string, string>;
let vaultBefore: Record<string, string>;
let dated: ReturnType<typeof dateVault>;
const TODAY = new Date();
const TODAYS_DAILY = `Journal/${dayName(TODAY)}.md`;

test.beforeAll(async () => {
  const vaultDir = copyVault(TEST_VAULT, 'vault');
  dated = dateVault(vaultDir, TODAY);
  vaultBefore = notesOf(vaultDir);
  obsidian = await openObsidian(vaultDir);
  ({ page } = obsidian);
  // Obsidian draws its file list after its layout is ready.
  await page.locator('.nav-file-title').first().waitFor();
  obsidianStylesBefore = await page.evaluate(obsidianStyles);
  await installPlugin(obsidian);
  await page.evaluate(() => app.commands.executeCommandById('kasten:open-desk'));
});

test.afterAll(async () => {
  await obsidian?.close();
});

// Playwright's locators look inside open shadow roots.
const pane = () => page.locator('.kasten-host');
/** The card under this heading: Kasten's cards are sections, without a name of their own. */
const card = (heading: string | RegExp) => pane().locator('section').filter({ hasText: heading });
const pile = () => card('ON THE PILE').getByRole('link');
const openFile = () => page.evaluate(() => app.workspace.getActiveFile()?.path ?? null);
const command = (id: string) => page.evaluate((name) => void app.commands.executeCommandById(name), id);
const goBack = () => command('app:go-back');
const tab = (name: string) => pane().getByRole('link', { name, exact: true });
const project = (name: string) =>
  pane()
    .locator('main')
    .getByRole('link', { name: new RegExp(`^${name}`) });
const activeTab = () => page.locator('.workspace-tab-header.mod-active');
/** What Obsidian would save of each Kasten tab. */
const tabStates = () =>
  page.evaluate(() => app.workspace.getLeavesOfType('kasten-desk').map((leaf) => leaf.getViewState().state));
const viewType = () => page.evaluate(() => app.workspace.getMostRecentLeaf()?.view.getViewType());

test("the desk shows the site's cards", async () => {
  await expect(card('DAILY ·')).toContainText('Not started yet');
  await expect(card('TO FILE')).toContainText('3 ORPHANS');
  await expect(card('LOAN CARD').getByTitle(/^[1-9]\d* notes? created in/)).toHaveCount(11);
  await expect(pile()).toHaveCount(4);
  await expect(card('MOST CITED').getByRole('listitem').first()).toHaveText('KCard catalogue7 backlinks');
  await expect(card('ON THIS DAY')).toContainText(dated.sixMonthsAgo);
  await expect(pane().getByText('QUESTION CARD')).toBeVisible();
  await expect(pane().getByRole('alert')).toHaveCount(0);
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: join(CAPTURES, 'light.png') });
});

test('reading the vault wrote nothing into it', async () => {
  await page.evaluate(() => app.commands.executeCommandById('kasten:rebuild-index'));
  await page.waitForTimeout(1_000);
  expect(notesOf(obsidian.vaultDir)).toEqual(vaultBefore);
});

test("the pane has Kasten's style, and Obsidian keeps its own", async () => {
  const drawn = await pane()
    .locator('.kasten-page')
    .evaluate((element) => {
      const { backgroundColor, fontFamily, color } = getComputedStyle(element);
      return { backgroundColor, color, fontFamily };
    });
  expect(drawn.backgroundColor).toBe('rgb(230, 223, 209)');
  expect(drawn.color).toBe('rgb(29, 26, 22)');
  expect(drawn.fontFamily).toContain('Kasten Courier Prime');
  const loaded = await page.evaluate(() =>
    [...document.fonts].filter(({ status }) => status === 'loaded').map(({ family }) => family.replaceAll('"', '')),
  );
  expect(loaded).toEqual(expect.arrayContaining(['Kasten Courier Prime', 'Kasten Space Grotesk']));
  expect(await page.evaluate(obsidianStyles)).toEqual(obsidianStylesBefore);
});

test("the pane follows Obsidian's theme", async () => {
  const desk = () => pane().locator('.kasten-page');
  await page.evaluate(() => app.changeTheme('obsidian'));
  await expect(desk()).toHaveCSS('background-color', 'rgb(40, 42, 54)');
  await page.screenshot({ path: join(CAPTURES, 'dark.png') });
  await page.evaluate(() => app.changeTheme('moonstone'));
  await expect(desk()).toHaveCSS('background-color', 'rgb(230, 223, 209)');
});

test('the pane follows its own width, not the window', async () => {
  const onOneRow = async () => {
    const tops = await Promise.all(
      [pane().locator('form'), card('DAILY ·')].map((shown) =>
        shown.evaluate((node) => node.getBoundingClientRect().top),
      ),
    );
    return tops[0] === tops[1];
  };
  await page.setViewportSize({ width: 1600, height: 1000 });
  await expect.poll(onOneRow).toBe(true);
  await page.screenshot({ path: join(CAPTURES, 'wide.png') });
  await page.evaluate(async () => {
    await app.workspace.getLeaf('split').openFile(app.vault.getFileByPath('Welcome.md')!);
  });
  await expect.poll(onOneRow).toBe(false);
  await page.screenshot({ path: join(CAPTURES, 'narrow.png') });
  await page.evaluate(() => app.workspace.detachLeavesOfType('markdown'));
  await expect.poll(onOneRow).toBe(true);
});

test("a click opens the note in the desk's tab, and Back returns to the desk", async () => {
  await card('MOST CITED').getByRole('link', { name: 'Zettelkasten' }).click();
  await expect.poll(openFile).toBe('Knowledge/Zettelkasten.md');
  await expect(pane()).toHaveCount(0);
  await backToPane(page);
  await expect(card('MOST CITED')).toBeVisible();
});

test('a click with Cmd held down opens the note in a new tab, beside the desk', async () => {
  await card('MOST CITED')
    .getByRole('link', { name: 'Mundaneum' })
    .click({ modifiers: ['ControlOrMeta'] });
  await expect.poll(openFile).toBe('Knowledge/Mundaneum.md');
  expect(await page.evaluate(() => app.workspace.getLeavesOfType('kasten-desk').length)).toBe(1);
  await page.evaluate(() => app.workspace.detachLeavesOfType('markdown'));
  await expect.poll(viewType).toBe('kasten-desk');
});

test('the desk behind another tab is worked out again only once it is in sight', async () => {
  const lastMeasure = (name: string) =>
    page.evaluate((of) => performance.getEntriesByName(of).at(-1)?.startTime ?? 0, name);
  await card('MOST CITED')
    .getByRole('link', { name: 'Mundaneum' })
    .click({ modifiers: ['ControlOrMeta'] });
  await expect.poll(openFile).toBe('Knowledge/Mundaneum.md');
  const [deskBefore, updateBefore] = [await lastMeasure('kasten:desk'), await lastMeasure('kasten:update')];
  await page.evaluate(async () => void (await app.vault.create('Behind.md', '')));
  await expect.poll(() => lastMeasure('kasten:update')).toBeGreaterThan(updateBefore);
  expect(await lastMeasure('kasten:desk')).toBe(deskBefore);

  await page.evaluate(() => app.workspace.setActiveLeaf(app.workspace.getLeavesOfType('kasten-desk')[0]!));
  await expect(pile().first()).toContainText('Behind');
  expect(await lastMeasure('kasten:desk')).toBeGreaterThan(deskBefore);
  await page.evaluate(async () => {
    app.workspace.detachLeavesOfType('markdown');
    await app.vault.delete(app.vault.getFileByPath('Behind.md')!);
  });
  await expect(pile().first()).not.toContainText('Behind');
});

test('the tabs go from the desk to the projects, and Back and Forward follow', async () => {
  await expect(tab('The desk')).toHaveAttribute('aria-current', 'page');
  await tab('The projects').click();
  await expect(project('Reading list')).toContainText('2 tasks');
  await expect(project('Exhibition')).toContainText('0 tasks');
  await tab('The projects').click();
  await goBack();
  await expect(card('MOST CITED')).toBeVisible();
  await command('app:go-forward');
  await expect(project('Reading list')).toBeVisible();
});

test('a project done in part shows it, and a loose note of the projects folder opens from the list', async () => {
  await page.evaluate(async () => {
    const task = app.vault.getFileByPath('Projects/Reading list/As we may think.md')!;
    await app.vault.process(task, (text) => text.replace('status: read', 'status: Done'));
    await app.vault.create('Projects/Ideas for later.md', '');
  });
  await expect(project('Reading list')).toContainText('1 done');
  await page.screenshot({ path: join(CAPTURES, 'projects.png') });
  await pane()
    .getByRole('link', { name: /Ideas for later/ })
    .click();
  await expect.poll(openFile).toBe('Projects/Ideas for later.md');
  await backToPane(page);
  await expect(project('Reading list')).toBeVisible();
  await page.evaluate(() => app.vault.delete(app.vault.getFileByPath('Projects/Ideas for later.md')!));
});

test('a project created from the list has its folder, its note and its Bases file, and opens', async () => {
  const before = notesOf(obsidian.vaultDir);
  await pane().getByRole('textbox', { name: 'Project name' }).pressSequentially('Summer: show');
  await page.keyboard.press('Enter');
  await expect(pane().getByRole('heading', { name: 'Summer show' })).toBeVisible();
  await expect(activeTab()).toHaveText('Summer show');
  const created = Object.keys(notesOf(obsidian.vaultDir)).filter((path) => !(path in before));
  expect(created.toSorted()).toEqual(['Projects/Summer show/Summer show.base', 'Projects/Summer show/Summer show.md']);
  await goBack();
  await expect(project('Summer show')).toContainText('0 tasks');
  await expect(activeTab()).toHaveText('Kasten');

  await page.evaluate(() =>
    app.workspace.getLeaf('tab').openFile(app.vault.getFileByPath('Projects/Summer show/Summer show.base')!),
  );
  await expect(page.locator('.workspace-leaf.mod-active .bases-view')).toBeVisible();
  await page.evaluate(() => app.workspace.detachLeavesOfType('bases'));
});

test('a project whose name is taken is refused with the reason, and nothing is written', async () => {
  const before = notesOf(obsidian.vaultDir);
  await pane().getByRole('textbox', { name: 'Project name' }).fill('summer SHOW');
  await pane().getByRole('button', { name: 'Create the project' }).click();
  await expect(pane().getByRole('alert')).toHaveText('A project already goes by that name.');
  expect(notesOf(obsidian.vaultDir)).toEqual(before);
  await page.evaluate(() => app.vault.delete(app.vault.getFolderByPath('Projects/Summer show')!, true));
  await expect(project('Summer show')).toHaveCount(0);
});

test('Cmd and a click open a page in a new tab, and the commands take the tab already on theirs', async () => {
  const board = { page: 'project', name: 'Reading list', view: 'board' };
  await project('Reading list').click({ modifiers: ['ControlOrMeta'] });
  await expect.poll(tabStates).toEqual([{ page: 'projects' }, board]);
  await expect(activeTab()).toHaveText('Reading list');

  await command('kasten:open-projects');
  await expect(activeTab()).toHaveText('Kasten');
  expect(await tabStates()).toEqual([{ page: 'projects' }, board]);

  await command('kasten:open-desk');
  await expect.poll(tabStates).toEqual([{ page: 'desk' }, board]);
  await goBack();
  await expect.poll(tabStates).toEqual([{ page: 'projects' }, board]);
});

test('the tabs open again where they were, and one saved before there were pages on the desk', async () => {
  await page.evaluate(() =>
    app.workspace.getLeaf('tab').setViewState({ type: 'kasten-desk', state: {}, active: true }),
  );
  await expect(card('MOST CITED')).toBeVisible();
  const states = [{ page: 'projects' }, { page: 'desk' }, { page: 'project', name: 'Reading list', view: 'board' }];
  await expect.poll(tabStates).toEqual(states);
  await expect(() => expect(savedTabStates()).toEqual(states)).toPass();
  await restart(obsidian);
  await expect(card('MOST CITED')).toBeVisible();
  expect(await tabStates()).toEqual(states);

  await command('kasten:open-projects');
  await expect(project('Reading list')).toBeVisible();
  await page.evaluate(() => {
    for (const leaf of app.workspace.getLeavesOfType('kasten-desk').slice(1)) leaf.detach();
  });
  await command('kasten:open-desk');
  await expect(card('MOST CITED')).toBeVisible();
});

test('a link to a note deleted just before says so, and does not create it again', async () => {
  await page.evaluate(async () => void (await app.vault.create('Ideas/Short lived.md', '')));
  await expect(pile().first()).toContainText('Short lived');
  await pile()
    .first()
    .evaluate(async (link: HTMLElement) => {
      await app.vault.delete(app.vault.getFileByPath('Ideas/Short lived.md')!);
      link.click();
    });
  await expect(page.locator('.notice')).toContainText('no longer in the vault');
  await expect(pile().first()).not.toContainText('Short lived');
  expect(existsSync(join(obsidian.vaultDir, 'Ideas/Short lived.md'))).toBe(false);
  expect(await viewType()).toBe('kasten-desk');
});

test('a note created, modified, renamed then deleted in Obsidian reaches the pane', async () => {
  await page.evaluate(async () => void (await app.vault.create('Inbox.md', 'A thought.')));
  await expect(card('TO FILE')).toContainText('4 ORPHANS');
  await expect(pile().first()).toContainText('Inbox');

  await page.evaluate(() => app.vault.modify(app.vault.getFileByPath('Knowledge/Marginalia.md')!, 'Changed.'));
  await expect(pile().first()).toContainText('Marginalia');

  await page.evaluate(() => app.fileManager.renameFile(app.vault.getFileByPath('Inbox.md')!, 'Ideas/Thought.md'));
  await expect(pile().nth(1)).toContainText('IdeasThought');

  await page.evaluate(() => app.vault.delete(app.vault.getFileByPath('Ideas/Thought.md')!));
  await expect(card('TO FILE')).toContainText('4 ORPHANS');
  await expect(pile().nth(1)).not.toContainText('Thought');
});

test('a note written by another program reaches the pane', async () => {
  writeFileSync(join(obsidian.vaultDir, 'From outside.md'), 'Written by a script.');
  await expect(pile().first()).toContainText('From outside');
  await page.evaluate(() => app.vault.delete(app.vault.getFileByPath('From outside.md')!));
  await expect(pile().first()).not.toContainText('From outside');
});

test('a folder renamed then deleted is one update each', async () => {
  const updates = await countUpdates(page);
  const cited = card('MOST CITED').getByRole('listitem');
  await page.evaluate(() => app.fileManager.renameFile(app.vault.getFolderByPath('Projects')!, 'Works'));
  await expect(cited.filter({ hasText: 'Exhibition' })).toHaveText('WExhibition2 backlinks');
  expect(await updates()).toBe(1);
  await page.evaluate(() => app.vault.delete(app.vault.getFolderByPath('Works')!, true));
  await expect(cited.filter({ hasText: 'Exhibition' })).toHaveCount(0);
  expect(await updates()).toBe(2);
});

test('a note that cannot be read is named and left out, and the desk goes on', async () => {
  const unreadable = join(obsidian.vaultDir, 'Locked.md');
  writeFileSync(unreadable, 'Nobody reads this.', { mode: 0o000 });
  const alert = pane().getByRole('alert');
  await expect(alert).toContainText('One note that cannot be read is missing from Kasten.');
  await expect(alert.getByRole('listitem')).toHaveText('Locked.md');
  await page.evaluate(async () => void (await app.vault.create('Ideas/After.md', '')));
  await expect(pile().first()).toContainText('After');
  await page.screenshot({ path: join(CAPTURES, 'left-out.png') });

  await page.evaluate(() => app.commands.executeCommandById('kasten:rebuild-index'));
  await page.waitForTimeout(1_000);
  await expect(alert).toContainText('Locked.md');
  chmodSync(unreadable, 0o644);
  await alert.getByRole('button', { name: 'Read the whole vault again' }).click();
  await expect(alert).toHaveCount(0);
  await expect(pile().filter({ hasText: 'Locked' })).toHaveCount(1);
});

test("the daily button creates today's from Obsidian's template, opens it, and writes nothing else", async () => {
  const before = notesOf(obsidian.vaultDir);
  await pane().getByRole('button', { name: "Today's daily" }).click();
  await expect.poll(openFile).toBe(TODAYS_DAILY);
  const day = new Intl.DateTimeFormat('en', { weekday: 'long' }).format(TODAY);
  const month = new Intl.DateTimeFormat('en', { month: 'long' }).format(TODAY);
  const written = readFileSync(join(obsidian.vaultDir, TODAYS_DAILY), 'utf8');
  expect(written).toBe(`# ${day} ${TODAY.getDate()} ${month}\n\nThree lines:\n`);
  const { [TODAYS_DAILY]: daily, ...others } = notesOf(obsidian.vaultDir);
  expect(daily).toBeDefined();
  expect(others).toEqual(before);

  await backToPane(page);
  await expect(card('DAILY ·')).toContainText('Already started');
  await expect(card('DAILY ·').getByRole('button')).toHaveCount(0);
  await card('DAILY ·').getByRole('link', { name: "Today's daily" }).click();
  await expect.poll(openFile).toBe(TODAYS_DAILY);
  await backToPane(page);
  await expect(card('DAILY ·')).toBeVisible();
});

test('the daily is created in the folders its format names, as they are set in Obsidian now', async () => {
  await page.evaluate((path) => app.vault.delete(app.vault.getFileByPath(path)!), TODAYS_DAILY);
  const saved = JSON.stringify({ folder: 'Journal', format: 'YYYY/MM/[Day] DD', template: 'Templates/Gone' });
  const settingsFile = join(obsidian.vaultDir, '.obsidian/daily-notes.json');
  writeFileSync(settingsFile, saved);
  const button = pane().getByRole('button', { name: "Today's daily" });
  await button.click();
  await expect(card('DAILY ·').getByRole('alert')).toContainText('Its template');

  writeFileSync(settingsFile, saved.replace('Gone', 'Daily'));
  await button.click();
  const [year, month, day] = dayName(TODAY).split('-');
  await expect.poll(openFile).toBe(`Journal/${year}/${month}/Day ${day}.md`);
  await backToPane(page);
});

test("the daily card follows Obsidian's settings once the user is back on the desk", async () => {
  const turnOnAgain = turnDailyNotesOff();
  await comeBackTo(page);
  await expect(card('DAILY ·')).toContainText('Turn on Daily notes in Obsidian');

  await page.evaluate(() => void app.workspace.getLeaf('tab'));
  turnOnAgain();
  await page.evaluate(() => app.commands.executeCommandById('kasten:open-desk'));
  await expect(card('DAILY ·')).toContainText('Already started');

  await pile().first().click();
  await expect.poll(openFile).not.toBeNull();
  const turnOnOnceMore = turnDailyNotesOff();
  await backToPane(page);
  await expect(card('DAILY ·')).toContainText('Turn on Daily notes in Obsidian');
  turnOnOnceMore();
  await comeBackTo(page);
  await expect(card('DAILY ·')).toContainText('Already started');
});

test("the daily follows Obsidian's settings when their folder has another name", async () => {
  const daily = `Renamed/${dayName(TODAY)}.md`;
  mkdirSync(join(obsidian.vaultDir, '.obsidian-renamed'));
  writeFileSync(
    join(obsidian.vaultDir, '.obsidian-renamed/daily-notes.json'),
    JSON.stringify({ folder: 'Renamed', format: 'YYYY-MM-DD' }),
  );
  const usual = await page.evaluate(() => app.vault.configDir);
  const nameConfigDir = (name: string) => page.evaluate((configDir) => void (app.vault.configDir = configDir), name);
  await nameConfigDir('.obsidian-renamed');
  try {
    await page.evaluate(() => app.commands.executeCommandById('kasten:rebuild-index'));
    await card('DAILY ·').getByRole('button', { name: 'Start the first one' }).click();
    await expect.poll(openFile).toBe(daily);
  } finally {
    await nameConfigDir(usual);
  }
  await backToPane(page);
  await page.evaluate((path) => app.vault.delete(app.vault.getFileByPath(path)!), daily);
  await page.evaluate(() => app.commands.executeCommandById('kasten:rebuild-index'));
});

test('the settings give drawers, shelves, pinned tabs and excluded folders, refuse a wrong value and keep the desk', async () => {
  const settings = await openSettings();
  const list = (heading: string) =>
    settings.locator('.setting-group').filter({ has: settings.getByText(heading, { exact: true }) });
  const add = async (button: string, folder: string) => {
    await settings.getByLabel(button).click();
    await settings.locator('.prompt-input').fill(folder);
    await settings.locator('.prompt-input').press('Enter');
    await expect(settings.locator('.prompt')).toHaveCount(0);
  };
  await add('Add a drawer', 'Knowledge');
  await add('Add a drawer', 'Ideas');
  await add('Add a shelf', 'To publish');
  await add('Pin a folder', 'Ideas');
  await add('Exclude a folder', 'Recipes');
  await list('Drawers').getByLabel('Name').first().fill('What I know');
  await list('Drawers').getByLabel('Letter on its cards').first().fill('W');
  await list('Shelves').getByLabel('Format of the date').fill('YYYY-MM-DD');
  await list('Pinned tabs').getByLabel('Name').fill('Loose ends');
  await expect(list('Header tabs').locator('.setting-item').last()).toContainText('Loose ends');
  // Tall enough for every list.
  await settings.setViewportSize({ width: 900, height: 1060 });
  await list('Drawers').scrollIntoViewIfNeeded();
  await settings.screenshot({ path: join(CAPTURES, 'settings.png') });

  await expect(card('MOST CITED').getByRole('listitem').first()).toContainText('WCard catalogue');
  await expect(pane().getByRole('navigation', { name: 'Sections' }).getByRole('link').last()).toHaveText('Loose ends');
  await expect(card('TO PUBLISH').getByRole('listitem')).toHaveText([
    '2026-11-03 Why cards',
    '2030-01-15 The last drawer',
  ]);
  await expect(card('TO PUBLISH')).toContainText('past their date');
  await page.evaluate(() => app.vault.modify(app.vault.getFileByPath('Recipes/Onion soup.md')!, 'Two hours.'));
  await page.waitForTimeout(1_000);
  await expect(pile().filter({ hasText: 'Onion soup' })).toHaveCount(0);

  await list('Drawers').getByLabel('Letter on its cards').first().fill('Wh');
  await expect(list('Drawers')).toContainText('One letter only.');
  await settings.screenshot({ path: join(CAPTURES, 'settings-refused.png') });
  await expect(() =>
    expect(savedSettings().drawers).toEqual([
      { folder: 'Knowledge', label: 'What I know', key: 'W' },
      { folder: 'Ideas', label: 'Ideas' },
    ]),
  ).toPass();
  await expect(card('MOST CITED').getByRole('listitem').first()).toContainText('WCard catalogue');

  await list('Drawers').getByLabel('Name').first().fill('All I know');
  await add('Add a drawer', 'To publish');
  await expect(() =>
    expect(savedSettings().drawers).toMatchObject([
      { label: 'All I know' },
      { label: 'Ideas' },
      { label: 'To publish' },
    ]),
  ).toPass();
  await list('Drawers').getByLabel('Delete').last().click();
  await expect(() => expect(savedSettings().drawers).toHaveLength(2)).toPass();
  await settings.close();
});

test('the settings of the projects change the list at once, refuse what the vault does not hold, and are kept', async () => {
  await page.evaluate(async () => {
    for (const folder of ['Shows', 'Shows/Posters', 'Shows/Posters/Things to do']) await app.vault.createFolder(folder);
    await app.vault.create('Shows/Posters/Draw.md', '---\nstatus: Open\n---');
    await app.vault.create('Shows/Posters/Print.md', '---\nstatus: Closed\n---');
    await app.vault.create('Templates/Task.md', '---\nstatus:\n---');
  });
  const settings = await openSettings();
  const row = (name: string) =>
    settings.locator('.setting-item').filter({ has: settings.getByText(name, { exact: true }) });
  const field = (name: string) => row(name).locator('input');
  const fill = async (name: string, value: string) => {
    await field(name).fill(value);
    await field(name).blur();
  };
  await expect(field('Projects folder')).toHaveAttribute('placeholder', 'Projects');
  await fill('Projects folder', 'Shows');
  await fill('Tasks folder', 'Things to do');
  await row('General template').locator('.combobox-button').click();
  await settings.keyboard.type('Templates/Task');
  await expect(settings.locator('.suggestion-item')).toHaveText('Templates/Task');
  await settings.keyboard.press('Enter');
  await expect(row('General template').locator('.combobox-button-label')).toContainText('Task');
  await row('Task templates').getByRole('combobox').selectOption({ label: 'One for every task' });
  await fill('Board columns', 'Open, Closed');
  await fill('Start on the timeline', 'begins');
  // High enough for the README's picture to hold every field of the group.
  await settings.setViewportSize({ width: 900, height: 800 });
  await row('Projects folder').scrollIntoViewIfNeeded();
  await settings.screenshot({ path: join(CAPTURES, 'settings-projects.png') });

  await command('kasten:open-projects');
  await expect(project('Posters')).toContainText('2 tasks');
  await expect(project('Posters')).toContainText('1 done');

  await fill('Projects folder', 'Nowhere');
  await expect(row('Projects folder')).toContainText('The vault has no folder “Nowhere”.');
  await fill('Board columns', 'Open, Open');
  await expect(row('Board columns')).toContainText('“Open” is there twice.');
  await row('Projects folder').scrollIntoViewIfNeeded();
  await settings.screenshot({ path: join(CAPTURES, 'settings-projects-refused.png') });
  await expect(field('Projects folder')).toHaveValue('Nowhere');
  await expect(project('Posters')).toContainText('1 done');
  await expect(() =>
    expect(savedSettings()).toMatchObject({
      projectsFolder: 'Shows',
      tasksFolder: 'Things to do',
      taskTemplate: 'Templates/Task.md',
      templateMode: 'single',
      columns: ['Open', 'Closed'],
      timelineStart: 'begins',
      timelineEnd: '',
    }),
  ).toPass();

  await row('General template').locator('.combobox-button').click();
  await settings.keyboard.type('Welcome');
  await expect(settings.locator('.suggestion-item')).toHaveText('Welcome');
  await settings.keyboard.press('Enter');
  await expect(() => expect(savedSettings()).toMatchObject({ taskTemplate: 'Welcome.md' })).toPass();
  await fill('Projects folder', '');
  await row('General template').locator('.combobox-clear-button').click();
  await expect(() => expect(savedSettings()).toMatchObject({ projectsFolder: '', taskTemplate: '' })).toPass();
  await expect(project('Posters')).toHaveCount(0);
  await settings.close();
  await page.evaluate(() => app.vault.delete(app.vault.getFolderByPath('Shows')!, true));
  await command('kasten:open-desk');
});

test('a settings file synced while the settings are open is drawn at once, so a name goes to its own row', async () => {
  const settings = await openSettings();
  const names = settings.locator('.setting-group').filter({ hasText: 'Drawers' }).getByLabel('Name');
  await expect(names.first()).toHaveValue('All I know');
  const { drawers, ...others } = savedSettings();
  const file = join(obsidian.vaultDir, '.obsidian/plugins/kasten/data.json');
  writeFileSync(file, JSON.stringify({ ...others, drawers: (drawers as unknown[]).toReversed() }));
  await expect(names.first()).toHaveValue('Ideas');
  await names.first().fill('My ideas');
  await expect(() =>
    expect(savedSettings().drawers).toMatchObject([
      { folder: 'Ideas', label: 'My ideas' },
      { folder: 'Knowledge', label: 'All I know' },
    ]),
  ).toPass();
  await settings.close();
});

test('a settings file with a mistake in it leaves the rest in force, and the settings say which', async () => {
  const file = join(obsidian.vaultDir, '.obsidian/plugins/kasten/data.json');
  writeFileSync(file, JSON.stringify({ ...savedSettings(), excludedFolders: ['../Elsewhere'], shelves: 'none' }));
  await page.evaluate(async () => {
    await app.plugins.disablePluginAndSave('kasten');
    await app.plugins.enablePluginAndSave('kasten');
    app.commands.executeCommandById('kasten:open-desk');
  });
  await expect(card('MOST CITED').getByRole('listitem').first()).toContainText('WCard catalogue');
  await expect(card('TO PUBLISH')).toHaveCount(0);
  const settings = await openSettings();
  await expect(settings.getByText('excludedFolders, 1: “../Elsewhere” names no visible folder')).toBeVisible();
  await expect(settings.getByText('shelves: This is not a list.')).toBeVisible();
  await settings.close();
});

test("the pane keeps its style in a window of its own, and follows Obsidian's settings there", async () => {
  const opened = page.context().waitForEvent('page');
  await page.evaluate(() => {
    const [leaf] = app.workspace.getLeavesOfType('kasten-desk');
    if (leaf) app.workspace.moveLeafToPopout(leaf);
  });
  const popout = await opened;
  const desk = popout.locator('.kasten-host .kasten-page');
  await expect(desk).toHaveCSS('background-color', 'rgb(230, 223, 209)');
  await expect(popout.locator('.kasten-host').getByText('MOST CITED')).toBeVisible();

  await popout.locator('.kasten-host').getByRole('link', { name: 'The projects' }).click();
  await expect(desk.getByRole('heading', { name: 'The projects' })).toBeVisible();
  await popout.locator('.kasten-host').getByRole('link', { name: 'The desk' }).click();
  await expect(desk.getByText('MOST CITED')).toBeVisible();

  const turnOnAgain = turnDailyNotesOff();
  await comeBackTo(popout);
  await expect(desk).toContainText('Turn on Daily notes in Obsidian');
  turnOnAgain();
  await comeBackTo(popout);
  await expect(desk).not.toContainText('Turn on Daily notes in Obsidian');

  const closed = popout.waitForEvent('close');
  await page.evaluate(() => app.workspace.detachLeavesOfType('kasten-desk'));
  await closed;
});

test('the plugin can be turned off with its pane open, and on again', async () => {
  await page.evaluate(() => app.commands.executeCommandById('kasten:open-desk'));
  await expect(card('MOST CITED')).toBeVisible();
  await page.evaluate(() => app.plugins.disablePluginAndSave('kasten'));
  await expect(pane()).toHaveCount(0);
  await page.evaluate(async () => void (await app.vault.create('While off.md', '')));
  await page.evaluate(() => app.plugins.enablePluginAndSave('kasten'));
  await page.evaluate(() => app.commands.executeCommandById('kasten:open-desk'));
  await expect(pile().first()).toContainText('While off');
});

test('the desk, its settings and its dates speak French when Obsidian does', async () => {
  await page.evaluate(() => localStorage.setItem('language', 'fr'));
  await restart(obsidian);
  await page.evaluate(() => app.commands.executeCommandById('kasten:open-desk'));
  await expect(card('LES PLUS CITÉES')).toBeVisible();
  await expect(tab('Les projets')).toBeVisible();
  const month = new Intl.DateTimeFormat('fr', { month: 'long', year: 'numeric' }).format(TODAY);
  await expect(card('FICHE DE PRÊT').getByTitle(`en ${month}`)).toBeVisible();
  await page.screenshot({ path: join(CAPTURES, 'french.png') });
  const settings = await openSettings();
  await expect(settings.getByText('Dossiers exclus')).toBeVisible();
  await settings.close();
});

test('nothing was logged as an error, but the note that could not be read', () => {
  expect(obsidian.errors.filter((error) => !error.includes('Locked.md'))).toEqual([]);
});

/** As Obsidian's settings would write it. Returns what puts the files back. */
function turnDailyNotesOff(): () => void {
  const dailySettings = join(obsidian.vaultDir, '.obsidian/daily-notes.json');
  const corePlugins = join(obsidian.vaultDir, '.obsidian/core-plugins.json');
  const before = { daily: readFileSync(dailySettings), core: readFileSync(corePlugins) };
  rmSync(dailySettings);
  writeFileSync(corePlugins, JSON.stringify({ 'daily-notes': false }));
  return () => {
    writeFileSync(corePlugins, before.core);
    writeFileSync(dailySettings, before.daily);
  };
}

/** Playwright makes a window believe it always has the focus: coming back to it has to be told. */
function comeBackTo(target: Page): Promise<boolean> {
  return target.evaluate(() => window.dispatchEvent(new Event('focus')));
}

/** Obsidian opens its settings in a window of their own. */
async function openSettings(): Promise<Page> {
  const opened = page.context().waitForEvent('page');
  await page.evaluate(() => {
    app.setting.open();
    app.setting.openTabById('kasten');
  });
  const settings = await opened;
  await settings.waitForLoadState();
  return settings;
}

/** Of each Kasten tab in the layout Obsidian opens next, which it writes a moment after the tabs change. */
function savedTabStates(): unknown[] {
  const layout = readFileSync(join(obsidian.vaultDir, '.obsidian/workspace.json'), 'utf8');
  const states: unknown[] = [];
  JSON.parse(layout, (_, part: { type?: string; state?: unknown } | null) => {
    if (part?.type === 'kasten-desk') states.push(part.state);
    return part;
  });
  return states;
}

/** Fails while Obsidian is still writing the file: to be read inside `toPass`, unless nothing has just changed. */
function savedSettings(): Record<string, unknown> {
  const file = join(obsidian.vaultDir, '.obsidian/plugins/kasten/data.json');
  return JSON.parse(readFileSync(file, 'utf8')) as Record<string, unknown>;
}

/** Every file of the vault but Obsidian's own, which it writes as its windows move. */
function notesOf(vaultDir: string): Record<string, string> {
  const files = readdirSync(vaultDir, { recursive: true, withFileTypes: true }).filter((entry) => entry.isFile());
  const paths = files.map((entry) => join(entry.parentPath, entry.name)).filter((path) => !/\/\.obsidian\//.test(path));
  return Object.fromEntries(
    paths.map((path) => [relative(vaultDir, path), createHash('sha1').update(readFileSync(path)).digest('hex')]),
  );
}

async function countUpdates(window: Page): Promise<() => Promise<number>> {
  await window.evaluate(() => {
    Object.assign(globalThis, { kastenUpdates: 0 });
    new PerformanceObserver((list) => {
      const counter = globalThis as unknown as { kastenUpdates: number };
      counter.kastenUpdates += list.getEntriesByName('kasten:update').length;
    }).observe({ entryTypes: ['measure'] });
  });
  return () => window.evaluate(() => (globalThis as unknown as { kastenUpdates: number }).kastenUpdates);
}

function obsidianStyles(): Record<string, string> {
  const selectors = ['body', '.workspace-ribbon', '.nav-files-container', '.nav-file-title', '.workspace-tab-header'];
  const names = ['fontFamily', 'fontSize', 'color', 'backgroundColor', 'padding', 'lineHeight', 'boxSizing'] as const;
  const styles: Record<string, string> = {};
  for (const selector of selectors) {
    const element = document.querySelector(selector);
    if (!element) continue;
    const computed = getComputedStyle(element);
    for (const name of names) styles[`${selector} ${name}`] = computed[name];
  }
  return styles;
}
