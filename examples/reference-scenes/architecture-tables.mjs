import {
  bar,
  card,
  centered,
  colors,
  glyph,
  line,
  path,
  rect,
  scene,
  text,
} from './scene-layout.mjs';

const { ink, muted: quiet, connector: arrow, teal } = colors;
const subtle = '#5f6365';
const green = '#01692b';
const system = { font: 'sans' };

const fitted = (x, y, content, size, textLength, options = {}) =>
  text(x, y, content, size, { ...system, textLength, ...options });
const middle = (x, y, content, size, textLength, options = {}) =>
  centered(x, y, content, size, { ...system, textLength, ...options });

const capabilityColumns = [
  { title: 'Laravel', start: 494, center: 546, textLength: 71 },
  { title: 'Ecotone', start: 632, center: 689, textLength: 78 },
  { title: 'Modular', start: 779, center: 838, textLength: 79 },
  { title: 'Enso', start: 927, center: 966, textLength: 50 },
  { title: 'Apiato', start: 1034, center: 1082, textLength: 64 },
  { title: 'Temporal', start: 1161, center: 1227, textLength: 90 },
  { title: 'Durable WF', start: 1325, center: 1403, textLength: 113 },
];
const capabilities = [
  ['Dependency injection', 211, ['N', 'N', 'P', 'N', 'I', '—', 'I']],
  ['Modular bounded contexts', 258, ['P', 'P', 'N', 'N', 'P', '—', '—']],
  ['Clean / Hexagonal conventions', 299, ['P', 'P', 'P', 'P', '—', '—', '—']],
  ['Commands, queries, handlers', 289, ['P', 'N', '—', 'P', '—', '—', '—']],
  ['DDD aggregates', 162, ['—', 'N', '—', '—', '—', '—', '—']],
  ['CQRS', 58, ['P', 'N', '—', '—', '—', '—', '—']],
  ['Event sourcing', 144, ['—', 'N', '—', '—', '—', '—', '—']],
  ['Read-model projections', 233, ['—', 'N', '—', '—', '—', '—', '—']],
  ['Transactional outbox', 204, ['—', 'N', '—', '—', '—', '—', '—']],
  ['Message deduplication', 224, ['P', 'N', '—', '—', '—', '—', '—']],
  ['Event-driven execution', 224, ['N', 'N', 'I', 'N', 'I', 'P', 'P']],
  ['Distributed service bus', 226, ['I', 'Paid', '—', '—', '—', '—', '—']],
];
const statusColor = {
  N: green,
  P: '#913b0f',
  I: '#0169cc',
  Paid: '#913b0f',
  '—': quiet,
};

function coreArchitecture() {
  const tableLeft = 62;
  const tableRight = 1482;
  const lineY = 199;
  const rowHeight = 62;
  const fontSize = 21;
  return scene(
    'patterns-01',
    '6.1 Core architecture',
    1536,
    1058,
    [
      card(37, 37, 1470, 990, { radius: 24 }),
      fitted(tableLeft, 104, '6.1 Core architecture', 41, 399, { weight: 610 }),
      fitted(tableLeft - 1, 175, 'Capability', fontSize, 99, { weight: 500 }),
      ...capabilityColumns.map((column) =>
        fitted(column.start, 175, column.title, fontSize, column.textLength, {
          weight: 500,
        }),
      ),
      ...capabilities.flatMap(([name, width, values], index) => {
        const y = lineY + index * rowHeight;
        return [
          line(tableLeft, y, tableRight, y, '#f4f4f4', 2),
          fitted(tableLeft - 1.4, y + 38, name, fontSize, width, {
            weight: 435,
          }),
          ...values.map((value, column) =>
            centered(capabilityColumns[column].center, y + 38, value, 21, {
              ...system,
              fill: statusColor[value],
              weight: value === '—' ? 365 : 457,
            }),
          ),
        ];
      }),
      fitted(
        tableLeft - 1,
        994,
        'Modular refers to InterNACHI or nWidart. Module placement alone does not enforce DDD boundaries.',
        28,
        1304,
        { fill: quiet },
      ),
    ],
    {
      description:
        'A capability matrix for Laravel, Ecotone, Modular, Enso, Apiato, Temporal, and Durable WF.',
    },
  );
}

