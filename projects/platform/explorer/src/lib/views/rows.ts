import { Node } from '@meridian/nodes';

/** One rendered row of a tree, outline or list view. */
export interface NodeRow {
  /** The row's node; for a placeholder, the node whose children are loading or failed. */
  readonly node: Node;
  /** `wait` is the "Please wait…" placeholder; `error` says loading the children failed. */
  readonly kind: 'node' | 'wait' | 'error';
  /** Stable identity for `@for` tracking and DOM ids. */
  readonly key: string;
  /** 1-based nesting level. */
  readonly level: number;
  /** 1-based position among its siblings, and the number of siblings. */
  readonly position: number;
  readonly setSize: number;
  readonly expandable: boolean;
  readonly expanded: boolean;
}

const ids = new WeakMap<Node, number>();
let nextId = 0;

/** A stable id for `node`, unique in the page. */
export function nodeKey(node: Node): string {
  let id = ids.get(node);
  if (id === undefined) {
    id = ++nextId;
    ids.set(node, id);
  }
  return `n${String(id)}`;
}

/** Whether a view should offer to expand `node`. Reads signals. */
export function isExpandable(node: Node): boolean {
  const children = node.children;
  if (children.isLeaf) return false;
  return !children.loaded() || children.loading() || children.nodes().length > 0;
}

/**
 * Flattens the visible part of a tree into rows, depth first. Reads signals: the children of
 * every expanded node, and their loading state.
 */
export function flattenTree(
  roots: readonly Node[],
  expanded: ReadonlySet<Node>,
  sort: ((nodes: readonly Node[]) => readonly Node[]) | null = null,
): NodeRow[] {
  const rows: NodeRow[] = [];
  const visit = (nodes: readonly Node[], level: number) => {
    const ordered = sort ? sort(nodes) : nodes;
    ordered.forEach((node, i) => {
      const open = expanded.has(node) && !node.children.isLeaf;
      rows.push({
        node,
        kind: 'node',
        key: nodeKey(node),
        level,
        position: i + 1,
        setSize: ordered.length,
        expandable: isExpandable(node),
        expanded: open,
      });
      if (!open) return;
      const children = node.children;
      const kids = children.nodes();
      if (children.error() !== null) {
        rows.push(placeholder(node, 'error', level + 1));
      } else if (kids.length === 0 && children.loading() && children.async) {
        rows.push(placeholder(node, 'wait', level + 1));
      } else {
        visit(kids, level + 1);
      }
    });
  };
  visit(roots, 1);
  return rows;
}

function placeholder(node: Node, kind: 'wait' | 'error', level: number): NodeRow {
  return {
    node,
    kind,
    key: `${nodeKey(node)}-${kind}`,
    level,
    position: 1,
    setSize: 1,
    expandable: false,
    expanded: false,
  };
}

/** Whether `node` is `ancestor` or below it. */
export function isWithin(node: Node | null, ancestor: Node): boolean {
  for (let n = node; n; n = n.parent) if (n === ancestor) return true;
  return false;
}
