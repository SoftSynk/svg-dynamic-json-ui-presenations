import { panel } from './blocks.mjs';
import { g, icon, line, mixColor, num, path, readableTint, rect, stack, textBlock, textWidth, tone } from './primitives.mjs';

const screenPadding = 10;
const compactPadding = 12;
const desktopPadding = 14;
const radius = 14;
// Narrow frames reserve room for the optional figure border and the body gutter.
export const screenInset = 2 * (screenPadding + desktopPadding);
const labelWidth = (text, size) => Math.ceil(textWidth(text, size, false, true));

const wireframes = {
  dashboard: {
    description: 'Three metric tiles above a trend panel and two supporting panels.',
    panels: [[130, 73, 144, 69], [293, 73, 144, 69], [456, 73, 144, 69],
      [130, 161, 470, 73], [130, 253, 280, 65], [429, 253, 171, 65]],
  },
  workspace: {
    description: 'A list and inspector flank the wider work area.',
    panels: [[116, 54, 124, 286], [253, 54, 238, 286, 'accent'], [504, 54, 124, 286]],
  },
  management: {
    description: 'A heading and primary action sit above filters and a record list.',
    panels: [[130, 68, 177, 18, 'mark'], [479, 64, 129, 28, 'mark'],
      [130, 110, 478, 31], ...Array.from({ length: 5 }, (_, i) => [130, 153 + i * 34, 478, 23])],
  },
  settings: {
    description: 'A heading and two grouped panels form a single column.',
    panels: [[169, 72, 161, 18, 'mark'], [169, 111, 392, 76], [169, 206, 392, 76]],
  },
};

/** @param {keyof typeof wireframes} layout */
export function wireframeDescription(layout) {
  return wireframes[layout].description;
}

function shell(w, h, header, rail, ctx, content, sketch = false) {
  const c = ctx.c;
  const chrome = c.canvas;
  const interior = readableTint(c.canvas, c.surface, sketch ? 0.2 : 0.64, c.text, c.muted, c.info);
  const bottom = num(h);
  const innerCorner = num(h - radius);
  const right = num(w);
  const top = num(header);
  // Only the outer corners of the body curve. This keeps the frame native SVG without a clip path.
  const left = rail ? `H${num(rail)}` : `H${radius}Q0 ${bottom} 0 ${innerCorner}`;
  const body = `M${num(rail)} ${top}H${right}V${innerCorner}Q${right} ${bottom} ${num(w - radius)} ${bottom}${left}Z`;
  return rect(0, 0, w, h, chrome, 'none', radius) +
    path(body, 'none', 0, interior) +
    (rail ? line(rail, header, rail, h, c.border) : '') +
    line(0, header, w, header, c.border) + content +
    rect(0, 0, w, h, 'none', c.border, radius, sketch ? 2 : 1);
}

function wireframe(layout, width, ctx) {
  const w = 640, h = 352;
  const { c } = ctx;
  const sidebar = Array.from({ length: 5 }, (_, i) =>
    rect(19, 51 + i * 34, 65, 9, c.muted, 'none', 5)).join('');
  const panels = wireframes[layout].panels.map(([x, y, panelW, panelH, style]) => {
    if (style === 'accent') return g(x, y, tint(panelW, panelH, ctx, c.info, 0.14, 8));
    if (style === 'mark') return rect(x, y, panelW, panelH, c.muted, 'none', 6);
    return g(x, y, tint(panelW, panelH, ctx, c.border, 0.57, panelH < 24 ? 5 : 9));
  }).join('');
  return {
    height: h * width / w,
    svg: `<g data-wireframe="${layout}" transform="scale(${width / w})">` +
      shell(w, h, 42, 104, ctx, `<g opacity="0.45">${sidebar}</g>` + panels, true) + '</g>',
  };
}

function screenText(text, width, ctx, options) {
  return textBlock(text, width, ctx, { ...options, conservativeWidth: true });
}

function label(value, width, ctx, options) {
  return value ? screenText(value, width, ctx, options) : null;
}

function tint(w, h, ctx, color, opacity, corner) {
  return rect(0, 0, w, h, mixColor(ctx.c.canvas, color, opacity), 'none', corner);
}

function button(value, w, ctx, filled = false) {
  const b = screenText(value, w - 18, ctx, {
    size: 14, weight: 600, align: 'center', color: filled ? ctx.c.canvas : ctx.c.text,
  });
  const h = b.height + 15;
  return {
    height: h,
    svg: rect(0, 0, w, h, filled ? ctx.c.text : ctx.c.canvas, filled ? 'none' : ctx.c.border, 8) +
      g(9, 7, b.svg),
  };
}

function centerY(height, block) {
  return (height - block.height) / 2;
}

