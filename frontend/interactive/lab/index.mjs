import {el,div,button,choices,field,range,numeric,stat} from '../dom.mjs';
import {simulation} from './simulation.mjs';

const usd=n=>n.toLocaleString('en-US',{style:'currency',currency:'USD'});
const validIndex=(i,items)=>Number.isInteger(i)&&i>=0&&i<items.length;
function assumptions(data,saved,limits) {
  return Object.fromEntries(Object.entries(limits).map(([key,max])=>{
    const value=saved[key];
    return [key,Number.isFinite(value)&&value>=0&&value<=max?value:data[key]];
  }));
}
function calculator(root,{data},api) {
  const s=assumptions(data,api.state,{price:10000,volume:1e7});
  if(!Number.isInteger(s.volume))s.volume=data.volume;
  const result=div('card'),error=el('p',{role:'alert'});
  const inputs=Object.entries({price:'Unit cost · USD',volume:'Monthly units'}).map(([key,name])=>
    field(name,el('input',{type:'number',min:0,max:key==='price'?10000:1e7,step:key==='price'?'any':1,
      value:s[key],required:true,oninput:e=>{s[key]=e.target.valueAsNumber;draw(true);}})));
  function draw(save=false) {
    const bad=inputs.some(label=>!label.querySelector('input').validity.valid);
    result.replaceChildren(div('muted','Estimated monthly cost'),div('value',bad?'—':usd(s.price*s.volume)));
    error.textContent=bad?'Use a cost of $0–10,000 and a whole number of units up to 10 million.':'';
    api.summary(bad?'Monthly cost unavailable.':usd(s.price*s.volume)+' estimated monthly cost.');
    if(!bad&&save) api.save(s);
  }
  root.append(div('grid',inputs),result,error);draw();
}

function scenario(root,{data},api) {
  const limits={visitors:1e6,price:500,conversion:100};
  const increments={visitors:1,price:.01,conversion:.1};
  const state=assumptions(data,api.state,limits);
  if(!Number.isInteger(state.visitors))state.visitors=data.visitors;
  const baseline=data.visitors*data.price*data.conversion/100;
  const output=div('grid'),controls=div('stack');
  const drivers={visitors:'Visitors',price:'Price · USD',conversion:'Conversion · %'};
  function draw() {
    const current=state.visitors*state.price*state.conversion/100;
    output.replaceChildren(stat('Baseline',usd(baseline)),stat('Scenario',usd(current)),stat('Change',usd(current-baseline)));
    const impacts={visitors:(state.visitors-data.visitors)*data.price*data.conversion/100,
      price:state.visitors*(state.price-data.price)*data.conversion/100,
      conversion:state.visitors*state.price*(state.conversion-data.conversion)/100};
    const biggest=Object.keys(drivers).sort((a,b)=>Math.abs(impacts[b])-Math.abs(impacts[a]))[0];
    api.summary(!impacts[biggest]?'Baseline assumptions.':drivers[biggest]+' contributes the most ('+usd(impacts[biggest])+'). Changes applied in order of visitors, price and conversion.');
  }
  function fields() {
    controls.replaceChildren(...Object.entries(drivers).map(([key,name])=>{
      const step=increments[key];
      const index=state[key]/step;
      return range(name,0,limits[key],state[key],Math.abs(index-Math.round(index))<1e-8?step:'any',n=>{
        state[key]=n;draw();api.save(state);
      });
    }));
  }
  fields();draw();
  root.append(output,controls,button('Restore baseline',()=>{Object.assign(state,data);fields();draw();api.save(state);},{class:'lab-action'}));
}

function choice(root,{data},api) {
  const detail=div('card stack');
  function choose(index,save=true) {
    const option=data.options[index];
    const output=el('textarea',{readonly:true,hidden:true,'aria-label':'Follow-up for review'});
    const send=api.followUp&&button('Send follow-up for confirmation',async()=>{
      send.disabled=true;
      try{
        await api.followUp(output.value);
        api.summary('The request was passed to the host for confirmation.');
      }catch{api.summary('Follow-up unavailable or declined. You can copy the question instead.');}
      finally{send.disabled=false;}
    },{hidden:true});
    detail.replaceChildren(el('h3',{},option.title),el('p',{},option.reason),button('Prepare follow-up',()=>{
      output.hidden=false;
      output.value=data.question+'\nMy choice is “'+option.title+'”. What are the next steps?';
      output.focus();output.select();api.summary('Copy this question to continue in chat. Nothing has been sent.');
      if(send)send.hidden=false;
    }),output,send);
    api.summary('Selected '+option.title);
    if(save) api.save({index});
  }
  const selected=validIndex(api.state.index,data.options)?api.state.index:-1;
  root.append(el('h2',{},data.question),choices('Your answer',data.options.map(o=>o.title),selected,i=>choose(i)),detail);
  if(selected>=0) choose(selected,false);
  else detail.append('Choose an option to read its rationale.');
}

function lesson(root,{id,data},api) {
  const tokenizer=id==='stepper';
  const total=tokenizer?data.merges.length+1:data.steps.length;
  let step=Number.isInteger(api.state.step)&&api.state.step>=0&&api.state.step<total?api.state.step:0;
  const saved=api.state.answers;
  const answers=tokenizer||!saved||typeof saved!=='object'?{}:Object.fromEntries(
    data.steps.flatMap((item,i)=>item.options&&validIndex(saved[i],item.options)?[[i,saved[i]]]:[]));
  const content=div('stack'),number=div('muted lab-progress');
  const prev=button('Previous',()=>go(step-1)),next=button('Next',()=>go(step+1));
  function go(index) {
    if(index<0||index>=total)return;
    step=index;draw();api.save({step,answers});
  }
  function draw() {
    prev.disabled=step===0;next.disabled=step===total-1;
    number.style.setProperty('--progress',100*(step+1)/total+'%');
    number.textContent='Step '+(step+1)+' of '+total;
    content.replaceChildren();
    if(tokenizer) {
      let parts=Array.from(data.text);
      for(const [left,right] of data.merges.slice(0,step)) {
        const tokens=[];
        for(let i=0;i<parts.length;i++){
          if(parts[i]===left&&parts[i+1]===right){tokens.push(left+right);i++;}
          else tokens.push(parts[i]);
        }
        parts=tokens;
      }
      content.append(el('h2',{},data.text),
        el('p',{},step?'Merge '+data.merges[step-1].join(' + '):'Begin with Unicode characters.'),
        div('controls',parts.map(part=>div('card token',el('strong',{},part),div('muted',Array.from(new TextEncoder().encode(part)).join(' '))))),
        div('muted','UTF-8 bytes below each group. This teaching vocabulary illustrates pair merges.'));
      api.summary(parts.length+' groups · '+parts.join(''));
    } else {
      const item=data.steps[step];
      content.append(div('card stack',el('h2',{},item.title),el('p',{},item.detail)));
      const report=()=>api.summary(['Step '+(step+1)+' of '+total+' · '+item.title,
        ...Object.entries(answers).filter(([i])=>Number(i)<=step)
          .map(([i,v])=>data.steps[i].options[v])].join(' · '));
      if(item.options) content.append(choices('Compare options',item.options,answers[step],i=>{
        answers[step]=i;api.save({step,answers});report();
      }));
      report();
    }
  }
  root.append(number,content,div('between',prev,next));draw();
}
export function mount(root,doc,api) {
  return ({calculator,scenario,choice,stepper:lesson,'interactive-brief':lesson}[doc.id]||simulation)(root,doc,api);
}
