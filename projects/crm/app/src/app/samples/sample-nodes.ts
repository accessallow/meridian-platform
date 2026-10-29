import { CallbackKeys } from '@meridian/actions';
import {
  ArrayChildren,
  BeanNode,
  BeanSchema,
  ChildFactory,
  Children,
  Node,
  NodeTransfer,
} from '@meridian/nodes';

/** A sample account. The real CRM model arrives in Phase 9. */
export interface Account {
  readonly id: string;
  readonly name: string;
  readonly industry: 'software' | 'retail' | 'energy';
  readonly revenue: number;
  readonly active: boolean;
  readonly since: Date | null;
  readonly color: string;
}

const ACCOUNT_SCHEMA: BeanSchema<Account> = {
  nameKey: 'name',
  icon: (a) => (a.active ? 'users' : 'file'),
  shortDescription: (a) => `${a.name}, ${a.industry}`,
  categories: [
    { id: 'general', displayName: 'General' },
    { id: 'sales', displayName: 'Sales' },
  ],
  properties: [
    { key: 'name', displayName: 'Name', category: 'general', description: 'The account name.' },
    {
      key: 'industry',
      displayName: 'Industry',
      category: 'general',
      options: [
        { value: 'software', label: 'Software' },
        { value: 'retail', label: 'Retail' },
        { value: 'energy', label: 'Energy' },
      ],
    },
    { key: 'color', displayName: 'Colour', category: 'general', type: 'color' },
    { key: 'id', displayName: 'Id', category: 'general', readOnly: true },
    {
      key: 'revenue',
      displayName: 'Revenue',
      category: 'sales',
      description: 'Annual revenue in thousands.',
      attrs: { min: 0, step: 1 },
      validate: (value) => {
        if (value < 0) throw new Error('Revenue cannot be negative.');
      },
    },
    { key: 'active', displayName: 'Active', category: 'sales' },
    { key: 'since', displayName: 'Customer since', category: 'sales', type: 'date' },
  ],
};

const ACCOUNTS: readonly Account[] = [
  ['Acme Corporation', 'software', 1200, true, '2019-03-01', '#3366cc'],
  ['Globex', 'energy', 860, true, '2020-07-15', '#cc6633'],
  ['Initech', 'software', 310, false, '2018-11-30', '#669933'],
  ['Umbrella Retail', 'retail', 2400, true, '2021-01-20', '#993366'],
  ['Hooli', 'software', 5100, true, '2022-05-02', '#339999'],
].map(([name, industry, revenue, active, since, color], i) => ({
  id: `A-${String(1001 + i)}`,
  name: name as string,
  industry: industry as Account['industry'],
  revenue: revenue as number,
  active: active as boolean,
  since: new Date(`${since as string}T00:00:00`),
  color: color as string,
}));

let copies = 0;

/** An account: renamed, edited, copied, moved and deleted through the explorer. */
export class AccountNode extends BeanNode<Account> {
  constructor(account: Account) {
    super(account, ACCOUNT_SCHEMA, {
      actions: [
        `meridian.${CallbackKeys.cut}`,
        `meridian.${CallbackKeys.copy}`,
        null,
        `meridian.${CallbackKeys.delete}`,
        `meridian.${CallbackKeys.rename}`,
      ],
    });
  }
  override canDestroy = () => true;
  override canCopy = () => true;
  override canCut = () => true;
}

/** A folder of accounts that accepts accounts dropped or pasted into it. */
export class AccountFolder extends Node {
  constructor(name: string, accounts: readonly Account[]) {
    super({
      displayName: name,
      icon: 'folder',
      children: Children.array(...accounts.map((a) => new AccountNode(a))),
      actions: [`meridian.${CallbackKeys.paste}`],
    });
  }

  /** Adds accounts at the end. */
  addAccounts(accounts: readonly Account[]): void {
    (this.children as ArrayChildren).add(accounts.map((a) => new AccountNode(a)));
  }

  override canDrop(transfer: NodeTransfer): boolean {
    return transfer.nodes.length > 0 && transfer.nodes.every((n) => n instanceof AccountNode);
  }

  override drop(transfer: NodeTransfer, index?: number): void {
    const children = this.children as ArrayChildren;
    const nodes = transfer.nodes.filter((n): n is AccountNode => n instanceof AccountNode);
    if (transfer.operation === 'copy') {
      const created = nodes.map(
        (n) =>
          new AccountNode({
            ...n.bean(),
            id: `C-${String(++copies)}`,
            name: `Copy of ${n.bean().name}`,
          }),
      );
      children.add(created, index);
      return;
    }
    let at = index;
    for (const node of nodes) {
      const from = node.parent?.children;
      if (!(from instanceof ArrayChildren)) continue;
      const position = from.nodes().indexOf(node);
      if (from === children && at !== undefined && position >= 0 && position < at) at--;
      from.remove(node);
    }
    children.add(nodes, at);
  }
}

/** 10,000 generated rows, computed asynchronously, for virtual scrolling. */
class GeneratedRows extends ChildFactory<number> {
  createKeys(signal: AbortSignal): Promise<readonly number[]> {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        resolve(Array.from({ length: 10_000 }, (_, i) => i + 1));
      }, 400);
      signal.addEventListener('abort', () => {
        clearTimeout(timer);
        reject(new Error('Cancelled'));
      });
    });
  }

  createNode(key: number): Node {
    return new Node({ displayName: `Item ${String(key)}`, icon: 'file' });
  }
}

/** The sample data shown by the sample views, shared by them. */
export interface SampleData {
  readonly root: Node;
  readonly accounts: AccountFolder;
  readonly archive: AccountFolder;
}

let data: SampleData | null = null;

/** The sample data, created on first use. */
export function sampleData(): SampleData {
  if (!data) {
    const accounts = new AccountFolder('Accounts', ACCOUNTS);
    const archive = new AccountFolder('Archive', []);
    const generated = new Node({
      displayName: 'Generated (10,000)',
      icon: 'folder',
      children: Children.create(new GeneratedRows(), { async: true }),
    });
    const root = new Node({
      displayName: 'Sample data',
      icon: 'folder',
      children: Children.array(accounts, archive, generated),
    });
    data = { root, accounts, archive };
  }
  return data;
}
