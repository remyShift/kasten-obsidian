import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { dayName } from './testUtils/dated-vault';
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
import { addPluginFolders, OFFERS, offerPath, PLANNING, TIMETABLE, WEEK } from './testUtils/plugin-folders';

test.describe.configure({ mode: 'serial' });

let obsidian: OpenedObsidian;
let page: Page;
const TODAY = new Date();
const ACME = 'Acme - Frontend developer';

test.beforeAll(async () => {
  const vault = copyVault(TEST_VAULT, 'plugin-pages');
  addPluginFolders(vault, TODAY);
  obsidian = await openObsidian(vault);
  ({ page } = obsidian);
  await page.setViewportSize({ width: 1500, height: 1000 });
  await installPlugin(obsidian);
  await page.evaluate(() => app.commands.executeCommandById('kasten:open-desk'));
});

test.afterAll(async () => {
  await obsidian?.close();
});

const pane = (window = page) => window.locator('.kasten-host');
const tab = (name: string) =>
  pane().getByRole('navigation', { name: 'Sections' }).getByRole('link', { name, exact: true });
const command = (id: string) => page.evaluate((name) => app.commands.executeCommandById(name), id);
const onDisk = (path: string) => readFileSync(join(obsidian.vaultDir, path), 'utf8');
const status = (title: string) => pane().getByRole('combobox', { name: `Status of ${title}` });
const arrivalDay = (arrivals: string) => pane().getByRole('button', { name: `· ${arrivals}` });
const slot = (name: string | RegExp, window = page) => pane(window).getByRole('button', { name });
const form = () => pane().getByRole('dialog');
const field = (settings: Page, name: string) =>
  settings.locator('.setting-item').filter({ has: settings.getByText(name, { exact: true }) });
const turn = (settings: Page, name: string) => field(settings, name).locator('.checkbox-container').click();
const capture = (name: string) => page.screenshot({ path: join(CAPTURES, `${name}.png`) });
const stillness = () => page.waitForTimeout(500);
const openFile = () => page.evaluate(() => app.workspace.getActiveFile()?.path ?? null);

test('a page has no tab and no command before it is turned on and has a folder', async () => {
  await expect(pane().getByText('ON THE PILE')).toBeVisible();
  await expect(tab('Tracking')).toHaveCount(0);
  const isOffered = await page.evaluate(() => app.commands.commands['kasten:open-tracking']?.checkCallback?.(true));
  expect(isOffered).toBe(false);
});

test('the settings give each its folder, typed letter by letter, and its tab comes at once', async () => {
  const settings = await openSettings(page);
  await settings.setViewportSize({ width: 900, height: 1000 });
  const folder = field(settings, 'Folder to track').locator('input');
  await expect(folder).toBeHidden();
  await turn(settings, 'Turn the tracking on');
  await folder.click();
  await folder.pressSequentially(OFFERS);
  await expect(folder).toHaveValue(OFFERS);
  await turn(settings, 'Turn the timetable on');
  await expect(tab('Timetable')).toHaveCount(0);
  await field(settings, 'Folder of the timetable').locator('input').fill(PLANNING);
  await expect(tab('Tracking')).toBeVisible();
  await expect(tab('Timetable')).toBeVisible();
  const list = settings.locator('.setting-group').filter({ has: settings.getByText('Header tabs', { exact: true }) });
  await expect(list.locator('.setting-item').last()).toContainText('Timetable');
  await field(settings, 'Folder to track').scrollIntoViewIfNeeded();
  await settings.mouse.click(5, 990);
  await settings.screenshot({ path: join(CAPTURES, 'settings-plugins.png') });
  await settings.close();
});

