const white = '#ffffff';
const ink = '#0d0d0d';
const border = '#ececec';
const muted = '#5e6264';
const blue = '#3c82f6';
const green = '#17a34a';

const box = (
  x,
  y,
  width,
  height,
  radius,
  fill = white,
  stroke,
  strokeWidth,
  dash,
) => ({
  type: 'rect',
  x,
  y,
  width,
  height,
  radius,
  fill,
  ...(stroke ? { stroke, strokeWidth } : {}),
  ...(dash ? { dash } : {}),
});
const segment = (x1, y1, x2, y2, stroke, strokeWidth = 2) => ({
  type: 'line',
  x1,
  y1,
  x2,
  y2,
  stroke,
  strokeWidth,
});
const trace = (d, stroke, strokeWidth = 2, fill = 'none') => ({
  type: 'path',
  d,
  fill,
  stroke,
  strokeWidth,
});
const ring = (cx, cy, r, stroke, strokeWidth) => ({
  type: 'circle',
  cx,
  cy,
  r,
  fill: 'none',
  stroke,
  strokeWidth,
});
const text = (x, y, text, size, options = {}) => ({
  type: 'text',
  x,
  y,
  text,
  size,
  fill: ink,
  ...options,
});
const centered = (x, y, value, size, options) =>
  text(x, y, value, size, { ...options, anchor: 'middle' });
const frame = (x, y, width, height, radius, strokeWidth = 2) =>
  box(x, y, width, height, radius, white, border, strokeWidth);
const down = (x, top, bottom, color = muted, wing = 5, strokeWidth = 2) =>
  trace(
    `M${x} ${top}V${bottom}M${x - wing} ${bottom - wing}L${x} ${bottom}L${x + wing} ${bottom - wing}`,
    color,
    strokeWidth,
  );
const refresh = (x, y, r, color, strokeWidth = 2) =>
  trace(
    `M${x + r} ${y - r}V${y - r / 3}H${x + r / 3}M${x + r} ${y - r / 3}A${r} ${r} 0 0 0 ${x - r} ${y}` +
      `M${x - r} ${y + r}V${y + r / 3}H${x - r / 3}M${x - r} ${y + r / 3}A${r} ${r} 0 0 0 ${x + r} ${y}`,
    color,
    strokeWidth,
  );
const scene = (id, title, width, height, elements) => ({
  id,
  title,
  width,
  height,
  background: white,
  elements,
});

