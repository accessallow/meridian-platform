import { Injectable, Signal, signal } from '@angular/core';
import { DockEdge } from '../layout/layout';

/** Where a dragged tab would land: a mode, and an edge of it (a split) or its center (a move). */
export interface DropTarget {
  readonly modeId: string;
  readonly zone: DockEdge | 'center';
  /** The area to highlight, in viewport coordinates. */
  readonly rect: {
    readonly left: number;
    readonly top: number;
    readonly width: number;
    readonly height: number;
  };
}

/** Share of a mode's width or height, from an edge, that means "split on this edge". */
const EDGE_SHARE = 0.25;

/**
 * Tracks a tab being dragged over modes and works out the drop target: a mode's center moves the
 * view there, an edge splits the mode. Modes register their content areas; the docking area
 * draws the indicator.
 */
@Injectable()
export class DockingService {
  private readonly areas = new Map<string, HTMLElement>();
  private readonly current = signal<DropTarget | null>(null);

  /** The target under the pointer during a drag. */
  readonly target: Signal<DropTarget | null> = this.current.asReadonly();

  /** Registers a mode's content area. Returns a function that unregisters it. */
  register(modeId: string, element: HTMLElement): () => void {
    this.areas.set(modeId, element);
    return () => {
      if (this.areas.get(modeId) === element) this.areas.delete(modeId);
    };
  }

  /** Updates the target for a pointer position during a drag. */
  move(point: { readonly x: number; readonly y: number }): void {
    this.current.set(this.targetAt(point));
  }

  /** Ends the drag and returns the last target. */
  end(): DropTarget | null {
    const target = this.current();
    this.current.set(null);
    return target;
  }

  /** The drop target at a viewport point, or `null`. */
  targetAt({ x, y }: { readonly x: number; readonly y: number }): DropTarget | null {
    for (const [modeId, element] of this.areas) {
      const r = element.getBoundingClientRect();
      if (x < r.left || x > r.right || y < r.top || y > r.bottom || r.width === 0 || r.height === 0)
        continue;
      const fx = (x - r.left) / r.width;
      const fy = (y - r.top) / r.height;
      const edges: [DockEdge, number][] = [
        ['left', fx],
        ['right', 1 - fx],
        ['top', fy],
        ['bottom', 1 - fy],
      ];
      const [edge, distance] = edges.reduce((best, e) => (e[1] < best[1] ? e : best));
      if (distance >= EDGE_SHARE) {
        return {
          modeId,
          zone: 'center',
          rect: { left: r.left, top: r.top, width: r.width, height: r.height },
        };
      }
      const half = {
        left: { left: r.left, top: r.top, width: r.width / 2, height: r.height },
        right: { left: r.left + r.width / 2, top: r.top, width: r.width / 2, height: r.height },
        top: { left: r.left, top: r.top, width: r.width, height: r.height / 2 },
        bottom: { left: r.left, top: r.top + r.height / 2, width: r.width, height: r.height / 2 },
      }[edge];
      return { modeId, zone: edge, rect: half };
    }
    return null;
  }
}
