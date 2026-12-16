import { drawerStats, type NoteRef } from '@/vault-index/graph-queries';
import { selectAll } from '@/vault-index/sqlite';
import type { FilledIndex } from '../live-index/live-index';

const RECENT_NOTES = 5;

export interface VaultSummary {
  notes: number;
  /** In the index's order, which gives their colour. */
  drawers: { id: string; label: string; notes: number }[];
  recent: NoteRef[];
}

export function summaryOf({ db, drawers }: FilledIndex): VaultSummary {
  const stats = drawerStats(db);
  const notesIn = new Map(stats.map(({ drawer, notes }) => [drawer, notes]));
  return {
    notes: stats.reduce((total, { notes }) => total + notes, 0),
    drawers: drawers.map(({ id, label }) => ({ id, label, notes: notesIn.get(id) ?? 0 })),
    recent: selectAll<NoteRef>(
      db.prepare('SELECT path, title, drawer FROM notes ORDER BY mtime_ms DESC LIMIT ?'),
      RECENT_NOTES,
    ),
  };
}
