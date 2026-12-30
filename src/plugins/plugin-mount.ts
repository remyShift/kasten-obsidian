import type { Answer, Kasten, Request } from '@kasten-plugins/tracking';
import type { NoteEditingAccess } from '@/authoring/vault-access';
import { answerPlugin, type PluginRequest, type PluginScope } from '@/plugins/plugin-answers';
import { answerFromHost, type PluginHost } from '@/plugins/plugin-host';
import { dateFormatOf } from '../projects/answer';
import type { FilledIndex, LiveIndex } from '../live-index/live-index';
import { FolderWatch } from './folder-watch';

export interface PluginMountOptions {
  liveIndex: Pick<LiveIndex, 'getSnapshot' | 'catchUp'>;
  vault: NoteEditingAccess;
  openNote: (path: string, event: MouseEvent | null) => void;
  openLink: (url: string) => void;
}

export interface MountedPlugin extends PluginScope {
  locale: string;
  settings: Record<string, string>;
}

const WRITES: ReadonlySet<string> = new Set([
  'setProperties',
  'setBody',
  'createNote',
] satisfies PluginRequest['type'][]);
const NOT_READ_YET = { status: 503, body: { error: 'The vault is not read yet' } };
const NO_TOKENS = { colors: {}, statusColors: {}, fonts: {}, typefaces: [] };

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

  clicked(event: MouseEvent): void {
    this.#click = event;
  }

  follow(index: FilledIndex): void {
    this.#watch.follow(index);
  }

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
    const answering = { db, settings, dateFormat: dateFormatOf(index), vault, versionOf: bodyItself };
    const answer = await answerPlugin(answering, this.#scope, request);
    // The next request is answered from the index, which has to hold what was written.
    if (WRITES.has(request.type)) await liveIndex.catchUp();
    return answer;
  }
}

/** A version only has to differ when the body does. */
const bodyItself = (body: string) => body;
