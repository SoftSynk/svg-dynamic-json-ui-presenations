import {el,div,button,range,numeric} from '../dom.mjs';

const tau=2*Math.PI, {cos,sin}=Math;
// Mid-tone series colors hold at least 3:1 against the light and the dark stage.
const [blue,teal,ochre]=['#4b78ee','#12907f','#bf7a1e'];
const rgb=color=>[1,3,5].map(i=>parseInt(color.slice(i,i+2),16)/255);
function spirograph(canvas,state) {
  const ctx=canvas.getContext('2d');
  let previous,curve;
  return time=>{
    const r=state.inner,d=state.outer-r;
    ctx.clearRect(0,0,800,440);
    const scale=196/(d+state.pen);
    const point=t=>[400+scale*(d*cos(t)+state.pen*cos(d*t/r)),220+scale*(d*sin(t)-state.pen*sin(d*t/r))];
    const key=[state.outer,state.inner,state.pen].join('/');
    if(key!==previous) {
      const gcd=(a,b)=>b?gcd(b,a%b):a;
      const turns=Number.isInteger(d)&&Number.isInteger(r)?r/gcd(d,r):10;
      curve=new Path2D();
      curve.moveTo(...point(0));
      for(let n=1;n<=3600;n++)curve.lineTo(...point(tau*turns*n/3600));
      previous=key;
    }
    ctx.lineWidth=1.4;ctx.lineJoin=ctx.lineCap='round';
    ctx.strokeStyle=blue;ctx.stroke(curve);
    const t=time*.001;
    ctx.strokeStyle=teal;ctx.lineWidth=3.5;ctx.beginPath();
    ctx.moveTo(400+scale*d*cos(t),220+scale*d*sin(t));ctx.lineTo(...point(t));ctx.stroke();
    ctx.fillStyle=ochre;ctx.beginPath();ctx.arc(...point(t),7,0,tau);ctx.fill();
  };
}

function waves(canvas,state,api) {
  const ctx=canvas.getContext('2d');
  function draw() {
    const a=x=>sin(tau*x/state.wavelength),b=x=>cos(tau*(800-x)/state.wavelength);
    ctx.clearRect(0,0,800,440);
    const probe=state.probe*8;
    ctx.lineWidth=1.5;ctx.strokeStyle='rgb(128 128 128 / 35%)';
    for(const y of [75,205,335]){ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(800,y);ctx.stroke();}
    ctx.beginPath();ctx.moveTo(probe,0);ctx.lineTo(probe,440);ctx.strokeStyle='#858585';ctx.stroke();
    [a,b,x=>a(x)+b(x)].forEach((fn,i)=>{
      const y=75+130*i;
      ctx.strokeStyle=[blue,teal,ochre][i];
      ctx.lineWidth=3;
      ctx.beginPath();
      for(let x=0;x<=800;x++)ctx.lineTo(x,y-37*fn(x));
      ctx.stroke();ctx.fillStyle=ctx.strokeStyle;ctx.beginPath();ctx.arc(probe,y-37*fn(probe),8,0,tau);ctx.fill();
    });
    api.summary('Probe at '+state.probe+'% · A '+numeric(a(probe))+' · B '+numeric(b(probe))+' · Sum '+numeric(a(probe)+b(probe)));
  }
  const slider=range('Probe position %',0,100,state.probe,Number.isInteger(state.probe)?1:'any',value=>{state.probe=value;draw();api.save(state);});
  const move=e=>{
    const box=canvas.getBoundingClientRect();
    const input=slider.querySelector('input');
    input.value=Math.round(100*(e.clientX-box.left)/box.width);
    input.dispatchEvent(new Event('input'));
  };
  canvas.style.touchAction='none';
  canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);move(e);};
  canvas.onpointermove=e=>{if(canvas.hasPointerCapture(e.pointerId))move(e);};
  return {draw,slider};
}

function gyroFallback(canvas,state) {
  const ctx=canvas.getContext('2d');
  return time=>{
    ctx.clearRect(0,0,800,440);ctx.save();ctx.translate(400,220);ctx.rotate(state.tilt*tau/360);
    ctx.lineWidth=9;
    for(const [rx,ry,color] of [[190,190,blue],[96,165,teal],[140,44,ochre]]){
      ctx.strokeStyle=color;ctx.beginPath();ctx.ellipse(0,0,rx,ry,0,0,tau);ctx.stroke();
    }
    ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(140*cos(time*state.spin*.0001),44*sin(time*state.spin*.0001));ctx.stroke();
    ctx.restore();ctx.font='22px system-ui, sans-serif';ctx.fillStyle='#858585';
    ctx.fillText('Outer ring',40,65);ctx.fillText('Rotor',630,225);ctx.fillText('Gimbal',530,400);
  };
}