const platform = [
  ['server', 'Laravel', 'Core application runtime', 105, 315],
  [
    'layers',
    'Ecotone',
    'Enterprise domain and messaging architecture',
    117,
    600,
  ],
  ['boxes', 'InterNACHI Modular', 'Bounded-context organization', 289, 392],
  ['box', 'Spatie', 'Reusable business infrastructure', 94, 424],
  [
    'layout-dashboard',
    'Filament',
    'Administration and operations interface',
    126,
    509,
  ],
  [
    'workflow',
    'Temporal',
    'Distributed durable execution, when justified',
    134,
    577,
  ],
  ['db', 'PostgreSQL + Redis', 'Persistence, caching and queues', 285, 426],
  [
    'shield',
    'Keycloak / WorkOS',
    'Enterprise identity, when required',
    271,
    431,
  ],
  [
    'square-activity',
    'OpenTelemetry + Sentry',
    'Observability and error management',
    352,
    473,
  ],
  [
    'circle-check',
    'Deptrac + Larastan + Pest',
    'Architecture governance and quality',
    377,
    466,
  ],
];

function platformRecommendation() {
  const top = 148;
  const pitch = 109.1;
  return scene(
    'patterns-02',
    'Recommended Enterprise Laravel Platform',
    1542,
    1286,
    [
      card(27, 32, 1470, 1213, {
        radius: 30,
        fill: '#feffff',
        stroke: '#ebeced',
      }),
      fitted(61, 112, 'Recommended Enterprise Laravel Platform', 50, 1002, {
        weight: 605,
      }),
      ...platform.flatMap(
        ([icon, name, description, nameLength, detailLength], index) => {
          const y = Math.round(top + index * pitch);
          return [
            rect(60, y, 80, 80, { radius: 17, fill: '#f4f5f6' }),
            ...glyph(icon, 81.5, y + 21.5, 37, ink, 2.1),
            ...(icon === 'shield'
              ? [path(`M96 ${y + 40}l3 4 5-7`, ink, 3)]
              : []),
            fitted(163, y + 32, name, 30, nameLength, { weight: 600 }),
            fitted(163.5, y + 74, description, 28, detailLength, {
              fill: subtle,
            }),
          ];
        },
      ),
    ],
    {
      description:
        'A ten-layer Laravel platform stack from application runtime through architecture governance and quality.',
    },
  );
}

const recallMeasurements = [
  {
    phase: 'Before optimization',
    percent: '73.3%',
    label: 'Before — 11/15 references',
    count: 11,
    x: 53,
    labelWidth: 252,
    numberWidth: 211,
    lineWidth: 331,
    barY: 325,
    accent: subtle,
    fill: arrow,
  },
  {
    phase: 'After optimization',
    percent: '100%',
    label: 'After — 15/15 references',
    count: 15,
    x: 792,
    labelWidth: 228,
    numberWidth: 190,
    lineWidth: 316,
    barY: 401,
    accent: green,
    fill: '#17a34a',
  },
];

function recallComparison() {
  return scene(
    'patterns-03',
    'Seeded lexical retrieval recall@5',
    1544,
    552,
    [
      card(21, 27, 1470, 491, {
        radius: 29,
        fill: '#feffff',
        stroke: '#ebeced',
      }),
      fitted(54, 88, 'Seeded lexical retrieval recall@5', 27, 416, {
        fill: subtle,
      }),
      path('M745 188H765M757 180L765 188L757 196', subtle, 3.4),
      ...recallMeasurements.flatMap((row) => [
        fitted(row.x + 1.5, 147, row.phase, 26.5, row.labelWidth, {
          fill: subtle,
        }),
        fitted(row.x, 241, row.percent, 72, row.numberWidth, {
          fill: row.accent,
          weight: 575,
        }),
        fitted(54.5, row.barY - 16.5, row.label, 27, row.lineWidth, {
          fill: subtle,
        }),
        ...bar(54, row.barY, 1404, 24, row.count, 15, {
          fill: row.fill,
          track: '#f2f3f4',
          end: 'square',
        }),
      ]),
      fitted(
        52,
        477,
        'This is a small seeded regression evaluation, not an independent production retrieval benchmark.',
        27,
        1255,
        { fill: subtle },
      ),
    ],
    {
      description:
        'The seeded comparison shows 11 of 15 references before optimization and 15 of 15 after. It is not an independent production benchmark.',
    },
  );
}

