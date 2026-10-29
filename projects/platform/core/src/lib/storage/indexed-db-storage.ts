import { MemoryStorage } from './memory-storage';
import { StorageService } from './storage-service';

const STORE = 'entries';

/** Overrides for the IndexedDB implementation, for tests or non-window contexts. */
export interface IndexedDbStorageOptions {
  readonly factory?: IDBFactory;
  readonly keyRange?: typeof IDBKeyRange;
  /**
   * How long opening the database may take, in milliseconds, before the storage gives up and
   * keeps values in memory. Default 5000.
   */
  readonly openTimeoutMs?: number;
}

/**
 * A {@link StorageService} backed by one IndexedDB database. Every entry lives in one object
 * store under the compound key `[namespace, key]`.
 *
 * If the database cannot be opened, or does not answer within `openTimeoutMs` (another tab can
 * hold it, or the browser can refuse storage), the storage falls back to memory for the session
 * and reports why in {@link unavailable}, so the application still starts.
 */
export class IndexedDbStorage extends StorageService {
  private db: Promise<IDBDatabase | null> | null = null;
  private fallback: MemoryStorage | null = null;
  private problem: string | null = null;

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

  override get unavailable(): string | null {
    return this.problem;
  }

  async get(namespace: string, key: string): Promise<unknown> {
    if (!(await this.open())) return this.memory().get(namespace, key);
    return this.request('readonly', (store) => store.get([namespace, key]));
  }

  async set(namespace: string, key: string, value: unknown): Promise<void> {
    if (!(await this.open())) return this.memory().set(namespace, key, value);
    await this.request('readwrite', (store) => store.put(value, [namespace, key]));
  }

  async delete(namespace: string, key: string): Promise<void> {
    if (!(await this.open())) return this.memory().delete(namespace, key);
    await this.request('readwrite', (store) => store.delete([namespace, key]));
  }

  async keys(namespace: string): Promise<string[]> {
    if (!(await this.open())) return this.memory().keys(namespace);
    const keys = await this.request('readonly', (store) =>
      store.getAllKeys(this.namespaceRange(namespace)),
    );
    return keys.map((k) => (k as [string, string])[1]).sort();
  }

  async clear(namespace: string): Promise<void> {
    if (!(await this.open())) return this.memory().clear(namespace);
    await this.request('readwrite', (store) => store.delete(this.namespaceRange(namespace)));
  }

  /** Closes the database connection. The next call reopens it. */
  async close(): Promise<void> {
    const db = this.db;
    this.db = null;
    (await db)?.close();
  }

  private memory(): MemoryStorage {
    this.fallback ??= new MemoryStorage();
    return this.fallback;
  }

  /** All keys `[namespace, *]`: arrays sort after strings, so `[namespace, []]` bounds them. */
  private namespaceRange(namespace: string): IDBKeyRange {
    return this.keyRange.bound([namespace], [namespace, []]);
  }

  /** The database, or `null` once the storage has fallen back to memory. */
  private open(): Promise<IDBDatabase | null> {
    if (this.fallback) return Promise.resolve(null);
    this.db ??= new Promise<IDBDatabase | null>((resolve) => {
      const giveUp = (reason: string) => {
        clearTimeout(timer);
        this.problem = reason;
        this.memory();
        resolve(null);
      };
      const timer = setTimeout(() => {
        giveUp(`IndexedDB did not open the database "${this.databaseName}" in time.`);
      }, this.options.openTimeoutMs ?? 5000);
      let request: IDBOpenDBRequest;
      try {
        request = this.factory.open(this.databaseName, 1);
      } catch (error) {
        giveUp(error instanceof Error ? error.message : String(error));
        return;
      }
      request.onupgradeneeded = () => request.result.createObjectStore(STORE);
      request.onsuccess = () => {
        clearTimeout(timer);
        if (this.fallback) request.result.close();
        else resolve(request.result);
      };
      request.onerror = () => {
        giveUp(request.error?.message ?? `Cannot open IndexedDB database "${this.databaseName}".`);
      };
    });
    return this.db;
  }

  private async request<T>(
    mode: IDBTransactionMode,
    run: (store: IDBObjectStore) => IDBRequest<T>,
  ): Promise<T> {
    const db = await this.open();
    if (!db) throw new Error('IndexedDB is not available.');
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
