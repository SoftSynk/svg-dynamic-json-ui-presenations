import { constants } from 'node:fs';
import { mkdtemp, open, rename, rm, writeFile } from 'node:fs/promises';
import { dirname, extname, join, resolve } from 'node:path';
import { limits } from '../rendering-engine/index.mjs';
import { readSizedFile } from '../studio/read-sized-file.mjs';
import { renderDeckFile } from '../studio/deck-file.mjs';

async function present([input, output, ...extra]) {
  if (!input || !output || extra.length || extname(input).toLowerCase() !== '.json' || extname(output).toLowerCase() !== '.html') {
    throw new Error('Usage: npm run present -- input.json output.html');
  }
  const file = await open(input, constants.O_RDONLY | constants.O_NONBLOCK);
  let source;
  try {
    const stat = await file.stat();
    if (!stat.isFile()) throw new Error('Expected a regular JSON file.');
    const bytes = await readSizedFile(file, stat.size, limits.bytes);
    source = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
  } finally {
    await file.close();
  }
  const { html, slides } = renderDeckFile(source, { startInPresentation: true });
  const destination = resolve(output);
  const temporary = await mkdtemp(join(dirname(destination), '.presentation-'));
  try {
    const draft = join(temporary, 'deck.html');
    await writeFile(draft, html);
    await rename(draft, destination);
  } finally {
    await rm(temporary, { recursive: true, force: true });
  }
  console.log(`Exported ${slides.length} ${slides.length === 1 ? 'slide' : 'slides'} to ${destination}`);
}

present(process.argv.slice(2)).catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
