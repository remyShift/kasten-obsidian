import { ItemView, Keymap, Scope, type ViewState, type ViewStateResult, type WorkspaceLeaf } from 'obsidian';
import type { Language } from '@/shared/i18n/language';
import { paneMessagesFor } from '../pane/messages';
import { mountPane, type MountedPane } from '../pane/mount-pane';
import { pageFrom, samePage, type Page } from '../pane/pages';
import paneCss from '../pane/pane.css';
import type { PaneProps } from '../pane/Pane';
import { TabPanel } from '../pane/tab-panel';
import { askToLeave } from './leave-question';

export const VIEW_TYPE = 'kasten-desk';
export const ICON = 'archive';

/** What every tab draws with; each opens its pages and follows its panel itself. */
export type TabProps = Omit<PaneProps, 'language' | 'openPage' | 'followPanel' | 'keepPage'>;

export const tabOn = (page: Page): ViewState => ({ type: VIEW_TYPE, state: { ...page }, active: true });

/** A Kasten tab: its pane, and the page it is on (docs/adr/0011). */
export class KastenView extends ItemView {
  /** A click opens its note in the tab itself, and Obsidian's Back returns to the page. */
  override navigation = true;
  private pane: MountedPane | null = null;
  private page: Page | null = null;
  private readonly panel = new TabPanel(() => this.askToLeave());

  constructor(
    leaf: WorkspaceLeaf,
    private readonly content: { pane: TabProps; language: () => Language; comeBack: () => void },
  ) {
    super(leaf);
  }

  /** For what takes this tab to another page without a link of its own: the ribbon's icon and the commands. */
  mayLeave() {
    return this.panel.mayLeave();
  }

  /** The language chosen in the settings has changed. */
  speak() {
    this.pane?.speak(this.content.language());
  }

  /** Over the page the tab is on, which stays as it is. */
  writeCard() {
    this.pane?.writeCard();
  }

  private get messages() {
    return paneMessagesFor(this.content.language());
  }

  override getViewType() {
    return VIEW_TYPE;
  }

  override getDisplayText() {
    return this.page?.page === 'project' ? this.page.name : this.messages.name;
  }

  override getIcon() {
    return ICON;
  }

  override getState() {
    return { ...super.getState(), ...this.page };
  }

  /** Called when the tab opens, comes back from the last session, or goes to another page (docs/adr/0011). */
  override async setState(state: unknown, result: ViewStateResult) {
    const page = pageFrom(state);
    if (!this.page || !samePage(this.page, page)) {
      // Obsidian reads its own object back: the page left enters the tab's history only when this says so.
      Object.assign(result, { history: this.page !== null });
      this.page = page;
      this.pane?.show(page);
      // Obsidian saves its layout when tabs come and go, not when one of them changes its state.
      this.app.workspace.requestSaveLayout();
    }
    await super.setState(state, result);
  }

  override onOpen() {
    this.contentEl.addClass('kasten-view');
    const host = this.contentEl.createDiv({ cls: 'kasten-host' });
    const pane = mountPane(host, {
      css: paneCss,
      ...this.content.pane,
      language: this.content.language(),
      followPanel: this.panel.follow,
      openPage: (page, event) => void this.openPage(page, event),
      openNote: (path, event) => void this.openNote(path, event),
      keepPage: (page) => this.keepPage(page),
    });
    this.listenToKeys();
    // The main window's, even for a tab in one of its own, which Obsidian dresses only after it has told of the change.
    const { body } = this.app.workspace.containerEl.ownerDocument;
    const followTheme = () => pane.setTheme(body.hasClass('theme-dark') ? 'dark' : 'light');
    followTheme();
    this.registerEvent(this.app.workspace.on('css-change', followTheme));
    this.register(this.contentEl.onWindowMigrated(() => pane.moved()));
    this.pane = pane;
    this.tellComingBack();
    return Promise.resolve();
  }

  override onClose() {
    this.pane?.unmount();
    return Promise.resolve();
  }

  /** Obsidian reads it when the tab goes to another page, or when it saves its layout. */
  private keepPage(page: Page) {
    this.page = page;
    this.app.workspace.requestSaveLayout();
  }

  private async openPage(page: Page, event: MouseEvent | null) {
    const newTab = Keymap.isModEvent(event);
    if (newTab) return this.app.workspace.getLeaf(newTab).setViewState(tabOn(page));
    if (this.page && samePage(this.page, page)) return;
    if (await this.panel.mayLeave()) await this.leaf.setViewState(tabOn(page));
  }

  private async openNote(path: string, event: MouseEvent | null) {
    if (Keymap.isModEvent(event) || (await this.panel.mayLeave())) this.content.pane.openNote(path, event);
  }

  private async askToLeave() {
    const { leaveUnsaved, stay, leave } = this.messages;
    await this.app.workspace.revealLeaf(this.leaf);
    return askToLeave(this.app, { question: leaveUnsaved, stay, leave });
  }

  /** Obsidian takes Cmd+S before the pane hears of it. A key is kept from it, and from the page, only when it was the panel's. */
  private listenToKeys() {
    const scope = new Scope(this.app.scope);
    scope.register(['Mod'], 's', () => (this.panel.save() ? false : undefined));
    scope.register([], 'Escape', () => (this.panel.close() ? false : undefined));
    this.scope = scope;
  }

  /**
   * No public event tells that Obsidian's settings changed. They open in a window of their own, so they are looked at
   * again when the user comes back from it to the window the desk is in, or to the desk's tab (docs/adr/0002).
   */
  private tellComingBack() {
    const { comeBack } = this.content;
    const listenTo = (win: Window) => this.registerDomEvent(win, 'focus', comeBack);
    listenTo(this.contentEl.win);
    this.register(this.contentEl.onWindowMigrated(listenTo));
    this.registerEvent(
      this.app.workspace.on('active-leaf-change', (leaf) => {
        if (leaf === this.leaf) comeBack();
      }),
    );
  }
}
