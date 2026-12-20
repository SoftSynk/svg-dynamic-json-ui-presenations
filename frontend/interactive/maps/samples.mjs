const place = (id, name, coordinates) => ({id, name, coordinates});
const borders = [
  place('west', 'West Reach', [[-8, 44], [-7, 47], [-5, 48], [-3, 47], [-4, 45], [-6, 43], [-8, 44]]),
  place('river', 'River Plain', [[-4, 45], [-3, 47], [-1, 49], [1, 47], [0, 44], [-2, 43], [-4, 45]]),
  place('ridge', 'High Ridge', [[0, 44], [1, 47], [3, 48], [5, 47], [5, 44], [3, 42], [0, 44]]),
  place('south', 'South Bay', [[-6, 43], [-4, 45], [-2, 43], [0, 44], [3, 42], [0, 40], [-3, 40], [-6, 43]]),
];
const attribution = 'Studio demonstration geography · 2026 edition · Illustrative boundaries';
const node = (id, title, stage, description) => ({id, title, stage, description});
const link = (from, to, label) => ({from, to, label});

export const samples = {
  'region-map': {borders, attribution, source: 'Studio demonstration geography', vintage: '2026 edition', unit: 'Sites',
    values: [{id: 'west', value: 18}, {id: 'river', value: 28}, {id: 'south', value: 0}]},
  'point-map': {borders, attribution, locations: [
    {id: 'depot', name: 'West depot', coordinates: [-5.8, 45.7], details: 'Regional consolidation point'},
    {id: 'junction', name: 'River junction', coordinates: [-1.6, 46.3], details: 'Transfer from the road to the inland line'},
    {id: 'ridge', name: 'Ridge station', coordinates: [3.1, 46.2], details: 'Final stop for the northern route'},
    {id: 'pier', name: 'South pier', coordinates: [-0.7, 41.4], details: 'Connection to the coastal ferry'},
  ], routes: [
    {name: 'Northern route', locations: ['depot', 'junction', 'ridge']},
    {name: 'Coastal route', locations: ['junction', 'pier']},
  ]},
  graph: {start: 'store', nodes: [
    node('store', 'Storefront', 0, 'Displays published apps and their current metadata.'),
    node('catalog', 'Catalogue API', 1, 'Resolves listings, permissions and summary information.'),
    node('assets', 'Asset proxy', 1, 'Serves reviewed icons and images.'),
    node('index', 'Search index', 2, 'Provides category and keyword lookups.'),
    node('database', 'Catalogue records', 2, 'Stores the authoritative listing data.'),
  ], links: [
    link('store', 'catalog', 'Requests listings'), link('store', 'assets', 'Loads images'),
    link('catalog', 'index', 'Queries'), link('catalog', 'database', 'Reads'),
  ]},
  tree: {root: {
    id: 'platform', title: 'Platform', owner: 'Platform leadership', children: [
      {id: 'content', title: 'Content systems', owner: 'Content engineering', children: [
        {id: 'catalogue', title: 'Catalogue', owner: 'Catalogue team'},
        {id: 'publishing', title: 'Publishing queue', owner: 'Release team'},
      ]},
      {id: 'delivery', title: 'Delivery systems', owner: 'Infrastructure engineering', children: [
        {id: 'web', title: 'Public web', owner: 'Web platform team'},
        {id: 'metrics', title: 'Operational metrics', owner: 'Observability team'},
      ]},
    ],
  }},
  process: {start: 'submitted', nodes: [
    node('submitted', 'Submit listing', 0, 'The submission enters the review queue with its current version.'),
    node('review', 'Review candidate', 1, 'Review checks the listing’s content, assets and required fields.'),
    node('edits', 'Request edits', 2, 'The owner receives the specific changes needed for another review.'),
    node('approved', 'Approve listing', 2, 'The reviewed version is eligible for publication.'),
    node('live', 'Publish listing', 3, 'The approved version appears in the public catalogue.'),
  ], links: [
    link('submitted', 'review', 'Begin review'), link('review', 'edits', 'Changes required'),
    link('review', 'approved', 'Ready to publish'), link('approved', 'live', 'Publish'),
  ]},
  timeline: {events: [
    {id: 'scope', title: 'Scope agreed', date: '2026-06-03', phase: 'Planning', depends: [], description: 'Confirm the launch scope and owners.'},
    {id: 'prototype', title: 'Prototype ready', date: '2026-06-07', phase: 'Build', depends: ['scope'], description: 'Share the working preview with reviewers.'},
    {id: 'review', title: 'Acceptance review', date: '2026-06-12', phase: 'Verify', depends: ['prototype'], description: 'Check user journeys and accessibility.'},
    {id: 'pilot', title: 'Pilot release', date: '2026-06-14', phase: 'Launch', depends: ['review'], description: 'Enable the release for the pilot audience.'},
    {id: 'launch', title: 'General release', date: '2026-06-21', phase: 'Launch', depends: ['pilot'], description: 'Make the reviewed release available to all users.'},
  ]},
  'technical-illustration': {start: 'browser', nodes: [
    node('browser', 'Browser', 0, 'The editor sends a reviewed document to an isolated preview.'),
    node('preview', 'Preview frame', 1, 'The frame draws the chart and returns interaction state through its message channel.'),
    node('render', 'Renderer', 2, 'The renderer combines the data, chart controls and presentation theme.'),
    node('snapshot', 'Snapshot', 2, 'The export bundles the selected data and renderer for offline viewing.'),
  ], links: [
    link('browser', 'preview', 'Preview request'), link('preview', 'render', 'Document data'),
    link('preview', 'snapshot', 'Export selection'),
  ]},
  'screen-sequence': {field: 'Access level', records: [
    {id: 'orchard', name: 'Orchard Portal', before: 'Contributor', after: 'Editor', team: 'Content'},
    {id: 'atlas', name: 'Atlas Dashboard', before: 'Viewer', after: 'Contributor', team: 'Operations'},
    {id: 'quarry', name: 'Quarry Reports', before: 'Editor', after: 'Viewer', team: 'Finance'},
  ], screens: [
    {title: 'Current access', description: 'Inspect the selected record before the change.', value: 'before'},
    {title: 'Pending update', description: 'Review the proposed value before applying it.', value: 'both'},
    {title: 'Access history', description: 'Inspect the applied change on the same record.', value: 'after'},
  ]},
};

