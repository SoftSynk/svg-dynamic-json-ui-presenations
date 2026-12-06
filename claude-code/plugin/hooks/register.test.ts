import { expect, test } from 'claude-code/testing';

const workspace = '/Work/Presentation Studio';
const id = 'b12e40c180194dd58201d36ccab9d8af';
const previewPath = `${workspace}/.claude/presentations/${id}/preview.html`;
const link = `[Open presentation](<${previewPath}>)`;
const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="640" height="240"></svg>';
const tool = 'mcp__session-visuals__show_progress';
const progress = {
  title: 'Implementation progress',
  summary: 'The example is ready for review.',
  items: [{ label: 'Render example', status: 'done', evidence: 'Render check passed' }],
};

function rendererReply(fields = {}) {
  return { value: {
    exitCode: 0,
    stdout: JSON.stringify({
      ok: true, id, previewPath, title: 'Progress', svg, alt: 'Implementation progress', slideCount: 1,
      ...fields,
    }),
    stderr: '',
    isStdoutTruncated: false,
    isStderrTruncated: false,
  } };
}

function assistantRow(text: string, requestId = 'reply') {
  return {
    plugin: 'session-visuals',
    component: 'AssistantMessage',
    surface: 'desktop',
    requestId,
    props: { text, isFirstOfReply: true },
  } as const;
}

test('starts with three deferred tools and two model-free commands', async ($, on) => {
  const tools = [];
  const commands = [];
  on('tool.register', (_, e) => {
    tools.push([e.name, e.isDeferred]);
    return { value: { tool: e.name } };
  });
  on('command.register', (_, e) => {
    commands.push(e.name);
    return { value: { command: e.name } };
  });
  on('session.start', () => ({ cwd: workspace }));
  await $.session.start({ surface: 'desktop', cwd: workspace, isInteractive: true });
  expect(tools).toEqual([['show_progress', true], ['show_question', true], ['show_presentation', true]]);
  expect(commands).toEqual(['presentation-demo', 'presentation-open']);
});

test('show_presentation carries the authoring cheat sheet and the question tool keeps the owner format', async ($, on) => {
  const described: Record<string, any> = {};
  on('tool.register', (_, e) => {
    described[e.name] = e;
    return { value: { tool: e.name } };
  });
  on('session.start', () => ({ cwd: workspace }));
  on('fs.read', (_, e) => {
    expect(e.path).toMatch(/\/runtime\/vendor\/AUTHORING_CHEATSHEET\.md$/);
    return { value: '# Authoring cheat sheet marker' };
  });
  await $.session.start({ surface: 'desktop', cwd: workspace, isInteractive: true });
  expect(described.show_presentation.description).toContain('# Authoring cheat sheet marker');
  expect(described.show_presentation.description.length).toBeLessThan(16_384);
  expect(Object.keys(described.show_presentation.inputSchema.properties)).toEqual(['presentationPath', 'presentationJson']);
  expect(described.show_question.description).toContain('Why recommended');
  expect(described.show_question.description).toContain('inline: true');
  for (const name of ['show_question', 'show_progress']) {
    expect(described[name].inputSchema.properties.inline).toEqual(expect.objectContaining({ type: 'boolean' }));
  }
  expect(described.show_question.inputSchema.required).toEqual(['question', 'options', 'why']);
});

test('adds a short session guidance section that names the tools to load', async ($, on) => {
  on('prompt.compose', () => ({ sections: [{ id: 'base', text: 'Base prompt.', scope: 'shared' }] }));
  const { sections } = await $.prompt.compose({
    model: 'claude-sonnet-5-5', promptModel: 'claude-sonnet-5-5', surfaces: ['terminal'], tools: [], outputStyle: null, traits: [],
  });
  expect(sections.map(section => section.id)).toEqual(['base', 'session-visuals:visuals']);
  const added = sections[1];
  expect(added.scope).toBe('session');
  expect(added.text).toContain('select:mcp__session-visuals__show_question,mcp__session-visuals__show_progress,mcp__session-visuals__show_presentation');
  expect(added.text).toContain('inline: true');
  expect(added.text.length).toBeLessThan(1_200);
});

