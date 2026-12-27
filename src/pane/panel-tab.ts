import { createContext, useContext } from 'react';
import type { BoxTick, TickOutcome, TickRefusal } from '../projects/tick-box';

export interface PanelTab {
  tick: (tick: BoxTick) => Promise<TickOutcome>;
  notTicked: Record<TickRefusal, string>;
  moves: number;
}

const PanelTabContext = createContext<PanelTab | null>(null);

export const PanelTabProvider = PanelTabContext.Provider;

export function usePanelTab(): PanelTab {
  const tab = useContext(PanelTabContext);
  if (!tab) throw new Error('The text of a panel is drawn in the page of a project');
  return tab;
}
