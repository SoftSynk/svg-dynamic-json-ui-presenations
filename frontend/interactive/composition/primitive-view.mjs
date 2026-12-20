import {button,el,div,field,select,stat,table} from '../dom.mjs';
import {icon} from './icons.mjs';
import {validatePrimitive} from './primitives.mjs';
import {tooltip} from './tooltip.mjs';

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

/** One native checkbox, drawn as a box or a switch. */
function flagInput(root,block,api,{role,names:[on,off],arrange}) {
  const {label,description} = block.data;
  const help = description && el('p',{id:uid(),class:'muted'},description);
  const draw = value => api.summary(label + ' · ' + (value ? on : off));
  const value = starting(block,api);
  const control = el('input',{type:'checkbox',role,checked:value,'aria-describedby':help?.id,
    onchange:() => {draw(control.checked); api.save({value:control.checked});}});
  root.append(arrange(el('span',{},label),control),...(help ? [help] : []));
  draw(value);
}

/** Native radios for one choice. `describe` returns the extra attributes of one option. */
function radios(block,api,describe,draw) {
  const name = uid();
  const value = starting(block,api);
  draw(value);
  return block.data.options.map((option,i) => el('input',{type:'radio',name,value:option.label,checked:option.label === value,...describe(i),
    onchange:() => {draw(option.label); api.save({value:option.label});}}));
}

/** Open every closed section and switcher view around a block. */
function reveal(node) {
  for (let item = node; item; item = item.parentElement) {
    if (item !== node && item.localName === 'details') item.open = true;
    const panes = item.parentElement;
    if (!item.hidden || !panes?.matches('.composition-panes')) continue;
    // The switcher owns which views are shown, so use its own button.
    panes.previousElementSibling.querySelectorAll('button')[[...panes.children].indexOf(item)].click();
  }
}

/** Scroll to a node and continue keyboard navigation from there, as a fragment link does. */
function jump(node,focus=node) {
  reveal(node);
  node.scrollIntoView();
  if (!focus.hasAttribute('tabindex')) {
    focus.setAttribute('tabindex','-1');
    focus.addEventListener('blur',()=>focus.removeAttribute('tabindex'),{once:true});
  }
  focus.focus({preventScroll:true});
}

