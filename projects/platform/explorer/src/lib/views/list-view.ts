import { booleanAttribute, Component, computed, inject, input, viewChild } from '@angular/core';
import { I18nService, msg } from '@meridian/core';
import { IconButton } from '@meridian/ui';
import { NodeLabel } from './node-label';
import { RenameInput } from './rename-input';
import { TreeController } from './tree-controller';
import { ROW_STYLES } from './view-styles';
import { VirtualViewport } from './virtual-viewport';

/**
 * A list of the children of the {@link ExplorerManager}'s explored context: the `ListView`
 * equivalent. Enter (or double-click) on a node with children explores into it, and Backspace
 * (or the Up button) goes back to the parent.
 */
@Component({
  selector: 'mp-list-view',
  imports: [VirtualViewport, NodeLabel, RenameInput, IconButton],
  template: `
    @if (showPath()) {
      <div class="mp-path">
        <button
          mpIconButton
          type="button"
          icon="arrow-up"
          [label]="upLabel()"
          [disabled]="!canGoUp()"
          (click)="tree.up()"
        ></button>
        <span class="mp-path-text">{{ tree.manager.exploredContext()?.displayName() }}</span>
      </div>
    }
    <div
      #viewport="mpVirtualViewport"
      class="mp-viewport"
      role="listbox"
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
          @for (row of tree.visibleRows(); track row.key; let i = $index) {
            <!-- eslint-disable-next-line @angular-eslint/template/click-events-have-key-events, @angular-eslint/template/interactive-supports-focus -- The container owns the focus (aria-activedescendant) and handles the keyboard for its rows. -->
            <div
              class="mp-row"
              role="option"
              [id]="tree.idOf(row)"
              [style.height.px]="rowHeight()"
              [style.padding-inline-start.px]="8"
              [attr.aria-setsize]="row.setSize"
              [attr.aria-posinset]="row.position"
              [attr.aria-selected]="tree.navigation.selected().has(row.node)"
              [attr.title]="row.node.shortDescription() || null"
              [attr.data-node]="row.node.name()"
              [class.mp-focused]="tree.navigation.focused() === row.node"
              (click)="tree.onClick(row, $event)"
              (dblclick)="tree.onDoubleClick(row)"
              (contextmenu)="tree.onContextMenu(row, $event)"
            >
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
          }
        </div>
      </div>
    </div>
  `,
  styles: [
    ROW_STYLES,
    `
      .mp-path {
        display: flex;
        flex: none;
        align-items: center;
        gap: var(--mp-space-1);
        padding: var(--mp-space-1);
        border-block-end: 1px solid var(--mp-color-border);
      }
      .mp-path-text {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
    `,
  ],
})
export class ListView {
  private readonly i18n = inject(I18nService);

  readonly multiple = input(true, { transform: booleanAttribute });
  readonly label = input('');
  readonly rowHeight = input(24);
  /** Shows the explored context's name and an Up button above the list. */
  readonly showPath = input(true, { transform: booleanAttribute });

  private readonly viewport = viewChild.required(VirtualViewport);

  protected readonly tree = new TreeController({
    shape: 'flat',
    multiple: () => this.multiple(),
    viewport: () => this.viewport(),
    focus: () => {
      this.viewport().focus();
    },
    menuPoint: (index) => this.viewport().pointFor(index),
  });
  protected readonly upLabel = this.i18n.text(msg('meridian.explorer.up'));
  protected readonly canGoUp = computed(() => {
    const explored = this.tree.manager.exploredContext();
    return !!explored?.parent && explored !== this.tree.manager.rootContext();
  });

  protected translate(offset: number): string {
    return `translateY(${String(offset)}px)`;
  }
}
