import { progressInputSchema, progressStatuses } from './progress-contract.mjs';
import { schema } from './vendor/rendering-engine/contract.generated.mjs';

const statusOrder = Object.keys(progressStatuses);
const itemSchema = progressInputSchema.properties.items.items;
const stack = (id, children) => ({ id, type: 'stack', props: { gap: 'compact' }, children });

/**
 * Validate the compact progress input and compose one canonical slide.
 * The caller runs the engine's validator on the returned document.
 * @param {unknown} input
 */
export function composeProgress(input) {
  const summary = readRecord(input, progressInputSchema, '$');
  const itemPath = '$/items';
  const { minItems, maxItems } = progressInputSchema.properties.items;
  if (!Array.isArray(summary.items) || summary.items.length < minItems || summary.items.length > maxItems) {
    throw new Error(`${itemPath}: include ${minItems} to ${maxItems} work items.`);
  }
  const items = summary.items.map((rawItem, index) => {
    const location = `${itemPath}/${index}`;
    const item = readRecord(rawItem, itemSchema, location);
    if (item.status === 'done' && !item.evidence) {
      throw new Error(`${location}/evidence: include an observed result or source for done, or use unverified.`);
    }
    return item;
  });
  items.sort((a, b) => statusOrder.indexOf(a.status) - statusOrder.indexOf(b.status));

  const outcomes = items.map(item => {
    const { label, tone } = progressStatuses[item.status];
    const description = [item.detail, item.evidence && `Evidence · ${item.evidence}`].filter(Boolean).join('\n');
    return { title: `${label} · ${item.label}`, tone, ...(description && { description }) };
  });

  const children = [{ id: 'takeaway', type: 'text', props: { text: summary.summary } }];
  if (summary.next) {
    children.push({
      id: 'next-action', type: 'callout',
      props: { text: `Next action · ${summary.next}` },
    });
  }
  children.push({ id: 'outcomes', type: 'list', props: { items: outcomes } });

  return {
    version: schema.properties.version.const,
    title: summary.title,
    slides: [{ id: 'progress', root: stack('work-progress', children) }],
  };
}

/** Reduce an oversized session cover to its requested action and highest-priority outcome. */
export function compactProgressCover(doc) {
  const [slide] = doc.slides;
  if (doc.slides.length !== 1 || slide.id !== 'progress' || slide.title || slide.subtitle || slide.aspect !== 'auto') return;
  const { root } = slide;
  if (root.id !== 'work-progress' || root.type !== 'stack' || root.props.gap !== 'compact') return;
  const nodes = root.children;
  if (nodes.length !== 2 && nodes.length !== 3) return;
  const takeaway = nodes[0];
  const outcomes = nodes.at(-1);
  if (takeaway.id !== 'takeaway' || takeaway.type !== 'text' || outcomes.id !== 'outcomes' || outcomes.type !== 'list' || outcomes.props.ordered) return;
  const items = outcomes.props.items;
  const statuses = Object.values(progressStatuses);
  if (items.length > progressInputSchema.properties.items.maxItems || !items.every(item =>
    typeof item === 'object' && statuses.some(({ label, tone }) => item.tone === tone && item.title.startsWith(`${label} · `)),
  )) return;
  const action = nodes.length === 3 ? nodes[1] : undefined;
  if (action && (action.id !== 'next-action' || action.type !== 'callout' || action.props.title || !action.props.text.startsWith('Next action · '))) return;
  const children = [
    ...(action ? [{ id: action.id, type: action.type, props: action.props }] : []),
    { id: 'outcomes', type: 'list', props: { items: [items[0]] } },
    {
      id: 'full-report', type: 'text',
      props: { variant: 'caption', text: items.length === 1 ? 'Open presentation for the full report.' : `Showing 1 of ${items.length} outcomes. Open presentation for the full report.` },
    },
  ];
  return {
    version: doc.version, title: doc.title, theme: doc.theme, tokens: doc.tokens,
    slides: [{ id: 'cover', root: stack('work-progress', children) }],
  };
}

function readRecord(value, schema, location) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error(`${location}: expected an object.`);
  }
  for (const key of Object.keys(value)) {
    if (!Object.hasOwn(schema.properties, key)) {
      throw new Error(`${location}: contains an unsupported field. Allowed fields are ${Object.keys(schema.properties).join(', ')}.`);
    }
  }
  const output = {};
  for (const [key, rule] of Object.entries(schema.properties)) {
    const field = `${location}/${key}`;
    if (!Object.hasOwn(value, key)) {
      if (schema.required.includes(key)) throw new Error(`${field}: required.`);
      continue;
    }
    if (rule.type === 'array') {
      output[key] = value[key];
      continue;
    }
    const raw = value[key];
    if (rule.enum) {
      if (!rule.enum.includes(raw)) throw new Error(`${field}: expected ${rule.enum.join(', ')}.`);
      output[key] = raw;
      continue;
    }
    if (typeof raw !== 'string' || !raw.trim() || [...raw].length > rule.maxLength) {
      throw new Error(`${field}: enter 1 to ${rule.maxLength} characters.`);
    }
    output[key] = raw.trim().replace(/[\t\r\n ]+/gu, ' ');
  }
  return output;
}
