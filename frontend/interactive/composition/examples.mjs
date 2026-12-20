export const samples = {
  composition: {
    blocks: [
      {id: 'summary', type: 'text', data: {text: 'Week ending 10 July · Search API · Illustrative data'}},
      {id: 'key-metrics', type: 'grid', children: [
        {id: 'requests', type: 'metric', data: {label: 'Requests', value: '112,400', context: 'Up 8,200 from last week'}},
        {id: 'success', type: 'metric', data: {label: 'Successful requests', value: '99.94%', context: 'Above the 99.9% target'}},
        {id: 'latency', type: 'metric', data: {label: 'p95 latency', value: '248 ms', context: 'Down 15 ms from last week'}},
      ]},
      {id: 'health', type: 'callout', data: {
        tone: 'success', text: 'The API met both service targets this week. Keep the 300 ms latency target while adding the next tenant.',
      }},
      {id: 'trends', type: 'metric-trends', title: 'Six-week service history', data: {
        labels: ['5 Jun', '12 Jun', '19 Jun', '26 Jun', '3 Jul', '10 Jul'],
        metrics: [
          {label: 'Requests', unit: '', values: [81400, 87600, 90900, 98100, 104200, 112400]},
          {label: 'Success rate', unit: '%', values: [99.73, 99.79, 99.88, 99.9, 99.83, 99.94]},
          {label: 'p95 latency', unit: ' ms', values: [310, 292, 282, null, 263, 248]},
        ],
      }},
      {id: 'handoff', type: 'disclosure', title: 'Follow-up at the next review', children: [
        {id: 'owners', type: 'table', data: {
          caption: 'Actions for the week of 13 July',
          columns: ['Owner', 'Action', 'Due'],
          rows: [
            ['Platform', 'Backfill the missing p95 measurement from 26 June', '14 Jul'],
            ['Search', 'Run a load test with the new tenant’s request mix', '16 Jul'],
          ],
        }},
      ]},
    ],
  },
  'product-review': {
    blocks: [
      {id: 'decision', type: 'text', data: {
        text: 'Choose how to introduce a USD 48 field-reporting plan. Compare two illustrative forecasts for the first 30 days.',
      }},
      {id: 'assumptions', type: 'table', data: {
        caption: 'Starting assumptions',
        columns: ['Option', 'Visitors', 'Conversion', 'Revenue'],
        rows: [['Targeted pilot', '4,000', '4.5%', '$8,640'], ['Broad launch', '10,000', '2.4%', '$11,520']],
      }},
      {id: 'options', type: 'switcher', title: 'Test the launch options', children: [
        {id: 'pilot', type: 'stack', title: 'Targeted pilot', children: [
          {id: 'pilot-note', type: 'text', data: {text: 'Invite existing teams first. Estimate revenue if the invitation reaches fewer teams than planned.'}},
          {id: 'pilot-model', type: 'scenario', data: {visitors: 4000, conversion: 4.5, price: 48}},
        ]},
        {id: 'launch', type: 'stack', title: 'Broad launch', children: [
          {id: 'launch-note', type: 'text', data: {text: 'Promote the plan to all eligible visitors. Set conversion to 1.8% to match the pilot forecast.'}},
          {id: 'launch-model', type: 'scenario', data: {visitors: 10000, conversion: 2.4, price: 48}},
        ]},
      ]},
      {id: 'recommendation', type: 'callout', data: {
        text: 'Start with the targeted pilot while support capacity is limited. Revisit the broader launch after measuring conversion and support requests from the pilot.',
      }},
    ],
  },
  'learning-guide': {
    blocks: [
      {id: 'concept', type: 'text', data: {
        text: 'When two waves overlap, add their displacements at every point. They can reinforce or partly cancel each other.',
      }},
      {id: 'experiment', type: 'panel', title: 'Measure where they overlap', children: [
        {id: 'instructions', type: 'checklist', data: {label: 'Try these measurements', items: [
          {label: 'Move the probe with the arrow keys and read the three amplitudes.'},
          {label: 'Find a point where both displacements are positive, then a point where they have opposite signs.'},
          {label: 'Change the wavelength and locate both points again.'},
        ]}},
        {id: 'wave-model', type: 'waves', title: 'Wave probe', data: {wavelength: 100, probe: 14}},
      ]},
      {id: 'self-check', type: 'disclosure', title: 'Check your prediction', children: [
        {id: 'prediction', type: 'callout', data: {
          tone: 'success', text: 'If A is +0.7 and B is −0.5 at the probe, the combined displacement is +0.2.',
        }},
        {id: 'meaning', type: 'text', data: {text: 'Equal magnitudes with opposite signs give zero displacement at that point.'}},
      ]},
    ],
  },
};
