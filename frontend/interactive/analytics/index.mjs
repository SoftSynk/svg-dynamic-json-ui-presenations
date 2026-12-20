import { createView } from './plot.mjs';
import { area, customMarks, difference, facets, mixedTime, trend } from './time.mjs';
import { groupedBars, marimekko, matrix, rankedBars, stacked } from './categories.mjs';
import { density, distribution, scatter } from './observations.mjs';
import { box, funnel, pie, sankey, waterfall } from './specialist.mjs';
import { agreement, frontier, linkedTracks, mixShift, paired, stockFlow, uncertainty } from './analysis.mjs';

const charts = {
  trend, difference, 'ranked-bars': rankedBars, 'grouped-bars': groupedBars, 'stacked-allocation': stacked, area,
  'mixed-time': mixedTime, marimekko, distribution, scatter, density, matrix, facets, 'custom-marks': customMarks,
  box, funnel, pie, sankey, waterfall, 'paired-change': paired, agreement, uncertainty, frontier,
  'linked-tracks': linkedTracks, 'mix-shift': mixShift, 'stock-flow': stockFlow,
};

export function mount(root, doc, api) {
  if (!Object.hasOwn(charts, doc.id)) throw new Error('Unknown analytics chart.');
  return charts[doc.id](createView(root, api), doc.data);
}
