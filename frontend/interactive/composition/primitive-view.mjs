import {el,div,field,select,stat,table} from '../dom.mjs';
import {validatePrimitive} from './primitives.mjs';

// Several blocks share one document, so element ids never come from block data.
let instances = 0;
const uid = () => 'primitive-' + (++instances);

const toneNames = {info:'Note',success:'Success',warning:'Warning'};
const statusNames = {done:'Done',current:'Current',next:'Next'};
const numberText = value => (value || 0).toLocaleString('en-US',{maximumFractionDigits:12});
const shown = value => typeof value === 'number' ? numberText(value) : value;
const measure = (value,unit) => numberText(value) + (unit ? (/^[%°]/.test(unit) ? '' : ' ') + unit : '');

/** A value is usable when the block would accept it as its own starting value. */
function accepts({type,data},value) {
  try {validatePrimitive(type,{...data,value}); return true;}
  catch {return false;}
}
const starting = (block,api) => accepts(block,api.state?.value) ? api.state.value : block.data.value;

/** Scrollable content needs a keyboard stop only while it overflows. */
function scrollable(node,label) {
  const observer = new ResizeObserver(() => {
    const overflows = node.scrollWidth > node.clientWidth;
    for (const [name,value] of [['tabindex','0'],['role','group'],['aria-label',label]]) {
      if (overflows) node.setAttribute(name,value);
      else node.removeAttribute(name);
    }
  });
  observer.observe(node);
  return () => observer.disconnect();
}

/** Link optional help and a validation message to one control. */
function described(control,description) {
  const message = el('p',{id:uid(),class:'primitive-error'});
  const help = description && el('p',{id:uid(),class:'muted'},description);
  control.setAttribute('aria-describedby',[help?.id,message.id].filter(Boolean).join(' '));
  return {notes:[help,message],invalid(text) {
    if (message.textContent !== text) message.textContent = text;
    control.setAttribute('aria-invalid',String(Boolean(text)));
  }};
}

/** Keep unfinished typing on screen and save only accepted values. */
function entry(root,block,api,{control,read,format=String,expected=''}) {
  const {label,description} = block.data;
  const {notes,invalid} = described(control,description);
  const report = value => api.summary(label + ' · ' + (value === '' ? 'Empty' : format(value)));
  control.addEventListener('input',() => {
    const value = read();
    const valid = accepts(block,value);
    invalid(valid ? '' : expected);
    if (valid) {report(value); api.save({value});}
    else api.summary(label + ' · ' + expected);
  });
  root.append(field(label,control),...notes.filter(Boolean));
  report(starting(block,api));
}

function textEntry(root,block,api,control) {
  control.value = starting(block,api);
  entry(root,block,api,{control,read:()=>control.value,expected:'Use plain text.'});
}

