import { parseFragment } from 'parse5';
import { entryFor } from './catalog.mjs';
import {volumeProgram} from './inline.mjs';
import { componentData, validateComponent } from './components.mjs';
import * as composition from './composition/samples.mjs';

export const maxSourceBytes = 1_000_000;
export const maxStateBytes = 16_384;
const encoder = new TextEncoder();

export function escapeText(value) {
  return String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
}

export function safeJSON(value, pretty = false) {
  return JSON.stringify(value, null, pretty ? 2 : undefined).replaceAll('<', '\\u003c');
}

/** Disallow dangerous object keys and numbers outside the finite JSON range. */
export function checkedJsonMember(key, value) {
  if (['__proto__','constructor','prototype'].includes(key) || typeof value === 'number' && !Number.isFinite(value)) {
    throw new Error('Unsupported key or nonfinite value.');
  }
  return value;
}

export function byteLength(text) {
  return encoder.encode(text).length;
}

export function checkedState(state) {
  if (!state || typeof state !== 'object' || Array.isArray(state) || byteLength(JSON.stringify(state)) >= maxStateBytes) return {};
  return state;
}

export function example(id) {
  const { group, title } = entryFor(id);
  if (group !== 'composition') return { id, title, data: componentData(id) };
  if (!Object.hasOwn(composition.samples, id)) throw new Error('Missing starter for ' + id);
  return { id, title, data: structuredClone(composition.samples[id]) };
}

export function sourceFor(doc) {
  return [
    '<section id="viz-' + doc.id + '" data-template="' + doc.id + '" data-version="1">',
    '  <h2>' + escapeText(doc.title) + '</h2>',
    '  <script type="application/json">',
    safeJSON(doc.data, true),
    '  </script>',
    '</section>', '',
  ].join('\n');
}

export function validateDoc(doc) {
  const { group } = entryFor(doc.id);
  if (!doc.title?.trim() || doc.title.length > 160) throw new Error('Use a title of 1–160 characters.');
  if (!doc.data || typeof doc.data !== 'object' || Array.isArray(doc.data)) throw new Error('Expected a data object.');
  if (group === 'composition') composition.validate(doc.id, doc.data);
  else validateComponent(doc.id, doc.data);
  return doc;
}

function fail(node, message) {
  throw new Error('Line ' + (node?.sourceCodeLocation?.startLine ?? 1) + ' · ' + message);
}

function elements(node) {
  return node.childNodes.filter(child => child.nodeName !== '#text' || child.value.trim());
}

function readText(node, name) {
  if (node?.tagName !== name || !node.sourceCodeLocation?.endTag || node.childNodes.length !== 1 || node.childNodes[0].nodeName !== '#text') {
    fail(node, 'Expected plain text inside <' + name + '>.');
  }
  return node.childNodes[0].value;
}

/** Parse inert text into a narrow data contract, never a DOM or executable source. */
export function parseHtml(raw) {
  if (byteLength(raw) > maxSourceBytes) throw new Error('HTML input exceeds 1,000,000 UTF-8 bytes.');
  const suffix=volumeProgram+'\n</section>\n';
  if (raw.endsWith(suffix)) {
    const doc=parseHtml(raw.slice(0,-suffix.length)+'</section>\n');
    if(doc.id!=='request-volume') throw new Error('This program requires request-volume version 1.');
    return doc;
  }
  if (/<!doctype\b|<\/?(?:body|head|html)\b/i.test(raw)) throw new Error('Import an editable section fragment instead of a playback document.');
  const errors = [];
  const tree = parseFragment(raw.replace(/^\uFEFF/, ''), { sourceCodeLocationInfo:true, onParseError: e => errors.push(e) });
  if (errors.length) throw new Error('Line ' + errors[0].startLine + ' · ' + errors[0].code);
  const [root, extra] = elements(tree);
  if (root?.tagName !== 'section' || extra || !root.sourceCodeLocation?.endTag) fail(extra || root,'Use one complete template section.');
  const attrs = Object.fromEntries(root.attrs.map(attr => [attr.name, attr.value]));
  const id = attrs['data-template'];
  if (attrs.id !== 'viz-' + id || attrs['data-version'] !== '1' || root.attrs.length !== 3) {
    fail(root, 'Unknown template, version or section attribute. Use the original starter header.');
  }
  const [heading, payload, unsupported] = elements(root);
  if (unsupported || heading?.attrs?.length || payload?.attrs?.length !== 1 || payload.attrs[0].name !== 'type'
      || payload.attrs[0].value !== 'application/json') {
    fail(unsupported || payload, 'Only a title and embedded JSON are supported. Keep custom code in reviewed modules.');
  }
  const title = readText(heading,'h2');
  const json = readText(payload,'script');
  let data;
  try {
    data = JSON.parse(json, checkedJsonMember);
  } catch (error) { fail(payload, error.message); }
  try { return validateDoc({ id, title, data }); }
  catch (error) { fail(payload, error.message); }
}