test('the tracking lists what arrived, day by day, and changes a status with its line of history', async () => {
  await tab('Tracking').click();
  await expect(arrivalDay('2 arrivals')).toBeVisible();
  await expect(status(ACME)).toBeHidden();
  await arrivalDay('2 arrivals').click();
  await arrivalDay('1 arrival').click();
  await expect(status(ACME)).toHaveValue('Applied');
  await expect(pane().getByRole('button', { name: /Follow-ups/ })).toContainText('1');
  await pane()
    .getByRole('button', { name: `Details for ${ACME}` })
    .click();
  await expect(pane().getByText('https://example.com/acme')).toBeVisible();
  await stillness();
  await capture('tracking');
  await status(ACME).selectOption('Interview');
  await expect(() =>
    expect(onDisk(offerPath(ACME))).toMatch(
      new RegExp(`^---\\nstatus: Interview\\n[^]*- "?${dayName(TODAY)} Interview"?\\n---`),
    ),
  ).toPass();
  await expect(status(ACME)).toBeEnabled();
  await expect(status(ACME)).toHaveValue('Interview');
});

test('the date of a status is written in the property its project note names', async () => {
  const interviewDay = pane().getByLabel(`interview of ${ACME}`);
  await interviewDay.fill('2027-01-05');
  await expect(() => expect(onDisk(offerPath(ACME))).toMatch(/^interview: "?2027-01-05"?$/m)).toPass();
  await expect(interviewDay).toBeEnabled();
  await expect(interviewDay).toHaveValue('2027-01-05');
  await stillness();
  await capture('tracking-date');
});

test('the tracking narrows by a status and by a search typed letter by letter, and unfolds the days they keep', async () => {
  const found = pane().getByRole('button', { name: /^Found: / });
  const beta = status('Beta - Fullstack developer');
  await arrivalDay('2 arrivals').click();
  await expect(beta).toBeHidden();
  await found.click();
  await expect(status(ACME)).toHaveCount(0);
  await expect(beta).toBeVisible();
  await found.click();
  await expect(beta, 'folded as before the filter').toBeHidden();
  await expect(status(ACME), 'unfolded as before the filter').toBeVisible();
  const search = pane().getByRole('searchbox', { name: 'Search the notes' });
  await search.pressSequentially('lyon front');
  await expect(search).toHaveValue('lyon front');
  await expect(beta).toHaveCount(0);
  await expect(status(ACME)).toBeVisible();
  await stillness();
  await capture('tracking-search');
  await search.fill('');
  await expect(status(ACME)).toBeVisible();
  await expect(beta).toBeHidden();
  await arrivalDay('2 arrivals').click();
  await expect(beta).toBeVisible();
});

test('the tracking follows a change made outside, and refuses one over it', async () => {
  const path = offerPath('Beta - Fullstack developer');
  writeFileSync(join(obsidian.vaultDir, path), onDisk(path).replace('status: Found', 'status: Applied'));
  await expect(status('Beta - Fullstack developer')).toHaveValue('Applied');

  await page.evaluate(async (note) => {
    const file = app.vault.getFileByPath(note)!;
    await app.vault.process(file, (text) => text.replace('status: Applied', 'status: Rejected'));
    const select = [...document.querySelector('.kasten-host')!.shadowRoot!.querySelectorAll('select')].find(
      (one) => one.getAttribute('aria-label') === 'Status of Beta - Fullstack developer',
    )!;
    select.value = 'Interview';
    select.dispatchEvent(new Event('change', { bubbles: true }));
  }, path);
  await expect(pane().getByRole('alert')).toContainText('it now reads “Rejected”');
  expect(onDisk(path)).toContain('status: Rejected');
});

test('a note opens in the tab, and Back returns to the tracking', async () => {
  await pane().getByRole('link', { name: ACME }).click();
  await expect.poll(openFile).toBe(offerPath(ACME));
  await backToPane(page);
  await arrivalDay('1 arrival').click();
  await expect(status(ACME)).toBeVisible();
});

test('an address opens in the browser, never in Obsidian', async () => {
  await page.evaluate(() => {
    const { open } = window;
    const opened: string[] = [];
    const once = (url: string) => {
      opened.push(url);
      Object.assign(window, { open });
    };
    Object.assign(window, { opened, open: once });
  });
  await pane().getByRole('link', { name: 'link ↗' }).first().click();
  const opened = await page.evaluate(() => (window as unknown as { opened: string[] }).opened);
  expect(opened).toEqual(['https://example.com/acme']);
});

