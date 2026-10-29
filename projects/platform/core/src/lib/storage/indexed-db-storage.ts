import { MemoryStorage } from './memory-storage';
import { StorageService } from './storage-service';

const STORE = 'entries';

/** Overrides for the IndexedDB implementation, for tests or non-window contexts. */
export interface IndexedDbStorageOptions {
  readonly factory?: IDBFactory;
  readonly keyRange?: typeof IDBKeyRange;
}

/**
 * A {@link StorageService} backed by one IndexedDB database. Every entry lives in one object
 * store under the compound key `[namespace, key]`.
 */
export class IndexedDbStorage extends StorageService {
  private db: Promise<IDBDatabase> | null = null;

  /** Creating the storage does not touch IndexedDB; the database opens on first use. */
  constructor(
    private readonly databaseName: string,
    private readonly options: IndexedDbStorageOptions = {},
  ) {
    super();
  }

  private get factory(): IDBFactory {
    return this.options.factory ?? indexedDB;
  }

  private get keyRange(): typeof IDBKeyRange {
    return this.options.keyRange ?? IDBKeyRange;
  }

  async get(namespace: string, key: string): Promise<unknown> {
    return this.request('readonly', (store) => store.get([namespace, key]));
  }

  async set(namespace: string, key: string, value: unknown): Promise<void> {
    await this.request('readwrite', (store) => store.put(value, [namespace, key]));
  }

  async delete(namespace: string, key: string): Promise<void> {
    await this.request('readwrite', (store) => store.delete([namespace, key]));
  }

  async keys(namespace: string): Promise<string[]> {
    const keys = await this.request('readonly', (store) =>
      store.getAllKeys(this.namespaceRange(namespace)),
    );
    return keys.map((k) => (k as [string, string])[1]).sort();
  }

  async clear(namespace: string): Promise<void> {
    await this.request('readwrite', (store) => store.delete(this.namespaceRange(namespace)));
  }

  /** Closes the database connection. The next call reopens it. */
  async close(): Promise<void> {
    const db = this.db;
    this.db = null;
    if (db) (await db).close();
  }

  /** All keys `[namespace, *]`: arrays sort after strings, so `[namespace, []]` bounds them. */
  private namespaceRange(namespace: string): IDBKeyRange {
    return this.keyRange.bound([namespace], [namespace, []]);
  }

  private open(): Promise<IDBDatabase> {
    this.db ??= new Promise((resolve, reject) => {
      const request = this.factory.open(this.databaseName, 1);
      request.onupgradeneeded = () => request.result.createObjectStore(STORE);
      request.onsuccess = () => {
        resolve(request.result);
      };
      request.onerror = () => {
        reject(request.error ?? new Error(`Cannot open IndexedDB database "${this.databaseName}"`));
      };
    });
    return this.db;
  }

  private async request<T>(
    mode: IDBTransactionMode,
    run: (store: IDBObjectStore) => IDBRequest<T>,
  ): Promise<T> {
    const db = await this.open();
    return new Promise<T>((resolve, reject) => {
      const transaction = db.transaction(STORE, mode);
      const request = run(transaction.objectStore(STORE));
      transaction.oncomplete = () => {
        resolve(request.result);
      };
      transaction.onerror = () => {
        reject(transaction.error ?? request.error ?? new Error('IndexedDB transaction failed'));
      };
      transaction.onabort = () => {
        reject(transaction.error ?? new Error('IndexedDB transaction aborted'));
      };
    });
  }
}

/** Creates an IndexedDB-backed {@link StorageService} using the database `databaseName`. */
export function indexedDbStorage(
  databaseName: string,
  options?: IndexedDbStorageOptions,
): StorageService {
  return new IndexedDbStorage(databaseName, options);
}

/**
 * The platform default: IndexedDB when the environment has it, otherwise memory (for example in
 * server-side rendering or a sandboxed iframe).
 */
export function defaultStorage(databaseName: string): StorageService {
  return typeof indexedDB === 'undefined'
    ? new MemoryStorage()
    : new IndexedDbStorage(databaseName);
}
