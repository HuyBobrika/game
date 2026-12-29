import { DEFAULT_SETTINGS, STORAGE_KEY } from '../config.js';

let current = loadSettings();
const listeners = new Set();

function loadSettings() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw);
    return { ...DEFAULT_SETTINGS, ...parsed };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

function saveSettings() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(current));
  } catch {
    // localStorage может быть недоступен в приватном режиме
  }
}

export function getSettings() {
  return current;
}

export function updateSettings(patch) {
  const prev = current;
  current = { ...current, ...patch };
  saveSettings();
  for (const fn of listeners) fn(current, prev, patch);
}

export function resetSettings() {
  updateSettings({ ...DEFAULT_SETTINGS });
}

export function onSettingsChange(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
