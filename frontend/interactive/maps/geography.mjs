import { geoArea, geoMercator, geoPath } from 'd3';
import { div, el, numeric } from '../dom.mjs';

function polygon(place) {
  const geometry = {type: 'Polygon', coordinates: [place.coordinates]};
  if (geoArea(geometry) > 2 * Math.PI) geometry.coordinates = [[...place.coordinates].reverse()];
  return {type: 'Feature', properties: {id: place.id}, geometry};
}

export function geography(view, data, id) {
  const regions = id === 'region-map';
  const boundaries = data.borders.map(polygon);
  const values = new Map((data.values ?? []).map(item => [item.id, item.value]));
  const places = regions ? data.borders : data.locations;
  const position = new Map(places.map(place => [place.id, place]));
  const high = Math.max(1, ...values.values());
  const placeColor = value => 'color-mix(in srgb, var(--map-heat) ' + (10 + Math.min(value / high, 1) * 56) + '%, var(--surface))';
  return () => {
    const selected = position.get(view.get('selected')) ?? places[0];
    const choose = id => view.set({selected: id});
    const width = view.width;
    const height = Math.min(400, Math.max(width * 0.72, Math.min(width, 300)));
    const chart = view.svg(view.body, regions ? 'Coverage by region' : 'Projected routes and locations', width, height);
    const extent = {type: 'FeatureCollection', features: [...boundaries, ...(regions ? [] : places.map(place =>
      ({type: 'Feature', geometry: {type: 'Point', coordinates: place.coordinates}})))]};
    const project = geoMercator().fitExtent([[18, 15], [width - 18, height - 17]], extent);
    const path = geoPath(project);
    let outline;
    for (const [index, feature] of boundaries.entries()) {
      const place = data.borders[index];
      const value = values.get(place.id);
      const shape = view.node(chart, 'path', {
        d: path(feature), fill: !regions ? 'var(--soft)' : value === undefined ? 'var(--surface)' : placeColor(value),
        class: 'map-boundary' + (regions && value === undefined ? ' map-unmeasured' : ''),
      });
      if (!regions) continue;
      if (place.id === selected.id) outline = path(feature);
      const [x, y] = path.centroid(feature);
      if (Number.isFinite(x) && Number.isFinite(y)) {
        view.node(chart, 'text', {x, y, class: 'map-region-label', 'text-anchor': 'middle'}, place.name);
      }
      view.mark(shape, place.id, place.name + ' · ' + (value === undefined ? 'Missing coverage data' : numeric(value) + ' ' + data.unit),
        place.id === selected.id, choose);
    }
    // Neighbouring regions would cover an outline drawn on the selected shape itself.
    if (outline) view.node(chart, 'path', {d: outline, class: 'map-selected-outline', 'aria-hidden': 'true'});
    if (!regions) {
      for (const [index, route] of data.routes.entries()) {
        const geometry = {type: 'LineString', coordinates: route.locations.map(id => position.get(id).coordinates)};
        const segment = view.node(chart, 'path', {d: path(geometry), fill: 'none', class: 'map-route',
          stroke: 'var(--series-' + (index % 6 + 1) + ')', 'stroke-dasharray': index % 2 ? '7 4' : undefined});
        view.node(segment, 'title', {}, route.name);
      }
      // A name moves below its pin when the name beside it already fills the space above.
      const below = new Set();
      const names = [];
      for (const place of places) {
        const [x, y] = project(place.coordinates);
        const half = place.name.length * 3.4 + 3;
        if (names.some(name => Math.abs(name.x - x) < name.half + half && Math.abs(name.y - y) < 16)) below.add(place.id);
        else names.push({x, y, half});
      }
      for (const place of [...places.filter(place => place !== selected), selected]) {
        const [x, y] = project(place.coordinates);
        const pin = view.node(chart, 'circle', {cx: x, cy: y, r: place === selected ? 8 : 6,
          fill: 'var(--series-1)', class: 'map-pin'});
        view.mark(pin, place.id, place.name + ', ' + place.coordinates.join(', '), place.id === selected.id, choose);
        view.node(chart, 'text', {x, y: below.has(place.id) ? y + 22 : y - 14, class: 'map-geolabel', 'text-anchor': 'middle'}, place.name);
      }
    }
    const picker = div('controls');
    for (const place of places) picker.append(view.button(place.name, place.id, place === selected, choose, 'place'));
    view.body.append(picker);
    if (regions) {
      const value = values.get(selected.id);
      view.detail(selected.name + ' · ' + (value === undefined ? 'Missing coverage data' : numeric(value) + ' ' + data.unit.toLowerCase()));
      const legend = el('ul', {class: 'map-legend', 'aria-label': 'Coverage legend'},
        [['0 ' + data.unit.toLowerCase(), placeColor(0)], [numeric(high) + ' ' + data.unit.toLowerCase(), placeColor(high)],
          ['Missing data · dashed', 'var(--surface)']].map(([name, fill]) => {
          const swatch = el('span', {'aria-hidden': 'true'});
          swatch.style.setProperty('--map-swatch', fill);
          return el('li', {}, swatch, name);
        }));
      const attribution = data.attribution.split(' · ').filter(value => value !== data.source && value !== data.vintage);
      const boundary = ['Boundary source ' + data.source, 'Vintage ' + data.vintage, ...attribution].join(' · ');
      view.body.append(legend, el('p', {class: 'muted'}, boundary));
      const unmatched = [...values.keys()].filter(key => !position.has(key));
      if (unmatched.length) view.body.append(el('p', {class: 'muted'}, 'Values without a boundary · ' + unmatched.join(', ')));
    } else {
      const routes = data.routes.filter(route => route.locations.includes(selected.id)).map(route => route.name);
      view.detail(selected.name + ' · Longitude ' + selected.coordinates[0] + '° · Latitude ' +
        selected.coordinates[1] + '° · ' + selected.details);
      if (routes.length) view.body.append(el('p', {class: 'muted'}, routes.join(' · ')));
      view.body.append(el('p', {class: 'muted'}, data.attribution));
    }
  };
}
