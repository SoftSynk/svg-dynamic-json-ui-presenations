import { axisBottom, axisLeft, extent, scaleLinear, scaleUtc, select } from 'd3';

const namespace = 'http://www.w3.org/2000/svg';
export const number = new Intl.NumberFormat('en-US', {maximumFractionDigits: 2}).format;
export const percent = new Intl.NumberFormat('en-US', {style: 'percent', maximumFractionDigits: 1}).format;
export const signed = value => (value > 0 ? '+' : value < 0 ? '−' : '') + number(Math.abs(value));
const dateFormat = new Intl.DateTimeFormat('en-US', {month: 'short', day: 'numeric', timeZone: 'UTC'});
export const date = value => dateFormat.format(typeof value === 'string' ? new Date(value) : value);
export const utcDate = value => new Date(value + 'T00:00:00.000Z');
export const color = index => 'var(--series-' + ((index % 6) + 1) + ')';
/** Heat ramp whose strongest step still carries ink-colored labels in both themes. */
export const heat = share => 'color-mix(in srgb, var(--ana-heat) ' + (6 + Math.min(1, share) * 60) + '%, var(--surface))';
export const list = values => [...new Set(values)];
export const unit = data => data.unit || 'Value';
export const measured = value => value === null ? 'Unmeasured' : number(value);

export function html(tag, parent, text, attributes = {}) {
  const element = document.createElement(tag);
  Object.entries(attributes).forEach(([name, value]) => element.setAttribute(name, value));
  if (text !== undefined) element.textContent = text;
  parent.append(element);
  return element;
}

export function svg(tag, parent, attributes = {}, text) {
  const element = document.createElementNS(namespace, tag);
  Object.entries(attributes).forEach(([name, value]) => {
    if (value !== null && value !== undefined) element.setAttribute(name, value);
  });
  if (text !== undefined) element.textContent = text;
  parent.append(element);
  return element;
}

export function range(values, {zero = true, nice = true} = {}) {
  let [low, high] = extent(zero ? [0, ...values] : values);
  if (low === undefined) [low, high] = [0, 1];
  if (low === high) {
    if (low === 0 && zero) high = 1;
    else [low, high] = [low - Math.max(1, Math.abs(low) / 10), high + Math.max(1, Math.abs(high) / 10)];
  }
  const scale = scaleLinear().domain([low, high]);
  return nice ? scale.nice(5) : scale;
}

export function timeScale(values) {
  const [low, high] = extent(values);
  const domain = +low === +high ? [new Date(+low - 43200000), new Date(+high + 43200000)] : [low, high];
  return scaleUtc().domain(domain);
}

export function axes(svgRoot, x, y, box, { xText, yText, xLabels, yLabels, xTick, yTick } = {}) {
  const { left, right, top, bottom } = box;
  if (x) {
    // Horizontal charts read against vertical gridlines. Every other chart uses the value axis.
    const axis = axisBottom(x).ticks(Math.max(2, Math.floor((right - left) / 76)))
      .tickSizeInner(y ? 0 : top - bottom).tickSizeOuter(0).tickPadding(10);
    if (xTick) axis.tickFormat(xTick);
    if (xLabels) axis.tickValues(xLabels);
    select(svg('g', svgRoot, {transform: 'translate(0 ' + bottom + ')', class: 'ana-axis' + (y ? '' : ' ana-grid')})).call(axis);
    if (xText) svg('text', svgRoot, {
      x: (left + right) / 2, y: bottom + 36, 'text-anchor': 'middle', class: 'ana-unit',
    }, xText);
  }
  if (y) {
    const axis = axisLeft(y).ticks(Math.max(2, Math.floor((bottom - top) / 44))).tickSize(0 - (right - left)).tickSizeOuter(0).tickPadding(10);
    if (yTick) axis.tickFormat(yTick);
    if (yLabels) axis.tickValues(yLabels);
    select(svg('g', svgRoot, {transform: 'translate(' + left + ' 0)', class: 'ana-axis ana-grid'})).call(axis);
    if (yText) svg('text', svgRoot, {x: 0, y: top - 14, class: 'ana-unit'}, yText);
  }
}