const views = {
  heading(root,{data,headingLevel=2}) {root.append(el('h'+headingLevel,{class:'primitive-heading'},data.text));},
  text(root,{data}) {root.append(el('p',{class:'primitive-prose','data-size':data.size,'data-tone':data.tone},data.text));},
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
  icon(root,{data}) {
    const labeled = data.showLabel !== false;
    root.append(el('span',{class:'primitive-symbol','data-tone':data.tone ?? 'neutral'},
      icon(data.name,labeled ? null : data.label),labeled ? el('span',{},data.label) : null));
  },
  tooltip(root,{data},{signal}) {
    const tip = el('span',{id:uid(),class:'primitive-tip',role:'tooltip',popover:'manual'},data.text);
    const trigger = button([el('span',{},data.label),icon('info')],null,{class:'primitive-term','aria-describedby':tip.id});
    const wrapper = el('span',{class:'primitive-hint'},trigger,tip);
    root.append(wrapper);
    tooltip(wrapper,trigger,tip,{placement:data.placement,signal});
  },
  link(root,{data:{label,target}}) {
    // The contract limits target to letters, digits and hyphens, so it is safe inside this selector.
    const find = () => (root.closest('.composition') ?? root.getRootNode()).querySelector('[data-block="' + target + '"]');
    if (target && !find()) throw new Error('Check link.target: no block uses the id ' + target + '.');
    const follow = event => {
      // A native fragment would change the host page URL, or load the host page inside a srcdoc frame.
      event.preventDefault();
      const node = target ? find() : root.closest('main');
      // Announce the first visible part of the report. The title can be hidden.
      if (target) jump(node,node.localName === 'details' ? node.firstElementChild : node);
      else jump(node,[...node.children].find(child=>!child.hidden));
    };
    root.append(el('a',{class:'primitive-link',href:'#' + (target ?? 'top'),onclick:follow,onauxclick:event=>event.preventDefault()},label));
  },
  divider(root) {root.append(el('hr'));},

  metric(root,{data}) {root.append(stat(data.label,shown(data.value),data.context));},
  facts(root,{data}) {
    root.append(el('dl',{class:'primitive-facts'},data.items.map(item=>el('div',{},el('dt',{},item.label),el('dd',{},shown(item.value))))));
  },
  list(root,{data}) {root.append(el('ul',{class:'primitive-list'},data.items.map(item=>el('li',{},item))));},
  table(root,{data}) {
    const view = table(data.columns,data.rows.map(row=>row.map(shown)),data.caption);
    view.toggleAttribute('data-compact',data.compact === true);
    data.columns.forEach((_,i) => {
      const align = data.align?.[i] ?? (data.rows.every(row=>typeof row[i] === 'number') ? 'right' : 'left');
      view.querySelectorAll('tr').forEach(row=>{
        row.children[i].dataset.align = align;
        if(data.nowrap?.[i])row.children[i].setAttribute('data-nowrap','');
      });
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

  button(root,block,api) {
    const {label,variant='secondary',fullWidth,message} = block.data;
    let pressed = starting(block,api) === true;
    const symbol = el('span',{class:'primitive-button-icon'});
    const note = message && el('p',{class:'muted'},message);
    const control = button([symbol,el('span',{},label)],() => {
      pressed = !pressed;
      draw();
      api.save({value:pressed});
    },{class:'primitive-button','data-variant':variant,'data-full':fullWidth});
    const draw = () => {
      const name = pressed ? 'check' : block.data.icon;
      control.setAttribute('aria-pressed',String(pressed));
      symbol.replaceChildren(...(name ? [icon(name)] : []));
      if (note) note.hidden = !pressed;
      api.summary(label + ' · ' + (pressed ? message ?? 'Pressed' : 'Not pressed'));
    };
    root.append(control,...(note ? [note] : []));
    draw();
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
    // Each radio keeps its own description, so moving between options announces the matching text.
    const notes = options.map(option => option.description && el('p',{id:uid(),class:'muted'},option.description));
    const controls = radios(block,api,i=>({'aria-describedby':notes[i]?.id}),value => {
      options.forEach((option,i) => {if (notes[i]) notes[i].hidden = option.label !== value;});
      api.summary(label + ' · ' + value);
    });
    root.append(el('fieldset',{},el('legend',{},label),div('primitive-segments',options.map((option,i) =>
      el('label',{},controls[i],el('span',{},option.label))))),...notes.filter(Boolean));
  },
  'radio-group'(root,block,api) {
    const {label,options} = block.data;
    // The whole row is the target, while the name and the description stay separate.
    const names = options.map(option => el('span',{id:uid()},option.label));
    const notes = options.map(option => option.description && el('span',{id:uid(),class:'muted'},option.description));
    const controls = radios(block,api,i=>({'aria-labelledby':names[i].id,'aria-describedby':notes[i]?.id}),
      value => api.summary(label + ' · ' + value));
    root.append(el('fieldset',{class:'primitive-checks'},el('legend',{},label),
      options.map((_,i)=>el('label',{},controls[i],el('span',{},names[i],notes[i])))));
  },
  checkbox(root,block,api) {
    flagInput(root,block,api,{names:['Checked','Not checked'],arrange:(text,control)=>div('primitive-checks',el('label',{},control,text))});
  },
  toggle(root,block,api) {
    flagInput(root,block,api,{role:'switch',names:['On','Off'],arrange:(text,control)=>el('label',{class:'primitive-toggle'},text,control)});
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
  'file-input'(root,{data:{label,accept,multiple,description}},api) {
    const help = el('p',{id:uid(),class:'muted'},(description ? description + ' ' : '') + 'This page does not open or upload files.');
    const control = el('input',{type:'file',accept:accept?.join(','),multiple,'aria-describedby':help.id});
    // Report only how many files are selected. The browser shows their names; saved views never contain them.
    const draw = () => {
      const count = control.files.length;
      api.summary(label + ' · ' + (count ? count + (count === 1 ? ' file' : ' files') + ' selected' : 'No file selected'));
    };
    control.addEventListener('change',draw);
    root.append(field(label,control),help);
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
