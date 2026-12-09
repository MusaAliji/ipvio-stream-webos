import type { LargeStore } from './large-store';

/**
 * IndexedDB implementation of [LargeStore]: the playlist cache, TV guide and
 * metadata on the TV (ADR 0004). One database with one object store keyed by the
 * entry name. Every operation opens a short transaction and resolves/rejects a
 * promise; a quota or version error becomes a rejected promise for the caller to
 * handle, never an uncaught exception.
 *
 * Platform layer: the only place that touches `indexedDB`. Not covered by Vitest
 * (node has no IndexedDB); exercised on the emulator and the 55UR80.
 */

const DEFAULT_DB = 'ipvio';
const DEFAULT_STORE = 'kv';
const DB_VERSION = 1;

export function indexedDbLargeStore(
  dbName: string = DEFAULT_DB,
  storeName: string = DEFAULT_STORE,
): LargeStore {
  let dbPromise: Promise<IDBDatabase> | null = null;

  const open = (): Promise<IDBDatabase> => {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open(dbName, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(storeName)) db.createObjectStore(storeName);
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    return dbPromise;
  };

  const tx = async <T>(
    mode: IDBTransactionMode,
    run: (store: IDBObjectStore) => IDBRequest<T>,
  ): Promise<T> => {
    const db = await open();
    return new Promise<T>((resolve, reject) => {
      const transaction = db.transaction(storeName, mode);
      const req = run(transaction.objectStore(storeName));
      transaction.onerror = () => reject(transaction.error ?? req.error);
      transaction.onabort = () => reject(transaction.error ?? req.error);
      req.onsuccess = () => resolve(req.result);
    });
  };

  return {
    get: <T>(key: string) =>
      tx<T>('readonly', (store) => store.get(key) as IDBRequest<T>).then((v) =>
        v === undefined ? undefined : v,
      ),
    set: (key, value) => tx('readwrite', (store) => store.put(value, key)).then(() => undefined),
    delete: (key) => tx('readwrite', (store) => store.delete(key)).then(() => undefined),
    clear: () => tx('readwrite', (store) => store.clear()).then(() => undefined),
    keys: () =>
      tx<IDBValidKey[]>('readonly', (store) => store.getAllKeys()).then((ks) =>
        ks.map((k) => String(k)),
      ),
  };
}
