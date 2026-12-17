// Loaded before the server in tests: every source is down.
globalThis.fetch = async () => { throw new Error('no network in tests'); };
