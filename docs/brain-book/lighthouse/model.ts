import { Signal } from '@angular/core';
import { capability, defineModule } from '@meridian/core';

export type TicketStatus = 'new' | 'open' | 'solved';
export type Priority = 'low' | 'normal' | 'urgent';

/** A help desk ticket. */
export interface Ticket {
  readonly id: string;
  readonly title: string;
  readonly requester: string;
  readonly status: TicketStatus;
  readonly priority: Priority;
  /** ISO date, `YYYY-MM-DD`. */
  readonly opened: string;
  readonly notes: string;
}

/** The lookup key of tickets: nodes and the global context carry them. */
export const Ticket = capability<Ticket>('desk.Ticket');

/** Where tickets live. Every module that needs tickets asks Lookup for one of these. */
export interface TicketStore {
  readonly name: string;
  readonly tickets: Signal<readonly Ticket[]>;
  create(title: string, requester: string): Ticket;
  save(ticket: Ticket): void;
  remove(ids: readonly string[]): void;
}

export const TicketStore = capability<TicketStore>('desk.TicketStore');

/** Actions on a ticket that its context menu shows. Any module may add to it. */
export const TICKET_ACTIONS = 'Desk/Ticket/Actions';

/** The API module: types and tokens only. */
export const deskModelModule = defineModule({
  id: 'desk.model',
  displayName: 'Desk Model',
  version: '1.0.0',
  dependencies: { 'meridian.core': '^0.1.0' },
});
