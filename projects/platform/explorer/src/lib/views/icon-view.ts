import {
  afterNextRender,
  booleanAttribute,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { Icon, VirtualViewport } from '@meridian/ui';
import { TreeController } from './tree-controller';
import { ROW_STYLES } from './view-styles';

/** The space between tiles and around the grid, in pixels. */
const GAP = 8;

/**
 * The children of the {@link ExplorerManager}'s explored context as a grid of large icons: the
 * `IconView` equivalent. The arrow keys move in two dimensions; Enter on a node with children
 * explores into it and Backspace goes back. Tiles have a fixed size and only the visible lines
 * are rendered, so it handles large folders.
 */
@Component({
  selector: 'mp-icon-view',
  imports: [Icon, VirtualViewport],
  template: `
    <div
      #grid
      #viewport="mpVirtualViewport"
      class="mp-viewport"
      role="listbox"
      tabindex="0"
      aria-orientation="horizontal"
      [mpVirtualViewport]="lines()"
      [mpVirtualRowHeight]="tileHeight() + gap"
      [attr.aria-label]="label() || null"
      [attr.aria-multiselectable]="multiple()"
      [attr.aria-activedescendant]="tree.activeId()"
      (focus)="tree.onFocus()"
      (keydown)="tree.onKeydown($event)"
      (keydown.shift.f10)="tree.onKeyboardContextMenu($event)"
      (keydown.contextmenu)="tree.onKeyboardContextMenu($event)"
    >
      <div class="mp-spacer" role="none" [style.height.px]="viewport.totalHeight() + gap">
        <div
          class="mp-window mp-grid"
          role="none"
          [style.transform]="'translateY(' + viewport.offset() + 'px)'"
          [style.grid-template-columns]="'repeat(' + tree.columns() + ', ' + tileWidth() + 'px)'"
          [style.grid-auto-rows.px]="tileHeight()"
        >
          @for (row of tree.visibleRows(); track row.key) {
            <!-- eslint-disable-next-line @angular-eslint/template/click-events-have-key-events, @angular-eslint/template/interactive-supports-focus -- The container owns the focus (aria-activedescendant) and handles the keyboard for its rows. -->
            <div
              class="mp-tile"
              role="option"
              [id]="tree.idOf(row)"
              [attr.aria-selected]="tree.navigation.selected().has(row.node)"
              [attr.aria-setsize]="row.setSize"
              [attr.aria-posinset]="row.position"
              [attr.title]="row.node.shortDescription() || null"
              [attr.data-node]="row.node.name()"
              [class.mp-focused]="tree.navigation.focused() === row.node"
              (click)="tree.onClick(row, $event)"
              (dblclick)="tree.onDoubleClick(row)"
              (contextmenu)="tree.onContextMenu(row, $event)"
            >
              <mp-icon [name]="row.node.icon() ?? 'file'" [size]="32" />
              <span class="mp-tile-text">{{ row.node.displayName() }}</span>
            </div>
          }
        </div>
      </div>
    </div>
  `,
  styles: [
    ROW_STYLES,
    `
      .mp-grid {
        display: grid;
        align-content: start;
        gap: 8px;
        padding: 8px;
      }
      .mp-tile {
        display: flex;
        flex-direction: column;
        align-items: center;
        box-sizing: border-box;
        gap: var(--mp-space-1);
        min-block-size: 0;
        padding: var(--mp-space-2);
        overflow: hidden;
        text-align: center;
        border-radius: var(--mp-radius);
        cursor: default;
        user-select: none;
      }
      .mp-tile:hover {
        background: var(--mp-color-hover);
      }
      .mp-tile[aria-selected='true'] {
        background: var(--mp-color-selected);
      }
      .mp-viewport:focus-within .mp-tile.mp-focused {
        outline: 2px solid var(--mp-color-focus);
        outline-offset: -2px;
      }
      /* Two lines at most, so every tile has the same height; the full name stays in the DOM. */
      .mp-tile-text {
        display: -webkit-box;
        max-inline-size: 100%;
        overflow: hidden;
        overflow-wrap: anywhere;
        -webkit-box-orient: vertical;
        -webkit-line-clamp: 2;
        line-clamp: 2;
      }
    `,
  ],
})
export class IconView {
  readonly multiple = input(true, { transform: booleanAttribute });
  readonly label = input('');
  readonly tileWidth = input(96);
  /** Fits a 32-pixel icon and two lines of text. */
  readonly tileHeight = input(84);

  protected readonly gap = GAP;
  private readonly grid = viewChild.required<ElementRef<HTMLElement>>('grid');
  private readonly viewport = viewChild.required(VirtualViewport);
  private readonly width = signal(0);

  protected readonly tree = new TreeController({
    shape: 'flat',
    multiple: () => this.multiple(),
    columns: () => this.columns(),
    viewport: () => this.viewport(),
    focus: () => {
      this.grid().nativeElement.focus();
    },
    menuPoint: () => {
      const rect = this.grid().nativeElement.getBoundingClientRect();
      return { x: rect.left + 16, y: rect.top + 16 };
    },
  });

  constructor() {
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      const element = this.grid().nativeElement;
      this.width.set(element.clientWidth);
      if (typeof ResizeObserver === 'undefined') return;
      const observer = new ResizeObserver(() => {
        this.width.set(element.clientWidth);
      });
      observer.observe(element);
      destroyRef.onDestroy(() => {
        observer.disconnect();
      });
    });
  }

  /** Lines of tiles, which the viewport scrolls through. */
  protected readonly lines = computed(() =>
    Math.ceil(this.tree.rows().length / this.tree.columns()),
  );

  /** Tiles per line, from the measured width (one when it cannot be measured). */
  protected columns(): number {
    return Math.max(1, Math.floor((this.width() - GAP) / (this.tileWidth() + GAP)));
  }
}