function controlPlane() {
  const shade = '#616164';
  const dualArrow = (y) => [
    down(783, y, y + 22, shade, 5.5, 2.6),
    trace(
      `M797 ${y + 22}V${y}M791.5 ${y + 5.5}L797 ${y}L802.5 ${y + 5.5}`,
      shade,
      2.6,
    ),
  ];
  const tiles = (rows, ys) =>
    rows.flatMap((row, index) =>
      row.flatMap((name, column) => {
        const x = [106, 798][column];
        const y = ys[index];
        return [
          box(x, y, 676, 72, 16, '#f5f5f6'),
          centered(x + 338, y + 46, name, 29, {
            weight: 450,
            letterSpacing: 0.35,
          }),
        ];
      }),
    );
  return scene('engineering-01', 'Engineering control plane', 1586, 1852, [
    frame(55, 28, 1470, 1798, 27),
    frame(81, 55, 1418, 141, 16),
    centered(790, 114, 'Human Intent', 30, {
      weight: 600,
      letterSpacing: 0.55,
    }),
    centered(
      790,
      164,
      'Objectives · Requirements · Constraints · Authority',
      29,
      { fill: shade, letterSpacing: 0.56 },
    ),
    down(790, 221, 238, shade, 6, 2.6),
    box(81, 280, 1418, 469, 24, white, blue, 2),
    centered(790, 347, 'Engineering Control Plane', 42, { weight: 650 }),
    centered(790, 401, 'Deterministic harness — source of authority', 29, {
      fill: shade,
      letterSpacing: 0.53,
    }),
    segment(106, 443, 1474, 443, border),
    ...tiles(
      [
        ['Policy Engine', 'Task Contracts'],
        ['Workflow Controller', 'Context Manager'],
        ['Permission Manager', 'State Manager'],
      ],
      [476, 564, 652],
    ),
    ...dualArrow(771),
    frame(81, 831, 1418, 144, 24),
    centered(790, 891, 'AI Reasoning & Execution Agent', 30.5, {
      weight: 600,
      letterSpacing: 0.37,
    }),
    centered(790, 941, 'Inspect · Reason · Plan · Implement · Diagnose', 29, {
      fill: shade,
      letterSpacing: 0.57,
    }),
    ...dualArrow(997),
    frame(81, 1057, 1418, 278, 24),
    centered(790, 1122, 'Controlled Execution Environment', 38.8, {
      weight: 650,
    }),
    ...tiles(
      [
        ['Filesystem & Git', 'Terminal & Tools'],
        ['Project Knowledge', 'Application Runtime'],
      ],
      [1150, 1238],
    ),
    down(790, 1360, 1377, shade, 6, 2.6),
    box(81, 1418, 1418, 317, 24, white, green, 2),
    centered(790, 1485, 'Independent Verification', 42, { weight: 650 }),
    centered(790, 1539, 'Tests · Diff analysis · Policy checks · Review', 29, {
      fill: shade,
      letterSpacing: 0.58,
    }),
    segment(106, 1580, 1474, 1580, border),
    ring(407, 1637, 10, '#01692b', 2.2),
    trace('M403 1637l3 3 5-6', '#01692b', 2.2),
    text(429, 1648, 'Pass', 30, { weight: 600, fill: '#01692b' }),
    centered(444, 1700, 'Validated checkpoint', 29, { letterSpacing: 0.55 }),
    ring(1108, 1637, 10, '#911e1b', 2.2),
    trace('M1104 1633l8 8m0-8-8 8', '#911e1b', 2.2),
    text(1130, 1648, 'Fail', 30, { weight: 600, fill: '#911e1b' }),
    centered(1136, 1700, 'Repair, reassess or stop', 29, {
      letterSpacing: 0.69,
    }),
    refresh(502, 1766, 8, shade, 2.4),
    text(532, 1780, 'Evidence feeds the next development cycle', 29, {
      fill: shade,
      letterSpacing: 0.53,
    }),
  ]);
}

