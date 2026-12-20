// @ts-check
import { contracts } from '../../rendering-engine/contract.generated.mjs';
import { catalog } from './catalog.js';
import { htmlEntries } from '../interactive/catalog.mjs';
import { visualizeAliases } from '../interactive/visualize.mjs';

/** @typedef {'json'|'html'} Mode */
/** @typedef {'templates'|'components'} Collection */
/** @typedef {{
 *  id: string, type: string, mode: Mode, collection: Collection, title: string, family: string,
 *  description: string, thumbnail: string, standalone: boolean, transfer?: string | null
 * }} LibraryEntry */

const purposes = new Map(Object.entries(contracts).map(([type, contract]) => [type, contract.purpose]));
const byCompanion = new Map(htmlEntries.flatMap(entry => entry.companion ? [[entry.companion, entry]] : []));

const presentationFamilies = {
  Content: ['badge', 'callout', 'card', 'code', 'hero', 'icon', 'list', 'markdown', 'text'],
  'Data display': ['chart', 'metric', 'progress', 'record-list', 'table'],
  'Maps and diagrams': ['arrow', 'connector', 'diagram', 'flow', 'timeline', 'tree'],
  'Product design': ['app-screen', 'comparison'],
  Layout: ['divider', 'grid', 'row', 'section', 'stack'],
};

/** @param {string} type */
function presentationFamily(type) {
  return Object.entries(presentationFamilies).find(([, members]) => members.includes(type))?.[0] ?? 'Presentation blocks';
}

/** @param {string} name */
const nameFromType = name => name.replaceAll('-', ' ').replace(/^./, letter => letter.toUpperCase());

/** @type {LibraryEntry[]} */
const jsonEntries = catalog.entries.map(entry => {
  const component = entry.category === 'component';
  const type = component ? entry.id.slice('component-'.length) : entry.id;
  return {
    id: entry.id,
    type,
    mode: 'json',
    collection: component ? 'components' : 'templates',
    title: component ? nameFromType(type) : entry.title,
    family: component ? presentationFamily(type) : entry.category === 'reference' ? 'Screenshot examples' : 'Presentations',
    description: component ? purposes.get(type) ?? 'Presentation block' : entry.slides + (entry.slides === 1 ? ' slide' : ' slides'),
    thumbnail: './thumbnails/json-' + entry.id + '.jpg',
    standalone: true,
    transfer: byCompanion.get(entry.id)?.transfer,
  };
});

/** @type {LibraryEntry[]} */
const standaloneHtml = htmlEntries.map(entry => ({
  ...entry,
  type: entry.id,
  mode: 'html',
  collection: entry.group === 'composition' ? 'templates' : 'components',
  standalone: true,
}));

export const standaloneEntries = [...standaloneHtml, ...jsonEntries];

/** @param {LibraryEntry} entry */
export const keyOf = entry => entry.mode + ':' + entry.id;

const featured = {
  templates: [
    'html:composition', 'json:illustrated-architecture', 'html:product-review',
    'json:dashboard', 'html:learning-guide', 'json:engineering-reference', 'json:app-screen-patterns',
  ],
  components: [
    'html:metric', 'html:segmented', 'html:callout', 'html:trend', 'html:input-lab',
    'json:component-app-screen', 'html:progress', 'html:checklist', 'html:panel',
    'html:pie', 'html:worklist', 'json:component-chart', 'html:filters', 'html:table',
    'html:sankey', 'json:component-record-list',
  ],
};

/** @param {LibraryEntry} entry */
function rank(entry) {
  const order = featured[entry.collection];
  const index = order.indexOf(keyOf(entry));
  return index < 0 ? order.length : index;
}

/** @param {LibraryEntry['collection']} collection @param {typeof import('../interactive/components.mjs').componentList} [blocks] */
export function collectionEntries(collection, blocks) {
  const entries = standaloneEntries.filter(entry => entry.collection === collection);
  if (collection === 'components' && blocks) {
    const full = new Set(standaloneHtml.map(entry => entry.id));
    for (const block of blocks) {
      if (full.has(block.type)) continue;
      entries.push({
        ...block,
        id: block.type,
        mode: 'html',
        collection,
        thumbnail: './thumbnails/block-' + block.type + '.jpg',
        standalone: false,
      });
    }
  }
  return entries.sort((a, b) => rank(a) - rank(b));
}

/** The four groups on the library homepage. Each id is also its filter in the address. */
const groupList = /** @type {const} */ ([
  ['json-components', 'JSON components', 'json', 'components'],
  ['json-templates', 'JSON reference templates', 'json', 'templates'],
  ['html-components', 'HTML components', 'html', 'components'],
  ['html-templates', 'HTML reference templates', 'html', 'templates'],
]);

// Complete, legible samples lead. Other full examples follow, then small glyphs and reusable HTML blocks.
const homeLead = [
  'json:component-app-screen', 'json:component-chart', 'json:component-diagram', 'json:component-hero',
  'json:component-metric', 'json:component-card', 'json:component-record-list', 'json:component-flow',
  'json:component-timeline', 'json:component-table', 'json:component-comparison', 'json:component-code',
  'json:component-tree', 'json:component-progress', 'json:component-callout', 'json:component-list',
  'json:component-section', 'json:component-grid', 'json:component-row', 'json:component-stack',
  'json:component-text', 'json:component-markdown',
  'html:sankey', 'html:request-volume', 'html:timeline', 'html:pie',
  'html:stacked-allocation', 'html:calendar', 'html:trend', 'html:matrix',
  'html:waterfall', 'html:worklist', 'html:space-model', 'html:region-map',
];

/** @typedef {{id: string, title: string, mode: Mode, collection: Collection, entries: LibraryEntry[]}} LibraryGroup */

/** @param {Parameters<typeof collectionEntries>[1]} [blocks] @returns {LibraryGroup[]} */
export function libraryGroups(blocks) {
  /** @param {LibraryEntry} entry */
  const lead = entry => {
    const index = homeLead.indexOf(keyOf(entry));
    return index < 0 ? homeLead.length : index;
  };
  return groupList.map(([id, title, mode, collection]) => ({
    id, title, mode, collection,
    entries: collectionEntries(collection, blocks).filter(entry => entry.mode === mode)
      .sort((a, b) => lead(a) - lead(b) || Number(b.standalone) - Number(a.standalone)),
  }));
}

/** @param {LibraryEntry} entry @param {string} query */
export function matchesQuery(entry, query) {
  const aliases = entry.mode === 'html' && entry.collection === 'components' ? visualizeAliases(entry.id) : '';
  const text = [entry.title, entry.id, entry.type, entry.family, entry.description, entry.mode, entry.collection, aliases].join(' ').toLowerCase();
  return query.trim().toLowerCase().split(/\s+/u).every(term => text.includes(term));
}

export const tones = new Map(Object.entries({
  'Presentations': 'sand',
  'Screenshot examples': 'stone',
  'Compositions': 'mint',
  'Dashboards': 'powder',
  'Charts': 'sage',
  'Specialist charts': 'blush',
  'Analysis': 'butter',
  'Maps and diagrams': 'mint',
  'Explainers and simulations': 'lilac',
  'Product design': 'powder',
  'Controls': 'mint',
  'Time and diagnostics': 'stone',
  'Content': 'lilac',
  'Data display': 'sand',
  'Inputs': 'powder',
  'Layout': 'butter',
}));
