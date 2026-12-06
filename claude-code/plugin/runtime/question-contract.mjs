export const questionTones = ['neutral', 'success', 'warning', 'danger', 'info'];
export const sketchKinds = ['heading', 'text', 'pill', 'button', 'note'];

const text = (maxLength, description) => ({
  type: 'string', minLength: 1, maxLength, ...(description && { description }),
});
const array = (minItems, maxItems, items, description) => ({
  type: 'array', minItems, maxItems, items, ...(description && { description }),
});

export const questionInputSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['question', 'options', 'why'],
  properties: {
    question: text(160, 'One descriptive decision, phrased as a question.'),
    progress: text(40, 'Optional position, for example "Question 8 of 30".'),
    context: text(400, 'What the owner needs to know to decide, in plain English.'),
    options: array(2, 4, {
      type: 'object',
      additionalProperties: false,
      required: ['label', 'description'],
      properties: {
        label: text(64),
        description: text(200, 'What happens if this is chosen.'),
        recommended: { type: 'boolean', description: 'At most one option. The first option is recommended when none is marked.' },
      },
    }),
    why: text(240, 'One or two sentences on why the recommended option is best.'),
    sketch: array(1, 3, {
      type: 'object',
      additionalProperties: false,
      required: ['caption', 'rows'],
      properties: {
        caption: text(48, 'Names the panel, for example "Today" or "Proposed".'),
        rows: array(1, 6, {
          type: 'object',
          additionalProperties: false,
          required: ['kind', 'text'],
          properties: {
            kind: { type: 'string', enum: sketchKinds },
            text: text(100),
            tone: { type: 'string', enum: questionTones, description: 'Only for pill and note rows.' },
          },
        }),
      },
    }, 'Optional mock of what the choice changes: 1 to 3 labelled panels of simple rows.'),
  },
};
