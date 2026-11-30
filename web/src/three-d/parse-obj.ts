import type { Mesh } from './mesh';

/**
 * OBJ Wavefront minimal : sommets `v`, faces `f` (triangulées en éventail,
 * indices 1-based ou relatifs négatifs, suffixes `/vt`, `/vn`, `/vt/vn`
 * ignorés). Textures, normales et matériaux ne sont pas rendus.
 */
export function parseObj(text: string): Mesh {
  const vertices: number[] = [];
  const positions: number[] = [];

  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (line === '' || line.startsWith('#')) continue;
    const space = line.search(/\s/);
    const keyword = (space === -1 ? line : line.slice(0, space)).toLowerCase();
    const rest = space === -1 ? '' : line.slice(space + 1).trim();
    if (keyword === 'v') {
      const parts = rest.split(/\s+/);
      vertices.push(Number(parts[0]) || 0, Number(parts[1]) || 0, Number(parts[2]) || 0);
    } else if (keyword === 'f') {
      const corners = rest.split(/\s+/).filter((corner) => corner !== '');
      const indices = corners.map((corner) => {
        const first = corner.split('/')[0];
        const index = Number.parseInt(first, 10);
        if (!Number.isFinite(index) || index === 0) return -1;
        // OBJ : 1-based ; négatif = relatif à la fin de la liste déjà lue.
        return index > 0 ? index - 1 : vertices.length / 3 + index;
      });
      for (let i = 1; i + 1 < indices.length; i++) {
        pushTriangle(positions, vertices, indices[0], indices[i], indices[i + 1]);
      }
    }
  }
  return { positions: new Float32Array(positions) };
}

function pushTriangle(out: number[], vertices: number[], a: number, b: number, c: number): void {
  const max = vertices.length / 3;
  if (a < 0 || b < 0 || c < 0 || a >= max || b >= max || c >= max) return;
  for (const index of [a, b, c]) {
    const base = index * 3;
    out.push(vertices[base], vertices[base + 1], vertices[base + 2]);
  }
}
