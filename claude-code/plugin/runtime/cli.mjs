import { randomBytes } from 'node:crypto';
import { constants } from 'node:fs';
import { lstat, mkdir, mkdtemp, open, realpath, rename, rm, writeFile } from 'node:fs/promises';
import { basename, extname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { limits, normalize, parsePresentation, renderNormalized, renderPresentation } from './vendor/rendering-engine/index.mjs';
import { resolveTheme } from './vendor/rendering-engine/validate.mjs';
import { diagramArtboard } from './vendor/rendering-engine/diagram.mjs';
import { transcript } from './vendor/rendering-engine/transcript.mjs';
import { withDiagramFont } from './vendor/playground/diagram-font.mjs';
import { compactProgressCover, composeProgress } from './progress.mjs';
import { previewHtml } from './preview.mjs';

const inlineWidth = 560;
const maxInlineHeight = 900;
const maxInlineCharacters = 131_072;
const maxArgumentBytes = 48 * 1024;
const sourceName = 'presentation.json';
const previewName = 'preview.html';
const exampleProgress = {
  title: 'Session progress',
  summary: 'Example · Request validation is wired up. Browser behavior still needs a check.',
  items: [
    {
      label: 'Browser error state',
      status: 'unverified',
      detail: 'Check the message and focus order in the form.',
    },
    {
      label: 'Request validation',
      status: 'done',
      detail: 'Invalid requests return the expected error.',
      evidence: 'Illustrative run · 8 API checks passed',
    },
  ],
  next: 'Run the browser smoke test at a narrow viewport.',
};

function progressSource(input) {
  return JSON.stringify(composeProgress(input), null, 2) + '\n';
}

async function run([command, workspace, arg, ...extra]) {
  if (extra.length || !isAbsolute(workspace || '')) {
    throw new Error('Usage: node cli.mjs <progress|deck|deck-file|demo|load> <absolute workspace> [input or id]');
  }
  const root = await realpath(workspace);
  if (!(await lstat(root)).isDirectory()) throw new Error('The active workspace must be a directory.');

  switch (command) {
    case 'progress':
      return publish(root, progressSource(parseProgress(await readInput(arg))));
    case 'deck':
      return publish(root, await readInput(arg));
    case 'deck-file':
      return publish(root, await readDeckFile(root, workspace, arg));
    case 'demo':
      if (arg !== undefined) throw new Error('The demo takes no input.');
      return publish(root, progressSource(exampleProgress));
    case 'load':
      return load(root, arg);
    default:
      throw new Error('Unknown command. Use progress, deck, deck-file, demo, or load.');
  }
}

function parseProgress(raw) {
  try {
    return JSON.parse(raw);
  } catch {
    throw new Error('Progress input must be a valid JSON object.');
  }
}

async function readInput(arg) {
  if (arg !== undefined) {
    if (Buffer.byteLength(arg) > maxArgumentBytes) {
      throw new Error('Inline input exceeds 48 KiB. Use stdin, or use deck-file for a workspace JSON file.');
    }
    return arg;
  }
  if (process.stdin.isTTY) throw new Error('Provide JSON on stdin.');
  const chunks = [];
  let size = 0;
  for await (const chunk of process.stdin) {
    size += chunk.length;
    if (size > limits.bytes) throw new Error('JSON input exceeds the renderer size limit.');
    chunks.push(chunk);
  }
  if (size === 0) throw new Error('Provide JSON on stdin.');
  return utf8(Buffer.concat(chunks, size));
}

function utf8(buffer) {
  try {
    return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(buffer);
  } catch {
    throw new Error('Input must be valid UTF-8.');
  }
}

async function readContainedFile(path, maxBytes) {
  // Some platforms omit O_NOFOLLOW. Check the directory entry as well as the
  // opened handle so a saved preview or JSON source must be a regular file.
  const entry = await lstat(path);
  if (!entry.isFile()) throw new Error('Expected a regular, non-symlink file.');
  const file = await open(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    const stat = await file.stat();
    if (!stat.isFile() || stat.dev !== entry.dev || stat.ino !== entry.ino) {
      throw new Error('File changed while being opened. Try again.');
    }
    if (stat.size > maxBytes) throw new Error('File exceeds the allowed size.');
    const buffer = Buffer.alloc(stat.size + 1);
    let length = 0;
    while (length < buffer.length) {
      const { bytesRead } = await file.read(buffer, length, buffer.length - length);
      if (!bytesRead) break;
      length += bytesRead;
    }
    if (length !== stat.size) throw new Error('File changed while being read. Try again.');
    return buffer.subarray(0, length);
  } finally {
    await file.close();
  }
}

async function readTextFile(path, maxBytes) {
  return utf8(await readContainedFile(path, maxBytes));
}

function isBelow(parent, path) {
  const part = relative(parent, path);
  return Boolean(part) && !isAbsolute(part) && part !== '..' && !part.startsWith(`..${sep}`);
}

async function readDeckFile(root, workspace, arg) {
  if (!arg || extname(arg) !== '.json') throw new Error('Provide a .json file inside the active workspace.');
  let path = resolve(root, arg);
  if (isAbsolute(arg) && isBelow(resolve(workspace), path)) path = resolve(root, relative(resolve(workspace), path));
  if (!isBelow(root, path) || await realpath(path) !== path) {
    throw new Error('The deck JSON must be inside the active workspace and use a direct, non-symlink path.');
  }
  return readTextFile(path, limits.bytes);
}

async function checkedDirectory(path, create = false) {
  if (create) {
    await mkdir(path, { mode: 0o700 }).catch(error => {
      if (error.code !== 'EEXIST') throw error;
    });
  }
  const stat = await lstat(path);
  if (!stat.isDirectory() || await realpath(path) !== path) {
    throw new Error('Presentation storage must use real, non-symlink directories inside the active workspace.');
  }
  return path;
}

async function storageRoot(root, create = false) {
  const config = await checkedDirectory(join(root, '.claude'), create);
  const storage = await checkedDirectory(join(config, 'presentations'), create);
  if (create) {
    await writeFile(join(storage, '.gitignore'), '*\n', { flag: 'wx', mode: 0o600 }).catch(error => {
      if (error.code !== 'EEXIST') throw error;
    });
  }
  return storage;
}

function excerpt(text, limit) {
  const chars = [...text];
  if (chars.length <= limit) return text;
  const clipped = chars.slice(0, limit - 1).join('');
  const space = clipped.lastIndexOf(' ');
  return (space > clipped.length * 0.75 ? clipped.slice(0, space) : clipped).trimEnd() + '…';
}

function fitInline(art, description) {
  if (art.height > maxInlineHeight) return;
  const svg = withDiagramFont(art.svg);
  if (svg.length > maxInlineCharacters) return;
  return { svg, width: art.width, height: art.height, alt: excerpt(description.replace(/\s+/gu, ' ').trim(), 480) };
}

function inlineCard(doc, slide, opening) {
  const original = fitInline(opening, slide.transcript || slide.title);
  if (original) return original;
  const progress = compactProgressCover(doc);
  if (progress) {
    const cover = normalize(progress);
    const compact = fitInline(renderNormalized(cover, { width: inlineWidth }), transcript(cover));
    if (compact) return compact;
  }
  // A tall or heavy slide stays at full resolution in the linked preview.
  // The transcript supplies the excerpt, so the compact cover needs no model.
  const heading = slide.title.replace(/\s+/gu, ' ').trim();
  const title = excerpt(heading, 80);
  const sourceHeading = doc.slides[0].title || doc.title;
  const text = sourceHeading ? slide.transcript.slice(sourceHeading.length) : slide.transcript;
  const body = excerpt(text.replace(/\s+/gu, ' ').trim(), 170);
  const cue = doc.slides.length === 1
    ? 'Open presentation to read the full slide.'
    : `Open presentation to read all ${doc.slides.length} slides.`;
  const children = [];
  if (body) children.push({ id: 'excerpt', type: 'text', props: { text: body } });
  children.push({ id: 'preview-link-hint', type: 'text', props: { text: cue, variant: 'caption' } });
  const cover = renderPresentation({
    version: doc.version, title, theme: doc.theme, tokens: doc.tokens,
    slides: [{ id: 'cover', root: { id: 'content', type: 'stack', props: {}, children } }],
  }, { width: inlineWidth });
  return { svg: cover.svg, width: cover.width, height: cover.height, alt: [title, body, cue].filter(Boolean).join(' ') };
}

function renderDeck(source) {
  let doc;
  try {
    doc = parsePresentation(source);
  } catch (error) {
    if (error.message.startsWith('$: invalid JSON:')) throw new Error('Presentation input is invalid JSON.');
    throw error;
  }
  const renderSlide = (slideIndex, width) => {
    try {
      return renderNormalized(doc, { slideIndex, width });
    } catch (error) {
      throw new Error(`Slide ${slideIndex + 1} at ${width}px failed to render. ${error.message}`, { cause: error });
    }
  };
  const title = doc.title.trim() || 'Presentation';
  const opening = renderSlide(0, inlineWidth);
  const slides = doc.slides.map((slide, index) => {
    const fixed = diagramArtboard(slide.root);
    return {
      title: slide.title?.trim() || (index === 0 ? title : `Slide ${index + 1}`),
      transcript: transcript(doc, index),
      wide: renderSlide(index, 840),
      ...(fixed ? {} : {
        medium: index === 0 ? opening : renderSlide(index, inlineWidth),
        narrow: renderSlide(index, 360),
      }),
    };
  });
  return {
    html: previewHtml(title, doc.theme, resolveTheme(doc), slides, source),
    title,
    slideCount: slides.length,
    ...inlineCard(doc, slides[0], opening),
  };
}

function result(path, { html, ...card }) {
  return {
    ok: true,
    id: basename(path),
    previewPath: join(path, previewName),
    sourcePath: join(path, sourceName),
    ...card,
  };
}

async function publish(root, source) {
  const deck = renderDeck(source);
  const parent = await storageRoot(root, true);
  const artifact = join(parent, randomBytes(16).toString('hex'));
  const temporary = await mkdtemp(join(parent, '.pending-'));
  try {
    await writeFile(join(temporary, sourceName), source, { flag: 'wx', mode: 0o600 });
    await writeFile(join(temporary, previewName), deck.html, { flag: 'wx', mode: 0o600 });
    await checkedDirectory(parent);
    await rename(temporary, artifact);
  } finally {
    await rm(temporary, { recursive: true, force: true });
  }
  return result(artifact, deck);
}

async function load(root, id) {
  if (typeof id !== 'string' || !/^[\da-f]{32}$/u.test(id)) throw new Error('Invalid presentation ID.');
  const parent = await storageRoot(root);
  const artifact = await checkedDirectory(join(parent, id));
  const source = await readTextFile(join(artifact, sourceName), limits.bytes);
  const deck = renderDeck(source);
  const trustedHtml = Buffer.from(deck.html);
  const savedHtml = await readContainedFile(join(artifact, previewName), trustedHtml.length);
  if (!savedHtml.equals(trustedHtml)) {
    throw new Error('The saved preview differs from the current renderer. Render a fresh presentation from its JSON.');
  }
  return result(artifact, deck);
}

try {
  const result = await run(process.argv.slice(2));
  process.stdout.write(JSON.stringify(result) + '\n');
} catch (error) {
  process.stdout.write(JSON.stringify({ ok: false, error: String(error.message).slice(0, 350) }) + '\n');
  process.exitCode = 1;
}
