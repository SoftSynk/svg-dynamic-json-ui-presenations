// @ts-check

/** @param {'localStorage'|'sessionStorage'} area @param {string} key */
export function readStored(area, key) {
  try { return window[area].getItem(key); } catch { return null; }
}

/** @param {'localStorage'|'sessionStorage'} area @param {string} key @param {string | null} value */
export function writeStored(area, key, value) {
  try {
    if (value === null) window[area].removeItem(key);
    else window[area].setItem(key, value);
    return true;
  } catch { return false; }
}

/** @param {string} key @param {(value: string | null) => void} changed */
export function watchSavedDraft(key, changed) {
  /** @param {StorageEvent} event */
  function onStorage(event) {
    if (event.key !== key && event.key !== null) return;
    try {
      if (event.storageArea === window.localStorage) changed(readStored('localStorage', key));
    } catch { /* Optional storage. */ }
  }
  window.addEventListener('storage', onStorage);
  return () => window.removeEventListener('storage', onStorage);
}

/** @typedef {{text: string | null, own: boolean}} Unfinished */

/**
 * Keep one unsaved edit for this tab. An earlier edit stays until it is recovered, so a buffer
 * neither clears nor overwrites text that it did not write or open.
 * @param {string} key
 */
export function createUnfinishedSlot(key) {
  let own = false;
  /** @returns {Unfinished} */
  const read = () => ({ text: readStored('sessionStorage', key), own });
  return {
    read,
    /** @param {string} raw */
    begin(raw) {
      own = read().text === raw;
      return read();
    },
    /** @param {string | null} raw Unsaved text, or null once the buffer is saved. */
    keep(raw) {
      const { text } = read();
      const available = own || (raw !== null && (text === null || text === raw));
      if (available && writeStored('sessionStorage', key, raw)) own = raw !== null;
      return read();
    },
  };
}

/** @param {Unfinished} unfinished @param {unknown} previous @returns {'unfinished'|'previous'|null} */
export function recoverySource(unfinished, previous) {
  if (unfinished.text !== null && (!unfinished.own || previous === null)) return 'unfinished';
  return previous === null ? null : 'previous';
}
