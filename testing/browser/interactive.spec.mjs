import {expect,test} from '@playwright/test';
import {readFile} from 'node:fs/promises';
import {fileURLToPath,pathToFileURL} from 'node:url';
import AxeBuilder from '@axe-core/playwright';
import {componentExample,componentList} from '../../frontend/interactive/components.mjs';
import {visualizeRows} from '../../frontend/interactive/visualize.mjs';
import {contracts} from '../../rendering-engine/contract.generated.mjs';
import {example as interactiveExample, maxSourceBytes, maxStateBytes, sourceFor} from '../../frontend/interactive/profiles.mjs';

const button=(page,name)=>page.getByRole('button',{name:name==='Library'?/^Library(?! home)/:name,exact:true});
const example='./?mode=html&example=request-volume';
const jsonComponents=Object.keys(contracts).length;
const htmlComponents=componentList.length;
const allComponents=jsonComponents+htmlComponents;
const source=page=>page.locator('#html-source');
const frame=page=>page.frameLocator('iframe.interactive-frame');
const total=(page,value)=>expect(frame(page).locator('.value')).toHaveText(value);
const library=page=>page.locator('.studio-library');
const card=(page,key)=>library(page).locator('[data-entry="'+key+'"]');
const count=(page,text)=>expect(library(page).locator('.library-count')).toHaveText(text);
const choose=(page,label,value)=>library(page).getByRole('combobox',{name:label,exact:true}).selectOption(value);
const componentsButton=page=>button(page.getByRole('group',{name:'HTML actions'}),'Components');
const fixture=name=>fileURLToPath(new URL('../fixtures/interactive/'+name,import.meta.url));

// Give the cross-frame scan a fresh worker and browser instead of reusing a browser
// that has hosted the earlier preview, download and inline-player contexts.
const isolatedAxeTest=test.extend({axeWorker:[true,{scope:'worker',auto:true}]});

test('request volume uses only its isolated runtime and resumes both drafts',async({page})=>{
  const runners=new Set();
  page.on('request',req=>{if(req.url().includes('interactive-'))runners.add(new URL(req.url()).pathname);});
  await page.goto('./?example=deck&slide=2');
  await expect(page.locator('.canvas > svg > title')).toHaveText('Architectural trade-offs');
  expect(runners.size).toBe(0);
  const original=await page.locator('#source').inputValue();
  await button(page,'Interactive HTML').click();
  await total(page,'12,240');
  await expect(page.locator('iframe')).toHaveAttribute('sandbox','allow-scripts');
  await button(frame(page),'30 days').click();
  await total(page,'43,140');
  await expect(page.locator('.export-scope')).toContainText('Selected player 30 rows');
  for(let i=0;i<3;i++){
    await button(page,'Presentation JSON').click();
    await expect(page.locator('iframe')).toHaveCount(0);
    await expect(page.locator('#source')).toHaveValue(original);
    await button(page,'Interactive HTML').click();
    await total(page,'43,140');
  }
  expect([...runners]).toEqual(['/studio/interactive-board.html']);
  await button(page,'More exports').click();
  await button(page,'Create JSON snapshot').click();
  await expect(page.locator('#source')).toHaveValue(/43140/);
  expect(JSON.parse(await page.locator('#source').inputValue()).data.series.length).toBe(30);
  await button(page,'Open HTML companion').click();
  await total(page,'12,240');
  await button(frame(page),'30 days').click();
  await total(page,'43,140');
});

