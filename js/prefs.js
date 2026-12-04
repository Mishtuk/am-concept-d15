// Theme and palette rules, kept free of the DOM so they can be tested.
export const cleanTheme = (v) => (v === 'light' || v === 'dark' ? v : '');
// The ten color sets: 'navy' (Harbor Navy) is the default and has no id, so it cleans to ''.
export const SCHEMES = ['slate', 'spruce', 'cyanotype', 'teal', 'blueprint', 'olive', 'terracotta', 'graphite', 'hivis'];
export const cleanScheme = (v) => (SCHEMES.includes(v) ? v : '');
// The theme in force: a saved choice wins, else the device setting.
export const effectiveTheme = (saved, prefersDark) => cleanTheme(saved) || (prefersDark ? 'dark' : 'light');
export function readPref(store, key) { try { return store.getItem(key) || ''; } catch { return ''; } }
export function writePref(store, key, value) { try { if (value) store.setItem(key, value); else store.removeItem(key); return true; } catch { return false; } }
// The theme button shows the theme you get when you press it (moon = go dark, sun = go light); its label says the same.
export const nextTheme = (saved, prefersDark) => (effectiveTheme(saved, prefersDark) === 'dark' ? 'light' : 'dark');
export const fabLabel = (saved, prefersDark) => `Switch to ${nextTheme(saved, prefersDark)} theme`;
