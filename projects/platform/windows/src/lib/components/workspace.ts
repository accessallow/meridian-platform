import { CdkDropListGroup } from '@angular/cdk/drag-drop';
import {
  afterNextRender,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  Injector,
  untracked,
  viewChild,
} from '@angular/core';
import { Icon, IconButton } from '@meridian/ui';
import { DockEdge, SLIDING_MODES } from '../layout/layout';
import { ViewInstance, WindowManager } from '../window-manager';
import { DockingService } from './docking';
import { DockNode } from './dock-node';
import { FloatingWindow } from './floating-window';
import { Mode } from './mode';
import { ViewSlot } from './view-slot';

/**
 * The docking area: the layout tree (or the maximised mode), sliding side bars with their
 * minimised views, floating windows, and the drop indicator while a tab is dragged.
 */
@Component({
  selector: 'mp-workspace',
  imports: [CdkDropListGroup, DockNode, FloatingWindow, Icon, IconButton, Mode, ViewSlot],
  providers: [DockingService],
  template: `
    <div class="workspace" cdkDropListGroup>
      @for (side of sides; track side) {
        @if (minimized()[side].length > 0) {
          <div
            [class]="'bar bar-' + side"
            role="toolbar"
            [attr.aria-label]="'Minimized windows, ' + side"
          >
            @for (view of minimized()[side]; track view.instanceId) {
              <button
                type="button"
                class="slide-button"
                [attr.data-view]="view.instanceId"
                [attr.aria-pressed]="windows.slidIn() === view.instanceId"
                (click)="toggleSlide(view)"
              >
                @if (view.context.icon(); as icon) {
                  <mp-icon [name]="icon" [size]="14" />
                }
                <span>{{ view.context.displayName() }}</span>
              </button>
            }
          </div>
        }
      }
      <div class="center mp-workspace-center">
        @if (maximized(); as modeId) {
          <mp-mode [modeId]="modeId" />
        } @else if (windows.visible(); as tree) {
          <mp-dock-node [node]="tree" />
        }
        @for (modeId of floating(); track modeId) {
          <mp-floating-window [modeId]="modeId" />
        }
        @if (slid(); as slid) {
          <aside
            [class]="'slide-panel slide-' + slid.side"
            role="complementary"
            [attr.aria-label]="slid.view.context.displayName()"
            (keydown.escape)="windows.slide(null)"
            (focusout)="onSlideFocusOut($event)"
          >
            <header class="slide-header">
              <span>{{ slid.view.context.displayName() }}</span>
              <span>
                <button
                  type="button"
                  mpIconButton
                  icon="restore"
                  label="Dock"
                  (click)="windows.dock(slid.view.instanceId)"
                ></button>
                <button
                  type="button"
                  mpIconButton
                  icon="minimize"
                  label="Slide out"
                  (click)="windows.slide(null)"
                ></button>
              </span>
            </header>
            <div #slideBody class="slide-body" tabindex="-1">
              <div class="view" [mpViewSlot]="slid.view.instanceId"></div>
            </div>
          </aside>
        }
        @if (indicator(); as box) {
          <div
            class="drop-indicator"
            aria-hidden="true"
            [style.left.px]="box.left"
            [style.top.px]="box.top"
            [style.width.px]="box.width"
            [style.height.px]="box.height"
          ></div>
        }
      </div>
    </div>
  `,
  styles: `
    :host {
      display: block;
      block-size: 100%;
      min-block-size: 0;
    }
    .workspace {
      display: grid;
      grid-template: 'top top top' auto 'left center right' 1fr 'bottom bottom bottom' auto / auto 1fr auto;
      block-size: 100%;
    }
    .center {
      grid-area: center;
      position: relative;
      min-inline-size: 0;
      min-block-size: 0;
      padding: 2px;
    }
    .bar {
      display: flex;
      gap: var(--mp-space-1);
      padding: var(--mp-space-1);
      background: var(--mp-color-chrome);
    }
    .bar-left {
      grid-area: left;
      flex-direction: column;
      writing-mode: vertical-rl;
      transform: rotate(180deg);
    }
    .bar-right {
      grid-area: right;
      flex-direction: column;
      writing-mode: vertical-rl;
    }
    .bar-top {
      grid-area: top;
    }
    .bar-bottom {
      grid-area: bottom;
    }
    .slide-button {
      display: inline-flex;
      align-items: center;
      gap: var(--mp-space-2);
      padding: var(--mp-space-2);
      font: inherit;
      font-size: var(--mp-font-size-small);
      color: inherit;
      background: none;
      border: 1px solid transparent;
      border-radius: var(--mp-radius);
    }
    .slide-button:hover,
    .slide-button[aria-pressed='true'] {
      background: var(--mp-color-hover);
      border-color: var(--mp-color-control-border);
    }
    .slide-panel {
      position: absolute;
      z-index: 20;
      display: flex;
      flex-direction: column;
      background: var(--mp-color-surface);
      border: 1px solid var(--mp-color-border);
      box-shadow: var(--mp-shadow-popup);
    }
    .slide-left {
      inset: 0 auto 0 0;
      inline-size: 30%;
    }
    .slide-right {
      inset: 0 0 0 auto;
      inline-size: 30%;
    }
    .slide-bottom {
      inset: auto 0 0 0;
      block-size: 35%;
    }
    .slide-top {
      inset: 0 0 auto 0;
      block-size: 35%;
    }
    .slide-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding-inline-start: var(--mp-space-3);
      background: var(--mp-color-chrome);
    }
    .slide-body {
      flex: 1;
      min-block-size: 0;
      overflow: auto;
    }
    .view {
      display: contents;
    }
    .drop-indicator {
      position: fixed;
      z-index: 1100;
      pointer-events: none;
      background: color-mix(in srgb, var(--mp-color-accent) 25%, transparent);
      border: 2px solid var(--mp-color-accent);
    }
  `,
})
export class Workspace {
  protected readonly windows = inject(WindowManager);
  private readonly docking = inject(DockingService);
  private readonly injector = inject(Injector);
  private readonly slideBody = viewChild<ElementRef<HTMLElement>>('slideBody');

