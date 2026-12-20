import {limits} from '../components.mjs';
import {button,div,el,field} from '../dom.mjs';

const spans=[4,6,8,10,12];
const defaultSpan=6;
const validTitle=value=>typeof value==='string'&&value.length<=limits.title&&value.trim();

/** Arrange already built, titled composition panes and keep their editable view by child ID. */
export function dashboard({block,panes,saved,save,announce}) {
  const grid=div('composition-dashboard');
  const cards=new Map(block.children.map(({id,title},i)=>{
    const pane=panes[i];
    const view=saved?.cards&&Object.hasOwn(saved.cards,id)?saved.cards[id]:null;
    return [id,{pane,title,heading:pane.querySelector(':scope > .composition-title'),
      label:validTitle(view?.title)||title,span:spans.includes(view?.span)?view.span:defaultSpan}];
  }));
  const knownOrder=Array.isArray(saved?.order)?saved.order.filter(id=>cards.has(id)):[];
  const order=[...new Set([...knownOrder,...cards.keys()])];

  function commit(message) {
    const overrides=[];
    for(const [id,{label,title,span}] of cards) {
      if(label!==title||span!==defaultSpan)overrides.push([id,{
        ...(span!==defaultSpan&&{span}),...(label!==title&&{title:label}),
      }]);
    }
    save({order:[...order],cards:Object.fromEntries(overrides)});
    if(message)announce(message);
  }

  function updateOrder() {
    order.forEach((id,index)=>{
      const {earlier,later}=cards.get(id);
      earlier.setAttribute('aria-disabled',String(index===0));
      later.setAttribute('aria-disabled',String(index===order.length-1));
    });
  }

  for(const id of order) {
    const card=cards.get(id);
    const {pane,heading,title}=card;
    pane.classList.add('composition-dashboard-card');
    const position=()=>order.indexOf(id);
    function move(direction) {
      const from=position(),to=from+direction;
      if(to<0||to>=order.length)return;
      const neighbor=cards.get(order[to]).pane;
      // Move the neighbor so the active pane and its focused control stay in place.
      grid.insertBefore(neighbor,direction>0?pane:pane.nextElementSibling);
      [order[from],order[to]]=[order[to],order[from]];
      updateOrder();
      commit(card.label+' · position '+(to+1)+' of '+order.length);
    }
    card.earlier=button('←',()=>move(-1));
    card.later=button('→',()=>move(1));
    const resize=button('',()=>{
      card.span=spans[(spans.indexOf(card.span)+1)%spans.length];
      updateCard();
      commit(card.label+' · '+card.span+' of 12 columns');
    });
    const edit=el('summary',{},'Edit card');
    const input=el('input',{maxlength:limits.title,value:card.label,oninput:()=>{
      const label=validTitle(input.value)||title;
      if(label===card.label)return;
      card.label=label;
      updateCard();
      commit();
    },onchange:()=>{
      input.value=card.label;
      announce(card.label+' · heading updated');
    }});
    function updateCard() {
      heading.textContent=card.label;
      edit.setAttribute('aria-label','Edit card '+card.label);
      card.earlier.setAttribute('aria-label','Move '+card.label+' earlier');
      card.later.setAttribute('aria-label','Move '+card.label+' later');
      resize.setAttribute('aria-label','Resize '+card.label+' · '+card.span+'/12 columns');
      resize.textContent=card.span+'/12';
      pane.style.setProperty('--dashboard-span',card.span);
    }
    pane.append(el('details',{class:'composition-dashboard-edit'},edit,
      div('controls composition-dashboard-controls',card.earlier,card.later,resize),field('Heading',input)));
    updateCard();
    grid.append(pane);
  }
  updateOrder();
  return grid;
}
