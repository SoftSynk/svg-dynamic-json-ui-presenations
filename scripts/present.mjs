import { extname } from 'node:path';
import { readInputFile, writeOutput } from '../studio/cli-files.mjs';
import { limits } from '../rendering-engine/index.mjs';
import { renderDeckFile } from '../studio/deck-file.mjs';

async function present([input, output, ...extra]) {
  if (!input || !output || extra.length || extname(input).toLowerCase() !== '.json' || extname(output).toLowerCase() !== '.html') {
    throw new Error('Usage: npm run present -- input.json output.html');
  }
  const { bytes, input: file } = await readInputFile(input, limits.bytes, { notFile: 'Expected a regular JSON file.' });
  const source = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
  const { html, slides } = renderDeckFile(source, { startInPresentation: true });
  const destination = await writeOutput(output, html, { input: file, replace: true, mode: 0o666 });
  console.log(`Exported ${slides.length} ${slides.length === 1 ? 'slide' : 'slides'} to ${destination}`);
}

present(process.argv.slice(2)).catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
