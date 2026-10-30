import {
  booleanAttribute,
  Component,
  computed,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { I18nService, MessageRef, msg } from '@meridian/core';
import { findProperty, Node } from '@meridian/nodes';
import { Icon } from '@meridian/ui';
import { NodeLabel } from './node-label';
import { RenameInput } from './rename-input';
import { NodeRow } from './rows';
import { TreeController } from './tree-controller';
import { ROW_STYLES } from './view-styles';
import { VirtualViewport } from './virtual-viewport';

/** A column of an {@link OutlineView}: the values of one property of each node. */
export interface OutlineColumn {
  /** The property id. */
  readonly id: string;
  readonly displayName: MessageRef;
  /** Default `true`. */
  readonly sortable?: boolean;
  /** A CSS grid track size. Default `minmax(6em, 1fr)`. */
  readonly width?: string;
}

/** The id of the tree column for {@link OutlineSort}. */
export const TREE_COLUMN = '';

/** How an outline view is sorted. Sorting applies to the children of every node. */
export interface OutlineSort {
  /** A column id, or {@link TREE_COLUMN} for the display names. */
  readonly column: string;
  readonly direction: 'ascending' | 'descending';
}

/**
 * A tree-table: the tree of the {@link ExplorerManager}'s root context, with one column per
 * property (the `OutlineView` equivalent). Column headers sort; the keyboard works as in the
 * tree view.
 */
@Component({
  selector: 'mp-outline-view',
  imports: [VirtualViewport, NodeLabel, RenameInput, Icon],
  template: `
    <div
      #viewport="mpVirtualViewport"
      class="mp-viewport"
      role="treegrid"
      tabindex="0"
      [mpVirtualViewport]="tree.rows().length"
      [mpVirtualRowHeight]="rowHeight()"
      [mpVirtualHeader]="rowHeight()"
      [attr.aria-label]="label() || null"
      [attr.aria-multiselectable]="multiple()"
      [attr.aria-activedescendant]="tree.activeId()"
      [attr.aria-rowcount]="tree.rows().length + 1"
      [attr.aria-colcount]="columns().length + 1"
      (focus)="tree.onFocus()"
      (keydown)="tree.onKeydown($event)"
      (keydown.shift.f10)="tree.onKeyboardContextMenu($event)"
      (keydown.contextmenu)="tree.onKeyboardContextMenu($event)"
    >
      <div
        class="mp-header"
        role="row"
        aria-rowindex="1"
        [style.height.px]="rowHeight()"
        [style.grid-template-columns]="grid()"
      >
        @for (column of headers(); track column.id; let i = $index) {
          <div
            role="columnheader"
            class="mp-header-cell"
            [attr.aria-colindex]="i + 1"
            [attr.aria-sort]="ariaSort(column.id)"
          >
            @if (column.sortable) {
              <button
                type="button"
                class="mp-sort"
                tabindex="-1"
                (click)="toggleSort(column.id)"
                (keydown)="$event.stopPropagation()"
              >
                {{ column.label() }}
                @if (sort()?.column === column.id) {
                  <mp-icon [name]="sort()?.direction === 'ascending' ? 'arrow-up' : 'arrow-down'" />
                }
              </button>
            } @else {
              <span class="mp-sort">{{ column.label() }}</span>
            }
          </div>
        }
      </div>
      <div class="mp-spacer" role="none" [style.height.px]="viewport.totalHeight()">
        <div class="mp-window" role="none" [style.transform]="translate(viewport.offset())">
          @for (row of tree.visibleRows(); track row.key; let i = $index) {
            <!-- eslint-disable-next-line @angular-eslint/template/click-events-have-key-events, @angular-eslint/template/interactive-supports-focus -- The container owns the focus (aria-activedescendant) and handles the keyboard for its rows. -->
            <div
              class="mp-row mp-grid-row"
              role="row"
              [class.mp-placeholder]="row.kind !== 'node'"
              [id]="tree.idOf(row)"
              [style.height.px]="rowHeight()"
              [style.grid-template-columns]="grid()"
              [attr.aria-rowindex]="viewport.range().start + i + 2"
              [attr.aria-level]="row.level"
              [attr.aria-setsize]="row.setSize"
              [attr.aria-posinset]="row.position"
              [attr.aria-expanded]="row.expandable ? row.expanded : null"
              [attr.aria-selected]="
                row.kind === 'node' ? tree.navigation.selected().has(row.node) : null
              "
              [attr.aria-disabled]="row.kind === 'node' ? null : 'true'"
              [attr.title]="row.node.shortDescription() || null"
              [attr.draggable]="row.kind === 'node' && tree.canDrag(row) ? 'true' : null"
              [attr.data-node]="row.kind === 'node' ? row.node.name() : null"
              [class.mp-focused]="row.kind === 'node' && tree.navigation.focused() === row.node"
              [class.mp-drop-into]="dropZone(row) === 'into'"
              [class.mp-drop-before]="dropZone(row) === 'before'"
              [class.mp-drop-after]="dropZone(row) === 'after'"
              (click)="tree.onClick(row, $event)"
              (dblclick)="tree.onDoubleClick(row)"
              (contextmenu)="tree.onContextMenu(row, $event)"
              (dragstart)="tree.onDragStart(row, $event)"
              (dragover)="tree.onDragOver(row, $event)"
              (dragleave)="tree.onDragLeave(row)"
              (drop)="tree.onDrop(row, $event)"
              (dragend)="tree.onDragEnd()"
            >
              <div
                role="gridcell"
                class="mp-cell mp-tree-cell"
                aria-colindex="1"
                [style.padding-inline-start.px]="indent(row)"
              >
                @if (row.kind === 'node') {
                  <span
                    class="mp-twisty"
                    aria-hidden="true"
                    (click)="tree.onTwistyClick(row, $event)"
                  >
                    @if (row.expandable) {
                      <mp-icon [name]="row.expanded ? 'chevron-down' : 'chevron-right'" />
                    }
                  </span>
                  @if (tree.renaming() === row.node) {
                    <input
                      mpRenameInput
                      class="mp-rename"
                      [value]="row.node.displayName()"
                      [attr.aria-label]="row.node.displayName()"
                      (finished)="tree.finishRename(row.node, $event)"
                    />
                  } @else {
                    <mp-node-label [node]="row.node" />
                  }
                } @else {
                  <span class="mp-twisty"></span>
                  {{ row.kind === 'wait' ? tree.pleaseWait() : tree.loadFailed() }}
                }
              </div>
              @for (column of columns(); track column.id; let c = $index) {
                <div role="gridcell" class="mp-cell" [attr.aria-colindex]="c + 2">
                  {{ row.kind === 'node' ? cell(row.node, column.id) : '' }}
                </div>
              }
            </div>
          }
        </div>
      </div>
    </div>
  `,
  styles: [
    ROW_STYLES,
    `
      .mp-header {
        position: sticky;
        inset-block-start: 0;
        z-index: 1;
        display: grid;
        min-inline-size: 100%;
        background: var(--mp-color-chrome);
        border-block-end: 1px solid var(--mp-color-border);
      }
      .mp-header-cell {
        display: flex;
        min-inline-size: 0;
        border-inline-end: 1px solid var(--mp-color-border);
      }
      .mp-sort {
        display: flex;
        flex: 1;
        align-items: center;
        gap: var(--mp-space-1);
        min-inline-size: 0;
        padding-inline: var(--mp-space-2);
        font: inherit;
        font-weight: 600;
        color: inherit;
        text-align: start;
        background: none;
        border: 0;
      }
      button.mp-sort:hover {
        background: var(--mp-color-hover);
      }
      button.mp-sort:focus-visible {
        outline: 2px solid var(--mp-color-focus);
        outline-offset: -2px;
      }
      .mp-grid-row {
        display: grid;
        padding-inline-end: 0;
      }
      .mp-cell {
        display: flex;
        align-items: center;
        gap: var(--mp-space-1);
        min-inline-size: 0;
        overflow: hidden;
        padding-inline: var(--mp-space-2);
        text-overflow: ellipsis;
      }
      .mp-tree-cell {
        padding-inline-end: var(--mp-space-2);
      }
    `,
  ],
})
export class OutlineView {
  private readonly i18n = inject(I18nService);

  /** The property columns, after the tree column. */
  readonly columns = input<readonly OutlineColumn[]>([]);
  /** The tree column's header. */
  readonly treeColumnLabel = input<MessageRef>(msg('meridian.explorer.nameColumn'));
  readonly rootVisible = input(true, { transform: booleanAttribute });
  readonly multiple = input(true, { transform: booleanAttribute });
  readonly label = input('');
  readonly rowHeight = input(24);
  /**
   * The key its expanded nodes are saved under in the window-system view's state, so they
   * survive a reload. Give each tree in a view its own key; an empty string does not save them.
   */
  readonly stateKey = input('outline');

  /** The current sort, or `null` for the nodes' own order. */
  readonly sort = signal<OutlineSort | null>(null);

  private readonly viewport = viewChild.required(VirtualViewport);

  protected readonly headers = computed(() => [
    { id: TREE_COLUMN, sortable: true, label: this.i18n.text(this.treeColumnLabel()) },
    ...this.columns().map((c) => ({
      id: c.id,
      sortable: c.sortable ?? true,
      label: this.i18n.text(c.displayName),
    })),
  ]);

  protected readonly grid = computed(() =>
    ['minmax(12em, 2fr)', ...this.columns().map((c) => c.width ?? 'minmax(6em, 1fr)')].join(' '),
  );

  protected readonly tree = new TreeController({
    shape: 'tree',
    rootVisible: () => this.rootVisible(),
    multiple: () => this.multiple(),
    viewport: () => this.viewport(),
    sort: () => {
      const sort = this.sort();
      return sort ? (nodes) => sortNodes(nodes, sort) : null;
    },
    focus: () => {
      this.viewport().focus();
    },
    menuPoint: (index) => this.viewport().pointFor(index),
    stateKey: () => this.stateKey(),
  });

  /** Expands `node`, loading its children. */
  expand(node: Node): void {
    this.tree.expand(node);
  }

  collapse(node: Node): void {
    this.tree.collapse(node);
  }

  /** Cycles a column's sort: ascending, descending, unsorted. */
  toggleSort(column: string): void {
    this.sort.update((sort) => {
      if (sort?.column !== column) return { column, direction: 'ascending' };
      return sort.direction === 'ascending' ? { column, direction: 'descending' } : null;
    });
  }

  protected ariaSort(column: string): string | null {
    const sort = this.sort();
    return sort?.column === column ? sort.direction : null;
  }

  protected cell(node: Node, column: string): string {
    const property = findProperty(node.propertySets(), column);
    return property ? property.format(property.value()) : '';
  }

  protected indent(row: NodeRow): number {
    return 4 + (row.level - 1) * 16;
  }

  protected translate(offset: number): string {
    return `translateY(${String(offset)}px)`;
  }

  protected dropZone(row: NodeRow): string | null {
    const target = this.tree.dropTarget();
    return target?.node === row.node && row.kind === 'node' ? target.zone : null;
  }
}

/** Sorts sibling nodes by a column; empty values go last. */
export function sortNodes(nodes: readonly Node[], sort: OutlineSort): Node[] {
  const value = (node: Node): unknown => {
    if (sort.column === TREE_COLUMN) return node.displayName();
    return findProperty(node.propertySets(), sort.column)?.value() ?? null;
  };
  const sign = sort.direction === 'ascending' ? 1 : -1;
  return nodes
    .map((node, index) => ({ node, index, value: value(node) }))
    .sort((a, b) => {
      const empty = (v: unknown) => v === null || v === undefined || v === '';
      if (empty(a.value) || empty(b.value)) {
        return empty(a.value) === empty(b.value) ? a.index - b.index : empty(a.value) ? 1 : -1;
      }
      return sign * compareValues(a.value, b.value) || a.index - b.index;
    })
    .map((entry) => entry.node);
}

function compareValues(a: unknown, b: unknown): number {
  if (typeof a === 'number' && typeof b === 'number') return a - b;
  if (a instanceof Date && b instanceof Date) return a.getTime() - b.getTime();
  if (typeof a === 'boolean' && typeof b === 'boolean') return Number(a) - Number(b);
  return String(a).localeCompare(String(b), undefined, { numeric: true });
}