function requirementsLoop() {
  const x = 543.5;
  const body = (cx, y, value) => centered(cx, y, value, 20, { fill: muted });
  const title = (cx, y, value) => centered(cx, y, value, 21.5, { weight: 650 });
  const fill = '#f2f3f4';
  const tiles = (ys, values) =>
    values.flatMap((value, index) => {
      const column = index % 2;
      const y = ys[Math.floor(index / 2)];
      const left = [64, 549][column];
      return [
        box(left, y, 474, 51, 9, fill),
        centered(left + 237, y + 32.5, value, 20, { weight: 450 }),
      ];
    });
  return scene(
    'engineering-02',
    'Continuous engineering feedback loop',
    1080,
    1696,
    [
      frame(28.5, 14.5, 1030, 1655, 22, 1.2),
      frame(46.5, 32.5, 491, 144, 12, 1.2),
      frame(549.5, 32.5, 491, 144, 12, 1.2),
      trace(
        'M287 63v8a2 2 0 0 0 2 2h10M282 67v9a2 2 0 0 0 2 2h10M292 52h6l5 5v8h-11zM298 52v6h5',
        ink,
        2.5,
      ),
      trace('M785 70a10 10 0 1 1 4 3l-5 2z', ink, 2.5),
      title(292, 120, 'Large specification'),
      body(292, 154, 'Complete feature or product'),
      title(795, 120, 'Small requirement'),
      body(795, 154, 'Individual task or change'),
      down(x, 195, 208, ink, 5, 2.5),
      box(46, 234, 995, 99, 12, fill),
      title(x, 276, '1. Requirement intake'),
      body(x, 311, 'Understand intent, constraints and acceptance criteria'),
      down(x, 350, 361, ink, 4.5, 2.5),
      frame(46.5, 389.5, 994, 254, 12, 1.2),
      text(66, 432, '2. Architecture intelligence', 21.5, { weight: 650 }),
      ...tiles(
        [452, 514, 576],
        [
          'Domain map',
          'Existing capabilities',
          'Dependency graph',
          'Architecture decisions',
          'Data ownership',
          'System contracts',
        ],
      ),
      down(x, 660, 672, ink, 4.5, 2.5),
      box(46.5, 700.5, 994, 100, 12, '#f7fbfa', '#0d9488', 1.2),
      title(x, 743, '3. Architecture decision engine'),
      body(x, 778, 'Reuse · Extend · Consolidate · Introduce · Remove'),
      down(x, 817, 829, ink, 4.5, 2.5),
      frame(46.5, 857.5, 994, 100, 12, 1.2),
      title(x, 900, '4. Change planning'),
      body(
        x,
        935,
        'Target design, dependencies, affected areas and implementation sequence',
      ),
      down(x, 974, 986, ink, 4.5, 2.5),
      box(46, 1015, 995, 99, 12, fill),
      title(x, 1057, '5. Implementation agents'),
      body(x, 1092, 'Execute approved, coherent changes'),
      down(x, 1130, 1142, ink, 4.5, 2.5),
      frame(46.5, 1170.5, 994, 253, 12, 1.2),
      text(66, 1213, '6. Verification', 21.5, { weight: 650 }),
      ...tiles(
        [1233, 1295, 1356],
        [
          'Business correctness',
          'Architecture fitness',
          'Integration tests',
          'Failure recovery',
          'Security & integrity',
          'Complexity impact',
        ],
      ),
      down(x, 1442, 1454, ink, 4.5, 2.5),
      frame(46.5, 1481.5, 994, 133, 12, 1.2),
      refresh(x, 1513, 8.5, '#01692b', 2.3),
      title(x, 1557, '7. Architecture reconciliation'),
      body(
        x,
        1592,
        "Update the system's architectural knowledge to reflect the implemented change",
      ),
      text(
        46.5,
        1646,
        'One continuous engineering feedback loop, regardless of how requirements arrive.',
        20,
        { fill: muted },
      ),
    ],
  );
}

function repairLoop() {
  const gray = '#979797';
  const red = '#dc2625';
  const gold = '#d97708';
  const x = 488;
  const blocks = [53.5, 194.5, 334.5, 475, 615.5];
  return scene(
    'engineering-03',
    'Verification and bounded repair',
    1224,
    1246,
    [
      frame(16.5, 17.5, 1177, 1212, 20, 1.2),
      ...blocks.flatMap((y, index) => [
        box(197, y, 582, 97, 19, '#f0f5ff', '#86b0fa', 3.8),
        centered(
          x,
          [118, 258, 399, 540, 680][index],
          ['DISCOVER', 'PLAN', 'IMPLEMENT', 'VERIFY', 'REVIEW'][index],
          38.5,
          { weight: 700 },
        ),
        index < 4
          ? segment(x, y + 97, x, blocks[index + 1], gray, 3.3)
          : segment(x, y + 97, x, 756, gray, 3.3),
      ]),
      trace('M488 756L718 856L488 956L257 856Z', gold, 3.3, '#fcf3eb'),
      centered(486, 846, 'Quality gates', 34, {
        weight: 550,
        letterSpacing: 0.4,
      }),
      centered(x, 886, 'passed?', 34, { weight: 550, letterSpacing: 0.4 }),
      trace('M718 856H973V381H779M798 365L779 381L798 397', red, 5),
      centered(1010, 632, 'No — bounded repair', 31, {
        fill: red,
        weight: 500,
        rotate: -90,
        letterSpacing: 0.5,
      }),
      segment(x, 957, x, 1037, green, 4.7),
      centered(557, 1000, 'Yes', 31, { fill: green, weight: 500 }),
      box(197, 1040, 582, 104, 20, '#e7f3e9', green, 3.8),
      centered(x, 1108, 'COMPLETE', 39, { fill: green, weight: 700 }),
      text(
        36,
        1204,
        'Exceeding the repair budget transitions to BLOCKED or INCOMPLETE, never a false success.',
        22,
        { fill: muted, letterSpacing: 0.08 },
      ),
    ],
  );
}

