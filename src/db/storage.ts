const DB_NAME = 'fieldnotes_sqlite_store';
const DB_VERSION = 1;
const STORE_NAME = 'database_blobs';
const BLOB_KEY = 'primary_sqlite_db';
const SET_ASIDE_KEY_PREFIX = 'unopened_sqlite_db_';

function openIDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Failed to open IndexedDB'));
  });
}

async function readStoredBytes(): Promise<Uint8Array | null> {
  const db = await openIDB();
  return new Promise<Uint8Array | null>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const store = tx.objectStore(STORE_NAME);
    const req = store.get(BLOB_KEY);
    req.onsuccess = () => {
      const result = req.result;
      if (result === undefined) {
        resolve(null);
      } else if (result instanceof Uint8Array) {
        resolve(result);
      } else if (result instanceof ArrayBuffer) {
        resolve(new Uint8Array(result));
      } else {
        reject(new Error('Saved notes are in an unexpected format'));
      }
    };
    req.onerror = () => reject(req.error ?? new Error('Failed to read database from IndexedDB'));
  });
}

const READ_RETRY_DELAYS_MS = [150, 600];

/**
 * Returns null only when nothing has been saved on this device yet. Throws when the saved notes
 * can't be read, so callers never mistake that for an empty notebook and save over them.
 */
export async function loadDatabaseBytes(): Promise<Uint8Array | null> {
  if (typeof indexedDB === 'undefined') return null;
  for (const delay of READ_RETRY_DELAYS_MS) {
    try {
      return await readStoredBytes();
    } catch (err) {
      // Phones sometimes drop the storage connection briefly, so try again
      console.warn('Could not load SQLite bytes from IndexedDB, retrying:', err);
      await new Promise((resolve) => setTimeout(resolve, delay));
    }
  }
  return readStoredBytes();
}

/**
 * Moves saved notes that can't be opened to their own slot, so a new notebook can start without
 * erasing them. Throws, leaving everything as it was, if the move doesn't complete.
 */
export async function setAsideDatabaseBytes(): Promise<void> {
  const db = await openIDB();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const req = store.get(BLOB_KEY);
    req.onsuccess = () => {
      if (req.result === undefined) return;
      store.put(req.result, `${SET_ASIDE_KEY_PREFIX}${new Date().toISOString()}`);
      store.delete(BLOB_KEY);
    };
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error ?? new Error('Could not set the saved notes aside'));
  });
}

/** Resolves to true only once the bytes are safely stored. */
export async function saveDatabaseBytes(bytes: Uint8Array): Promise<boolean> {
  if (typeof indexedDB === 'undefined') return false;
  try {
    const db = await openIDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.put(bytes, BLOB_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Failed to save database to IndexedDB'));
    });
    return true;
  } catch (err) {
    console.warn('Could not persist SQLite bytes to IndexedDB:', err);
    return false;
  }
}

export async function clearDatabaseBytes(): Promise<void> {
  if (typeof indexedDB === 'undefined') return;
  try {
    const db = await openIDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      // Includes any set-aside copies, since the person asked to clear everything
      tx.objectStore(STORE_NAME).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Failed to clear IndexedDB'));
    });
  } catch (err) {
    console.warn('Could not clear IndexedDB:', err);
  }
}

/**
 * Changes on every save, so another open window of the app can tell that its copy is out of date.
 * Holds a random value only, never any notes.
 */
export const DB_REVISION_KEY = 'fieldnotes_db_rev';

export function readDatabaseRevision(): string | null {
  try {
    return window.localStorage.getItem(DB_REVISION_KEY);
  } catch {
    return null;
  }
}

export function bumpDatabaseRevision(): string | null {
  const revision = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  try {
    window.localStorage.setItem(DB_REVISION_KEY, revision);
    return revision;
  } catch {
    return null;
  }
}

export async function requestPersistentStorage(): Promise<boolean> {
  try {
    if (navigator.storage && typeof navigator.storage.persist === 'function') {
      return await navigator.storage.persist();
    }
  } catch {
    // Ignore unsupported environments
  }
  return false;
}