export function rule(parent, x1, y1, x2, y2, attrs = {}) {
  return svg('line', parent, {x1, y1, x2, y2, 'vector-effect': 'non-scaling-stroke', ...attrs});
}

export function point(parent, x, y, attrs = {}) {
  return svg('circle', parent, {cx: x, cy: y, r: 4.5, ...attrs});
}

export function rect(parent, x, y, width, height, attrs = {}) {
  return svg('rect', parent, {x, y, width: Math.max(0, width), height: Math.max(0, height), ...attrs});
}

/** Quiet backdrop for the selected category. Draw it before the axes so gridlines stay visible. */
export function band(parent, x, y, width, height) {
  return rect(parent, x, y, width, height, {class: 'ana-band', rx: 6});
}

/** Dashed hairline that ties a selected point to its axis. */
export function guide(parent, x, top, bottom) {
  return rule(parent, x, top, x, bottom, {class: 'ana-guide', 'stroke-dasharray': '2 3'});
}

export function label(value, width) {
  const limit = Math.max(7, Math.floor(width / 6.6));
  return value.length > limit ? value.slice(0, limit - 1).trimEnd() + '…' : value;
}

const quantity = /^[+−-]?[\d,.]+%?$/;
const placeholder = /^(?:—|Unmeasured|Unavailable|Hidden)$/;
/** A column is numeric when every cell is a quantity or the placeholder for a missing one. */
function isNumeric(cells) {
  const values = cells.map(String);
  return values.some(value => quantity.test(value)) && values.every(value => quantity.test(value) || placeholder.test(value));
}

