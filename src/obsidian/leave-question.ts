import { ButtonComponent, Modal, type App } from 'obsidian';

interface Question {
  question: string;
  stay: string;
  leave: string;
}

/** Asks whether the changes not saved yet can be lost. Closing it another way than by its buttons keeps them. */
export function askToLeave(app: App, question: Question): Promise<boolean> {
  return new Promise((answer) => new LeaveQuestion(app, question, answer).open());
}

class LeaveQuestion extends Modal {
  private leaves = false;

  constructor(
    app: App,
    private readonly copy: Question,
    private readonly answer: (leaves: boolean) => void,
  ) {
    super(app);
  }

  override onOpen() {
    const { question, stay, leave } = this.copy;
    this.contentEl.createEl('p', { text: question });
    // The names Obsidian lays its own questions out by.
    const buttons = this.modalEl.createDiv({ cls: 'modal-button-container' });
    new ButtonComponent(buttons).setButtonText(stay).onClick(() => this.close());
    new ButtonComponent(buttons)
      .setButtonText(leave)
      .setDestructive()
      .onClick(() => {
        this.leaves = true;
        this.close();
      });
  }

  override onClose() {
    this.answer(this.leaves);
  }
}
