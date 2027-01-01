import { buildSeedData } from './seedData.js';

const STORAGE_KEY = 'smartstock_connect_demo_v2';

export function loadDemoState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && parsed.inventory && parsed.shop) return parsed;
    }
  } catch {
    // Ignore storage parse error and reseed.
  }
  const fresh = buildSeedData();
  saveDemoState(fresh);
  return fresh;
}

export function saveDemoState(state) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore quota errors in restricted browsers.
  }
}

export function resetDemoState() {
  const fresh = buildSeedData();
  saveDemoState(fresh);
  return fresh;
}

export function makeId(prefix = 'id') {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}
