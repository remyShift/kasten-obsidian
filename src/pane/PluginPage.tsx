import { App as Timetable } from '@kasten-plugins/timetable';
import { App as Tracking, readFolder, type Folder, type Kasten } from '@kasten-plugins/tracking';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import type { PluginSettings } from '@/settings/settings';
import type { Language } from '@/shared/i18n/language';
import type { FilledIndex } from '../live-index/live-index';
import { PluginMount, type PluginMountOptions } from '../plugins/plugin-mount';
import type { PluginId } from '../settings/plugin-choices';
import { indexedNotes } from '../settings/vault-settings';
import { SETTINGS_HREF } from './links';
import { paneMessagesFor } from './messages';
import { MissingPage } from './MissingPage';
import type { PluginPlace } from './pages';
import { useHeldWhileHidden } from './use-held-while-hidden';

/** The version of Kasten's API each speaks, as its manifest says. */
export const API_VERSIONS: Record<PluginId, number> = { tracking: 1, timetable: 2 };

interface PluginPageProps extends PluginMountOptions {
  place: PluginPlace;
  index: FilledIndex;
  language: Language;
}

/** One of Kasten's official plugins, drawn in the pane itself (docs/adr/0023). */
export function PluginPage({ place: { id }, index, language, ...open }: PluginPageProps) {
  const plugin = index.settings.plugins.find((one) => one.id === id);
  const { pluginNames, noFolder, excludedNotes, chooseFolder } = paneMessagesFor(language);
  if (!plugin || isLeftOut(id, plugin, index)) {
    const message = plugin ? excludedNotes : noFolder;
    return (
      <MissingPage name={pluginNames[id]} message={message} instead={{ href: SETTINGS_HREF, label: chooseFolder }} />
    );
  }
  // Its folder, its note, its name and its language are read once, when it is mounted. The vault's language names the note.
  const key = JSON.stringify([plugin, language, index.settings.locale]);
  return <MountedPage key={key} {...{ id, plugin, index, language, ...open }} />;
}

/** Its notes are read from the index: one written where the index does not look would never be found again. */
function isLeftOut(id: PluginId, plugin: PluginSettings, index: FilledIndex): boolean {
  const note = id === 'timetable' ? timetableNote(plugin, index) : plugin.folder.split('/').at(-1);
  return !indexedNotes(index.settings.exclude)(`${plugin.folder}/${note}.md`);
}

interface MountedPageProps extends Omit<PluginPageProps, 'place'> {
  id: PluginId;
  plugin: PluginSettings;
}

function MountedPage({ id, plugin, index, language, ...open }: MountedPageProps) {
  const page = useRef<HTMLDivElement>(null);
  const { held } = useHeldWhileHidden(index, page);
  const [mount] = useState(() => {
    const settings = settingsOf({ id, plugin, index, language });
    return new PluginMount(open, { folder: plugin.folder, apiVersion: API_VERSIONS[id], locale: language, settings });
  });
  useEffect(() => mount.follow(held), [mount, held]);
  const { kasten } = mount;
  return (
    <div ref={page} onClickCapture={(event) => mount.clicked(event.nativeEvent)} className={PAGE_CLASSES[id]}>
      {id === 'timetable' ? <FittedTimetable kasten={kasten} /> : <ReadTracking kasten={kasten} />}
    </div>
  );
}

/** Those of the site's page of a plugin, whose frame is as tall as the window leaves it. */
const PAGE_CLASSES: Record<PluginId, string> = {
  tracking: 'mx-auto max-w-page px-gutter pt-6',
  timetable: 'mx-auto min-h-96 w-full max-w-page flex-1 px-gutter pt-6',
};

function settingsOf({ id, plugin, index, language }: Pick<MountedPageProps, 'id' | 'plugin' | 'index' | 'language'>) {
  const label = { tabLabel: plugin.tabLabel || paneMessagesFor(language).pluginNames[id] };
  return id === 'timetable' ? { ...label, note: timetableNote(plugin, index) } : label;
}

/** What it writes in the vault is named in the vault's language, whichever the plugin speaks (docs/adr/0022). */
function timetableNote(plugin: PluginSettings, { settings }: FilledIndex): string {
  const ofVault = settings.locale.toLowerCase().startsWith('fr') ? 'fr' : 'en';
  return String(plugin.settings.note || paneMessagesFor(ofVault).timetableNote);
}

/** As tall as what the header leaves of the pane, whose height `Pane` shares out: only its grid scrolls. */
const FITTED = { '--view-height': '100%' } as CSSProperties;

const FittedTimetable = ({ kasten }: { kasten: Kasten }) => (
  <div className="h-full" style={FITTED}>
    <Timetable kasten={kasten} />
  </div>
);

/** It is drawn from a first reading of its folder. */
function ReadTracking({ kasten }: { kasten: Kasten }) {
  const [first, setFirst] = useState<Folder | null>(null);
  useEffect(() => {
    let isMounted = true;
    void readFolder(kasten).then((folder) => isMounted && setFirst(folder));
    return () => void (isMounted = false);
  }, [kasten]);
  return first && <Tracking kasten={kasten} first={first} />;
}