const views = {
  heading(root,{data,headingLevel=2}) {root.append(el('h'+headingLevel,{class:'primitive-heading'},data.text));},
  text(root,{data}) {root.append(el('p',{class:'primitive-prose'},data.text));},
  callout(root,{data}) {
    const tone = data.tone ?? 'info';
    root.append(el('div',{class:'primitive-callout',role:'note','data-tone':tone},
      el('strong',{},toneNames[tone]),el('p',{class:'primitive-prose'},data.text)));
  },
  quote(root,{data}) {
    root.append(el('figure',{class:'primitive-quote'},el('blockquote',{class:'primitive-prose'},data.text),
      data.source && el('figcaption',{class:'muted'},data.source)));
  },
  code(root,{data,title}) {
    const pre = el('pre',{},el('code',{},data.code));
    root.append(el('figure',{class:'primitive-code'},data.language && el('figcaption',{class:'muted'},data.language),pre));
    return scrollable(pre,title || (data.language ? data.language + ' code' : 'Code'));
  },
  badge(root,{data}) {root.append(el('span',{class:'primitive-badge','data-tone':data.tone ?? 'neutral'},data.text));},
  divider(root) {root.append(el('hr'));},

  metric(root,{data}) {root.append(stat(data.label,shown(data.value),data.context));},
  facts(root,{data}) {
    root.append(el('dl',{class:'primitive-facts'},data.items.map(item=>el('div',{},el('dt',{},item.label),el('dd',{},shown(item.value))))));
  },
  list(root,{data}) {root.append(el('ul',{class:'primitive-list'},data.items.map(item=>el('li',{},item))));},
  table(root,{data}) {
    const view = table(data.columns,data.rows.map(row=>row.map(shown)),data.caption);
    data.columns.forEach((_,i) => {
      if (!data.rows.every(row=>typeof row[i] === 'number')) return;
      view.querySelectorAll('tr').forEach(row=>row.children[i].classList.add('primitive-number'));
    });
    root.append(view);
    return scrollable(view,data.caption);
  },
  progress(root,{data}) {
    const text = measure(data.value,'%');
    root.append(div('between',el('span',{},data.label),el('strong',{},text)),
      el('progress',{max:100,value:data.value,'aria-label':data.label},text));
  },
  bars(root,{data}) {
    const largest = Math.max(...data.items.map(item=>item.value));
    const name = el('p',{id:uid(),class:'muted'},data.label);
    root.append(name,el('ul',{class:'primitive-bars','aria-labelledby':name.id},data.items.map(item => {
      const bar = div('primitive-bar');
      bar.style.width = (largest ? item.value/largest*100 : 0) + '%';
      return el('li',{},div('between',el('span',{},item.label),el('strong',{},measure(item.value,data.unit))),div('primitive-track',bar));
    })));
  },
  steps(root,{data}) {
    root.append(el('ol',{class:'primitive-steps'},data.items.map(item =>
      el('li',{'data-status':item.status,'aria-current':item.status === 'current' && 'step'},
        div('between',el('strong',{},item.label),el('span',{class:'muted'},statusNames[item.status])),
        item.description && el('p',{class:'muted'},item.description)))));
  },

  'text-input'(root,block,api) {textEntry(root,block,api,el('input',{type:'text',maxlength:500}));},
  'text-area'(root,block,api) {textEntry(root,block,api,el('textarea',{rows:4,maxlength:2000}));},
  'number-input'(root,block,api) {
    const {label,min,max,step=1,unit} = block.data;
    const control = el('input',{type:'number',min,max,step,value:starting(block,api)});
    if (unit) control.setAttribute('aria-label',label + ', ' + unit);
    entry(root,block,api,{control,read:()=>control.valueAsNumber,format:value=>measure(value,unit),
      expected:'Enter ' + numberText(min) + ' to ' + measure(max,unit) + (step === 1 ? '.' : ' in steps of ' + numberText(step) + '.')});
    if (unit) {
      const row = div('primitive-unit');
      control.replaceWith(row);
      row.append(control,el('span',{'aria-hidden':'true'},unit));
    }
  },
  slider(root,block,api) {
    const {label,min,max,step=1,unit,description} = block.data;
    const control = el('input',{type:'range',id:uid(),min,max,step,value:starting(block,api)});
    const help = description && el('p',{id:uid(),class:'muted'},description);
    if (help) control.setAttribute('aria-describedby',help.id);
    const output = el('output',{for:control.id});
    const draw = () => {
      output.textContent = measure(control.valueAsNumber,unit);
      control.setAttribute('aria-valuetext',output.textContent);
      api.summary(label + ' · ' + output.textContent);
    };
    control.addEventListener('input',() => {draw(); api.save({value:control.valueAsNumber});});
    root.append(div('between',el('label',{for:control.id},label),output),control,
      el('div',{class:'between muted','aria-hidden':'true'},el('span',{},measure(min,unit)),el('span',{},measure(max,unit))),...(help ? [help] : []));
    draw();
  },
  'date-input'(root,block,api) {
    const {min,max} = block.data;
    const control = el('input',{type:'date',min,max:max ?? '9999-12-31',value:starting(block,api)});
    entry(root,block,api,{control,read:()=>control.validity.badInput ? null : control.value,
      expected:'Enter a date' + (min ? ' from ' + min : '') + (max ? ' through ' + max : '') + '.'});
  },
  'color-input'(root,block,api) {
    const control = el('input',{type:'color',value:starting(block,api)});
    const code = el('output',{},control.value);
    control.addEventListener('input',() => {code.textContent = control.value;});
    entry(root,block,api,{control,read:()=>control.value});
    control.after(code);
  },
  select(root,block,api) {
    const {label,options} = block.data;
    const help = el('p',{id:uid(),class:'muted'});
    const draw = value => {
      help.textContent = options.find(option=>option.label === value).description ?? '';
      api.summary(label + ' · ' + value);
    };
    const value = starting(block,api);
    const picker = select(label,options.map(option=>option.label),value,next => {draw(next); api.save({value:next});});
    picker.querySelector('select').setAttribute('aria-describedby',help.id);
    root.append(picker,help);
    draw(value);
  },
  segmented(root,block,api) {
    const {label,options} = block.data;
    const name = uid();
    const value = starting(block,api);
    // Each radio keeps its own description, so moving between options announces the matching text.
    const notes = options.map(option => option.description && el('p',{id:uid(),class:'muted'},option.description));
    const draw = value => {
      options.forEach((option,i) => {if (notes[i]) notes[i].hidden = option.label !== value;});
      api.summary(label + ' · ' + value);
    };
    root.append(el('fieldset',{},el('legend',{},label),div('primitive-segments',options.map((option,i) =>
      el('label',{},el('input',{type:'radio',name,value:option.label,checked:option.label === value,'aria-describedby':notes[i]?.id,
        onchange:() => {draw(option.label); api.save({value:option.label});}}),el('span',{},option.label))))),...notes.filter(Boolean));
    draw(value);
  },
  toggle(root,block,api) {
    const {label,description} = block.data;
    const help = description && el('p',{id:uid(),class:'muted'},description);
    const draw = value => api.summary(label + ' · ' + (value ? 'On' : 'Off'));
    const value = starting(block,api);
    const control = el('input',{type:'checkbox',role:'switch',checked:value,'aria-describedby':help?.id,
      onchange:() => {draw(control.checked); api.save({value:control.checked});}});
    root.append(el('label',{class:'primitive-toggle'},el('span',{},label),control),...(help ? [help] : []));
    draw(value);
  },
  checklist(root,{data},api) {
    const saved = api.state?.checked;
    const usable = Array.isArray(saved) && new Set(saved).size === saved.length
      && saved.every(i=>Number.isInteger(i) && i >= 0 && i < data.items.length);
    const controls = data.items.map((item,i) => el('input',{type:'checkbox',checked:usable ? saved.includes(i) : item.checked === true,
      onchange:() => {draw(); api.save({checked:controls.flatMap((control,n)=>control.checked ? [n] : [])});}}));
    const tally = el('p',{class:'muted'});
    const draw = () => {
      tally.textContent = controls.filter(control=>control.checked).length + ' of ' + controls.length + ' complete';
      api.summary(data.label + ' · ' + tally.textContent);
    };
    root.append(el('fieldset',{class:'primitive-checks'},el('legend',{},data.label),
      data.items.map((item,i)=>el('label',{},controls[i],el('span',{},item.label)))),tally);
    draw();
  },
  'search-list'(root,{data},api) {
    const saved = api.state?.query;
    const search = el('input',{type:'search',maxlength:120,value:typeof saved === 'string' ? saved.slice(0,120) : ''});
    const rows = data.items.map(item=>el('li',{},el('strong',{},item.label),item.description && el('p',{class:'muted'},item.description)));
    const list = el('ul',{class:'primitive-records','aria-label':data.label + ' results'},rows);
    const tally = el('p',{class:'muted'});
    const draw = () => {
      const term = search.value.trim().toLowerCase();
      let matches = 0;
      data.items.forEach((item,i) => {
        const match = [item.label,item.description ?? ''].some(text=>text.toLowerCase().includes(term));
        rows[i].hidden = !match;
        matches += match;
      });
      list.hidden = !matches;
      tally.textContent = matches ? matches + ' of ' + rows.length + ' shown' : 'No matches. Clear the search to see all ' + rows.length + '.';
      api.summary(data.label + ' · ' + tally.textContent);
    };
    search.addEventListener('input',() => {draw(); api.save({query:search.value});});
    root.append(field(data.label,search),list,tally);
    draw();
  },
};

/**
 * Append one block inside root. The runtime displays block.title.
 * `api` belongs to this instance. Inputs summarize on mount and save only after a user change.
 * Returns a cleanup function when the block observes its size.
 */
export function mountPrimitive(root,block,api) {
  validatePrimitive(block.type,block.data);
  const view = div('primitive');
  view.dataset.primitive = block.type;
  root.append(view);
  return views[block.type](view,block,api);
}
