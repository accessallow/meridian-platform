import { afterRenderEffect, Directive, ElementRef, inject, input } from '@angular/core';

/**
 * Keeps a scroll container scrolled to the bottom as content is added, unless the user has
 * scrolled up. `mpStickToBottom` takes any value that changes when content is added.
 */
@Directive({
  selector: '[mpStickToBottom]',
  host: { '(scroll)': 'onScroll()' },
})
export class StickToBottom {
  readonly mpStickToBottom = input<unknown>();
  private readonly element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private atBottom = true;

  constructor() {
    afterRenderEffect({
      write: () => {
        this.mpStickToBottom();
        if (this.atBottom) this.element.scrollTop = this.element.scrollHeight;
      },
    });
  }

  protected onScroll(): void {
    const { scrollTop, scrollHeight, clientHeight } = this.element;
    this.atBottom = scrollHeight - scrollTop - clientHeight < 4;
  }
}

/** Scrolls its element into view whenever `mpScrollIntoView` becomes `true`. */
@Directive({ selector: '[mpScrollIntoView]' })
export class ScrollIntoView {
  readonly mpScrollIntoView = input(false);
  private readonly element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  constructor() {
    afterRenderEffect({
      write: () => {
        // jsdom has no scrollIntoView.
        if (this.mpScrollIntoView() && 'scrollIntoView' in this.element) {
          this.element.scrollIntoView({ block: 'nearest' });
        }
      },
    });
  }
}
