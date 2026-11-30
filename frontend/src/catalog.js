// @ts-check
import { createCatalog, referenceAssets } from '../../studio/catalog.mjs';
import { fetchJson, fetchText } from '../../playground/shared.mjs';
import { formatExample } from '../../playground/source.mjs';
import templates from '../../templates/registry.json';

const startupDocuments = import.meta.glob('../../examples/json/architecture.json', {
  eager: true,
  import: 'default',
});
const documentUrls = import.meta.glob(['../../examples/json/*.json', '!../../examples/json/architecture.json'], {
  eager: true,
  query: '?url',
  import: 'default',
});
const references = import.meta.glob(['../../examples/svg/*--840--light.svg', '!../../examples/svg/*-reference--*.svg'], {
  eager: true,
  query: '?url',
  import: 'default',
});
const screenshots = import.meta.glob('../../reference-assets/screenshots/*.png', {
  eager: true,
  query: '?url',
  import: 'default',
});

export const catalog = createCatalog(templates);

/** @param {string} id */
export async function exampleSource(id) {
  const entry = catalog.get(id);
  if (!entry) throw new Error(`Unknown example "${id}"`);
  const path = `../../${entry.source}`;
  if (path in startupDocuments) return formatExample(startupDocuments[path]);
  const url = documentUrls[path];
  if (typeof url !== 'string') throw new Error(`Source is missing for "${entry.title}"`);
  return entry.category === 'reference' ? fetchText(url) : formatExample(await fetchJson(url));
}

/** @param {string} search */
export async function initialExample(search) {
  const query = new URLSearchParams(search);
  const entry = templates.find(item => item.id === query.get('example')) ?? catalog.defaultEntry;
  const slide = Number(query.get('slide'));
  const slideIndex = Number.isInteger(slide) && slide > 0 && slide <= entry.slides ? slide - 1 : 0;
  try {
    return { entry, slideIndex, raw: await exampleSource(entry.id), error: '' };
  } catch (error) {
    return {
      entry: catalog.defaultEntry, slideIndex: 0, raw: await exampleSource(catalog.defaultEntry.id),
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

/** @param {string} id @param {number} slideIndex */
export function referenceFor(id, slideIndex) {
  const assets = referenceAssets(catalog.get(id), slideIndex);
  if (!assets) return undefined;
  const url = assets.screenshot ? screenshots[`../../${assets.screenshot}`] : references[`../../${assets.svg}`];
  return typeof url === 'string' ? { url, screenshot: Boolean(assets.screenshot) } : undefined;
}
