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
