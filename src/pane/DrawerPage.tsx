import { useMemo, useRef } from 'react';
import { Drawer } from '@/features/drawer/Drawer';
import { drawerView } from '@/features/drawer/drawer-data';
import type { Language } from '@/shared/i18n/language';
import { sharedMessagesFor } from '@/shared/i18n/shared-messages';
import type { FilledIndex } from '../live-index/live-index';
import { pageHref, VAULT_LINKS } from './links';
import { MissingPage } from './MissingPage';
import { drawerOn } from './pages';
import { useHeldWhileHidden } from './use-held-while-hidden';

interface DrawerPageProps {
  folder: string;
  index: FilledIndex;
  language: Language;
}

/** A folder of the vault: its drawer, its subfolders and its notes. */
export function DrawerPage({ folder, index, language }: DrawerPageProps) {
  const page = useRef<HTMLDivElement>(null);
  const { held } = useHeldWhileHidden(index, page);
  const view = useMemo(() => drawerView(held, folder), [held, folder]);
  const copy = sharedMessagesFor(language).drawer;
  const wholeVault = { href: pageHref(drawerOn('')), label: copy.root };
  const name = folder.slice(folder.lastIndexOf('/') + 1);
  return (
    <div ref={page}>
      {view ? (
        <Drawer view={view} links={VAULT_LINKS} copy={copy} />
      ) : (
        <MissingPage name={name} message={copy.notFound} instead={wholeVault} />
      )}
    </div>
  );
}
