// Geometry measured on the six supplied presentation crops. Paint values are sRGB.
const white = '#ffffff';
const ink = '#0d0d0d';
const muted = '#5e6264';
const border = '#ececec';
const placeholder = '#f2f3f4';
const neutralFill = '#f4f5f6';
const blue = '#3c82f6';
const green = '#17a34a';
const teal = '#0d9488';
const orange = '#d97708';
const connector = '#94a3b8';

function rectangle(x, y, width, height, radius, fill, stroke, strokeWidth) {
  return {
    type: 'rect', x, y, width, height, radius, fill,
    ...(stroke ? { stroke, strokeWidth } : {}),
  };
}

function card(x, y, width, height, radius = 17) {
  return rectangle(x, y, width, height, radius, white, border, 1);
}

function rule(x1, y1, x2, y2, stroke = border, strokeWidth = 1) {
  return { type: 'line', x1, y1, x2, y2, stroke, strokeWidth };
}

function label(x, y, text, size = 20, {
  fill = ink, weight = 400, anchor = 'start', font = 'inter', letterSpacing,
} = {}) {
  return {
    type: 'text', x, y, text, size, fill, weight, anchor, font,
    ...(letterSpacing === undefined ? {} : { letterSpacing }),
  };
}

function centered(x, y, text, size, weight = 400, fill = ink) {
  return label(x, y, text, size, { anchor: 'middle', weight, fill });
}

function solidPath(d, stroke, strokeWidth) {
  return { type: 'path', d, fill: 'none', stroke, strokeWidth };
}

