import { constants } from 'node:fs';
import { link, mkdtemp, open, rename, rm, stat, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { readSizedFile } from './read-sized-file.mjs';

/** Read a bounded regular file and keep its identity for the output check.
 * @param {string} path
 * @param {number} maxBytes
 * @param {{notFile?: string, tooLarge?: string}} [messages]
 */
export async function readInputFile(path, maxBytes, messages = {}) {
  const file = await open(path, constants.O_RDONLY | constants.O_NONBLOCK);
  try {
    const input = await file.stat();
    if (!input.isFile()) throw new Error(messages.notFile ?? 'Use a regular input file.');
    if (messages.tooLarge && input.size > maxBytes) throw new Error(messages.tooLarge);
    return { bytes: await readSizedFile(file, input.size, maxBytes), input };
  } finally {
    await file.close();
  }
}

/** Publish a complete file. A hard link claims a fresh destination without overwriting it.
 * @param {string} path
 * @param {string} body
 * @param {{input?: import('node:fs').Stats, replace?: boolean, mode?: number}} options
 */
export async function writeOutput(path, body, { input, replace = false, mode = 0o600 }) {
  const destination = resolve(path);
  if (input) {
    const existing = await stat(destination).catch(error => {
      if (error.code !== 'ENOENT') throw error;
    });
    if (existing && input.dev === existing.dev && input.ino === existing.ino) {
      throw new Error('Choose a different output path from the input.');
    }
  }
  const directory = await mkdtemp(join(dirname(destination), '.studio-'));
  try {
    const draft = join(directory, 'output');
    await writeFile(draft, body, { flag: 'wx', mode });
    if (replace) await rename(draft, destination);
    else await link(draft, destination);
  } catch (error) {
    if (!replace && error.code === 'EEXIST') {
      throw new Error('Output exists. Choose a new path or pass --force to replace it.');
    }
    throw error;
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
  return destination;
}
