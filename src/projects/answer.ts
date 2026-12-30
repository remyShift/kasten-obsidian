import { findProject, type FoundProject } from '@/authoring/find-project';
import type { ProjectAuthoring } from '@/authoring/projects';
import type { VaultAccess } from '@/authoring/vault-access';
import type { Outcome } from '@/features/projects/projects-host';
import { vaultDatesOf } from '@/vault-index/date-format';
import type { FilledIndex, LiveIndex } from '../live-index/live-index';

export interface ProjectsVault {
  liveIndex: Pick<LiveIndex, 'getSnapshot' | 'catchUp'>;
  vault: VaultAccess;
}

type Failure = abstract new (...args: never[]) => Error;
type Words<Refusal extends string> = readonly (readonly [Failure, Refusal])[];

export async function answered<Refusal extends string>(
  { liveIndex, vault }: ProjectsVault,
  change: (authoring: ProjectAuthoring, index: FilledIndex) => Promise<unknown>,
  words: Words<Refusal>,
): Promise<Outcome<Refusal | 'failed'>> {
  const { index } = liveIndex.getSnapshot();
  if (!index) return { ok: false, refused: 'failed' };
  try {
    await change({ vault, settings: index.settings }, index);
    return { ok: true };
  } catch (error) {
    return { ok: false, refused: refusalFor(error, words) };
  } finally {
    await liveIndex.catchUp();
  }
}

export function refusalFor<Refusal extends string>(error: unknown, words: Words<Refusal>): Refusal | 'failed' {
  const known = words.find(([Known]) => error instanceof Known);
  if (known) return known[1];
  console.error(error);
  return 'failed';
}

export const dateFormatOf = ({ settings, dateFormat }: Pick<FilledIndex, 'settings' | 'dateFormat'>): string =>
  vaultDatesOf(settings, dateFormat).format;

export function projectNamed(index: FilledIndex, name: string): FoundProject {
  const project = findProject(index, name);
  if (!project) throw new Error(`No project named ${name}`);
  return project;
}
