'use strict';

/**
 * Deterministic in-memory SupabaseSync fixture for tests of league business
 * logic. Production adapter behavior (PostgREST read, CAS RPC, Realtime) is
 * tested separately in tests_supabase_integration and tests_supabase_sync.
 * This fixture intentionally exposes the same cache/save API consumed by
 * data.js without defining Firebase or Firestore globals.
 */
function clone(value) {
  return value == null ? value : JSON.parse(JSON.stringify(value));
}

function createSupabaseSyncFixture(initialData = null) {
  let cache = clone(initialData);
  let saveCount = 0;
  let pending = Promise.resolve();
  let failureProvider = () => false;
  const savedData = [];
  const listeners = new Set();

  return {
    init() { return Promise.resolve(cache); },
    getCache() { return cache; },
    setCache(data) { cache = clone(data); },
    save(data) {
      cache = clone(data);
      saveCount++;
      savedData.push(clone(data));
      pending = Promise.resolve(cache);
    },
    saveAndConfirm(data) {
      if (failureProvider()) {
        savedData.push(clone(data));
        return Promise.reject(new Error('simulated Supabase save failure'));
      }
      this.save(data);
      return Promise.resolve(clone(cache));
    },
    waitForPendingSave() { return pending; },
    onRemoteChange(callback) { listeners.add(callback); },
    _emitRemoteChange() { listeners.forEach((callback) => callback()); },
    _getSaveCount() { return saveCount; },
    _getSavedData() { return clone(savedData); },
    setSaveFailureProvider(provider) { failureProvider = provider || (() => false); },
    _resetSaveCount() { saveCount = 0; },
  };
}

module.exports = { createSupabaseSyncFixture };
