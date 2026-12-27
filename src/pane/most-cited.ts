import { defaultCentre } from '@/features/corkboard/corkboard-data';
import type { FilledIndex } from '../live-index/live-index';
import { corkboardOn, type Page } from './pages';

export function withMostCited(page: Page, index: FilledIndex | null): Page {
  if (!index || page.page !== 'corkboard' || page.centre) return page;
  const centre = defaultCentre(index.db);
  return centre ? corkboardOn(centre) : page;
}
