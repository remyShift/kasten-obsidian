/** jsdom has no modal dialog, and every pane holds that of a new card, closed: this stands for a browser's. */
export function giveDialogsTo({ prototype }: typeof HTMLDialogElement): void {
  Object.assign(prototype, {
    showModal(this: HTMLDialogElement) {
      this.open = true;
    },
    close(this: HTMLDialogElement) {
      if (!this.open) return;
      this.open = false;
      this.dispatchEvent(new Event('close'));
    },
  });
}

if (typeof HTMLDialogElement !== 'undefined') giveDialogsTo(HTMLDialogElement);
