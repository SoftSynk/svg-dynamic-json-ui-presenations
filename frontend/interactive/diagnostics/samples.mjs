export const samples = {
  calendar:{
    zone:'America/New_York', date:'2024-06-28',
    events:[
      {id:'triage',title:'Support triage',start:'2024-06-28T13:00:00Z',end:'2024-06-28T14:00:00Z'},
      {id:'dispatch',title:'Dispatch handoff',start:'2024-06-28T13:30:00Z',end:'2024-06-28T14:25:00Z'},
      {id:'release',title:'Overnight release',start:'2024-06-29T03:15:00Z',end:'2024-06-29T05:00:00Z'},
      {id:'planning',title:'July planning',start:'2024-07-02T14:00:00Z',end:'2024-07-02T15:00:00Z'},
    ],
  },
  'request-waterfall':{
    spans:[
      {id:'request',name:'GET /reports',start:0,end:142,critical:true,attributes:{status:200,route:'/reports'}},
      {id:'auth',parent:'request',name:'Authorize',start:2,end:23,attributes:{cache:'hit'}},
      {id:'query',parent:'request',name:'Read measures',start:20,end:105,critical:true,attributes:{rows:54}},
      {id:'pool',parent:'query',name:'Acquire connection',start:23,end:39,attributes:{pool:'primary'}},
      {id:'aggregate',parent:'query',name:'Read aggregates',start:35,end:101,critical:true,attributes:{database:'warehouse'}},
      {id:'profile',parent:'request',name:'Read preferences',start:47,end:76,attributes:{cache:'miss'}},
      {id:'serialize',parent:'request',name:'Serialize response',start:106,end:138,attributes:{encoding:'json'}},
    ],
  },
  'flame-chart':{
    frames:[
      {id:'main',name:'request handlers'},{id:'route',name:'dispatch'},
      {id:'db',name:'query reports'},{id:'parse',name:'parse numeric fields'},
      {id:'write',name:'encode response'},
    ],
    samples:[
      {start:0,duration:7,stack:['main','route']},{start:7,duration:12,stack:['main','route','db']},
      {start:19,duration:8,stack:['main','route','db','parse']},{start:27,duration:9,stack:[]},
      {start:36,duration:8,stack:['main','route','db']},{start:44,duration:10,stack:['main','write']},
      {start:57,duration:4,stack:['main']},
    ],
  },
  'stack-trace':{
    raw:'ReportExportError: Could not export the report',
    causes:[
      {message:'ReportExportError: Could not export the report',frames:[
        {function:'exportReport',file:'reports/export.mjs',line:29,source:['const rows = await queryReport(reportId);','return formatReport(rows);'],async:true},
        {function:'renderRoute',file:'app/routes.mjs',line:86,source:['return await exportReport(params.id);']},
        {function:'dispatch',file:'runtime/router.mjs',line:147,runtime:true},
        {function:'processQueue',file:'runtime/tasks.mjs',line:43,runtime:true},
      ]},
      {message:'TypeError: Expected a decimal amount',frames:[
        {function:'formatAmount',file:'reports/number.mjs',line:18,source:['if (!Number.isFinite(value)) {','  throw new TypeError("Expected a decimal amount");','}']},
        {function:'formatReport',file:'reports/export.mjs',line:12,source:['return rows.map(row => formatAmount(row.amount));']},
      ]},
    ],
  },
};

const text=(value,max=160)=>typeof value==='string'&&value.trim()&&value.length<=max;
const list=(value,limit,predicate)=>Array.isArray(value)&&value.length<=limit&&value.every(predicate);
const time=value=>Number.isFinite(value)&&value>=0&&value<=1e12;
export const dateKey=value=>typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&Number.isFinite(Date.parse(value))&&
  new Date(value).toISOString().slice(0,10)===value;