const validationRows = [
  [
    'Structural validation',
    'Documents, metadata, references, schemas and indexes',
    'Passed',
    288,
    730,
    100,
  ],
  [
    'Reference contract tests',
    'Planning, retrieval, evidence and completion',
    '42/42',
    357,
    569,
    82,
  ],
  [
    'Mandatory routing scenarios',
    'Risk floors, applicability and required knowledge',
    '14/14',
    412,
    628,
    82,
  ],
  [
    'Adversarial package checks',
    'Deliberate corruption and invalid records rejected',
    '8/8',
    401,
    647,
    46,
  ],
  [
    'Seeded retrieval evaluation',
    'Expected references found within top 5 results',
    '15/15',
    388,
    610,
    82,
  ],
  [
    'Independent ZIP extraction',
    'All validation commands rerun successfully',
    'Passed',
    388,
    556,
    100,
  ],
  [
    'Deterministic index regeneration',
    'Byte-for-byte reproducibility',
    'Passed',
    469,
    371,
    100,
  ],
];

function validationSummary() {
  const top = 85;
  const pitch = 109;
  return scene(
    'patterns-04',
    'Validation summary',
    1518,
    846,
    [
      card(23, 25, 1470, 790, { radius: 24 }),
      ...validationRows.flatMap(
        (
          [title, summary, result, titleWidth, summaryWidth, resultWidth],
          index,
        ) => {
          const baseline = top + index * pitch;
          return [
            ...glyph('circle-check', 48.5, baseline - 9, 34, green, 2.2),
            fitted(100, baseline, title, 30, titleWidth, { weight: 620 }),
            fitted(100.5, baseline + 41.5, summary, 28.5, summaryWidth, {
              fill: quiet,
              font: 'inter',
              weight: 280,
            }),
            fitted(1468, baseline + 18.3, result, 30, resultWidth, {
              fill: green,
              anchor: 'end',
              weight: 420,
            }),
          ];
        },
      ),
    ],
    {
      description:
        'Seven release-validation results reported in the example screenshot.',
    },
  );
}

const lifecycleStages = [
  {
    x: 560,
    y: 92.5,
    fill: '#eceef0',
    tone: '#64758b',
    label: 'Draft',
    textWidth: 123,
  },
  {
    x: 560,
    y: 389.5,
    fill: '#e8effe',
    tone: '#3c82f6',
    label: 'Issued',
    textWidth: 153,
  },
  {
    x: 71.5,
    y: 686.5,
    fill: '#fce6e6',
    tone: '#dc2625',
    label: 'Cancelled',
    textWidth: 230,
  },
  {
    x: 560,
    y: 686.5,
    fill: '#faefe4',
    tone: '#d97708',
    label: 'Overdue',
    textWidth: 194,
  },
  {
    x: 1048,
    y: 686.5,
    fill: '#e7f3e9',
    tone: '#17a34a',
    label: 'Paid',
    textWidth: 102,
  },
];
const transitions = [
  {
    d: 'M560 162.5H279V686M262 660L279 686L296 660',
    label: ['Cancel', 97, 342, 131],
  },
  { d: 'M768 234V390M751 363L768 390L785 363', label: ['Issue', 814, 316, 97] },
  { d: 'M560 459H371V686M354 660L371 686L388 660' },
  {
    d: 'M768 531V686M751 660L768 686L785 660',
    label: ['Past due', 814, 609, 160],
  },
  {
    d: 'M977 459H1257V686M1240 660L1257 686L1274 660',
    label: ['Pay', 1203, 417, 65],
  },
  { d: 'M977 756H1048M1023 739L1048 756L1023 773' },
];