  constructor() {
    // A slid-in view gets the focus it was activated with.
    effect(() => {
      const pending = this.windows.pendingFocus();
      if (!pending || pending !== this.windows.slidIn()) return;
      untracked(() => {
        if (!this.windows.takeFocus(pending)) return;
        afterNextRender(() => this.slideBody()?.nativeElement.focus(), { injector: this.injector });
      });
    });
  }

  protected readonly sides: readonly DockEdge[] = ['left', 'right', 'top', 'bottom'];

  protected readonly maximized = computed(() => this.windows.layout().maximized);

  protected readonly floating = computed(() =>
    Object.values(this.windows.layout().modes)
      .filter((m) => m.kind === 'floating')
      .map((m) => m.id),
  );

  /** Minimised views per side. */
  protected readonly minimized = computed(() => {
    const layout = this.windows.layout();
    const byId = new Map(this.windows.instances().map((i) => [i.instanceId, i]));
    const result: Record<DockEdge, ViewInstance[]> = { left: [], right: [], top: [], bottom: [] };
    for (const side of this.sides) {
      result[side] = (layout.modes[SLIDING_MODES[side]]?.views ?? []).flatMap(
        (id) => byId.get(id) ?? [],
      );
    }
    return result;
  });

  /** The slid-in view and its side. */
  protected readonly slid = computed(() => {
    const id = this.windows.slidIn();
    if (!id) return null;
    for (const side of this.sides) {
      const view = this.minimized()[side].find((v) => v.instanceId === id);
      if (view) return { view, side };
    }
    return null;
  });

  protected readonly indicator = computed(() => this.docking.target()?.rect ?? null);

  protected toggleSlide(view: ViewInstance): void {
    this.windows.slide(this.windows.slidIn() === view.instanceId ? null : view.instanceId);
  }

  /** Slides the panel out when the focus moves elsewhere, except to its own side-bar button. */
  protected onSlideFocusOut(event: FocusEvent): void {
    const next = event.relatedTarget;
    const panel = event.currentTarget;
    if (!(next instanceof HTMLElement) || !(panel instanceof HTMLElement)) return;
    if (panel.contains(next) || next.dataset['view'] === this.windows.slidIn()) return;
    this.windows.slide(null);
  }
}
