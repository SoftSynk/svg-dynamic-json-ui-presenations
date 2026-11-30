export const progressStatuses = {
  blocked: { label: 'Blocked', tone: 'danger' },
  in_progress: { label: 'In progress', tone: 'info' },
  unverified: { label: 'Unverified', tone: 'warning' },
  done: { label: 'Done', tone: 'success' },
  pending: { label: 'Pending', tone: 'neutral' },
};

export const progressInputSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['title', 'summary', 'items'],
  properties: {
    title: { type: 'string', minLength: 1, maxLength: 72 },
    summary: { type: 'string', minLength: 1, maxLength: 180 },
    items: {
      type: 'array',
      minItems: 1,
      maxItems: 5,
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['label', 'status'],
        properties: {
          label: { type: 'string', minLength: 1, maxLength: 64 },
          status: { type: 'string', enum: Object.keys(progressStatuses) },
          detail: { type: 'string', minLength: 1, maxLength: 140 },
          evidence: {
            type: 'string', minLength: 1, maxLength: 120,
            description: 'Observed result or source. Required for done.',
          },
        },
      },
    },
    next: { type: 'string', minLength: 1, maxLength: 160 },
  },
};
