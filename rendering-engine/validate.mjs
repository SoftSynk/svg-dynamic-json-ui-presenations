import { schema, contracts, tokens } from './contract.generated.mjs';

/** @typedef {'light' | 'dark'} Theme */
/** @typedef {'auto' | '16:9' | '4:3' | '1:1'} Aspect */
/** @typedef {Partial<Omit<typeof tokens.light, 'chart'>>} ThemeOverrides */
/**
 * @typedef {object} NormalizedNode
 * @property {string} id
 * @property {keyof typeof contracts} type
 * @property {Record<string, unknown>} props Validated against the registered component schema.
 * @property {NormalizedNode[]} [children]
 */
/**
 * @typedef {object} NormalizedSlide
 * @property {string} id
 * @property {string} [title]
 * @property {string} [subtitle]
 * @property {Aspect} aspect
 * @property {NormalizedNode} root
 */
/**
 * @typedef {object} NormalizedPresentation
 * @property {'1.0'} version
 * @property {string} title
 * @property {Theme} theme
 * @property {ThemeOverrides} tokens
 * @property {NormalizedSlide[]} slides
 */
/** @typedef {Omit<NormalizedNode, 'children'> & {bind?: Record<string, string>, children?: RawNode[]}} RawNode */
/** @typedef {Omit<NormalizedSlide, 'aspect' | 'root'> & {aspect?: Aspect, root: RawNode}} RawSlide */
/** @typedef {Omit<NormalizedPresentation, 'theme' | 'tokens' | 'slides'> & {theme?: Theme, tokens?: ThemeOverrides, slides: RawSlide[], data?: Record<string, unknown>}} RawPresentation */

