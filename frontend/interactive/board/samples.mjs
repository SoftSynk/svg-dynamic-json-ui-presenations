const counts = [
  760, 880, 1040, 1010, 950, 1180, 1280, 1130, 1220, 1380,
  1510, 1240, 1330, 1200, 1470, 1680, 1540, 1400, 1630, 1760,
  1580, 1720, 2010, 1200, 1450, 1390, 1800, 2150, 1900, 2350,
];

const dates=counts.map((_,i)=>'2024-06-'+String(i+1).padStart(2,'0'));
const orders={rows:dates.map((date,i)=>({
  date,region:['North','South','West'][i%3],channel:i%2?'Retail':'Online',
  orders:Math.round(counts[i]/12),revenue:counts[i]*3,
}))};
export const samples = {
  'input-lab':{rate:3.5,hours:8},
  'form-controls':{name:'Morning report',date:'2024-06-30',color:'#364ba5'},
  'date-range':{latest:dates.at(-1)},
  filters:orders,'labeled-select':orders,tabs:orders,
  'surface-kit':{projects:['Search','Payments','Insights'],progress:[87,55,16]},
  'metric-trends':{
    labels:['Week 1','Week 2','Week 3','Week 4','Week 5','Week 6','Week 7','Week 8'],
    metrics:[{label:'Requests',unit:'',values:[840,1050,null,1150,970,1140,1510,1640]},
      {label:'Success',unit:'%',values:[95,96.1,98,97.9,99,98.8,null,99.2]},
      {label:'Latency',unit:' ms',values:[380,305,355,272,299,268,245,227]}],
  },
  worklist:{columns:['Order','Channel','Units','Status'],rows:[
    ['OR-124','Retail',10,'Shipped'],['OR-125','Online',2,'Processing'],
    ['OR-126','Retail',48,'Shipped'],['OR-127','Online',8,'Returned'],['OR-128','Retail',4,'Packed']]},
  'editable-block':{...orders,heading:'Revenue by region',updated:'2024-06-30 18:00 UTC',source:'Orders · June'},
  'dashboard-layout':orders,'linked-dashboard':orders,
  'data-explorer':{records:[{city:'Oslo',orders:92,growth:6},{city:'Milan',orders:108,growth:8},
    {city:'London',orders:'unreported',growth:13},{city:'Tokyo',orders:175,growth:22}]},
  'request-volume': {
    rows: counts.map((requests, i) => ({ date: '2024-06-' + String(i + 1).padStart(2, '0'), requests })),
  },
};

const configured=(data,...keys)=>keys.some(key=>Object.hasOwn(data,key));

/** Rolling presets and the first selectable date. Absent options keep the 7 and 30 day window. */
export function windowFor({earliest='0001-01-01',presets=[7,30],defaultDays=presets?.[0]}) {
  return {earliest,presets,defaultDays};
}

/** Categorical dimensions and the measure summed over them. Absent options describe the orders data. */
export function viewFor(data) {
  const {dimensions=[{key:'region',label:'Region'},{key:'channel',label:'Channel'}],measure={key:'orders',label:'Orders'}}=data;
  return {dimensions,measure,custom:configured(data,'dimensions','measure')};
}

const words=value=>typeof value==='string' && value.trim() && value.length<=240;
const amount=value=>Number.isFinite(value) && Math.abs(value)<=1e12;
const list=(value,max=1000)=>Array.isArray(value)&&value.length>0&&value.length<=max;
export const dateOK=date=>typeof date==='string' && /^\d{4}-\d\d-\d\d$/.test(date)
  && Number.isFinite(Date.parse(date)) && new Date(date).toISOString().startsWith(date);
