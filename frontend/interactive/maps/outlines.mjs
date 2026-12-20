import { div, el } from '../dom.mjs';

export function ownership(view, data) {
  const root = data.root;
  return () => {
    const collapsed = new Set(Array.isArray(view.get('collapsed')) ? view.get('collapsed') : []);
    const visible = [];
    function collect(item) {
      visible.push(item);
      if (!collapsed.has(item.id)) (item.children ?? []).forEach(collect);
    }
    collect(root);
    const selected = visible.find(item => item.id === view.get('selected')) ?? root;
    const choose = selected => view.set({selected});
    function branch(item) {
      const expanded = !collapsed.has(item.id);
      const entry = el('li', {}, div('map-tree-row',
        view.button(item.title, item.id, item === selected, choose, 'tree'),
        el('span', {class: 'muted'}, item.owner)));
      if (item.children?.length) {
        const toggle = el('button', {type: 'button', 'aria-expanded': String(expanded),
          'aria-label': (expanded ? 'Collapse ' : 'Expand ') + item.title, 'data-map-focus': 'expand/' + item.id,
          onclick: () => {
            if (expanded) collapsed.add(item.id);
            else collapsed.delete(item.id);
            view.set({collapsed: [...collapsed], selected: item.id});
          }}, expanded ? '−' : '+');
        entry.firstElementChild.prepend(toggle);
        if (expanded) entry.append(el('ul', {}, item.children.map(branch)));
      }
      return entry;
    }
    view.body.append(el('ul', {class: 'map-tree', 'aria-label': 'Ownership hierarchy'}, branch(root)));
    view.detail(selected.title + ' · Responsible team ' + selected.owner + ' · ' +
      (selected.children?.length ? selected.children.length + ' direct reports' : 'Service owner'));
  };
}

const formatDay = new Intl.DateTimeFormat('en-US', {year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC'});
export function timeline(view, data) {
  const events = [...data.events].sort((a, b) => a.date.localeCompare(b.date));
  const byId = new Map(events.map(event => [event.id, event]));
  const dates = events.map(event => Date.parse(event.date));
  const span = dates.at(-1) - dates[0];
  return () => {
    const selected = byId.get(view.get('selected')) ?? events[0];
    const select = selected => view.set({selected});
    const width = view.width;
    const phases = [...new Set(events.map(event => event.phase))];
    const graph = view.svg(view.body, 'Milestone dates and phases', width, 108);
    const positions = events.map((event, index) => ({
      x: span ? 20 + (width - 40) * (dates[index] - dates[0]) / span : width / 2,
      y: 27 + (index % 3) * 19,
    }));
    view.node(graph, 'line', {x1: 20, x2: width - 20, y1: 83, y2: 83, class: 'map-axis'});
    events.forEach((event, i) => {
      const {x, y} = positions[i];
      const fill = 'var(--series-' + (phases.indexOf(event.phase) % 6 + 1) + ')';
      view.node(graph, 'line', {x1: x, x2: x, y1: y, y2: 83, stroke: fill, 'stroke-opacity': 0.5, 'stroke-width': 1.5});
      const mark = view.node(graph, 'circle', {cx: x, cy: y, r: event === selected ? 8 : 5.5, fill});
      view.mark(mark, event.id, event.title + ', ' + event.date + ', ' + event.phase, event === selected, select);
    });
    view.node(graph, 'text', {x: 20, y: 101, class: 'map-date'}, events[0].date);
    if (span) view.node(graph, 'text', {x: width - 20, y: 101, 'text-anchor': 'end', class: 'map-date'}, events.at(-1).date);
    const entries = el('ol', {class: 'map-milestones', 'aria-label': 'Release milestones'});
    const buttons = [];
    for (const [index, event] of events.entries()) {
      const button = view.button(event.title, event.id, event === selected, select, 'milestone');
      buttons.push(button);
      button.addEventListener('keydown', keyboard => {
        const next = {ArrowRight: index + 1, ArrowDown: index + 1, ArrowLeft: index - 1, ArrowUp: index - 1,
          Home: 0, End: events.length - 1}[keyboard.key];
        if (next === undefined) return;
        keyboard.preventDefault();
        const indexToFocus = Math.max(0, Math.min(events.length - 1, next));
        buttons[indexToFocus].focus();
      });
      const phase = el('span', {class: 'map-phase'}, event.phase);
      phase.style.setProperty('--map-swatch', 'var(--series-' + (phases.indexOf(event.phase) % 6 + 1) + ')');
      entries.append(el('li', {}, button, el('time', {datetime: event.date}, formatDay.format(dates[index])), phase));
    }
    view.body.append(entries);
    view.detail(selected.title + ' · ' + formatDay.format(Date.parse(selected.date)) + ' · ' +
      selected.phase + ' · ' + selected.description);
    view.body.append(el('p', {class: 'map-dependencies'}, selected.depends.length ?
      'Dependencies · ' + selected.depends.map(key => byId.get(key).title).join(' · ') : 'No dependencies'));
  };
}

export function sequence(view, data) {
  return () => {
    const storedIndex = view.get('step');
    const index = Number.isInteger(storedIndex) && storedIndex >= 0 && storedIndex < data.screens.length ? storedIndex : 0;
    const screen = data.screens[index];
    const record = data.records.find(item => item.id === view.get('selected')) ?? data.records[0];
    const step = index => view.set({step: index});
    const nav = div('controls map-screens');
    nav.setAttribute('role', 'group');
    nav.setAttribute('aria-label', 'Access walkthrough screens');
    data.screens.forEach((item, order) => {
      nav.append(view.button(item.title, order, order === index, step, 'screen'));
    });
    const change = el('select', {'aria-label': 'Record'}, data.records.map(item =>
      el('option', {value: item.id, selected: item === record}, item.name)));
    change.dataset.mapFocus = 'record';
    change.addEventListener('change', () => view.set({selected: change.value}));
    view.body.append(nav, el('label', {class: 'field map-record'}, el('span', {}, 'Record'), change));
    const pair = (term, value, accent) => div('map-attribute',
      el('dt', {class: 'muted'}, term), el('dd', {class: accent ? 'map-featured' : undefined}, value));
    const values = screen.value === 'both'
      ? [pair(data.field + ' before', record.before, true), pair(data.field + ' proposed', record.after, true)]
      : [pair(data.field, record[screen.value], true)];
    view.body.append(el('section', {class: 'map-preview'},
      div('map-preview-bar', el('h3', {}, screen.title), el('p', {class: 'muted'}, screen.description)),
      div('map-preview-record', el('h4', {}, record.name), el('p', {class: 'muted'}, record.team),
        el('dl', {class: values.length === 2 ? 'map-values' : undefined}, values))));
    view.detail(record.name + ' · ' + data.field + ' · ' +
      (screen.value === 'before' ? record.before : screen.value === 'after' ? record.after : record.before + ' → ' + record.after));
  };
}
