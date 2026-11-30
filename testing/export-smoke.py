"""Verify export bytes without navigation/download UI: intercept anchor clicks in a local test page."""
from pathlib import Path
import json,os
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH','/usr/bin/chromium'),headless=True,args=['--no-sandbox']);page=b.new_page();page.set_default_timeout(3500);page.set_content((root/'playground/offline.html').read_text(),wait_until='domcontentloaded');page.wait_for_function("document.querySelector('#status')?.dataset.state==='valid'")
 page.evaluate('''() => {window.captured=[];HTMLAnchorElement.prototype.click=function(){const name=this.download;fetch(this.href).then(r=>r.arrayBuffer()).then(buf=>{const a=new Uint8Array(buf);window.captured.push({name,length:a.length,head:[...a.slice(0,8)]})}).catch(e=>window.captured.push({name,error:String(e)}));}}''')
 for button,ext in [('exportSvg','.svg'),('exportJson','.json'),('exportPng','.png')]:
  page.locator('#'+button).click();page.wait_for_function(f"window.captured.some(x=>x.name.endsWith('{ext}'))",timeout=3500)
 results=page.evaluate('window.captured');assert len(results)==3 and all(r.get('length',0)>100 for r in results),results;assert next(r for r in results if r['name'].endswith('.png'))['head']==[137,80,78,71,13,10,26,10];print('Export encoding passed (intercepted blob bytes):',json.dumps(results),flush=True)
 page.locator('#import').set_input_files(str(root/'examples/json/bindings.json'));page.wait_for_function("document.querySelector('#canvas svg title').textContent==='Runtime data binding'");print('JSON import passed',flush=True);b.close()
