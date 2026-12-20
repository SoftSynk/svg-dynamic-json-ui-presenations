/**
 * One static map from Visualize 1.1.1 public names to local HTML components.
 * It feeds library search aliases and the generated catalog section. Names only; no guide text.
 * Row: [kind, local example or block type, ...public names or alternative terms].
 */
export const visualizeKinds = {
  controls: 'Dashboard controls and blocks',
  charts: 'Chart widgets',
  time: 'Time and diagnostic widgets',
  utilities: 'UI utilities',
  examples: 'Chart and design patterns',
};

export const visualizeRows = [
  ['controls', 'editable-block', 'dash-block', 'editable block'],
  ['controls', 'dashboard-layout', 'dash-layout', 'editable layout'],
  ['controls', 'metric-trends', 'dash-metric', 'dash-metric-tabs', 'metrics', 'sparkline'],
  ['controls', 'worklist', 'dash-table', 'sortable table'],
  ['controls', 'date-range', 'dash-date-range', 'date_range'],
  ['controls', 'filters', 'dash-filters', 'filters'],
  ['controls', 'labeled-select', 'labeled_select', 'dashboard-dropdown'],
  ['controls', 'tabs', 'dash-tabs'],
  ['charts', 'box', 'Plot.box', 'boxplot'],
  ['charts', 'funnel', 'Plot.funnel'],
  ['charts', 'pie', 'Plot.pie', 'donut', 'doughnut'],
  ['charts', 'sankey', 'Plot.sankey'],
  ['charts', 'waterfall', 'Plot.waterfall', 'balance waterfall'],
  ['time', 'calendar', 'viz-calendar'],
  ['time', 'request-waterfall', 'viz-waterfall', 'request waterfall', 'trace spans'],
  ['time', 'flame-chart', 'viz-flame-chart', 'viz-flamechart', 'flamechart'],
  ['time', 'stack-trace', 'viz-stack-trace', 'stacktrace'],
  ['utilities', 'dashboard', 'composable dashboard', 'editable cards'],
  ['utilities', 'panel', '.card'],
  ['utilities', 'divider', 'hr', 'horizontal rule'],
  ['utilities', 'badge', 'viz-badge'],
  ['utilities', 'tile-grid', 'viz-tile'],
  ['utilities', 'progress', '.progress', 'progress-bar'],
  ['utilities', 'table', '.table', 'table-responsive', 'table-sm', 'text-end', 'text-center', 'text-nowrap'],
  ['utilities', 'metric', 'viz-stat'],
  ['utilities', 'grid', 'viz-grid'],
  ['utilities', 'heading', 'heading'],
  ['utilities', 'text', 'paragraph', 'text-small', 'text-muted', 'text-destructive'],
  ['utilities', 'toggle', 'form-switch'],
  ['utilities', 'number-input', 'editable numbers'],
  ['utilities', 'slider', 'form-range'],
  ['utilities', 'select', 'form-select'],
  ['utilities', 'text-input', 'form-control'],
  ['utilities', 'text-area', 'textarea'],
  ['utilities', 'date-input', 'form-control date'],
  ['utilities', 'color-input', 'form-control-color'],
  ['utilities', 'button', '.btn', 'btn-primary', 'btn-secondary', 'btn-ghost', 'btn-block'],
  ['utilities', 'link', 'anchor', 'local link'],
  ['utilities', 'icon', 'data-lucide'],
  ['utilities', 'tooltip', 'data-tooltip'],
  ['utilities', 'checkbox', 'form-check'],
  ['utilities', 'radio-group', 'form-check radio'],
  ['utilities', 'file-input', 'form-control file'],
  ['utilities', 'row', 'viz-row'],
  ['utilities', 'controls', 'viz-controls'],
  ['utilities', 'tab-group', 'nav-pills', 'role=tablist'],
  ['examples', 'variants', 'viz-carousel', 'variant carousel'],
  ['examples', 'design-controls', 'Tweak'],
  ['examples', 'difference', 'Plot.differenceY', 'crossing regions'],
  ['examples', 'density', 'hexbin', 'Plot.hexbin'],
  ['examples', 'matrix', 'heatmap', 'Plot.cell'],
  ['examples', 'trend', 'Plot.lineY', 'moving average'],
  ['examples', 'ranked-bars', 'Plot.barX'],
  ['examples', 'grouped-bars', 'clustered columns'],
  ['examples', 'stacked-allocation', 'Plot.barY'],
  ['examples', 'area', 'Plot.areaY'],
  ['examples', 'mixed-time', 'bars and a line'],
  ['examples', 'distribution', 'Plot.binX', 'histogram'],
  ['examples', 'scatter', 'Plot.dot'],
  ['examples', 'region-map', 'Plot.geo'],
  ['examples', 'facets', 'faceting', 'small multiples'],
].map(([kind, id, ...names]) => ({ kind, id, names }));

const aliases = new Map(visualizeRows.map(({id, names}) => [id, ['visualize', ...names].join(' ')]));

/** Search text for one HTML component or block: its mapped names plus the word Visualize. */
export function visualizeAliases(id) {
  return aliases.get(id) ?? '';
}
