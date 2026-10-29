import { StorageService } from './storage-service';

/**
 * A {@link StorageService} held in memory, for tests and for environments without IndexedDB.
 * Values are structured-cloned on the way in and out, like IndexedDB.
 */
export class MemoryStorage extends StorageService {
  private readonly data = new Map<string, Map<string, unknown>>();

  get(namespace: string, key: string): Promise<unknown> {
    const value = this.data.get(namespace)?.get(key);
    return Promise.resolve(value === undefined ? undefined : structuredClone(value));
  }

  set(namespace: string, key: string, value: unknown): Promise<void> {
    let entries = this.data.get(namespace);
    if (!entries) {
      entries = new Map();
      this.data.set(namespace, entries);
    }
    entries.set(key, structuredClone(value));
    return Promise.resolve();
  }

  delete(namespace: string, key: string): Promise<void> {
    this.data.get(namespace)?.delete(key);
    return Promise.resolve();
  }

  keys(namespace: string): Promise<string[]> {
    return Promise.resolve([...(this.data.get(namespace)?.keys() ?? [])].sort());
  }

  clear(namespace: string): Promise<void> {
    this.data.delete(namespace);
    return Promise.resolve();
  }
}

/** Creates an in-memory {@link StorageService}. */
export function memoryStorage(): StorageService {
  return new MemoryStorage();
}
