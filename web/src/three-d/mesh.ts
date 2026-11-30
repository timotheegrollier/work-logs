/**
 * Maillage triangulaire « soupe » : `positions` liste les sommets triangle par
 * triangle (9 nombres par triangle, non indexé), comme le rendent les formats
 * d'impression 3D (3MF, STL, OBJ) une fois triangulés. Aucune dépendance.
 */

export interface Mesh {
  /** Sommets, `9 * triangleCount` nombres. */
  positions: Float32Array;
}

export const EMPTY_MESH: Mesh = { positions: new Float32Array(0) };

/** Erreur de lecture d'un maillage (format inconnu, XML invalide, structure vide…). */
export class MeshParseError extends Error {}

export const triangleCount = (mesh: Mesh): number => Math.floor(mesh.positions.length / 9);

/** Normale unitaire par sommet (une par triangle, répétée trois fois : ombrage plat). */
export function computeNormals(mesh: Mesh): Float32Array {
  const { positions } = mesh;
  const normals = new Float32Array(positions.length);
  for (let i = 0; i + 8 < positions.length; i += 9) {
    const ax = positions[i], ay = positions[i + 1], az = positions[i + 2];
    const bx = positions[i + 3], by = positions[i + 4], bz = positions[i + 5];
    const cx = positions[i + 6], cy = positions[i + 7], cz = positions[i + 8];
    const ux = bx - ax, uy = by - ay, uz = bz - az;
    const vx = cx - ax, vy = cy - ay, vz = cz - az;
    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    const len = Math.hypot(nx, ny, nz);
    if (len > 0) { nx /= len; ny /= len; nz /= len; } else { nx = 0; ny = 0; nz = 1; }
    for (let k = 0; k < 3; k++) {
      normals[i + k * 3] = nx;
      normals[i + k * 3 + 1] = ny;
      normals[i + k * 3 + 2] = nz;
    }
  }
  return normals;
}

/** Boîte englobante, ou `null` si le maillage est vide. */
export function boundingBox(mesh: Mesh): { min: [number, number, number]; max: [number, number, number] } | null {
  const { positions } = mesh;
  if (positions.length < 3) return null;
  const min: [number, number, number] = [Infinity, Infinity, Infinity];
  const max: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i + 2 < positions.length; i += 3) {
    for (let axis = 0; axis < 3; axis++) {
      const value = positions[i + axis];
      if (value < min[axis]) min[axis] = value;
      if (value > max[axis]) max[axis] = value;
    }
  }
  return { min, max };
}

/**
 * Recentre le maillage sur l'origine et le met à l'échelle pour tenir dans une
 * sphère de rayon 1 : la caméra peut alors être fixe quel que soit le modèle.
 */
export function fitMesh(mesh: Mesh): Mesh {
  const box = boundingBox(mesh);
  if (!box) return EMPTY_MESH;
  const cx = (box.min[0] + box.max[0]) / 2;
  const cy = (box.min[1] + box.max[1]) / 2;
  const cz = (box.min[2] + box.max[2]) / 2;
  const spanX = box.max[0] - box.min[0];
  const spanY = box.max[1] - box.min[1];
  const spanZ = box.max[2] - box.min[2];
  const radius = Math.max(spanX, spanY, spanZ) / 2 || 1;
  const scale = 1 / radius;
  const { positions } = mesh;
  const out = new Float32Array(positions.length);
  for (let i = 0; i + 2 < positions.length; i += 3) {
    out[i] = (positions[i] - cx) * scale;
    out[i + 1] = (positions[i + 1] - cy) * scale;
    out[i + 2] = (positions[i + 2] - cz) * scale;
  }
  return { positions: out };
}
