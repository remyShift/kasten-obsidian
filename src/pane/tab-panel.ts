import type { OpenPanel } from '@/features/projects/projects-host';

/** The panel open in a tab: the keys that are for it, and what would be lost by leaving it (docs/adr/0011). */
export class TabPanel {
  readonly #ask: () => Promise<boolean>;
  #panel: OpenPanel | null = null;
  #isAsking = false;

  /** `ask` puts the question to the user, and answers whether the changes can be lost. */
  constructor(ask: () => Promise<boolean>) {
    this.#ask = ask;
  }

  /** The pane tells which panel is open, and gets back how to say it no longer is. */
  readonly follow = (panel: OpenPanel): (() => void) => {
    this.#panel = panel;
    return () => {
      if (this.#panel === panel) this.#panel = null;
    };
  };

  /** Whether the key was the panel's. */
  save(): boolean {
    return this.#panel?.save() ?? false;
  }

  close(): boolean {
    return this.#panel?.close() ?? false;
  }

  /** Every way out of the page that is Kasten's waits for this answer. */
  async mayLeave(): Promise<boolean> {
    if (!this.#panel?.unsaved) return true;
    if (this.#isAsking) return false;
    this.#isAsking = true;
    try {
      return await this.#ask();
    } finally {
      this.#isAsking = false;
    }
  }
}
