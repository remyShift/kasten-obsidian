import { PropertyConflictError, PropertyWriteError, UnreadablePropertiesError } from '@/authoring/properties';
import { updateProjectNote } from '@/authoring/projects';
import { NoteEncodingError } from '@/authoring/vault-access';
import type { ProjectActions, PropertyChange } from '@/features/projects/projects-host';
import { answered, projectNamed, type ProjectsVault } from './answer';

const REFUSALS = [
  [PropertyConflictError, 'conflict'],
  [UnreadablePropertiesError, 'unreadable'],
  [PropertyWriteError, 'unreadable'],
  [NoteEncodingError, 'unreadable'],
] as const;

/** Writes a project's columns and their colours in its note, which is created when there is none. */
export function saveColumnsIn(
  projects: ProjectsVault,
  { project, set, expect }: { project: string } & PropertyChange,
): ReturnType<ProjectActions['saveColumns']> {
  return answered(
    projects,
    (authoring, index) => updateProjectNote(authoring, projectNamed(index, project).ref, { set, expect }),
    REFUSALS,
  );
}
