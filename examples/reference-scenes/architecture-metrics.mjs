import { bar, card, centered, circle, glyph, line, path, rect, scene, text } from './scene-layout.mjs';
import { primitiveTiles } from './visual-primitives.mjs';

const ink = '#0d0d0d';
const muted = '#5e6264';
const mutedCool = '#5f6365';
const border = '#ececec';
const borderCool = '#ebeced';
const paperCool = '#feffff';
const track = '#f2f3f4';
const teal = '#0d9488';
const slate = '#64758b';
const original = '#94a3b8';
const orange = '#d97708';

const bodyCopy = (x, y, value, fill = muted) =>
  text(x, y, value, 27, { fill, weight: 375, letterSpacing: 0.2 });
const rowHeading = (x, y, value) =>
  text(x, y, value, 29, { weight: 625, letterSpacing: 0.2 });

const metrics = [
  ['Focused knowledge documents', 81, 98],
  ['Folder placement routes', 185, 193],
  ['Retrieval bundles', 11, 19],
  ['Risk classification rules', 0, 15],
  ['Registered references', 16, 19],
  ['Total archive files', 126, 150],
];

const knowledgeEvolution = scene('patterns-07', 'Knowledge base evolution', 1532, 1586, [
  card(25, 26, 1470, 1527),
  text(50, 79, 'Knowledge base evolution', 27.5, { fill: muted }),
  ...metrics.flatMap(([label, before, after], index) => {
    const row = Math.round(242.85 * index);
    return [
      text(50, 139 + row, label, 29.5, { weight: 600 }),
      ...[['Original', before, original], ['Revised', after, teal]].flatMap(([status, value, color], version) => {
        const digits = String(value).length;
        const x = 165 + version * 2;
        const trackEnd = [1436, 1419, 1401][digits - 1] - version;
        const y = 173 + row + version * 48;
        return [
          text(50, y + 17, status, 27.5, { fill: muted }),
          ...bar(x, y, trackEnd - x, 14, value, after, { fill: color, track }),
          text(1470, y + 17, String(value), 27.5, { anchor: 'end', weight: version ? 500 : 400 }),
        ];
      }),
      line(50, 297 + row, 1470, 297 + row, border, 2),
    ];
  }),
]);

const capabilityCards = [
  { icon: 'brain', title: 'Harness intelligence', lines: ['Risk classification, required context and ingestion', 'contracts'] },
  { icon: 'network', title: 'Architecture', lines: ['Module profiles, strict DDD and Laravel discovery'] },
  { icon: 'boxes', title: 'Domain modeling', lines: ['Identity, relationships, persistence and unit of work'] },
  { icon: 'shield', title: 'Security', lines: ['Access control, delegation, audit and data lifecycle'] },
  { icon: 'wallet', title: 'Financial integrity', lines: ['Ledgers, refunds, reconciliation and monetary', 'consistency'] },
  { icon: 'square-activity', title: 'System resilience', lines: ['Retries, circuit breakers, backpressure and timeouts'] },
  { icon: 'clipboard-check', title: 'Engineering quality', lines: ['Relational schemas, API contracts and risk-based', 'verification'] },
  { icon: 'zap', title: 'Agent skills', lines: ['Transitions, projections, module APIs and', 'implementation handoffs'] },
];

const capabilityGrid = scene('patterns-08', 'Engineering knowledge areas', 1528, 986,
  capabilityCards.flatMap(({ icon, title, lines }, index) => {
    const column = index % 2;
    const row = Math.floor(index / 2);
    const x = [21, 765][column];
    const y = [24, 270, 479, 724][row];
    const height = [228, 191, 227, 228][row];
    return [
      card(x, y, 726, height),
      ...glyph(icon, x + 26, y + 25, 38, teal),
      rowHeading(x + 25, y + 108, title),
      ...lines.map((value, lineIndex) => bodyCopy(x + 25, y + 158 + lineIndex * 36, value)),
    ];
  }),
);

