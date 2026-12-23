import { AnswerHistory } from '../archivist/answer-history';
import { Archivist } from '../archivist/archivist';
import { ArchivistChoicesStore } from '../archivist/archivist-choices';
import type { ProjectsVault } from '../projects/answer';
import { FakeDevice } from './device';

/** The archivist of a vault in memory, with nothing set up: it only searches. */
export function archivistOf(vault: ProjectsVault): Archivist {
  const device = new FakeDevice();
  const [choices, history] = [new ArchivistChoicesStore(device), new AnswerHistory(device)];
  return new Archivist({ ...vault, choices, history, newNoteFolder: () => 'Inbox' });
}