export const limits = Object.freeze({
  bytes: 262144,
  depth: 40,
  entries: 20000,
  nodes: 200,
  nodeDepth: 10,
  maxHeight: 24000,
  maxText: 60000,
});
const own = (o, k) => Object.hasOwn(o, k);
const plain = (o) => o !== null && typeof o === 'object' && !Array.isArray(o);
const blocked = new Set(['__proto__', 'prototype', 'constructor']);
const arrayIndex = /^(0|[1-9][0-9]*)$/u;
const nodeDefinition = schema.definitions.node;
const nodeSchemas = new Map(
  nodeDefinition.oneOf.map((item) => [item.properties.type.const, item]),
);
export class InputError extends Error {
  /** @param {string} path @param {string} message */
  constructor(path, message) {
    super(`${path}: ${message}`);
    this.name = 'InputError';
    this.path = path;
  }
}
/** @param {string} path @param {string} message @returns {never} */
function fail(path, message) {
  throw new InputError(path, message);
}
function assertUnicode(s, path) {
  for (const c of s) {
    const cp = c.codePointAt(0);
    if (
      (cp < 32 && ![9, 10, 13].includes(cp)) ||
      cp === 0xfffe ||
      cp === 0xffff ||
      (cp >= 0xd800 && cp <= 0xdfff)
    )
      fail(path, 'XML-incompatible character');
  }
}
function hasIntrinsicPrototype(prototype, intrinsic) {
  if (prototype === intrinsic.prototype) return true;
  if (!prototype) return false;
  const constructor = Object.getOwnPropertyDescriptor(
    prototype,
    'constructor',
  )?.value;
  // Native prototypes from another realm have different identities but own their native constructors.
  return (
    typeof constructor === 'function' &&
    Object.getOwnPropertyDescriptor(constructor, 'prototype')?.value ===
      prototype &&
    Function.prototype.toString.call(constructor) ===
      Function.prototype.toString.call(intrinsic)
  );
}
/** @param {unknown} doc */
export function preflight(doc) {
  let count = 0;
  let characters = 0;
  let keyCharacters = 0;
  const queue = [{ value: doc, depth: 0, path: '$' }];
  while (queue.length) {
    const { value, depth, path } = queue.pop();
    if (++count > limits.entries || depth > limits.depth)
      fail(path, 'resource limit exceeded');
    if (typeof value === 'string') {
      characters += value.length;
      if (characters > limits.maxText) fail(path, 'text budget exceeded');
      assertUnicode(value, path);
    } else if (typeof value === 'number') {
      if (!Number.isFinite(value)) fail(path, 'non-finite number');
    } else if (value && typeof value === 'object') {
      const array = Array.isArray(value);
      const remaining = limits.entries - count - queue.length;
      if (array && value.length > remaining)
        fail(path, 'resource limit exceeded');
      const prototype = Object.getPrototypeOf(value);
      if (
        array
          ? !hasIntrinsicPrototype(prototype, Array)
          : prototype !== null && !hasIntrinsicPrototype(prototype, Object)
      )
        fail(path, 'non-JSON object');
      const keys = Reflect.ownKeys(value);
      if (array && keys.length - 1 !== value.length)
        fail(path, 'expected a dense JSON array');
      if (keys.length - Number(array) > remaining)
        fail(path, 'resource limit exceeded');
      for (const key of keys) {
        if (array && key === 'length') continue;
        if (typeof key !== 'string') fail(path, 'non-JSON key');
        if (blocked.has(key)) fail(path, 'reserved key');
        if (array && (!arrayIndex.test(key) || Number(key) >= value.length))
          fail(path, 'expected a dense JSON array');
        keyCharacters += key.length;
        if (keyCharacters > limits.bytes)
          fail(path, 'key text budget exceeded');
        const childPath = `${path}/${key}`;
        assertUnicode(key, childPath);
        const property = Object.getOwnPropertyDescriptor(value, key);
        if (!property?.enumerable || !own(property, 'value'))
          fail(childPath, 'expected an enumerable JSON value');
        queue.push({
          value: property.value,
          depth: depth + 1,
          path: childPath,
        });
      }
    } else if (value !== null && typeof value !== 'boolean') {
      fail(path, 'non-JSON value');
    }
  }
}
// Strict interpreter for the intentionally small Draft-07 subset used by the checked-in schema.
// Unknown schema keywords are rejected by the contract audit. No runtime eval or code generation.
export function validateValue(v, s, p = '$') {
  if (s.$ref) {
    let target = schema;
    for (const k of s.$ref.slice(2).split('/')) target = target[k];
    return validateValue(v, target, p);
  }
  if (s === nodeDefinition && plain(v)) {
    if (!own(v, 'type')) fail(`${p}/type`, 'required');
    const nodeSchema = nodeSchemas.get(v.type);
    if (!nodeSchema) fail(`${p}/type`, 'unknown component type');
    return validateValue(v, nodeSchema, p);
  }
  if (s.oneOf || s.anyOf) {
    const choices = s.oneOf || s.anyOf;
    let successes = 0,
      first;
    for (const c of choices) {
      try {
        validateValue(v, c, p);
        successes++;
      } catch (e) {
        if (!(e instanceof InputError)) throw e;
        first ??= e;
      }
    }
    if (!successes) throw first ?? new InputError(p, 'no matching schema');
    if (s.oneOf && successes !== 1) fail(p, 'matches multiple alternatives');
  }
  if (s.not) {
    let ok = true;
    try {
      validateValue(v, s.not, p);
    } catch (e) {
      if (!(e instanceof InputError)) throw e;
      ok = false;
    }
    if (ok) fail(p, 'forbidden value');
  }
  if (own(s, 'const') && v !== s.const)
    fail(p, `expected ${JSON.stringify(s.const)}`);
  if (s.enum && !s.enum.includes(v))
    fail(p, `expected one of ${s.enum.join(', ')}`);
  if (s.type) {
    const types = Array.isArray(s.type) ? s.type : [s.type];
    const match = (t) =>
      t === 'null'
        ? v === null
        : t === 'object'
          ? plain(v)
          : t === 'array'
            ? Array.isArray(v)
            : t === 'integer'
              ? Number.isInteger(v)
              : typeof v === t;
    if (!types.some(match)) fail(p, `expected ${types.join(' or ')}`);
  }
  if (typeof v === 'string') {
    if (s.maxLength !== undefined && [...v].length > s.maxLength)
      fail(p, 'string too long');
    if (s.pattern && !new RegExp(s.pattern, 'u').test(v))
      fail(p, 'invalid format');
  }
  if (typeof v === 'number') {
    if (
      (s.minimum !== undefined && v < s.minimum) ||
      (s.maximum !== undefined && v > s.maximum)
    )
      fail(p, 'number outside allowed range');
  }
  if (Array.isArray(v)) {
    if (v.length < (s.minItems ?? 0) || v.length > (s.maxItems ?? Infinity))
      fail(p, 'array length outside limits');
    if (s.items) {
      for (let i = 0; i < v.length; i++)
        validateValue(v[i], s.items, `${p}/${i}`);
    }
  }
  if (plain(v)) {
    if (Object.keys(v).length > (s.maxProperties ?? Infinity))
      fail(p, 'too many properties');
    for (const k of s.required || [])
      if (!own(v, k)) fail(`${p}/${k}`, 'required');
    for (const [k, x] of Object.entries(v)) {
      if (s.propertyNames) validateValue(k, s.propertyNames, `${p}/${k}`);
      const child =
        s.properties && own(s.properties, k) ? s.properties[k] : null;
      if (child) validateValue(x, child, `${p}/${k}`);
      else if (s.additionalProperties === false)
        fail(`${p}/${k}`, 'unknown property');
      else if (plain(s.additionalProperties))
        validateValue(x, s.additionalProperties, `${p}/${k}`);
    }
  }
}
function pointer(data, path, p) {
  let v = data;
  for (const key of path
    .slice(1)
    .split('/')
    .map((x) => x.replace(/~1/g, '/').replace(/~0/g, '~'))) {
    if (
      blocked.has(key) ||
      !v ||
      typeof v !== 'object' ||
      (Array.isArray(v) && !arrayIndex.test(key)) ||
      !own(v, key)
    )
      fail(p, `binding not found: ${path}`);
    v = v[key];
  }
  return v;
}
function unique(items, p) {
  const set = new Set();
  for (const x of items) {
    if (set.has(x)) fail(p, `duplicate id/key ${x}`);
    set.add(x);
  }
  return set;
}
function acyclic(ids, edges, p) {
  const indegree = new Map([...ids].map((id) => [id, 0]));
  const adjacency = new Map([...ids].map((id) => [id, []]));
  for (const [a, b] of edges) {
    if (!ids.has(a) || !ids.has(b)) fail(p, 'missing relationship endpoint');
    indegree.set(b, indegree.get(b) + 1);
    adjacency.get(a).push(b);
  }
  const q = [...ids].filter((id) => indegree.get(id) === 0);
  let visited = 0;
  while (q.length) {
    const id = q.shift();
    visited++;
    for (const x of adjacency.get(id)) {
      indegree.set(x, indegree.get(x) - 1);
      if (indegree.get(x) === 0) q.push(x);
    }
  }
  if (visited !== ids.size) fail(p, 'cycle detected');
}
function semantic(type, v, p) {
  if (type === 'table' && v.rows.some((r) => r.length !== v.columns.length))
    fail(p, 'table cells must match column count');
  if (type === 'chart') {
    const keys = unique(
      v.series.map((x) => x.key),
      p,
    );
    for (const point of v.data) {
      if (
        Object.keys(point.values).length !== keys.size ||
        [...keys].some((k) => !own(point.values, k))
      )
        fail(p, 'chart data must match series');
    }
    if (
      v.kind === 'pie' &&
      (keys.size !== 1 ||
        v.data.length > 6 ||
        v.data.some((d) => d.values[v.series[0].key] < 0) ||
        v.data.reduce((a, d) => a + d.values[v.series[0].key], 0) <= 0)
    )
      fail(
        p,
        'pie requires one nonnegative series, 1–6 categories and positive total',
      );
  }
  if (type === 'flow') {
    const ids = unique(
      v.nodes.map((x) => x.id),
      p,
    );
    unique(
      v.edges.map((x) => x.source + '→' + x.target),
      p,
    );
    acyclic(
      ids,
      v.edges.map((x) => [x.source, x.target]),
      p,
    );
  }
  if (type === 'tree') {
    const ids = unique(
      v.items.map((x) => x.id),
      p,
    );
    acyclic(
      ids,
      v.items.filter((x) => x.parent !== null).map((x) => [x.parent, x.id]),
      p,
    );
  }
}
function channel(n) {
  const s = n / 255;
  return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
}
function lum(hex) {
  return [1, 3, 5]
    .map((i) => channel(parseInt(hex.slice(i, i + 2), 16)))
    .reduce((a, x, i) => a + x * [0.2126, 0.7152, 0.0722][i], 0);
}
export function contrast(a, b) {
  const x = lum(a),
    y = lum(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}
/**
 * @param {{ theme?: Theme, tokens?: ThemeOverrides }} doc
 * @param {Theme} [override]
 */
export function resolveTheme(doc, override) {
  if (override !== undefined && !['light', 'dark'].includes(override))
    fail('$theme', 'invalid theme');
  const c = { ...tokens[override || doc.theme || 'light'], ...doc.tokens };
  for (const k of ['text', 'muted', 'success', 'warning', 'danger', 'info'])
    for (const bg of ['canvas', 'surface'])
      if (contrast(c[k], c[bg]) < 4.5)
        fail('$/tokens', `${k} / ${bg} contrast below 4.5:1`);
  return c;
}
/**
 * Validate an ordinary JSON value and apply the registered defaults and bindings.
 * @param {unknown} input
 * @returns {NormalizedPresentation}
 */
export function normalize(input) {
  preflight(input);
  validateValue(input, schema);
  const doc = /** @type {RawPresentation} */ (structuredClone(input));
  resolveTheme(doc);
  unique(
    doc.slides.map((x) => x.id),
    '$/slides',
  );
  let count = 0;
  const ids = new Set();
  const bindings = [];
  /** @type {{ type: NormalizedNode['type'], props: NormalizedNode['props'], path: string }[]} */
  const resolvedProps = [];
  /**
   * @param {RawNode} node
   * @param {number} depth
   * @param {string} path
   * @returns {NormalizedNode}
   */
  function visit(node, depth, path) {
    if (++count > limits.nodes || depth > limits.nodeDepth)
      fail(path, 'component budget exceeded');
    if (ids.has(node.id)) fail(path, 'duplicate component ID');
    ids.add(node.id);
    const contract = contracts[node.type];
    const props = { ...contract.defaults, ...node.props };
    for (const [key, ref] of Object.entries(node.bind || {})) {
      props[key] = pointer(doc.data || {}, ref, path);
      if (props[key] && typeof props[key] === 'object')
        bindings.push({ props, key });
    }
    resolvedProps.push({ type: node.type, props, path });
    return {
      id: node.id,
      type: node.type,
      props,
      ...(contract.children
        ? {
            children: (node.children ?? []).map((child, i) =>
              visit(child, depth + 1, `${path}/children/${i}`),
            ),
          }
        : {}),
    };
  }
  /** @type {NormalizedPresentation} */
  const normalized = {
    version: doc.version,
    title: doc.title,
    theme: doc.theme || 'light',
    tokens: doc.tokens || {},
    slides: doc.slides.map((slide, i) => ({
      ...slide,
      aspect: slide.aspect || 'auto',
      root: visit(slide.root, 1, `$/slides/${i}/root`),
    })),
  };
  // Bound repeated references before validating or independently copying their values.
  preflight(normalized);
  for (const { type, props, path } of resolvedProps) {
    validateValue(props, contracts[type].propsSchema, `${path}/props`);
    semantic(type, props, path);
  }
  for (const { props, key } of bindings)
    props[key] = structuredClone(props[key]);
  return normalized;
}
/** @param {unknown} raw @returns {NormalizedPresentation} */
export function parsePresentation(raw) {
  if (typeof raw !== 'string') fail('$', 'expected JSON text');
  if (
    raw.length > limits.bytes ||
    new TextEncoder().encode(raw).length > limits.bytes
  )
    fail('$', 'payload too large');
  let doc;
  try {
    doc = JSON.parse(raw);
  } catch (e) {
    fail('$', `invalid JSON: ${e.message}`);
  }
  return normalize(doc);
}
