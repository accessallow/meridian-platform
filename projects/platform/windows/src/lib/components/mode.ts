import { CdkDrag, CdkDragDrop, CdkDragMove, CdkDropList } from '@angular/cdk/drag-drop';
import { CdkMenuTrigger } from '@angular/cdk/menu';
import {
  afterNextRender,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  Injector,
  input,
  OnDestroy,
  signal,
  untracked,
  viewChild,
  viewChildren,
} from '@angular/core';
import { ActionMenu, ContextMenuTrigger, MenuItem } from '@meridian/actions';
import { Icon, IconButton } from '@meridian/ui';
import { DockEdge, ModeState } from '../layout/layout';
import { ViewInstance, WindowManager } from '../window-manager';
import { DockingService } from './docking';
import { ViewSlot } from './view-slot';

let nextModeElementId = 1;

/**
 * A mode: a tabbed stack of views. Tabs follow the WAI-ARIA tabs pattern (arrow keys, Home and
 * End), can be dragged to reorder, to another mode or onto a mode's edge to split it, and have a
 * context menu. Double-click maximises; middle-click closes. Editor modes show documents with
 * their modified marker and a dropdown of all documents.
 */
@Component({
  selector: 'mp-mode',
  imports: [
    CdkDrag,
    CdkDropList,
    CdkMenuTrigger,
    ActionMenu,
    ContextMenuTrigger,
    Icon,
    IconButton,
    ViewSlot,
  ],
  template: `
    @if (mode(); as mode) {
      <section
        class="mode"
        [class.editor]="mode.kind === 'editor'"
        [class.active]="isActive()"
        [attr.data-mode]="mode.id"
        [attr.aria-label]="label()"
      >
        <header class="header">
          <div
            class="tabs"
            role="tablist"
            [attr.aria-label]="label()"
            cdkDropList
            cdkDropListOrientation="horizontal"
            [cdkDropListData]="mode.id"
            [id]="'mp-tabs-' + mode.id"
            (cdkDropListDropped)="onDrop($event)"
          >
            @for (view of views(); track view.instanceId; let i = $index) {
              <div
                #tab
                class="tab"
                role="tab"
                cdkDrag
                [cdkDragData]="view.instanceId"
                [id]="tabId(view)"
                [attr.data-view]="view.instanceId"
                [attr.aria-selected]="view.instanceId === mode.selected"
                [attr.aria-controls]="panelId"
                [attr.title]="view.context.tooltip() || null"
                [tabindex]="view.instanceId === mode.selected ? 0 : -1"
                [mpContextMenu]="tabMenu(view)"
                [mpContextMenuLabel]="view.context.displayName()"
                (cdkDragMoved)="onDragMoved($event)"
                (click)="activate(view, false)"
                (dblclick)="windows.toggleMaximize(mode.id)"
                (auxclick)="onAuxClick($event, view)"
                (keydown)="onTabKeydown($event, view)"
              >
                @if (view.context.icon(); as icon) {
                  <mp-icon [name]="icon" [size]="14" />
                }
                <span class="title">{{
                  view.context.htmlDisplayName() ?? view.context.displayName()
                }}</span>
                @if (view.context.dirty()) {
                  <span class="dirty" aria-label="modified">●</span>
                }
                @if (view.definition.closable) {
                  <span
                    class="close"
                    aria-hidden="true"
                    [attr.title]="'Close ' + view.context.displayName()"
                    (click)="close($event, view)"
                    (pointerdown)="$event.stopPropagation()"
                  >
                    <mp-icon name="close" [size]="12" />
                  </span>
                }
              </div>
            }
          </div>
          <div class="buttons">
            @if (mode.kind === 'editor' && views().length > 0) {
              <button
                type="button"
                mpIconButton
                icon="chevron-down"
                label="Documents"
                [cdkMenuTriggerFor]="documents"
              ></button>
            }
            @if (mode.kind === 'floating' || mode.kind === 'sliding') {
              @if (selectedView(); as view) {
                <button
                  type="button"
                  mpIconButton
                  icon="restore"
                  label="Dock"
                  (click)="windows.dock(view.instanceId)"
                ></button>
              }
            } @else {
              @if (mode.kind === 'view' && selectedView(); as view) {
                <button
                  type="button"
                  mpIconButton
                  icon="minimize"
                  label="Minimize"
                  (click)="windows.minimize(view.instanceId)"
                ></button>
              }
              <button
                type="button"
                mpIconButton
                [icon]="maximized() ? 'restore' : 'maximize'"
                [label]="maximized() ? 'Restore' : 'Maximize'"
                (click)="windows.toggleMaximize(mode.id)"
              ></button>
            }
          </div>
        </header>
        <div
          #content
          class="content"
          role="tabpanel"
          tabindex="-1"
          [id]="panelId"
          [attr.aria-labelledby]="selectedTabId()"
          (focusin)="onFocusIn()"
        >
          @if (selectedView(); as view) {
            <div class="view" [mpViewSlot]="view.instanceId" (loaded)="failed.set(!$event)"></div>
            @if (failed()) {
              <p class="empty">This view could not be loaded.</p>
            }
          } @else {
            <p class="empty">No documents are open.</p>
          }
        </div>
      </section>
      <ng-template #documents>
        <mp-action-menu [items]="documentItems()" label="Documents" />
      </ng-template>
    }
  `,
  styles: `
    :host {
      display: block;
      block-size: 100%;
      min-inline-size: 0;
      min-block-size: 0;
    }
    .mode {
      display: flex;
      flex-direction: column;
      block-size: 100%;
      background: var(--mp-color-surface);
      border: 1px solid var(--mp-color-border);
    }
    .mode.active {
      border-color: var(--mp-color-focus);
    }
    .header {
      display: flex;
      align-items: stretch;
      min-block-size: calc(var(--mp-control-height) + 2px);
      background: var(--mp-color-chrome);
      border-block-end: 1px solid var(--mp-color-border);
    }
    .tabs {
      display: flex;
      flex: 1;
      min-inline-size: 0;
      overflow: hidden;
    }
    .tab {
      display: flex;
      align-items: center;
      gap: var(--mp-space-2);
      max-inline-size: 220px;
      padding-inline: var(--mp-space-3);
      border-inline-end: 1px solid var(--mp-color-border);
      white-space: nowrap;
      cursor: default;
      user-select: none;
    }
    .tab[aria-selected='true'] {
      background: var(--mp-color-surface);
      box-shadow: inset 0 -2px 0 var(--mp-color-text-muted);
    }
    .mode.active .tab[aria-selected='true'] {
      box-shadow: inset 0 -2px 0 var(--mp-color-accent);
    }
    .title {
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .dirty {
      color: var(--mp-color-accent);
      font-size: 10px;
    }
    .close {
      display: inline-flex;
      border-radius: var(--mp-radius);
      opacity: 0.6;
    }
    .close:hover {
      background: var(--mp-color-hover);
      opacity: 1;
    }
    .buttons {
      display: flex;
      align-items: center;
    }
    .content {
      position: relative;
      flex: 1;
      min-block-size: 0;
      overflow: auto;
    }
    .view {
      display: contents;
    }
    .content:focus-visible {
      outline-offset: -2px;
    }
    .empty {
      display: grid;
      place-items: center;
      block-size: 100%;
      margin: 0;
      color: var(--mp-color-text-muted);
    }
    .cdk-drag-preview {
      opacity: 0.85;
    }
    .cdk-drag-placeholder {
      opacity: 0.4;
    }
  `,
})
export class Mode implements OnDestroy {
  protected readonly windows = inject(WindowManager);
  private readonly docking = inject(DockingService);
  private readonly injector = inject(Injector);
  private readonly content = viewChild<ElementRef<HTMLElement>>('content');
  private readonly tabs = viewChildren<string, ElementRef<HTMLElement>>('tab', {
    read: ElementRef,
  });
  private unregister: (() => void) | null = null;

