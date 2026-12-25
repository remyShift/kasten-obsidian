import { defaultCentre } from '@/features/corkboard/corkboard-data';
import type { FilledIndex } from '../live-index/live-index';
import { corkboardOn, type Page } from './pages';

/**
 * The tab of the corkboard and its command name no note: the most cited one is looked for when they are used, then kept
 * in the tab's state, so that Back finds the same board, whatever is cited most by then.
 */
export function withMostCited(page: Page, index: FilledIndex | null): Page {
  if (!index || page.page !== 'corkboard' || page.centre) return page;
  const centre = defaultCentre(index.db);
  return centre ? corkboardOn(centre) : page;
}
