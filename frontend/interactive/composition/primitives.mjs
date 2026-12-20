/**
 * Data contracts for the low-level composition blocks. No DOM and no imports, so the CLI,
 * the editor and the frame validate with the same rules. Each `data` is a valid starter.
 */
export const primitives = [
  {type:'heading',title:'Heading',family:'Content',description:'Name a section of the composition.',
    data:{text:'Release readiness'}},
  {type:'text',title:'Text',family:'Content',description:'Write plain paragraphs. Line breaks are kept.',
    data:{text:'Two of the three stores have approved the release. The last review usually takes a day.'}},
  {type:'callout',title:'Callout',family:'Content',description:'Set one message apart as a note, success or warning.',
    data:{text:'Orders placed before 14:00 ship the same day.',tone:'info'}},
  {type:'quote',title:'Quote',family:'Content',description:'Show a quotation with an optional source.',
    data:{text:'The new queue view saves us a call every morning.',source:'Support lead, pilot team'}},
  {type:'code',title:'Code',family:'Content',description:'Show literal code or a command in a scrollable block.',
    data:{code:'npm run check\nnpm run build',language:'Shell'}},
  {type:'badge',title:'Badge',family:'Content',description:'Label a status in a few words.',
    data:{text:'In review',tone:'warning'}},
  {type:'divider',title:'Divider',family:'Content',description:'Separate two groups of blocks.',data:{}},

  {type:'metric',title:'Metric',family:'Data display',description:'Show one number or short result with context.',
    data:{label:'Orders shipped',value:1284,context:'Up 6% from last week'}},
  {type:'facts',title:'Facts',family:'Data display',description:'Pair names with values in a compact description list.',
    data:{items:[{label:'Owner',value:'Operations'},{label:'Region',value:'North'},{label:'Open orders',value:42}]}},
  {type:'list',title:'List',family:'Data display',description:'List short items as bullets.',
    data:{items:['Confirm the delivery window','Notify the support team','Publish the release notes']}},
  {type:'table',title:'Table',family:'Data display',description:'Compare records in captioned rows and columns.',
    data:{columns:['Channel','Orders','Status'],rows:[['Online',820,'On track'],['Retail',464,'Needs review']],caption:'Orders by channel'}},
  {type:'progress',title:'Progress',family:'Data display',description:'Show how much of one task is complete, from 0 to 100 percent.',
    data:{label:'Migration',value:72}},
  {type:'bars',title:'Bars',family:'Data display',description:'Compare a few amounts on a shared scale that starts at zero.',
    data:{label:'Requests by region',items:[{label:'North',value:420},{label:'South',value:310},{label:'West',value:185}]}},
  {type:'steps',title:'Steps',family:'Data display',description:'Show an ordered process with done, current and next steps.',
    data:{items:[{label:'Draft',status:'done'},{label:'Review',status:'current',description:'Waiting for the store team'},{label:'Publish',status:'next'}]}},

  {type:'text-input',title:'Text input',family:'Inputs',description:'Edit one line of text.',
    data:{label:'Report name',value:'Morning report'}},
  {type:'text-area',title:'Text area',family:'Inputs',description:'Write a longer note over several lines.',
    data:{label:'Review note',value:'',description:'Add anything the next reviewer should know.'}},
  {type:'number-input',title:'Number input',family:'Inputs',description:'Enter an exact number within limits.',
    data:{label:'Team size',value:8,min:1,max:50,step:1,unit:'people'}},
  {type:'slider',title:'Slider',family:'Inputs',description:'Explore a number across a range.',
    data:{label:'Discount',value:15,min:0,max:50,step:5,unit:'%'}},
  {type:'date-input',title:'Date input',family:'Inputs',description:'Pick a calendar date within optional limits.',
    data:{label:'Delivery date',value:'2024-06-30',min:'2024-06-01',max:'2024-12-31'}},
  {type:'color-input',title:'Color input',family:'Inputs',description:'Pick a color and read its hex value.',
    data:{label:'Label color',value:'#364ba5'}},
  {type:'select',title:'Select',family:'Inputs',description:'Choose one option from a menu and read what it means.',
    data:{label:'Delivery speed',value:'Standard',options:[
      {label:'Standard',description:'Arrives in three to five days.'},
      {label:'Express',description:'Arrives the next working day for an added fee.'},
      {label:'Pickup',description:'Ready at the counter in two hours.'}]}},
  {type:'segmented',title:'Segmented choice',family:'Inputs',description:'Switch between a few visible options.',
    data:{label:'Rollout',value:'Pilot',options:[
      {label:'Pilot',description:'One team tries the change for two weeks.'},
      {label:'Phased',description:'Teams join in three groups.'},
      {label:'Everyone',description:'All teams change on the same day.'}]}},
  {type:'toggle',title:'Toggle',family:'Inputs',description:'Turn one setting on or off.',
    data:{label:'Weekly summary',value:true,description:'Sent every Monday morning.'}},
  {type:'checklist',title:'Checklist',family:'Inputs',description:'Tick off items and see how many are complete.',
    data:{label:'Before launch',items:[{label:'Review the copy',checked:true},{label:'Test on a phone'},{label:'Confirm the owner'}]}},
  {type:'search-list',title:'Searchable list',family:'Inputs',description:'Filter a list of records by name or description.',
    data:{label:'Search apps',items:[
      {label:'Trail Notes',description:'Android, Windows'},
      {label:'Field Guide',description:'macOS'},
      {label:'Weather Desk',description:'Android, iOS'}]}},
];

