import {
  afterNextRender,
  booleanAttribute,
  Component,
  DestroyRef,
  ElementRef,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { Icon } from '@meridian/ui';
import { TreeController } from './tree-controller';
import { ROW_STYLES } from './view-styles';

/**
 * The children of the {@link ExplorerManager}'s explored context as a grid of large icons: the
 * `IconView` equivalent. The arrow keys move in two dimensions; Enter on a node with children
 * explores into it and Backspace goes back.
 */
@Component({
  selector: 'mp-icon-view',
  imports: [Icon],
  template: `
    <div
      #grid
      class="mp-viewport mp-grid"
      role="listbox"
      tabindex="0"
      aria-orientation="horizontal"
      [style.grid-template-columns]="'repeat(auto-fill, ' + tileWidth() + 'px)'"
      [attr.aria-label]="label() || null"
      [attr.aria-multiselectable]="multiple()"
      [attr.aria-activedescendant]="tree.activeId()"
      (focus)="tree.onFocus()"
      (keydown)="tree.onKeydown($event)"
      (keydown.shift.f10)="tree.onKeyboardContextMenu($event)"
      (keydown.contextmenu)="tree.onKeyboardContextMenu($event)"
    >
      @for (row of tree.rows(); track row.key) {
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
  `,
  styles: [
    ROW_STYLES,
    `
      .mp-grid {
        display: grid;
        align-content: start;
        gap: var(--mp-space-2);
        padding: var(--mp-space-2);
      }
      .mp-tile {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: var(--mp-space-1);
        padding: var(--mp-space-2);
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
      .mp-tile-text {
        max-inline-size: 100%;
        overflow-wrap: anywhere;
      }
    `,
  ],
})
export class IconView {
  readonly multiple = input(true, { transform: booleanAttribute });
  readonly label = input('');
  readonly tileWidth = input(96);

  private readonly grid = viewChild.required<ElementRef<HTMLElement>>('grid');
  private readonly width = signal(0);

  protected readonly tree = new TreeController({
    shape: 'flat',
    multiple: () => this.multiple(),
    columns: () => this.columns(),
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

  /** Tiles per line, from the measured width (one when it cannot be measured). */
  protected columns(): number {
    const gap = 8;
    return Math.max(1, Math.floor((this.width() - 2 * gap + gap) / (this.tileWidth() + gap)));
  }
}
