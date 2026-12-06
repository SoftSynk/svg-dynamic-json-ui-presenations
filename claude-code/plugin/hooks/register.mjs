import { withInline } from '../runtime/input.mjs';
import { progressInputSchema } from '../runtime/progress-contract.mjs';
import { questionInputSchema } from '../runtime/question-contract.mjs';

const demoCommand = 'presentation-demo';
const openCommand = 'presentation-open';
const progressTool = 'mcp__session-visuals__show_progress';
const questionTool = 'mcp__session-visuals__show_question';
const presentationTool = 'mcp__session-visuals__show_presentation';
const cheatSheetPath = 'runtime/vendor/AUTHORING_CHEATSHEET.md';
const widgetLimit = 32_768;
const previewLinkPattern = /^\[Open presentation\]\(<[^<>\r\n]*\/\.claude\/presentations\/([a-f0-9]{32})\/preview\.html>\)$/;
const inlineLimit = 131_072;
const cacheLimit = 12;

function previewLink(path) {
  const windowsPath = /^(?:[A-Za-z]:\\|\\\\)/.test(path);
  const normalized = windowsPath ? path.replaceAll('\\', '/') : path;
  const destination = normalized.replace(/[\\<>&%?#\x00-\x1f\x7f]/g, encodeURIComponent);
  return `[Open presentation](<${destination}>)`;
}

async function render($, nodePath, mode, payload) {
  try {
    const workspace = await $.session.root();
    const command = [nodePath, `${$.plugin.root}/runtime/cli.mjs`, mode, workspace];
    if (mode === 'load' || mode === 'deck-file') command.push(payload);
    const execution = await $.process.run(command, {
      timeoutMs: 5_000,
      env: { NODE_OPTIONS: '' },
      ...(mode === 'progress' || mode === 'question' || mode === 'deck' ? { stdin: payload } : {}),
    });
    const result = JSON.parse(execution.stdout);
    if (result?.ok === false && typeof result.error === 'string') return result;
    if (
      execution.exitCode !== 0 || execution.isStdoutTruncated || result?.ok !== true ||
      typeof result.id !== 'string' || typeof result.previewPath !== 'string' ||
      previewLinkPattern.exec(previewLink(result.previewPath))?.[1] !== result.id ||
      !Number.isInteger(result.slideCount) || result.slideCount < 1 ||
      typeof result.svg !== 'string' || typeof result.alt !== 'string' ||
      (result.widget !== undefined && (typeof result.widget !== 'string' || result.widget.length > widgetLimit || result.widget.includes('\n')))
    ) {
      return { ok: false, error: 'The renderer returned an incomplete result. Run the integration checks.' };
    }
    return result;
  } catch {
    return { ok: false, error: 'The local renderer could not run. Check that Node.js 22 or later is available and the plugin has been prepared.' };
  }
}

function visualOf(artifact) {
  return { link: previewLink(artifact.previewPath), svg: artifact.svg, alt: artifact.alt };
}

function cacheVisual(cache, id, value) {
  cache.delete(id);
  cache.set(id, value);
  if (cache.size > cacheLimit) cache.delete(cache.keys().next().value);
  return value;
}

function remember(state, artifact) {
  return cacheVisual(state.visuals, artifact.id, visualOf(artifact));
}

// The fragment goes first so the link stays the last line, where the card hooks look for it.
const widgetNote = 'Inline widget: pass the next line unchanged as widget_code to the host widget tool.';

async function show($, state, mode, payload, inline) {
  const artifact = await render($, state.nodePath, mode, payload);
  if (!artifact.ok) return { deny: artifact.error };
  const visual = remember(state, artifact);
  return { result: inline === true && artifact.widget ? `${widgetNote}\n${artifact.widget}\n${visual.link}` : visual.link };
}

const pick = (input, schema) => JSON.stringify(Object.fromEntries(
  Object.keys(schema.properties).filter(key => input[key] !== undefined).map(key => [key, input[key]]),
));

const inlineAdvice = 'Pass inline: true when a host widget tool such as show_widget exists. The result then holds an HTML fragment to show through it unchanged, and the link is optional.';
const questionAdvice = [
  'Ask one decision as an options card with an optional sketch. Owner format: one question at a time, a bold descriptive question, Context, then options with the Recommended one first and the others Alternative, and Why recommended in 1 to 2 sentences. Plain English, sentence case.',
  'The recommended option moves first. The optional sketch is 1 to 3 panels of up to 6 rows (heading, text, pill, button, note); pill and note take a tone (neutral, success, warning, danger, info). The server lays it out.',
  inlineAdvice,
  'With the fragment shown inline, write the question, context and why as chat text. Without a widget tool, end the reply with the returned link.',
].join('\n');
const guidance = [
  'Visual updates: for a progress report, a decision question or a work summary the user would rather see than read, use the session-visuals tools instead of hand-built text or HTML. They are deferred: load all three with ToolSearch query select:mcp__session-visuals__show_question,mcp__session-visuals__show_progress,mcp__session-visuals__show_presentation.',
  'show_question asks one decision (options, recommended first, optional sketch). show_progress reports status with evidence. show_presentation renders a free-form deck, and its description is the authoring cheat sheet.',
  'When a host widget tool such as show_widget exists, pass inline: true and show the returned fragment through it; otherwise end the reply with the returned link.',
].join('\n');

function displayArtifact(state, artifact, prefix = '') {
  const text = artifact.ok ? prefix + remember(state, artifact).link : artifact.error;
  return { text, isTextDisplayOnly: true };
}

async function findVisual($, state, text) {
  if (typeof text !== 'string') return;
  const last = text.trimEnd();
  const match = previewLinkPattern.exec(last.slice(last.lastIndexOf('\n') + 1));
  if (!match) return;
  const [link, id] = match;
  // Share in-flight reads and recent misses across redraws. Evicted cards
  // are always recoverable from the checked workspace artifact.
  const value = state.visuals.has(id) ? state.visuals.get(id)
    : render($, state.nodePath, 'load', id).then(artifact => {
      if (artifact.ok && artifact.id === id) return visualOf(artifact);
    });
  const visual = await cacheVisual(state.visuals, id, value);
  return visual?.link === link ? visual : undefined;
}

async function draw($, e, next, visual) {
  if (!visual?.svg || visual.svg.length > inlineLimit) return next(e);
  const original = await next(e);
  const { Box, Svg } = $.ui.resolve(e);
  return Box({
    flexDirection: 'column',
    children: [original, Svg({ source: visual.svg, alt: visual.alt })],
  });
}

export function register(on, { nodePath = 'node' } = {}) {
  const state = { nodePath, visuals: new Map() };

  on('session.start', async ($, e, next) => {
    await $.tool.register({
      name: 'show_progress',
      description: `Show session outcomes, evidence and next action. End the reply with the returned link. ${inlineAdvice}`,
      inputSchema: withInline(progressInputSchema),
      isDeferred: true,
    });
    await $.tool.register({
      name: 'show_question',
      description: questionAdvice,
      inputSchema: withInline(questionInputSchema),
      isDeferred: true,
    });
    // The cheat sheet replaces the reads of the schema, components and limits.
    // Without it, the full guide still works through PRESENTATION_AGENT.md.
    let cheatSheet = `Author from ${$.plugin.root}/runtime/vendor/PRESENTATION_AGENT.md.`;
    try {
      cheatSheet = await $.fs.read(`${$.plugin.root}/${cheatSheetPath}`);
    } catch {}
    await $.tool.register({
      name: 'show_presentation',
      description: `Show a deck from a workspace path or JSON; the tool validates and renders it locally. End the reply with the returned link.\n\n${cheatSheet}`,
      inputSchema: {
        type: 'object',
        properties: {
          presentationPath: { type: 'string', minLength: 1, description: 'Existing .json file in this project.' },
          presentationJson: { type: 'string', minLength: 1, maxLength: 262144 },
        },
        minProperties: 1,
        maxProperties: 1,
        additionalProperties: false,
      },
      isDeferred: true,
    });
    await $.command.register({
      name: demoCommand,
      description: 'Show a sample presentation in the transcript.',
    });
    await $.command.register({
      name: openCommand,
      description: 'Open a workspace presentation without a model turn.',
      argumentHint: '<JSON path>',
    });
    return next(e);
  });

  on('session.end', ($, e, next) => {
    state.visuals.clear();
    return next(e);
  });

  on('prompt.compose', async ($, e, next) => {
    const { sections } = await next(e);
    return { sections: [...sections, { id: 'session-visuals:visuals', text: guidance, scope: 'session' }] };
  });

  on('tool.run', { tool: progressTool }, ($, e) => show($, state, 'progress', pick(e, progressInputSchema), e.inline));
  on('tool.run', { tool: questionTool }, ($, e) => show($, state, 'question', pick(e, questionInputSchema), e.inline));
  on('tool.run', { tool: presentationTool }, ($, e) => {
    const hasPath = e.presentationPath !== undefined;
    const hasJson = e.presentationJson !== undefined;
    const candidate = hasPath ? e.presentationPath : e.presentationJson;
    if (hasPath === hasJson || typeof candidate !== 'string' || !candidate.trim()) {
      return { deny: 'Supply exactly one nonempty presentationPath or presentationJson.' };
    }
    return show($, state, hasPath ? 'deck-file' : 'deck', candidate);
  });

  on('command.run', { command: 'presentation-demo' }, async ($) => {
    return displayArtifact(state, await render($, state.nodePath, 'demo'), 'Sample session progress\n\n');
  });

  on('command.run', { command: 'presentation-open' }, async ($, e) => {
    // Claude supplies the raw argument text. Keep the full path as one argv entry.
    const raw = e.args.trim();
    const quote = raw[0];
    const path = (quote === '"' || quote === "'") && raw.endsWith(quote) ? raw.slice(1, -1) : raw;
    if (!path.trim()) return { text: 'Use /presentation-open <workspace JSON path>.', isTextDisplayOnly: true };
    return displayArtifact(state, await render($, state.nodePath, 'deck-file', path));
  });

  on('ui.render', { component: 'AssistantMessage', surface: 'desktop' }, async ($, e, next) => {
    if (e.props.isSummary) return next(e);
    return draw($, e, next, await findVisual($, state, e.props.text));
  });
  on('ui.render', { component: 'CommandOutput', surface: 'desktop' }, async ($, e, next) => {
    if ((e.props.command !== demoCommand && e.props.command !== openCommand) || e.props.isErrored) return next(e);
    return draw($, e, next, await findVisual($, state, e.props.text));
  });
  on('ui.render', { component: 'ToolResult', surface: 'desktop' }, async ($, e, next) => {
    const { tool, output, isExpanded, isErrored } = e.props;
    if ((tool !== progressTool && tool !== questionTool && tool !== presentationTool) || isErrored || !isExpanded) {
      return next(e);
    }
    const blocks = Array.isArray(output) ? output : output?.content;
    const text = typeof output === 'string' ? output : Array.isArray(blocks) && blocks.at(-1)?.text;
    return draw($, e, next, await findVisual($, state, text));
  });
}
