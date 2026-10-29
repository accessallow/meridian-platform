import { Component, computed, input } from '@angular/core';
import { LayoutNode, SplitNode } from '../layout/layout';
import { Mode } from './mode';
import { Splitter } from './splitter';

/** Renders a node of the visible docking tree: a split with splitters, or a mode. */
@Component({
  selector: 'mp-dock-node',
  imports: [Mode, Splitter],
  template: `
    @if (split(); as split) {
      <div
        class="split"
        [class.horizontal]="split.orientation === 'horizontal'"
        [attr.data-split]="split.id"
      >
        @for (child of split.children; track child.id; let i = $index, last = $last) {
          <div class="pane" [style.flex-grow]="split.weights[i]">
            <mp-dock-node [node]="child" />
          </div>
          @if (!last) {
            <div mpSplitter [split]="split" [index]="i" [label]="'Resize ' + child.id"></div>
          }
        }
      </div>
    } @else {
      <mp-mode [modeId]="node().id" />
    }
  `,
  styles: `
    :host {
      display: block;
      block-size: 100%;
      min-inline-size: 0;
      min-block-size: 0;
    }
    .split {
      display: flex;
      flex-direction: column;
      block-size: 100%;
    }
    .split.horizontal {
      flex-direction: row;
    }
    .pane {
      flex-basis: 0;
      flex-shrink: 1;
      min-inline-size: 0;
      min-block-size: 0;
      overflow: hidden;
    }
    .mp-splitter {
      flex: none;
      block-size: 4px;
      cursor: row-resize;
      touch-action: none;
    }
    .split.horizontal > .mp-splitter {
      inline-size: 4px;
      block-size: auto;
      cursor: col-resize;
    }
    .mp-splitter:hover,
    .mp-splitter:focus-visible {
      background: var(--mp-color-focus);
      outline: none;
    }
  `,
})
export class DockNode {
  readonly node = input.required<LayoutNode>();

  protected readonly split = computed((): SplitNode | null => {
    const node = this.node();
    return node.kind === 'split' ? node : null;
  });
}
