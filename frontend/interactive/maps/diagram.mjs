import { div, el } from '../dom.mjs';

function routeTo(start, end, links) {
  if (start === end) return [];
  for (const link of links.filter(link => link.from === start)) {
    const later = routeTo(link.to, end, links);
    if (later) return [link, ...later];
  }
  return null;
}
function shortTitle(title, limit) {
  if (title.length <= limit) return [title];
  const cut = title.lastIndexOf(' ', limit);
  const end = cut > 0 ? cut : limit;
  const rest = title.slice(end).trimStart();
  return [title.slice(0, end), rest.length > limit ? rest.slice(0, limit - 1) + '…' : rest];
}

function draw(view, data, title, active, traced, select, actionable, illustrated) {
  const stages = [...new Set(data.nodes.map(item => item.stage))].sort((a, b) => a - b);
  const groups = stages.map(stage => data.nodes.filter(item => item.stage === stage));
  const width = view.width;
  const wide = width >= 600;
  const count = Math.max(...groups.map(group => group.length));
  const height = wide ? Math.max(164, count * 91 + 30) : groups.length * 106 + 14;
  const chart = view.svg(view.body, title, width, height);
  const positions = new Map();
  const slot = wide ? (width - 26) / groups.length : 0;
  const cardHeight = illustrated ? 60 : 52;
  groups.forEach((items, stage) => {
    const rowWidth = (width - 26) / items.length;
    items.forEach((item, index) => {
      const x = wide ? 13 + slot * (stage + 0.5) : 13 + rowWidth * (index + 0.5);
      const y = wide ? height / 2 + (index - (items.length - 1) / 2) * 91 : 45 + stage * 106;
      const cardWidth = Math.min(169, wide ? slot - Math.min(23, slot * 0.2) : rowWidth - Math.min(10, rowWidth * 0.15));
      positions.set(item.id, {x, y, cardWidth});
    });
  });
  for (const edge of data.links) {
    const a = positions.get(edge.from), b = positions.get(edge.to);
    const x1 = wide ? a.x + a.cardWidth / 2 : a.x;
    const y1 = wide ? a.y : a.y + cardHeight / 2;
    const x2 = wide ? b.x - b.cardWidth / 2 : b.x;
    const y2 = wide ? b.y : b.y - cardHeight / 2;
    const midX = (x1 + x2) / 2, midY = (y1 + y2) / 2;
    const join = wide ? [midX, y1, midX, y2] : [x1, midY, x2, midY];
    const outline = 'M' + x1 + ',' + y1 + ' C' + join[0] + ',' + join[1] + ' ' +
      join[2] + ',' + join[3] + ' ' + x2 + ',' + y2;
    const selected = traced.includes(edge);
    const line = view.node(chart, 'path', {d: outline, class: 'map-wire' + (selected ? ' map-wire-active' : '')});
    view.node(line, 'title', {}, edge.label);
    const arrow = wide ? [[x2 - 7, y2 - 4], [x2, y2], [x2 - 7, y2 + 4]]
      : [[x2 - 4, y2 - 7], [x2, y2], [x2 + 4, y2 - 7]];
    view.node(chart, 'polyline', {points: arrow.map(point => point.join(',')).join(' '),
      class: 'map-wire' + (selected ? ' map-wire-active' : '')});
  }
  const followed = new Set(traced.flatMap(edge => [edge.from, edge.to]));
  for (const item of data.nodes) {
    const {x, y, cardWidth} = positions.get(item.id);
    const group = view.node(chart, 'g', {class: 'map-diagram-node' +
      (followed.has(item.id) ? ' map-diagram-followed' : '') + (item.id === active ? ' map-diagram-active' : '')});
    view.node(group, 'rect', {x: x - cardWidth / 2, y: y - cardHeight / 2, width: cardWidth, height: cardHeight, rx: 10});
    const lines = shortTitle(item.title, Math.max(3, Math.floor((cardWidth - 12) / 7)));
    const label = view.node(group, 'text', {x, y: y + 4 - (lines.length - 1) * 7, 'text-anchor': 'middle'});
    lines.forEach((line, index) => view.node(label, 'tspan', {x, dy: index ? 14 : 0}, line));
    if (actionable(item.id)) view.mark(group, item.id, item.title, item.id === active, select);
  }
}

export function diagram(view, data, id) {
  const process = id === 'process';
  const illustrated = id === 'technical-illustration';
  const byId = new Map(data.nodes.map(item => [item.id, item]));
  return () => {
    const trail = Array.isArray(view.get('trail')) ? view.get('trail') : [];
    const reached = [data.start];
    for (const key of trail) {
      if (!data.links.some(edge => edge.from === reached.at(-1) && edge.to === key)) break;
      reached.push(key);
    }
    const active = process ? reached.at(-1) : byId.has(view.get('selected')) ? view.get('selected') : data.start;
    const item = byId.get(active);
    const choices = data.links.filter(edge => edge.from === active);
    const traced = process ? reached.slice(1).map((key, index) =>
      data.links.find(edge => edge.from === reached[index] && edge.to === key))
      : routeTo(data.start, active, data.links) ?? [];
    const selection = key => {
      if (!process) view.set({selected: key});
      else if (choices.some(edge => edge.to === key)) view.set({trail: [...reached.slice(1), key]});
      else if (key === reached.at(-2)) view.set({trail: reached.slice(1, -1)});
    };
    if (illustrated && data.backdrop) {
      const src = typeof data.backdrop === 'string' ? data.backdrop : data.backdrop.src;
      const alt = typeof data.backdrop === 'string' ? 'System illustration' : data.backdrop.alt;
      view.body.append(el('img', {src, alt, class: 'map-backdrop'}));
    }
    const chooseable = key => !process || key === reached.at(-2) || choices.some(edge => edge.to === key);
    draw(view, data, process ? 'Branching process' : illustrated ? 'System components and connections' : 'Dependency relationships',
      active, traced, selection, chooseable, illustrated);
    if (process) {
      const controls = div('controls');
      if (reached.length > 1) controls.append(view.button('Back', reached.at(-2), false, selection));
      for (const edge of choices) controls.append(view.button(edge.label, edge.to, false, selection));
      if (!choices.length) controls.append(el('button', {type: 'button', onclick: () => view.set({trail: []})}, 'Restart'));
      view.body.append(controls);
    } else {
      const controls = div('controls');
      for (const node of data.nodes) controls.append(view.button(node.title, node.id, node.id === active, selection));
      view.body.append(controls);
    }
    view.detail(item.title + ' · ' + item.description);
    const path = traced.length ? [traced[0].from, ...traced.map(edge => edge.to)] : [active];
    view.body.append(el('section', {class: 'map-outline'}, el('h3', {}, process ? 'Steps taken' : 'Selected path'),
      el('ol', {}, path.map(id => el('li', {}, byId.get(id).title)))));
  };
}
