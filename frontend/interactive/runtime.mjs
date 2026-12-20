/** Runs inside the opaque presentation frame. Only build-time modules can render. */
export function start(mount,validate) {
  const root = document.getElementById('content');
  const output = document.getElementById('summary');
  const standalone = document.getElementById('snapshot');
  let controller = new AbortController();
  let port;
  const send = (type, value) => port?.postMessage({type,value});
  const fail = error => {
    output.setAttribute('role','alert');
    output.textContent = String(error?.message || error).slice(0,500);
    send('error',output.textContent);
  };
  window.addEventListener('error',event => {
    // Browsers report a deferred resize measurement as an error event. Nothing has failed.
    if (!event.error && /^ResizeObserver loop/.test(event.message)) return;
    fail(event.error || event.message);
  });
  window.addEventListener('unhandledrejection',event => fail(event.reason));

  async function display({doc,theme,state,hideTitle}) {
    if (theme === 'dark' || theme === 'light') document.documentElement.style.colorScheme=theme;
    validate(doc.id,doc.data);
    const title = document.getElementById('title');
    title.textContent = doc.title;
    title.hidden = hideTitle === true;
    const attempt = async view => {
      const {signal} = controller;
      const dispose = await mount(root,doc,{
        signal,
        state:view,
        summary(text) { if (!signal.aborted) output.textContent = text; },
        save(next) {
          if (!signal.aborted && new TextEncoder().encode(JSON.stringify(next)).length < 16384) send('state',next);
        },
      });
      if (typeof dispose !== 'function') return;
      if (signal.aborted) dispose();
      else signal.addEventListener('abort',dispose,{once:true});
    };
    try { await attempt(state || {}); }
    catch(error) {
      if(!Object.keys(state || {}).length)throw error;
      // Release whatever the failed view registered before starting from the defaults.
      controller.abort();
      controller=new AbortController();
      root.replaceChildren();
      await attempt({});
      send('state',{});
    }
    send('ready');
    if (port) {
      let last;
      const observer=new ResizeObserver(()=>{
        const height=Math.ceil(document.querySelector('main').getBoundingClientRect().height);
        if (height!==last) send('height',height);
        last=height;
      });
      observer.observe(document.querySelector('main'));
      controller.signal.addEventListener('abort',()=>observer.disconnect(),{once:true});
    }
  }
  window.addEventListener('pagehide',event=>{
    // Safari and Firefox can restore this page from memory with its listeners intact.
    if (event.persisted) return;
    controller.abort();
    port?.close();
  });
  if (standalone) {
    display(JSON.parse(standalone.textContent)).catch(fail);
    return;
  }
  function initialize(event) {
    if (event.source!==parent || event.origin!==new URL(location.href).origin ||
        event.data!=='studio:connect' || !event.ports[0]) return;
    window.removeEventListener('message',initialize);
    port=event.ports[0];
    port.onmessage=e=>{
      port.onmessage=null;
      display(e.data).catch(fail);
    };
    send('connected');
  }
  window.addEventListener('message',initialize);
}