function choices(items, active, w, ctx, rail = false) {
  let x = 0, y = 0, rowHeight = 0, svg = '';
  for (const [i, item] of items.entries()) {
    const width = rail ? w : Math.min(w, labelWidth(item, 14) + 21);
    if (x && x + width > w) {
      x = 0;
      y += rowHeight + 4;
      rowHeight = 0;
    }
    const selected = i === active;
    const b = screenText(item, width - 18, ctx, { size: 14, weight: selected ? 700 : 400,
      color: selected ? ctx.c.info : ctx.c.muted });
    const h = b.height + 10;
    const selection = selected
      ? rect(0, 0, width, h, readableTint(ctx.c.canvas, ctx.c.info, 0.09, ctx.c.info), 'none', 7)
      : '';
    svg += g(x, y, selection + g(9, 5, b.svg));
    rowHeight = Math.max(rowHeight, h);
    x += width + 4;
  }
  return { height: y + rowHeight, svg };
}

function screenHeading(p, w, ctx) {
  const c = ctx.c;
  const preferred = p.action ? labelWidth(p.action, 14) + 24 : 0;
  const inline = preferred > 0 && w >= 330;
  const actionWidth = Math.min(preferred, w * (inline ? 0.36 : 1));
  const contentW = inline ? w - actionWidth - 12 : w;
  const heading = stack([
    label(p.breadcrumb, contentW, ctx, { size: 14, color: c.muted }),
    label(p.title, contentW, ctx, { size: w < 330 ? 24 : 28, weight: 700 }),
    label(p.description, contentW, ctx, { size: 14, color: c.muted }),
  ], 4, ctx.nodeId);
  if (!p.action) return heading;
  const action = button(p.action, actionWidth, ctx, true);
  if (!inline || !heading.height) return stack([heading, action], 10, ctx.nodeId);
  const height = Math.max(heading.height, action.height);
  return { height, svg: heading.svg + g(w - actionWidth, centerY(height, action), action.svg) };
}

function detailedScreen(p, w, ctx, children, render, minimumContentWidth) {
  const { c } = ctx;
  const navigation = p.navigation ?? [];
  const tools = p.tools ?? [];
  const desiredRail = Math.min(184, Math.floor(w * 0.24));
  const rail = navigation.length && w >= 560 && w - desiredRail - 2 * desktopPadding >= minimumContentWidth
    ? desiredRail : 0;
  const pad = rail ? desktopPadding : compactPadding;
  const hasHeader = p.brand || tools.length || navigation.length;
  const toolWidth = tools.length * 23;
  const menuOffset = navigation.length ? 25 : 0;
  const brand = label(p.brand, w - 2 * pad - menuOffset - toolWidth, ctx, { size: 16, weight: 700 });
  const header = hasHeader ? Math.max(42, (brand?.height ?? 0) + 16) : 0;
  const middle = header / 2;
  let chrome = brand ? g(pad + menuOffset, centerY(header, brand), brand.svg) : '';
  if (menuOffset) chrome += line(pad, middle - 4, pad + 13, middle - 4, c.muted, 1.5) +
    line(pad, middle + 3, pad + 9, middle + 3, c.muted, 1.5);
  tools.forEach((name, index) => {
    chrome += icon(name, w - pad - toolWidth + index * 23 + 3, middle - 8, 16, c.muted);
  });
  const navWidth = (rail || w) - 2 * pad;
  const nav = stack([
    label(p.navigationLabel, navWidth, ctx, { size: 12, weight: 600, color: c.muted }),
    choices(navigation, p.activeNav, navWidth, ctx, rail > 0),
  ], 8, ctx.nodeId);
  const contentWidth = w - rail - 2 * pad;
  function* contentBlocks() {
    if (!rail) yield nav;
    yield screenHeading(p, contentWidth, ctx);
    for (const child of children) yield render(child, contentWidth, ctx);
  }
  const content = stack(contentBlocks(), 13, ctx.nodeId);
  const height = header + 2 * pad + Math.max(rail ? nav.height : 0, content.height);
  const contents = chrome + (rail ? g(pad, header + pad, nav.svg) : '') +
    g(rail + pad, header + pad, content.svg);
  if (!header) return { height, svg: rect(0, 0, w, height, c.surface, c.border, radius) + contents };
  return { height, svg: shell(w, height, header, rail, ctx, contents) };
}

/** Render either a named wireframe or a detailed screen around ordinary presentation children. */
export function appScreen(p, w, ctx, children, render, minimumContentWidth) {
  const framed = Boolean(p.caption || p.note);
  const innerW = w - (framed ? screenPadding * 2 : 0);
  const frame = p.wireframe
    ? wireframe(p.wireframe, innerW, ctx)
    : detailedScreen(p, innerW, ctx, children, render, minimumContentWidth);
  if (!framed) return frame;
  const caption = stack([
    label(p.caption, innerW, ctx, { size: 16, weight: 700 }),
    label(p.note, innerW, ctx, { size: 14, color: ctx.c.muted }),
  ], 3, ctx.nodeId);
  return panel(w, ctx, stack([frame, caption], 9, ctx.nodeId), { padding: screenPadding });
}

