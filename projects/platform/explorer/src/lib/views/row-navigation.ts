import { computed, Signal, signal, untracked } from '@angular/core';
import { Node } from '@meridian/nodes';
import { ExplorerManager } from '../explorer-manager';
import { NodeRow } from './rows';

/** What a view tells {@link RowNavigation}. */
export interface RowNavigationOptions {
  readonly rows: Signal<readonly NodeRow[]>;
  readonly manager: ExplorerManager;
  /** Whether several nodes can be selected. */
  readonly multiple: () => boolean;
  /** Rows per line, for a grid of tiles (the icon view). Defaults to 1. */
  readonly columns?: () => number;
  /** Rows moved by PageUp and PageDown. */
  readonly pageSize?: () => number;
  readonly expand?: (node: Node) => void;
  readonly collapse?: (node: Node) => void;
  /** Enter or double-click. */
  readonly activate: (node: Node) => void;
  /** Scrolls row `index` into view. */
  readonly reveal: (index: number) => void;
}

type Move = 'select' | 'extend' | 'focus';

const TYPE_AHEAD_MS = 700;

/**
 * Keyboard and pointer behaviour shared by the row-based explorer views: the focused row (the
 * `aria-activedescendant`), selection with Shift and Ctrl, expansion with the arrow keys, and
 * type-ahead search by display name.
 */
export class RowNavigation {
  /** The node of the focused row. */
  readonly focused = signal<Node | null>(null);
  private anchor: Node | null = null;
  private typed = '';
  private typedAt = 0;

  /** The index of the focused row, or -1. */
  readonly focusedIndex: Signal<number> = computed(() => {
    const focused = this.focused();
    return focused
      ? this.options.rows().findIndex((r) => r.kind === 'node' && r.node === focused)
      : -1;
  });

  /** The set of selected nodes, for rendering. */
  readonly selected: Signal<ReadonlySet<Node>> = computed(
    () => new Set(this.options.manager.selectedNodes()),
  );

  constructor(private readonly options: RowNavigationOptions) {}

  /** Focuses a row when the view gains focus and none is: the first selected, else the first. */
  ensureFocus(): void {
    if (untracked(this.focusedIndex) >= 0) return;
    const rows = untracked(this.options.rows);
    const selected = untracked(this.selected);
    const index = rows.findIndex((r) => r.kind === 'node' && selected.has(r.node));
    const target = index >= 0 ? index : rows.findIndex((r) => r.kind === 'node');
    const row = rows[target];
    if (!row) return;
    this.focused.set(row.node);
    this.anchor = row.node;
    this.options.reveal(target);
  }

  /** Handles a key. Returns whether it did something (the caller then prevents the default). */
  keydown(event: KeyboardEvent): boolean {
    const rows = untracked(this.options.rows);
    const index = untracked(this.focusedIndex);
    const row = rows[index];
    const columns = this.options.columns?.() ?? 1;
    const move: Move =
      event.shiftKey && this.options.multiple() ? 'extend' : event.ctrlKey ? 'focus' : 'select';
    const page = this.options.pageSize?.() ?? 10;
    switch (event.key) {
      case 'ArrowDown':
        return this.step(index < 0 ? 0 : index, columns, move, index < 0);
      case 'ArrowUp':
        return this.step(index < 0 ? 0 : index, -columns, move, index < 0);
      case 'PageDown':
        return this.step(Math.max(index, 0), page, move, false, true);
      case 'PageUp':
        return this.step(Math.max(index, 0), -page, move, false, true);
      case 'Home':
        return this.go(this.nearest(0, 1), move);
      case 'End':
        return this.go(this.nearest(rows.length - 1, -1), move);
      case 'ArrowRight':
        if (columns > 1) return this.step(Math.max(index, 0), 1, move);
        if (!row) return false;
        if (row.expandable && !row.expanded) {
          this.options.expand?.(row.node);
          return true;
        }
        if (row.expanded) {
          const next = rows[index + 1];
          if (next?.kind === 'node' && next.level > row.level) return this.go(index + 1, move);
        }
        return true;
      case 'ArrowLeft':
        if (columns > 1) return this.step(Math.max(index, 0), -1, move);
        if (!row) return false;
        if (row.expanded) {
          this.options.collapse?.(row.node);
          return true;
        }
        for (let i = index - 1; i >= 0; i--) {
          const parent = rows[i];
          if (parent && parent.level < row.level) return this.go(i, move);
        }
        return true;
      case 'Enter':
        if (!row) return false;
        this.options.activate(row.node);
        return true;
      case ' ':
        if (this.typed && performance.now() - this.typedAt < TYPE_AHEAD_MS) {
          return this.typeAhead(' ');
        }
        if (!row) return false;
        if (event.ctrlKey && this.options.multiple()) this.toggle(row.node);
        else this.select([row.node]);
        this.anchor = row.node;
        return true;
      default:
        if (event.key.length === 1 && !event.ctrlKey && !event.altKey && !event.metaKey) {
          return this.typeAhead(event.key);
        }
        return false;
    }
  }

