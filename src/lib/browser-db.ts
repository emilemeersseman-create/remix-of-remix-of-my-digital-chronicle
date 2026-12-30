// Campaigns live in IndexedDB, which holds far more than the few megabytes of localStorage.
type Names<S extends readonly string[]> = S[number];

function createDb<const S extends readonly string[]>(file: string, stores: S) {
  let opened: Promise<IDBDatabase> | undefined;

  function open(): Promise<IDBDatabase> {
    opened ??= new Promise((resolve, reject) => {
      const request = indexedDB.open(file, 1);
      request.onupgradeneeded = () => {
        for (const store of stores) request.result.createObjectStore(store);
      };
      request.onsuccess = () => {
        // The browser may close the connection, for example when storage is cleared.
        request.result.onclose = () => (opened = undefined);
        resolve(request.result);
      };
      request.onerror = () => {
        opened = undefined;
        reject(request.error);
      };
    });
    return opened;
  }

  async function run<T>(
    name: Names<S>,
    mode: IDBTransactionMode,
    act: (store: IDBObjectStore) => IDBRequest<T>,
  ): Promise<T> {
    const db = await open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(name, mode);
      const request = act(tx.objectStore(name));
      tx.oncomplete = () => resolve(request.result);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  }

  return {
    all: (name: Names<S>) => run<unknown[]>(name, "readonly", (s) => s.getAll()),
    get: (name: Names<S>, key: string) => run<unknown>(name, "readonly", (s) => s.get(key)),
    put: (name: Names<S>, key: string, value: unknown) =>
      run(name, "readwrite", (s) => s.put(value, key)),
    remove: (name: Names<S>, key: string) => run(name, "readwrite", (s) => s.delete(key)),
  };
}

export const browserDb = createDb("chronicle.saves.v1", ["campaigns", "settings"]);
/** Painted scenes. A database of its own, so the one with the campaigns never has to change. */
export const albumDb = createDb("chronicle.album.v1", ["pictures"]);
