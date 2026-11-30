// @ts-check
import { limits } from '../rendering-engine/index.mjs';

const jsonToken = /"(?:\\[\s\S]|[^"\\])*"|[{}\[\],:]|[^{}\[\],:\s"]+/g;
const sizeError = 'JSON exceeds 256 KiB';
/** @param {string} value */
const isOpen = value => value === '{' || value === '[';
/** @param {string} value */
const isClose = value => value === '}' || value === ']';

/** @param {string} raw */
function checkSize(raw) {
  if (raw.length > limits.bytes || new TextEncoder().encode(raw).length > limits.bytes) {
    throw new Error(sizeError);
  }
  return raw;
}

/** @param {string} raw */
function readSource(raw) {
  checkSize(raw);
  const data = JSON.parse(raw);
  const tokens = Array.from(raw.matchAll(jsonToken), match => ({ value: match[0], start: match.index }));
  return { data, tokens };
}

/**
 * Indent valid JSON while retaining key order, repeated keys and literal spellings.
 * @param {string} raw
 * @returns {string}
 */
export function formatJson(raw) {
  JSON.parse(checkSize(raw));
  const output = [];
  let previous = '';
  let depth = 0;
  let length = 0;
  for (const [value] of raw.matchAll(jsonToken)) {
    const closing = isClose(value);
    if (closing) depth -= 1;
    const needsLineBreak = closing ? !isOpen(previous) : isOpen(previous) || previous === ',';
    const separator = needsLineBreak ? '\n' + '  '.repeat(depth) : previous === ':' ? ' ' : '';
    length += separator.length + value.length;
    // Code units are a lower bound on UTF-8 bytes. Stop before accumulating
    // enough expanded indentation to exceed the document budget.
    if (length > limits.bytes) throw new Error(sizeError);
    output.push(separator + value);
    if (isOpen(value)) {
      depth += 1;
      if (depth > limits.depth + 1) throw new Error('JSON nesting exceeds the formatting limit');
    }
    previous = value;
  }
  return checkSize(output.join(''));
}

/** @typedef {ReturnType<typeof readSource>['tokens']} Tokens */
/** @param {Tokens} tokens @param {number} objectStart @param {string} key */
function findProperty(tokens, objectStart, key) {
  let index = objectStart + 1;
  let match;
  let insertion = tokens[objectStart].start + 1;
  let empty = true;
  while (tokens[index].value !== '}') {
    empty = false;
    const name = JSON.parse(tokens[index].value);
    const start = index + 2;
    let end = start;
    if (isOpen(tokens[start].value)) {
      let depth = 1;
      while (depth !== 0) {
        const value = tokens[++end].value;
        if (isOpen(value)) depth += 1;
        else if (isClose(value)) depth -= 1;
      }
    }
    insertion = tokens[end].start + tokens[end].value.length;
    // JSON.parse uses the final occurrence when an object repeats a key.
    if (name === key) match = { start, end };
    index = tokens[end + 1].value === ',' ? end + 2 : end + 1;
  }
  return { match, insertion, empty };
}

/** @param {string} raw @param {Tokens} tokens @param {number} objectStart @param {string} key @param {string} value @param {number} indent */
function writeProperty(raw, tokens, objectStart, key, value, indent) {
  const { match, insertion, empty } = findProperty(tokens, objectStart, key);
  if (match) {
    return checkSize(raw.slice(0, tokens[match.start].start)
      + value
      + raw.slice(tokens[match.end].start + tokens[match.end].value.length));
  }
  const multiline = raw.includes('\n');
  const prefix = multiline ? '\n' + '  '.repeat(indent) : empty ? '' : ' ';
  const suffix = multiline && empty ? '\n' + '  '.repeat(indent - 1) : '';
  const member = JSON.stringify(key) + ': ' + value;
  return checkSize(raw.slice(0, insertion) + (empty ? '' : ',') + prefix + member + suffix + raw.slice(insertion));
}

/**
 * Edit only the selected theme override, keeping other JSON content verbatim.
 * @param {string} raw
 * @param {string} key
 * @param {string} value
 * @returns {string}
 */
export function setThemeToken(raw, key, value) {
  const { data, tokens } = readSource(raw);
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new Error('Theme token overrides require a JSON document object.');
  }
  const { match } = findProperty(tokens, 0, 'tokens');
  if (!match) return writeProperty(raw, tokens, 0, 'tokens', JSON.stringify({ [key]: value }), 1);
  if (tokens[match.start].value !== '{') throw new Error('Theme token overrides must be an object.');
  return writeProperty(raw, tokens, match.start, key, JSON.stringify(value), 2);
}