test('renders the saved progress cover alongside the original reply', async ($, on) => {
  let runs = 0;
  on('session.root', () => ({ value: workspace }));
  on('process.run', (_, e) => {
    runs++;
    expect(e.argv.slice(2)).toEqual(['progress', workspace]);
    expect(JSON.parse(e.init.stdin)).toEqual(progress);
    return rendererReply();
  });
  const answer = await $.tool.run({ tool, ...progress });
  expect(answer.result).toBe(link);
  const desktop = await $.ui.mount(assistantRow(`Implementation is ready.\n\n${link}`));
  expect(await desktop.keepsBeneath()).toBe(true);
  expect((await desktop.find({ type: 'Svg' }))?.props.source).toBe(svg);
  await desktop.unmount();
  expect(runs).toBe(1);
});

test('loads a saved cover once on a resumed transcript and ignores mismatched paths', async ($, on) => {
  let runs = 0;
  on('session.root', () => ({ value: workspace }));
  on('process.run', (_, e) => {
    runs++;
    expect(e.argv.slice(2)).toEqual(['load', workspace, id]);
    return rendererReply();
  });
  const unrelated = await $.ui.mount(assistantRow(`Example link in a code block.\n\n\`\`\`\n${link}\n\`\`\``));
  expect(await unrelated.find({ type: 'Svg' })).toBeUndefined();
  await unrelated.unmount();
  expect(runs).toBe(0);
  const wrong = await $.ui.mount(assistantRow(link.replace(workspace, '/another-workspace'), 'wrong'));
  expect(await wrong.find({ type: 'Svg' })).toBeUndefined();
  await wrong.unmount();
  const correct = await $.ui.mount(assistantRow(link, 'saved'));
  expect(await correct.find({ type: 'Svg' })).toBeDefined();
  await correct.unmount();
  expect(runs).toBe(1);
});

test('demo returns display-only text and draws a native SVG in its command row', async ($, on) => {
  on('session.root', () => ({ value: workspace }));
  on('process.run', (_, e) => {
    expect(e.argv.slice(2)).toEqual(['demo', workspace]);
    return rendererReply();
  });
  const answer = await $.command.run({ command: 'presentation-demo', args: '' });
  expect(answer.text).toContain('Sample session progress');
  expect(answer.text).toContain(link);
  expect(answer.isTextDisplayOnly).toBe(true);
  const demo = await $.ui.mount({
    plugin: 'session-visuals',
    component: 'CommandOutput',
    surface: 'desktop',
    requestId: 'demo',
    props: { command: 'presentation-demo', args: '', text: answer.text!, isErrored: false },
  });
  expect(await demo.keepsBeneath()).toBe(true);
  expect((await demo.find({ type: 'Svg' }))?.props.alt).toBe('Implementation progress');
  await demo.unmount();
});

test('generic presentations use stdin and return the platform-native link in terminal', async ($, on) => {
  const presentationJson = '{"title":"Literals like $(command) remain input data"}';
  on('session.root', () => ({ value: workspace }));
  on('process.run', (_, e) => {
    expect(e.argv.slice(2)).toEqual(['deck', workspace]);
    expect(e.init.stdin).toBe(presentationJson);
    return rendererReply();
  });
  const answer = await $.tool.run({ tool: 'mcp__session-visuals__show_presentation', presentationJson });
  expect(answer.result).toBe(link);
  const terminal = await $.ui.mount({ ...assistantRow(link), surface: 'terminal' });
  expect(await terminal.keepsBeneath()).toBe(true);
  expect(await terminal.find({ type: 'Svg' })).toBeUndefined();
  await terminal.unmount();
});

test('open command handles unquoted and quoted paths with spaces without a model turn', async ($, on) => {
  const path = "decks/weekly team's status.json";
  const argsList = [path, `"${path}"`, "'decks/one two.json'"];
  const paths = [];
  on('session.root', () => ({ value: workspace }));
  on('process.run', (_, e) => {
    expect(e.argv.slice(2, 4)).toEqual(['deck-file', workspace]);
    expect(e.init.stdin).toBeUndefined();
    paths.push(e.argv[4]);
    return rendererReply();
  });
  for (const args of argsList) {
    const answer = await $.command.run({ command: 'presentation-open', args });
    expect(answer.text).toBe(link);
    expect(answer.isTextDisplayOnly).toBe(true);
  }
  const row = await $.ui.mount({
    plugin: 'session-visuals', component: 'CommandOutput', surface: 'desktop', requestId: 'open',
    props: { command: 'presentation-open', args: path, text: link, isErrored: false },
  });
  expect((await row.find({ type: 'Svg' }))?.props.source).toBe(svg);
  expect(await row.keepsBeneath()).toBe(true);
  expect(paths).toEqual([path, path, 'decks/one two.json']);
  await row.unmount();
});

