import {
  card,
  centered,
  colors,
  glyph,
  path,
  rect,
  scene,
  text,
} from './scene-layout.mjs';

const columnPositions = [80, 538, 997];
const containerRows = [
  [
    { name: 'Users', length: 75 },
    { name: 'Auth', length: 63 },
    { name: 'Products', length: 120 },
  ],
  [
    { name: 'Orders', length: 91 },
    { name: 'Payments', length: 129 },
    { name: 'Inventory', length: 126 },
  ],
];
const font = 'sans';
const panel = '#f4f5f6';
const darkPanel = '#252525';
const container = '#2463eb';
const frame = '#dc2625';
const middle = 764;
const connector = '#5b5f61';

function downwardArrow(x, y, length = 15) {
  const tip = y + length;
  return path(
    `M${x} ${y}V${tip}M${x - 6} ${tip - 6}L${x} ${tip}L${x + 6} ${tip - 6}`,
    connector,
    2.8,
  );
}

const containers = containerRows.flatMap((row, index) =>
  row.flatMap(({ name, length }, column) => {
    const x = columnPositions[column];
    const y = 392 + index * 140;
    const width = column === 0 ? 450 : 451;
    const center = x + width / 2;
    return [
      rect(x, y, width, 132, {
        fill: container,
        darkFill: '#244783',
        radius: 18,
      }),
      ...glyph('box', center - 18.5, y + 15.5, 37, colors.canvas, 2).map(
        (shape) => ({ ...shape, darkStroke: '#fafafa' }),
      ),
      centered(center, y + 106, name, 28, {
        font,
        fill: colors.canvas,
        weight: 460,
        textLength: length,
      }),
    ];
  }),
);

export default scene(
  'backend-01',
  'Backend application layers',
  1544,
  1240,
  [
    card(29, 35, 1470, 1179, { radius: 32 }),
    rect(54, 60, 1420, 125, { fill: panel, darkFill: darkPanel, radius: 18 }),
    centered(middle, 110, 'Frontend applications', 30, {
      font,
      weight: 620,
      textLength: 310,
    }),
    centered(
      middle,
      159,
      'React · Next.js · Mobile · Third-party clients',
      28,
      { font, fill: colors.muted, textLength: 557 },
    ),
    downwardArrow(757.5, 206.5, 21),
    path(
      'M770.5 227.5V206.5M764.5 212.5L770.5 206.5L776.5 212.5',
      connector,
      2.8,
    ),
    card(55, 250, 1418, 439),
    text(79, 310, 'Containers layer', 30, {
      font,
      weight: 620,
      textLength: 235,
    }),
    text(79, 367, 'Application-specific business logic', 28, {
      font,
      fill: colors.muted,
      textLength: 450,
    }),
    ...containers,
    downwardArrow(middle, 714.5),
    card(55, 755, 1418, 143, { fill: '#feffff', stroke: '#ebecec' }),
    centered(middle, 815, 'Ship layer', 30, {
      font,
      weight: 620,
      textLength: 141,
    }),
    centered(
      middle,
      864,
      'Shared classes · Utilities · Configuration · Infrastructure',
      28,
      { font, fill: colors.muted, textLength: 712 },
    ),
    downwardArrow(middle, 923.5),
    rect(54, 963, 1420, 81, { fill: frame, darkFill: '#7e2832', radius: 18 }),
    centered(middle, 1014, 'Laravel Framework', 30, {
      font,
      fill: colors.canvas,
      weight: 620,
      textLength: 269,
    }),
    downwardArrow(middle, 1068.5),
    rect(54, 1108, 1420, 81, { fill: panel, darkFill: darkPanel, radius: 18 }),
    centered(middle, 1159, 'PHP Runtime', 30, {
      font,
      weight: 620,
      textLength: 187,
    }),
  ],
  {
    description:
      'Frontend clients communicate with business containers for users, authentication, products, orders, payments, and inventory. Shared ship-layer infrastructure sits above the Laravel framework and PHP runtime.',
  },
);
