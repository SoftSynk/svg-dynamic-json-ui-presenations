/** Create elements only from the reviewed module's own tag and attribute names. */
export function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [name,value] of Object.entries(attrs)) {
    if (name.startsWith('on') && typeof value === 'function') node.addEventListener(name.slice(2), value);
    else if (value !== false && value != null) node.setAttribute(name, value === true ? '' : String(value));
  }
  node.append(...children.flat().filter(child => child !== null && child !== undefined));
  return node;
}
export const div = (className,...children) => el('div',{class:className},...children);
export const button = (text,click,attrs={}) => el('button',{type:'button',onclick:click,...attrs},text);

export function field(label, input) {
  return el('label',{class:'field'},el('span',{},label), input);
}
export function select(label, options, value, change) {
  const input = el('select',{onchange: e => change(e.target.value)});
  for (const option of options) {
    const [key,text] = Array.isArray(option) ? option : [option,option];
    input.append(el('option',{value:key,selected:String(key)===String(value)},text));
  }
  return field(label,input);
}

export function table(columns, rows, caption) {
  return div('scroll',el('table',{},el('caption',{},caption),
    el('thead',{},el('tr',{},columns.map(c=>el('th',{scope:'col'},c)))),
    el('tbody',{},rows.map(row=>el('tr',{},row.map(value=>el('td',{},value)))))));
}

export function markChoice(group, index) {
  Array.from(group.children).forEach((node,i) => node.setAttribute('aria-pressed', String(i===index)));
}

export function choices(label, labels, selected, change) {
  const group = div('controls');
  group.setAttribute('role','group');
  group.setAttribute('aria-label',label);
  labels.forEach((item,i)=>group.append(button(item,()=>{
    markChoice(group,i);
    change(i);
  })));
  markChoice(group,selected);
  return group;
}

export function stat(label,value,context) {
  return div('card',div('muted',label),div('value',value),context && div('muted',context));
}
export const numeric = value => value.toLocaleString('en-US', {maximumFractionDigits:2});
export function range(label, min, max, value, step, change) {
  const output = el('output',{},numeric(value));
  const input = el('input',{type:'range',min,max,step,value,'aria-label':label,oninput:e=>{
    output.textContent=numeric(e.target.valueAsNumber);
    change(e.target.valueAsNumber);
  }});
  return field(div('between',label,output),input);
}
