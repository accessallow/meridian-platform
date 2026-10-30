import {
  afterNextRender,
  computed,
  DestroyRef,
  Directive,
  ElementRef,
  inject,
  input,
  signal,
} from '@angular/core';

/** Rows rendered above and below the visible ones. */
const OVERSCAN = 8;
/** The viewport height assumed before it can be measured (and in environments without layout). */
const FALLBACK_HEIGHT = 600;

/**
 * Virtual scrolling for fixed-height rows: tracks the scroll position and size of its host and
 * computes which rows to render. The host scrolls; the view renders a spacer of
 * {@link VirtualViewport.totalHeight} with the rows of {@link VirtualViewport.range} offset by
 * {@link VirtualViewport.offset}.
 */
@Directive({
  selector: '[mpVirtualViewport]',
  exportAs: 'mpVirtualViewport',
  host: { '(scroll)': 'onScroll()' },
})
export class VirtualViewport {
  private readonly element = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly destroyRef = inject(DestroyRef);
  private readonly scrollTop = signal(0);
  private readonly height = signal(0);

  /** The number of rows. */
  readonly count = input.required<number>({ alias: 'mpVirtualViewport' });
  /** The row height in pixels. */
  readonly mpVirtualRowHeight = input(24);
  /** Pixels at the top that sticky content (a header row) covers. */
  readonly mpVirtualHeader = input(0);

  /** The rows to render: `[start, end)`. */
  readonly range = computed(() => {
    const size = this.mpVirtualRowHeight();
    const height = (this.height() || FALLBACK_HEIGHT) - this.mpVirtualHeader();
    const start = Math.max(0, Math.floor(this.scrollTop() / size) - OVERSCAN);
    const end = Math.min(this.count(), Math.ceil((this.scrollTop() + height) / size) + OVERSCAN);
    return { start, end: Math.max(start, end) };
  });

  readonly totalHeight = computed(() => this.count() * this.mpVirtualRowHeight());
  readonly offset = computed(() => this.range().start * this.mpVirtualRowHeight());

  /** Rows that fit in the viewport, for PageUp and PageDown. */
  readonly pageSize = computed(() =>
    Math.max(1, Math.floor((this.height() || FALLBACK_HEIGHT) / this.mpVirtualRowHeight()) - 1),
  );

  constructor() {
    afterNextRender(() => {
      const host = this.element.nativeElement;
      this.height.set(host.clientHeight);
      if (typeof ResizeObserver === 'undefined') return;
      const observer = new ResizeObserver(() => {
        this.height.set(host.clientHeight);
      });
      observer.observe(host);
      this.destroyRef.onDestroy(() => {
        observer.disconnect();
      });
    });
  }

  /** Scrolls just enough to show row `index`. */
  reveal(index: number): void {
    const host = this.element.nativeElement;
    const size = this.mpVirtualRowHeight();
    const height = (host.clientHeight || this.height() || FALLBACK_HEIGHT) - this.mpVirtualHeader();
    const top = index * size;
    let next = host.scrollTop;
    if (top < next) next = top;
    else if (top + size > next + height) next = top + size - height;
    if (next !== host.scrollTop) {
      host.scrollTop = next;
      this.scrollTop.set(next);
    }
  }

  /** A point at the bottom left of row `index`, in viewport coordinates, for a context menu. */
  pointFor(index: number): { x: number; y: number } {
    const host = this.element.nativeElement;
    const rect = host.getBoundingClientRect();
    const size = this.mpVirtualRowHeight();
    const y = rect.top + this.mpVirtualHeader() + (index + 1) * size - host.scrollTop;
    return { x: rect.left + size, y: Math.min(Math.max(y, rect.top), rect.bottom) };
  }

  /** Focuses the viewport. */
  focus(): void {
    this.element.nativeElement.focus();
  }

  protected onScroll(): void {
    this.scrollTop.set(this.element.nativeElement.scrollTop);
  }
}
