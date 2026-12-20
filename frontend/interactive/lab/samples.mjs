export const samples={
  calculator:{price:0.065,volume:1250},
  scenario:{visitors:12000,conversion:3,price:32},
  choice:{question:'Which rollout should we start with?',options:[
    {title:'Pilot with one team',reason:'Limits early disruption and gives the support team a short feedback cycle.'},
    {title:'All teams at once',reason:'Reduces transition time but increases the load on support.'},
    {title:'Invite volunteers',reason:'Useful for early feedback, though volunteers may have different needs.'}]},
  stepper:{text:'banana',merges:[['a','n'],['an','a'],['b','an']]},
  trajectory:{outer:87,inner:32,pen:62},
  waves:{wavelength:70,probe:45},
  'space-model':{tilt:30,spin:40},
  'interactive-brief':{steps:[
    {title:'Shorter queues',detail:'Two ways to respond to growing demand. Review the assumptions before choosing a route.'},
    {title:'Compare the two approaches',detail:'Prioritize speed or predictability. Choose a route to carry into the next step.',
      options:['Add an evening shift','Stagger existing shifts']},
    {title:'Run a pilot',detail:'Review waiting time, staff impact and cost after two weeks.'}]},
};

const text=s=>typeof s==='string'&&s.trim()&&s.length<=500;
const list=(a,min,max)=>Array.isArray(a)&&a.length>=min&&a.length<=max;
export function validate(id,data){
  const range=(key,min,max)=>{
    const value=data[key];
    if(!Number.isFinite(value)||value<min||value>max)throw new Error(key+' must be between '+min+' and '+max+'.');
  };
  const check=(ok,what)=>{if(!ok)throw new Error('Check '+what+'.');};
  check(Object.hasOwn(samples,id),'the lesson identifier');
  switch(id) {
    case 'calculator':range('price',0,10000);range('volume',0,1e7);check(Number.isInteger(data.volume),'whole monthly units');break;
    case 'scenario':range('visitors',0,1e6);range('price',0,500);range('conversion',0,100);check(Number.isInteger(data.visitors),'whole visitors');break;
    case 'choice':check(text(data.question)&&list(data.options,2,10)&&data.options.every(o=>text(o?.title)&&text(o.reason)),'question and option rationales');break;
    case 'stepper':check(text(data.text)&&data.text.isWellFormed()&&list(data.merges,1,32)&&data.merges.every(pair=>list(pair,2,2)&&pair.every(v=>typeof v==='string'&&v.length>0&&v.length<=64)),'text and merge pairs');break;
    case 'trajectory':range('outer',50,120);range('inner',1,49);range('pen',0,100);break;
    case 'waves':range('wavelength',20,160);range('probe',0,100);break;
    case 'space-model':range('tilt',-85,85);range('spin',0,100);break;
    case 'interactive-brief':check(list(data.steps,1,100)&&data.steps.every(s=>text(s?.title)&&typeof s.detail==='string'&&s.detail.length<=1000
      &&(s.options===undefined||list(s.options,2,6)&&s.options.every(text))),'briefing steps and optional choices');break;
  }
}
