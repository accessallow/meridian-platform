import { linkedSignal, untracked } from '@angular/core';
import { BeanNode, BeanSchema, ChildFactory, Children, Node } from '@meridian/nodes';
import { Ticket, TICKET_ACTIONS, TicketStatus, TicketStore } from './model';

const SCHEMA: BeanSchema<Ticket> = {
  nameKey: 'title',
  token: Ticket,
  icon: (t) => (t.priority === 'urgent' ? 'warning' : 'file'),
  shortDescription: (t) => `${t.id} · ${t.requester}`,
  properties: [
    { key: 'title', displayName: 'Title' },
    { key: 'id', displayName: 'Id', readOnly: true },
    { key: 'requester', displayName: 'Requester' },
    {
      key: 'status',
      displayName: 'Status',
      options: [
        { value: 'new', label: 'New' },
        { value: 'open', label: 'Open' },
        { value: 'solved', label: 'Solved' },
      ],
    },
    {
      key: 'priority',
      displayName: 'Priority',
      options: [
        { value: 'low', label: 'Low' },
        { value: 'normal', label: 'Normal' },
        { value: 'urgent', label: 'Urgent' },
      ],
    },
    { key: 'opened', displayName: 'Opened', readOnly: true },
    { key: 'notes', displayName: 'Notes' },
  ],
};

/** A ticket: renamable, deletable, editable in Properties. */
export class TicketNode extends BeanNode<Ticket> {
  constructor(
    readonly ticketId: string,
    initial: Ticket,
    private readonly store: TicketStore,
  ) {
    const bean = linkedSignal(() => store.tickets().find((t) => t.id === ticketId) ?? initial);
    super(bean, SCHEMA, {
      actions: [{ folder: TICKET_ACTIONS }],
      onChange: (next) => {
        store.save(next as Ticket);
        return Promise.resolve();
      },
    });
  }

  override canRename(): boolean {
    return true;
  }

  override setName(name: string): Promise<void> {
    this.store.save({ ...this.bean(), title: name.trim() });
    return Promise.resolve();
  }

  override canDestroy(): boolean {
    return true;
  }

  override async destroy(): Promise<void> {
    this.store.remove([this.ticketId]);
    await super.destroy();
  }
}

/** The tickets of one status. */
class TicketKeys extends ChildFactory<Ticket> {
  constructor(
    private readonly store: TicketStore,
    private readonly status: TicketStatus,
  ) {
    super();
  }

  createKeys(): readonly Ticket[] {
    return untracked(this.store.tickets).filter((t) => t.status === this.status);
  }

  createNode(ticket: Ticket): Node {
    return new TicketNode(ticket.id, ticket, this.store);
  }

  override keyId(ticket: Ticket): unknown {
    return ticket.id;
  }
}

const FOLDERS: readonly { status: TicketStatus; label: string; icon: string }[] = [
  { status: 'new', label: 'New', icon: 'bell' },
  { status: 'open', label: 'Open', icon: 'folder' },
  { status: 'solved', label: 'Solved', icon: 'success' },
];

/** Tickets › New | Open | Solved. Call `refresh()` when the store changes. */
export function deskTree(store: TicketStore) {
  const factories: TicketKeys[] = [];
  const folders = FOLDERS.map((f) => {
    const factory = new TicketKeys(store, f.status);
    factories.push(factory);
    return new Node({ displayName: f.label, icon: f.icon, children: Children.create(factory) });
  });
  const root = new Node({
    displayName: `Tickets (${store.name})`,
    icon: 'folder',
    children: Children.array(...folders),
  });
  return {
    root,
    refresh: () => {
      for (const factory of factories) factory.refresh();
    },
  };
}
