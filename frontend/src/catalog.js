// @ts-check
import { contracts } from '../../rendering-engine/contract.generated.mjs';
import templates from '../../templates/registry.json';

/** @typedef {(typeof templates)[number]} CatalogEntry */

const documents = import.meta.glob('../../examples/json/*.json', { eager: true, import: 'default' });
const references = import.meta.glob('../../examples/svg/*--840--light.svg', {
  eager: true,
  query: '?url',
  import: 'default',
});

/** @type {CatalogEntry[]} */
export const components = Object.keys(contracts).map(type => ({
  id: `component-${type}`,
  title: type,
  source: `examples/json/component-${type}.json`,
  reference: `examples/svg/component-${type}--s1--840--light.svg`,
  category: 'component',
  slides: 1,
}));

export { templates };

const entries = new Map([...templates, ...components].map(entry => [entry.id, entry]));

/** @param {string} id */
export function exampleSource(id) {
  const entry = entries.get(id);
  if (!entry) throw new Error(`Unknown example "${id}"`);
  return JSON.stringify(documents[`../../${entry.source}`], null, 2);
}

/** @param {string} id @param {number} slideIndex */
export function referenceFor(id, slideIndex) {
  const entry = entries.get(id);
  if (!entry || slideIndex >= entry.slides) return undefined;
  const path = entry.reference.replace('--s1--', `--s${slideIndex + 1}--`);
  const url = references[`../../${path}`];
  return typeof url === 'string' ? url : undefined;
}
