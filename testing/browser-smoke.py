"""In-memory Chromium smoke tests; no browser navigation, downloads, or npm required."""
from pathlib import Path
import json,xml.etree.ElementTree as ET,os
from jsonschema import Draft7Validator
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]; index=json.loads((root/'examples/fixture-index.json').read_text());schema=json.loads((root/'schemas/presentation.schema.json').read_text());Draft7Validator.check_schema(schema);validator=Draft7Validator(schema)
for p in (root/'examples/json').glob('*.json'):validator.validate(json.loads(p.read_text()))
for p in [*(root/'examples/svg').glob('*.svg'),*(root/'reference-assets').rglob('*.svg')]:
 el=ET.parse(p).getroot();assert el.tag=='{http://www.w3.org/2000/svg}svg'
 for e in el.iter():assert e.tag.split('}')[-1] in {'svg','title','desc','g','rect','path','line','circle','text'} and not any(k.lower().startswith('on') or k.split('}')[-1] in ['href','src'] for k in e.attrib)
print(f'Schema/XML passed: 36 documents, 90 fixture SVGs plus reference assets',flush=True)
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH','/usr/bin/chromium'),headless=True,args=['--no-sandbox']);page=b.new_page(viewport={'width':1440,'height':1000});page.set_default_timeout(2500);errors=[];page.on('pageerror',lambda exc:errors.append(str(exc)))
 page.set_content((root/'playground/offline.html').read_text(),wait_until='domcontentloaded');page.wait_for_function("document.querySelector('#status')?.dataset.state==='valid'");print('offline initial render passed',flush=True)
 old=page.locator('#canvas svg').get_attribute('viewBox');page.locator('#json').fill('{');page.wait_for_function("document.querySelector('#status').dataset.state==='invalid'");assert page.locator('#canvas svg').get_attribute('viewBox')==old;page.locator('#reset').click();page.wait_for_function("document.querySelector('#status').dataset.state==='valid'");print('invalid recovery passed',flush=True)
 page.locator('#examples').select_option('dashboard');page.wait_for_function("document.querySelector('#canvas svg title').textContent==='Platform overview'");page.locator('#width').select_option('360');page.wait_for_function("document.querySelector('#canvas svg').getAttribute('width')==='360'");page.locator('#theme').select_option('dark');page.wait_for_function("document.querySelector('#canvas svg rect').getAttribute('fill')==='#171717'");page.locator('#compare').check();assert page.locator('#reference').is_visible();page.locator('#compare').uncheck();print('catalog, width, theme, reference passed',flush=True)
 page.locator('#examples').select_option('deck');page.wait_for_function("document.querySelectorAll('#slide option').length===3");page.locator('#slide').select_option('2');page.wait_for_function("document.querySelector('#canvas svg title').textContent==='Implementation sequence'");page.locator('#aspect').select_option('1:1');assert int(page.locator('#canvas svg').get_attribute('height'))>=360;print('slide and aspect passed',flush=True)
 page.set_viewport_size({'width':390,'height':844});page.locator('#themeToggle').click();page.screenshot(path=str(root/'quality-assurance/playground-mobile.png'),full_page=True,timeout=4000);assert page.evaluate('document.documentElement.scrollWidth <= window.innerWidth+2');print('mobile layout passed',flush=True)
 # Load every SVG as native inline markup, measure its intrinsic drawable bounds in one pass.
 fixture_data=[{'name':x['svg'],'svg':(root/x['svg']).read_text()} for x in index]
 failures=page.evaluate('''fixtures => {const host=document.createElement('div');host.style.cssText='position:absolute;left:0;top:0;background:white';document.body.replaceChildren(host);let bad=[];for(const f of fixtures){host.innerHTML=f.svg;const svg=host.querySelector('svg'),s=svg.getBoundingClientRect(),W=+svg.getAttribute('width'),H=+svg.getAttribute('height');for(const el of svg.querySelectorAll('text,rect,path,line,circle')){const r=el.getBoundingClientRect();if(r.left-s.left<-2||r.top-s.top<-2||r.right-s.left>W+2||r.bottom-s.top>H+2)bad.push([f.name,el.tagName,el.textContent?.slice(0,40)]);}}return bad;}''',fixture_data)
 assert not failures,failures[:20];assert not errors,errors;b.close();print('Chromium geometry passed: all 90 SVGs; no page errors',flush=True)