test('the timetable fills the pane, and only its grid scrolls', async () => {
  await tab('Timetable').click();
  await expect(slot(/^Write, Monday/)).toBeVisible();
  const { overflow, bottom } = await page.evaluate(() => {
    const scroller = document.querySelector('.kasten-host')!.shadowRoot!.querySelector('.kasten-scroll')!;
    const grid = scroller.querySelector('main section')!.getBoundingClientRect();
    return {
      overflow: scroller.scrollHeight - scroller.clientHeight,
      bottom: scroller.getBoundingClientRect().bottom - grid.bottom,
    };
  });
  expect(overflow).toBe(0);
  expect(bottom).toBeGreaterThan(0);
  expect(bottom).toBeLessThan(40);
  await capture('timetable');
  await page.setViewportSize({ width: 1000, height: 800 });
  await stillness();
  await capture('timetable-narrow');
  await page.setViewportSize({ width: 1500, height: 1000 });
});

test('a slot is created, edited and removed from the keyboard, and the rest of the note stays as it was', async () => {
  await pane().getByRole('button', { name: 'Add a slot' }).click();
  await form().getByLabel('What').fill('Read');
  await form().getByLabel('Day').selectOption('Saturday');
  await form().getByLabel('Start').fill('10:00');
  await form().getByLabel('End').fill('11:00');
  await page.keyboard.press('Enter');
  await expect(form()).toHaveCount(0);
  await expect(slot(/^Read, Saturday 10:00/)).toBeVisible();
  await expect.poll(() => onDisk(TIMETABLE)).toContain('Read');
  for (const line of WEEK.trimEnd().split('\n')) expect(onDisk(TIMETABLE)).toContain(line);

  await slot(/^Read, Saturday/).click();
  await form().getByLabel('What').fill('Read twice');
  await page.keyboard.press('Escape');
  await expect(form()).toHaveCount(0);
  await expect(tab('Timetable')).toHaveAttribute('aria-current', 'page');
  await expect(slot(/^Read, Saturday/)).toBeVisible();
  await slot(/^Read, Saturday/).click();
  await form().getByLabel('What').fill('Draw');
  await capture('timetable-form');
  await page.keyboard.press('Enter');
  await expect.poll(() => onDisk(TIMETABLE)).toContain('Draw');
  await slot(/^Draw, Saturday/).click();
  await form().getByRole('button', { name: 'Delete' }).click();
  await expect.poll(() => onDisk(TIMETABLE)).toBe(WEEK);
});

test('a slot is dragged to another day', async () => {
  const run = slot(/^Run, Monday/);
  await run.scrollIntoViewIfNeeded();
  const [from, to] = [await run.boundingBox(), await slot(/^Korean, Thursday/).boundingBox()];
  if (!from || !to) throw new Error('No slot to drag');
  const middle = (box: NonNullable<typeof from>) => ({ x: box.x + box.width / 2, y: box.y + box.height / 2 });
  const [start, end] = [middle(from), middle(to)];
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(end.x + (end.x - start.x) / 3, end.y, { steps: 8 });
  await page.mouse.up();
  await expect(slot(/^Run, Friday 18:30/)).toBeVisible();
  await expect(slot(/^Run, Monday/)).toHaveCount(0);
  await expect.poll(() => onDisk(TIMETABLE)).toMatch(/\| 18:30-19:30 \|\s+\| Korean/);
  await pane().getByRole('button', { name: 'Undo the last change' }).click();
  await expect.poll(() => onDisk(TIMETABLE)).toBe(WEEK);
});

test('a change made outside waits for the form to close, and is not written over', async () => {
  await slot(/^Write, Monday/).click();
  await form().getByLabel('What').fill('Sleep');
  writeFileSync(join(obsidian.vaultDir, TIMETABLE), WEEK.replace('| Write |', '| Teach |'));
  await page.waitForTimeout(1_500);
  await expect(form().getByLabel('What')).toHaveValue('Sleep');
  await page.keyboard.press('Enter');
  await expect(pane().getByRole('alert')).toContainText('I wrote over nothing');
  await expect(slot(/^Teach, Monday/)).toBeVisible();
  expect(onDisk(TIMETABLE)).toBe(WEEK.replace('| Write |', '| Teach |'));
});