test('library separates templates from components and restores keyboard focus',async({page})=>{
  await page.goto(example);
  await total(page,'12,240');
  const dialog=library(page);
  const cards=dialog.locator('[data-entry]');
  const search=dialog.getByRole('searchbox',{name:'Search library'});
  const templates=button(dialog,'Templates');
  const components=button(dialog,'Components');
  await expect(cards).toHaveCount(0);
  await button(page,'Library').click();
  await expect(search).toBeFocused();
  await expect(templates).toHaveAttribute('aria-pressed','true');
  await expect(components).toHaveAttribute('aria-pressed','false');
  await count(page,'22 templates');
  await expect(cards).toHaveCount(22);
  await expect(dialog.locator('[data-entry^="json:component-"]')).toHaveCount(0);
  await expect(card(page,'html:date-range')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(dialog).not.toBeVisible();
  await expect(cards).toHaveCount(0);
  await expect(button(page,'Library')).toBeFocused();
  await button(page,'Library').press('Enter');
  await expect(search).toBeFocused();

  await choose(page,'Format','JSON');
  await count(page,'19 templates');
  const dashboard=card(page,'json:dashboard');
  await expect(dashboard).toBeVisible();
  await expect(dashboard).toHaveAccessibleName(/^Platform overview JSON .*Use a copy$/);
  await choose(page,'Format','With companions');
  await count(page,'12 templates');
  await choose(page,'Format','HTML');
  await count(page,'3 templates');
  for(const id of ['product-review','learning-guide','composition']){
    await expect(card(page,'html:'+id)).toBeVisible();
  }
  await search.fill('no-template-matches-this-query');
  await count(page,'0 templates');
  await expect(dialog.getByText(/No templates match/)).toBeVisible();
  await expect(cards).toHaveCount(0);
  await button(dialog,'Clear search and filters').click();
  await expect(search).toBeFocused();
  await expect(search).toHaveValue('');
  await count(page,'22 templates');

  await components.click();
  await expect(components).toHaveAttribute('aria-pressed','true');
  await expect(templates).toHaveAttribute('aria-pressed','false');
  await count(page,allComponents+' components');
  await expect(cards).toHaveCount(allComponents);
  for(const id of ['product-review','learning-guide','composition']){
    await expect(card(page,'html:'+id)).toHaveCount(0);
  }
  for(const mode of ['HTML','JSON']){
    await expect(button(dialog,'Table '+mode+' Data display Preview')).toHaveCount(1);
  }
  await search.fill('incoming and outgoing amounts');
  await count(page,'1 component');
  await expect(card(page,'html:sankey')).toBeVisible();
  await search.fill('Visualize');
  await expect(cards).toHaveCount(visualizeRows.length);
  expect((await cards.evaluateAll(items=>items.map(item=>item.dataset.entry))).sort())
    .toEqual(visualizeRows.map(({id})=>'html:'+id).sort());
  for(const [name,id] of [
    ['dash-table','worklist'],
    ['viz-waterfall','request-waterfall'],
    ['Plot.waterfall','waterfall'],
  ]){
    await search.fill(name);
    await expect(cards).toHaveCount(1);
    await expect(card(page,'html:'+id)).toBeVisible();
  }
  await search.clear();
  await choose(page,'Category','Time and diagnostics');
  await expect(card(page,'html:calendar')).toBeVisible();
  await expect(card(page,'html:date-range')).toHaveCount(0);
  await choose(page,'Category','All categories');
  await choose(page,'Format','JSON');
  await count(page,jsonComponents+' components');
  await choose(page,'Format','HTML');
  await count(page,htmlComponents+' components');
  await choose(page,'Format','With companions');
  await count(page,'14 components');
  await expect(card(page,'html:worklist')).toBeVisible();
  await expect(card(page,'json:component-table')).toBeVisible();
});

test('every library card has a thumbnail that loads',async({page})=>{
  await page.goto(example);
  await button(page,'Library').click();
  const images=library(page).locator('[data-entry] img');
  for(const [name,size] of [['Templates',22],['Components',allComponents]]){
    await button(library(page),name).click();
    await expect(images).toHaveCount(size);
    // Offscreen cards load lazily, so request their files directly.
    const urls=await images.evaluateAll(nodes=>nodes.map(node=>node.src));
    expect(new Set(urls).size).toBe(size);
    const broken=(await Promise.all(urls.map(async url=>{
      const response=await page.request.get(url);
      return response.ok()&&/^image\//.test(response.headers()['content-type']??'')?[]:[url];
    }))).flat();
    expect(broken).toEqual([]);
    await expect.poll(()=>images.first().evaluate(node=>node.naturalWidth)).toBeGreaterThan(0);
  }
});

test('canceling a template or component example keeps dirty HTML and its recovery',async({page})=>{
  await page.goto(example);
  await total(page,'12,240');
  const edited=(await source(page).inputValue()).replace('Request volume','Release traffic');
  await source(page).fill(edited);
  await button(page,'Run preview').click();
  await expect(frame(page).locator('h1')).toHaveText('Release traffic');
  const dialog=library(page);
  const replace=page.getByRole('dialog',{name:'Replace draft?'});
  for(const open of [
    ()=>card(page,'html:product-review').click(),
    async()=>{
      await button(dialog,'Components').click();
      await card(page,'html:date-range').click();
      await expect(replace).not.toBeVisible();
      await button(dialog,'Open example in editor').click();
    },
  ]){
    await button(page,'Library').click();
    await open();
    await expect(replace).toBeVisible();
    await button(replace,'Cancel').click();
    await expect(replace).not.toBeVisible();
    await expect(dialog).not.toBeVisible();
    await expect(source(page)).toHaveValue(edited);
    await expect(page).toHaveURL(/example=request-volume/);
    await expect(button(page,'Library')).toBeFocused();
  }
  await page.goto('./?mode=html');
  await expect(source(page)).toHaveValue(edited);
  await source(page).fill('<section>incomplete');
  await button(page,'Run preview').click();
  await expect(page.locator('#html-source-error')).toBeVisible();
  await button(page,'Presentation JSON').click();
  await page.goto('./?mode=html');
  await expect(source(page)).toHaveValue(edited);
  await button(page,'Recover unfinished edit').click();
  await expect(source(page)).toHaveValue('<section>incomplete');
});

test('component previews copy the matching block without changing the draft',async({page})=>{
  await page.setViewportSize({width:360,height:780});
  await page.addInitScript(()=>{
    Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>{
      if(window.blockClipboardDenied)throw new Error('Denied');
      window.copiedBlock=text;
    }}});
  });
  await page.goto('./?mode=html&example=composition');
  await expect(frame(page).locator('h1')).toHaveText('Weekly service review');
  const panes=page.getByRole('group',{name:'Studio workspace'});
  await button(panes,'Source').click();
  const edited=(await source(page).inputValue()).replace('Weekly service review','Draft under review');
  await source(page).fill(edited);
  await button(page,'Run preview').click();
  await expect(frame(page).locator('h1')).toHaveText('Draft under review');
  await button(panes,'Source').click();
  const url=page.url();

  const picker=componentsButton(page);
  await picker.click();
  const dialog=library(page);
  const search=dialog.getByRole('searchbox',{name:'Search library'});
  const back=button(dialog,'Back to components');
  const copy=button(dialog,'Copy block JSON');
  const openExample=button(dialog,'Open example in editor');
  const copied=async()=>{
    await copy.click();
    await expect(dialog.getByText('Block JSON copied.',{exact:true})).toBeVisible();
    return JSON.parse(await page.evaluate(()=>window.copiedBlock));
  };
  await expect(search).toBeFocused();
  await expect(button(dialog,'Components')).toHaveAttribute('aria-pressed','true');
  await expect(dialog.getByRole('combobox',{name:'Format',exact:true}).locator('option:checked')).toHaveText('HTML');
  await count(page,htmlComponents+' components');

  // A primitive has a block preview but no standalone example to open.
  await search.fill('metric');
  await card(page,'html:metric').click();
  await expect(back).toBeFocused();
  await expect(dialog.locator('iframe[title="Metric preview"]')).toHaveAttribute('sandbox','allow-scripts');
  const metric=componentExample('metric');
  await expect(dialog.frameLocator('iframe[title="Metric preview"]').getByText(metric.data.label,{exact:true})).toBeVisible();
  await expect(openExample).toHaveCount(0);
  expect(await copied()).toEqual(metric);
  await back.click();
  await expect(card(page,'html:metric')).toBeFocused();

  await search.fill('request-volume');
  await card(page,'html:request-volume').click();
  const preview=dialog.frameLocator('iframe[title="Request volume preview"]');
  await button(preview,'30 days').click();
  await expect(preview.locator('.value')).toHaveText('43,140');
  await expect(openExample).toBeVisible();
  expect(await copied()).toEqual(componentExample('request-volume'));
  await back.click();

  // A presentation block is the slide root, without the surrounding document.
  await choose(page,'Format','JSON');
  await search.fill('table');
  await card(page,'json:component-table').click();
  const rendered=dialog.getByRole('img',{name:'Table preview',exact:true});
  await expect(rendered).toBeVisible();
  await expect.poll(()=>rendered.evaluate(node=>node.naturalWidth)).toBeGreaterThan(0);
  await expect(openExample).toBeVisible();
  const table=JSON.parse(await readFile(new URL('../../examples/json/component-table.json',import.meta.url),'utf8'));
  expect(await copied()).toEqual(table.slides[0].root);

  await page.evaluate(()=>{window.blockClipboardDenied=true;});
  await copy.click();
  const code=dialog.getByRole('textbox',{name:'Block JSON'});
  await expect(code).toBeFocused();
  expect(JSON.parse(await code.inputValue())).toEqual(table.slides[0].root);
  expect(await code.evaluate(node=>node.selectionEnd-node.selectionStart)).toBe((await code.inputValue()).length);

  await page.keyboard.press('Escape');
  await expect(back).toHaveCount(0);
  await expect(dialog).toBeVisible();
  await expect(card(page,'json:component-table')).toBeFocused();
  await search.fill('no-component-by-this-name');
  await count(page,'0 components');
  await expect(dialog.getByText(/No components match/)).toBeVisible();
  await button(dialog,'Clear search and filters').click();
  await count(page,allComponents+' components');
  await expect(search).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(dialog).not.toBeVisible();
  await expect(picker).toBeFocused();

  await expect(page.getByRole('dialog',{name:'Replace draft?'})).not.toBeVisible();
  await expect(source(page)).toHaveValue(edited);
  expect(page.url()).toBe(url);
  for(const width of [320,390,1280,1440]){
    await page.setViewportSize({width,height:780});
    const toolbar=page.getByRole('group',{name:'HTML actions'});
    await expect.poll(()=>toolbar.locator(':scope > button').evaluateAll(controls=>
      new Set(controls.map(control=>Math.round(control.getBoundingClientRect().top))).size)).toBe(1);
  }
  await page.goto('./?mode=html');
  await expect(source(page)).toHaveValue(edited);
});

