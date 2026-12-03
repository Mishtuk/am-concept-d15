// Theme and palette rules, kept free of the DOM so they can be tested.
export const cleanTheme = (v) => (v === 'light' || v === 'dark' ? v : '');
export const cleanScheme = (v) => (v === 'b' || v === 'c' ? v : '');
// The theme in force: a saved choice wins, else the device setting.
export const effectiveTheme = (saved, prefersDark) => cleanTheme(saved) || (prefersDark ? 'dark' : 'light');
export function readPref(store, key) { try { return store.getItem(key) || ''; } catch { return ''; } }
export function writePref(store, key, value) { try { if (value) store.setItem(key, value); else store.removeItem(key); return true; } catch { return false; } }