  /** The mode to show. */
  readonly modeId = input.required<string>();

  protected readonly panelId = `mp-mode-panel-${String(nextModeElementId++)}`;
  protected readonly failed = signal(false);

  protected readonly mode = computed(
    (): ModeState | null => this.windows.layout().modes[this.modeId()] ?? null,
  );

  protected readonly views = computed((): readonly ViewInstance[] => {
    const ids = this.mode()?.views ?? [];
    const byId = new Map(this.windows.instances().map((i) => [i.instanceId, i]));
    return ids.flatMap((id) => byId.get(id) ?? []);
  });

  protected readonly selectedView = computed(
    () => this.views().find((v) => v.instanceId === this.mode()?.selected) ?? null,
  );
  protected readonly selectedTabId = computed(() => {
    const view = this.selectedView();
    return view ? this.tabId(view) : null;
  });
  protected readonly isActive = computed(() =>
    this.views().some((v) => v.instanceId === this.windows.active()),
  );
  protected readonly maximized = computed(() => this.windows.layout().maximized === this.modeId());
  protected readonly label = computed(() => {
    const mode = this.mode();
    if (!mode) return '';
    const kind =
      mode.kind === 'editor' ? 'Documents' : mode.kind === 'floating' ? 'Floating window' : 'Views';
    return `${kind}: ${mode.id}`;
  });

