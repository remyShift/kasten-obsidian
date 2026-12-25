// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import type { LiveIndex } from '../live-index/live-index';
import { liveVault } from '../testing/live-vault';
import { tickBoxIn, type BoxTick } from './tick-box';

const TASK = 'Projects/Show/Labels.md';
const TEXT = 'Before:\n\n- [ ] Print\n  - [x] Proof\n\n> - [ ] Cut\n';
const NOTE = `---\nstatus: To do\n---\n${TEXT}`;
/** Their lines in the file, as Obsidian lists them. */
const BOXES = [5, 6, 8];
const FIRST: BoxTick = { path: TASK, markdown: TEXT, drawn: 3, position: 0, checked: true };

let liveIndex: LiveIndex;
afterEach(() => liveIndex.close());

async function started(note = NOTE) {
  const { files, projects, ...live } = await liveVault({ [TASK]: note });
  ({ liveIndex } = live);
  const tick = (change: Partial<BoxTick> = {}, boxes = BOXES) =>
    tickBoxIn(projects, () => Promise.resolve(boxes), { ...FIRST, ...change });
  return { files, tick };
}

describe('a checkbox ticked in the panel', () => {
  it.each([
    [{ position: 0, checked: true }, '- [ ] Print', '- [x] Print'],
    [{ position: 1, checked: false }, '- [x] Proof', '- [ ] Proof'],
    [{ position: 2, checked: true }, '> - [ ] Cut', '> - [x] Cut'],
  ])('changes one character of its note: %o', async (change, from, to) => {
    const { files, tick } = await started();
    expect(await tick(change)).toEqual({ ok: true, markdown: TEXT.replace(from, to) });
    expect(files.contents[TASK]).toBe(NOTE.replace(from, to));
  });

  it('is followed by another before Obsidian has listed them again', async () => {
    const { files, tick } = await started();
    const first = await tick();
    if (!first.ok) throw new Error(first.refused);
    expect(await tick({ markdown: first.markdown, position: 1, checked: false })).toMatchObject({ ok: true });
    expect(files.contents[TASK]).toBe(NOTE.replace('[ ] Print', '[x] Print').replace('[x] Proof', '[ ] Proof'));
  });

  it('is found in a note without properties, whose lines end as on Windows', async () => {
    const text = '- [ ] Print\r\n- [ ] Cut\r\n';
    const { files, tick } = await started(text);
    expect(await tick({ markdown: text, drawn: 2, position: 1 }, [0, 1])).toMatchObject({ ok: true });
    expect(files.contents[TASK]).toBe('- [ ] Print\r\n- [x] Cut\r\n');
  });
});

describe('a checkbox is left as it is', () => {
  it('when the text changed since it was drawn', async () => {
    const { files, tick } = await started();
    const changed = NOTE.replace('Before:', '- [ ] Buy paper');
    files.write(TASK, changed);
    expect(await tick()).toEqual({ ok: false, refused: 'changed' });
    expect(files.contents[TASK]).toBe(changed);
  });

  it.each([
    ['Obsidian lists fewer than it drew', BOXES.slice(1)],
    ['Obsidian lists them where they were before', BOXES.map((line) => line - 1)],
  ])('when %s', async (_, boxes) => {
    const { files, tick } = await started();
    expect(await tick({}, boxes)).toEqual({ ok: false, refused: 'changed' });
    expect(files.contents[TASK]).toBe(NOTE);
  });

  it('when it is already so', async () => {
    const { files, tick } = await started();
    expect(await tick({ position: 1, checked: true })).toEqual({ ok: false, refused: 'changed' });
    expect(files.contents[TASK]).toBe(NOTE);
  });

  it('when its note is gone', async () => {
    const { files, tick } = await started();
    files.delete(TASK);
    expect(await tick()).toEqual({ ok: false, refused: 'gone' });
  });
});