test('standalone component examples open in their own workspace',async({page})=>{
  await page.goto(example);
  await total(page,'12,240');
  const original=await source(page).inputValue();
  await button(page,'Library').click();
  await button(library(page),'Components').click();
  await card(page,'json:component-chart').click();
  await button(library(page),'Open example in editor').click();
  await expect(library(page)).not.toBeVisible();
  await expect(button(page,'Presentation JSON')).toHaveAttribute('aria-pressed','true');
  await expect(page).toHaveURL(/example=component-chart/);
  expect(JSON.parse(await page.locator('#source').inputValue()).slides[0].root.type).toBe('chart');
  await button(page,'Interactive HTML').click();
  await expect(source(page)).toHaveValue(original);
  await componentsButton(page).click();
  await card(page,'html:date-range').click();
  await button(library(page),'Open example in editor').click();
  await expect(library(page)).not.toBeVisible();
  await expect(frame(page).locator('h1')).toHaveText('Reporting window');
  await expect(page).toHaveURL(/example=date-range/);
});

test('an incomplete reporting week still allows full-data export',async({page},info)=>{
  await page.goto(example);
  await total(page,'12,240');
  const rows=[{date:'2024-06-01',requests:100}];
  await source(page).fill(sourceFor({id:'request-volume',title:'Partial week',data:{rows}}));
  await button(page,'Run preview').click();
  await expect(frame(page).getByRole('alert')).toContainText('Missing days');
  await expect(button(page,'Export selected player')).toBeDisabled();
  await button(page,'More exports').click();
  await expect(button(page,'Create JSON snapshot')).toBeDisabled();
  const [file]=await Promise.all([page.waitForEvent('download'),button(page,'Export full-data player').click()]);
  const path=info.outputPath('partial-week.html');
  await file.saveAs(path);
  expect(await readFile(path,'utf8')).toContain('2024-06-01');
});

