import {
  clearSession,
  isStaleSessionRegression,
  listSavedSessions,
  loadSession,
  sanitizeStoredSession,
  saveSessionWithResult,
  type SaveSessionOptions,
  type SaveSessionResult,
  type SessionStorage,
  type StoredSession,
} from "./storage";

const DB_NAME = "step-theater-ledger";
const DB_VERSION = 1;
const STORE_NAME = "sessions";
const BROADCAST_CHANNEL_NAME = "step-theater:sessions:v1";

export type SessionSyncEvent =
  | { type: "updated"; sessionId: string; revision: number }
  | { type: "deleted"; sessionId: string };

let dbPromise: Promise<IDBDatabase | null> | null = null;
let legacyMigrated = false;

export function isIndexedDbAvailable(): boolean {
  return typeof indexedDB !== "undefined" && typeof indexedDB?.open === "function";
}

function openSessionDb(): Promise<IDBDatabase | null> {
  if (!isIndexedDbAvailable()) return Promise.resolve(null);
  if (dbPromise) return dbPromise;

  dbPromise = new Promise<IDBDatabase | null>((resolve) => {
    try {
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: "sessionId" });
        }
      };
      request.onsuccess = () => {
        const db = request.result;
        db.onversionchange = () => {
          db.close();
          dbPromise = null;
        };
        resolve(db);
      };
      request.onerror = () => {
        dbPromise = null;
        resolve(null);
      };
      request.onblocked = () => {
        dbPromise = null;
        resolve(null);
      };
    } catch {
      dbPromise = null;
      resolve(null);
    }
  });
  return dbPromise;
}

function broadcastSessionEvent(event: SessionSyncEvent): void {
  if (typeof BroadcastChannel !== "undefined") {
    try {
      const channel = new BroadcastChannel(BROADCAST_CHANNEL_NAME);
      channel.postMessage(event);
      channel.close();
    } catch {
      // Ignore BroadcastChannel unavailability in restricted contexts.
    }
  }
}

export function subscribeSessionEvents(
  listener: (event: SessionSyncEvent) => void,
): () => void {
  if (typeof BroadcastChannel === "undefined") {
    return () => {};
  }
  try {
    const channel = new BroadcastChannel(BROADCAST_CHANNEL_NAME);
    const onMessage = (message: MessageEvent<SessionSyncEvent>) => {
      const payload = message.data;
      if (
        payload &&
        typeof payload === "object" &&
        typeof payload.sessionId === "string" &&
        (payload.type === "updated" || payload.type === "deleted")
      ) {
        listener(payload);
      }
    };
    channel.addEventListener("message", onMessage);
    return () => {
      channel.removeEventListener("message", onMessage);
      channel.close();
    };
  } catch {
    return () => {};
  }
}

async function migrateLegacyLocalStorageOnce(db: IDBDatabase): Promise<void> {
  if (legacyMigrated) return;
  legacyMigrated = true;
  const legacySessions = listSavedSessions();
  if (legacySessions.length === 0) return;

  for (const legacy of legacySessions) {
    const inserted = await new Promise<boolean>((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, "readwrite");
        const store = tx.objectStore(STORE_NAME);
        const getReq = store.get(legacy.sessionId);
        getReq.onsuccess = () => {
          if (!getReq.result) {
            try {
              store.put({
                ...legacy,
                revision: Math.max(1, legacy.revision ?? 1),
              });
            } catch {
              try {
                tx.abort();
              } catch {
                // ignore
              }
            }
          }
        };
        tx.oncomplete = () => resolve(true);
        tx.onabort = () => resolve(false);
        tx.onerror = () => resolve(false);
      } catch {
        resolve(false);
      }
    });
    if (inserted) {
      clearSession(legacy.sessionId);
    }
  }
}

function normalizeDbRecord(raw: unknown): StoredSession | null {
  if (!raw || typeof raw !== "object") return null;
  return sanitizeStoredSession(raw);
}

/**
 * Executes create / expectedRevision-CAS update inside ONE atomic IndexedDB
 * `readwrite` transaction and resolves `{ ok: true }` ONLY after `tx.oncomplete`.
 * Falls back to synchronous SessionStorage only when IndexedDB is unavailable
 * (e.g. Node unit tests) or an explicit mock storage is supplied.
 */