// Outlines use pairs of absolute coordinates in a local 24 by 24 box.
const outlines = {
  stack: 'M 5 3 Q 2 3 2 6 L 2 18 Q 2 21 5 21 L 19 21 Q 22 21 22 18 L 22 6 Q 22 3 19 3 Z M 2 9 L 22 9 M 2 15 L 22 15',
  columns: 'M 4 2 Q 1 2 1 5 L 1 19 Q 1 22 4 22 L 20 22 Q 23 22 23 19 L 23 5 Q 23 2 20 2 Z M 8 2 L 8 22 M 16 2 L 16 22',
  grid: 'M 5 3 Q 2 3 2 6 L 2 18 Q 2 21 5 21 L 19 21 Q 22 21 22 18 L 22 6 Q 22 3 19 3 Z M 12 3 L 12 21 M 2 12 L 22 12',
  card: 'M 5 3 Q 2 3 2 6 L 2 18 Q 2 21 5 21 L 19 21 Q 22 21 22 18 L 22 6 Q 22 3 19 3 Z',
  type: 'M 2 6 L 2 3 L 22 3 L 22 6 M 12 3 L 12 22 M 8 22 L 16 22',
  shapes: 'M 8 8 L 11 3 Q 12 1.5 13 3 L 16 8 Q 17 10 15 10 L 9 10 Q 7 10 8 8 Z M 8.5 18 Q 8.5 14 5 14 Q 1 14 1 18 Q 1 22 5 22 Q 8.5 22 8.5 18 Z M 16 14 L 21 14 Q 23 14 23 16 L 23 20 Q 23 22 21 22 L 16 22 Q 14 22 14 20 L 14 16 Q 14 14 16 14 Z',
  table: 'M 5 3 Q 2 3 2 6 L 2 18 Q 2 21 5 21 L 19 21 Q 22 21 22 18 L 22 6 Q 22 3 19 3 Z M 2 9 L 22 9 M 9 3 L 9 21',
  chart: 'M 2 21 L 2 14 Q 2 12 4 12 L 8 12 M 8 21 L 8 5 Q 8 3 10 3 L 12 3 Q 14 3 14 5 L 14 21 M 14 7 L 19 7 Q 21 7 21 9 L 21 20 Q 21 22 19 22 L 4 22 Q 2 22 2 20',
  arrow: 'M 12 4 L 12 20 M 5 13 L 12 20 L 19 13',
  badge: 'M 2 3 L 10 3 Q 11 3 12 4 L 22 14 Q 23 15 22 16 L 16 22 Q 15 23 14 22 L 3 11 Q 2 10 2 9 Z M 9 8 Q 9 6 7 6 Q 5 6 5 8 Q 5 10 7 10 Q 9 10 9 8 Z',
  loader: 'M 12 0 L 12 5 M 12 19 L 12 24 M 0 12 L 5 12 M 19 12 L 24 12 M 3.5 3.5 L 7 7 M 17 17 L 20.5 20.5 M 3.5 20.5 L 7 17 M 17 7 L 20.5 3.5',
  divider: 'M 5.5 12 L 18.5 12',
  tree: 'M 2 2 L 2 17 Q 2 20 5 20 L 8 20 M 2 8 L 8 8 M 13 2 L 17 2 L 19 4 L 22 4 Q 24 4 24 6 L 24 10 L 13 10 Z M 13 15 L 17 15 L 19 17 L 22 17 Q 24 17 24 19 L 24 23 L 13 23 Z',
  code: 'M 5 7 L 1 12 L 5 17 M 19 7 L 23 12 L 19 17 M 14.5 7 L 9.5 17',
  image: 'M 5 2 L 19 2 Q 22 2 22 5 L 22 19 Q 22 22 19 22 L 5 22 Q 2 22 2 19 L 2 5 Q 2 2 5 2 Z M 2 18 L 7 13 Q 8 12 10 14 L 19 22 M 18 9 Q 18 6 15.5 6 Q 13 6 13 9 Q 13 11.5 15.5 11.5 Q 18 11.5 18 9 Z',
  layers: 'M 2 8 L 6 3 L 18 3 L 22 8 Q 23 9 21 9 L 3 9 Q 1 9 2 8 Z M 3 13 L 21 13 M 4 17 L 20 17',
  database: 'M 4 5 C 4 1 20 1 20 5 C 20 9 4 9 4 5 Z M 4 5 L 4 20 C 4 24 20 24 20 20 L 20 5 M 4 12 C 4 16 20 16 20 12',
  sprout: 'M 12 22 L 12 11 M 5.5 22 L 18 22 M 12 14 C 7 14 3.5 12 3 8 C 8 8 11.5 10 12 14 Z M 12 11 C 12 6 15 3 20 3 C 20 7 17 11 12 11 Z',
  network: 'M 12 7 L 12 12 M 6 17 L 6 15 Q 6 12 9 12 L 15 12 Q 18 12 18 15 L 18 17 M 9.5 4.5 Q 9.5 2 12 2 Q 14.5 2 14.5 4.5 Q 14.5 7 12 7 Q 9.5 7 9.5 4.5 Z M 3.5 19.5 Q 3.5 17 6 17 Q 8.5 17 8.5 19.5 Q 8.5 22 6 22 Q 3.5 22 3.5 19.5 Z M 15.5 19.5 Q 15.5 17 18 17 Q 20.5 17 20.5 19.5 Q 20.5 22 18 22 Q 15.5 22 15.5 19.5 Z',
  building: 'M 1 22 L 23 22 M 4 22 L 4 6 Q 4 4 6 4 L 13 4 Q 15 4 15 6 L 15 22 M 15 9 L 19 9 Q 21 9 21 11 L 21 22 M 9.5 18 L 9.5 22',
  chip: 'M 5 3 L 19 3 Q 21 3 21 5 L 21 19 Q 21 21 19 21 L 5 21 Q 3 21 3 19 L 3 5 Q 3 3 5 3 Z M 9 9 L 15 9 L 15 15 L 9 15 Z M 8 0 L 8 3 M 16 0 L 16 3 M 8 21 L 8 24 M 16 21 L 16 24 M 0 8 L 3 8 M 0 16 L 3 16 M 21 8 L 24 8 M 21 16 L 24 16',
  bolt: 'M 13 1 L 2 13 Q 1 15 3 15 L 11 15 L 10 22 Q 10 24 12 23 L 22 11 Q 23 9 21 9 L 13 9 L 15 2 Q 15 0 13 1 Z',
};

function icon(name, x, y, size, stroke = ink, strokeWidth = 2.65) {
  const scale = size / 24;
  let horizontal = true;
  const d = outlines[name].split(' ').map(part => {
    if (/^[A-Z]$/.test(part)) {
      horizontal = true;
      return part;
    }
    const offset = horizontal ? x : y;
    horizontal = !horizontal;
    return String(Math.round((offset + Number(part) * scale) * 1000) / 1000);
  }).join(' ');
  return solidPath(d, stroke, strokeWidth);
}