const tones = ['info','success','warning'];

function need(ok,path,expected) {
  if (!ok) throw new Error('Check ' + path + ': expected ' + expected + '.');
}
const isText = (value,max,controls) => typeof value === 'string' && value.length <= max && value.isWellFormed() && !controls.test(value);
const line = (max,empty=false) => (value,path) =>
  need(isText(value,max,/[\0-\x1f\x7f]/) && (empty || value.trim()),path,(empty ? '' : 'nonempty ') + 'single-line text up to ' + max + ' characters');
const prose = (max,empty=false) => (value,path) =>
  need(isText(value,max,/[\0-\x08\x0b\x0c\x0e-\x1f\x7f]/) && (empty || value.trim()),path,(empty ? '' : 'nonempty ') + 'text up to ' + max + ' characters');
const isNumber = value => Number.isFinite(value) && Math.abs(value) <= 1e12;
const number = (value,path) => need(isNumber(value),path,'a finite number within 1 trillion of zero');
const within = (min,max) => (value,path) => need(isNumber(value) && value >= min && value <= max,path,'a number from ' + min + ' to ' + max);
const flag = (value,path) => need(typeof value === 'boolean',path,'true or false');
const oneOf = (...names) => (value,path) => need(names.includes(value),path,'one of ' + names.join(', '));
const cell = (value,path) => typeof value === 'number' ? number(value,path) : line(500,true)(value,path);
const result = (value,path) => typeof value === 'number' ? number(value,path) : line(160)(value,path);
const color = (value,path) => need(typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value),path,'a hex color such as #364ba5');
const isDate = value => typeof value === 'string' && /^\d{4}-\d\d-\d\d$/.test(value) && !value.startsWith('0000')
  && Number.isFinite(Date.parse(value)) && new Date(value).toISOString().startsWith(value);
const date = (value,path) => need(isDate(value),path,'a calendar date as YYYY-MM-DD');

/** Accept only plain own data properties with known names. */
function shape(required,optional={},rule) {
  const known = new Map([...Object.entries(required),...Object.entries(optional)]);
  return (value,path) => {
    const prototype = value !== null && typeof value === 'object' ? Object.getPrototypeOf(value) : undefined;
    need(prototype === Object.prototype || prototype === null,path,'an object');
    for (const key of Reflect.ownKeys(value)) {
      need(known.has(key),path + '.' + String(key).slice(0,40),'only ' + ([...known.keys()].join(', ') || 'an empty object'));
    }
    for (const key of Object.keys(required)) need(Object.hasOwn(value,key),path + '.' + key,'a value');
    for (const [key,check] of known) if (Object.hasOwn(value,key)) check(value[key],path + '.' + key);
    rule?.(value,path);
  };
}
/** The indexed loop also visits holes, which every() would skip. */
const items = (min,max,check) => (value,path) => {
  need(Array.isArray(value) && value.length >= min && value.length <= max,path,'a list of ' + min + ' to ' + max + ' items');
  for (let i=0;i<value.length;i++) check(value[i],path + '[' + i + ']');
};
const distinct = (list,path) => need(new Set(list.map(item=>item.label)).size === list.length,path,'a different label for each item');

