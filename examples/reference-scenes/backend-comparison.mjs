import { card, centered, line, rect, scene, text } from './scene-layout.mjs';

const red = '#ef4444';
const green = '#17a34a';
const cardTop = 37;
const cardHeight = 780;
const cardWidth = 722;

const dependencyNodes = {
  upperLeft: [183, 218.5],
  upperCenter: [398, 197],
  upperRight: [613, 218.5],
  middleLeft: [183, 433.5],
  middleRight: [591.5, 390.5],
  lowerLeft: [183, 627],
  lowerCenter: [398, 670],
  lowerRight: [613, 627],
};

const dependencies = [
  ['upperLeft', 'upperRight'],
  ['upperLeft', 'middleRight'],
  ['upperLeft', 'lowerLeft'],
  ['middleLeft', 'upperRight'],
  ['middleLeft', 'middleRight'],
  ['middleLeft', 'lowerRight'],
  ['lowerLeft', 'upperRight'],
  ['lowerLeft', 'middleRight'],
  ['upperCenter', 'lowerCenter'],
  ['upperCenter', 'lowerRight'],
  ['lowerCenter', 'upperRight'],
];

const moduleTop = 162.7;
const moduleWidth = 180.6;
const moduleHeight = 391.3;
const foundationLeft = 832.05;
const foundationTop = 614.15;
const foundationWidth = 627.8;
const foundationHeight = 107.5;
const modules = [
  ['Users', 98],
  ['Orders', 116],
  ['Billing', 104],
];

const diagram = [
  card(37, cardTop, cardWidth, cardHeight),
  card(785, cardTop, cardWidth, cardHeight),
  text(54, 89, 'Unstructured backend', 29, { weight: 575, textLength: 323 }),
  text(802, 89, 'Apiato backend', 29, { weight: 575, textLength: 223 }),
  ...Object.values(dependencyNodes).map(([x, y]) =>
    rect(x - 51.6, y - 43, 103.2, 86, {
      radius: 17.2, fill: '#ffe1e0', stroke: red, strokeWidth: 4.3,
    })),
  ...dependencies.map(([from, to]) =>
    line(...dependencyNodes[from], ...dependencyNodes[to], '#f34746', 5.375, { strokeOpacity: 0.65 })),
  ...modules.flatMap(([name, textLength], index) => {
    const x = foundationLeft + 223.6 * index;
    const cx = x + moduleWidth / 2;
    return [
      line(cx, moduleTop + moduleHeight, cx, foundationTop, green, 6.45),
      rect(x, moduleTop, moduleWidth, moduleHeight, {
        radius: 25.8, fill: '#eff8f2', stroke: green, strokeWidth: 4.3,
      }),
      centered(cx, 227, name, 33.4, { weight: 450, textLength }),
      ...[270.2, 360.5, 450.8].map(y => rect(cx - 55.9, y, 111.8, 51.6, {
        radius: 12.9, fill: '#c5e5cc', stroke: green, strokeWidth: 2.87,
      })),
    ];
  }),
  rect(foundationLeft, foundationTop, foundationWidth, foundationHeight, {
    radius: 21.5, fill: '#e8eaee', stroke: '#64758b', strokeWidth: 4.3,
  }),
  centered(foundationLeft + foundationWidth / 2, 683, 'Shared infrastructure', 42, { weight: 475, textLength: 447 }),
  text(53, 792, 'Mixed responsibilities and tangled dependencies', 26.5, { fill: '#5e6264', textLength: 628.5 }),
  text(802, 792, 'Organized modules with clear responsibilities', 26.5, { fill: '#5e6264', textLength: 583 }),
];

export default scene('backend-02', 'Unstructured backend and Apiato backend', 1554, 856, diagram, {
  description: 'The unstructured backend shows eight nodes with interwoven connections. The Apiato backend shows separate Users, Orders, and Billing modules connected to shared infrastructure.',
});
