import { createContext, useContext } from 'react';
import type { BoxTick, TickOutcome, TickRefusal } from '../projects/tick-box';

/** What the text of the panel needs of the tab it is in, beside what Kasten's pages ask of their host. */
export interface PanelTab {
  tick: (tick: BoxTick) => Promise<TickOutcome>;
  notTicked: Record<TickRefusal, string>;
  /** How many times the tab went from a window to another. */
  moves: number;
}

const PanelTabContext = createContext<PanelTab | null>(null);

export const PanelTabProvider = PanelTabContext.Provider;

export function usePanelTab(): PanelTab {
  const tab = useContext(PanelTabContext);
  if (!tab) throw new Error('The text of a panel is drawn in the page of a project');
  return tab;
}
