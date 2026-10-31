import { Component, computed, input } from '@angular/core';
import { Ticket } from './model';

/** The Navigator panel of the selected tickets. It knows nothing about the Tickets window. */
@Component({
  selector: 'desk-ticket-panel',
  template: `
    @for (ticket of tickets(); track ticket.id) {
      <h3>{{ ticket.id }} · {{ ticket.title }}</h3>
      <p>{{ ticket.requester }} · {{ ticket.priority }} · opened {{ ticket.opened }}</p>
    }
  `,
  styles: `
    :host {
      display: block;
      padding: var(--mp-space-3);
    }
    h3 {
      margin: 0 0 var(--mp-space-1);
      font-size: 1em;
    }
    p {
      margin: 0 0 var(--mp-space-3);
      color: var(--mp-color-text-muted);
    }
  `,
})
export class TicketPanel {
  /** The tickets in the global context; the Navigator passes them. */
  readonly context = input<readonly unknown[]>([]);
  protected readonly tickets = computed(() => this.context() as readonly Ticket[]);
}
