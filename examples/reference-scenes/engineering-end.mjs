import { glyph } from './scene-layout.mjs';

const paper = '#ffffff';
const ink = '#0d0d0d';
const muted = '#5e6264';
const border = '#ececec';
const neutral = '#f2f3f4';
const blue = '#3c82f6';
const violet = '#8b5cf6';
const green = '#17a34a';
const teal = '#0d9488';
const slate = '#64758b';

const rect = (x, y, width, height, options = {}) => ({ type: 'rect', x, y, width, height, ...options });
const card = (x, y, width, height, radius = 22, fill = paper, stroke = border, strokeWidth = 1) =>
  rect(x, y, width, height, { radius, fill, stroke, strokeWidth });
const tile = (x, y, width, height, radius = 15, fill = neutral) =>
  rect(x, y, width, height, { radius, fill });
const line = (x1, y1, x2, y2, stroke = border, strokeWidth = 1) =>
  ({ type: 'line', x1, y1, x2, y2, stroke, strokeWidth });
const circle = (cx, cy, r, options = {}) => ({ type: 'circle', cx, cy, r, ...options });
const path = (d, stroke = 'none', strokeWidth = 0, fill = 'none') =>
  ({ type: 'path', d, fill, stroke, strokeWidth });
const text = (x, y, value, size = 27, options = {}) => ({
  type: 'text', x, y, text: value, size, fill: ink, font: 'inter',
  ...(size <= 35 ? { letterSpacing: options.weight >= 600 ? -0.14 : -0.26 } : {}),
  ...options,
});
const centered = (x, y, value, size = 27, options = {}) =>
  text(x, y, value, size, { anchor: 'middle', ...options });
function downChevron(cx, cy, size = 12, color = muted, width = 2.3) {
  return path(`M${cx} ${cy - size * 0.66} V${cy + size * 0.62}
    M${cx - size / 2} ${cy + size * 0.09} L${cx} ${cy + size * 0.62} L${cx + size / 2} ${cy + size * 0.09}`, color, width);
}

function bothDirections(x, y) {
  return path(`M${x - 6} ${y - 10} v20 m-5 -5 5 5 5-5
    M${x + 6} ${y + 10} v-20 m-5 5 5-5 5 5`, muted, 2.4);
}

function slide(id, title, width, height, elements, options = {}) {
  return { id, title, width, height, background: paper, elements, ...options };
}

const orchestrator = slide('reference-09-orchestrator', 'Deterministic orchestrator', 1378, 896, [
  card(12, 30, 1325, 848),
  card(35, 53, 1279, 193, 15),
  ...glyph('cpu', 653, 75, 43, blue),
  centered(674.5, 171, 'Deterministic orchestrator', 27, { weight: 600 }),
  centered(674.5, 216, 'Controls workflow, tools, permissions and gates', 25, { fill: muted }),
  bothDirections(674.5, 282),
  card(35, 334, 1279, 310, 15),
  ...glyph('brain', 56, 359, 37, violet),
  text(108, 387, 'Single probabilistic agent', 27, { weight: 600 }),
  ...['Planner', 'Implementer', 'Reviewer', 'Refactorer'].flatMap((title, index) => {
    const x = index % 2 === 0 ? 57 : 682;
    const y = index < 2 ? 414 : 501;
    return [tile(x, y, 610, 73), centered(x + 305, y + 46, title, 27)];
  }),
  text(57, 614, 'Different operating modes, not necessarily different agents.', 25, { fill: muted }),
  bothDirections(674.5, 679.5),
  ...[
    [35, 416, 'folder', 'Repository'],
    [466, 417, 'terminal', 'Test runner'],
    [897, 417, 'shield', 'Quality gates'],
  ].flatMap(([x, width, icon, title]) => [
    card(x, 731, width, 124, 15),
    ...glyph(icon, x + width / 2 - 17, 747, 34, ink),
    centered(x + width / 2, 832, title, 25),
  ]),
]);