  protected readonly documentItems = computed((): readonly MenuItem[] =>
    this.views().map((view) => ({
      kind: 'command',
      id: view.instanceId,
      label: `${view.context.dirty() ? '● ' : ''}${view.context.displayName()}`,
      run: () => {
        this.activate(view, true);
      },
    })),
  );

  constructor() {
    effect(() => {
      const element = this.content()?.nativeElement;
      const modeId = this.modeId();
      untracked(() => {
        this.unregister?.();
        this.unregister = element ? this.docking.register(modeId, element) : null;
      });
    });
    effect(() => {
      const pending = this.windows.pendingFocus();
      const selected = this.mode()?.selected;
      if (!pending || pending !== selected) return;
      untracked(() => {
        if (!this.windows.takeFocus(pending)) return;
        afterNextRender(() => this.content()?.nativeElement.focus(), { injector: this.injector });
      });
    });
    effect(() => {
      this.selectedView();
      untracked(() => {
        this.failed.set(false);
      });
    });
  }

  ngOnDestroy(): void {
    this.unregister?.();
  }

  protected tabId(view: ViewInstance): string {
    return `${this.panelId}-tab-${view.instanceId}`;
  }

  protected activate(view: ViewInstance, focus: boolean): void {
    this.windows.activate(view.instanceId, focus);
  }

  protected onFocusIn(): void {
    const view = this.selectedView();
    if (view && this.windows.active() !== view.instanceId) this.windows.activate(view.instanceId);
  }

  protected close(event: Event, view: ViewInstance): void {
    event.stopPropagation();
    void this.windows.close(view.instanceId);
  }

  protected onAuxClick(event: MouseEvent, view: ViewInstance): void {
    if (event.button !== 1) return;
    event.preventDefault();
    void this.windows.close(view.instanceId);
  }

  protected onTabKeydown(event: KeyboardEvent, view: ViewInstance): void {
    const views = this.views();
    const index = views.indexOf(view);
    const focusTab = (target: ViewInstance | undefined) => {
      if (!target) return;
      this.activate(target, false);
      afterNextRender(
        () =>
          this.tabs()
            .find((tab) => tab.nativeElement.dataset['view'] === target.instanceId)
            ?.nativeElement.focus(),
        { injector: this.injector },
      );
    };
    if (
      event.altKey &&
      event.shiftKey &&
      (event.key === 'ArrowLeft' || event.key === 'ArrowRight')
    ) {
      event.preventDefault();
      const to = Math.max(
        0,
        Math.min(views.length - 1, index + (event.key === 'ArrowLeft' ? -1 : 1)),
      );
      this.windows.move(view.instanceId, this.modeId(), to);
      focusTab(view);
      return;
    }
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    switch (event.key) {
      case 'ArrowLeft':
        event.preventDefault();
        focusTab(views[(index - 1 + views.length) % views.length]);
        break;
      case 'ArrowRight':
        event.preventDefault();
        focusTab(views[(index + 1) % views.length]);
        break;
      case 'Home':
        event.preventDefault();
        focusTab(views[0]);
        break;
      case 'End':
        event.preventDefault();
        focusTab(views[views.length - 1]);
        break;
      case 'Enter':
      case ' ':
        event.preventDefault();
        this.activate(view, true);
        break;
    }
  }