test('mixed components keep independent state across draft restore and offline export at 360 px',async({page,browser},info)=>{
  await page.setViewportSize({width:360,height:780});
  await page.goto('./?mode=html&example=composition');
  await expect(frame(page).locator('h1')).toHaveText('Weekly service review');
  await button(page.getByRole('group',{name:'Studio workspace'}),'Source').click();
  const title='Volume comparison';
  const left={...componentExample('request-volume'),id:'baseline',title:'Baseline'};
  const right={...componentExample('request-volume'),id:'candidate',title:'Candidate'};
  const edited=sourceFor({id:'composition',title,data:{blocks:[
    {id:'comparison',type:'grid',children:[left,right]},
    {id:'notes',type:'disclosure',title:'Reviewer notes',children:[
      {id:'review',type:'text',data:{text:'Verify both traffic windows.'}},
    ]},
  ]}});
  await source(page).fill(edited);
  await button(page,'Run preview').click();
  const view=frame(page);
  const totals=view.locator('.value');
  await expect(view.locator('h1')).toHaveText(title);
  await expect(totals).toHaveText(['12,240','12,240']);
  await view.getByRole('button',{name:'30 days',exact:true}).first().press('Enter');
  await expect(totals).toHaveText(['43,140','12,240']);
  await view.getByText('Reviewer notes',{exact:true}).click();
  await expect(view.getByText('Verify both traffic windows.')).toBeVisible();
  const overflow=await view.locator('main').evaluate(main=>main.ownerDocument.documentElement.scrollWidth-innerWidth);
  expect(overflow).toBeLessThanOrEqual(1);

  const [file]=await Promise.all([page.waitForEvent('download'),button(page,'Export full-data player').click()]);
  const path=info.outputPath('composition.html');
  await file.saveAs(path);
  const offline=await browser.newContext({offline:true,viewport:{width:360,height:780}});
  try{
    const playback=await offline.newPage();
    await playback.goto(pathToFileURL(path).href);
    const inner=playback.frameLocator('iframe');
    await expect(inner.locator('.value')).toHaveText(['43,140','12,240']);
    await expect(inner.getByText('Verify both traffic windows.')).toBeVisible();
    await inner.getByRole('button',{name:'30 days',exact:true}).last().press('Enter');
    await expect(inner.locator('.value')).toHaveText(['43,140','43,140']);
  }finally{
    await offline.close();
  }
  await page.goto('./?mode=html');
  await expect(totals).toHaveText(['43,140','12,240']);
  await expect(view.getByText('Verify both traffic windows.')).toBeVisible();
});

