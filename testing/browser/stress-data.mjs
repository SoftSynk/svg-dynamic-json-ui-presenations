const chartData = Array.from({ length: 100 }, (_, index) => ({
  label: 'Point ' + index,
  values: { active: index - 50, waiting: 20 - index },
}));
const chart = {
  id: 'stress-chart',
  type: 'chart',
  props: {
    kind: 'bar',
    series: [{ key: 'active', label: 'Active' }, { key: 'waiting', label: 'Waiting' }],
    data: chartData,
  },
};
const graph = {
  id: 'stress-flow',
  type: 'flow',
  props: {
    nodes: Array.from({ length: 15 }, (_, index) => ({ id: 'stage' + index, title: 'Stage ' + index })),
    edges: Array.from({ length: 14 }, (_, index) => ({
      source: 'stage' + index,
      target: 'stage' + (index + 1),
      label: 'Handoff ' + index,
    })),
  },
};
const longText = {
  id: 'stress-label',
  type: 'text',
  props: { text: 'W'.repeat(960) },
};

export function stressPresentation(title = 'Resource limits presentation') {
  const children = Array.from({ length: 195 }, (_, index) => ({
    id: 'text' + index,
    type: 'text',
    props: { text: 'Work queue entry ' + index },
  }));
  children.splice(0, 3, chart, graph, longText);
  const groups = [0, 50, 100, 150].map(start => ({
    id: 'group' + start,
    type: 'stack',
    props: { gap: 'compact' },
    children: children.slice(start, start + 50),
  }));
  return {
    version: '1.0',
    title,
    data: { paddedData: 'x'.repeat(40_000) },
    slides: [{ id: 'stress', root: { id: 'root', type: 'stack', props: {}, children: groups } }],
  };
}
