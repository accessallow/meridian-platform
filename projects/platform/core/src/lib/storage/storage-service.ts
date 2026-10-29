/**
 * Asynchronous, namespaced key-value persistence: the Meridian "user directory".
 *
 * All platform and feature persistence goes through this service. Feature code never touches
 * browser storage directly, so an application can swap IndexedDB for a server-side profile store.
 * Values must be structured-cloneable. Stored values are returned as `unknown`; callers validate.
 */
export abstract class StorageService {
  abstract get(namespace: string, key: string): Promise<unknown>;
  abstract set(namespace: string, key: string, value: unknown): Promise<void>;
  abstract delete(namespace: string, key: string): Promise<void>;
  /** The keys stored in `namespace`, sorted. */
  abstract keys(namespace: string): Promise<string[]>;
  /** Deletes every key in `namespace`. */
  abstract clear(namespace: string): Promise<void>;

  /**
   * Why persistence is not available, if it is not: for example "IndexedDB did not answer". The
   * storage then keeps values in memory for the session. `null` when everything is persisted.
   */
  // eslint-disable-next-line @typescript-eslint/class-literal-property-style -- subclasses override it with a getter
  get unavailable(): string | null {
    return null;
  }
}