test('a history change dismisses a superseded replacement without discarding the draft',async({page})=>{
  await page.goto(example);
  await total(page,'12,240');
  await page.evaluate(()=>{
    const current=location.href;
    const resume=new URL(current);
    resume.searchParams.delete('example');
    history.replaceState(null,'',resume);
    history.pushState(null,'',current);
  });
  const edited=(await source(page).inputValue()).replace('Request volume','Keep this draft');
  await source(page).fill(edited);
  const useTemplate=card(page,'html:product-review');
  const replace=page.getByRole('dialog',{name:'Replace draft?'});
  await button(page,'Library').click();
  await useTemplate.click();
  await expect(replace).toBeVisible();
  await page.goBack();
  await expect(replace).not.toBeVisible();
  await expect(library(page)).not.toBeVisible();
  await expect(source(page)).toHaveValue(edited);
  await expect(page).toHaveURL(/\?mode=html$/);
  await button(page,'Library').click();
  await useTemplate.click();
  await button(replace,'Replace').click();
  await expect(frame(page).locator('h1')).toHaveText('Compare launch options');
});

test('an HTML companion error is shown while the JSON draft stays open',async({page})=>{
  await page.goto('./?example=component-table');
  const original=await page.locator('#source').inputValue();
  await page.evaluate(()=>{
    Object.defineProperty(crypto,'randomUUID',{value:()=>{throw new Error('Unable to allocate companion revision');}});
  });
  await button(page,'Open HTML companion').click();
  await expect(page.getByRole('alert')).toHaveText('Unable to allocate companion revision');
  await expect(button(page,'Presentation JSON')).toHaveAttribute('aria-pressed','true');
  await expect(page.locator('#source')).toHaveValue(original);
});