function overview() {
  return [
    label(34.5, 61.5, 'A. Layout components', 34, { weight: 600 }),
    card(34.5, 91.5, 509, 211), card(555.5, 91.5, 509, 211),
    card(34.5, 315.5, 509, 235), card(555.5, 315.5, 509, 235),
    label(52.5, 133, 'Stack', 20.5, { weight: 600 }),
    label(573, 133, 'Row', 20.5, { weight: 600 }),
    label(52.5, 357, 'Grid', 20.5, { weight: 600 }),
    label(573, 357, 'Section', 20.5, { weight: 600 }),
    ...[154, 190, 226].map(y => rectangle(52, y, 474, 25.5, 8.5, placeholder)),
    ...[573, 735, 897].map(x => rectangle(x, 154, 150.5, 101, 8.5, placeholder)),
    ...[378, 428].flatMap(y => [52, 292].map(x => rectangle(x, y, 234, 44.5, 8.5, placeholder))),
    rectangle(573, 378, 261, 16, 8, placeholder),
    rectangle(573, 400, 474, 34.5, 8.5, neutralFill),
    rule(573, 451, 1047, 451, '#e8e8e8', 2),
    rectangle(573, 469, 474, 33, 8.5, neutralFill),
    label(52.5, 277, 'Vertical composition', 19.1, { fill: muted }),
    label(573, 280, 'Horizontal composition', 19.1, { fill: muted }),
    label(52.5, 498, 'Responsive columns', 19.1, { fill: muted }),
    label(573, 528, 'Grouped content', 19.1, { fill: muted }),
    label(34.5, 617, 'B. Visual primitives', 34, { weight: 600, letterSpacing: -0.15 }),
    ...[34.5, 382.5, 729.5].flatMap((x, column) => [
      card(x, 646.5, column === 0 ? 335 : 335.5, 176),
      card(x, 834.5, column === 0 ? 335 : 335.5, 150),
    ]),
    icon('database', 190, 666, 24, ink, 2.3),
    centered(202, 734, 'Card', 20.5, 600),
    centered(202, 769, 'Container', 19.5, 400, muted),
    centered(550, 706, 'Aa', 41, 600),
    centered(550, 765, 'Text', 20.5, 600),
    centered(550, 799, 'Typography', 19.5, 400, muted),
    icon('layers', 881, 666, 31, ink, 2.7),
    centered(897, 739, 'Icon', 20.5, 600),
    centered(897, 774, 'SVG symbol', 19.5, 400, muted),
    rectangle(167, 852, 71, 28, 14, '#e1f5e5'),
    label(202.5, 872, 'Active', 16.5, { fill: '#008635', anchor: 'middle', letterSpacing: 0.7 }),
    centered(202, 920, 'Badge', 20.5, 600),
    centered(202, 956, 'Status indicator', 19.5, 400, muted),
    rule(485, 868.5, 614, 868.5, '#ababab', 1.3),
    centered(550, 927, 'Divider', 20.5, 600),
    centered(550, 962, 'Separation', 19.5, 400, muted),
    icon('arrow', 885, 856, 24, ink, 2.7),
    centered(897, 927, 'Arrow', 20.5, 600),
    centered(897, 962, 'Connection', 19.5, 400, muted),
    label(34.5, 1052, 'C. Data visualization components', 34, { weight: 600 }),
    ...dataVisualization(),
  ];
}

