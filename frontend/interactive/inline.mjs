// A small native fragment provides a portable, inspectable first example.
// Keep its program as literal text so imports can compare every byte across builds.
export const volumeProgram=`<div data-controls><button type="button">7 days</button> <button type="button">30 days</button></div>
<output aria-live="polite"></output>
<script>
(() => {
  const root = document.getElementById("viz-request-volume");
  const rows = JSON.parse(root.querySelector('script[type="application/json"]').textContent).rows;
  const buttons = root.querySelectorAll("button");
  const output = root.querySelector("output");
  const ordered = rows.slice().sort((a,b) => a.date.localeCompare(b.date));
  const periods = [7,30];
  function show(days, save) {
    const n = days === 30 ? 30 : 7;
    const range = ordered.slice(-n);
    buttons.forEach((button,i) => {
      const counts = ordered.slice(-periods[i]);
      button.disabled = counts.length !== periods[i] ||
        Date.parse(counts.at(-1).date) - Date.parse(counts[0].date) !== (periods[i]-1)*86400000;
      button.setAttribute("aria-pressed", String(n === periods[i]));
    });
    if (buttons[periods.indexOf(n)].disabled) { output.textContent = "Incomplete dates"; return; }
    const total = range.reduce((sum,row) => sum + row.requests, 0);
    output.textContent = total.toLocaleString("en-US") + " requests · " + range[0].date + " – " + range.at(-1).date;
    if (save) {
      try {
        Promise.resolve(window.openai?.setWidgetState?.({
          modelContent: {days:n,total}, privateContent: {version:1,days:n}
        })).catch(() => {});
      } catch {}
    }
  }
  function restore(state) {
    show(state?.privateContent?.version === 1 ? state.privateContent.days : 7, false);
  }
  restore(window.openai?.widgetState);
  window.addEventListener("openai:set_globals", event => {
    if (event.detail?.globals && "widgetState" in event.detail.globals) restore(event.detail.globals.widgetState);
  });
  buttons.forEach((button,i) => button.addEventListener("click", () => show(periods[i], true)));
})();
</script>`;

export const inlineMark='<!--visual-studio-inline-v1-->';
