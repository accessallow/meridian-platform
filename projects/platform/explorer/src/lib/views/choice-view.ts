import { Component, computed, effect, inject, input, untracked } from '@angular/core';
import { Node } from '@meridian/nodes';
import { ExplorerManager } from '../explorer-manager';
import { nodeKey } from './rows';

let nextId = 0;

/**
 * A drop-down of the children of the {@link ExplorerManager}'s explored context: the
 * `ChoiceView` equivalent. Choosing an entry selects that node.
 */
@Component({
  selector: 'mp-choice-view',
  template: `
    @if (label()) {
      <label class="mp-choice-label" [for]="id">{{ label() }}</label>
    }
    <select class="mp-choice" [id]="id" [value]="value()" (change)="choose($event)">
      @if (!value()) {
        <option value=""></option>
      }
      @for (node of nodes(); track key(node)) {
        <option [value]="key(node)">{{ node.displayName() }}</option>
      }
    </select>
  `,
  styles: `
    :host {
      display: inline-flex;
      align-items: center;
      gap: var(--mp-space-2);
    }
    .mp-choice {
      min-block-size: var(--mp-control-height);
      font: inherit;
      color: var(--mp-color-text);
      background: var(--mp-color-surface);
      border: 1px solid var(--mp-color-control-border);
      border-radius: var(--mp-radius);
    }
    .mp-choice:focus-visible {
      outline: 2px solid var(--mp-color-focus);
      outline-offset: 1px;
    }
  `,
})
export class ChoiceView {
  private readonly manager = inject(ExplorerManager);
  protected readonly id = `mp-choice-${String(++nextId)}`;

  /** A visible label. Without one, label the view with `aria-label` on the host. */
  readonly label = input('');

  protected readonly nodes = computed(() => this.manager.exploredContext()?.children.nodes() ?? []);
  protected readonly value = computed(() => {
    const selected = this.manager.selectedNodes()[0];
    return selected && this.nodes().includes(selected) ? nodeKey(selected) : '';
  });

  constructor() {
    effect(() => {
      const explored = this.manager.exploredContext();
      untracked(() => explored?.children.load());
    });
  }

  protected key(node: Node): string {
    return nodeKey(node);
  }

  protected choose(event: Event): void {
    const select = event.target as HTMLSelectElement;
    const node = this.nodes().find((n) => nodeKey(n) === select.value);
    if (node && !this.manager.setSelectedNodes([node])) select.value = this.value();
  }
}