const findings = [
  { name: 'Mandatory', subtitle: 'Must address', amount: 3, accent: '#dc2625', amountEnd: 1377 },
  { name: 'Before launch', subtitle: 'Production readiness', amount: 42, accent: '#ebb305', amountEnd: 1356 },
  { name: 'Optional', subtitle: 'Engineering improvements', amount: 91, accent: '#3c82f6', amountEnd: 1357 },
  { name: 'Other', subtitle: 'Housekeeping or no action required', amount: 6, accent: '#9ca3af', amountEnd: 1373 },
];
const totalFindings = findings.reduce((sum, row) => sum + row.amount, 0);

function stackedBar(x, y, width, height, categories) {
  const total = categories.reduce((sum, { amount }) => sum + amount, 0);
  let offset = x;
  return categories.map(({ amount, accent }, index) => {
    const w = width * amount / total;
    const start = offset;
    offset += w;
    const radius = height / 2;
    if (index === 0) return path(
      `M ${start + radius} ${y} H ${offset} V ${y + height} H ${start + radius}
       Q ${start} ${y + height} ${start} ${y + radius} Q ${start} ${y} ${start + radius} ${y} Z`,
      'none', 0, accent,
    );
    if (index === categories.length - 1) return path(
      `M ${start} ${y} H ${offset - radius}
       Q ${offset} ${y} ${offset} ${y + radius} Q ${offset} ${y + height} ${offset - radius} ${y + height}
       H ${start} Z`, 'none', 0, accent,
    );
    return rect(start, y, w, height, { fill: accent });
  });
}

const auditDistribution = scene('patterns-09', 'Distribution of 142 audit findings', 1512, 630, [
  card(19, 21, 1470, 586, { radius: 33, fill: paperCool, stroke: borderCool }),
  text(52, 94, `Distribution of ${totalFindings} audit findings`, 36.5, { weight: 575, letterSpacing: 0.2 }),
  ...stackedBar(52, 130, 1404, 8, findings),
  ...findings.flatMap(({ name, subtitle, amount, accent, amountEnd }, index) => {
    const y = 204 + index * 109.2;
    return [
      circle(62, y, 10, { fill: accent }),
      rowHeading(88, y - 7.5, name),
      bodyCopy(88, y + 34.5, subtitle, mutedCool),
      text(amountEnd, y + 19, amount, 50.5, {
        weight: 600, anchor: 'end', ...(amount === 91 ? { letterSpacing: 4.5 } : {}),
      }),
      text(1456, y + 10, `${(100 * amount / totalFindings).toFixed(1)}%`, 27.5, { fill: mutedCool, anchor: 'end' }),
    ];
  }),
]);

const phases = [
  ['Audit and baseline', 'Understand and measure the system', 3],
  ['Planning and approval', 'Set direction and scope', 3],
  ['Safe cleanup', 'Correct documentation and remove dead code', 9],
  ['Correctness and safety', 'Fix data-loss and security risks', 16],
  ['Core architecture', 'Consolidate ownership and write paths', 7],
  ['Workflow reliability', 'Improve imports and queue testing', 4],
  ['Data and contracts', 'Analytics, database and API consistency', 10],
  ['Testing infrastructure', 'Verify complete user journeys', 2],
  ['Development governance', 'Reduce engineering friction', 1],
];
const phaseOffsets = [0, 135, 270, 405, 540, 675, 810, 946, 1081];

const phaseRoadmap = scene('patterns-10', 'Remediation roadmap', 1560, 1348, [
  path('M 39 1348 V 56 Q 39 32 63 32 H 1485 Q 1509 32 1509 56 V 1348', border, 2),
  bodyCopy(64, 85, '10 phases · 58 tasks'),
  ...phases.flatMap(([title, subtitle, count], index) => {
    const y = phaseOffsets[index];
    return [
      rect(64, 139 + y, 68, 68, { radius: 16, fill: track }),
      centered(98, 184 + y, String(index).padStart(2, '0'), 29.5, { weight: 600 }),
      rowHeading(148, 153 + y, title),
      bodyCopy(148, 202.5 + y, subtitle),
      text(count === 1 ? 1479 : 1484, 189 + y, count, 41, {
        weight: 600, anchor: 'end', ...(count >= 10 ? { letterSpacing: 2 } : {}),
      }),
      ...bar(148, 219 + y, count >= 10 ? 1267 : 1293, 10, count, 16, {
        fill: index === 3 ? orange : slate, track,
      }),
    ];
  }),
], { description: 'Complete visible phases of the 10-phase, 58-task remediation roadmap.' });

