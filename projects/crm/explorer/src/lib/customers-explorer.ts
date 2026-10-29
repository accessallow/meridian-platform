import { Component, computed, effect, inject, Injector, signal, untracked } from '@angular/core';
import { lookupSignal } from '@meridian/core';
import { ExplorerManager, OutlineColumn, OutlineView, TreeView } from '@meridian/explorer';
import { IconButton } from '@meridian/ui';
import { CustomerRepository } from '@crm/model';
import { crmTree } from './crm-nodes';

const COLUMNS: readonly OutlineColumn[] = [
  { id: 'segment', displayName: 'Segment' },
  { id: 'city', displayName: 'City' },
  { id: 'country', displayName: 'Country' },
  { id: 'creditLimit', displayName: 'Credit limit' },
  { id: 'active', displayName: 'Active', width: '6em' },
];

/**
 * The Customers explorer: CRM › Customers › Customer › Orders › Order, and Products, from the
 * `CustomerRepository` in the lookup. When another module supersedes the repository, the tree
 * is rebuilt from the new one. The toolbar button switches to an outline (table) of customers.
 */
@Component({
  selector: 'crm-customers-explorer',
  imports: [TreeView, OutlineView, IconButton],
  providers: [ExplorerManager],
  template: `
    <div class="bar">
      <span class="source">{{ source() }}</span>
      <button
        mpIconButton
        type="button"
        icon="properties"
        label="Show as table"
        [pressed]="outline()"
        (click)="outline.set(!outline())"
      ></button>
    </div>
    @if (!repository()) {
      <p class="empty">No customer repository is enabled.</p>
    } @else if (outline()) {
      <mp-outline-view label="Customers table" [columns]="columns" [rootVisible]="false" />
    } @else {
      <mp-tree-view label="Customers" />
    }
  `,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      block-size: 100%;
    }
    .bar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding-inline: var(--mp-space-2);
      border-block-end: 1px solid var(--mp-color-border);
    }
    .source {
      color: var(--mp-color-text-muted);
      font-size: var(--mp-font-size-small);
    }
    mp-tree-view,
    mp-outline-view {
      flex: 1;
      min-block-size: 0;
    }
    .empty {
      padding: var(--mp-space-3);
      color: var(--mp-color-text-muted);
    }
  `,
})
export class CustomersExplorer {
  private readonly manager = inject(ExplorerManager);
  private readonly injector = inject(Injector);
  protected readonly columns = COLUMNS;
  /** The repository in use; a change rebuilds the tree. */
  readonly repository = lookupSignal(CustomerRepository);
  /** Whether customers show as a table. */
  readonly outline = signal(false);

  private readonly tree = computed(() => {
    const repository = this.repository();
    return repository ? crmTree(repository, this.injector) : null;
  });

  protected readonly source = computed(() => {
    const repository = this.repository();
    return repository ? `Data: ${repository.name}` : '';
  });

  constructor() {
    effect(() => {
      const tree = this.tree();
      const outline = this.outline();
      untracked(() => {
        this.manager.setRootContext(tree ? (outline ? tree.customers : tree.root) : null);
        if (tree && !outline) tree.root.children.load();
        if (tree && outline) tree.customers.children.load();
      });
    });
  }

  /** Remembers the table toggle. */
  serializeState(): unknown {
    return { outline: untracked(this.outline) };
  }

  restoreState(state: unknown): void {
    if ((state as { outline?: unknown } | null)?.outline === true) this.outline.set(true);
  }
}