function recordTools(p, w, ctx) {
  const c = ctx.c;
  if (!p.search && !p.filter) return null;
  const filterWidth = p.filter ? Math.min(labelWidth(p.filter, 14) + 24, p.search ? w * 0.36 : w) : 0;
  const filter = p.filter ? button(p.filter, filterWidth, ctx) : null;
  if (!p.search) return filter;
  const searchWidth = w - (filter ? filterWidth + 8 : 0);
  const search = screenText(p.search, searchWidth - 35, ctx, { size: 14, color: c.muted });
  const height = Math.max(search.height + 15, filter?.height ?? 0);
  return {
    height,
    svg: rect(0, 0, searchWidth, height, c.canvas, c.border, 8) +
      icon('search', 10, height / 2 - 7, 14, c.muted) +
      g(28, centerY(height, search), search.svg) +
      (filter ? g(w - filterWidth, centerY(height, filter), filter.svg) : ''),
  };
}

function recordRow(row, w, ctx, chevron) {
  const c = ctx.c;
  const titleX = row.icon ? 40 : 0;
  const rightInset = chevron ? 14 : 0;
  const available = w - titleX - rightInset;
  const sideStatus = row.status && available >= 295;
  const statusWidth = Math.min(available * (sideStatus ? 0.42 : 1), labelWidth(row.status ?? '', 12) + 21);
  const textW = sideStatus ? available - statusWidth - 12 : available;
  const ink = row.tone && row.tone !== 'neutral' ? tone(ctx, row.tone) : c.muted;
  const statusLabel = label(row.status, statusWidth - 16, ctx, {
    size: 12, weight: 700, color: ink, align: sideStatus ? 'center' : 'start',
  });
  const status = statusLabel && {
    height: statusLabel.height + 6,
    svg: rect(0, 0, statusWidth, statusLabel.height + 6, readableTint(c.canvas, ink, 0.095, ink), 'none', 7) +
      g(8, 3, statusLabel.svg),
  };
  const body = stack([
    screenText(row.title, textW, ctx, { size: 15, weight: 700 }),
    label(row.description, textW, ctx, { size: 13, color: c.muted }),
    sideStatus ? null : status,
  ], 4, ctx.nodeId);
  const height = Math.max(row.icon ? 30 : 0, body.height, sideStatus ? status.height : 0) + 22;
  const center = height / 2;
  const lead = row.icon ? g(0, center - 15,
    tint(30, 30, ctx, c.info, 0.085, 8) + icon(row.icon, 7, 7, 16, c.info)) : '';
  const tail = chevron ? g(w - 7, center,
    path('M0 -4L4 0L0 4', c.muted, 1.4)) : '';
  return {
    height,
    svg: line(0, 0, w, 0, c.border) + lead + g(titleX, centerY(height, body), body.svg) +
      (sideStatus ? g(w - rightInset - statusWidth, centerY(height, status), status.svg) : '') + tail,
  };
}

function recordFooter(p, w, ctx) {
  if (!p.summary && !p.pagination) return null;
  const c = ctx.c;
  const side = p.summary && p.pagination && w >= 310;
  const pageWidth = side ? Math.min(w * 0.48, labelWidth(p.pagination, 13) + 4) : w;
  const summary = label(p.summary, side ? w - pageWidth - 12 : w, ctx, { size: 13, color: c.muted });
  const pagination = label(p.pagination, pageWidth, ctx, { size: 13, color: c.text, align: side ? 'end' : 'start' });
  const content = side
    ? { height: Math.max(summary.height, pagination.height), svg: summary.svg + g(w - pageWidth, 0, pagination.svg) }
    : stack([summary, pagination], 4, ctx.nodeId);
  return { height: content.height + 10, svg: line(0, 0, w, 0, c.border) + g(0, 10, content.svg) };
}

/** Render labeled records and optional static screen controls. */
export function recordList(p, w, ctx) {
  const padding = 12;
  const inner = w - 2 * padding;
  const content = stack([
    recordTools(p, inner, ctx),
    p.tabs && choices(p.tabs, p.activeTab, inner, ctx),
    p.rows.length
      ? stack(p.rows.map(row => recordRow(row, inner, ctx, p.rowChevron)), 0, ctx.nodeId)
      : screenText(p.empty, inner, ctx, { size: 14, color: ctx.c.muted }),
    recordFooter(p, inner, ctx),
  ], 9, ctx.nodeId);
  return panel(w, ctx, content, { padding, radius });
}