const help = {description:line(240)};
const numeric = shape({label:line(120),value:number,min:number,max:number},{step:number,unit:line(24),...help},(data,path) => {
  const {value,min,max,step=1} = data;
  need(min < max,path + '.max','a number above min');
  need(step > 0 && (max-min)/step >= 1 && (max-min)/step <= 1e6,path + '.step','a positive step that divides the range into 1 to 1,000,000 parts');
  const position = (value-min)/step;
  need(value >= min && value <= max && Math.abs(position-Math.round(position)) < 1e-6,path + '.value',
    'a number from ' + min + ' to ' + max + ' in steps of ' + step);
});
const options = max => shape({label:line(120),value:line(80),options:items(2,max,shape({label:line(80)},help))},{},(data,path) => {
  distinct(data.options,path + '.options');
  need(data.options.some(option=>option.label === data.value),path + '.value','the label of one option');
});

const contracts = new Map(Object.entries({
  heading:shape({text:line(160)}),
  text:shape({text:prose(10000)}),
  callout:shape({text:prose(2000)},{tone:oneOf(...tones)}),
  quote:shape({text:prose(2000)},{source:line(160)}),
  code:shape({code:prose(20000)},{language:line(40)}),
  badge:shape({text:line(60)},{tone:oneOf('neutral',...tones)}),
  divider:shape({}),
  metric:shape({label:line(120),value:result},{context:line(240)}),
  facts:shape({items:items(1,50,shape({label:line(120),value:result}))}),
  list:shape({items:items(1,200,line(500))}),
  table:shape({columns:items(1,12,line(120)),rows:items(1,500,items(1,12,cell)),caption:line(160)},{},(data,path) =>
    data.rows.forEach((row,i) => need(row.length === data.columns.length,path + '.rows[' + i + ']','one cell for each column'))),
  progress:shape({label:line(120),value:within(0,100)}),
  bars:shape({label:line(120),items:items(1,24,shape({label:line(120),value:within(0,1e12)}))},{unit:line(24)},
    (data,path) => distinct(data.items,path + '.items')),
  steps:shape({items:items(1,24,shape({label:line(120),status:oneOf('done','current','next')},help))},{},(data,path) =>
    need(data.items.filter(item=>item.status === 'current').length <= 1,path + '.items','at most one current step')),
  'text-input':shape({label:line(120),value:line(500,true)},help),
  'text-area':shape({label:line(120),value:prose(2000,true)},help),
  'number-input':numeric,
  slider:numeric,
  'date-input':shape({label:line(120),value:(value,path)=>value === '' || date(value,path)},{min:date,max:date,...help},(data,path) => {
    const {value,min='0001-01-01',max='9999-12-31'} = data;
    need(min <= max,path + '.max','a date on or after min');
    need(value === '' || value >= min && value <= max,path + '.value','an empty value or a date from ' + min + ' to ' + max);
  }),
  'color-input':shape({label:line(120),value:color},help),
  select:options(50),
  segmented:options(6),
  toggle:shape({label:line(120),value:flag},help),
  checklist:shape({label:line(120),items:items(1,50,shape({label:line(240)},{checked:flag}))},{},
    (data,path) => distinct(data.items,path + '.items')),
  'search-list':shape({label:line(120),items:items(1,200,shape({label:line(120)},help))}),
}));

/** Throw an error naming the first unsupported field. Returns nothing for valid data. */
export function validatePrimitive(type,data) {
  const contract = contracts.get(type);
  if (!contract) throw new Error('Choose a registered primitive type.');
  contract(data,type);
}