export function dataVisualization() {
  return [
    card(34.5, 1080.5, 509, 209), card(555.5, 1080.5, 509, 209),
    card(34.5, 1301.5, 509, 348), card(555.5, 1301.5, 509, 348),
    label(52.5, 1123, 'Metric', 20.5, { weight: 600 }),
    label(52.5, 1158, 'Monthly revenue', 19.1, { fill: muted }),
    label(52.5, 1222, '$24,800', 50, { weight: 600 }),
    solidPath('M 59.5 1265 L 59.5 1252 M 54.5 1257 L 59.5 1252 L 64.5 1257', '#006d2d', 1.4),
    label(72, 1265, '12% growth', 19.5, { fill: '#006d2d' }),
    label(573, 1123, 'Progress', 20.5, { weight: 600 }),
    label(573, 1163, 'Completion', 19.5, { fill: muted }),
    label(1047, 1168, '75%', 20.5, { weight: 600, anchor: 'end' }),
    rectangle(573, 1189, 474, 11, 5.5, placeholder),
    rectangle(573, 1189, 356.5, 11, 5.5, green),
    label(573, 1225, 'Project status', 19.1, { fill: muted }),
    label(52.5, 1344, 'Table', 20.5, { weight: 600 }),
    label(52.5, 1397, 'Provider', 19.5),
    label(305.5, 1397, 'Requests', 19.5),
    rule(52, 1415.5, 526, 1415.5, '#f4f4f4'),
    label(52.5, 1448, 'Anthropic', 19.5),
    label(305.5, 1448, '1,200', 19.5),
    rule(52, 1466.5, 526, 1466.5, '#f4f4f4'),
    label(52.5, 1499, 'OpenAI', 19.5),
    label(305.5, 1499, '800', 19.5),
    label(573, 1344, 'Chart', 20.5, { weight: 600 }),
    ...[
      [596.5, 1506, 40.5, '#b2b9c4'],
      [658.25, 1470.5, 40.25, '#a7b0bd'],
      [720, 1487.25, 40.25, '#9ca6b5'],
      [781.5, 1428, 40.5, '#919cad'],
      [843.25, 1446.75, 40.25, '#8692a5'],
      [904.75, 1380.5, 40.5, '#7c889c'],
      [966.5, 1411.25, 40.25, '#707e94'],
    ].map(([x, y, width, fill]) => rectangle(x, y, width, 1582.25 - y, 7, fill)),
    rule(584.5, 1586.75, 1035, 1586.75, '#cfcfcf', 2.5),
    label(573, 1627, 'Bar, line, area, pie', 19.1, { fill: muted }),
  ];
}

const primitiveNames = [
  ['Stack', 'stack'], ['Row', 'columns'], ['Grid', 'grid'],
  ['Card', 'card'], ['Text', 'type'], ['Icon', 'shapes'],
  ['Table', 'table'], ['Chart', 'chart'], ['Arrow', 'arrow'],
  ['Badge', 'badge'], ['Progress', 'loader'], ['Divider', 'divider'],
  ['Tree', 'tree'], ['Code', 'code'], ['Image', 'image'],
];

export function primitiveTiles({
  columns, rows, width, height, centers, iconSize, iconYOffset,
  iconStroke, labelSize, labelYOffset, fill, radius, labelWeight = 500,
}) {
  return primitiveNames.flatMap(([title, glyph], index) => {
    const column = index % columns.length;
    const row = Math.floor(index / columns.length);
    const x = columns[column];
    const y = rows[row];
    const tileWidth = typeof width === 'function' ? width(column) : width;
    const tileHeight = typeof height === 'function' ? height(row) : height;
    const cx = centers?.[column] ?? x + tileWidth / 2;
    return [
      rectangle(x, y, tileWidth, tileHeight, radius, fill),
      icon(glyph, cx - iconSize / 2, y + iconYOffset, iconSize, ink, iconStroke),
      centered(cx, y + labelYOffset, title, labelSize, labelWeight),
    ];
  });
}

function primitives() {
  return [
    label(37, 18, 'Start with a small set of primitive components that can be combined and nested.', 20.5),
    card(36.5, 41.5, 1030, 654, 22),
    ...primitiveTiles({
      columns: [54, 390, 725], rows: [59, 177, 294, 412, 529], centers: [217, 552, 887],
      width: 324, height: row => row === 4 ? 107 : 106, iconSize: 27, iconYOffset: 20,
      iconStroke: 2.75, labelSize: 19.5, labelYOffset: 83, fill: neutralFill, radius: 12,
    }),
    centered(552, 672, '15 composable UI primitives', 19.1, 400, muted),
  ];
}

function tags(y, options, hasContinuation = false) {
  return options.flatMap(([text, x, width], index) => {
    const next = options[index + 1];
    const dot = next ? (x + width + next[1]) / 2 : x + width + 9;
    const items = [
      rectangle(x, y, width, 25, 4.5, neutralFill),
      label(x + 4.5, y + 19, text, 19.5, { font: 'mono' }),
    ];
    if (next || hasContinuation) items.push(centered(dot, y + 19, '·', 19.5));
    return items;
  });
}

