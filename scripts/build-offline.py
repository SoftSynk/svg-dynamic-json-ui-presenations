"""Bundle this project's small, fixed ESM dependency graph into an offline HTML reference.
No general JS transpilation; reject unsupported import syntax. React build uses Vite instead.
"""
from pathlib import Path
import json,re
root=Path(__file__).resolve().parents[1]
modules=['rendering-engine/contract.generated.mjs','rendering-engine/icons.mjs','rendering-engine/validate.mjs','rendering-engine/primitives.mjs','rendering-engine/components.mjs','rendering-engine/index.mjs','rendering-engine/transcript.mjs','playground/shared.mjs','playground/app.mjs']
known={};body=[]
for i,name in enumerate(modules):
 path=root/name; src=path.read_text();names=[]
 def imp(m):
  target=(path.parent/m.group(2)).resolve(); assert target in known,target
  return f'const {{{m.group(1)}}}={known[target]};'
 src=re.sub(r"^import\s*\{([^}]+)\}\s*from\s*['\"]([^'\"]+)['\"];?",imp,src,flags=re.M)
 def exp(m):names.extend(x.strip() for x in m.group(1).split(',') if x.strip());return ''
 src=re.sub(r'^export\s*\{([^}]+)\};?',exp,src,flags=re.M)
 def decl(m):names.append(m.group(2));return f'{m.group(1)} {m.group(2)}'
 src=re.sub(r'^export\s+(const|class|function|async function)\s+(\w+)',decl,src,flags=re.M)
 assert not re.search(r'^(import|export)\s',src,re.M),name
 var=f'__studioModule{i}';known[path.resolve()]=var
 body.append(f'const {var}=(()=>{{\n{src}\nreturn {{{",".join(names)}}};\n}})();')
assets={}
for p in [root/'templates/registry.json',*sorted((root/'examples/json').glob('*.json'))]:assets[p.relative_to(root).as_posix()]=json.loads(p.read_text())
for p in sorted((root/'examples/svg').glob('*--840--light.svg')):assets[p.relative_to(root).as_posix()]=p.read_text()
script='globalThis.__studioAssets='+json.dumps(assets,ensure_ascii=True,separators=(',',':')).replace('<','\\u003c')+';\n'+'\n'.join(body)
# Escaping closing tag sequences is necessary inside HTML script elements.
script=script.replace('</script','<\\/script')
html='<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Visual Studio · Offline</title><style>'+ (root/'playground/style.css').read_text()+'</style></head><body><div id="studio"></div><script>'+script+'</script></body></html>'
(root/'playground/offline.html').write_text(html)
print('Offline HTML bytes:',len(html.encode()))
