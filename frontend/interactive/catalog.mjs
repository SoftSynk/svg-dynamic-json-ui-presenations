import entries from './registry.json' with { type: 'json' };

export const htmlEntries = entries.map(entry => ({
  ...entry,
  thumbnail: './thumbnails/' + entry.id + '.jpg',
}));

/** Full components available as standalone templates and as blocks in a composition. */
export const componentEntries = htmlEntries.filter(entry => entry.group !== 'composition');

export function entryFor(id) {
  const entry = htmlEntries.find(item => item.id === id);
  if (!entry) throw new Error('Choose a registered interactive template.');
  return entry;
}
