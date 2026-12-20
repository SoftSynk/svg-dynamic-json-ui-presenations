import {limits as htmlLimits} from '../frontend/interactive/components.mjs';
import {limits as jsonLimits} from '../rendering-engine/validate.mjs';

const has = (value, key) => Object.hasOwn(value, key);
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);

function fail(path, message) {
  throw new Error(path + ': ' + message);
}

function tuple(parts, mode, path) {
  const [type, content, extra] = parts;
  if (typeof type !== 'string' || parts.length < 2 || parts.length > 3)
    fail(path, 'Expected a tuple with a component type and its content.');
  const children = Array.isArray(content);
  if (mode === 'json') {
    if (children && (parts.length === 2 || object(extra))) return {type, children: content, props: extra ?? {}};
    if (parts.length === 2 && object(content)) return {type, props: content};
    fail(path, 'Expected [type, props] or [type, children, props?].');
  }
  if (parts.length === 3 && typeof extra !== 'string') fail(path, 'Expected a title string.');
  const title = parts.length === 3 ? {title: extra} : {};
  if (children) return {type, ...title, children: content};
  if (typeof content === 'string' && (type === 'text' || type === 'heading'))
    return {type, ...title, data: {text: content}};
  if (object(content)) return {type, ...title, data: content};
  fail(path, 'Expected [type, data, title?] or [type, children, title?].');
}

/**
 * Expand compact authoring input to a raw composition or v1.0 deck.
 * The caller validates the result against its canonical engine contract.
 * @param {unknown} input Authoring document decoded from JSON by the transport.
 * @returns {{mode: 'html' | 'json', document: object}}
 */
export function expand(input) {
  if (!object(input)) fail('$', 'Expected an authoring object.');
  const mode = has(input, 'mode') ? input.mode : has(input, 'version') ? 'json' : 'html';
  if (mode !== 'html' && mode !== 'json') fail('mode', 'Expected html or json.');
  const {mode: _mode, ...draft} = input;
  const {title, blocks} = draft;
  const json = mode === 'json';
  if (typeof title !== 'string') fail('title', 'Expected a string.');
  const limits = json ? jsonLimits : htmlLimits;
  const ids = new Set();
  const pending = [];
  let nodes = 0;

  function trackId(item, prefix) {
    if (!has(item, 'id')) pending.push({item, prefix});
    else if (typeof item.id === 'string') ids.add(item.id);
    return item;
  }

  function list(items, path, depth) {
    if (!Array.isArray(items) || items.length > limits.nodes) fail(path, 'Expected a component list within the authoring limits.');
    return items.map((item, index) => node(item, path + '[' + index + ']', depth));
  }

  function node(value, path, depth = 1) {
    if (++nodes > limits.nodes || depth > (json ? jsonLimits.nodeDepth : htmlLimits.depth))
      fail(path, 'Component budget exceeded.');
    const item = Array.isArray(value) ? tuple(value, mode, path) : value;
    if (!object(item)) fail(path, 'Expected a component object or tuple.');
    const result = trackId({...item}, json ? 'node' : 'block');
    if (has(result, 'children')) result.children = list(result.children, path + '.children', depth + 1);
    return result;
  }

  let document;
  if (!json) {
    if (Object.keys(draft).some(key => key !== 'title' && key !== 'blocks'))
      fail('$', 'HTML authoring accepts only title and blocks.');
    document = {title, blocks: list(blocks, 'blocks', 1)};
  } else {
    if (has(draft, 'blocks') && has(draft, 'slides')) fail('$', 'Choose either blocks or slides.');
    const {blocks: _, slides, ...deck} = draft;
    if (has(draft, 'blocks') && (!Array.isArray(blocks) || blocks.length === 0))
      fail('blocks', 'Expected at least one component.');
    const source = has(draft, 'blocks')
      ? [{root: blocks.length === 1 ? blocks[0] : {type: 'stack', props: {}, children: blocks}}]
      : slides;
    if (!Array.isArray(source) || !source.length || source.length > jsonLimits.nodes)
      fail('slides', 'Expected a slide list within the authoring limits.');
    document = {version: '1.0', ...deck, slides: source.map((slide, index) => {
      const path = 'slides[' + index + ']';
      if (!object(slide) || !has(slide, 'root')) fail(path, 'Expected a slide object with a root component.');
      const result = trackId({...slide}, 'slide');
      result.root = node(result.root, path + '.root');
      return result;
    })};
  }
  const sequences = new Map();
  for (const {item, prefix} of pending) {
    let sequence = sequences.get(prefix) ?? 0;
    do { item.id = prefix + '-' + ++sequence; } while (ids.has(item.id));
    ids.add(item.id);
    sequences.set(prefix, sequence);
  }
  return {mode, document};
}
