import { diagramLabels } from './diagram.mjs';
import { relationshipLabel } from './graph.mjs';
import { wireframeDescription } from './screens.mjs';

function screenChoices(items, selected) {
  return items?.map((text, i) => i === selected ? text + ' (selected)' : text).join(' · ');
}

/**
 * Produce a plain-text alternative to a validated slide's SVG graphics.
 * @param {import('./validate.mjs').NormalizedPresentation} doc
 * @param {number} [slideIndex]
 * @param {ReadonlySet<string>} [toggled]
 * @returns {string}
 */
export function transcript(doc, slideIndex = 0, toggled = new Set()) {
  const slide = Number.isInteger(slideIndex)
    ? doc.slides[slideIndex]
    : undefined;
  if (!slide) return '';
  const lines = [slide.title || doc.title, slide.subtitle || ''];
  function visit(n, depth) {
    const p = n.props,
      pre = '  '.repeat(depth);
    let s = '';
    let caption;
    switch (n.type) {
      case 'app-screen':
        if (p.wireframe) {
          s = [p.caption || `${p.wireframe} wireframe`, wireframeDescription(p.wireframe), p.note]
            .filter(Boolean).join('\n');
        } else {
          s = [
            p.brand, p.navigationLabel, screenChoices(p.navigation, p.activeNav),
            p.breadcrumb, p.title, p.description, p.action,
          ].filter(Boolean).join('\n');
          caption = [p.caption, p.note].filter(Boolean).join('\n');
        }
        break;
      case 'record-list':
        s = [
          p.search, p.filter, screenChoices(p.tabs, p.activeTab),
          ...(p.rows.length ? p.rows.map(row =>
            [row.title, row.description, row.status].filter(Boolean).join(' — ')) : [p.empty]),
          p.summary, p.pagination,
        ].filter(Boolean).join('\n');
        break;
      case 'diagram':
        s = [p.description, ...diagramLabels(p, toggled)].filter(Boolean).join('\n');
        break;
      case 'text':
      case 'markdown':
        s = p.text;
        break;
      case 'code':
        s = `Code (${p.language})\n${p.code}`;
        break;
      case 'card':
      case 'section':
      case 'hero':
      case 'callout':
        s = [p.eyebrow, p.title, p.description, p.text]
          .filter(Boolean)
          .join(' — ');
        break;
      case 'badge':
        s = p.label;
        break;
      case 'icon':
        s = `Icon: ${p.name}`;
        break;
      case 'metric':
        s = `${p.label}: ${p.value}${p.change ? ' · ' + p.change : ''}`;
        break;
      case 'progress':
        s = `${p.label}: ${p.value}%`;
        break;
      case 'list':
        s = p.items
          .map((item, i) => {
            const label = typeof item === 'string' ? item : [item.title, item.description].filter(Boolean).join(' — ');
            return `${p.ordered ? i + 1 + '.' : '•'} ${label}`;
          })
          .join('\n');
        break;
      case 'table':
        s = [
          p.columns.join(' | '),
          ...p.rows.map((r) => r.map((x) => x ?? '—').join(' | ')),
          p.caption,
        ]
          .filter(Boolean)
          .join('\n');
        break;
      case 'chart':
        s = [
          p.title || p.kind + ' chart',
          p.unit,
          ...p.data.map(
            (d) =>
              `${d.label}: ${p.series.map((x) => `${x.label} ${d.values[x.key]}`).join(', ')}`,
          ),
        ]
          .filter(Boolean)
          .join('\n');
        break;
      case 'flow': {
        const map = new Map(p.nodes.map((x) => [x.id, x.title]));
        s = [
          p.title || 'Flow',
          ...p.nodes.map((x) =>
            [x.title, x.description].filter(Boolean).join(' — '),
          ),
          ...p.edges.map(({ source, target, label }) =>
            relationshipLabel(map.get(source), map.get(target), label),
          ),
        ].join('\n');
        break;
      }
      case 'tree': {
        const byId = new Map(p.items.map((item) => [item.id, item]));
        const paths = new Map();
        function labelPath(item) {
          if (paths.has(item.id)) return paths.get(item.id);
          const label =
            item.parent === null
              ? item.label
              : `${labelPath(byId.get(item.parent))} / ${item.label}`;
          paths.set(item.id, label);
          return label;
        }
        s = p.items.map(labelPath).join('\n');
        break;
      }
      case 'timeline':
        s = p.items
          .map((x) =>
            [x.time, x.title, x.description].filter(Boolean).join(' — '),
          )
          .join('\n');
        break;
      case 'comparison':
        s = p.items
          .map((x) =>
            [x.title, x.description, ...x.points].filter(Boolean).join('\n'),
          )
          .join('\n\n');
        break;
      case 'arrow':
        s = `Direction: ${p.direction}`;
        break;
      case 'connector':
        s = `Branches: ${p.branches}`;
        break;
    }
    if (s) lines.push(pre + s.replaceAll('\n', '\n' + pre));
    for (const child of n.children || []) visit(child, depth + 1);
    if (caption) lines.push(pre + caption.replaceAll('\n', '\n' + pre));
  }
  visit(slide.root, 0);
  return lines.filter(Boolean).join('\n');
}
