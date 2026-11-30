// Native-size reconstructions of the architecture and translation references.
import { dataVisualization } from './visual-primitives.mjs';
import { bar, card, centered, circle, colors, glyph, line, path, rect, scene, text } from './scene-layout.mjs';

function dataVisualizationCrop() {
  const scaleX = 1.4275;
  const scaleY = 1.431;
  const round = value => Math.round(value * 1000) / 1000;
  const x = value => round(28.8 + (value - 34.5) * scaleX);
  const y = value => round(35 + (value - 1080.5) * scaleY);
  const size = value => round(value * scaleX);

  // The wider reference crops the same component group at a larger scale.
  return dataVisualization().map(element => {
    const scaled = { ...element };
    for (const key of ['x', 'x1', 'x2']) if (key in element) scaled[key] = x(element[key]);
    for (const key of ['y', 'y1', 'y2']) if (key in element) scaled[key] = y(element[key]);
    for (const key of ['width', 'radius', 'strokeWidth', 'size', 'letterSpacing'])
      if (key in element) scaled[key] = size(element[key]);
    if ('height' in element) scaled.height = round(element.height * scaleY);
    if (element.type === 'path') {
      // The source group contains only the growth arrow, an absolute M/L path.
      let horizontal = true;
      scaled.d = element.d.split(' ').map(part => {
        if (/^[ML]$/.test(part)) {
          horizontal = true;
          return part;
        }
        const placed = horizontal ? x(Number(part)) : y(Number(part));
        horizontal = !horizontal;
        return placed;
      }).join(' ');
    }
    return scaled;
  });
}

function storageAndProcessing() {
  const lanes = [
    {
      title: 'CONTENT STORAGE — CORE', baseline: 86, y: 117, fill: '#f3f9f4',
      headingColor: '#01692b', iconColor: colors.green, descriptionColor: '#5b6061',
      entries: [
        { title: 'entity_translations', description: 'Current translated business content', icon: 'db' },
        { title: 'ui_translations', description: 'Current translated UI content', icon: 'db' },
      ],
    },
    {
      title: 'PROCESSING — OPTIONAL AUTOMATION', baseline: 431, y: 463, fill: '#f3f7ff',
      headingColor: colors.blue, iconColor: colors.blue, descriptionColor: '#5b6064',
      entries: [
        { title: 'translation_tasks', description: 'What needs to be translated', icon: 'list-todo' },
        { title: 'translation_runs', description: 'What happened during each attempt', icon: 'history' },
      ],
    },
  ];
  return [
    card(27, 33.75, 1470, 659, { radius: 30 }),
    line(52, 362.5, 1472, 362.5, colors.border, 2),
    ...lanes.flatMap(({ title, baseline, y, fill, headingColor, iconColor, descriptionColor, entries }) => [
      text(52, baseline, title, 25.5, { fill: headingColor, weight: 500 }),
      ...entries.flatMap((entry, index) => {
        const x = 52 + index * 718;
        const database = entry.icon === 'db';
        return [
          rect(x, y, 702, 205, { radius: 17, fill }),
          ...glyph(entry.icon, x + (database ? 27.5 : 26), y + (database ? 26.25 : 27), database ? 34 : 37, iconColor),
          text(x + 24, y + 123, entry.title, 30.1, { weight: 600 }),
          text(x + 24, y + 173, entry.description, 27.4, { fill: descriptionColor }),
        ];
      }),
    ]),
  ];
}

function translationDecisions() {
  const decisions = [
    {
      badge: '01 · Trigger', heading: 'Why translate?', icon: 'zap', color: colors.orange,
      items: ['Manual request', 'Model updated', 'Domain event', 'Import', 'Scheduled scan'],
    },
    {
      badge: '02 · Selection', heading: 'What to translate?', icon: 'filter', color: '#8b5cf6',
      items: ['Missing fields', 'Changed fields', 'Outdated fields', 'Selected fields', 'All registered fields'],
    },
    {
      badge: '03 · Scheduling', heading: 'When to translate?', icon: 'clock', color: colors.blue,
      items: ['Immediately', 'After editing stops', 'At a fixed time', 'After manual release'],
    },
    {
      badge: '04 · Profile', heading: 'How to translate?', icon: 'sliders-horizontal', color: colors.teal,
      items: ['Translation provider', 'Mapping rules', 'Context and hints', 'AI prompts'],
    },
  ];
  return decisions.flatMap(({ badge, heading, icon, color, items }, index) => {
    const x = 23 + index % 2 * 744;
    const y = index < 2 ? 25.75 : 516.75;
    const left = x + 25;
    return [
      card(x, y, 726, index < 2 ? 474 : 427, { radius: 24 }),
      ...glyph(icon, left + 3, y + 26, 36, color),
      text(left, y + 101, badge, 27.4, { fill: colors.muted }),
      text(left, y + 153, heading, 29.6, { weight: 600 }),
      line(left, y + 191, left + 676, y + 191),
      ...items.map((item, row) => text(left, y + (index < 2 ? 246 : 247.5) + row * 48, item, 27.4)),
    ];
  });
}

