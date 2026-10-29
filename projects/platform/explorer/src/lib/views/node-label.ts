import { Component, input } from '@angular/core';
import { Node } from '@meridian/nodes';
import { Icon } from '@meridian/ui';

/**
 * A node's icon and display name. An HTML display name is bound with `innerHTML`, which Angular
 * sanitises.
 */
@Component({
  selector: 'mp-node-label',
  imports: [Icon],
  template: `
    @if (node().icon(); as icon) {
      <mp-icon [name]="icon" />
    }
    @if (node().htmlDisplayName(); as html) {
      <span class="mp-node-text" [innerHTML]="html"></span>
    } @else {
      <span class="mp-node-text">{{ node().displayName() }}</span>
    }
  `,
  styles: `
    :host {
      display: inline-flex;
      align-items: center;
      gap: var(--mp-space-2);
      min-inline-size: 0;
    }
    .mp-node-text {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
  `,
})
export class NodeLabel {
  readonly node = input.required<Node>();
}