  protected onDragMoved(event: CdkDragMove<string>): void {
    this.docking.move(event.pointerPosition);
  }

  protected onDrop(event: CdkDragDrop<string, string, string>): void {
    const target = this.docking.end();
    const instanceId = event.item.data;
    if (event.isPointerOverContainer) {
      this.windows.move(instanceId, event.container.data, event.currentIndex);
    } else if (target) {
      if (target.zone === 'center') this.windows.move(instanceId, target.modeId);
      else this.windows.split(instanceId, target.modeId, target.zone);
    }
  }

  /** The tab context menu. */
  protected tabMenu(view: ViewInstance): readonly MenuItem[] {
    const layout = this.windows.layout();
    const mode = this.mode();
    const id = view.instanceId;
    const kind = mode?.kind;
    const others = this.views().length > 1;
    const item = (
      itemId: string,
      label: string,
      run: () => unknown,
      disabled = false,
    ): MenuItem => ({
      kind: 'command',
      id: itemId,
      label,
      ...(disabled ? { disabled } : {}),
      run: () => {
        void run();
      },
    });
    const separator = (itemId: string): MenuItem => ({ kind: 'separator', id: itemId });
    const targets = Object.values(layout.modes).filter(
      (m) =>
        m.id !== mode?.id &&
        m.kind !== 'sliding' &&
        m.kind !== 'floating' &&
        (m.views.length > 0 || m.permanent),
    );
    const moveItems = signal<readonly MenuItem[]>(
      targets.map((m) =>
        item(`move-${m.id}`, m.id, () => {
          this.windows.move(id, m.id);
        }),
      ),
    );
    const splitItems = signal<readonly MenuItem[]>(
      (['right', 'left', 'bottom', 'top'] as DockEdge[]).map((edge) =>
        item(`split-${edge}`, `Split ${edge[0]?.toUpperCase() ?? ''}${edge.slice(1)}`, () => {
          this.windows.split(id, mode?.id ?? '', edge);
        }),
      ),
    );
    const items: MenuItem[] = [
      item('close', 'Close', () => this.windows.close(id), !view.definition.closable),
      item('close-others', 'Close Others', () => this.windows.closeOthers(id), !others),
      item('close-all', 'Close All', () => this.windows.closeAll((i) => i.mode === mode?.id)),
    ];
    if (kind === 'editor')
      items.push(
        item('close-documents', 'Close Document Windows', () => this.windows.closeDocuments()),
      );
    items.push(separator('sep-1'));
    if (kind !== 'floating' && kind !== 'sliding') {
      items.push(
        item('maximize', this.maximized() ? 'Restore' : 'Maximize', () => {
          this.windows.toggleMaximize(mode?.id);
        }),
      );
    }
    if (kind === 'view')
      items.push(
        item('minimize', 'Minimize', () => {
          this.windows.minimize(id);
        }),
      );
    if (kind === 'floating' || kind === 'sliding')
      items.push(
        item('dock', 'Dock', () => {
          this.windows.dock(id);
        }),
      );
    else
      items.push(
        item('float', 'Float', () => {
          this.windows.float(id);
        }),
      );
    items.push(separator('sep-2'));
    if (targets.length > 0)
      items.push({
        kind: 'submenu',
        id: 'move',
        label: signal('Move To').asReadonly(),
        icon: null,
        folder: null,
        items: moveItems,
      });
    if (kind !== 'floating' && kind !== 'sliding') {
      items.push({
        kind: 'submenu',
        id: 'split',
        label: signal('Split').asReadonly(),
        icon: null,
        folder: null,
        items: splitItems,
      });
    }
    if (view.definition.cloneable) items.push(item('clone', 'Clone', () => this.windows.clone(id)));
    return items;
  }
}
