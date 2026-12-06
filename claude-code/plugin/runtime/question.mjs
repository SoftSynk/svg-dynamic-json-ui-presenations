import { readJson } from './input.mjs';
import { questionInputSchema } from './question-contract.mjs';
import { schema } from './vendor/rendering-engine/contract.generated.mjs';

/**
 * Validate a decision question. The recommended option moves first.
 * @param {unknown} input
 */
export function readQuestion(input) {
  const question = readJson(input, questionInputSchema);
  const marked = question.options.flatMap((option, index) => option.recommended ? [index] : []);
  if (marked.length > 1) throw new Error('$/options: mark at most one option as recommended.');
  const [recommended] = question.options.splice(marked[0] ?? 0, 1);
  question.options = [{ ...recommended, recommended: true }, ...question.options.map(({ label, description }) => ({ label, description }))];
  question.sketch?.forEach((panel, panelIndex) => panel.rows.forEach((row, index) => {
    if (row.tone && row.kind !== 'pill' && row.kind !== 'note') {
      throw new Error(`$/sketch/${panelIndex}/rows/${index}/tone: only pill and note rows take a tone.`);
    }
  }));
  return question;
}

const mockRow = (id, { kind, text, tone }) => {
  switch (kind) {
    case 'heading': return { id, type: 'text', props: { text, variant: 'heading' } };
    case 'text': return { id, type: 'text', props: { text } };
    case 'pill': return { id, type: 'badge', props: { label: text, ...(tone && { tone }) } };
    case 'button': return { id, type: 'badge', props: { label: `[ ${text} ]`, tone: 'info' } };
    default: return { id, type: 'callout', props: { text, ...(tone && { tone }) } };
  }
};

const sketchPanel = (panel, index) => ({
  id: `panel-${index + 1}`,
  type: 'card',
  props: { title: panel.caption },
  children: panel.rows.map((row, rowIndex) => mockRow(`panel-${index + 1}-row-${rowIndex + 1}`, row)),
});

/** Compose the one-slide deck for a validated question. */
export function questionDeck(question) {
  const children = [];
  if (question.context) children.push({ id: 'context', type: 'text', props: { text: question.context } });
  if (question.sketch) {
    const panels = question.sketch.map(sketchPanel);
    children.push({
      id: 'sketch', type: 'section',
      props: { title: 'Sketch', description: 'A rough layout of what the choice changes, not a final design.', gap: 'compact' },
      children: [panels.length === 1
        ? panels[0]
        : { id: 'sketch-panels', type: 'grid', props: { columns: panels.length }, children: panels }],
    });
  }
  children.push({
    id: 'options', type: 'comparison',
    props: {
      items: question.options.map(({ label, description, recommended }) => ({
        title: `${recommended ? 'Recommended' : 'Alternative'} · ${label}`,
        tone: recommended ? 'success' : 'neutral',
        description,
        points: [],
      })),
    },
  });
  children.push({ id: 'why', type: 'callout', props: { title: 'Why recommended', text: question.why, tone: 'success' } });

  return {
    version: schema.properties.version.const,
    title: question.question,
    slides: [{
      id: 'question',
      title: question.question,
      ...(question.progress && { subtitle: question.progress }),
      aspect: 'auto',
      root: { id: 'decision', type: 'stack', props: { gap: 'normal' }, children },
    }],
  };
}
