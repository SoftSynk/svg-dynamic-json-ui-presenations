const gap = 7;
const opposite = {top:'bottom',bottom:'top',left:'right',right:'left'};

/** Choose a side with room for the tip, then keep the whole tip inside the window. */
function place(trigger,tip,preferred) {
  const box = trigger.getBoundingClientRect();
  const {clientWidth:width,clientHeight:height} = document.documentElement;
  const {offsetWidth:across,offsetHeight:down} = tip;
  const room = {top:box.top-down,bottom:height-box.bottom-down,left:box.left-across,right:width-box.right-across};
  const side = [preferred,opposite[preferred],'top','bottom'].find(name=>room[name] >= gap*2)
    ?? (room.top > room.bottom ? 'top' : 'bottom');
  const left = side === 'left' ? box.left-across-gap : side === 'right' ? box.right+gap : box.left+(box.width-across)/2;
  const top = side === 'top' ? box.top-down-gap : side === 'bottom' ? box.bottom+gap : box.top+(box.height-down)/2;
  const inside = (value,size,limit) => Math.max(gap,Math.min(value,limit-size-gap)) + 'px';
  tip.style.left = inside(left,across,width);
  tip.style.top = inside(top,down,height);
}

/**
 * Show `tip` for hover, focus and tap. `wrapper` holds both nodes, so the pointer can move onto the tip.
 * The tip is a manual popover: the top layer keeps it clear of clipping and size containers.
 */
export function tooltip(wrapper,trigger,tip,{placement='top',signal}) {
  const isOpen = () => tip.matches(':popover-open');
  const hide = () => {if (isOpen()) tip.hidePopover();};
  const show = () => {
    if (!isOpen()) tip.showPopover();
    place(trigger,tip,placement);
  };
  const on = (target,type,action,options) => target.addEventListener(type,action,{signal,...options});

  on(trigger,'focus',show);
  on(trigger,'click',show);
  on(trigger,'blur',()=>{if (!wrapper.matches(':hover')) hide();});
  // Touch also reports enter and leave around each tap. The click handles it instead.
  on(wrapper,'pointerenter',event=>{if (event.pointerType !== 'touch') show();});
  on(wrapper,'pointerleave',event=>{if (event.pointerType !== 'touch' && !trigger.matches(':focus-visible')) hide();});
  // Safari does not focus a tapped button, so blur cannot report a tap elsewhere.
  on(window,'pointerdown',event=>{if (!event.composedPath().includes(wrapper)) hide();},{capture:true});
  on(window,'keydown',event=>{if (event.key === 'Escape') hide();},{capture:true});
  for (const type of ['scroll','resize']) on(window,type,()=>{
    if (!isOpen()) return;
    const {top,bottom} = trigger.getBoundingClientRect();
    if (bottom < 0 || top > document.documentElement.clientHeight) hide();
    else place(trigger,tip,placement);
  },{capture:true,passive:true});
}