function invoiceLifecycle() {
  return scene(
    'patterns-05',
    'Illustrative invoice lifecycle',
    1550,
    1078,
    [
      card(33, 46, 1470, 990, { radius: 24 }),
      ...lifecycleStages.flatMap((stage) => [
        card(stage.x, stage.y, 416, 141.5, {
          radius: 28,
          fill: stage.fill,
          stroke: stage.tone,
          strokeWidth: 4,
        }),
        middle(
          stage.x + 208,
          stage.y + (stage.y < 100 ? 87.5 : 86.5),
          stage.label,
          46,
          stage.textWidth,
          { fill: stage.tone, weight: 700 },
        ),
      ]),
      ...transitions.flatMap(({ d, label }) => [
        path(d, arrow, 6.3),
        ...(label
          ? [
              fitted(label[1], label[2], label[0], 36.5, label[3], {
                weight: 455,
              }),
            ]
          : []),
      ]),
      middle(769, 952, 'Illustrative invoice lifecycle', 43, 551, {
        fill: '#6e6e6e',
        weight: 500,
      }),
    ],
    {
      description:
        'Draft can be issued or cancelled. An issued invoice can be paid, cancelled, or become overdue. An overdue invoice can be paid.',
    },
  );
}

const aggregateMembers = [
  {
    x: 115.5,
    title: 'InvoiceItem',
    role: 'Entity',
    titleWidth: 269,
    roleWidth: 106,
  },
  {
    x: 579,
    title: 'Money',
    role: 'Value object',
    titleWidth: 154,
    roleWidth: 229,
  },
  {
    x: 1042.5,
    title: 'TaxRate',
    role: 'Value object',
    titleWidth: 190,
    roleWidth: 229,
  },
];

function invoiceAggregate() {
  const midpoint = 774;
  return scene(
    'patterns-06',
    'Invoice aggregate boundary',
    1560,
    1074,
    [
      card(39, 39, 1470, 990, { radius: 24 }),
      rect(84.5, 84.5, 1379, 894, {
        radius: 46,
        fill: '#f7fbfb',
        stroke: teal,
        strokeWidth: 4,
        dash: '20 18',
      }),
      middle(midpoint, 168, 'Invoice aggregate boundary', 45.5, 651, {
        fill: teal,
        weight: 700,
      }),
      card(444.5, 232.5, 659, 216, {
        radius: 25,
        fill: '#dfeeed',
        stroke: teal,
        strokeWidth: 4,
      }),
      middle(midpoint, 309, 'Invoice', 49, 183, { weight: 700 }),
      middle(midpoint - 1.5, 381, 'Aggregate root', 42, 305, { weight: 500 }),
      path('M774 449V624M310.5 624V532H1238V624', arrow, 6.2),
      ...aggregateMembers.flatMap((member) => [
        card(member.x, 624, 390, 200, {
          radius: 24,
          fill: '#ebf0f2',
          stroke: '#64758b',
          strokeWidth: 4,
        }),
        middle(member.x + 195, 702, member.title, 45, member.titleWidth, {
          weight: 700,
        }),
        middle(member.x + 194, 770, member.role, 37.5, member.roleWidth, {
          weight: 455,
        }),
      ]),
      middle(
        midpoint - 2,
        916,
        'Changes controlled through the aggregate root',
        41.5,
        955,
        { weight: 475 },
      ),
    ],
    {
      description:
        'The Invoice aggregate root owns an InvoiceItem entity and the Money and TaxRate value objects.',
    },
  );
}

export default [
  coreArchitecture(),
  platformRecommendation(),
  recallComparison(),
  validationSummary(),
  invoiceLifecycle(),
  invoiceAggregate(),
];