export function createView(root, api) {
  const wrapper = html('section', root, undefined, {class: 'ana'});
  const controls = html('div', wrapper, undefined, {class: 'controls ana-controls'});
  const frame = html('div', wrapper, undefined, {class: 'ana-frame'});
  let state = {...api.state};
  let painter;
  let lastWidth;

  function update(values) {
    state = {...state, ...values};
    api.save(state);
    paint();
  }

  function set(key, value) {
    update({[key]: value});
  }

  function paint() {
    const active = frame.contains(document.activeElement) ? document.activeElement.dataset.anaFocus : undefined;
    lastWidth = Math.max(240, Math.floor(frame.clientWidth || root.clientWidth || 400));
    frame.replaceChildren();
    painter?.();
    if (active !== undefined) {
      Array.from(frame.querySelectorAll('[data-ana-focus]')).find(element => element.dataset.anaFocus === active)?.focus();
    }
  }

  function field(caption) {
    const entry = html('label', controls, undefined, {class: 'ana-field'});
    html('span', entry, caption);
    return entry;
  }

  const view = {
    get width() { return lastWidth; },
    get: (key, fallback) => state[key] ?? fallback,
    set,
    update,
    select(key, caption, options, fallback) {
      const input = html('select', field(caption), undefined, {'aria-label': caption});
      for (const item of options) {
        const [value, title] = Array.isArray(item) ? item : [item, item];
        html('option', input, title, {value});
      }
      const current = String(state[key] ?? fallback ?? input.options[0].value);
      if ([...input.options].some(option => option.value === current)) input.value = current;
      if (input.value !== String(state[key])) state = {...state, [key]: input.value};
      input.addEventListener('change', () => set(key, input.value));
      return input;
    },
    slider(key, caption, min, max, step, fallback, format = number) {
      const entry = field(caption);
      const readout = html('span', entry.firstElementChild, '', {class: 'ana-readout', 'aria-hidden': 'true'});
      const input = html('input', entry, undefined, {type: 'range', min, max, step, 'aria-label': caption});
      const stored = state[key];
      input.value = typeof stored === 'number' && Number.isFinite(stored) ? stored : fallback;
      if (+input.value !== state[key]) state = {...state, [key]: +input.value};
      function update() {
        readout.textContent = format(+input.value);
        input.setAttribute('aria-valuetext', readout.textContent);
      }
      update();
      input.addEventListener('input', () => {
        update();
        set(key, +input.value);
      });
      return input;
    },
    checks(key, caption, options) {
      const group = html('fieldset', controls, undefined, {class: 'ana-checks'});
      html('legend', group, caption);
      const inputs = options.map((option, index) => {
        const entry = html('label', group, undefined, {class: 'ana-check'});
        const input = html('input', entry, undefined, {type: 'checkbox', value: option});
        input.checked = !Array.isArray(state[key]) || state[key].includes(option);
        html('span', entry, option).style.setProperty('--swatch', color(index));
        return input;
      });
      for (const input of inputs) input.addEventListener('change', () => {
        set(key, inputs.filter(item => item.checked).map(item => item.value));
      });
    },
    legend(entries, parent = frame) {
      const legend = html('ul', parent, undefined, {class: 'ana-legend', 'aria-label': 'Legend'});
      for (const [name, fill, form] of entries) {
        const item = html('li', legend);
        html('span', item, undefined, {class: 'ana-swatch' + (form ? ' ana-' + form + '-swatch' : ''),
          'aria-hidden': 'true'}).style.setProperty('--swatch', fill);
        html('span', item, name);
      }
    },
    draw(callback) {
      painter = callback;
      paint();
      const changed = () => Math.max(240, Math.floor(frame.clientWidth || root.clientWidth || 400)) !== lastWidth;
      let pending = 0;
      const observer = new ResizeObserver(() => {
        if (pending || !changed()) return;
        pending = requestAnimationFrame(() => {
          pending = 0;
          if (changed()) paint();
        });
      });
      observer.observe(frame);
      return () => {
        observer.disconnect();
        cancelAnimationFrame(pending);
      };
    },
    chart(name, height = 275, insets = {}, parent = frame, width = lastWidth) {
      const root = svg('svg', parent, {
        viewBox: '0 0 ' + width + ' ' + height, width, height, role: 'group', 'aria-label': name,
        class: 'ana-svg',
      });
      return {root, width, height, left: insets.left ?? 45, right: width - (insets.right ?? 20),
        top: insets.top ?? 30, bottom: height - (insets.bottom ?? 44)};
    },
    detail(text) {
      html('p', frame, text, {class: 'ana-detail'});
      api.summary(text);
    },
    note(text) {
      html('p', frame, text, {class: 'ana-note muted'});
    },
    table(caption, columns, rows, current, chosen) {
      const wrap = html('div', frame, undefined, {class: 'scroll ana-table'});
      const table = html('table', wrap);
      html('caption', table, caption);
      const header = html('tr', html('thead', table));
      const numeric = columns.map((_, index) => index > 0 && isNumeric(rows.map(row => row[index + 1])));
      columns.forEach((heading, index) => html('th', header, heading,
        {scope: 'col', ...(numeric[index] ? {class: 'ana-number'} : {})}));
      const body = html('tbody', table);
      for (const [key, first, ...cells] of rows) {
        const row = html('tr', body);
        const cell = html('th', row, chosen ? undefined : first, {scope: 'row'});
        if (chosen) {
          const button = html('button', cell, first, {
            type: 'button', 'aria-pressed': String(key === current), 'data-ana-focus': 'table/' + key,
          });
          button.addEventListener('click', () => chosen(key));
        }
        cells.forEach((value, index) => html('td', row, value, numeric[index + 1] ? {class: 'ana-number'} : {}));
      }
      return wrap;
    },
    mark(element, key, title, current, chosen) {
      const selected = key === current;
      element.classList.add('ana-mark');
      if (selected) element.classList.add('ana-selected');
      element.setAttribute('role', 'button');
      element.setAttribute('tabindex', '0');
      element.setAttribute('aria-label', title);
      element.setAttribute('aria-pressed', String(selected));
      element.setAttribute('data-ana-focus', 'mark/' + key);
      svg('title', element, {}, title);
      element.addEventListener('click', () => chosen(key));
      element.addEventListener('keydown', event => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          chosen(key);
        }
      });
      return element;
    },
    frame,
  };
  return view;
}