function requirementDecision() {
  const nodeFill = '#deecf8';
  const nodeLine = '#d0dee9';
  const labelColor = '#0169cc';
  const gray = '#868887';
  const stages = [
    [489, 170, 300, 96, [[227, 'New requirement']]],
    [424, 330, 430, 96, [[387, 'Load relevant project context']]],
    [
      429,
      490,
      420,
      102,
      [
        [538, 'Review existing architecture'],
        [562, 'and database'],
      ],
    ],
    [
      527,
      922,
      350,
      102,
      [
        [970, 'Evaluate architectural'],
        [994, 'changes'],
      ],
    ],
    [
      548,
      1088,
      308,
      102,
      [
        [1136, 'Review and revise'],
        [1160, 'specification'],
      ],
    ],
    [418, 1254, 426, 96, [[1311, 'Prepare implementation plan']]],
    [463, 1414, 336, 96, [[1471, 'Create scoped tasks']]],
    [448, 1574, 366, 96, [[1631, 'Implement and validate']]],
    [
      480,
      1734,
      302,
      102,
      [
        [1782, 'Reconcile project'],
        [1807, 'documentation'],
      ],
    ],
  ];
  return scene(
    'engineering-04',
    'What happens when a new requirement arrives?',
    1218,
    1870,
    [
      text(44, 72, '6. What happens when a new requirement arrives?', 41, {
        weight: 700,
      }),
      text(
        44,
        121,
        'This is arguably the most important part of the harness.',
        24.5,
      ),
      down(639, 265, 318, gray, 5.2, 1.65),
      down(639, 425, 478, gray, 5.2, 1.65),
      down(639, 591, 644, gray, 5.2, 1.65),
      down(702, 751, 909, gray, 5.2, 1.65),
      down(702, 1023, 1076, gray, 5.2, 1.65),
      down(702, 1189, 1242, gray, 5.2, 1.65),
      trace(
        'M576 750V774Q576 784 566 784H436Q426 784 426 794V1212Q426 1222 436 1222H550Q560 1222 560 1232V1244M555 1239L560 1244L565 1239',
        gray,
        1.65,
      ),
      down(631, 1349, 1402, gray, 5.2, 1.65),
      down(631, 1509, 1562, gray, 5.2, 1.65),
      down(631, 1669, 1722, gray, 5.2, 1.65),
      ...stages.flatMap(([x, y, w, h, rows]) => [
        box(x, y, w, h, 26, nodeFill, nodeLine, 1.8),
        ...rows.map(([baseline, label]) =>
          centered(x + w / 2, baseline, label, 23.2, {
            fill: labelColor,
            weight: 650,
          }),
        ),
      ]),
      box(449, 656, 380, 96, 26, white, blue, 1.6, '3 4'),
      centered(639, 713, 'Does existing design fit?', 23.2, {
        fill: labelColor,
        weight: 650,
      }),
      box(668.5, 816, 67, 42, 21, white, blue, 1.7),
      centered(702, 845, 'No', 21, { fill: labelColor, weight: 550 }),
      box(389, 952.5, 74, 42, 21, white, blue, 1.7),
      centered(426, 981, 'Yes', 21, { fill: labelColor, weight: 550 }),
    ],
  );
}

