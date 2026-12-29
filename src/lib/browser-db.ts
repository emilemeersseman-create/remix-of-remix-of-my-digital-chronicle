// Campaigns live in IndexedDB, which holds far more than the few megabytes of localStorage.
const DB = "chronicle.saves.v1";

export type StoreName = "campaigns" | "settings";

let opened: Promise<IDBDatabase> | undefined;

function open(): Promise<IDBDatabase> {
  opened ??= new Promise((resolve, reject) => {
    const request = indexedDB.open(DB, 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore("campaigns");
      request.result.createObjectStore("settings");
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
  name: StoreName,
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

export const browserDb = {
  all: (name: StoreName) => run<unknown[]>(name, "readonly", (s) => s.getAll()),
  get: (name: StoreName, key: string) => run<unknown>(name, "readonly", (s) => s.get(key)),
  put: (name: StoreName, key: string, value: unknown) =>
    run(name, "readwrite", (s) => s.put(value, key)),
  remove: (name: StoreName, key: string) => run(name, "readwrite", (s) => s.delete(key)),
};
