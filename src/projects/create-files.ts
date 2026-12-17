import { PropertyConflictError } from '@/authoring/properties';
import {
  createGeneralTemplate,
  createTaskTemplate,
  GeneralTemplateSetError,
  writeObsidianView,
} from '@/authoring/projects';
import { NoteExistsError } from '@/authoring/vault-access';
import type { CreationRefusal, Outcome } from '@/features/projects/projects-host';
import { findProjectsFolder } from '@/vault-index/projects';
import { answered, projectNamed, type ProjectsVault } from './answer';

const REFUSALS = [
  [NoteExistsError, 'exists'],
  // The project names a template already, or the settings do.
  [PropertyConflictError, 'exists'],
  [GeneralTemplateSetError, 'exists'],
] as const;

type Creation = Promise<Outcome<CreationRefusal>>;

/** The project's Bases file, with the columns its board shows now. */
export function createObsidianViewIn(projects: ProjectsVault, name: string): Creation {
  return answered(
    projects,
    (authoring, index) => {
      const { ref, board } = projectNamed(index, name);
      return writeObsidianView(authoring, ref, board.columns);
    },
    REFUSALS,
  );
}

/** The project's own template, linked from its note. */
export function createTaskTemplateIn(projects: ProjectsVault, name: string): Creation {
  return answered(
    projects,
    (authoring, index) => createTaskTemplate(authoring, projectNamed(index, name).ref),
    REFUSALS,
  );
}

/** The template every project shares, at the root of their folder. */
export function createGeneralTemplateIn(projects: ProjectsVault): Creation {
  return answered(
    projects,
    (authoring, { db, settings }) => {
      const root = findProjectsFolder(db, settings);
      if (!root) throw new Error('No projects folder');
      return createGeneralTemplate(authoring, root);
    },
    REFUSALS,
  );
}