test('open command gives local usage for a missing path and preserves the renderer error', async ($, on) => {
  let runs = 0;
  on('session.root', () => ({ value: workspace }));
  on('process.run', () => {
    runs++;
    return { value: { exitCode: 1, stdout: JSON.stringify({ ok: false, error: 'Invalid presentation.' }) } };
  });
  for (const args of ['', '  ', '""']) {
    const answer = await $.command.run({ command: 'presentation-open', args });
    expect(answer.text).toContain('<workspace JSON path>');
    expect(answer.isTextDisplayOnly).toBe(true);
  }
  const answer = await $.command.run({ command: 'presentation-open', args: 'decks/invalid.json' });
  expect(answer.text).toBe('Invalid presentation.');
  expect(answer.isTextDisplayOnly).toBe(true);
  expect(runs).toBe(1);
});

test('an oversized cover retains the accessible linked preview', async ($, on) => {
  on('session.root', () => ({ value: workspace }));
  on('process.run', () => rendererReply({ svg: 'x'.repeat(131_073) }));
  const answer = await $.tool.run({ tool, ...progress });
  expect(answer.result).toContain(link);
  const fallback = await $.ui.mount(assistantRow(link));
  expect(await fallback.keepsBeneath()).toBe(true);
  expect(await fallback.find({ type: 'Svg' })).toBeUndefined();
  await fallback.unmount();
});

test('reopens older cards after more than twelve presentations without rerunning recent renders', async ($, on) => {
  const opened: string[] = [];
  on('session.root', () => ({ value: workspace }));
  on('process.run', (_, e) => {
    const requested = e.argv[4];
    expect(e.argv.slice(2, 4)).toEqual(['load', workspace]);
    opened.push(requested);
    return rendererReply({ id: requested, previewPath: previewPath.replace(id, requested) });
  });
  for (let index = 0; index < 15; index++) {
    const requested = String(index % 14).padStart(32, '0');
    const row = await $.ui.mount(assistantRow(link.replace(id, requested), 'history-' + index));
    expect(await row.find({ type: 'Svg' })).toBeDefined();
    await row.unmount();
  }
  const repeat = await $.ui.mount(assistantRow(link.replace(id, '0'.repeat(32)), 'repeat'));
  expect(await repeat.find({ type: 'Svg' })).toBeDefined();
  await repeat.unmount();
  expect(opened.length).toBe(15);
});

test('publishes from the project root and escapes URL syntax in workspace names', async ($, on) => {
  const project = '/Work/R&D #7? (50% off)\\v2\n';
  on('session.cwd', () => ({ value: project + '/src' }));
  on('session.root', () => ({ value: project }));
  on('process.run', (_, e) => {
    expect(e.argv.slice(2)).toEqual(['progress', project]);
    return rendererReply({ previewPath: previewPath.replace(workspace, project) });
  });
  const answer = await $.tool.run({ tool, ...progress });
  const escaped = link.replace(workspace, '/Work/R%26D %237%3F (50%25 off)%5Cv2%0A');
  expect(answer.result).toContain(escaped);
  const row = await $.ui.mount(assistantRow(escaped));
  expect(await row.find({ type: 'Svg' })).toBeDefined();
  await row.unmount();
});

test('publishes from an existing workspace file with a single path argument', async ($, on) => {
  const path = 'decks/weekly progress (team).json';
  on('session.root', () => ({ value: workspace }));
  on('process.run', (_, e) => {
    expect(e.argv.slice(2)).toEqual(['deck-file', workspace, path]);
    expect(e.init.stdin).toBeUndefined();
    return rendererReply();
  });
  const answer = await $.tool.run({ tool: 'mcp__session-visuals__show_presentation', presentationPath: path });
  expect(answer.result).toContain(link);
});

test('rejects ambiguous or absent presentation inputs before launching Node', async ($, on) => {
  let runs = 0;
  on('process.run', () => { runs++; return rendererReply(); });
  for (const input of [{}, { presentationJson: ' ' }, { presentationJson: '{}', presentationPath: 'deck.json' }]) {
    const answer = await $.tool.run({ tool: 'mcp__session-visuals__show_presentation', ...input });
    expect(answer.deny).toContain('exactly one');
  }
  expect(runs).toBe(0);
});

test('honors a tool-call denial before publishing any artifact', async ($, on) => {
  let runs = 0;
  on('process.run', () => { runs++; return rendererReply(); });
  on('tool.check', () => ({ decision: 'deny', reason: 'Project policy declined this call.' }));
  const answer = await $.tool.call({ tool, ...progress });
  expect(answer.deny ?? answer.text).toContain('Project policy declined this call.');
  expect(runs).toBe(0);
});