function authorityLevels() {
  const rows = [
    [
      47,
      '#64758b',
      'Authority & Safety',
      'Permissions, security and immutable operational constraints.',
    ],
    [
      189,
      '#6466f1',
      'Engineering Constitution',
      'Permanent evidence-driven engineering principles.',
    ],
    [
      331,
      '#3c82f6',
      'Project Standards',
      'Architecture, conventions, boundaries and invariants.',
    ],
    [
      472,
      '#0a91b1',
      'Task Contract',
      'Current objective, scope and acceptance criteria.',
    ],
    [
      614,
      '#17a34a',
      'Relevant Context',
      'Code, documentation, decisions and observed evidence.',
    ],
  ];
  return scene(
    'engineering-05',
    'Authority and context levels',
    1740,
    786,
    rows.flatMap(([y, color, title, description], index) => [
      { ...box(69, y + 13, 88, 106, 18, color),
        darkFill: ['#38465a', '#4138a2', '#194992', '#07566a', '#18502e'][index] },
      centered(114, y + (index < 2 ? 79 : 78), `L${index}`, 34, {
        fill: white,
        weight: 500,
      }),
      frame(176, y, 1512, 131, 17, 2),
      text(196, y + 58, title, 34, { weight: 600, letterSpacing: 0.08 }),
      text(195, y + 105.5, description, 33, {
        fill: '#616164',
        letterSpacing: 0.15,
      }),
    ]),
  );
}

function verificationLevels() {
  const rows = [
    [
      'L0 — Static verification',
      'Syntax, formatting and static analysis',
      226,
      green,
    ],
    ['L1 — Targeted tests', 'Changed business behaviour', 418, green],
    ['L2 — Context tests', 'Affected DDD bounded contexts', 674, blue],
    ['L3 — Core suite', 'Cross-module regression protection', 994, blue],
    [
      'L4 — Extended verification',
      'Browser, concurrency, contracts and resilience',
      1314,
      '#8b5cf6',
    ],
  ];
  return scene(
    'engineering-06',
    'Verification scope and execution cost',
    1372,
    760,
    [
      frame(12.5, 22.5, 1324, 712, 21, 1.2),
      ...rows.flatMap(([title, description, end, color], index) => {
        const y = 96 + index * 127;
        return [
          text(35, y - 20, title, 28, { weight: 650 }),
          box(35, y, 1279, 14, 7, '#f2f3f4'),
          end === 1314
            ? box(35, y, 1279, 14, 7, color)
            : trace(
                `M42 ${y}H${end}V${y + 14}H42A7 7 0 0 1 42 ${y}Z`,
                'none',
                0,
                color,
              ),
          text(35, y + 47, description, 26.5, {
            fill: muted,
            letterSpacing: 0.16,
          }),
        ];
      }),
      text(
        36,
        705,
        'Increasing verification scope and typical execution cost.',
        26.5,
        { fill: muted, letterSpacing: 0.18 },
      ),
    ],
  );
}

function codingHarness() {
  const x = 692.5;
  const guide = '#a1a1a1';
  const violet = '#8b5cf6';
  return scene(
    'engineering-07',
    'Engineering policy and deterministic harness',
    1396,
    1080,
    [
      frame(30.5, 28.5, 1324, 1030, 29, 1.2),
      box(83.5, 73.5, 1218, 150, 27, '#f3eefe', violet, 3.8),
      centered(x, 138, 'Engineering Policy', 52, { weight: 700 }),
      centered(x, 187, 'Constraints · Principles · Quality gates', 35, {
        weight: 500,
        letterSpacing: 0.55,
      }),
      segment(x, 225, x, 281, guide, 3.4),
      box(83.5, 284.5, 1218, 722, 35, '#f8faff', blue, 3.6, '18 12'),
      centered(x, 353, 'Deterministic Harness', 49, {
        weight: 700,
        fill: blue,
      }),
      box(128.5, 393.5, 545, 117, 20, '#e8ecf4', '#99a4b5', 3.7),
      box(711.5, 393.5, 545, 117, 20, '#e8ecf4', '#99a4b5', 3.7),
      centered(401, 465, 'Context Engine', 43.5, {
        weight: 500,
        letterSpacing: 0.35,
      }),
      centered(984, 465, 'Orchestrator', 43.5, {
        weight: 500,
        letterSpacing: 0.35,
      }),
      segment(399, 511, 399, 559, guide, 3.4),
      segment(982, 511, 982, 559, guide, 3.4),
      box(128.5, 562.5, 1128, 147, 22, '#e3edff', blue, 3.7),
      centered(x, 624, 'One Capable AI Coding Agent', 49, { weight: 700 }),
      centered(x, 673, 'Reason · Plan · Implement · Diagnose', 36, {
        weight: 500,
        letterSpacing: 0.6,
      }),
      segment(x, 711, x, 767, guide, 3.4),
      ...['Native Tools', 'Verifier', 'Evidence'].flatMap((name, index) => {
        const left = 128.5 + index * 376;
        return [
          box(left, 769.5, 376, 162, 20, '#e8f2f1', '#77c28c', 3.5),
          centered(left + 188, 865, name, 41, { weight: 600 }),
        ];
      }),
    ],
  );
}

