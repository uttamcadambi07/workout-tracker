// Storage on the phone (IndexedDB). Four object stores:
// plans, workouts, exercises (custom ones only) and meta (key/value settings).

const DB_NAME = 'workout-tracker';
const STORES = ['plans', 'workouts', 'exercises'];

function request(req) {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function openStore() {
  const open = indexedDB.open(DB_NAME, 1);
  open.onupgradeneeded = () => {
    const db = open.result;
    for (const name of STORES) db.createObjectStore(name, { keyPath: 'id' });
    db.createObjectStore('meta');
  };
  const db = await request(open);
  // Ask iOS not to clear our data when space is low (may be ignored).
  if (navigator.storage?.persist) navigator.storage.persist().catch(() => {});

  const tx = (name, mode = 'readonly') => db.transaction(name, mode).objectStore(name);

  return {
    getAll: name => request(tx(name).getAll()),
    put: (name, obj) => request(tx(name, 'readwrite').put(obj)),
    delete: (name, id) => request(tx(name, 'readwrite').delete(id)),
    getMeta: key => request(tx('meta').get(key)),
    setMeta: (key, value) => request(tx('meta', 'readwrite').put(value, key)),

    async allMeta() {
      const store = tx('meta');
      const [keys, values] = await Promise.all([request(store.getAllKeys()), request(store.getAll())]);
      return Object.fromEntries(keys.map((k, i) => [k, values[i]]));
    },

    // Replace everything in one transaction, so a failed import leaves old data intact.
    replaceAll(data) {
      return new Promise((resolve, reject) => {
        const t = db.transaction([...STORES, 'meta'], 'readwrite');
        for (const name of STORES) {
          const s = t.objectStore(name);
          s.clear();
          for (const obj of data[name]) s.put(obj);
        }
        const m = t.objectStore('meta');
        m.clear();
        for (const [k, v] of Object.entries(data.meta ?? {})) m.put(v, k);
        t.oncomplete = () => resolve();
        t.onerror = () => reject(t.error);
        t.onabort = () => reject(t.error);
      });
    },
  };
}