// Orthogonal rings in 3D. The rotor's radial tick makes spin visible.
function gyro(canvas,state,api) {
  let gl;
  try {gl=canvas.getContext('webgl');}
  catch {return null;}
  if(!gl)return null;
  const program=gl.createProgram();
  function shader(type,source) {
    const shader=gl.createShader(type);
    gl.shaderSource(shader,source);gl.compileShader(shader);gl.attachShader(program,shader);gl.deleteShader(shader);
  }
  shader(gl.VERTEX_SHADER,'attribute vec3 p;void main(){gl_Position=vec4(p.x*0.55,p.y,p.z,1.+p.z*.17);}');
  shader(gl.FRAGMENT_SHADER,'precision mediump float;uniform vec3 ink;void main(){gl_FragColor=vec4(ink,1.);}');
  gl.linkProgram(program);gl.useProgram(program);gl.enable(gl.DEPTH_TEST);
  const location=gl.getAttribLocation(program,'p'),color=gl.getUniformLocation(program,'ink');
  const buffer=gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.enableVertexAttribArray(location);gl.vertexAttribPointer(location,3,gl.FLOAT,false,0,0);
  api.signal.addEventListener('abort',()=>{gl.deleteBuffer(buffer);gl.deleteProgram(program);},{once:true});
  return time=>{
    gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    const tilt=state.tilt*tau/360,angle=state.spin*time*.0001;
    function ring(radius,pitch,ink,tick=false) {
      const points=[];
      for(let i=0;i<=128;i++) for(const edge of [-1,1]){
        const t=i*tau/128+angle;
        const r=tick?radius*i/128:radius+.026*edge;
        const x=r*cos(tick?angle:t),v=r*sin(tick?angle:t)+(tick ? .02*edge : 0);
        const y=v*cos(pitch),z=v*sin(pitch);
        points.push(x*cos(tilt)-y*sin(tilt),x*sin(tilt)+y*cos(tilt),z);
      }
      gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(points),gl.DYNAMIC_DRAW);
      gl.uniform3fv(color,rgb(ink));gl.drawArrays(gl.TRIANGLE_STRIP,0,points.length/3);
    }
    ring(.88,.3,blue);ring(.74,-.78,teal);
    ring(.59,1.18,ochre);ring(.59,1.18,ochre,true);
  };
}

export function simulation(root,{id,data},api) {
  const wave=id==='waves',space=id==='space-model';
  const params=wave?[['wavelength','Wavelength',20,160],['probe','Probe position %',0,100]]:
    space?[['tilt','Tilt · degrees',-85,85],['spin','Spin %',0,100]]:
    [['outer','Outer radius',50,120],['inner','Rolling radius',1,49],['pen','Pen offset',0,100]];
  const state=Object.fromEntries(params.map(([key,,min,max])=>{
    const value=api.state[key];
    return [key,Number.isFinite(value)&&value>=min&&value<=max?value:data[key]];
  }));
  if(typeof api.state.paused==='boolean')state.paused=api.state.paused;
  const caption=wave?'Top to bottom · Source A, source B, combined amplitude':space?
    'Outer ring · Inner gimbal · Rotor with radial tick':'Hypotrochoid · A pen carried by a rolling circle';
  const canvas=el('canvas',{width:800,height:440,role:'img','aria-label':caption});
  const projection=space?gyro(canvas,state,api):null;
  const fallback=space&&!projection;
  const probe=wave?waves(canvas,state,api):null;
  const draw=probe?.draw||projection||(space?gyroFallback:spirograph)(canvas,state);
  const motion=matchMedia('(prefers-reduced-motion: reduce)');
  let playing=!wave&&!motion.matches&&!fallback&&!state.paused;
  let elapsed=0,last=0,frame;
  function report() {
    if(space)api.summary((fallback?'2D fallback':'3D rings')+' · Tilt '+numeric(state.tilt)+' degrees · Spin '+numeric(state.spin)+'%');
    else if(!wave)api.summary('Outer radius '+numeric(state.outer)+' · Rolling radius '+numeric(state.inner)+
      ' · Pen offset '+numeric(state.pen)+(playing?' · Playing':' · Still view'));
  }
  function tick(now) {
    if(api.signal.aborted||!playing)return;
    // Hold the animation while a closed section or another view hides it.
    if(canvas.clientWidth){
      if(last)elapsed+=Math.min(50,now-last);
      last=now;draw(elapsed);
    }else last=0;
    frame=requestAnimationFrame(tick);
  }
  function toggle(next) {
    playing=next;pause.textContent=playing?'Pause':'Play';last=0;
    if(playing)frame=requestAnimationFrame(tick);else cancelAnimationFrame(frame);
    report();
  }
  const pause=button(playing?'Pause':'Play',()=>{
    toggle(!playing);
    state.paused=!playing;api.save(state);
  });
  function preference(event){if(event.matches&&playing)toggle(false);}
  if(!wave)motion.addEventListener('change',preference);
  const visibleParams=wave?params.slice(0,1):params;
  root.append(div('sim-stage',canvas),div('muted',(fallback?'2D fallback · ':'')+caption),
    div('grid',visibleParams.map(([key,label,min,max])=>range(label,min,max,state[key],Number.isInteger(state[key])?1:'any',v=>{
      state[key]=v;draw(elapsed);report();api.save(state);
    })),probe?.slider));
  if(!wave)root.append(div('controls',pause,button('Restart',()=>{elapsed=0;last=0;draw(0);})));
  draw(0);report();
  if(playing)frame=requestAnimationFrame(tick);
  return ()=>{
    cancelAnimationFrame(frame);
    if(!wave)motion.removeEventListener('change',preference);
  };
}
