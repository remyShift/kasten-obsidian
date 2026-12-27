import type { OpenPanel } from '@/features/projects/projects-host';

export class TabPanel {
  readonly #ask: () => Promise<boolean>;
  #panel: OpenPanel | null = null;
  #isAsking = false;

  constructor(ask: () => Promise<boolean>) {
    this.#ask = ask;
  }

  readonly follow = (panel: OpenPanel): (() => void) => {
    this.#panel = panel;
    return () => {
      if (this.#panel === panel) this.#panel = null;
    };
  };

  save(): boolean {
    return this.#panel?.save() ?? false;
  }

  close(): boolean {
    return this.#panel?.close() ?? false;
  }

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
