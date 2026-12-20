import { div, el } from '../dom.mjs';
import { geography } from './geography.mjs';
import { diagram } from './diagram.mjs';
import { ownership, sequence, timeline } from './outlines.mjs';

const namespace = 'http://www.w3.org/2000/svg';

function node(parent, tag, attrs, text) {
  const item = document.createElementNS(namespace, tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (value !== undefined) item.setAttribute(key, value);
  }
  if (text !== undefined) item.textContent = text;
  parent.append(item);
  return item;
}

export function mount(root, doc, api) {
  const body = div('map-view');
  root.append(body);
  let state = {...api.state};
  let lastWidth;
  function redraw() {
    const key = body.contains(document.activeElement) ? document.activeElement.dataset.mapFocus : undefined;
    lastWidth = Math.max(220, Math.floor(root.clientWidth || 340));
    body.replaceChildren();
    render();
    if (key !== undefined) {
      [...body.querySelectorAll('[data-map-focus]')].find(element => element.dataset.mapFocus === key)?.focus();
    }
  }
  const view = {
    body, node,
    get width() { return lastWidth; },
    get: key => state[key],
    set(value) {
      state = {...state, ...value};
      api.save(state);
      redraw();
    },
    svg(parent, title, width, height) {
      return node(parent, 'svg', {width, height, viewBox: '0 0 ' + width + ' ' + height,
        role: 'group', 'aria-label': title, class: 'map-svg'});
    },
    mark(item, key, title, active, choose) {
      item.classList.add('map-mark');
      item.setAttribute('aria-label', title);
      item.setAttribute('aria-pressed', String(active));
      item.setAttribute('role', 'button');
      item.setAttribute('tabindex', '0');
      item.setAttribute('data-map-focus', 'mark/' + key);
      node(item, 'title', {}, title);
      item.addEventListener('click', () => choose(key));
      item.addEventListener('keydown', event => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          choose(key);
        }
      });
    },
    button(text, key, active, choose, group = 'button') {
      return el('button', {type: 'button', 'aria-pressed': String(active), 'data-map-focus': group + '/' + key,
        onclick: () => choose(key)}, text);
    },
    detail(text) {
      api.summary(text);
      return body.appendChild(el('p', {class: 'map-detail'}, text));
    },
  };
  const {id, data} = doc;
  const implementations = {
    'region-map': geography, 'point-map': geography, graph: diagram, process: diagram,
    'technical-illustration': diagram, tree: ownership, timeline, 'screen-sequence': sequence,
  };
  if (!Object.hasOwn(implementations, id)) throw new Error('Unknown map or diagram.');
  const render = implementations[id](view, data, id);
  redraw();
  const changed = () => Math.max(220, Math.floor(root.clientWidth || 340)) !== lastWidth;
  let pending = 0;
  const observer = new ResizeObserver(() => {
    if (pending || !changed()) return;
    pending = requestAnimationFrame(() => {
      pending = 0;
      if (changed()) redraw();
    });
  });
  observer.observe(root);
  return () => {
    observer.disconnect();
    cancelAnimationFrame(pending);
  };
}
