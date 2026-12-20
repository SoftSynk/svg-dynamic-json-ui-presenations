export const samples = {
  catalogue: {
    search: 'Search apps',
    tabs: ['All apps', 'Listed', 'Draft'],
    rows: [
      {title:'Trail Notes',description:'Android · Windows',status:'Listed'},
      {title:'Field Guide',description:'macOS',status:'Draft'},
      {title:'Weather Desk',description:'Android · iOS',status:'Needs review'},
      {title:'Peak Planner',description:'iOS · macOS',status:'Listed'},
      {title:'Pocket Atlas',description:'Android',status:'Draft'},
      {title:'Route Studio',description:'Windows · macOS',status:'Listed'},
    ],
    pageSize:3,
  },
  contained: {
    project:'North trail survey',
    name:'Field workspace',
    description:'Shared with your six field researchers',
  },
  workspace: {
    sections:['Inbox','In progress','Complete'],
    records:[
      {title:'Trail inspection',section:'Inbox',description:'Review the submitted route and road closure notes.'},
      {title:'Boundary survey',section:'Inbox',description:'Assign a reviewer for the eastern perimeter.'},
      {title:'River counts',section:'In progress',description:'Two stations have submitted their counts.'},
      {title:'Reconcile field log',section:'Complete',description:'The supervisor approved the final measurements.'},
    ],
  },
  variants: {
    variants:[{label:'Record list',layout:'list'},{label:'Overview cards',layout:'grid'},{label:'Compact split',layout:'split'}],
    records:[
      {title:'Trail Notes',description:'Recently updated',status:'Listed'},
      {title:'Field Guide',description:'Two pending edits',status:'Draft'},
      {title:'Weather Desk',description:'Waiting for review',status:'Needs review'},
    ],
  },
  'design-controls': {
    components:[
      {title:'Overview',description:'Six active releases across three stores',color:'#4963ba',spacing:16,layout:'row',visible:true},
      {title:'Release readiness',description:'Two releases need review this week',color:'#087c6c',spacing:24,layout:'stack',visible:true},
    ],
  },
  'tile-grid': {
    tiles:[
      {title:'Field notes',value:28,category:'Capture'},{title:'Audio',value:12,category:'Capture'},
      {title:'Photography',value:36,category:'Capture'},{title:'Reports',value:17,category:'Review'},
      {title:'Maps',value:8,category:'Review'},{title:'Alerts',value:13,category:'Review'},
      {title:'Routes',value:24,category:'Plan'},{title:'Assignments',value:31,category:'Plan'},
      {title:'Briefings',value:11,category:'Plan'},{title:'Waypoints',value:47,category:'Plan'},
      {title:'Exports',value:5,category:'Publish'},{title:'Packages',value:9,category:'Publish'},
    ],
  },
};

const text = (value,max=180) => typeof value === 'string' && value.trim() && value.length <= max;
const list = (value,max,predicate) => Array.isArray(value) && value.length > 0 && value.length <= max && value.every(predicate);
const record = row => row && text(row.title) && text(row.description,500) && text(row.status,50);
const colors = /^#[0-9a-f]{6}$/i;
export function validate(id,data) {
  switch (id) {
    case 'catalogue':
      if (text(data.search,80) && list(data.tabs,12,item=>text(item,50)) && new Set(data.tabs).size===data.tabs.length &&
          list(data.rows,600,record) && Number.isInteger(data.pageSize) && data.pageSize>=1 && data.pageSize<=24) return;
      throw new Error('Provide a search label, distinct tabs, catalogue records with title, description and status, and a page size from 1–24.');
    case 'contained':
      if (text(data.project) && text(data.name,80) && text(data.description,500)) return;
      throw new Error('Provide project, name and description as text.');
    case 'workspace':
      if (list(data.sections,10,item=>text(item,80)) && new Set(data.sections).size===data.sections.length &&
          list(data.records,300,row=>row && text(row.title) && text(row.description,500) && data.sections.includes(row.section))) return;
      throw new Error('Give every workspace record a title, description and an existing workspace section.');
    case 'variants':
      if (list(data.variants,8,item=>item && text(item.label,60) && ['list','grid','split'].includes(item.layout)) &&
          list(data.records,24,record)) return;
      throw new Error('Provide labeled list, grid or split variants and up to 24 records with statuses.');
    case 'design-controls':
      if (list(data.components,8,item=>item && text(item.title,80) && text(item.description,500) &&
          typeof item.color==='string' && colors.test(item.color) && Number.isInteger(item.spacing) &&
          item.spacing>=0 && item.spacing<=40 && ['row','stack'].includes(item.layout) && typeof item.visible==='boolean')) return;
      throw new Error('Give each component a title, description, hex color, spacing from 0–40, row or stack layout, and boolean visibility.');
    case 'tile-grid':
      if (list(data.tiles,64,tile=>tile && text(tile.title,60) && text(tile.category,60) && Number.isSafeInteger(tile.value) &&
          tile.value>=0 && tile.value<=1e12)) return;
      throw new Error('Provide up to 64 labeled tiles with a category and a whole number between 0 and 1 trillion.');
    default: throw new Error('Unknown product template.');
  }
}
