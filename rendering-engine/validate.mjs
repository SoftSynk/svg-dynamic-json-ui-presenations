import { schema, contracts, tokens } from './contract.generated.mjs';
import { rankRelationships } from './graph.mjs';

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
const diagramElementDefinition = schema.definitions.diagramElement;
const diagramElementSchemas = new Map(
  diagramElementDefinition.oneOf.map(item => [item.properties.type.const, item]),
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
  if (s === diagramElementDefinition && plain(v)) {
    const elementSchema = diagramElementSchemas.get(v.type);
    if (!elementSchema) fail(`${p}/type`, 'unknown diagram element');
    return validateValue(v, elementSchema, p);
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
/** @param {Iterable<string>} ids @param {Iterable<{source: string, target: string}>} edges @param {string} path */
function assertAcyclic(ids, edges, path) {
  const { error } = rankRelationships(ids, edges);
  if (error) fail(path, error);
}

const pathArity = { M: 2, L: 2, H: 1, V: 1, C: 6, S: 4, Q: 4, T: 2, A: 7, Z: 0 };
const pathWhitespace = /[ \t\r\n]*/y;
const pathNumber = /[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?/iy;

function validatePath(d, p) {
  let command = '', count = 0, cursor = 0;
  const skipWhitespace = () => {
    pathWhitespace.lastIndex = cursor;
    pathWhitespace.exec(d);
    cursor = pathWhitespace.lastIndex;
  };
  while (cursor < d.length) {
    skipWhitespace();
    if (cursor === d.length) break;
    const arity = pathArity[command];
    const operation = d[cursor].toUpperCase();
    if (own(pathArity, operation)) {
      if (arity && (!count || count % arity)) fail(p, 'incomplete SVG path command');
      command = operation;
      count = 0;
      cursor++;
    } else {
      if (!arity) fail(p, 'invalid SVG path arguments');
      if (d[cursor] === ',') {
        if (!count) fail(p, 'invalid SVG path arguments');
        cursor++;
        skipWhitespace();
      }
      const parameter = count % arity;
      if (command === 'A' && (parameter === 3 || parameter === 4)) {
        if (d[cursor] !== '0' && d[cursor] !== '1') fail(p, 'invalid SVG arc flag');
        cursor++;
      } else {
        pathNumber.lastIndex = cursor;
        const match = pathNumber.exec(d);
        if (!match) fail(p, 'invalid SVG path arguments');
        const number = Number(match[0]);
        if (!(Math.abs(number) <= 16384)) fail(p, 'path coordinate outside allowed range');
        if (command === 'A' && parameter < 2 && number < 0) fail(p, 'invalid SVG arc radius');
        cursor = pathNumber.lastIndex;
      }
      count++;
    }
  }
  const arity = pathArity[command];
  if (arity && (!count || count % arity)) fail(p, 'incomplete SVG path command');
}

function semantic(type, v, p, hasChildren) {
  if (type === 'app-screen') {
    if (v.wireframe) {
      if (hasChildren) fail(`${p}/children`, 'wireframe requires an empty children array');
      for (const key of Object.keys(v)) {
        if (!['wireframe', 'caption', 'note'].includes(key))
          fail(`${p}/props/${key}`, 'wireframe only supports caption and note');
      }
    }
    if (v.activeNav !== undefined && v.activeNav >= (v.navigation?.length ?? 0))
      fail(`${p}/props/activeNav`, 'index must refer to a navigation item');
  }
  if (type === 'record-list' && v.activeTab !== undefined && v.activeTab >= (v.tabs?.length ?? 0))
    fail(`${p}/props/activeTab`, 'index must refer to a tab');
  if (type === 'diagram') {
    const { width, height, fullBleed, elements, checks = [] } = v;
    const ids = unique(checks.map(check => check.id), p);
    if (ids.has('all')) fail(p, 'all is reserved for aggregate check state');
    if (checks.length && !fullBleed) fail(p, 'checks require a full-bleed diagram');
    for (const check of checks) {
      if (!check.label.trim()) fail(p, 'check label must be visible to assistive technology');
      if (check.x + check.width > width || check.y + check.height > height)
        fail(p, 'check bounds must be inside the diagram');
    }
    for (const [index, { when, type: shapeType, d }] of elements.entries()) {
      if (when && (!ids.size || (when.check !== 'all' && !ids.has(when.check))))
        fail(p, 'diagram element references an unknown check');
      if (shapeType === 'path') validatePath(d, `${p}/props/elements/${index}/d`);
    }
  }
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
    assertAcyclic(ids, v.edges, p);
  }
  if (type === 'tree') {
    const ids = unique(
      v.items.map((x) => x.id),
      p,
    );
    assertAcyclic(
      ids,
      v.items.filter((x) => x.parent !== null).map((x) => ({ source: x.parent, target: x.id })),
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
  /** @type {{ type: NormalizedNode['type'], props: NormalizedNode['props'], path: string, hasChildren: boolean }[]} */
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
    resolvedProps.push({ type: node.type, props, path, hasChildren: Boolean(node.children?.length) });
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
  for (const { type, props, path, hasChildren } of resolvedProps) {
    validateValue(props, contracts[type].propsSchema, `${path}/props`);
    if (type === 'diagram' && props.fullBleed && !/^\$\/slides\/\d+\/root$/u.test(path))
      fail(path, 'full-bleed diagram must be the slide root');
    semantic(type, props, path, hasChildren);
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
    doc = JSON.parse(raw.replace(/^\uFEFF/u, ''));
  } catch (e) {
    fail('$', `invalid JSON: ${e.message}`);
  }
  return normalize(doc);
}