const roles = slide('reference-10-agent-code', 'Probabilistic agent and deterministic code', 1366, 696, [
  ...[
    { x: 10, icon: 'brain', color: violet, heading: 'Probabilistic agent', layer: 'Intelligence layer',
      rows: ['Reasoning', 'Planning', 'Risk assessment', 'Test design', 'Implementation', 'Semantic review', 'Refactoring'] },
    { x: 683, icon: 'cpu', color: blue, heading: 'Deterministic code', layer: 'Control layer',
      rows: ['Discovery', 'Orchestration', 'Execution', 'Measurement', 'Validation', 'Policy enforcement', 'Completion gates'] },
  ].flatMap(({ x, icon, color, heading, layer, rows }) => [
    card(x, 15, 652, 661),
    ...glyph(icon, x + 23, 37, 57, color),
    text(x + 23, 140, heading, 27, { weight: 600 }),
    text(x + 23, 193, layer, 25, { fill: muted }),
    line(x + 23, 230, x + 629, 230, border, 2),
    ...rows.map((row, index) => text(x + 23, 291 + 58.2 * index, row, 27, { letterSpacing: -0.35 })),
  ]),
]);

const responsibilities = slide('reference-11-responsibilities', 'Intelligence, control, and evidence', 1360, 446, [
  card(14.5, 28, 1324, 394),
  line(37, 157, 1316, 157, border, 2),
  line(37, 293, 1316, 293, border, 2),
  ...[
    ['brain', violet, 'Probabilistic intelligence', 'What, why and how.'],
    ['cpu', blue, 'Deterministic control', 'When, whether permitted, how much and what actually happened.'],
    ['shield', green, 'Evidence-based completion', 'Measured results combined with engineering judgment.'],
  ].flatMap(([icon, color, title, summary], index) => [
    ...glyph(icon, 37.5, 71.5 + index * 136.4, 35, color),
    text(87.5, 81 + index * 136.4, title, 27, { weight: 600 }),
    text(87.5, 119 + index * 136.4, summary, 25, { fill: muted }),
  ]),
]);

const steps = [
  ['Discover context', false],
  ['Plan minimum sufficient tests', true],
  ['Validate plan', false],
  ['Implement tests and application', true],
  ['Execute verification', false],
  ['Review correctness and simplicity', true],
  ['Refactor only if beneficial', true],
  ['Final verification', false],
  ['Enforce completion gates', false],
];
const workflow = slide('reference-12-verification-workflow', 'Verification workflow', 1350, 1554, [
  card(14.5, 34.5, 1324, 1498),
  circle(497, 65, 9, { fill: violet }),
  text(513.5, 81, 'Probabilistic', 25, { fill: muted }),
  circle(694, 65, 9, { fill: blue }),
  text(710.5, 81, 'Deterministic', 25, { fill: muted }),
  line(676.5, 177, 676.5, 1412, '#9e9e9e', 3.8),
  ...steps.flatMap(([label, agent], index) => {
    const y = 122 + 154.35 * index;
    const fill = agent ? '#f3eefe' : '#ecf2fe';
    const outline = agent ? '#a581f8' : '#699ef9';
    return [
      card(176, y, 1001, 109, 23, fill, outline, 3.75),
      centered(676.5, y + 71, label, 43, { weight: 600 }),
    ];
  }),
]);

const planning = slide('reference-13-test-plan', 'Validated test planning', 1378, 922, [
  card(30, 34, 1325, 870),
  tile(53, 57, 1279, 72),
  centered(692.5, 102, 'Requirement + Repository', 27, { weight: 600 }),
  downChevron(692.5, 158.5),
  ...[
    [202, blue, 'Deterministic — Discover', 'Git diff, repository search, existing tests, DDD context mapping.'],
    [404, violet, 'Probabilistic — Reason', 'Understand behaviour, identify risks, evaluate existing coverage, propose minimum tests.'],
    [605, blue, 'Deterministic — Validate', 'Validate schema, referenced files, required policies and risk thresholds.'],
  ].flatMap(([y, color, title, summary]) => [
    card(53, y, 1279, 129, 15),
    text(75.5, y + 53, title, 27, { fill: color, weight: 500 }),
    text(75.5, y + 99, summary, 25, { fill: muted }),
    downChevron(692.5, y + 157.5),
  ]),
  card(53, 807, 1279, 75, 15, '#feffff'),
  centered(692.5, 853, 'Validated test plan', 27, { weight: 600 }),
]);

