import { useCallback, useMemo } from 'react';
import { bodyOf } from '@/authoring/properties';
import type { VaultAccess } from '@/authoring/vault-access';
import { openedNote } from '@/features/projects/opened-note';
import type { ProjectPageProps } from '@/features/projects/ProjectPage';
import type { BoardView } from '@/features/projects/projects-data';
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
  const markdown = note?.text ?? null;
  return useMemo(() => {
    const opened = board && path !== null ? openedNote(board, path) : null;
    if (!opened || path === null) return CLOSED;
    if (markdown === null) return { opened, text: null };
    const rendered = <NoteText path={path} markdown={markdown} texts={texts} />;
    return { opened, text: { rendered, blank: markdown.trim() === '' } };
  }, [board, path, markdown, texts]);
}

/** Null when the note is not text: its panel says so. */
async function textOf(vault: Pick<VaultAccess, 'readNote'>, path: string): Promise<string | null> {
  const raw = await vault.readNote(path);
  return raw === null || raw.includes(UNDECODED) ? null : bodyOf(raw);
}
