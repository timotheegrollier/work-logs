import type { DrawioEdge, DrawioNode, Point } from './drawio';

export const numberIn = (raw: string, fallback: number, min: number, max: number) => {
  const value = Number(raw);
  return Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;
};

const center = (node: DrawioNode): Point => ({ x: node.x + node.width / 2, y: node.y + node.height / 2 });

/** Le point imposé par draw.io prime sur l'intersection du lien avec le contour. */
function anchor(node: DrawioNode, edge: DrawioEdge, side: 'entry' | 'exit'): Point | null {
  const x = edge.style[side + 'X'], y = edge.style[side + 'Y'];
  if (x == null || y == null) return null;
  return {
    x: node.x + node.width * numberIn(x, .5, -2, 3) + numberIn(edge.style[side + 'Dx'], 0, -1000, 1000),
    y: node.y + node.height * numberIn(y, .5, -2, 3) + numberIn(edge.style[side + 'Dy'], 0, -1000, 1000),
  };
}

function perimeter(node: DrawioNode, toward: Point, orthogonal: boolean): Point {
  const { x, y } = center(node);
  const dx = toward.x - x, dy = toward.y - y;
  const u = Math.abs(dx) * 2 / (node.width || 1), v = Math.abs(dy) * 2 / (node.height || 1);
  const shape = node.style.shape;
  if ((orthogonal || node.style.perimeter === 'orthogonalPerimeter') && shape !== 'ellipse' && shape !== 'rhombus') {
    // Une ligne de vie UML ou une rangée de tableau se raccorde à la hauteur du lien.
    if (v <= 1 && u >= 1) return { x: x + Math.sign(dx) * node.width / 2, y: toward.y };
    if (u <= 1 && v >= 1) return { x: toward.x, y: y + Math.sign(dy) * node.height / 2 };
  }
  const scale = shape === 'rhombus' ? u + v
    : shape === 'ellipse' || shape === 'doubleEllipse' ? Math.hypot(u, v)
    : Math.max(u, v);
  return scale ? { x: x + dx / scale, y: y + dy / scale } : { x, y };
}

function labelPoint(points: Point[], edge: DrawioEdge): Point {
  const lengths = points.slice(1).map((b, i) => Math.hypot(b.x - points[i].x, b.y - points[i].y));
  let distance = lengths.reduce((a, b) => a + b, 0) * (1 + (edge.position ?? 0)) / 2;
  for (let i = 0; i < lengths.length; i++) {
    if (distance <= lengths[i]) {
      const t = distance / (lengths[i] || 1);
      const a = points[i], b = points[i + 1];
      const shift = (edge.distance ?? 0) / (lengths[i] || 1);
      return {
        x: a.x + t * (b.x - a.x) + shift * (b.y - a.y) + (edge.offset?.x ?? 0),
        y: a.y + t * (b.y - a.y) - shift * (b.x - a.x) + (edge.offset?.y ?? 0),
      };
    }
    distance -= lengths[i];
  }
  return points.at(-1)!;
}

export function connector(edge: DrawioEdge, nodes: Map<string, DrawioNode>) {
  const from = edge.source ? nodes.get(edge.source) : undefined;
  const to = edge.target ? nodes.get(edge.target) : undefined;
  const exit = from ? anchor(from, edge, 'exit') : edge.start;
  const entry = to ? anchor(to, edge, 'entry') : edge.end;
  const a = exit ?? (from && center(from)), b = entry ?? (to && center(to));
  if (!a || !b) return null;

  // Conserver les coudes explicites. Sinon, proposer un chemin orthogonal simple.
  const orthogonal = /orthogonal|elbow|entityRelation/i.test(edge.style.edgeStyle);
  let via = edge.points;
  if (!via.length && from && from === to) {
    const x = from.x + from.width + 24, y = from.y - 24;
    via = [{ x, y: a.y }, { x, y }, { x: b.x, y }];
  } else if (!via.length && a.x !== b.x && a.y !== b.y && orthogonal) {
    if (Math.abs(b.x - a.x) >= Math.abs(b.y - a.y)) {
      const x = (a.x + b.x) / 2;
      via = [{ x, y: a.y }, { x, y: b.y }];
    } else {
      const y = (a.y + b.y) / 2;
      via = [{ x: a.x, y }, { x: b.x, y }];
    }
  }
  const start = from && !exit ? perimeter(from, via[0] ?? b, orthogonal) : a;
  const end = to && !entry ? perimeter(to, via.at(-1) ?? a, orthogonal) : b;
  const points = [start, ...via, end];
  return { d: 'M' + points.map(p => p.x + ' ' + p.y).join(' L'), label: labelPoint(points, edge) };
}