const checks = [
  ['required-tests', 'Required tests passed'],
  ['test-selection', 'Required test selection was nonempty'],
  ['architecture', 'Static and architecture checks passed'],
  ['test-justification', 'New tests have meaningful justification'],
  ['no-weakening', 'No unauthorized test weakening'],
  ['acceptance', 'Acceptance criteria protected'],
  ['risk', 'No unresolved material risk'],
].map(([id, label], index) => ({ id, label, x: 44, y: 163 + index * 68.4, width: 1265, height: 64 }));
const shown = (check, checked, elements) => elements.map(element => ({ ...element, when: { check, checked } }));
const qualityGate = slide('reference-14-quality-gate', 'Interactive quality gate', 1368, 786, [
  card(14.5, 24.5, 1324, 743, 27, '#feffff', '#ebeced'),
  text(44, 85, 'Interactive quality gate', 27, { weight: 600 }),
  line(44, 134.5, 1309, 134.5, '#ebeced'),
  ...checks.flatMap(({ id, label, y }) => {
    const cy = y + 32;
    return [
      text(101.5, cy + 9, label, 27, { letterSpacing: -0.39 }),
      ...shown(id, true, [
        circle(65, cy, 18, { fill: '#171819' }),
        path(`M55 ${cy + 0.5} l6 6 13-14`, paper, 4),
        circle(1294.4, cy - 0.5, 10.7, { fill: 'none', stroke: '#01692b', strokeWidth: 2.4 }),
        path(`M1290 ${cy - 0.5} l3 3 5-6`, '#01692b', 2.1),
      ]),
      ...shown(id, false, [
        circle(65, cy, 17, { fill: 'none', stroke: '#8b8f91', strokeWidth: 2 }),
        line(59, cy, 71, cy, '#8b8f91', 2.4),
        circle(1294.4, cy - 0.5, 10.7, { fill: 'none', stroke: '#b42318', strokeWidth: 2.4 }),
        path(`M1290.8 ${cy - 4} l7 7 m0-7-7 7`, '#b42318', 2.1),
      ]),
    ];
  }),
  line(44, 665.5, 1309, 665.5, '#ebeced'),
  ...shown('all', true, [
    tile(1227, 58, 82, 36, 18, '#e1f5e6'),
    centered(1268, 83, 'PASS', 21, { fill: '#01692b', weight: 500, letterSpacing: 1.15 }),
    text(44, 729, 'Completion permitted.', 25, { fill: muted, letterSpacing: -0.05 }),
  ]),
  ...shown('all', false, [
    tile(1227, 58, 82, 36, 18, '#fce8e6'),
    centered(1268, 83, 'FAIL', 21, { fill: '#b42318', weight: 500, letterSpacing: 1.15 }),
    text(44, 729, 'Completion blocked. Resolve the unchecked requirements.', 25, { fill: muted }),
  ]),
], { checks });

const orange = '#d97708';
const connector = '#94a3b8';

function filledDown(x, top, bottom) {
  return [
    line(x, top, x, bottom - 20, connector, 3.6),
    path(`M${x - 11} ${bottom - 22} H${x + 11} L${x} ${bottom} Z`, 'none', 0, connector),
  ];
}

