import type { Answer, Kasten, Request } from '@kasten-plugins/tracking';
import type { NoteEditingAccess } from '@/authoring/vault-access';
import { answerPlugin, type PluginRequest, type PluginScope } from '@/plugins/plugin-answers';
import { answerFromHost, type PluginHost } from '@/plugins/plugin-host';
import type { FilledIndex, LiveIndex } from '../live-index/live-index';
import { FolderWatch } from './folder-watch';

export interface PluginMountOptions {
  liveIndex: Pick<LiveIndex, 'getSnapshot' | 'catchUp'>;
  vault: NoteEditingAccess;
  /** `event` is the click it was asked by, which tells where to open it. */
  openNote: (path: string, event: MouseEvent | null) => void;
  /** An `http` or `https` address, in the browser. */
  openLink: (url: string) => void;
}

export interface MountedPlugin extends PluginScope {
  locale: string;
  /** The name of its tab, and its own settings. */
  settings: Record<string, string>;
}

const WRITES: ReadonlySet<string> = new Set([
  'setProperties',
  'setBody',
  'createNote',
] satisfies PluginRequest['type'][]);
const NOT_READ_YET = { status: 503, body: { error: 'The vault is not read yet' } };
/** The page draws with the pane's stylesheet, which has them all. */
const NO_TOKENS = { colors: {}, statusColors: {}, fonts: {}, typefaces: [] };

/**
 * One of Kasten's plugins on screen. What it knows of Kasten is answered here in memory, by what answers it on the site:
 * the same folder, the same version of the API, the same refusals (docs/adr/0023).
 */
export class PluginMount {
  readonly kasten: Kasten;
  readonly #options: PluginMountOptions;
  readonly #scope: PluginScope;
  readonly #watch: FolderWatch;
  #click: MouseEvent | null = null;

  constructor(options: PluginMountOptions, { folder, apiVersion, locale, settings }: MountedPlugin) {
    this.#options = options;
    this.#scope = { folder, apiVersion };
    this.#watch = new FolderWatch(folder);
    this.kasten = {
      init: { type: 'init', apiVersion, locale, settings: { ...settings, folder }, tokens: NO_TOKENS },
      request: <T>(request: Request) => answerFromHost(request, this.#host()) as Promise<Answer<T>>,
      onFolderChange: this.#watch.listen,
    };
  }

  /** The click a request may come from: the plugins do not hand it over. */
  clicked(event: MouseEvent): void {
    this.#click = event;
  }

  follow(index: FilledIndex): void {
    this.#watch.follow(index);
  }

  /** Never fails: what is thrown for a note is a 503 for the page, which says that nothing was saved. */
  #host(): PluginHost {
    const { openNote, openLink } = this.#options;
    const click = this.#click;
    return {
      // Its shape is held by the types of the plugins, built with this one: the site's check is for a frame.
      request: (raw) => this.#answer(raw as PluginRequest),
      openNote: (path) => openNote(path, click),
      openLink,
    };
  }

  async #answer(request: PluginRequest) {
    const { liveIndex, vault } = this.#options;
    const { index } = liveIndex.getSnapshot();
    if (!index) return NOT_READ_YET;
    const { db, settings } = index;
    const answer = await answerPlugin({ db, settings, vault, versionOf: bodyItself }, this.#scope, request);
    // The next request is answered from the index, which has to hold what was written.
    if (WRITES.has(request.type)) await liveIndex.catchUp();
    return answer;
  }
}

/** A version only has to differ when the body does. */
const bodyItself = (body: string) => body;
