import { CdkDrag, CdkDragEnd, CdkDragHandle } from '@angular/cdk/drag-drop';
import { Component, computed, DestroyRef, ElementRef, inject, input, OnInit } from '@angular/core';
import { IconButton } from '@meridian/ui';
import { WindowManager } from '../window-manager';
import { Mode } from './mode';

/**
 * A floating window: an in-page panel holding a mode, dragged by its title bar and resized from
 * its corner. Its bounds persist with the layout.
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
          <span>{{ title() }}</span>
          @if (selected(); as id) {
            <button
              type="button"
              mpIconButton
              icon="restore"
              label="Dock"
              (click)="windows.dock(id)"
            ></button>
          }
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
      justify-content: space-between;
      padding-inline-start: var(--mp-space-3);
      font-size: var(--mp-font-size-small);
      background: var(--mp-color-chrome);
      cursor: move;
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

  protected onMoved(event: CdkDragEnd): void {
    const bounds = this.bounds();
    if (!bounds) return;
    const { x, y } = event.source.getFreeDragPosition();
    this.windows.setBounds(this.modeId(), { ...bounds, x: Math.round(x), y: Math.round(y) });
  }
}