function architectureStages() {
  const stages = [
    {
      y: 51, glyph: 'sprout', tone: green, soft: '#eef7f1',
      title: 'Stage 1 — Foundation', line: 'Start here.',
      description: 'Business operations, persistent data and typed input.',
      rows: [[136, [['Models', 113, 81], ['Actions', 211, 93], ['Data', 321, 58], ['Enums', 396, 70], ['Exceptions', 483, 129]]]],
    },
    {
      y: 255, glyph: 'layers', tone: blue, soft: '#eff5ff',
      title: 'Stage 2 — Growing complexity', line: 'Introduce as business rules grow.',
      description: 'Reusable logic, stronger business modeling and data access.',
      rows: [
        [340, [['Services', 113, 105], ['Rules', 235, 69], ['Policies', 321, 105], ['ValueObjects', 443, 152], ['QueryBuilders', 612, 164], ['Queries', 793, 93]], true],
        [376, [['Collections', 113, 140], ['Casts', 270, 70]]],
      ],
    },
    {
      y: 495, glyph: 'network', tone: '#8b5cf6', soft: '#f6f2ff',
      title: 'Stage 3 — Complex application', line: 'Introduce when workflows and integrations grow.',
      description: 'Business communication, lifecycle management and external boundaries.',
      rows: [
        [580, [['Events', 113, 81], ['Listeners', 211, 117], ['Contracts', 345, 117], ['States', 479, 81], ['Transitions', 577, 140], ['Workflows', 734, 117], ['Strategies', 868, 129]], true],
        [616, [['Factories', 113, 116], ['Mappers', 246, 94]]],
      ],
    },
    {
      y: 735, glyph: 'building', tone: orange, soft: '#fdf4ed',
      title: 'Stage 4 — Specialized enterprise patterns', line: 'Introduce only when specifically justified.',
      description: 'Advanced consistency, reporting, persistence and long-running processes.',
      rows: [
        [820, [['Aggregates', 113, 127], ['Entities', 258, 104], ['Repositories', 380, 151], ['Specifications', 549, 175], ['ReadModels', 742, 127], ['Projectors', 887, 128]], true],
        [857, [['Reactors', 113, 104], ['ProcessManagers', 235, 186], ['IntegrationEvents', 439, 210]]],
      ],
    },
  ];
  return [
    card(30.5, 33.5, 1030, 902, 21),
    ...[226, 466, 706.5].map((y, index) => rule(48, y, 1043, y, border, index === 2 ? 1 : 2)),
    ...stages.flatMap(({ y, glyph, tone, soft, title, line, description, rows }, index) => [
      rectangle(48, y, 53, 53, 18, soft),
      icon(glyph, 62.5, y + 14.5, 24, tone, 2.25),
      label(113, y + 25, title, 20.5, { weight: 600 }),
      label(113, y + (index === 3 ? 65 : 64), line, 20.25),
      ...rows.flatMap(([rowY, values, hasContinuation]) => tags(rowY, values, hasContinuation)),
      label(113, [192, 432, 672, 912][index], description, 19.05, { fill: muted }),
    ]),
  ];
}

function sharedDomains() {
  const interfaces = [
    ['Advertiser', 'Dashboard'], ['Media brand', 'Dashboard'], ['Admin', 'Panel'],
    ['Marketplace', 'Website'], ['Mobile', 'API'], ['External', 'Webhooks'],
  ];
  const domains = ['Sponsorships', 'Campaigns', 'Payments', 'MediaBrands', 'Advertisers', 'Analytics'];
  return [
    label(37, 18, 'The same business domains can power many different applications.', 20.5),
    card(32.5, 45.5, 1030, 753, 23),
    ...interfaces.flatMap(([title, line], index) => {
      const x = 64.5 + (index % 3) * 327.75;
      const y = index < 3 ? 76.5 : 220;
      return [
        rectangle(x, y, 310.5, 126, 15.5, '#f0f5ff', blue, 3),
        centered(x + 155.25, y + 49, title, 31.5, 700),
        centered(x + 155.25, y + 90, line, 29.5),
      ];
    }),
    solidPath('M 219.5 346 L 219.5 404.5 L 875.5 404.5 L 875.5 346 M 547.5 346 L 547.5 469 M 536 453 L 547.5 469 L 559 453', connector, 4),
    rectangle(64.5, 471.5, 966, 255, 24, '#eef7f6', teal, 3),
    centered(547.5, 527, 'Shared business domains', 35, 700, teal),
    ...domains.flatMap((name, index) => {
      const x = 85 + (index % 3) * 313.25;
      const y = index < 3 ? 554 : 633;
      return [
        rectangle(x, y, 299.25, 67.5, 12, '#e4f2f0', '#74bab1', 3),
        centered(x + 149.625, y + 44, name, 29.5, 500),
      ];
    }),
    label(50.5, 776, 'Multiple interfaces. One implementation of business logic.', 19.1, { fill: muted }),
  ];
}

