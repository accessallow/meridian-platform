import { Injectable, Signal, signal } from '@angular/core';
import { Node, NodeTransfer } from './node';

/**
 * The node clipboard: what Copy or Cut in an explorer view put there, for Paste. It holds the
 * nodes themselves; their {@link Node.clipboardData} also goes to the system clipboard.
 */
@Injectable({ providedIn: 'root' })
export class NodeClipboard {
  private readonly current = signal<NodeTransfer | null>(null);

  /** The copied (`copy`) or cut (`move`) nodes, or `null`. */
  readonly contents: Signal<NodeTransfer | null> = this.current.asReadonly();

  copy(nodes: readonly Node[]): void {
    this.current.set({ nodes, operation: 'copy' });
  }

  cut(nodes: readonly Node[]): void {
    this.current.set({ nodes, operation: 'move' });
  }

  clear(): void {
    this.current.set(null);
  }
}