test('approved inline fixture previews, unknown scripts stay text-only and errors preserve the last result',async({page})=>{
  await page.goto(example);
  await total(page,'12,240');
  const input=page.locator('#html-source-panel input[type=file]');
  await input.setInputFiles(fixture('request-volume.inline.html'));
  await expect(source(page)).toHaveValue(/setWidgetState/);
  await total(page,'12,240');
  await input.setInputFiles(fixture('unknown-script.html.txt'));
  await button(page,'Replace').click();
  await expect(page.locator('#html-source-error')).toBeVisible();
  await expect(button(page,'Export selected player')).toBeDisabled();
  await total(page,'12,240');
  expect(await page.evaluate(()=>window.unverifiedProgramRan)).toBeUndefined();
  const [saved]=await Promise.all([page.waitForEvent('download'),button(page,'Download HTML source').click()]);
  expect(saved.suggestedFilename()).toMatch(/\.txt$/);
  await input.setInputFiles({name:'broken.html',mimeType:'text/html',buffer:Buffer.from([255])});
  await expect(page.locator('.workspace-notice')).toContainText('UTF-8');
  await expect(source(page)).toHaveValue(/unverifiedProgramRan/);
});

test('selected and full players reopen without network and keep distinct data boundaries',async({page,browser},info)=>{
  await page.goto(example);
  await total(page,'12,240');
  const context=await browser.newContext({offline:true});
  const playback=await context.newPage();
  for(const all of [false,true]){
    if(all)await button(page,'More exports').click();
    const [file]=await Promise.all([page.waitForEvent('download'),button(page,all?'Export full-data player':'Export selected player').click()]);
    const path=info.outputPath(all?'all.html':'selected.html');
    await file.saveAs(path);
    expect((await readFile(path,'utf8')).includes('2024-06-01')).toBe(all);
    await playback.goto(pathToFileURL(path).href);
    const inner=playback.frameLocator('iframe');
    await expect(inner.locator('.value')).toHaveText('12,240');
    if(all){
      await button(inner,'30 days').click();
      await expect(inner.locator('.value')).toHaveText('43,140');
    }else await expect(button(inner,'30 days')).toBeDisabled();
  }
  await context.close();
});

test('HTML workspace retains drafts with blocked storage and alerts on missing runner',async({page})=>{
  await page.addInitScript(()=>{Storage.prototype.setItem=()=>{throw new Error('storage disabled');};});
  await page.goto(example);
  await total(page,'12,240');
  const edited=(await source(page).inputValue()).replace('Request volume','Private report');
  await source(page).fill(edited);
  await button(page,'Run preview').click();
  await expect(page.locator('.workspace-notice')).toContainText('Download');
  await expect(frame(page).locator('h1')).toHaveText('Private report');
  await page.route('**/interactive-board.html',route=>route.abort());
  await button(page,'Export selected player').click();
  await expect(page.locator('.workspace-notice').last()).toHaveAttribute('role','alert');
  await expect(source(page)).toHaveValue(edited);
});