const architecture = slide('reference-15-existing-system', 'Existing system architecture', 1428, 1630, [
  card(48.5, 28.5, 1324.5, 1574, 28),
  card(447, 61, 526, 126, 26, '#eff1f3', connector, 3.75),
  centered(710, 140.5, 'Users / Browsers', 44, { weight: 700 }),
  ...filledDown(710, 188, 269),

  card(100, 279.5, 1220, 307, 34, '#fffaf3', '#eab687', 3.75),
  text(144.5, 342, 'CLOUDFLARE EDGE', 37, { fill: orange, weight: 700, letterSpacing: 0.72 }),
  ...[
    [137, 416, 'Astro storefront', 'Pages & cache', -0.2, 0.12],
    [725, 1004, 'Download Worker', 'Files & tokens', -0.66, 0.49],
  ].flatMap(([x, cx, label, description, titleSpacing, detailSpacing]) => [
    card(x, 379, 558.5, 163, 23, '#fcf0e3', '#eba66d', 3.75),
    centered(cx, 442, label, 42, { weight: 700, letterSpacing: titleSpacing }),
    centered(cx, 498, description, 34, { fill: '#55514d', letterSpacing: detailSpacing }),
  ]),
  ...filledDown(414.5, 542, 708),
  ...filledDown(1005.5, 542, 708),

  card(100, 719.5, 591.5, 477, 30, '#f4f8ff', blue, 3.75),
  centered(395.75, 786, 'Laravel Backend', 42, { weight: 700, letterSpacing: -0.45 }),
  ...[['App / Delivery', 0.08], ['Domain logic', 0.44], ['Support utilities', 0.72]].flatMap(([label, spacing], index) => {
    const y = 826.5 + index * 111;
    return [
      card(144.5, y, 503, 89, 15, '#e2ecfe', '#a9c7fd', 3.75),
      centered(396, y + 59.5, label, 37, { letterSpacing: spacing }),
    ];
  }),
  card(765.5, 719.5, 555, 222, 30, '#fdf7f3', orange, 3.75),
  centered(1043, 805.5, 'R2 / KV', 42, { weight: 700, letterSpacing: -0.88 }),
  centered(1043, 871, 'Files & metadata', 37, { letterSpacing: 0.62 }),

  line(691.5, 1089, 734, 1089, connector, 3.6),
  path('M732 1078 l22 11 -22 11 Z', 'none', 0, connector),
  card(765.5, 1004, 555, 192.5, 30, '#f3f4f6', slate, 3.75),
  centered(1043, 1078, 'External Engine', 42, { weight: 700, letterSpacing: -0.45 }),
  centered(1043, 1137.5, 'Apps Data API', 34, { letterSpacing: 0.22 }),

  ...filledDown(395.75, 1196.5, 1277),
  path('M614 1196.5 V1240.5 H1043 V1257', connector, 3.6),
  path('M1032 1255 l11 22 11 -22 Z', 'none', 0, connector),
  card(100, 1289, 591.5, 200, 28, '#eff8f2', green, 3.75),
  centered(395.75, 1370, 'PostgreSQL', 42, { weight: 700, letterSpacing: -0.42 }),
  centered(395.75, 1433, 'Permanent data', 37, { letterSpacing: 0.5 }),
  card(765.5, 1289, 555, 200, 28, '#f3f4f6', slate, 3.75),
  centered(1043, 1371, 'Redis / Horizon', 42, { weight: 700, letterSpacing: -0.43 }),
  centered(1043, 1433, 'Queues & caching', 37, { letterSpacing: 0.44 }),

  text(63.5, 1580, 'Simplified architecture of the existing system.', 25, { fill: muted }),
]);

const folders = [
  ['Domain/', 'brain', teal, [
    'Operations/', 'Model/', 'Rules/', 'Data/', 'Read/', 'Events/', 'Contracts/', 'Exceptions/',
  ]],
  ['App/', 'app', blue, [
    'Web/', 'Api/', 'Console/', 'Webhooks/', 'Jobs/', 'Communications/', 'Shared/',
  ]],
  ['Infrastructure/', 'server', violet, [
    'Integrations/', 'Persistence/', 'Messaging/', 'Storage/', 'Search/', 'Delivery/', 'Observability/', 'Providers/',
  ]],
  ['Support/', 'wrench', slate, [
    'Contracts/', 'Types/', 'Utilities/', 'Concerns/', 'Reliability/', 'Tenancy/', 'Exceptions/',
  ]],
];
const directory = slide('reference-16-module-directory', 'Module directory structure', 1208, 1586, [
  card(8.5, 21.5, 1177, 1524, 25),
  ...folders.flatMap(([heading, icon, color, names], group) => {
    const offset = 376 * group;
    return [
      ...glyph(icon, 28, 46 + offset, 32, color),
      text(73.5, 74 + offset, heading, 34, { fill: color, weight: 600, font: 'sans', letterSpacing: 0 }),
      ...names.flatMap((name, index) => {
        const x = index % 2 === 0 ? 28 : 600;
        const y = 102 + offset + 64 * Math.floor(index / 2);
        return [
          tile(x, y, 566, 58, 10, '#f4f5f6'),
          text(x + 13.5, y + 37.5, name, 23, { font: 'sans', letterSpacing: 0 }),
        ];
      }),
      line(28, 384.5 + offset, 1166, 384.5 + offset, border, group === folders.length - 1 ? 2 : 1),
    ];
  }),
]);

