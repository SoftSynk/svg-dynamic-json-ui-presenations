import {entryFor} from '../frontend/interactive/catalog.mjs';
import {composeDocument, editableSource, fragment} from '../frontend/interactive/authoring.mjs';
import {parseHtml, sourceFor} from '../frontend/interactive/profiles.mjs';
import {playback} from '../frontend/interactive/player.mjs';
import {unknownFields} from '../frontend/interactive/unknown-fields.mjs';

// Cache only the trusted, data-independent runtime per family in a long-lived API process.
const frames = new Map();
function frameFor(doc) {
  const {group} = entryFor(doc.id);
  if (!frames.has(group)) {
    const job = import('../frontend/interactive/build.mjs').then(({runner}) => runner(group));
    frames.set(group, job);
    job.catch(() => frames.delete(group));
  }
  return frames.get(group);
}

/** Validate a Studio draft or editable section, returning only trusted Studio output. */
export async function interactive(input, format) {
  let source, doc;
  if (typeof input === 'string') {
    source = await editableSource(input, frameFor);
    doc = parseHtml(source);
  } else {
    ({source, doc} = composeDocument(input));
  }
  const warnings = unknownFields(doc);
  const meta = {mode: 'html', profile: doc.id, ...(warnings.length && {warnings})};
  if (format === 'check') return {meta};
  if (format === 'source') {
    // The legacy volume fragment has its own trusted inline program. Emit only its data.
    return {meta, type: 'text/html', body: doc.id === 'request-volume' ? sourceFor(doc) : source};
  }
  if (format !== 'html' && format !== 'inline') throw new Error('HTML supports html, source or inline. Use a JSON presentation for SVG.');
  const frame = await frameFor(doc);
  // A stateless build has no reader-selected subset. Keep all supplied observations.
  const body = format === 'inline' ? fragment(doc, frame) : playback(doc, {}, 'all', frame);
  return {meta, type: 'text/html', body};
}
