import type { DrawioEdge, DrawioNode, DrawioPage, Point } from './drawio';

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
  }
  return points.at(-1)!;
}

/** Le segment traverse-t-il l'intérieur (un peu rogné) de la boîte ? Toucher le bord ne compte pas. */
function crosses(pointA: Point, pointB: Point, node: DrawioNode): boolean {
  const minX = node.x + 1, minY = node.y + 1, maxX = node.x + node.width - 1, maxY = node.y + node.height - 1;
  if (maxX <= minX || maxY <= minY) return false;
  let t0 = 0, t1 = 1;
  const dx = pointB.x - pointA.x, dy = pointB.y - pointA.y;
  const clip = (p: number, q: number) => {
    if (p === 0) return q >= 0;
    const r = q / p;
    if (p < 0) {
      if (r > t1) return false;
      if (r > t0) t0 = r;
    } else {
      if (r < t0) return false;
      if (r < t1) t1 = r;
    }
    return true;
  };
  return clip(-dx, pointA.x - minX) && clip(dx, maxX - pointA.x) && clip(-dy, pointA.y - minY) && clip(dy, maxY - pointA.y);
}

function routeScore(points: Point[], nodes: Map<string, DrawioNode>): number {
  let score = 0, crossings = 0;
  for (let i = 1; i < points.length; i++) {
    score += Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y);
    for (const node of nodes.values()) if (crosses(points[i - 1], points[i], node)) crossings++;
  }
  return score + 500 * crossings + 25 * Math.max(0, points.length - 2);
}

/**
 * Trajet orthogonal sans point imposé : plusieurs coudes candidats, du plus simple
 * au pourtour, retenus par longueur puis par formes traversées. Les raccords imposés
 * (style ou répartition) restent les extrémités.
 */
function orthogonalRoute(
  from: DrawioNode, to: DrawioNode, fixedExit: Point | undefined, fixedEntry: Point | undefined,
  nodes: Map<string, DrawioNode>,
): Point[] {
  const a = fixedExit ?? center(from), b = fixedEntry ?? center(to);
  const atX = (x: number): Point[] => [{ x, y: a.y }, { x, y: b.y }];
  const atY = (y: number): Point[] => [{ x: a.x, y }, { x: b.x, y }];
  const candidates: Point[][] = [];
  const seen = new Set<string>();
  const offer = (raw: Point[]) => {
    const key = raw.map((p) => `${Math.round(p.x)},${Math.round(p.y)}`).join(';');
    if (seen.has(key)) return;
    seen.add(key);
    candidates.push(raw);
  };
  // Le coude historique d'abord : à égalité de score, c'est lui qui gagne.
  if (Math.abs(b.x - a.x) >= Math.abs(b.y - a.y)) offer(atX((a.x + b.x) / 2));
  else offer(atY((a.y + b.y) / 2));
  for (const f of [0.3, 0.7]) offer(atX(a.x + (b.x - a.x) * f));
  for (const f of [0.3, 0.7]) offer(atY(a.y + (b.y - a.y) * f));
  offer(atX(Math.min(from.x, to.x) - 20));
  offer(atX(Math.max(from.x + from.width, to.x + to.width) + 20));
  offer(atY(Math.min(from.y, to.y) - 20));
  offer(atY(Math.max(from.y + from.height, to.y + to.height) + 20));

  let best: Point[] | null = null;
  let bestScore = Infinity;
  for (const raw of candidates) {
    const start = fixedExit ?? perimeter(from, raw[0] ?? b, true);
    const end = fixedEntry ?? perimeter(to, raw.at(-1) ?? a, true);
    const joined = [start, ...raw, end].filter((p, i, all) => i === 0
      || Math.abs(p.x - all[i - 1].x) > 0.01 || Math.abs(p.y - all[i - 1].y) > 0.01);
    const points = joined.filter((p, i, all) => i === 0 || i === all.length - 1
      || Math.abs((p.x - all[i - 1].x) * (all[i + 1].y - p.y) - (p.y - all[i - 1].y) * (all[i + 1].x - p.x)) > 0.01);
    const score = routeScore(points, nodes);
    if (score < bestScore) { best = points; bestScore = score; }
  }
  return best ?? [a, b];
}

/** Décale les points intermédiaires (ou insère un milieu) pour séparer des liaisons parallèles. */
function applyOffset(points: Point[], offset: number): Point[] {
  if (!points.length) return points;
  const first = points[0], last = points.at(-1)!;
  const dx = last.x - first.x, dy = last.y - first.y;
  const length = Math.hypot(dx, dy);
  if (length === 0) return points;
  const perp = { x: (-dy / length) * offset, y: (dx / length) * offset };
  if (points.length === 2) {
    return [first, { x: (first.x + last.x) / 2 + perp.x, y: (first.y + last.y) / 2 + perp.y }, last];
  }
  return points.map((p, i) => (i === 0 || i === points.length - 1 ? p : { x: p.x + perp.x, y: p.y + perp.y }));
}

/** Réglage de routage calculé pour le dessin : décalage de parallèle, raccords répartis. */
export interface EdgeRouting {
  /** Perpendiculaire signée appliquée aux points intermédiaires des liaisons parallèles. */
  offset?: number;
  /** Point de départ imposé sur la forme source (répartition en éventail). */
  exit?: Point;
  /** Point d'arrivée imposé sur la forme cible. */
  entry?: Point;
}

const FAN_SHAPES = new Set(['ellipse', 'doubleEllipse', 'rhombus']);

