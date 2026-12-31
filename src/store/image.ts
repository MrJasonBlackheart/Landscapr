/** Tracing photo storage: the blob lives in IndexedDB (too big for localStorage). */
const DB = 'landscapr';
const STORE = 'files';
const key = (project: string) => `background:${project}`;

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function run<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  return new Promise((resolve, reject) => {
    const req = fn(db.transaction(STORE, mode).objectStore(STORE));
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export const saveImage = (project: string, blob: Blob) => run('readwrite', (s) => s.put(blob, key(project))).catch(() => undefined);
export const clearImage = (project: string) => run('readwrite', (s) => s.delete(key(project))).catch(() => undefined);
export const loadImage = (project: string): Promise<Blob | undefined> => run<Blob | undefined>('readonly', (s) => s.get(key(project))).catch(() => undefined);

export const putFile = (key: string, blob: Blob) => run('readwrite', (s) => s.put(blob, key)).catch(() => undefined);
export const getFile = (key: string): Promise<Blob | undefined> => run<Blob | undefined>('readonly', (s) => s.get(key)).catch(() => undefined);
export const delFile = (key: string) => run('readwrite', (s) => s.delete(key)).catch(() => undefined);