function fileTree() {
  const orange = '#d97708';
  const folder = (x, y, open = false) =>
    open
      ? trace(
          `M${x} ${y + 15}V${y + 4}Q${x} ${y + 2} ${x + 3} ${y + 2}H${x + 8}L${x + 11} ${y + 5}H${x + 17}Q${x + 20} ${y + 5} ${x + 20} ${y + 8}M${x} ${y + 15}L${x + 3} ${y + 10}H${x + 22}L${x + 18} ${y + 19}H${x + 2}Z`,
          orange,
          1.8,
        )
      : trace(
          `M${x + 2} ${y + 1}H${x + 8}L${x + 11} ${y + 4}H${x + 17}Q${x + 19} ${y + 4} ${x + 19} ${y + 6}V${y + 17}Q${x + 19} ${y + 19} ${x + 17} ${y + 19}H${x + 2}Q${x} ${y + 19} ${x} ${y + 17}V${y + 3}Q${x} ${y + 1} ${x + 2} ${y + 1}ZM${x} ${y + 10}H${x + 19}`,
          orange,
          1.8,
        );
  const code = (x, y) =>
    trace(
      `M${x + 4} ${y}l-3 4 3 4M${x + 14} ${y}l3 4-3 4M${x + 11} ${y}l-4 8`,
      muted,
      1.7,
    );
  const groups = [
    [
      155,
      'core/',
      [
        [203, 'orchestrator.ts', 'Workflow and lifecycle'],
        [277, 'context.ts', 'Repository understanding'],
        [351, 'policy.ts', 'Engineering constraints'],
        [425, 'executor.ts', 'Controlled tool execution'],
        [499, 'verification.ts', 'Quality gates'],
      ],
    ],
    [
      578,
      'policies/',
      [
        [624, 'engineering.md', 'KISS, YAGNI, DDD'],
        [698, 'testing.md', 'Lean testing strategy'],
      ],
    ],
    [
      777,
      'adapters/',
      [
        [824, 'laravel.ts', 'Laravel-specific commands'],
        [898, 'git.ts', 'Changes and diffs'],
      ],
    ],
    [977, 'config/', [[1024, 'harness.yaml', 'Rules and budgets']]],
    [
      1102,
      'state/',
      [
        [1149, 'task.json', 'Current task state'],
        [1223, 'evidence.json', 'Verification results'],
      ],
    ],
  ];
  return scene('engineering-08', 'Harness source tree', 1218, 1296, [
    frame(18.5, 31.5, 1177, 1250, 20, 1.2),
    folder(40, 54, true),
    text(39, 104, 'harness/', 24.5, { weight: 650 }),
    ...groups.flatMap(([baseline, name, items]) => [
      folder(67, baseline - 23),
      text(
        103,
        baseline + (baseline === 155 || baseline === 1102 ? 1 : 0),
        name,
        24.5,
        { weight: 600 },
      ),
      ...items.flatMap(([line, name, detail]) => [
        code(104, line - 17),
        text(138.5, line + 1, name, 23, { letterSpacing: 0.45 }),
        text(138.5, line + 32, detail, 22.5, {
          fill: muted,
          letterSpacing: 0.5,
        }),
      ]),
    ]),
  ]);
}

export default [
  controlPlane(),
  requirementsLoop(),
  repairLoop(),
  requirementDecision(),
  authorityLevels(),
  verificationLevels(),
  codingHarness(),
  fileTree(),
];