test('inline state bridge reacts to host updates, tolerates denial and never echoes a restore',async({page})=>{
  await page.addInitScript(()=>{
    window.saves=[];
    window.openai={widgetState:{privateContent:{version:1,days:30}},setWidgetState:async s=>{
      window.saves.push(s);
      throw new Error('Denied');
    }};
  });
  await page.goto(pathToFileURL(fixture('request-volume.inline.html')).href);
  await expect(page.locator('output')).toContainText('43,140');
  await page.evaluate(()=>window.dispatchEvent(new CustomEvent('openai:set_globals',{
    detail:{globals:{widgetState:{privateContent:{version:1,days:7}}}}
  })));
  await expect(page.locator('output')).toContainText('12,240');
  expect(await page.evaluate(()=>window.saves)).toHaveLength(0);
  await button(page,'30 days').click();
  await expect(page.locator('output')).toContainText('43,140');
  expect(await page.evaluate(()=>window.saves[0].modelContent.total)).toBe(43140);
});

isolatedAxeTest('interactive shell and library pass automated accessibility checks',async({page})=>{
  await page.goto(example);
  await total(page,'12,240');
  const metric=library(page).frameLocator('iframe[title="Metric preview"]');
  for(const open of [
    async()=>{},
    ()=>button(page,'Library').click(),
    async()=>{
      await button(library(page),'Components').click();
      await count(page,allComponents+' components');
    },
    async()=>{
      await card(page,'html:metric').click();
      await expect(metric.getByText(componentExample('metric').data.label,{exact:true})).toBeVisible();
    },
  ]){
    await open();
    const report=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa']).analyze();
    expect(report.violations.map(v=>[v.id,v.nodes.slice(0,2).map(n=>n.target)])).toEqual([]);
  }
});

test('replacing a saved HTML draft keeps it and earlier unfinished text recoverable',async({page})=>{
  await page.goto(example);
  await total(page,'12,240');
  const initial=await source(page).inputValue();
  const work=initial.replace('Request volume','Saved work');
  const recover=button(page,'Recover previous draft');
  const stored=key=>page.evaluate(key=>JSON.parse(localStorage.getItem(key))?.raw,key);
  await source(page).fill(work);
  await expect.poll(()=>stored('visual-html-draft-v1')).toBe(work);
  await expect(recover).toHaveCount(0);

  // A resumed draft counts as unedited, so this import does not ask before replacing it.
  await page.goto('./?mode=html');
  await expect(source(page)).toHaveValue(work);
  const imported=initial.replace('Request volume','Imported');
  await page.locator('#html-source-panel input[type=file]').setInputFiles({name:'a.html',mimeType:'text/html',buffer:Buffer.from(imported)});
  await expect(source(page)).toHaveValue(imported);
  await expect.poll(()=>stored('visual-html-draft-previous-v1')).toBe(work);

  // An edited deep link replaces the saved draft too.
  await page.goto('./?mode=html&example=product-review');
  await expect(frame(page).locator('h1')).toHaveText('Compare launch options');
  const edited=(await source(page).inputValue()).replace('Compare launch options','Edited link');
  await source(page).fill(edited);
  await expect.poll(()=>stored('visual-html-draft-previous-v1')).toBe(imported);
  await recover.click();
  await button(page.getByRole('dialog',{name:'Replace draft?'}),'Replace').click();
  await expect(source(page)).toHaveValue(imported);
  await expect(frame(page).locator('h1')).toHaveText('Imported');

  await source(page).fill('<section>earlier');
  await expect.poll(()=>page.evaluate(()=>sessionStorage.getItem('visual-html-unfinished-v1'))).toBe('<section>earlier');
  await page.goto(example);
  await total(page,'12,240');
  await source(page).fill(work);
  await expect.poll(()=>stored('visual-html-draft-v1')).toBe(work);
  await source(page).fill('<section>later');
  await expect(page.locator('.workspace-notice')).toContainText('An earlier unfinished edit is waiting');
  await button(page,'Recover unfinished edit').click();
  await button(page.getByRole('dialog',{name:'Replace draft?'}),'Replace').click();
  await expect(source(page)).toHaveValue('<section>earlier');
});

