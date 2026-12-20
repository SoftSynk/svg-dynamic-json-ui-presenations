import test from 'node:test';
import assert from 'node:assert/strict';
import {componentExample,validateComposition} from '../../frontend/interactive/components.mjs';
import {visualizeAliases,visualizeKinds,visualizeRows} from '../../frontend/interactive/visualize.mjs';

// The installed release lists eight dashboard components, five charts, and four separate widget guides.
test('Visualize 1.1.1 controls and widgets map to their interactive counterparts',()=>{
  const expected={
    controls:{'dash-block':'editable-block','dash-layout':'dashboard-layout','dash-metric':'metric-trends',
      'dash-table':'worklist','dash-date-range':'date-range','dash-filters':'filters',
      'labeled_select':'labeled-select','dash-tabs':'tabs'},
    charts:{'Plot.box':'box','Plot.funnel':'funnel','Plot.pie':'pie','Plot.sankey':'sankey','Plot.waterfall':'waterfall'},
    time:{'viz-calendar':'calendar','viz-waterfall':'request-waterfall','viz-flame-chart':'flame-chart','viz-stack-trace':'stack-trace'},
  };
  for(const [kind,pairs] of Object.entries(expected)){
    const rows=visualizeRows.filter(row=>row.kind===kind);
    assert.equal(rows.length,Object.keys(pairs).length);
    for(const [name,id] of Object.entries(pairs))assert.equal(rows.find(row=>row.names.includes(name))?.id,id,name);
  }
});

test('every mapped block is unique, searchable by every alias and valid in a composition',()=>{
  const seen=new Set();
  for(const {kind,id,names} of visualizeRows){
    assert.ok(Object.hasOwn(visualizeKinds,kind)&&names.length,id);
    assert.ok(!seen.has(id),id);
    seen.add(id);
    validateComposition({blocks:[componentExample(id)]});
    for(const term of ['visualize',...names])assert.ok(visualizeAliases(id).includes(term),term);
  }
  assert.equal(visualizeAliases('nothing-here'),'');
});
