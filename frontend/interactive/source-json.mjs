// Shared by Studio, the browser parser and the agent transports.
export const maxSourceBytes = 1_000_000;
export const maxStateBytes = 16_384;
const encoder = new TextEncoder();

/** @param {string} text */
export function byteLength(text) {
  return encoder.encode(text).length;
}

/** JSON.parse reviver. Reject reserved keys and values that JSON.stringify would silently change. */
export function checkedJsonMember(key, value) {
  if (['__proto__','constructor','prototype'].includes(key) || typeof value === 'number' && !Number.isFinite(value)) {
    throw new Error('Unsupported key or nonfinite value.');
  }
  return value;
}
