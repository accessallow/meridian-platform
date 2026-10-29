import { afterNextRender, Directive, ElementRef, inject, output } from '@angular/core';

/**
 * The text field for renaming a node in place. It takes the focus and selects its text when
 * shown. Enter or leaving the field commits; Escape cancels. Its keys never reach the view.
 */
@Directive({
  selector: 'input[mpRenameInput]',
  host: {
    '(keydown)': 'onKeydown($event)',
    '(blur)': 'finish(true)',
    '(click)': '$event.stopPropagation()',
    '(dblclick)': '$event.stopPropagation()',
  },
})
export class RenameInput {
  private readonly element = inject<ElementRef<HTMLInputElement>>(ElementRef);
  private done = false;

  /** The new name, or `null` when cancelled. */
  readonly finished = output<string | null>();

  constructor() {
    afterNextRender(() => {
      const input = this.element.nativeElement;
      input.focus();
      input.select();
    });
  }

  protected onKeydown(event: KeyboardEvent): void {
    event.stopPropagation();
    if (event.key === 'Enter') {
      event.preventDefault();
      this.finish(true);
    } else if (event.key === 'Escape') {
      event.preventDefault();
      this.finish(false);
    }
  }

  protected finish(commit: boolean): void {
    if (this.done) return;
    this.done = true;
    this.finished.emit(commit ? this.element.nativeElement.value : null);
  }
}
