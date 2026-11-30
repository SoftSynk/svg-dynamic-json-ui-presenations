import { card, centered, colors, rect, scene, text } from './scene-layout.mjs';

const totalEvents = 1000;
const snapshotEvent = 900;
const remainingEvents = totalEvents - snapshotEvent;
const reduction = (100 * snapshotEvent) / totalEvents;
const formatNumber = new Intl.NumberFormat('en-US');
// The source's fourth replay cell is one device pixel narrower than the others.
const firstBlock = index => 66 + 57 * index - (index >= 4 ? 1 : 0);
const replayBlocks = Array.from({ length: 25 }, (_, index) => {
  const x = firstBlock(index);
  return rect(x, 118, firstBlock(index + 1) - x - 4, 56, { radius: 4, fill: colors.slate });
});
const remainingBlocks = Array.from({ length: 3 }, (_, index) =>
  rect(1337 + 51 * index, 259, 47, 56, { radius: 4, fill: colors.green }),
);
const caption = (y, label, width, options = {}) => text(66, y, label, 28, {
  fill: colors.muted,
  font: 'sans',
  weight: 300,
  textLength: width,
  ...options,
});

export default scene('backend-04', 'Event replay with and without a snapshot', 1552, 438, [
  card(41, 33, 1470, 367, { radius: 24 }),
  caption(86, `Without snapshot — apply ${formatNumber.format(totalEvents)} events`, 509),
  ...replayBlocks,
  caption(226, `With snapshot — load saved state and apply ${remainingEvents} remaining events`, 851),
  rect(66, 259, 1267, 56, { radius: 12, fill: '#2463eb', darkFill: '#224ca7' }),
  centered(699.5, 296, `Snapshot at event ${snapshotEvent}`, 26, { fill: colors.canvas, weight: 380, textLength: 277 }),
  ...remainingBlocks,
  caption(367, `Illustrative example — ${reduction}% fewer historical events to apply.`, 763, { font: 'inter', weight: 380 }),
], {
  description: 'The first row represents replaying all 1,000 events. The second loads state saved at event 900 and applies the remaining 100 events.',
});
