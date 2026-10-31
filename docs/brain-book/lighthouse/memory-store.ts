import { signal } from '@angular/core';
import { defineModule } from '@meridian/core';
import { Ticket, TicketStore } from './model';

const SEED: readonly Ticket[] = [
  {
    id: 'T-001',
    title: 'Printer on 3rd floor is haunted',
    requester: 'Priya',
    status: 'new',
    priority: 'urgent',
    opened: '2026-10-30',
    notes: '',
  },
  {
    id: 'T-002',
    title: 'VPN drops every 20 minutes',
    requester: 'Marco',
    status: 'open',
    priority: 'normal',
    opened: '2026-10-28',
    notes: '',
  },
  {
    id: 'T-003',
    title: 'Need a second monitor',
    requester: 'Lena',
    status: 'solved',
    priority: 'low',
    opened: '2026-10-21',
    notes: '',
  },
];

export class MemoryTicketStore implements TicketStore {
  readonly name = 'Memory';
  private readonly all = signal<readonly Ticket[]>(SEED);
  private next = SEED.length + 1;
  readonly tickets = this.all.asReadonly();

  create(title: string, requester: string): Ticket {
    const ticket: Ticket = {
      id: `T-${String(this.next++).padStart(3, '0')}`,
      title,
      requester,
      status: 'new',
      priority: 'normal',
      opened: new Date().toISOString().slice(0, 10),
      notes: '',
    };
    this.all.update((all) => [...all, ticket]);
    return ticket;
  }

  save(ticket: Ticket): void {
    this.all.update((all) => all.map((t) => (t.id === ticket.id ? ticket : t)));
  }

  remove(ids: readonly string[]): void {
    const gone = new Set(ids);
    this.all.update((all) => all.filter((t) => !gone.has(t.id)));
  }
}

export const deskDataModule = defineModule({
  id: 'desk.data.memory',
  displayName: 'Desk Data (in memory)',
  version: '1.0.0',
  dependencies: { 'meridian.core': '^0.1.0', 'desk.model': '^1.0.0' },
  services: [{ id: 'desk.data.memory.store', token: TicketStore, useClass: MemoryTicketStore }],
});
