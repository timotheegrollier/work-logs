import { expect, test } from 'vitest';
import { connector, edgeRoutings } from './drawio-path';
import type { DrawioEdge, DrawioNode, DrawioPage } from './drawio';

const start: DrawioNode = { id: 'a', x: -40, y: 0, width: 80, height: 40, label: '', style: { shape: 'rhombus' } };
const end: DrawioNode = { ...start, id: 'b', x: 160, style: { shape: 'ellipse' } };
const nodes = new Map([['a', start], ['b', end]]);
const edge: DrawioEdge = { id: 'link', source: 'a', target: 'b', label: 'Oui', points: [], style: {} };

test('les flèches rejoignent le contour des formes et le texte suit la liaison', () => {
  expect(connector(edge, nodes)).toEqual({ d: 'M40 20 L160 20', label: { x: 100, y: 20 } });
  expect(connector({ ...edge, position: -.5, distance: 5, offset: { x: 1, y: -2 } }, nodes)?.label).toEqual({ x: 71, y: 13 });
  expect(connector({ ...edge, style: { exitX: '.5', exitY: '0' }, points: [{ x: 0, y: -30 }, { x: 200, y: -30 }] }, nodes)?.d)
    .toBe('M0 0 L0 -30 L200 -30 L200 0');
});

test('un trajet orthogonal contourne une forme entre la source et la cible', () => {
  const left: DrawioNode = { id: 'a', x: 0, y: 100, width: 100, height: 50, label: '', style: {} };
  const right: DrawioNode = { ...left, id: 'b', x: 300 };
  const between: DrawioNode = { ...left, id: 'c', x: 150 };
  const straight: DrawioEdge = { ...edge, source: 'a', target: 'b', points: [], style: { edgeStyle: 'orthogonalEdgeStyle' } };
  const routed = connector(straight, new Map([['a', left], ['b', right], ['c', between]]));
  expect(routed?.d).toBe('M50 100 L50 80 L350 80 L350 100');
  // Sans obstacle, le coude simple reste choisi.
  expect(connector(straight, new Map([['a', left], ['b', right]]))?.d).toBe('M100 125 L300 125');
});

test('les liaisons parallèles se décalent, les points imposés non', () => {
  expect(connector(edge, nodes, { offset: -8 })?.d).toBe('M40 20 L100 12 L160 20');
  expect(connector(edge, nodes, { offset: 8 })?.d).toBe('M40 20 L100 28 L160 20');
  const imposed: DrawioEdge = { ...edge, points: [{ x: 0, y: -30 }, { x: 200, y: -30 }], style: { exitX: '.5', exitY: '0' } };
  expect(connector(imposed, nodes, { offset: 16 })?.d).toBe('M0 0 L0 -30 L200 -30 L200 0');
});

test('répartitions : départs en éventail le long de la face, voies parallèles signées', () => {
  const a: DrawioNode = { id: 'a', x: 0, y: 0, width: 100, height: 50, label: '', style: {} };
  const b: DrawioNode = { ...a, id: 'b', x: 300, y: -100 };
  const c: DrawioNode = { ...a, id: 'c', x: 300, y: 100 };
  const e1: DrawioEdge = { id: 'e1', source: 'a', target: 'b', label: '', points: [], style: {} };
  const e2: DrawioEdge = { id: 'e2', source: 'a', target: 'c', label: '', points: [], style: {} };
  const e3: DrawioEdge = { id: 'e3', source: 'a', target: 'b', label: '', points: [], style: {} };
  const page: DrawioPage = { nodes: [a, b, c], edges: [e1, e2, e3] };
  const routings = edgeRoutings(page);
  expect(routings.get('e1')?.exit?.x).toBe(100);
  expect(routings.get('e1')?.exit?.y).toBeCloseTo(16);
  expect(routings.get('e2')?.exit?.y).toBeCloseTo(34);
  expect(routings.get('e1')?.offset).toBe(-8);
  expect(routings.get('e3')?.offset).toBe(8);
  expect(connector(e1, new Map(page.nodes.map((n) => [n.id, n])), routings.get('e1'))?.d.startsWith('M100 16')).toBe(true);
});

test('les points libres, coudes, boucles et extrémités manquantes ne modifient pas les autres liens', () => {
  const free = { ...edge, target: undefined, end: { x: 100, y: 120 }, style: { edgeStyle: 'orthogonalEdgeStyle' } };
  expect(connector(free, nodes)?.d).toBe('M40 20 L50 20 L50 120 L100 120');
  expect(connector({ ...edge, target: 'a' }, nodes)?.d).toBe('M40 20 L64 20 L64 -24 L0 -24 L0 0');
  expect(connector(edge, new Map())).toBeNull();
});