test('opening an HTML companion keeps a draft saved in an earlier visit',async({page})=>{
  await page.goto(example);
  await total(page,'12,240');
  const work=(await source(page).inputValue()).replace('Request volume','Saved work');
  await source(page).fill(work);
  await expect.poll(()=>page.evaluate(()=>JSON.parse(localStorage.getItem('visual-html-draft-v1'))?.raw)).toBe(work);
  await page.goto('./?example=component-table');
  await button(page,'Open HTML companion').click();
  await expect(button(page,'Interactive HTML')).toHaveAttribute('aria-pressed','true');
  await button(page,'Recover previous draft').click();
  await button(page.getByRole('dialog',{name:'Replace draft?'}),'Replace').click();
  await expect(source(page)).toHaveValue(work);
});

for (const reset of [false, true]) {
  test(`HTML ${reset ? 'resetting' : 'changing'} the view preserves a newer stored draft and view`, async ({ page }) => {
    await page.goto(example);
    await total(page, '12,240');
    if (reset) {
      await button(frame(page), '30 days').click();
      await total(page, '43,140');
    }
    const raw = (await source(page).inputValue()).replace('Request volume', 'Newer draft');
    const draft = { version: 1, raw, revision: 'another-tab' };
    const savedView = { version: 1, revision: draft.revision, state: { version: 1, days: 30 } };
    const readSlots = () => page.evaluate(() => [
      JSON.parse(localStorage.getItem('visual-html-draft-v1')),
      JSON.parse(localStorage.getItem('visual-html-view-v1')),
    ]);
    if (reset) await expect.poll(readSlots).toEqual([expect.any(Object), expect.any(Object)]);
    // The writing document receives no storage event. This isolates the gap before a tab observes the update.
    await page.evaluate(({ draft, savedView }) => {
      localStorage.setItem('visual-html-draft-v1', JSON.stringify(draft));
      localStorage.setItem('visual-html-view-v1', JSON.stringify(savedView));
    }, { draft, savedView });

    if (reset) {
      await button(page, 'View').click();
      await button(page, 'Reset view').click();
      await total(page, '12,240');
    } else {
      await button(frame(page), '30 days').click();
      await total(page, '43,140');
      await expect(page.locator('.export-scope')).toContainText('Selected player 30 rows');
    }
    expect(await readSlots()).toEqual([draft, savedView]);
  });
}

for (const offset of [-1, 0, 1]) {
  const size = maxStateBytes + offset;
  test(`HTML restores a Unicode view of ${size} UTF-8 bytes consistently`, async ({ page }) => {
    const draft = { version: 1, raw: sourceFor(interactiveExample('request-volume')), revision: 'saved-view' };
    const state = { days: 30, padding: '' };
    const paddingBytes = size - Buffer.byteLength(JSON.stringify(state));
    state.padding = 'é'.repeat(Math.floor(paddingBytes / 2)) + 'a'.repeat(paddingBytes % 2);
    expect(Buffer.byteLength(JSON.stringify(state))).toBe(size);
    await page.addInitScript(({ draft, state }) => {
      if (window !== window.top) return;
      localStorage.setItem('visual-html-draft-v1', JSON.stringify(draft));
      localStorage.setItem('visual-html-view-v1', JSON.stringify({ version: 1, revision: draft.revision, state }));
    }, { draft, state });
    await page.goto('./?mode=html');

    await total(page, offset < 0 ? '43,140' : '12,240');
    await expect(page.locator('.export-scope')).toContainText(offset < 0 ? 'Selected player 30 rows' : 'Selected player 7 rows');
  });
}

test('HTML keeps an oversized Unicode recovery record available as source text', async ({ page }) => {
  const raw = 'é'.repeat(maxSourceBytes / 2) + 'a';
  await page.addInitScript(raw => {
    localStorage.setItem('visual-html-draft-v1', JSON.stringify({ version: 1, revision: 'older-draft', raw }));
  }, raw);
  await page.goto('./?mode=html');

  await expect(page.locator('#html-source-error')).toContainText('HTML input exceeds 1,000,000 UTF-8 bytes.');
  expect(await source(page).inputValue()).toBe(raw);
  await expect(button(page, 'Download HTML source')).toBeEnabled();
});
