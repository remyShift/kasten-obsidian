import { useCallback, useMemo } from 'react';
import { editableBody } from '@/authoring/body-change';
import type { EditableBody } from '@/authoring/properties';
import type { VaultAccess } from '@/authoring/vault-access';
import { openedNote } from '@/features/projects/opened-note';
import type { ProjectPageProps } from '@/features/projects/ProjectPage';
import type { BoardView } from '@/features/projects/projects-data';
import { versionOf } from '../projects/save-note';
import { UNDECODED } from '../vault-access/vault-access';
import type { TextDrawer } from './note-text';
import { NoteText } from './NoteText';
import { useWorkedOut } from './use-worked-out';

export type PanelNote = Pick<ProjectPageProps, 'opened' | 'text'>;

interface PeekedNote {
  board: BoardView | null;
  /** The path the tab has open in the panel. */
  peek: string | undefined;
  vault: Pick<VaultAccess, 'readNote'>;
  texts: TextDrawer;
}

const CLOSED: PanelNote = { opened: null, text: null };

/**
 * The note open in the panel, with its text. The panel opens once the text is read, and the one before stays until then.
 * A note the project no longer has, deleted or renamed since, leaves the board alone.
 */
export function useOpenedNote({ board, peek, vault, texts }: PeekedNote): PanelNote {
  const read = useCallback(
    async () => (board && peek && openedNote(board, peek) ? { path: peek, text: await textOf(vault, peek) } : null),
    [board, peek, vault],
  );
  const note = useWorkedOut(read).shown?.result ?? null;
  const path = peek && note ? note.path : null;
  const editable = note?.text ?? null;
  return useMemo(() => {
    const opened = board && path !== null ? openedNote(board, path) : null;
    if (!opened || path === null) return CLOSED;
    if (editable === null) return { opened, text: null };
    const rendered = <NoteText key={path} path={path} markdown={editable.body} texts={texts} />;
    return { opened, text: { rendered, blank: editable.body.trim() === '', editable } };
  }, [board, path, editable, texts]);
}

/** Null when the note is not text: its panel says so. */
async function textOf(vault: Pick<VaultAccess, 'readNote'>, path: string): Promise<EditableBody | null> {
  const raw = await vault.readNote(path);
  return raw === null || raw.includes(UNDECODED) ? null : editableBody(raw, versionOf);
}
