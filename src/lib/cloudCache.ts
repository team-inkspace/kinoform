import { Video, WatchHistoryEntry } from '../types';

const DB_NAME = 'kinoform-cache-v1';
const DB_VERSION = 1;
const STORE_VIDEOS = 'videos';
const STORE_META = 'meta';
const STORE_QUEUE = 'sync_queue';

export interface PendingSyncAction {
  dedupKey: string;
  kind: 'watch_later' | 'reaction' | 'subscribe' | 'watch_progress' | 'settings';
  userId: string;
  payload: Record<string, unknown>;
  createdAt: number;
}

export interface CachedUserSync {
  userId: string;
  subscriptions: string[];
  watchLater: string[];
  watchHistory: WatchHistoryEntry[];
  reactions: Record<string, 'like' | 'dislike'>;
  updatedAt: number;
}

function openCacheDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_VIDEOS)) {
          db.createObjectStore(STORE_VIDEOS, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(STORE_META)) {
          db.createObjectStore(STORE_META, { keyPath: 'key' });
        }
        if (!db.objectStoreNames.contains(STORE_QUEUE)) {
          db.createObjectStore(STORE_QUEUE, { keyPath: 'dedupKey' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function cacheVideos(videos: Video[]): Promise<void> {
  const db = await openCacheDb();
  if (!db) return;
  try {
    const tx = db.transaction(STORE_VIDEOS, 'readwrite');
    const store = tx.objectStore(STORE_VIDEOS);
    for (const v of videos.slice(0, 60)) {
      if (v.visibility === 'public') store.put(v);
    }
  } catch {
    // Ignore quota errors
  } finally {
    db.close();
  }
}

export async function getCachedVideos(): Promise<Video[]> {
  const db = await openCacheDb();
  if (!db) return [];
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_VIDEOS, 'readonly');
      const req = tx.objectStore(STORE_VIDEOS).getAll();
      req.onsuccess = () => resolve(Array.isArray(req.result) ? (req.result as Video[]) : []);
      req.onerror = () => resolve([]);
    } catch {
      resolve([]);
    } finally {
      db.close();
    }
  });
}

export async function cacheUserSync(data: CachedUserSync): Promise<void> {
  const db = await openCacheDb();
  if (!db) return;
  try {
    const tx = db.transaction(STORE_META, 'readwrite');
    tx.objectStore(STORE_META).put({ key: `sync:${data.userId}`, value: data });
  } catch {
    // Ignore cache write errors
  } finally {
    db.close();
  }
}

export async function getCachedUserSync(userId: string): Promise<CachedUserSync | null> {
  const db = await openCacheDb();
  if (!db || !userId) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_META, 'readonly');
      const req = tx.objectStore(STORE_META).get(`sync:${userId}`);
      req.onsuccess = () => resolve((req.result?.value as CachedUserSync) || null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    } finally {
      db.close();
    }
  });
}

/**
 * Deterministic dedupKey guarantees reconnecting never creates duplicate
 * likes, watch-later toggles, subscriptions, or progress entries.
 */
export async function enqueuePendingAction(action: PendingSyncAction): Promise<void> {
  const db = await openCacheDb();
  if (!db) return;
  try {
    const tx = db.transaction(STORE_QUEUE, 'readwrite');
    tx.objectStore(STORE_QUEUE).put(action);
  } catch {
    // Ignore
  } finally {
    db.close();
  }
}

export async function getPendingActions(userId?: string): Promise<PendingSyncAction[]> {
  const db = await openCacheDb();
  if (!db) return [];
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_QUEUE, 'readonly');
      const req = tx.objectStore(STORE_QUEUE).getAll();
      req.onsuccess = () => {
        const all = Array.isArray(req.result) ? (req.result as PendingSyncAction[]) : [];
        resolve(userId ? all.filter((x) => x.userId === userId) : all);
      };
      req.onerror = () => resolve([]);
    } catch {
      resolve([]);
    } finally {
      db.close();
    }
  });
}

export async function removePendingAction(dedupKey: string): Promise<void> {
  const db = await openCacheDb();
  if (!db) return;
  try {
    const tx = db.transaction(STORE_QUEUE, 'readwrite');
    tx.objectStore(STORE_QUEUE).delete(dedupKey);
  } catch {
    // Ignore
  } finally {
    db.close();
  }
}
