import { CdkDrag, CdkDragEnd, CdkDragHandle } from '@angular/cdk/drag-drop';
import {
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  input,
  OnInit,
  signal,
} from '@angular/core';
import { IconButton } from '@meridian/ui';
import { Bounds } from '../layout/layout';
import { WindowManager } from '../window-manager';
import { Mode } from './mode';

/** Pixels a key press moves or resizes by; with Ctrl, one pixel. */
const STEP = 10;
const MIN_WIDTH = 160;
const MIN_HEIGHT = 100;

/**
 * A floating window: an in-page panel holding a mode, dragged by its title bar and resized from
 * its corner. With the keyboard, the arrow keys on its Move or Resize button move it, and Shift
 * with the arrow keys resizes it. Its bounds persist with the layout.
 */
@Component({
  selector: 'mp-floating-window',
  imports: [CdkDrag, CdkDragHandle, IconButton, Mode],
  template: `
    @if (bounds(); as b) {
      <div
        class="floating"
        role="dialog"
        aria-modal="false"
        [attr.aria-label]="title()"
        [attr.data-floating]="modeId()"
        cdkDrag
        cdkDragBoundary=".mp-workspace-center"
        [cdkDragFreeDragPosition]="{ x: b.x, y: b.y }"
        [style.inline-size.px]="b.width"
        [style.block-size.px]="b.height"
        (cdkDragEnded)="onMoved($event)"
      >
        <div class="title" cdkDragHandle>
          <span class="name">{{ title() }}</span>
          <button
            type="button"
            mpIconButton
            icon="move"
            label="Move or Resize"
            tooltip="Move or Resize: arrow keys move, Shift and arrow keys resize"
            aria-keyshortcuts="ArrowLeft ArrowRight ArrowUp ArrowDown Shift+ArrowLeft Shift+ArrowRight Shift+ArrowUp Shift+ArrowDown"
            (keydown)="onMoveKey($event)"
          ></button>
          @if (selected(); as id) {
            <button
              type="button"
              mpIconButton
              icon="restore"
              label="Dock"
              (click)="windows.dock(id)"
            ></button>
          }
          <span class="cdk-visually-hidden" aria-live="polite">{{ announcement() }}</span>
        </div>
        <div class="body">
          <mp-mode [modeId]="modeId()" />
        </div>
      </div>
    }
  `,
  styles: `
    :host {
      position: absolute;
      inset: 0 auto auto 0;
      z-index: 10;
    }
    .floating {
      display: flex;
      flex-direction: column;
      min-inline-size: 160px;
      min-block-size: 100px;
      overflow: hidden;
      resize: both;
      background: var(--mp-color-surface);
      border: 1px solid var(--mp-color-border);
      box-shadow: var(--mp-shadow-popup);
    }
    .title {
      display: flex;
      align-items: center;
      padding-inline-start: var(--mp-space-3);
      font-size: var(--mp-font-size-small);
      background: var(--mp-color-chrome);
      cursor: move;
    }
    .name {
      flex: 1;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .body {
      flex: 1;
      min-block-size: 0;
    }
  `,
})
export class FloatingWindow implements OnInit {
  protected readonly windows = inject(WindowManager);
  private readonly element = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly destroyRef = inject(DestroyRef);

  readonly modeId = input.required<string>();

  protected readonly mode = computed(() => this.windows.layout().modes[this.modeId()] ?? null);
  protected readonly bounds = computed(() => this.mode()?.bounds ?? null);
  protected readonly selected = computed(() => this.mode()?.selected ?? null);
  protected readonly title = computed(() => {
    const id = this.selected();
    return (id ? this.windows.contextOf(id)?.displayName() : null) ?? 'Floating window';
  });
  /** Tells screen readers the new position or size after a key press. */
  protected readonly announcement = signal('');

  ngOnInit(): void {
    // The window is resized natively (CSS resize); remember its new size.
    if (typeof ResizeObserver === 'undefined') return;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const observer = new ResizeObserver(([entry]) => {
      const box = entry?.borderBoxSize[0];
      if (!box) return;
      if (timer !== null) clearTimeout(timer);
      timer = setTimeout(() => {
        const bounds = this.bounds();
        if (!bounds) return;
        const width = Math.round(box.inlineSize);
        const height = Math.round(box.blockSize);
        if (width !== bounds.width || height !== bounds.height)
          this.windows.setBounds(this.modeId(), { ...bounds, width, height });
      }, 200);
    });
    const panel = this.element.nativeElement.querySelector('.floating');
    if (panel) observer.observe(panel);
    this.destroyRef.onDestroy(() => {
      observer.disconnect();
      if (timer !== null) clearTimeout(timer);
    });
  }

  /** Arrow keys move the window, Shift and arrow keys resize it; Ctrl makes the step 1 pixel. */
  protected onMoveKey(event: KeyboardEvent): void {
    const bounds = this.bounds();
    const direction = ARROWS[event.key];
    if (!bounds || !direction || event.altKey || event.metaKey) return;
    event.preventDefault();
    event.stopPropagation();
    const step = event.ctrlKey ? 1 : STEP;
    const [dx, dy] = [direction[0] * step, direction[1] * step];
    const area = this.element.nativeElement.parentElement;
    const next = event.shiftKey ? resized(bounds, dx, dy, area) : moved(bounds, dx, dy, area);
    this.windows.setBounds(this.modeId(), next);
    this.announcement.set(
      event.shiftKey
        ? `Size ${String(next.width)} by ${String(next.height)}`
        : `Position ${String(next.x)}, ${String(next.y)}`,
    );
  }

  protected onMoved(event: CdkDragEnd): void {
    const bounds = this.bounds();
    if (!bounds) return;
    const { x, y } = event.source.getFreeDragPosition();
    this.windows.setBounds(this.modeId(), { ...bounds, x: Math.round(x), y: Math.round(y) });
  }
}

const ARROWS: Readonly<Record<string, readonly [number, number]>> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

/**
 * The size of the docking area the window floats in, or `null` where there is no layout (then
 * only the minimum size and the top left corner limit it).
 */
function areaSize(area: HTMLElement | null): { width: number; height: number } | null {
  if (!area?.clientWidth || !area.clientHeight) return null;
  return { width: area.clientWidth, height: area.clientHeight };
}

/** Moves `bounds`, keeping the window inside the docking area. */
function moved(bounds: Bounds, dx: number, dy: number, area: HTMLElement | null): Bounds {
  const size = areaSize(area);
  const maxX = size ? Math.max(0, size.width - bounds.width) : Number.POSITIVE_INFINITY;
  const maxY = size ? Math.max(0, size.height - bounds.height) : Number.POSITIVE_INFINITY;
  return {
    ...bounds,
    x: Math.min(maxX, Math.max(0, bounds.x + dx)),
    y: Math.min(maxY, Math.max(0, bounds.y + dy)),
  };
}

/** Resizes `bounds` from its bottom right corner, within the minimum size and the docking area. */
function resized(bounds: Bounds, dx: number, dy: number, area: HTMLElement | null): Bounds {
  const size = areaSize(area);
  const maxWidth = size ? Math.max(MIN_WIDTH, size.width - bounds.x) : Number.POSITIVE_INFINITY;
  const maxHeight = size ? Math.max(MIN_HEIGHT, size.height - bounds.y) : Number.POSITIVE_INFINITY;
  return {
    ...bounds,
    width: Math.min(maxWidth, Math.max(MIN_WIDTH, bounds.width + dx)),
    height: Math.min(maxHeight, Math.max(MIN_HEIGHT, bounds.height + dy)),
  };
}