/**
 * Pour chaque liaison : un décalage quand plusieurs liaisons joignent les mêmes formes,
 * et un point de raccord réparti le long de la face quand une forme en relie plusieurs
 * du même côté. Les ancres déjà écrites dans le fichier gardent la main.
 */
export function edgeRoutings(page: DrawioPage): Map<string, EdgeRouting> {
  const result = new Map<string, EdgeRouting>();
  const nodes = new Map(page.nodes.map((n) => [n.id, n]));
  const ensure = (id: string) => {
    let routing = result.get(id);
    if (!routing) { routing = {}; result.set(id, routing); }
    return routing;
  };

  const pairs = new Map<string, DrawioEdge[]>();
  for (const edge of page.edges) {
    if (!edge.source || !edge.target) continue;
    const key = edge.source === edge.target ? `self:${edge.source}` : [edge.source, edge.target].sort().join('|');
    pairs.set(key, [...(pairs.get(key) ?? []), edge]);
  }
  for (const group of pairs.values()) {
    if (group.length < 2) continue;
    group.forEach((edge, i) => { ensure(edge.id).offset = (i - (group.length - 1) / 2) * 16; });
  }

  type Attach = { edgeId: string; role: 'exit' | 'entry'; side: string; along: number; node: DrawioNode; fraction: number };
  const attaches: Attach[] = [];
  const collect = (edge: DrawioEdge, nodeId: string | undefined, otherId: string | undefined, role: 'exit' | 'entry') => {
    const node = nodeId ? nodes.get(nodeId) : undefined;
    const other = otherId ? nodes.get(otherId) : undefined;
    if (!node || !other || FAN_SHAPES.has(node.style.shape ?? '')) return;
    if (role === 'exit' && nodeId === otherId) return;
    const c = center(node), o = center(other);
    const dx = o.x - c.x, dy = o.y - c.y;
    if (dx === 0 && dy === 0) return;
    const side = Math.abs(dx) >= Math.abs(dy) ? (dx >= 0 ? 'right' : 'left') : (dy >= 0 ? 'bottom' : 'top');
    attaches.push({ edgeId: edge.id, role, side, along: side === 'left' || side === 'right' ? o.y : o.x, node, fraction: 0.5 });
  };
  for (const edge of page.edges) {
    if (edge.source && !edge.style.exitX && !edge.style.exitY) collect(edge, edge.source, edge.target, 'exit');
    if (edge.target && !edge.style.entryX && !edge.style.entryY) collect(edge, edge.target, edge.source, 'entry');
  }
  const faces = new Map<string, Attach[]>();
  for (const attach of attaches) {
    const key = `${attach.node.id}:${attach.side}`;
    faces.set(key, [...(faces.get(key) ?? []), attach]);
  }
  for (const group of faces.values()) {
    if (group.length < 2) continue;
    [...group].sort((a, b) => a.along - b.along).forEach((attach, i) => {
      attach.fraction = Math.min(0.88, Math.max(0.12, 0.5 + (i - (group.length - 1) / 2) * 0.18));
    });
    for (const attach of group) {
      const { node, fraction } = attach;
      const point = attach.side === 'right' ? { x: node.x + node.width, y: node.y + node.height * fraction }
        : attach.side === 'left' ? { x: node.x, y: node.y + node.height * fraction }
          : attach.side === 'bottom' ? { x: node.x + node.width * fraction, y: node.y + node.height }
            : { x: node.x + node.width * fraction, y: node.y };
      ensure(attach.edgeId)[attach.role] = point;
    }
  }
  return result;
}

export function connector(edge: DrawioEdge, nodes: Map<string, DrawioNode>, routing?: EdgeRouting) {
  const from = edge.source ? nodes.get(edge.source) : undefined;
  const to = edge.target ? nodes.get(edge.target) : undefined;
  const exit = (from ? anchor(from, edge, 'exit') ?? routing?.exit : undefined) ?? (from ? undefined : edge.start);
  const entry = (to ? anchor(to, edge, 'entry') ?? routing?.entry : undefined) ?? (to ? undefined : edge.end);
  const a = exit ?? (from && center(from)), b = entry ?? (to && center(to));
  if (!a || !b) return null;

  const orthogonal = /orthogonal|elbow|entityRelation/i.test(edge.style.edgeStyle);
  const explicit = edge.points.length > 0;
  let points: Point[];
  if (!explicit && from && to && from !== to && orthogonal) {
    points = orthogonalRoute(from, to, exit, entry, nodes);
  } else if (!explicit && from && from === to) {
    const x = from.x + from.width + 24, y = from.y - 24;
    const via = [{ x: x + (routing?.offset ?? 0), y: a.y }, { x: x + (routing?.offset ?? 0), y }, { x: b.x, y }];
    const start = exit ?? perimeter(from, via[0], orthogonal);
    const end = entry ?? perimeter(to, via.at(-1)!, orthogonal);
    points = [start, ...via, end];
  } else {
    // Conserver les coudes explicites. Sinon, proposer un chemin orthogonal simple.
    let via = edge.points;
    if (!via.length && a.x !== b.x && a.y !== b.y && orthogonal) {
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
    points = [start, ...via, end];
  }
  if (routing?.offset && !explicit && !(from && from === to)) points = applyOffset(points, routing.offset);
  return { d: 'M' + points.map(p => p.x + ' ' + p.y).join(' L'), label: labelPoint(points, edge) };
}
