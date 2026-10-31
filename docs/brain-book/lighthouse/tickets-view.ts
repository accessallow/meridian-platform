import { Component, effect, inject, untracked } from '@angular/core';
import { injectLookup } from '@meridian/core';
import { ExplorerManager, TreeView } from '@meridian/explorer';
import { TicketStore } from './model';
import { deskTree } from './ticket-nodes';

/** The Tickets window: a tree of tickets by status. */
@Component({
  selector: 'desk-tickets-view',
  imports: [TreeView],
  providers: [ExplorerManager],
  template: `<mp-tree-view label="Tickets" />`,
  styles: `
    :host {
      display: block;
      block-size: 100%;
    }
  `,
})
export class TicketsView {
  constructor() {
    const store = injectLookup(TicketStore);
    const tree = deskTree(store);
    inject(ExplorerManager).setRootContext(tree.root);
    tree.root.children.load();
    // When the tickets change, compute the folders' children again. Nodes are reused by id,
    // so the selection and the expanded folders survive.
    effect(() => {
      store.tickets();
      untracked(tree.refresh);
    });
  }
}