test('a link of a slot opens its note', async () => {
  await pane().getByRole('button', { name: 'Open Zettelkasten' }).click();
  await expect.poll(openFile).toBe('Knowledge/Zettelkasten.md');
  await backToPane(page);
  await expect(slot(/^Teach, Monday/)).toBeVisible();
});

test("the open timetable follows the vault's language to the note named in it", async () => {
  const inFrench = TIMETABLE.replace('Timetable.md', 'Emploi du temps.md');
  writeFileSync(join(obsidian.vaultDir, inFrench), WEEK.replace('Write', 'Lire'));
  await tab('Timetable').click();
  await expect(slot(/^Teach, Monday/)).toBeVisible();
  const settings = await openSettings(page);
  const language = field(settings, 'Language of the vault').getByRole('combobox');
  await language.selectOption('fr');
  await expect(slot(/^Lire, Monday/)).toBeVisible();
  await language.selectOption('obsidian');
  await expect(slot(/^Teach, Monday/)).toBeVisible();
  await settings.close();
});

test('the timetable works in a window of its own', async () => {
  const opened = page.context().waitForEvent('page');
  await page.evaluate(() => {
    const leaf = app.workspace.getLeavesOfType('kasten-desk')[0]!;
    app.workspace.moveLeafToPopout(leaf);
  });
  const popout = await opened;
  await popout.setViewportSize({ width: 1300, height: 900 });
  await slot(/^Teach, Monday/, popout).click();
  await pane(popout).getByRole('dialog').getByLabel('What').fill('Train');
  await popout.keyboard.press('Escape');
  await expect(pane(popout).getByRole('dialog')).toHaveCount(0);
  await slot(/^Teach, Monday/, popout).click();
  await pane(popout).getByRole('dialog').getByLabel('What').fill('Train');
  await popout.keyboard.press('Enter');
  await expect.poll(() => onDisk(TIMETABLE)).toContain('| Train |');
  await popout.screenshot({ path: join(CAPTURES, 'timetable-popout.png') });
  const closed = popout.waitForEvent('close');
  await page.evaluate(() => app.workspace.detachLeavesOfType('kasten-desk'));
  await closed;
});

test('both open again where they were, dark and in the language chosen', async () => {
  const settings = await openSettings(page);
  await field(settings, 'Language').getByRole('combobox').selectOption('fr');
  await settings.close();
  await page.evaluate(() => app.changeTheme('obsidian'));
  await command('kasten:open-tracking');
  await expect(pane().getByRole('heading', { level: 1, name: 'Suivi' })).toBeVisible();
  await capture('tracking-french-dark');
  await command('kasten:open-timetable');
  await expect(slot(/^Train, Lundi/i)).toBeVisible();
  await capture('timetable-french-dark');
  await restartOnceSaved(obsidian, '"timetable"');
  await expect(slot(/^Train, Lundi/i)).toBeVisible();
});

test('a page turned off says so and loses its tab, and is as it was once turned on again', async () => {
  const settings = await openSettings(page);
  await turn(settings, "Activer l'emploi du temps");
  await expect(pane().getByRole('alert')).toHaveText("Cette page est éteinte, ou n'a pas de dossier.");
  await expect(field(settings, "Dossier de l'emploi du temps")).toBeHidden();
  await turn(settings, "Activer l'emploi du temps");
  await expect(pane().getByRole('alert')).toHaveCount(0);
  await expect(field(settings, "Dossier de l'emploi du temps").locator('input')).toHaveValue(PLANNING);
  await settings.close();
});

test('a page whose folder was taken out of the settings says so', async () => {
  const settings = await openSettings(page);
  await field(settings, "Dossier de l'emploi du temps").locator('input').fill('');
  await expect(pane().getByRole('alert')).toHaveText("Cette page est éteinte, ou n'a pas de dossier.");
  await capture('plugin-no-folder');
  await settings.close();
});

test('nothing was logged as an error', () => {
  expect(obsidian.errors).toEqual([]);
});