function translationResponsibilities() {
  const layers = [
    {
      name: 'Registry', description: 'Decides what is allowed', icon: 'sliders-horizontal',
      tint: '#8b5cf6', fill: '#f6f4ff',
    },
    {
      name: 'Core', description: 'Stores and retrieves content', icon: 'db',
      tint: colors.green, fill: '#f1f8f3',
    },
    {
      name: 'Automation', description: 'Decides what work is needed and when', icon: 'workflow',
      tint: colors.blue, fill: '#f1f6ff',
    },
    {
      name: 'Processor', description: 'Coordinates translation and applies results', icon: 'cpu',
      tint: colors.teal, fill: '#f1f7f7',
    },
    {
      name: 'Executor', description: 'Communicates with external services', icon: 'plug',
      tint: colors.orange, fill: '#fcf6ef',
    },
    {
      name: 'Cache', description: 'Makes content retrieval fast', icon: 'zap',
      tint: '#dc2625', fill: '#fdf1f0',
    },
  ];
  return [
    card(71, 42.75, 1470, 681, { radius: 32 }),
    ...layers.flatMap(({ name, description, icon, tint, fill }, index) => {
      const y = 69 + index * 109;
      return [
        rect(96, y, 84, 84, { radius: 26, fill }),
        ...glyph(icon, 120, y + 24, 36, tint),
        text(204, y + 34.5, name, 29.3, { weight: 600 }),
        text(204, y + 76.2, description, 27.15, { fill: colors.muted }),
        text(1516, y + 51.75, String(index + 1).padStart(2, '0'), 25.8, { fill: colors.muted, anchor: 'end' }),
      ];
    }),
  ];
}

function deferredTranslation() {
  const events = [
    { x: 152.5, time: '10:00', edit: 'Name' },
    { x: 373.5, time: '10:10', edit: 'Description' },
    { x: 703.5, time: '10:25', edit: 'Name again' },
    { x: 1363.5, time: '10:55' },
  ];
  const elapsedStart = events[2].x;
  const elapsedEnd = events[3].x;
  const track = 407.5;
  return [
    card(23, 27.75, 1470, 1022, { radius: 24 }),
    line(events[0].x, track, elapsedEnd, track, '#c2c2c2', 8.5),
    ...events.flatMap(({ x, time, edit }) => [
      ...(edit ? [
        centered(x, 207, edit, 42, { weight: 500 }),
        line(x, 253.5, x, 388, colors.orange, 3.5, { dash: '12 13' }),
      ] : []),
      circle(x, track, edit ? 20.9 : 25, { fill: edit ? colors.orange : colors.green }),
      centered(x, 487, time, 41.5, { weight: 500 }),
    ]),
    path(`M ${elapsedStart} 351 L ${elapsedStart} 320 L ${elapsedEnd} 320 L ${elapsedEnd} 351`, colors.slate, 6),
    centered((elapsedStart + elapsedEnd) / 2, 283, '30 minutes', 46, { weight: 500 }),
    text(elapsedEnd - 1, 579, 'Process', 46.8, { weight: 700, fill: colors.green, anchor: 'end' }),
    rect(48, 724, 1420, 241, { radius: 17, fill: '#f4f5f6' }),
    text(72, 783, 'Final consolidated task', 29.5, { weight: 600 }),
    ...['Fields: name, description', 'Run at: 10:55', 'Source: latest database values']
      .map((item, index) => text(72, 835 + index * 48, item, 27.45)),
    text(48, 1016, 'Three edits become one translation operation per target language.', 27.3, { fill: colors.muted }),
  ];
}

function architectureAssessment() {
  const ratings = [
    { title: 'Separation of concerns', value: 95 },
    { title: 'Reusability', value: 95 },
    { title: 'Vendor independence', value: 100 },
    { title: 'Extensibility', value: 95 },
    { title: 'Data architecture', value: 90 },
    { title: 'Scalability potential', value: 90 },
    { title: 'Reliability design', value: 90 },
    { title: 'Maintainability', value: 85, fill: colors.blue },
    { title: 'Implementation simplicity', value: 70, fill: colors.orange },
  ];
  return [
    card(27, 26.75, 1470, 861, { radius: 30 }),
    text(52, 80, 'Qualitative architecture assessment — not benchmark results', 27.25, { fill: colors.muted }),
    ...ratings.flatMap(({ title, value, fill }, index) => {
      const y = 161 + index * 86;
      return [
        text(52, y - 18, title, 27.5, { weight: 500 }),
        text(1471, y - 16.5, value + '/100', 29.1, { anchor: 'end' }),
        ...bar(52, y, 1420, 14, value, 100, { fill }),
      ];
    }),
  ];
}

export default [
  scene('patterns-14', 'Data visualization components', 1538, 880, dataVisualizationCrop()),
  scene('patterns-15', 'Content storage and optional processing', 1552, 738, storageAndProcessing()),
  scene('patterns-16', 'Translation decisions', 1534, 974, translationDecisions()),
  scene('patterns-17', 'Translation architecture responsibilities', 1590, 762, translationResponsibilities()),
  scene('patterns-18', 'Consolidating translation edits', 1522, 1064, deferredTranslation()),
  scene('patterns-19', 'Qualitative architecture assessment', 1526, 922, architectureAssessment()),
];
