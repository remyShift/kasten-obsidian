// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { LiveIndex } from '../live-index/live-index';
import { liveVault } from '../testing/live-vault';
import { createGeneralTemplateIn, createObsidianViewIn, createTaskTemplateIn } from './create-files';
import { createTaskIn } from './create-task';

const NOTES = {
  'Projects/Show/Show.md': '---\ncolumns: [To do, Done]\n---\n',
  'Projects/Show/Labels.md': '---\nstatus: Waiting\n---\n',
};
const TEMPLATE = '---\nstatus:\ncreated: "{{date}}"\nstart:\ndue:\n---\n';
const IN_TEMPLATES_FOLDER = { configFiles: { 'templates.json': JSON.stringify({ folder: 'Templates' }) } };

let liveIndex: LiveIndex;
afterEach(() => liveIndex.close());

async function started(notes: Record<string, string> = {}, options: Parameters<typeof liveVault>[1] = {}) {
  const { files, projects, ...live } = await liveVault({ ...NOTES, ...notes }, options);
  ({ liveIndex } = live);
  return { files, projects };
}

describe("a project's Bases file", () => {
  it('is created beside its note, with every column the board shows', async () => {
    const { files, projects } = await started();
    expect(await createObsidianViewIn(projects, 'Show')).toEqual({ ok: true });
    const view = files.contents['Projects/Show/Show.base'];
    expect(view).toContain('file.inFolder("Projects/Show")');
    expect(view).toContain('groupOrder:\n      - "To do"\n      - "Done"\n      - "Waiting"\n');
  });

  it('is refused when there is one, left as it was', async () => {
    const { files, projects } = await started({ 'Projects/Show/show.base': 'mine' });
    expect(await createObsidianViewIn(projects, 'Show')).toEqual({ ok: false, refused: 'exists' });
    expect(files.contents['Projects/Show/show.base']).toBe('mine');
  });

  it('is said to have failed when its project is gone', async () => {
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { projects } = await started();
    expect(await createObsidianViewIn(projects, 'Gone')).toEqual({ ok: false, refused: 'failed' });
    expect(logged).toHaveBeenCalledOnce();
    logged.mockRestore();
  });
});

describe("a project's own template", () => {
  it('is created in the templates folder, and linked from its note', async () => {
    const { files, projects } = await started({}, IN_TEMPLATES_FOLDER);
    expect(await createTaskTemplateIn(projects, 'Show')).toEqual({ ok: true });
    expect(files.contents['Templates/Task template - Show.md']).toBe(TEMPLATE);
    expect(files.contents['Projects/Show/Show.md']).toBe(
      '---\ncolumns: [To do, Done]\ntemplate: "[[Templates/Task template - Show]]"\n---\n',
    );
  });

  it.each([
    ['its name is taken', { 'Projects/Task template - Show.md': 'mine' }],
    ['the project names one already', { 'Projects/Show/Show.md': '---\ntemplate: "[[Other]]"\n---\n' }],
  ])('is refused when %s, and nothing is written', async (_, notes) => {
    const { files, projects } = await started(notes);
    const before = files.contents;
    expect(await createTaskTemplateIn(projects, 'Show')).toEqual({ ok: false, refused: 'exists' });
    expect(files.contents).toEqual(before);
  });
});

describe('the general template', () => {
  it('is created at the root of the projects folder', async () => {
    const { files, projects } = await started();
    expect(await createGeneralTemplateIn(projects)).toEqual({ ok: true });
    expect(files.contents['Projects/Task template.md']).toBe(TEMPLATE);
  });

  it('can start a task when the timeline reads the date it was created on', async () => {
    const { files, projects } = await started({}, { own: { timelineStart: 'created' } });
    expect(await createGeneralTemplateIn(projects)).toEqual({ ok: true });
    expect(files.contents['Projects/Task template.md']).toBe('---\nstatus:\ncreated: "{{date}}"\ndue:\n---\n');
    expect(await createTaskIn(projects, { project: 'Show', status: 'To do', title: 'Print' })).toEqual({ ok: true });
  });

  it('is refused when it is there, or when the settings name another', async () => {
    const there = await started({ 'Projects/Task template.md': 'mine' });
    expect(await createGeneralTemplateIn(there.projects)).toEqual({ ok: false, refused: 'exists' });
    expect(there.files.contents['Projects/Task template.md']).toBe('mine');
    liveIndex.close();
    const named = await started({}, { own: { taskTemplate: 'Templates/Mine.md' } });
    expect(await createGeneralTemplateIn(named.projects)).toEqual({ ok: false, refused: 'exists' });
    expect(named.files.files()).not.toContain('Projects/Task template.md');
  });
});