const cell=value=>value===null||amount(value)||typeof value==='boolean'||typeof value==='string'&&value.length<=500;
export function validate(id, data) {
  const require=(condition,description)=>{if (!condition) throw new Error('Check '+description+'.');};
  require(Object.hasOwn(samples,id),'the template ID');
  if (id==='input-lab') require(amount(data.hours)&&data.hours>=0&&amount(data.rate)&&data.rate>=0&&data.rate<=100,'hours and rate (0–100)');
  if (id==='form-controls') require(words(data.name)&&dateOK(data.date)&&/^#[0-9a-f]{6}$/i.test(data.color),'report name, date and hex color');
  if (id==='date-range') require(dateOK(data.latest)&&data.latest>'0001-01-31'&&data.latest<'9999-01-01','the reporting date');
  if (id==='date-range'&&configured(data,'earliest','presets','defaultDays')) {
    const {earliest,presets,defaultDays}=windowFor(data);
    require(dateOK(earliest)&&earliest>='0001-01-01'&&earliest<=data.latest,'the earliest date. Use YYYY-MM-DD on or before latest');
    require(list(presets,6)&&presets.every(n=>Number.isInteger(n)&&n>0&&n<=3660)&&new Set(presets).size===presets.length,
      'presets. Use 1–6 unique whole numbers of days up to 3,660');
    require(presets.includes(defaultDays),'defaultDays. Use one of the presets');
  }
  if (id==='surface-kit') require(list(data.projects,12)&&data.projects.every(words)&&list(data.progress,12)
    &&data.progress.length===data.projects.length&&data.progress.every(n=>amount(n)&&n>=0&&n<=100),'project names and percentages');
  const view=['filters','labeled-select'].includes(id)&&viewFor(data);
  if (view.custom) {
    const {dimensions,measure}=view;
    const named=item=>words(item?.key)&&words(item.label);
    require(list(dimensions,8)&&dimensions.every(named)&&['key','label'].every(name=>
      new Set(dimensions.map(item=>item[name])).size===dimensions.length),'dimensions. Use 1–8 with a unique key and label');
    require(named(measure),'the measure key and label');
    require(list(data.rows)&&data.rows.every(r=>r&&[...dimensions,measure].every(({key})=>Object.hasOwn(r,key))
      &&dimensions.every(({key})=>words(r[key]))&&amount(r[measure.key])&&r[measure.key]>=0),
    'rows. Each needs text for every dimension key and a nonnegative number for the measure key');
  } else if (['filters','labeled-select','tabs','editable-block','dashboard-layout','linked-dashboard'].includes(id)) {
    require(list(data.rows)&&data.rows.every(r=>dateOK(r?.date)&&words(r.region)&&words(r.channel)
      &&[r.orders,r.revenue].every(n=>amount(n)&&n>=0)),'dates, region, channel, orders and revenue');
    if(id==='editable-block') require([data.heading,data.updated,data.source].every(words),'heading and provenance');
  }
  if(id==='metric-trends') require(list(data.labels,120)&&data.labels.every(words)&&list(data.metrics,12)
    &&data.metrics.every(m=>words(m?.label)&&typeof m.unit==='string'&&list(m.values,120)
      &&m.values.length===data.labels.length&&m.values.every(v=>v===null||amount(v))),'periods and metric series');
  if(id==='worklist') require(list(data.columns,32)&&data.columns.every(words)&&list(data.rows)
    &&data.rows.every(r=>list(r,32)&&r.length===data.columns.length&&r.every(cell)),'column labels and table cells');
  if(id==='worklist'&&configured(data,'rowKey')) {
    const index=data.columns.indexOf(data.rowKey);
    require(index>=0&&index===data.columns.lastIndexOf(data.rowKey),'rowKey. Name exactly one column');
    const keys=data.rows.map(r=>r[index]);
    require(keys.every(key=>words(key)||amount(key))&&new Set(keys.map(String)).size===keys.length,
      'the '+data.rowKey+' column. Row keys must be unique text or numbers');
  }
  if(id==='data-explorer') require(list(data.records)&&data.records.every(r=>r&&typeof r==='object'&&!Array.isArray(r)
    &&list(Object.keys(r),32)&&Object.keys(r).every(words)&&Object.values(r).every(cell)),'up to 1,000 flat records with 1–32 fields each');
  if (id === 'request-volume') {
    if (!Array.isArray(data.rows) || !data.rows.length || data.rows.length>10000 || Object.keys(data).length!==1)
      throw new Error('Supply only rows with 1 to 10,000 daily counts.');
    const dates = new Set();
    data.rows.forEach((row, i) => {
      const date = row?.date;
      if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(Date.parse(date))
          || new Date(date).toISOString().slice(0, 10) !== date || dates.has(date)) {
        throw new Error('Row ' + (i+1) + ' needs a unique date in YYYY-MM-DD format.');
      }
      if (Object.keys(row).length!==2) throw new Error('Row '+(i+1)+' supports only date and requests.');
      if (!Number.isSafeInteger(row.requests) || row.requests < 0 || row.requests > 1e12) {
        throw new Error('Row ' + (i+1) + ' needs a whole request count between 0 and 1 trillion.');
      }
      dates.add(date);
    });
  }
}

/** A calendar window is complete only if every date is covered. */
export function windowRows(rows, days) {
  const sorted = rows.toSorted((a,b) => a.date.localeCompare(b.date)).slice(-days);
  if (sorted.length !== days || Date.parse(sorted.at(-1).date) - Date.parse(sorted[0].date) !== (days-1)*86400000) return [];
  return sorted;
}

export function selectedRows(data, state) {
  const days = state?.days === 30 ? 30 : 7;
  const rows = windowRows(data.rows, days);
  if (!rows.length) throw new Error('Choose a period with complete daily data.');
  return rows;
}
