// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { listProjects } from '@/vault-index/projects';
import type { LiveIndex } from '../live-index/live-index';
import { liveVault } from '../testing/live-vault';
import { createProjectIn } from './create-project';

let liveIndex: LiveIndex;
afterEach(() => liveIndex.close());

async function started(...[notes, options]: Parameters<typeof liveVault>) {
  const { files, projects, ...live } = await liveVault(notes, options);
  ({ liveIndex } = live);
  return { vault: files, create: (name: string) => createProjectIn(projects, name) };
}

function projects(): string[] {
  const { index } = liveIndex.getSnapshot();
  return index ? listProjects(index.db, index.settings).map(({ folder }) => folder) : [];
}

describe('a project created', () => {
  it('has its folder, its note and its Bases file, and is in the index by the time it answers', async () => {
    const { vault, create } = await started({ 'Projects/Old/Old.md': 'mine' });
    expect(await create(' Summer: show ')).toEqual({ ok: true, name: 'Summer show' });
    const { 'Projects/Summer show/Summer show.base': view, ...notes } = vault.contents;
    expect(notes).toEqual({ 'Projects/Old/Old.md': 'mine', 'Projects/Summer show/Summer show.md': '' });
    expect(view).toContain('file.inFolder("Projects/Summer show")');
    expect(projects()).toEqual(['Projects/Old', 'Projects/Summer show']);
  });

  it("makes the projects folder of a vault without one, named in Obsidian's language", async () => {
    const { create } = await started({ 'Note.md': '' }, { locale: 'fr' });
    expect(await create('Expo')).toEqual({ ok: true, name: 'Expo' });
    expect(projects()).toEqual(['Projets/Expo']);
  });
});

describe('a project refused', () => {
  it.each([
    ['another project has the name, whatever its case', 'OLD'],
    ['an empty folder has it', 'draft'],
  ])('is said to exist when %s, and nothing is written', async (_, name) => {
    const { vault, create } = await started({ 'Projects/Old/Old.md': '' }, { emptyFolders: ['Projects/Draft'] });
    expect(await create(name)).toEqual({ ok: false, refused: 'exists' });
    expect(vault.files()).toEqual(['Projects/Old/Old.md']);
  });

  it('is said to be invalid when nothing of its name can name a folder', async () => {
    const { vault, create } = await started({ 'Projects/Old/Old.md': '' });
    expect(await create('???')).toEqual({ ok: false, refused: 'invalid' });
    expect(vault.files()).toEqual(['Projects/Old/Old.md']);
  });

  it('is said to have failed when Obsidian could not write it, and the console says why', async () => {
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { vault, create } = await started({ 'Projects/Old/Old.md': '' });
    const trouble = new Error('disk full');
    vi.spyOn(vault, 'create').mockRejectedValue(trouble);
    expect(await create('New')).toEqual({ ok: false, refused: 'failed' });
    expect(logged).toHaveBeenCalledExactlyOnceWith(trouble);
    logged.mockRestore();
  });
});