  /** Handles a click on a row: select it, toggle it with Ctrl, or extend to it with Shift. */
  click(row: NodeRow, event: MouseEvent): void {
    if (row.kind !== 'node') return;
    const multiple = this.options.multiple();
    if (event.shiftKey && multiple) {
      const index = untracked(this.options.rows).indexOf(row);
      this.extendTo(index);
    } else if ((event.ctrlKey || event.metaKey) && multiple) {
      this.toggle(row.node);
      this.anchor = row.node;
    } else if (this.select([row.node])) {
      this.anchor = row.node;
    }
    this.focused.set(row.node);
  }

  /** For a context menu: selects the row unless it is already part of the selection. */
  prepareContextMenu(row: NodeRow): void {
    if (row.kind !== 'node') return;
    if (!untracked(this.selected).has(row.node)) this.select([row.node]);
    this.focused.set(row.node);
  }

  /** Selects every node row. */
  selectAll(): void {
    const nodes = untracked(this.options.rows)
      .filter((r) => r.kind === 'node')
      .map((r) => r.node);
    if (this.options.multiple()) this.select(nodes);
  }

  /** Focuses (and selects) `node` if it has a row. */
  focusNode(node: Node, select = true): void {
    const index = untracked(this.options.rows).findIndex(
      (r) => r.kind === 'node' && r.node === node,
    );
    if (index >= 0) this.go(index, select ? 'select' : 'focus');
  }

  private step(from: number, delta: number, move: Move, here = false, clamp = false): boolean {
    const rows = untracked(this.options.rows);
    if (rows.length === 0) return false;
    let target = here ? from : from + delta;
    if (clamp) target = Math.max(0, Math.min(rows.length - 1, target));
    if (target < 0 || target >= rows.length) return true;
    return this.go(this.nearest(target, delta >= 0 ? 1 : -1), move);
  }

  /** The node row at `index` or the closest one in `direction` (skipping placeholders). */
  private nearest(index: number, direction: 1 | -1): number {
    const rows = untracked(this.options.rows);
    for (let i = index; i >= 0 && i < rows.length; i += direction) {
      if (rows[i]?.kind === 'node') return i;
    }
    for (let i = index - direction; i >= 0 && i < rows.length; i -= direction) {
      if (rows[i]?.kind === 'node') return i;
    }
    return -1;
  }

  private go(index: number, move: Move): boolean {
    const row = untracked(this.options.rows)[index];
    if (!row) return false;
    if (move === 'extend') {
      this.extendTo(index);
    } else if (move === 'select') {
      if (!this.select([row.node])) return true;
      this.anchor = row.node;
    }
    this.focused.set(row.node);
    this.options.reveal(index);
    return true;
  }

  private extendTo(index: number): void {
    const rows = untracked(this.options.rows);
    const anchor = this.anchor
      ? rows.findIndex((r) => r.kind === 'node' && r.node === this.anchor)
      : -1;
    const from = anchor >= 0 ? anchor : index;
    const [start, end] = from <= index ? [from, index] : [index, from];
    const nodes = rows
      .slice(start, end + 1)
      .filter((r) => r.kind === 'node')
      .map((r) => r.node);
    if (this.select(nodes) && anchor < 0) this.anchor = rows[index]?.node ?? null;
  }

  private toggle(node: Node): void {
    const current = untracked(this.options.manager.selectedNodes);
    this.select(current.includes(node) ? current.filter((n) => n !== node) : [...current, node]);
  }

  private select(nodes: readonly Node[]): boolean {
    return this.options.manager.setSelectedNodes(nodes);
  }

  private typeAhead(char: string): boolean {
    const now = performance.now();
    this.typed = now - this.typedAt < TYPE_AHEAD_MS ? this.typed + char : char;
    this.typedAt = now;
    const prefix = this.typed.toLowerCase();
    const rows = untracked(this.options.rows);
    const start = Math.max(untracked(this.focusedIndex), 0);
    // A new search starts after the focused row; a growing one may stay on it.
    const offset = this.typed.length === 1 ? 1 : 0;
    for (let i = 0; i < rows.length; i++) {
      const index = (start + offset + i) % rows.length;
      const row = rows[index];
      if (
        row?.kind === 'node' &&
        untracked(row.node.displayName).toLowerCase().startsWith(prefix)
      ) {
        return this.go(index, 'select');
      }
    }
    return true;
  }
}