export async function commitSessionAtomic(
  session: StoredSession,
  options: SaveSessionOptions = {},
  fallbackStorage?: SessionStorage,
): Promise<SaveSessionResult> {
  if (fallbackStorage || !isIndexedDbAvailable()) {
    return saveSessionWithResult(session, fallbackStorage, options);
  }

  const db = await openSessionDb();
  if (!db) {
    return { ok: false, reason: "unavailable" };
  }
  await migrateLegacyLocalStorageOnce(db);

  const mode = options.mode ?? "upsert";
  const result = await new Promise<SaveSessionResult>((resolve) => {
    let outcome: SaveSessionResult | null = null;
    try {
      const tx = db.transaction(STORE_NAME, "readwrite");
      const store = tx.objectStore(STORE_NAME);
      const getReq = store.get(session.sessionId);

      getReq.onsuccess = () => {
        const existing = normalizeDbRecord(getReq.result);
        if (mode === "create" && existing) {
          outcome = { ok: false, reason: "conflict", current: existing };
          return;
        }
        if (mode === "update" && !existing) {
          outcome = { ok: false, reason: "deleted" };
          return;
        }
        if (existing) {
          const existingRevision = existing.revision ?? 0;
          if (
            options.expectedRevision !== undefined &&
            existingRevision !== options.expectedRevision
          ) {
            outcome = { ok: false, reason: "conflict", current: existing };
            return;
          }
          if (isStaleSessionRegression(existing, session)) {
            outcome = { ok: false, reason: "stale", current: existing };
            return;
          }
        }

        const nextRevision = (existing?.revision ?? session.revision ?? 0) + 1;
        const sanitized = sanitizeStoredSession({
          ...session,
          revision: nextRevision,
          turnLog: session.turnLog ?? [],
          updatedAt: Date.now(),
        });
        if (!sanitized) {
          outcome = { ok: false, reason: "unavailable" };
          try {
            tx.abort();
          } catch {
            // ignore
          }
          return;
        }

        try {
          store.put(sanitized);
          outcome = { ok: true, revision: nextRevision };
        } catch {
          outcome = { ok: false, reason: "quota" };
          try {
            tx.abort();
          } catch {
            // ignore
          }
        }
      };

      getReq.onerror = () => {
        outcome = { ok: false, reason: "unavailable" };
      };

      tx.oncomplete = () => {
        resolve(outcome ?? { ok: false, reason: "unavailable" });
      };
      tx.onabort = () => {
        if (outcome && !outcome.ok) {
          resolve(outcome);
          return;
        }
        const errName = tx.error?.name ?? "";
        resolve({
          ok: false,
          reason: errName === "QuotaExceededError" ? "quota" : "unavailable",
        });
      };
      tx.onerror = () => {
        if (outcome && !outcome.ok) {
          resolve(outcome);
          return;
        }
        const errName = tx.error?.name ?? "";
        resolve({
          ok: false,
          reason: errName === "QuotaExceededError" ? "quota" : "unavailable",
        });
      };
    } catch (caught) {
      const errName = caught instanceof Error ? caught.name : "";
      resolve({
        ok: false,
        reason: errName === "QuotaExceededError" ? "quota" : "unavailable",
      });
    }
  });

  if (result.ok) {
    broadcastSessionEvent({
      type: "updated",
      sessionId: session.sessionId,
      revision: result.revision,
    });
  }
  return result;
}

export async function loadSessionAsync(
  sessionId: string,
  fallbackStorage?: SessionStorage,
): Promise<StoredSession | null> {
  if (fallbackStorage || !isIndexedDbAvailable()) {
    return loadSession(sessionId, fallbackStorage);
  }
  const db = await openSessionDb();
  if (!db) return loadSession(sessionId);
  await migrateLegacyLocalStorageOnce(db);

  return await new Promise<StoredSession | null>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, "readonly");
      const req = tx.objectStore(STORE_NAME).get(sessionId);
      req.onsuccess = () => resolve(normalizeDbRecord(req.result));
      req.onerror = () => resolve(null);
      tx.onabort = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function listSavedSessionsAsync(
  fallbackStorage?: SessionStorage,
): Promise<StoredSession[]> {
  if (fallbackStorage || !isIndexedDbAvailable()) {
    return listSavedSessions(fallbackStorage);
  }
  const db = await openSessionDb();
  if (!db) return listSavedSessions();
  await migrateLegacyLocalStorageOnce(db);

  const sessions = await new Promise<StoredSession[]>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, "readonly");
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => {
        const rows = Array.isArray(req.result) ? req.result : [];
        const valid: StoredSession[] = [];
        for (const row of rows) {
          const parsed = normalizeDbRecord(row);
          if (parsed) valid.push(parsed);
        }
        resolve(valid);
      };
      req.onerror = () => resolve([]);
      tx.onabort = () => resolve([]);
    } catch {
      resolve([]);
    }
  });

  sessions.sort((left, right) => right.updatedAt - left.updatedAt);
  return sessions;
}

export async function deleteSessionAtomic(
  sessionId: string,
  fallbackStorage?: SessionStorage,
): Promise<boolean> {
  if (fallbackStorage || !isIndexedDbAvailable()) {
    return clearSession(sessionId, fallbackStorage);
  }
  const db = await openSessionDb();
  if (!db) return clearSession(sessionId);
  await migrateLegacyLocalStorageOnce(db);

  const deleted = await new Promise<boolean>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).delete(sessionId);
      tx.oncomplete = () => resolve(true);
      tx.onabort = () => resolve(false);
      tx.onerror = () => resolve(false);
    } catch {
      resolve(false);
    }
  });

  if (deleted) {
    clearSession(sessionId);
    broadcastSessionEvent({ type: "deleted", sessionId });
  }
  return deleted;
}
