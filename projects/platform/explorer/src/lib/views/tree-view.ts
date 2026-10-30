import { booleanAttribute, Component, input, viewChild } from '@angular/core';
import { Node } from '@meridian/nodes';
import { Icon } from '@meridian/ui';
import { NodeLabel } from './node-label';
import { RenameInput } from './rename-input';
import { NodeRow } from './rows';
import { TreeController } from './tree-controller';
import { ROW_STYLES } from './view-styles';
import { VirtualViewport } from './virtual-viewport';

/**
 * A tree of nodes from the {@link ExplorerManager}'s root context: the `BeanTreeView`
 * equivalent. It virtualises its rows, so it handles large trees.
 *
 * Keyboard (WAI-ARIA tree pattern): arrows move and expand, Home/End, PageUp/PageDown, Shift
 * extends and Ctrl+Space toggles the selection, Enter runs the preferred action, typing finds a
 * node by name, and Shift+F10 opens the context menu. Rows can be dragged onto other nodes.
 */
@Component({
  selector: 'mp-tree-view',
  imports: [VirtualViewport, NodeLabel, RenameInput, Icon],
  template: `
    <div
      #viewport="mpVirtualViewport"
      class="mp-viewport"
      role="tree"
      tabindex="0"
      [mpVirtualViewport]="tree.rows().length"
      [mpVirtualRowHeight]="rowHeight()"
      [attr.aria-label]="label() || null"
      [attr.aria-multiselectable]="multiple()"
      [attr.aria-activedescendant]="tree.activeId()"
      (focus)="tree.onFocus()"
      (keydown)="tree.onKeydown($event)"
      (keydown.shift.f10)="tree.onKeyboardContextMenu($event)"
      (keydown.contextmenu)="tree.onKeyboardContextMenu($event)"
    >
      <div class="mp-spacer" role="none" [style.height.px]="viewport.totalHeight()">
        <div class="mp-window" role="none" [style.transform]="translate(viewport.offset())">
          @for (row of tree.visibleRows(); track row.key) {
            @if (row.kind === 'node') {
              <!-- eslint-disable-next-line @angular-eslint/template/click-events-have-key-events, @angular-eslint/template/interactive-supports-focus -- The container owns the focus (aria-activedescendant) and handles the keyboard for its rows. -->
              <div
                class="mp-row"
                role="treeitem"
                [id]="tree.idOf(row)"
                [style.height.px]="rowHeight()"
                [style.padding-inline-start.px]="indent(row)"
                [attr.aria-level]="row.level"
                [attr.aria-setsize]="row.setSize"
                [attr.aria-posinset]="row.position"
                [attr.aria-expanded]="row.expandable ? row.expanded : null"
                [attr.aria-selected]="tree.navigation.selected().has(row.node)"
                [attr.title]="row.node.shortDescription() || null"
                [attr.draggable]="dragAndDrop() && tree.canDrag(row) ? 'true' : null"
                [attr.data-node]="row.node.name()"
                [class.mp-focused]="tree.navigation.focused() === row.node"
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
              </div>
            } @else {
              <div
                class="mp-row mp-placeholder"
                role="treeitem"
                aria-disabled="true"
                aria-selected="false"
                [id]="tree.idOf(row)"
                [style.height.px]="rowHeight()"
                [style.padding-inline-start.px]="indent(row) + 16"
                [attr.aria-level]="row.level"
                [attr.aria-setsize]="row.setSize"
                [attr.aria-posinset]="row.position"
              >
                {{ row.kind === 'wait' ? tree.pleaseWait() : tree.loadFailed() }}
              </div>
            }
          }
        </div>
      </div>
    </div>
  `,
  styles: ROW_STYLES,
})
export class TreeView {
  /** Whether the root context has a row of its own. Otherwise its children are the top level. */
  readonly rootVisible = input(true, { transform: booleanAttribute });
  /** Whether several nodes can be selected. */
  readonly multiple = input(true, { transform: booleanAttribute });
  readonly dragAndDrop = input(true, { transform: booleanAttribute });
  /** The accessible name of the tree. */
  readonly label = input('');
  readonly rowHeight = input(24);
  /**
   * The key its expanded nodes are saved under in the window-system view's state, so they
   * survive a reload. Give each tree in a view its own key; an empty string does not save them.
   */
  readonly stateKey = input('tree');

  private readonly viewport = viewChild.required(VirtualViewport);

  protected readonly tree = new TreeController({
    shape: 'tree',
    rootVisible: () => this.rootVisible(),
    multiple: () => this.multiple(),
    viewport: () => this.viewport(),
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

  isExpanded(node: Node): boolean {
    return this.tree.isExpanded(node);
  }

  /** Expands every node down to `depth` levels below the root. */
  expandAll(depth?: number): Promise<void> {
    return this.tree.expandAll(depth);
  }

  /** Starts renaming `node` in place. */
  rename(node: Node): void {
    this.tree.startRename(node);
  }

  /** Focuses the tree. */
  focus(): void {
    this.viewport().focus();
  }

  protected indent(row: NodeRow): number {
    return 4 + (row.level - 1) * 16;
  }

  protected translate(offset: number): string {
    return `translateY(${String(offset)}px)`;
  }

  protected dropZone(row: NodeRow): string | null {
    const target = this.tree.dropTarget();
    return target?.node === row.node ? target.zone : null;
  }
}
