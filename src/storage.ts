import type { Language } from './data/levels';

const LEGACY_BEST = 'midnight-handover-best-score';
const RECORD_PREFIX = LEGACY_BEST + ':';
const LANGUAGE_KEY = 'midnight-handover-language';
let pendingBest = 0;
const valid = (n: number) => Number.isSafeInteger(n) && n > 0 ? n : 0;

function read(key: string) {
  try { return window.localStorage.getItem(key); } catch { return null; }
}
function write(key: string, value: string) {
  try { window.localStorage.setItem(key, value); return true; } catch { return false; }
}

export const readLanguage = (): Language => read(LANGUAGE_KEY) === 'en' ? 'en' : 'zh';
export const saveLanguage = (language: Language) => { write(LANGUAGE_KEY, language); };
export const isScoreChange = (key: string | null) =>
  key === null || key === LEGACY_BEST || key.startsWith(RECORD_PREFIX);

export function readBestScore() {
  let best = valid(Number(read(LEGACY_BEST)));
  try {
    const storage = window.localStorage;
    for (let i = 0; i < storage.length; i++) {
      const key = storage.key(i);
      if (key?.startsWith(RECORD_PREFIX) && storage.getItem(key)) {
        best = Math.max(best, valid(Number(key.slice(RECORD_PREFIX.length))));
      }
    }
  } catch { /* The page remains playable without storage. */ }
  return best;
}

function persist(best: number, stored: number) {
  const target = Math.max(best, pendingBest);
  pendingBest = target <= stored || write(RECORD_PREFIX + target, '1') ? 0 : target;
}

export function retryPendingBest() {
  if (pendingBest) persist(pendingBest, readBestScore());
}

// Each eligible finish compares and updates the shared maximum in ONE readwrite
// transaction. A second tab can neither repeat the award nor revoke an earlier one.
type Decision = { best: number; won: boolean };
function sharedBest(candidate?: number): Promise<Decision | null> {
  return new Promise(resolve => {
    let db: IDBDatabase | undefined;
    let tx: IDBTransaction | undefined;
    let done = false;
    function finish(value: Decision | null) {
      if (done) return;
      done = true;
      clearTimeout(timeout);
      db?.close();
      resolve(value);
    }
    const timeout = window.setTimeout(() => {
      try { tx?.abort(); } catch { /* Already finished. */ }
      finish(null);
    }, 2500);
    try {
      const open = indexedDB.open('midnight-handover-records', 1);
      open.onerror = open.onblocked = () => finish(null);
      open.onupgradeneeded = () => {
        if (done) { open.transaction?.abort(); return; }
        if (!open.result.objectStoreNames.contains('scores')) open.result.createObjectStore('scores');
      };
      open.onsuccess = () => {
        db = open.result;
        if (done) { db.close(); return; }
        db.onversionchange = () => db?.close();
        try {
          tx = db.transaction('scores', candidate === undefined ? 'readonly' : 'readwrite');
          const store = tx.objectStore('scores');
          let decision: Decision | null = null;
          tx.oncomplete = () => finish(decision);
          tx.onabort = tx.onerror = () => finish(null);
          const get = store.get('highest');
          get.onsuccess = () => {
            const previous = valid(Number(get.result));
            const won = candidate !== undefined && candidate > previous;
            if (won) store.put(candidate, 'highest');
            decision = { best: won ? candidate : previous, won };
          };
        } catch { finish(null); }
      };
    } catch { finish(null); }
  });
}

export async function restoreSharedBest() {
  const value = (await sharedBest())?.best ?? 0;
  if (value || pendingBest) persist(value, readBestScore());
  return value;
}

export type RecordBadge = 'new' | 'session' | null;
export function recordScore(score: number, sessionBest: number) {
  const stored = readBestScore();
  const previous = Math.max(stored, sessionBest, pendingBest);
  const best = Math.max(previous, score);
  // Synchronous checkpoint survives an immediate reload. Equal/lower wins still
  // retry a failed write, independently of whether this round merits a badge.
  persist(best, stored);
  const latest = Math.max(best, readBestScore());
  const confirmation = async (): Promise<{ best: number; badge: RecordBadge }> => {
    if (score <= previous || score < latest) return { best: latest, badge: null };
    const decision = await sharedBest(score);
    if (!decision) return { best: latest, badge: 'session' };
    return { best: Math.max(latest, decision.best), badge: decision.won ? 'new' : null };
  };
  return { best: latest, confirmation: confirmation() };
}