const obj = item => !!item && typeof item === 'object' && !Array.isArray(item);
const text = item => typeof item === 'string' && !!item.trim() && item.length <= 300;
const coordinate = item => Array.isArray(item) && item.length === 2 && item.every(Number.isFinite)
  && Math.abs(item[0]) <= 180 && Math.abs(item[1]) < 90;
const array = (item, check, min = 1, max = 70) => Array.isArray(item) && item.length >= min &&
  item.length <= max && item.every(check);
const unique = (items, key) => new Set(items.map(item => item[key])).size === items.length;
const hasIDs = items => unique(items, 'id') && items.every(item => text(item.id));
function requireThat(ok, message) {
  if (!ok) throw new Error(message);
}

export function validate(id, data) {
  requireThat(Object.hasOwn(samples, id) && obj(data), 'Choose a valid map or diagram data object.');
  if (id === 'region-map' || id === 'point-map') {
    const closed = ring => ring[0][0] === ring.at(-1)[0] && ring[0][1] === ring.at(-1)[1];
    const boundary = item => obj(item) && text(item.name) && array(item.coordinates, coordinate, 4, 300) && closed(item.coordinates);
    requireThat(array(data.borders, boundary) && hasIDs(data.borders) && text(data.attribution), 'Invalid boundaries or attribution.');
    if (id === 'region-map') {
      requireThat(text(data.source) && text(data.vintage) && text(data.unit), 'Provide a boundary source, vintage and measure unit.');
      requireThat(array(data.values, value => obj(value) && Number.isFinite(value.value) && value.value >= 0, 0) &&
        hasIDs(data.values), 'Invalid region values.');
    } else {
      requireThat(array(data.locations, item => obj(item) && text(item.name) && coordinate(item.coordinates) && text(item.details)) &&
        hasIDs(data.locations), 'Invalid locations.');
      const names = new Set(data.locations.map(item => item.id));
      requireThat(array(data.routes, route => obj(route) && text(route.name) && array(route.locations, item => names.has(item), 2)),
        'Each route must use known locations.');
    }
  }
  if (['graph', 'process', 'technical-illustration'].includes(id)) {
    requireThat(array(data.nodes, item => obj(item) && text(item.title) && text(item.description) && Number.isInteger(item.stage) &&
      item.stage >= 0 && item.stage <= 6, 1, 20) && hasIDs(data.nodes), 'Invalid diagram items.');
    const items = new Map(data.nodes.map(item => [item.id, item]));
    requireThat(items.has(data.start), 'Choose a known starting item.');
    requireThat(array(data.links, item => obj(item) && items.has(item.from) && items.has(item.to) && text(item.label) &&
      items.get(item.from).stage < items.get(item.to).stage, 0), 'Links must connect known items in increasing stage order.');
  }
  if (id === 'technical-illustration' && Object.hasOwn(data, 'backdrop')) {
    const value = data.backdrop;
    const src = typeof value === 'string' ? value : value?.src;
    requireThat(typeof src === 'string' && src.length <= 780000 &&
      /^data:image\/svg\+xml;base64,[A-Za-z0-9+/]+={0,2}$/.test(src) &&
      (typeof value === 'string' || (obj(value) && text(value.alt))), 'Invalid illustration backdrop.');
  }
  if (id === 'tree') {
    const ids = new Set();
    function inspect(item, depth) {
      requireThat(depth <= 8 && ids.size < 100 && obj(item) && text(item.id) && text(item.title) && text(item.owner) &&
        !ids.has(item.id), 'Invalid ownership item or hierarchy.');
      ids.add(item.id);
      if (Object.hasOwn(item, 'children')) {
        requireThat(array(item.children, obj, 0), 'Invalid ownership children.');
        item.children.forEach(child => inspect(child, depth + 1));
      }
    }
    inspect(data.root, 0);
  }
  if (id === 'timeline') {
    const date = item => typeof item === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(item) &&
      Number.isFinite(Date.parse(item)) && new Date(item).toISOString().slice(0, 10) === item;
    requireThat(array(data.events, event => obj(event) && text(event.title) && date(event.date) && text(event.phase) &&
      text(event.description) && array(event.depends, text, 0)) && hasIDs(data.events), 'Invalid milestone or date.');
    const events = new Map(data.events.map(event => [event.id, event]));
    requireThat(data.events.every(event => event.depends.every(key => events.has(key) && key !== event.id &&
      events.get(key).date <= event.date)), 'A dependency must identify an earlier milestone.');
  }
  if (id === 'screen-sequence') {
    requireThat(text(data.field) && array(data.records, item => obj(item) && text(item.name) && text(item.before) &&
      text(item.after) && text(item.team)) && hasIDs(data.records), 'Invalid records or field name.');
    requireThat(array(data.screens, item => obj(item) && text(item.title) && text(item.description) &&
      ['before', 'after', 'both'].includes(item.value)), 'Invalid screen sequence.');
  }
}