const timestamp=value=>text(value,32)&&dateKey(value.slice(0,10))&&
  /^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):\d{2}(?::\d{2}(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:\d{2})$/.test(value)&&
  Number.isFinite(Date.parse(value));
const optional=(value,check)=>value===undefined||check(value);
export const eventTones=['blue','green','red','orange','purple','yellow'];
export const spanStatuses={ok:'OK',warning:'Warning',error:'Error'};

function validateCalendar(data) {
  try { new Intl.DateTimeFormat('en',{timeZone:data.zone}); }
  catch { throw new Error('Use a supported IANA time zone.'); }
  const seen=new Set();
  if (!text(data.zone,80)||!dateKey(data.date)||!list(data.events,200,event=>{
    if (!event||!text(event.id,80)||seen.has(event.id)||!text(event.title)||!timestamp(event.start)||!timestamp(event.end)) return false;
    const duration=Date.parse(event.end)-Date.parse(event.start);
    if (duration<=0||duration>31*86400000) return false;
    seen.add(event.id);
    return true;
  })) throw new Error('Provide a date, zone and up to 200 events with unique IDs, timestamp offsets and a duration of up to 31 days.');
  if (!optional(data.now,timestamp)) throw new Error('Use a timestamp with an offset for the current time.');
  for (const event of data.events) {
    if (!optional(event.detail,value=>text(value,500))) throw new Error('Event detail needs 1–500 characters: '+event.id);
    if (!optional(event.video,value=>typeof value==='boolean')) throw new Error('Event video must be true or false: '+event.id);
    if (!optional(event.tone,value=>eventTones.includes(value))) throw new Error('Event tone must be '+eventTones.join(', ')+': '+event.id);
  }
}

function validateWaterfall({spans}) {
  const byId=new Map();
  const valid=list(spans,20000,span=>{
    if (!span||!text(span.id,80)||byId.has(span.id)||!text(span.name)||!time(span.start)||!time(span.end)||span.end<span.start) return false;
    if (span.parent!==undefined&&!text(span.parent,80)||span.critical!==undefined&&typeof span.critical!=='boolean') return false;
    if (span.attributes!==undefined&&(!span.attributes||typeof span.attributes!=='object'||Array.isArray(span.attributes)||
      !list(Object.entries(span.attributes),100,([key,value])=>text(key,100)&&
        (typeof value==='string'&&value.length<=500||Number.isFinite(value)||typeof value==='boolean'||value===null)))) return false;
    byId.set(span.id,span);
    return true;
  });
  if (!valid||!spans.length) throw new Error('Provide 1–20,000 distinct spans, bounded attributes, and nonnegative start and end times.');
  for (const span of spans) {
    if (!optional(span.service,value=>text(value,80))) throw new Error('Span service needs 1–80 characters: '+span.id);
    if (!optional(span.status,value=>typeof value==='string'&&Object.hasOwn(spanStatuses,value))) {
      throw new Error('Span status must be '+Object.keys(spanStatuses).join(', ')+': '+span.id);
    }
  }
  const depths=new Map();
  for (const span of spans) {
    if (depths.has(span.id)) continue;
    const path=[];
    const visited=new Set();
    for (let item=span;item&&!depths.has(item.id);item=byId.get(item.parent)) {
      if (path.length===128||visited.has(item.id)) throw new Error('Span hierarchy exceeds 128 levels or contains a cycle.');
      if (item.parent&&!byId.has(item.parent)) throw new Error('Unknown parent span: '+item.parent);
      path.push(item);
      visited.add(item.id);
    }
    let depth=(depths.get(path.at(-1)?.parent)??0)+path.length;
    if (depth>128) throw new Error('Span hierarchy exceeds 128 levels.');
    for (const item of path) depths.set(item.id,depth--);
  }
}

function validateFlame({frames,samples}) {
  const ids=new Set();
  if (!list(frames,20000,frame=>{
    if (!frame||!text(frame.id,80)||ids.has(frame.id)||!text(frame.name)) return false;
    ids.add(frame.id);
    return true;
  })) throw new Error('Provide up to 20,000 distinct frames with names.');
  if (!frames.every(frame=>optional(frame.category,value=>text(value,80)))||
    new Set(frames.map(frame=>frame.category).filter(Boolean)).size>24) {
    throw new Error('Frame categories need 1–80 characters and up to 24 distinct names.');
  }
  let entries=0;
  if (!list(samples,20000,sample=>sample&&time(sample.start)&&time(sample.duration)&&sample.duration>0&&
    list(sample.stack,128,id=>ids.has(id))&&(entries+=sample.stack.length)<=100000)||!samples.length) {
    throw new Error('Provide 1–20,000 samples with positive durations and up to 100,000 stack entries using known frame IDs.');
  }
  const order=samples.toSorted((a,b)=>a.start-b.start);
  if (order.some((item,i)=>i&&order[i-1].start+order[i-1].duration>item.start)) throw new Error('CPU sample intervals cannot overlap.');
}

function validateStack(data) {
  if (!text(data.raw,10000)||!list(data.causes??[],32,cause=>cause&&text(cause.message,1000)&&list(cause.frames,2000,frame=>
    frame&&text(frame.function,160)&&text(frame.file,250)&&Number.isSafeInteger(frame.line)&&frame.line>=1&&
    [frame.runtime,frame.async].every(flag=>flag===undefined||typeof flag==='boolean')&&
    (frame.source===undefined||list(frame.source,500,line=>typeof line==='string'&&line.length<=500))))) {
    throw new Error('Provide a raw error and up to 32 causes, 2,000 frames per cause and 500 source lines per frame.');
  }
}

export function validate(id,data) {
  switch (id) {
    case 'calendar':return validateCalendar(data);
    case 'request-waterfall':return validateWaterfall(data);
    case 'flame-chart':return validateFlame(data);
    case 'stack-trace':return validateStack(data);
    default:throw new Error('Unknown diagnostic template.');
  }
}
