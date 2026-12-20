// Exercise the Studio, frame and inline host boundaries with every request served from memory.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {after, before, describe, test} from 'node:test';
import {fileURLToPath} from 'node:url';
import {chromium, firefox, webkit} from 'playwright';
import {groups, runner} from '../../frontend/interactive/build.mjs';
import {fragment} from '../../frontend/interactive/authoring.mjs';
import {playback} from '../../frontend/interactive/player.mjs';
import {example, sourceFor} from '../../frontend/interactive/profiles.mjs';

const {build} = createRequire(new URL('../../frontend/package.json', import.meta.url))('esbuild');
const interactive = fileURLToPath(new URL('../../frontend/interactive/', import.meta.url));
const origin = 'http://studio.test/';
const htmlType = 'text/html; charset=utf-8';
const hash = text => "'sha256-" + createHash('sha256').update(text).digest('base64') + "'";
const inside = (text, tag) => text.match(new RegExp('<' + tag + '>([\\s\\S]*?)</' + tag + '>'))[1];

async function bundle(file, globalName) {
  const result = await build({entryPoints: [interactive + file], bundle: true, write: false, format: 'iife', globalName, logLevel: 'error'});
  return result.outputFiles[0].text;
}

const luminance = color => [1, 3, 5].map(i => parseInt(color.slice(i, i + 2), 16) / 255)
  .map(v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4)
  .reduce((sum, v, i) => sum + v * [.2126, .7152, .0722][i], 0);
const contrast = (a, b) => {
  const [low, high] = [luminance(a), luminance(b)].sort((x, y) => x - y);
  return (high + .05) / (low + .05);
};