test('an expanded tool result can restore its card after restarting', async ($, on) => {
  let runs = 0;
  on('session.root', () => ({ value: workspace }));
  on('process.run', (_, e) => {
    expect(e.argv.slice(2)).toEqual(['load', workspace, id]);
    runs++;
    return rendererReply();
  });
  for (const [index, output] of [link, { content: [{ type: 'text', text: link }] }].entries()) {
    const row = await $.ui.mount({
      plugin: 'session-visuals', component: 'ToolResult', surface: 'desktop', requestId: 'stored-' + index,
      props: { tool, tool_use_id: 'old', output, isExpanded: true, isErrored: false },
    });
    expect(await row.keepsBeneath()).toBe(true);
    expect((await row.find({ type: 'Svg' }))?.props.source).toBe(svg);
    await row.unmount();
  }
  expect(runs).toBe(1);
});

const questionTool = 'mcp__session-visuals__show_question';
const question = {
  question: 'Which sort order should the list open with?',
  options: [
    { label: 'Due date first', description: 'Shows what is next.', recommended: true },
    { label: 'Newest first', description: 'No change.' },
  ],
  why: 'It answers what people ask first.',
};
const widget = '<h2 class="sr-only">Which sort order?</h2><div>fragment</div>';

test('a question runs the question mode and strips inline before the renderer sees it', async ($, on) => {
  on('session.root', () => ({ value: workspace }));
  on('process.run', (_, e) => {
    expect(e.argv.slice(2)).toEqual(['question', workspace]);
    expect(JSON.parse(e.init.stdin)).toEqual(question);
    return rendererReply({ widget });
  });
  expect((await $.tool.run({ tool: questionTool, ...question })).result).toBe(link);
  const inline = await $.tool.run({ tool: questionTool, ...question, inline: true });
  const lines = inline.result!.split('\n');
  expect(lines).toHaveLength(3);
  expect(lines[0]).toContain('widget_code');
  expect(lines[1]).toBe(widget);
  expect(lines[2]).toBe(link);
});

test('inline progress returns the fragment before the link and a bare call returns only the link', async ($, on) => {
  on('session.root', () => ({ value: workspace }));
  on('process.run', (_, e) => {
    expect(JSON.parse(e.init.stdin)).toEqual(progress);
    return rendererReply({ widget });
  });
  expect((await $.tool.run({ tool, ...progress })).result).toBe(link);
  expect((await $.tool.run({ tool, ...progress, inline: false })).result).toBe(link);
  const inline = await $.tool.run({ tool, ...progress, inline: true });
  expect(inline.result!.endsWith(`\n${widget}\n${link}`)).toBe(true);
});

test('a free-form deck never returns a widget, even when the renderer sends one', async ($, on) => {
  on('session.root', () => ({ value: workspace }));
  on('process.run', () => rendererReply({ widget }));
  const answer = await $.tool.run({ tool: 'mcp__session-visuals__show_presentation', presentationJson: '{}' });
  expect(answer.result).toBe(link);
});

test('rejects a malformed widget instead of passing it on', async ($, on) => {
  let bad: unknown = 'two\nlines';
  on('session.root', () => ({ value: workspace }));
  on('process.run', () => rendererReply({ widget: bad }));
  for (bad of ['two\nlines', 'x'.repeat(32_769), 7]) {
    const answer = await $.tool.run({ tool: questionTool, ...question, inline: true });
    expect(answer.deny).toContain('incomplete result');
  }
});

test('the card is drawn from the link on the last line of an inline result', async ($, on) => {
  on('session.root', () => ({ value: workspace }));
  on('process.run', (_, e) => {
    expect(e.argv.slice(2)).toEqual(['load', workspace, id]);
    return rendererReply();
  });
  const text = `Inline widget: pass the next line unchanged as widget_code to the host widget tool.\n${widget}\n${link}`;
  const row = await $.ui.mount({
    plugin: 'session-visuals', component: 'ToolResult', surface: 'desktop', requestId: 'inline-question',
    props: { tool: questionTool, tool_use_id: 'q1', output: text, isExpanded: true, isErrored: false },
  });
  expect(await row.keepsBeneath()).toBe(true);
  expect((await row.find({ type: 'Svg' }))?.props.source).toBe(svg);
  await row.unmount();
});
