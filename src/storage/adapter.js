/**
 * Storage adapters — a tiny key/value interface (get/set/remove) with JSON
 * handled inside, so callers never touch serialization or storage errors.
 * `get` returns the parsed value or null; `set` returns false on failure
 * (quota, private mode) instead of throwing.
 */
export function createLocalStorageAdapter(storage = globalThis.localStorage) {
  return {
    get(key) {
      try {
        const raw = storage.getItem(key);
        return raw == null ? null : JSON.parse(raw);
      } catch {
        return null;
      }
    },
    set(key, value) {
      try {
        storage.setItem(key, JSON.stringify(value));
        return true;
      } catch {
        return false;
      }
    },
    remove(key) {
      try {
        storage.removeItem(key);
      } catch {
        // best effort
      }
    },
  };
}

/** Same interface, backed by a Map. For tests and non-browser use. */
export function createMemoryAdapter() {
  const map = new Map();
  return {
    get(key) {
      return map.has(key) ? JSON.parse(map.get(key)) : null;
    },
    set(key, value) {
      map.set(key, JSON.stringify(value));
      return true;
    },
    remove(key) {
      map.delete(key);
    },
  };
}
