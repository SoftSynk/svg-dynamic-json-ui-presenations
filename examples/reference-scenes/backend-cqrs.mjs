// CQRS diagram measured in the native crop's sRGB coordinate space.
import { card, centered, colors, glyph, path, rect, scene } from './scene-layout.mjs';

const sides = [
  {
    x: 80, heading: 'Write side', flow: 'Commands', handler: 'Aggregate',
    storage: 'Event Store', hint: colors.blue, fill: '#2463eb', darkFill: '#1949a7',
  },
  {
    x: 802, heading: 'Read side', flow: 'Queries', handler: 'Query service',
    storage: 'Read Models', hint: colors.green, fill: '#17803d', darkFill: '#126130', bidirectional: true,
  },
];

function flowArrows(x, y, bidirectional) {
  if (!bidirectional) {
    return [path(`M ${x} ${y + 3} L ${x} ${y + 20} M ${x - 6.5} ${y + 13} L ${x} ${y + 20} L ${x + 6.5} ${y + 13}`, colors.muted, 2.5)];
  }
  const down = x - 6.2;
  const up = x + 6.2;
  return [
    path(`M ${down} ${y} L ${down} ${y + 23} M ${down - 5.5} ${y + 17.5} L ${down} ${y + 23} L ${down + 5.5} ${y + 17.5}`, colors.muted, 2.25),
    path(`M ${up} ${y + 23} L ${up} ${y} M ${up - 5.5} ${y + 5.5} L ${up} ${y} L ${up + 5.5} ${y + 5.5}`, colors.muted, 2.25),
  ];
}

const width = 698;

export default scene('backend-03', 'CQRS write and read sides', 1590, 794, [
  card(54.75, 52.75, 1470, 705, { radius: 24 }),
  rect(80, 78, 1420, 81, { radius: 17, fill: '#f4f5f6' }),
  centered(790, 129, 'Application / API', 29.5, { weight: 545 }),
  ...sides.flatMap(({ x, heading, flow, handler, storage, hint, fill, darkFill, bidirectional }) => {
    const center = x + width / 2;
    return [
      ...flowArrows(center, 179.5, bidirectional),
      centered(center, 250, heading, 28.8, { weight: 460, fill: hint }),
      centered(center, 299, flow, 27.6, { weight: 360, fill: colors.muted }),
      card(x + 0.75, 316.75, width - 1.5, 83, { radius: 16 }),
      centered(center, 369, handler, 28.8, { weight: 450 }),
      ...flowArrows(center, 413.5, bidirectional),
      rect(x, 449, width, 160, { radius: 17, fill, darkFill }),
      ...glyph('db', center - 17, 475.75, 34, colors.canvas, 2.35)
        .map(shape => ({ ...shape, darkStroke: '#fafafa' })),
      centered(center, 572, storage, 29.3, { weight: 545, fill: colors.canvas }),
    ];
  }),
  path('M 623.75 626 L 623.75 684.75 L 956.25 684.75 L 956.25 626', '#6e6e6e', 3),
  path('M 946.5 637.5 L 956.25 626 L 966 637.5', colors.ink, 2.75),
  rect(698, 661, 184, 48, { radius: 10, fill: colors.slate, darkFill: '#48586d' }),
  centered(790, 693, 'Projectors', 21.8, { weight: 455, fill: colors.canvas }),
], {
  description: 'The application sends commands through the aggregate to the event store and queries through the query service to the read models. Projectors update read models from the event store.',
});
