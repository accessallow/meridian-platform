import { computed, inject, Injectable, signal, untracked } from '@angular/core';
import { DefaultLookup } from '@meridian/core';
import { DataObject, DataObjects, ResourceObject, ResourceSystem } from '@meridian/resources';
import {
  Customer,
  CustomerOpener,
  CustomerRepository,
  isCustomer,
  validateCustomer,
} from '@crm/model';

/** One entry of a customer document's history. */
export interface HistoryEntry {
  readonly time: number;
  readonly text: string;
}

/** The folder customer documents live in. */
export const CUSTOMER_FOLDER = '/CRM/Customers';

/** Parses a customer document's text, or returns `null` if it is not a customer. */
export function parseCustomer(text: string | null): Customer | null {
  if (text === null) return null;
  try {
    const value: unknown = JSON.parse(text);
    return isCustomer(value) ? value : null;
  } catch {
    return null;
  }
}

/** Formats a customer as its document's text. */
export function customerText(customer: Customer): string {
  return `${JSON.stringify(customer, null, 2)}\n`;
}

/**
 * A customer document: a `.customer.json` file whose DataObject saves into the repository.
 * The parsed customer joins its lookup, so the Navigator and the Properties view follow the
 * editor too. It keeps a history of the edits and saves.
 */
export class CustomerDataObject extends DataObject {
  private readonly lookupService = inject(DefaultLookup);
  private readonly log = signal<readonly HistoryEntry[]>([]);
  private shown: Customer | null = null;

  /** The customer the text describes, or `null` while it is not valid JSON of a customer. */
  readonly customer = computed(() => parseCustomer(this.text()));
  /** The edits and saves, oldest first. */
  readonly history = this.log.asReadonly();

  protected override label(): string {
    return this.customer()?.name ?? this.resource.name();
  }

  override async load(): Promise<string> {
    const text = await super.load();
    this.syncLookup();
    return text;
  }

  override setText(text: string): void {
    super.setText(text);
    this.syncLookup();
  }

  /** Adds an entry to the history. */
  record(text: string): void {
    untracked(() => {
      this.log.update((log) => [...log, { time: Date.now(), text }]);
    });
  }

  /** Validates the customer, saves it into the repository, then writes the file. */
  override async save(): Promise<void> {
    const customer = untracked(this.customer);
    if (!customer) throw new Error('The document is not a valid customer.');
    const errors = Object.values(validateCustomer(customer));
    if (errors.length) throw new Error(errors.join(' '));
    const repository = this.lookupService.lookup(CustomerRepository);
    if (!repository) throw new Error('No customer repository is enabled.');
    await repository.saveCustomer(customer);
    await super.save();
    this.record('Saved');
  }

  private syncLookup(): void {
    const customer = untracked(this.customer);
    if (customer === this.shown) return;
    if (this.shown) this.content.remove(this.shown);
    if (customer) this.content.add(customer, Customer);
    this.shown = customer;
  }
}

/**
 * Opens customers as documents: writes the customer's `.customer.json` (unless it has unsaved
 * changes) and opens it in the MultiView editor. It is the {@link CustomerOpener} in the lookup.
 */
@Injectable({ providedIn: 'root' })
export class CustomerDocuments implements CustomerOpener {
  private readonly system = inject(ResourceSystem);
  private readonly dataObjects = inject(DataObjects);

  async open(customer: Customer): Promise<void> {
    const file = await this.fileOf(customer);
    const data = await this.dataObjects.find(file);
    if (!untracked(data.modified)) {
      await file.write(customerText(customer));
      if (data.text() !== null) await data.revert();
    }
    await data.open();
  }

  private async fileOf(customer: Customer): Promise<ResourceObject> {
    let folder = await this.system.root();
    for (const name of CUSTOMER_FOLDER.split('/').filter(Boolean)) {
      const children = await folder.children();
      folder =
        children.find((c) => c.isFolder && c.name() === name) ?? (await folder.createFolder(name));
    }
    const name = `${customer.id}.customer.json`;
    const existing = (await folder.children()).find((c) => c.name() === name);
    return existing ?? folder.createFile(name, customerText(customer));
  }
}