const capabilities = [
  {
    y: 144.5, height: 414.5, gridTop: 253.5, title: 'Core domains', fill: '#f4f9f9', stroke: '#67b3aa',
    cardFill: '#e3efef', accent: teal, labels: ['Catalog', 'Pricing', 'Orders', 'Inventory', 'Checkout', 'Fulfillment'],
  },
  {
    y: 592.5, height: 414.5, gridTop: 701.5, title: 'Supporting domains', fill: '#f6f8ff', stroke: '#77a6f9',
    cardFill: '#e8effe', accent: blue, labels: ['Customers', 'Billing', 'Payments', 'Shipping', 'Reporting', 'Returns'],
  },
  {
    y: 1040.5, height: 301, gridTop: 1161, title: 'Generic domains', fill: '#f7f8f9', stroke: '#919cad',
    cardFill: '#eaecef', accent: slate, labels: ['Identity', 'Notifications', 'Media'],
  },
];
const capabilityMap = slide('reference-17-capability-map', 'Business capability map', 1364, 1450, [
  card(12.5, 39.5, 1324, 1394, 27),
  text(35, 98, 'Business capability map', 37, { weight: 600, letterSpacing: -0.65 }),
  ...capabilities.flatMap(({ y, height, gridTop, title, fill, stroke, cardFill, accent, labels }) => [
    card(57.5, y, 1234, height, 29, fill, stroke, 3.75),
    text(103, y + 71.5, title, 42, { fill: accent, weight: 700, letterSpacing: 0.35 }),
    ...labels.flatMap((name, index) => {
      const x = 99 + 395 * (index % 3);
      const rowY = gridTop + 135.5 * Math.floor(index / 3);
      return [
        card(x, rowY, 361.5, 109.5, 15, cardFill, accent, 3.75),
        centered(x + 180.75, rowY + 67.5, name, 40, { weight: 500, letterSpacing: -0.31 }),
      ];
    }),
  ]),
  text(35, 1404.5, 'Illustrative classification. The actual core domains depend on what differentiates the business commercially.', 25, { fill: muted, textLength: 1251 }),
]);

const layers = [
  ['App/', 'app', blue, '#eff5ff', 'How people and systems interact with PressBear.', 'Controllers, APIs, dashboards, commands, jobs.'],
  ['Domain/', 'brain', teal, '#eff6f5', 'How the PressBear business works.', 'Sponsorships, campaigns, payments, business rules.'],
  ['Infrastructure/', 'server', violet, '#f6f2ff', 'How PressBear connects to technical systems.', 'Stripe, databases, storage, external APIs.'],
  ['Support/', 'wrench', muted, '#f2f4f5', 'Shared technical building blocks.', 'Helpers, clocks, traits, reusable utilities.'],
];
const layerDescriptions = slide('reference-18-layer-responsibilities', 'Application layer responsibilities', 1394, 874, [
  card(34.5, 33.5, 1324.5, 805, 28),
  ...layers.flatMap(([title, icon, color, tint, subtitle, description], index) => {
    const y = index * 208.5;
    return [
      tile(57, y + 79, 86, 87, 22, tint),
      ...glyph(icon, 78.5, y + 101, 43, color),
      text(157.5, y + 86.5, title, 27, { weight: 600 }),
      text(157.5, y + 137, subtitle, 27),
      text(157.5, y + 182, description, 25, { fill: muted }),
      ...(index < layers.length - 1 ? [line(57, y + 227, 1336, y + 227, border, 1.6)] : []),
    ];
  }),
]);

const moduleCards = [
  ['zap', 'Operations/', 'Execute business operations'],
  ['boxes', 'Model/', 'Represent the business'],
  ['shield', 'Rules/', 'Protect business correctness'],
  ['data', 'Data/', 'Transfer information'],
  ['db', 'Read/', 'Retrieve information'],
  ['radio', 'Events/', 'Communicate business changes'],
  ['plug', 'Contracts/', 'Define boundaries'],
  ['alert', 'Exceptions/', 'Represent failures'],
];
const domainModules = slide('reference-19-domain-modules', 'Domain module responsibilities', 1362, 764, [
  ...moduleCards.flatMap(([icon, heading, description], index) => {
    const x = index % 2 === 0 ? 12.5 : 682.5;
    const y = 17.5 + 186.65 * Math.floor(index / 2);
    return [
      card(x, y, 654, 171, 22),
      ...glyph(icon, x + 22.5, y + 22, 36, teal),
      text(x + 22.5, y + 97, heading, 27, { weight: 600 }),
      text(x + 22.5, y + 142, description, 25, { fill: muted }),
    ];
  }),
]);

export default [
  orchestrator,
  roles,
  responsibilities,
  workflow,
  planning,
  qualityGate,
  architecture,
  directory,
  capabilityMap,
  layerDescriptions,
  domainModules,
];
