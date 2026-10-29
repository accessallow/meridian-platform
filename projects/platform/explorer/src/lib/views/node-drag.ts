import { Injectable, signal, untracked } from '@angular/core';
import { DropOperation, Node, NodeTransfer } from '@meridian/nodes';
import { isWithin } from './rows';

/** Where a drop lands relative to the row under the pointer. */
export type DropZone = 'before' | 'into' | 'after';

/** A drop that the target accepts. */
export interface DropPlan {
  readonly target: Node;
  /** For `before` and `after`: the index among the target's children. */
  readonly index: number | undefined;
  readonly transfer: NodeTransfer;
}

/**
 * The nodes being dragged between explorer views. Native drag and drop carries only strings, so
 * the nodes stay here while the drag lasts.
 */
@Injectable({ providedIn: 'root' })
export class NodeDrag {
  private readonly dragged = signal<readonly Node[] | null>(null);

  /** Starts dragging `nodes`. Returns `false` if any of them cannot be dragged. */
  start(nodes: readonly Node[], event: DragEvent): boolean {
    const copy = nodes.every((n) => n.canCopy());
    const move = nodes.every((n) => n.canCut());
    if (nodes.length === 0 || (!copy && !move)) return false;
    this.dragged.set(nodes);
    const data = event.dataTransfer;
    if (data) {
      data.effectAllowed = copy && move ? 'copyMove' : copy ? 'copy' : 'move';
      const text = nodes.map((n) => n.clipboardData()?.['text/plain'] ?? '').join('\n');
      data.setData('text/plain', text);
    }
    return true;
  }

  end(): void {
    this.dragged.set(null);
  }

  /**
   * What dropping in `zone` of `node`'s row would do, or `null` if nothing accepts it. Ctrl (or
   * nodes that cannot be cut) copies; otherwise the nodes move.
   */
  plan(node: Node, zone: DropZone, event: DragEvent): DropPlan | null {
    const nodes = untracked(this.dragged);
    if (!nodes) return null;
    const operation: DropOperation =
      event.ctrlKey || event.metaKey || !nodes.every((n) => n.canCut()) ? 'copy' : 'move';
    if (operation === 'copy' && !nodes.every((n) => n.canCopy())) return null;
    const transfer: NodeTransfer = { nodes, operation };
    let target: Node | null = node;
    let index: number | undefined;
    if (zone !== 'into') {
      target = node.parent;
      if (!target) return null;
      const position = untracked(target.children.nodes).indexOf(node);
      index = zone === 'before' ? position : position + 1;
    }
    // A node cannot be dropped into itself or below itself.
    if (nodes.some((n) => isWithin(target, n))) return null;
    return target.canDrop(transfer, index) ? { target, index, transfer } : null;
  }
}

/** The zone of a row under the pointer: its middle half drops into it, the edges beside it. */
export function dropZone(event: DragEvent, node: Node): DropZone {
  const element = event.currentTarget as HTMLElement | null;
  const rect = element?.getBoundingClientRect();
  const fraction = rect && rect.height > 0 ? (event.clientY - rect.top) / rect.height : 0.5;
  if (node.children.isLeaf) return fraction < 0.5 ? 'before' : 'after';
  return fraction < 0.25 ? 'before' : fraction > 0.75 ? 'after' : 'into';
}
