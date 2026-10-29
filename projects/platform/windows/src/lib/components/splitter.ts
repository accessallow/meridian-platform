import { computed, Directive, ElementRef, inject, input } from '@angular/core';
import { SplitNode } from '../layout/layout';
import { WindowManager } from '../window-manager';

const KEY_STEP = 0.02;
const MIN_SHARE = 0.05;

/**
 * The handle between two children of a split. Drag it with the pointer, or focus it and use the
 * arrow keys (Home and End move it to the extremes). A WAI-ARIA window splitter: its value is the
 * position between the two panes, in percent.
 */
@Directive({
  selector: '[mpSplitter]',
  host: {
    role: 'separator',
    tabindex: '0',
    class: 'mp-splitter',
    '[attr.aria-orientation]': 'split().orientation === "horizontal" ? "vertical" : "horizontal"',
    '[attr.aria-valuenow]': 'value()',
    'aria-valuemin': '0',
    'aria-valuemax': '100',
    '[attr.aria-label]': 'label()',
    '(pointerdown)': 'onPointerDown($event)',
    '(keydown)': 'onKeydown($event)',
  },
})
export class Splitter {
  private readonly windows = inject(WindowManager);
  private readonly element = inject<ElementRef<HTMLElement>>(ElementRef);

  /** The split, as shown (its visible children). */
  readonly split = input.required<SplitNode>();
  /** The splitter sits after child `index`. */
  readonly index = input.required<number>();
  readonly label = input('Resize');

  /** Position between the two panes, as a percentage of the pair. */
  protected readonly value = computed(() => {
    const [a, b] = this.pair();
    return Math.round((a / (a + b)) * 100);
  });

  private pair(): [number, number] {
    const weights = this.split().weights;
    return [weights[this.index()] ?? 0, weights[this.index() + 1] ?? 0];
  }

  protected onPointerDown(event: PointerEvent): void {
    if (event.button !== 0) return;
    event.preventDefault();
    const handle = this.element.nativeElement;
    const container = handle.parentElement;
    if (!container) return;
    handle.setPointerCapture(event.pointerId);
    const horizontal = this.split().orientation === 'horizontal';
    const size = horizontal
      ? container.getBoundingClientRect().width
      : container.getBoundingClientRect().height;
    const start = horizontal ? event.clientX : event.clientY;
    const startWeights = [...this.split().weights];
    const move = (e: PointerEvent) => {
      const delta = ((horizontal ? e.clientX : e.clientY) - start) / Math.max(size, 1);
      this.apply(startWeights, delta);
    };
    const up = (e: PointerEvent) => {
      handle.releasePointerCapture(e.pointerId);
      handle.removeEventListener('pointermove', move);
      handle.removeEventListener('pointerup', up);
      handle.removeEventListener('pointercancel', up);
    };
    handle.addEventListener('pointermove', move);
    handle.addEventListener('pointerup', up);
    handle.addEventListener('pointercancel', up);
  }

  protected onKeydown(event: KeyboardEvent): void {
    const horizontal = this.split().orientation === 'horizontal';
    const [a, b] = this.pair();
    let delta: number | null = null;
    if (event.key === (horizontal ? 'ArrowLeft' : 'ArrowUp')) delta = -KEY_STEP;
    else if (event.key === (horizontal ? 'ArrowRight' : 'ArrowDown')) delta = KEY_STEP;
    else if (event.key === 'Home') delta = -(a - MIN_SHARE);
    else if (event.key === 'End') delta = b - MIN_SHARE;
    if (delta === null) return;
    event.preventDefault();
    this.apply([...this.split().weights], delta);
  }

  /** Moves `delta` of the whole split from the pane after the splitter to the pane before it. */
  private apply(weights: number[], delta: number): void {
    const i = this.index();
    const a = weights[i] ?? 0;
    const b = weights[i + 1] ?? 0;
    const clamped = Math.max(-(a - MIN_SHARE), Math.min(delta, b - MIN_SHARE));
    const next = [...weights];
    next[i] = a + clamped;
    next[i + 1] = b - clamped;
    const split = this.split();
    this.windows.resize(
      split.id,
      split.children.map((c) => c.id),
      next,
    );
  }
}
