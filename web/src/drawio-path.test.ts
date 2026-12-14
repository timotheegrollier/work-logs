import { expect, test } from 'vitest';
import { connector } from './drawio-path';
import type { DrawioEdge, DrawioNode } from './drawio';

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

test('les points libres, coudes, boucles et extrémités manquantes ne modifient pas les autres liens', () => {
  const free = { ...edge, target: undefined, end: { x: 100, y: 120 }, style: { edgeStyle: 'orthogonalEdgeStyle' } };
  expect(connector(free, nodes)?.d).toBe('M40 20 L50 20 L50 120 L100 120');
  expect(connector({ ...edge, target: 'a' }, nodes)?.d).toBe('M40 20 L64 20 L64 -24 L0 -24 L0 0');
  expect(connector(edge, new Map())).toBeNull();
});
