// @ts-check
import { contracts } from '../rendering-engine/contract.generated.mjs';

/** @typedef {{id: string, title: string, category: string, source: string, reference: string, slides: number}} CatalogEntry */

/** @param {CatalogEntry[]} templates */
export function createCatalog(templates) {
  const components = Object.keys(contracts).map(type => ({
    id: `component-${type}`,
    title: type,
    category: 'component',
    source: `examples/json/component-${type}.json`,
    reference: `examples/svg/component-${type}--s1--840--light.svg`,
    slides: 1,
  }));
  const entries = [...templates, ...components];
  const byId = new Map(entries.map(entry => [entry.id, entry]));
  return {
    entries,
    defaultEntry: templates[0],
    groups: [
      { label: 'Screenshot examples', items: templates.filter(entry => entry.category === 'reference') },
      { label: 'Presentations', items: templates.filter(entry => entry.category !== 'reference') },
      { label: 'Components', items: components },
    ],
    get: (/** @type {string} */ id) => byId.get(id),
  };
}

/** @param {CatalogEntry | undefined} entry @param {number} slideIndex */
export function referenceAssets(entry, slideIndex) {
  if (!entry || !Number.isInteger(slideIndex) || slideIndex < 0 || slideIndex >= entry.slides) return undefined;
  const slide = slideIndex + 1;
  return {
    svg: entry.reference.replace('--s1--', `--s${slide}--`),
    screenshot: entry.category === 'reference' ? `reference-assets/screenshots/${entry.id}--s${slide}.png` : undefined,
  };
}