test('chart series come only from the design tokens and stay distinct and visible on the frame surface', async () => {
  const tokens = JSON.parse(await readFile(new URL('../../design-system/tokens.json', import.meta.url), 'utf8'));
  const source = await readFile(interactive + 'runtime.css', 'utf8');
  assert.doesNotMatch(source, /--series-\d+\s*:/);
  const surfaces = source.match(/--surface:light-dark\(([^)]+)\)/)[1].split(',')
    .map(color => color.length === 4 ? color.replace(/[\da-f]/gi, '$&$&') : color);
  for (const group of groups) {
    const series = [...inside(await runner(group), 'style').matchAll(/--series-(\d+):light-dark\((#\w{6}),(#\w{6})\)/g)];
    assert.deepEqual(series.map(match => +match[1]), [1, 2, 3, 4, 5, 6], group);
    for (const [index, theme] of ['light', 'dark'].entries()) {
      const colors = series.map(match => match[index + 2]);
      assert.deepEqual(colors, tokens[theme].chart);
      assert.equal(new Set(colors).size, 6);
      for (const color of colors) assert.ok(contrast(color, surfaces[index]) >= 3, theme + ' ' + color);
    }
  }
});

test('playback permits exactly its wrapper style and the nested runner program and style', async () => {
  const frame = await runner('lab');
  const output = playback(example('choice'), {}, 'all', frame);
  const policy = output.match(/Content-Security-Policy" content="([^"]+)"/)[1];
  const directive = name => policy.split('; ').find(item => item.startsWith(name + ' ')).split(' ').slice(1);
  assert.deepEqual(directive('style-src'), [hash(inside(frame, 'style')), hash(inside(output, 'style'))]);
  assert.deepEqual(directive('script-src'), [hash(inside(frame, 'script'))]);
  assert.deepEqual(directive('default-src'), ["'none'"]);
  assert.deepEqual(directive('frame-src'), ['about:']);
});

for (const [name, engine] of Object.entries({chromium, firefox, webkit})) describe(name, () => {
  let browser;
  let unavailable;
  const code = {};

  before(async () => {
    [code.studio, code.host, code.runtime] = await Promise.all([
      bundle('studio.mjs', 'Studio'), bundle('host.mjs', 'Host'), bundle('runtime.mjs', 'Runtime')]);
    try { browser = await engine.launch(); }
    catch (error) {
      if (engine === chromium || !/Executable doesn't exist/.test(error.message)) throw error;
      unavailable = name + ' is not installed';
    }
  });
  after(() => browser?.close());

  function scenario(title, run) {
    test(title, async t => {
      if (unavailable) return t.skip(unavailable);
      const context = await browser.newContext({viewport: {width: 900, height: 800}});
      t.after(() => context.close());
      const page = await context.newPage();
      page.setDefaultTimeout(5000);
      const documents = new Map([['', '<!doctype html><title>Studio</title><body>']]);
      const problems = [];
      page.on('pageerror', error => problems.push(error.message));
      page.on('console', event => {
        // Covers policy violations, which every engine reports on the console.
        if (event.type() === 'error') problems.push(event.text());
      });
      await page.route('**/*', async route => {
        const body = documents.get(route.request().url().slice(origin.length));
        if (body === undefined) return route.abort();
        // An unresolved body models a server that never answers.
        return route.fulfill({contentType: htmlType, body: await body}).catch(() => {});
      });
      await run({page, documents, problems});
    });
  }

  /** Mount like HtmlPreview: bordered, sized by its callbacks, and recording each callback. */
  async function studio(page, {id = 'request-volume', state = null, width = 700} = {}) {
    if (page.url() !== origin) {
      await page.goto(origin);
      await page.addScriptTag({content: code.studio});
    }
    await page.evaluate(async ({id, state, width}) => {
      const frame = document.createElement('iframe');
      frame.style.cssText = 'box-sizing:border-box;border:1px solid;width:' + width + 'px';
      frame.height = 600;
      document.body.replaceChildren(frame);
      const run = {frame, ready: 0, heights: [], states: [], errors: [], controller: new AbortController()};
      window.run = run;
      const doc = Studio.parseHtml(await Studio.htmlSource(id));
      await Studio.mountPreview(frame, doc, {signal: run.controller.signal, theme: 'dark', state,
        onReady: () => { run.ready += 1; },
        onHeight: value => { run.heights.push(value); frame.height = value; },
        onState: value => run.states.push(value),
        onError: message => run.errors.push(message),
      });
    }, {id, state, width});
  }
  const log = page => page.evaluate(() => {
    const {ready, heights, states, errors} = window.run;
    return {ready, heights, states, errors};
  });
  const until = (page, check) => page.waitForFunction(check);
  const settle = page => page.evaluate(() => new Promise(done => setTimeout(done, 150)));

  scenario('the opaque preview connects, fits its border, resizes without looping and unloads', async ({page, documents, problems}) => {
    documents.set('interactive-board.html', await runner('board'));
    await studio(page);
    await until(page, () => window.run.ready && window.run.heights.length);
    const inner = page.frames()[1];
    assert.equal(await inner.evaluate(() => self.origin), 'null');
    assert.equal(await inner.evaluate(() => document.documentElement.style.colorScheme), 'dark');
    for (const width of [320, 700]) {
      const before = (await log(page)).heights.length;
      await page.evaluate(value => { window.run.frame.style.width = value + 'px'; }, width);
      await page.waitForFunction(count => window.run.heights.length > count, before);
      await settle(page);
      const {heights} = await log(page);
      assert.ok(heights.length - before <= 4, 'resize settled: ' + heights);
      assert.ok(await inner.evaluate(() => {
        const root = document.documentElement;
        return root.scrollHeight <= innerHeight && root.scrollWidth <= innerWidth;
      }), 'no clipped content at ' + width);
    }
    await page.frameLocator('iframe').getByRole('button', {name: '30 days', exact: true}).click();
    await until(page, () => window.run.states.at(-1)?.days === 30);
    assert.deepEqual((await log(page)).errors, []);
    assert.deepEqual(problems, []);
    await page.evaluate(() => window.run.controller.abort());
    await settle(page);
    assert.ok(page.frames().slice(1).every(item => !item.url().startsWith(origin)));
  });

  scenario('remounting one frame delivers only the current session', async ({page, documents}) => {
    documents.set('interactive-board.html', await runner('board'));
    await studio(page);
    await until(page, () => window.run.ready);
    await page.evaluate(async () => {
      const {frame, controller} = window.run;
      const old = window.run;
      controller.abort();
      const doc = Studio.parseHtml(await Studio.htmlSource('request-volume'));
      const mount = async () => {
        const next = {frame, ready: 0, heights: [], states: [], errors: [], controller: new AbortController()};
        await Studio.mountPreview(frame, {...doc, title: 'Second'}, {signal: next.controller.signal, theme: 'light', state: {days: 30},
          onReady: () => { next.ready += 1; }, onHeight: value => next.heights.push(value),
          onState: value => next.states.push(value), onError: message => next.errors.push(message)});
        return next;
      };
      const skipped = await mount();
      skipped.controller.abort();
      window.run = await mount();
      window.stale = [old, skipped];
      old.heights.length = 0;
    });
    await until(page, () => window.run.ready && window.run.heights.length);
    const inner = page.frameLocator('iframe');
    assert.equal(await inner.locator('h1').textContent(), 'Second');
    assert.equal(await inner.locator('.value').textContent(), '43,140');
    assert.deepEqual(await page.evaluate(() => window.stale.map(item => [item.heights.length, item.errors.length])), [[0, 0], [0, 0]]);
    assert.equal(await page.evaluate(() => window.stale[1].ready), 0);
  });

  const double = send => '<!doctype html><script>addEventListener("message",({ports:[port]})=>{' +
    'const post=(type,value)=>port.postMessage({type,value});' + send + '})</script>';

  scenario('malformed, early and oversized frame messages never replace the saved view', async ({page, documents}) => {
    documents.set('interactive-board.html', double(`
      post('ready');post('height',500);post('state',{early:true});
      port.onmessage=()=>{
        port.postMessage(null);port.postMessage('ready');
        for(const value of [NaN,Infinity,'700',null])post('height',value);
        post('height',5);post('height',1e9);
        const cycle={};cycle.self=cycle;
        for(const value of [null,[1],'text',{label:'x'.repeat(17000)},cycle,{big:1n}])post('state',value);
        post('state',{days:30});post('state',{});
        post('error',{message:'object'});post('error','e'.repeat(900));post('ready');
      };
      post('connected');`));
    await studio(page);
    await until(page, () => window.run.ready);
    const result = await log(page);
    assert.equal(result.ready, 1);
    assert.deepEqual(result.heights, [120, 12000]);
    assert.deepEqual(result.states, [{days: 30}, {}]);
    assert.deepEqual(result.errors.map(message => message.length), [500]);
  });

  scenario('a silent or unanswered runner times out once, and a reloaded frame asks for a retry', async ({page, documents}) => {
    await page.clock.install();
    for (const body of ['<!doctype html>', new Promise(() => {}), double("setTimeout(()=>{port.onmessage=()=>post('ready');post('connected')},9000);")]) {
      documents.set('interactive-board.html', body);
      await studio(page);
      await settle(page);
      await page.clock.runFor(12000);
      const result = await log(page);
      assert.deepEqual(result.errors, ['Preview timed out. Retry the preview.']);
      assert.equal(result.ready, 0);
    }
    documents.set('interactive-board.html', await runner('board'));
    await studio(page);
    await until(page, () => window.run.ready);
    await page.evaluate(() => { window.run.frame.src = window.run.frame.src; });
    await until(page, () => window.run.errors.length);
    await page.clock.runFor(12000);
    assert.deepEqual((await log(page)).errors, ['The preview was reloaded. Retry the preview.']);
  });

  scenario('the frame runtime survives resize notices, page caching and an incompatible view', async ({page, documents}) => {
    documents.set('runtime.html', '<!doctype html><main><h1 id="title"></h1><div id="content"></div><p id="summary" role="status"></p></main>' +
      '<script type="application/json" id="snapshot">' + JSON.stringify({doc: {id: 'x', title: 'X', data: {}}, state: {bad: true}}) + '</script>');
    await page.goto(origin + 'runtime.html');
    await page.addScriptTag({content: code.runtime});
    await page.evaluate(() => {
      window.mounts = [];
      Runtime.start((root, doc, api) => {
        window.mounts.push(api);
        root.append(document.createElement('p'));
        if (api.state.bad) throw new Error('Incompatible view');
        api.summary('Ready');
        return () => { window.disposed = true; };
      }, () => {});
    });
    await until(page, () => document.querySelector('#summary').textContent === 'Ready');
    assert.deepEqual(await page.evaluate(() => [window.mounts.map(api => api.signal.aborted), document.querySelectorAll('#content p').length]),
      [[true, false], 1]);
    await page.evaluate(async () => {
      window.mounts[0].summary('Stale');
      const box = document.querySelector('main').appendChild(document.createElement('div'));
      let size = 0;
      let notices = 0;
      addEventListener('error', () => { notices += 1; });
      new ResizeObserver(() => { if (size < 30) box.style.height = (size += 10) + 'px'; }).observe(box);
      await new Promise(done => setTimeout(done, 200));
      window.notices = notices;
      dispatchEvent(new PageTransitionEvent('pagehide', {persisted: true}));
    });
    assert.ok(await page.evaluate(() => window.notices) > 0, 'the browser reported a resize notice');
    const summary = page.locator('#summary');
    assert.deepEqual([await summary.getAttribute('role'), await summary.textContent()], ['status', 'Ready']);
    assert.equal(await page.evaluate(() => window.mounts[1].signal.aborted), false);
    await page.evaluate(() => dispatchEvent(new PageTransitionEvent('pagehide', {persisted: false})));
    assert.equal(await page.evaluate(() => window.disposed), true);
    await page.evaluate(() => dispatchEvent(new ErrorEvent('error', {message: 'Real failure', error: new Error('Real failure')})));
    assert.deepEqual([await summary.getAttribute('role'), await summary.textContent()], ['alert', 'Real failure']);
  });

  scenario('a mount rejected after pagehide cannot restart the frame runtime', async ({page, documents}) => {
    documents.set('runtime.html', '<!doctype html><main><h1 id="title"></h1><div id="content"></div><p id="summary" role="status"></p></main>' +
      '<script type="application/json" id="snapshot">' + JSON.stringify({doc: {id: 'x', title: 'X', data: {}}, state: {bad: true}}) + '</script>');
    await page.goto(origin + 'runtime.html');
    await page.addScriptTag({content: code.runtime});
    const states = await page.evaluate(async () => {
      const mounts = [];
      Runtime.start(async (root, doc, api) => {
        mounts.push(api.state);
        if (!api.state.bad) return;
        dispatchEvent(new PageTransitionEvent('pagehide', {persisted: false}));
        throw new Error('Mount failed after pagehide');
      }, () => {});
      await new Promise(done => setTimeout(done, 0));
      return mounts;
    });
    assert.deepEqual(states, [{bad: true}]);
  });

  scenario('offline playback and the inline fragment run under their own policy', async ({page, documents, problems}) => {
    const frame = await runner('analytics');
    const doc = example('trend');
    documents.set('player.html', playback(doc, {}, 'all', frame));
    documents.set('inline.html', '<!doctype html><title>Host</title>' + fragment(doc, frame));
    await page.goto(origin + 'player.html');
    await page.frameLocator('iframe').locator('#content svg').first().waitFor();
    const position = await page.locator('iframe').evaluate(item => getComputedStyle(item).position);
    assert.equal(position, 'fixed', 'the wrapper style is applied');
    await page.goto(origin + 'inline.html');
    await page.locator('#content svg').first().waitFor();
    assert.deepEqual(problems.filter(message => !/favicon/.test(message)), []);
  });

  const saved = (view, extra = {}) => ({privateContent: {version: 1, id: 'choice', view, ...extra}});
  async function inline(page, documents, setup, argument) {
    const doc = example('choice');
    documents.set('inline.html', '<!doctype html><title>Host</title>' + fragment(doc, await runner('lab')));
    await page.addInitScript(setup, argument);
    await page.goto(origin + 'inline.html');
    return {pilot: page.getByRole('button', {name: doc.data.options[0].title, exact: true}),
      volunteers: page.getByRole('button', {name: doc.data.options[2].title, exact: true}),
      prepare: page.getByRole('button', {name: 'Prepare follow-up'}),
      send: page.getByRole('button', {name: 'Send follow-up for confirmation'}),
      summary: page.locator('#summary')};
  }
  const pressed = item => item.getAttribute('aria-pressed');
  const notify = (page, widgetState) => page.evaluate(value => {
    dispatchEvent(new CustomEvent('openai:set_globals', {detail: {globals: {widgetState: value}}}));
  }, widgetState);

  scenario('unusable saved views start from the defaults and later ones leave the view alone', async ({page, documents, problems}) => {
    const oversized = saved({index: 0, note: 'x'.repeat(17000)});
    const view = await inline(page, documents, value => { window.openai = {widgetState: value}; }, oversized);
    await view.pilot.waitFor();
    assert.equal(await pressed(view.pilot), 'false');
    await notify(page, saved({index: 2}));
    assert.equal(await pressed(view.volunteers), 'true');
    for (const state of [oversized, saved({index: 0}, {version: 2}), saved({index: 0}, {id: 'waves'}), saved([0]), saved('0'), {}, 'text']) {
      await notify(page, state);
      assert.equal(await pressed(view.volunteers), 'true', JSON.stringify(state).slice(0, 80));
    }
    await page.evaluate(() => dispatchEvent(new CustomEvent('openai:set_globals', {detail: {globals: {theme: 'dark'}}})));
    assert.equal(await pressed(view.volunteers), 'true');
    await notify(page, null);
    assert.equal(await pressed(view.volunteers), 'false');
    assert.deepEqual(problems, []);
  });

  scenario('a follow-up is sent once, only after a user action, and a denial can be retried', async ({page, documents, problems}) => {
    const view = await inline(page, documents, value => {
      window.sent = [];
      window.saves = [];
      window.openai = {widgetState: value, setWidgetState: async state => { window.saves.push(state); throw new Error('Denied'); },
        sendFollowUpMessage: async message => { window.sent.push(message); throw new Error('Denied'); }};
      // Click from the page itself. Playwright's evaluate would count as a user action.
      addEventListener('load', async () => {
        const root = document.querySelector('section').shadowRoot;
        const press = text => [...root.querySelectorAll('button')].find(item => item.textContent === text).click();
        const {isActive: active} = navigator.userActivation;
        press('Prepare follow-up');
        press('Send follow-up for confirmation');
        await new Promise(done => setTimeout(done, 20));
        window.scripted = {active, sent: window.sent.length, summary: root.querySelector('#summary').textContent};
      });
    }, saved({index: 2}));
    await until(page, () => window.scripted);
    const {summary, ...scripted} = await page.evaluate(() => window.scripted);
    assert.deepEqual(scripted, {active: false, sent: 0});
    assert.match(summary, /unavailable or declined/);
    assert.equal(await pressed(view.volunteers), 'true');
    await notify(page, saved({index: 0}));
    assert.equal(await pressed(view.pilot), 'true');
    assert.deepEqual(await page.evaluate(() => [window.sent, window.saves]), [[], []]);
    await view.volunteers.click();
    assert.equal(await view.send.isVisible(), false);
    await view.prepare.click();
    assert.equal(await page.evaluate(() => window.sent.length), 0);
    await view.send.click();
    assert.match(await view.summary.textContent(), /unavailable or declined/);
    const [message] = await page.evaluate(() => window.sent);
    assert.match(message.prompt, /Invite volunteers/);
    assert.equal(await view.send.isEnabled(), true);
    await page.evaluate(() => { window.openai.sendFollowUpMessage = async value => { window.sent.push(value); }; });
    await view.send.click();
    assert.match(await view.summary.textContent(), /passed to the host/);
    assert.equal(await page.evaluate(() => window.sent.length), 2);
    assert.deepEqual(await page.evaluate(() => window.saves), [{modelContent: {choice: 'Invite volunteers'}, ...saved({index: 2})}]);
    assert.deepEqual(problems, []);
  });

  for (const [label, setup] of [
    ['missing', () => {}],
    ['throwing', () => { Object.defineProperty(window, 'openai', {get() { throw new Error('Blocked'); }}); }],
  ]) scenario('a ' + label + ' host keeps local choices and the copy fallback', async ({page, documents, problems}) => {
    const view = await inline(page, documents, setup);
    await view.pilot.click();
    await view.prepare.click();
    assert.match(await page.getByLabel('Follow-up for review').inputValue(), /Pilot with one team/);
    assert.equal(await view.send.count(), 0);
    assert.deepEqual(problems, []);
  });

  scenario('late host echoes, superseded mounts and frozen state cannot disturb the current view', async ({page, documents}) => {
    documents.set('view.html', '<!doctype html><section data-template="choice">' + sourceFor(example('choice')).replace(/^.*\n/, '')
      .replace('</section>', '<template></template></section>'));
    await page.goto(origin + 'view.html');
    await page.addScriptTag({content: code.host});
    const result = await page.evaluate(async () => {
      const view = value => ({privateContent: {version: 1, id: 'choice', view: value}});
      const push = value => dispatchEvent(new CustomEvent('openai:set_globals', {detail: {globals: {widgetState: view(value)}}}));
      const turn = () => new Promise(done => setTimeout(done, 10));
      const mounts = [];
      const replies = [];
      const disposed = [];
      let fail;
      window.openai = {widgetState: view(Object.freeze({index: 0})), setWidgetState: () => new Promise(done => replies.push(done))};
      Host.hostView(document.querySelector('section'), async (root, doc, api) => {
        const name = JSON.stringify(api.state);
        mounts.push({name, api});
        api.state.touched = true;
        if (api.state.slow) await new Promise((_, reject) => { fail = reject; });
        if (api.state.late) await turn();
        api.summary(name);
        return () => disposed.push(name);
      }, () => {});
      await turn();
      const [{api}] = mounts;
      api.save({index: 1});
      api.save({index: 2});
      api.save({index: 1});
      api.save({index: 2});
      // One write of each view has settled, but a subsequent write of each is still pending.
      replies[0]();
      replies[1]();
      await turn();
      push({index: 1});
      push({index: 2});
      await turn();
      const echoed = mounts.length;
      replies.slice(2).forEach(done => done());
      await turn();
      push({index: 1});
      await turn();
      const restored = mounts.map(item => item.name);
      push({slow: true});
      push({late: true});
      push({index: 0});
      fail(new Error('Superseded'));
      await turn(); await turn();
      mounts[0].api.summary('Stale');
      dispatchEvent(new PageTransitionEvent('pagehide', {persisted: true}));
      const alive = !mounts.at(-1).api.signal.aborted;
      const summary = document.querySelector('section').shadowRoot.querySelector('#summary').textContent;
      const last = mounts.at(-1).name;
      push({slow: true});
      dispatchEvent(new PageTransitionEvent('pagehide', {persisted: false}));
      fail(new Error('Page was hidden'));
      await turn();
      return {echoed, restored, last, afterHide: mounts.at(-1).name, summary, alive, disposed};
    });
    assert.deepEqual(result, {echoed: 1, restored: ['{"index":0}', '{"index":1}'], last: '{"index":0}', afterHide: '{"slow":true}', summary: '{"index":0}', alive: true,
      disposed: ['{"index":0}', '{"index":1}', '{"late":true}', '{"index":0}']});
  });
});
