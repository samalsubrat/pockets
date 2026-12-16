"use client";

import { createAsyncStoragePersister } from "@tanstack/query-async-storage-persister";
import { clear, createStore, del, get, set } from "idb-keyval";

// Cached query data ("last-loaded data") lives in IndexedDB so the app opens instantly offline.
let store: ReturnType<typeof createStore> | null = null;
const getStore = () => (store ??= createStore("pocket-cache", "queries"));

export const persister = createAsyncStoragePersister({
  storage: {
    getItem: (k) => get<string>(k, getStore()).then((v) => v ?? null),
    setItem: (k, v) => set(k, v, getStore()),
    removeItem: (k) => del(k, getStore()),
  },
  key: "pocket-query-cache",
  throttleTime: 1000,
});

export async function clearPersistedCache() {
  await clear(getStore());
}