const workOrder = [
  ['Establish runtime baseline', 'Know whether the current system works.'],
  ['Protect data and downloads', 'Prevent irreversible damage.'],
  ['Secure critical operations', 'Reduce security exposure.'],
  ['Stabilize imports', 'Protect core product functionality.'],
  ['Consolidate architecture', 'Reduce future maintenance costs.'],
  ['Verify production readiness', 'Prove behavior before rollout.'],
  ['Simplify remaining technical debt', 'Optimize development velocity.'],
];

const numberedPriorities = scene('patterns-11', 'Engineering priorities', 1546, 928, [
  card(31, 31, 1470, 851),
  ...workOrder.flatMap(([heading, description], index) => {
    const y = 82 + index * 118;
    return [
      ...(index < workOrder.length - 1 ? [line(84, y + 26, 84, y + 84, border, 4)] : []),
      circle(84, y, 26, { fill: track }),
      centered(84, y + 10.5, String(index + 1), 29.5, { weight: 600 }),
      rowHeading(136, y + 8.5, heading),
      bodyCopy(136, y + 59, description),
    ];
  }),
]);

const tiledPrimitives = scene('patterns-12', 'Composable UI primitives', 1566, 1012, [
  card(39, 40, 1470, 934, { radius: 32 }),
  ...primitiveTiles({
    columns: [64, 542, 1021],
    rows: [65, 233, 401, 569, 737],
    width: column => column === 0 ? 462 : 463,
    height: 152,
    iconSize: 39,
    iconYOffset: 28.5,
    iconStroke: 3.9,
    labelSize: 27.5,
    labelYOffset: 118,
    fill: '#f4f5f6',
    radius: 16,
  }),
  centered(774, 941, '15 composable UI primitives', 27.5, { fill: muted }),
]);

const neutrals = [
  ['Canvas', '#FFFFFF', '#ececec'],
  ['Surface', '#F5F5F5', '#e0e0e0'],
  ['Border', '#E5E5E5', '#d0d0d0'],
  ['Text', '#171717', '#161616'],
  ['Muted', '#666666', '#626262'],
];
const semantic = [
  ['Success', '#17a34a'],
  ['Warning', '#d97708'],
  ['Danger', '#dc2625'],
  ['Info', '#2463eb'],
];

const colorTokens = scene('patterns-13', 'Color tokens', 1548, 530, [
  card(47, 45, 1470, 440, { radius: 32, fill: paperCool, stroke: borderCool }),
  ...neutrals.flatMap(([name, hex, outline], index) => {
    const x = 81 + 284 * index;
    const cx = x + 133;
    return [
      rect(x, 79, 266, 86, { radius: 16, fill: hex, stroke: outline, strokeWidth: 2 }),
      centered(cx, 201, name, 26.5, { weight: 500 }),
      centered(cx, 245, hex, 27.5, { fill: mutedCool }),
    ];
  }),
  line(80, 294, 1484, 294, borderCool, 2),
  ...semantic.flatMap(([name, fill], index) => {
    const x = 80 + 355 * index;
    return [
      rect(x, 335, 339, 72, { radius: 17, fill }),
      centered(x + 169.5, 443, name, 27.5, { fill: mutedCool }),
    ];
  }),
]);

export default [
  knowledgeEvolution,
  capabilityGrid,
  auditDistribution,
  phaseRoadmap,
  numberedPriorities,
  tiledPrimitives,
  colorTokens,
];