function queryComparison() {
  const process = [
    {
      x: 70.5, column: 'QueryBuilder', steps: ['10,000 records in DB', 'SQL filters records', 'Retrieve 100 records'],
      result: 'Filter before loading', resultColor: teal,
    },
    {
      x: 579.5, column: 'Collection', steps: ['10,000 records in DB', 'Load 10,000 into PHP', 'PHP filters to 100'],
      result: 'Filter after loading', resultColor: orange,
    },
  ];
  const stepY = [164.25, 310.5, 456.5];
  return [
    card(32.5, 29.5, 1030, 668, 18),
    label(50.5, 75, 'QueryBuilder vs. Collection', 27.75, { weight: 600 }),
    ...process.flatMap(({ x, column, steps, result, resultColor }, index) => {
      const cx = x + 222.75;
      const fills = ['#eff1f3', index === 0 ? '#ecf5f4' : '#fcf3eb', '#eef7f6'];
      const strokes = [connector, resultColor, teal];
      return [
        centered(cx, 132, column, 33, 700),
        rule(cx, 266.5, cx, 310.5, connector, 3),
        rule(cx, 412.5, cx, 456.5, connector, 3),
        ...steps.flatMap((text, step) => [
          rectangle(x, stepY[step], 445, 102.5, 15, fills[step], strokes[step], 3),
          centered(cx, stepY[step] + 61.5, text, 31, 500),
        ]),
        centered(cx, 618, result, 30, 500, resultColor),
      ];
    }),
    label(50.5, 675, 'Illustrative example. Prefer SQL filtering for large datasets.', 19.1, { fill: muted }),
  ];
}

function cacheLayers() {
  const levels = [
    { title: 'L1 — Request memory', body: 'Reuse content already loaded in this request.', side: 'Fastest', y: 50, fill: '#f1f8f3', tint: green, iconName: 'chip' },
    { title: 'L2 — Redis', body: 'Shared cache across requests and servers.', side: 'Fast', y: 200, fill: '#fdf7f1', tint: orange, iconName: 'bolt' },
    { title: 'L3 — PostgreSQL', body: 'Permanent, authoritative storage.', y: 350, fill: '#f3f7ff', tint: blue, iconName: 'database' },
  ];
  return [
    card(38.5, 32.5, 1030, 541, 23),
    ...levels.flatMap(({ title, body, side, y, fill, tint, iconName }) => [
      rectangle(56, y, 995, 93, 17, fill),
      icon(iconName, 76, y + 33, 28, tint, 2.65),
      label(118, y + 42, title, 20.5, { weight: 600 }),
      label(118, y + 71, body, 19.1, { fill: muted }),
      ...(side ? [label(1034.5, y + 54, side, 17.5, {
        fill: iconName === 'chip' ? '#006e2b' : tint, anchor: 'end',
      })] : []),
    ]),
    centered(536.5, 175, 'Not loaded', 19.5, 400, muted),
    icon('arrow', 602, 159, 14, muted, 1.95),
    centered(537, 325, 'Cache miss', 19.5, 400, muted),
    icon('arrow', 604, 308.5, 14, muted, 1.95),
    icon('arrow', 546.5, 458, 14, muted, 1.95),
    rectangle(56, 499, 995, 57, 12, neutralFill),
    centered(553.5, 536, 'Resolve translation or fallback', 20.5, 600),
  ];
}

export default [
  { id: 'viz-01', title: 'Layout and visualization components', width: 1104, height: 1668, background: white, elements: overview() },
  { id: 'viz-02', title: 'Composable UI primitives', width: 1110, height: 720, background: white, elements: primitives() },
  { id: 'viz-03', title: 'Application architecture stages', width: 1084, height: 950, background: white, elements: architectureStages() },
  { id: 'viz-04', title: 'Shared business domains', width: 1112, height: 818, background: white, elements: sharedDomains() },
  { id: 'viz-05', title: 'QueryBuilder vs. Collection', width: 1106, height: 712, background: white, elements: queryComparison() },
  { id: 'viz-06', title: 'Translation cache layers', width: 1104, height: 604, background: white, elements: cacheLayers() },
];
