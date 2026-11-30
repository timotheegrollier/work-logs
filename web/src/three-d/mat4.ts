/** Matrice 4×4 colonne-major (ordre WebGL), nombres simples — pas de dépendance. */
export type Mat4 = Float32Array;

export const identity = (): Mat4 => new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);

/** Produit `a * b` : applique d'abord `b`, puis `a`. */
export function multiply(a: Mat4, b: Mat4): Mat4 {
  const out = new Float32Array(16);
  for (let col = 0; col < 4; col++) {
    for (let row = 0; row < 4; row++) {
      out[col * 4 + row] =
        a[row] * b[col * 4] +
        a[4 + row] * b[col * 4 + 1] +
        a[8 + row] * b[col * 4 + 2] +
        a[12 + row] * b[col * 4 + 3];
    }
  }
  return out;
}

export function translation(x: number, y: number, z: number): Mat4 {
  const m = identity();
  m[12] = x; m[13] = y; m[14] = z;
  return m;
}

export function scaling(s: number): Mat4 {
  const m = identity();
  m[0] = s; m[5] = s; m[10] = s;
  return m;
}

export function rotationX(radians: number): Mat4 {
  const m = identity();
  const c = Math.cos(radians), s = Math.sin(radians);
  m[5] = c; m[9] = -s; m[6] = s; m[10] = c;
  return m;
}

export function rotationY(radians: number): Mat4 {
  const m = identity();
  const c = Math.cos(radians), s = Math.sin(radians);
  m[0] = c; m[8] = s; m[2] = -s; m[10] = c;
  return m;
}

/** Projection perspective (WebGL, profondeur [-1,1]). `fovY` en radians. */
export function perspective(fovY: number, aspect: number, near: number, far: number): Mat4 {
  const m = new Float32Array(16);
  const f = 1 / Math.tan(fovY / 2);
  m[0] = f / aspect;
  m[5] = f;
  m[10] = (far + near) / (near - far);
  m[11] = -1;
  m[14] = (2 * far * near) / (near - far);
  return m;
}

/**
 * Transformation 3MF : 12 nombres `m00 m01 m02 m10 m11 m12 m20 m21 m22 m30
 * m31 m32` (matrice 3×4 ligne-major appliquée `p' = p × M`, translation en
 * dernière triplet), ou identité. Rendu en colonne-major `Mᵀ` pour `applyPoint`.
 */
export function from3mf(value: string | null | undefined): Mat4 {
  if (!value) return identity();
  const a = value.trim().split(/\s+/).map(Number);
  if (a.length !== 12 || a.some((n) => !Number.isFinite(n))) return identity();
  // M ligne-major 4×4 (colonne 4 implicite). Ligne-major M ≡ colonne-major Mᵀ.
  return new Float32Array([a[0], a[1], a[2], 0, a[3], a[4], a[5], 0, a[6], a[7], a[8], 0, a[9], a[10], a[11], 1]);
}

/** Applique la matrice à un point (w=1, division perspective incluse). */
export function applyPoint(m: Mat4, x: number, y: number, z: number): [number, number, number] {
  const w = m[3] * x + m[7] * y + m[11] * z + m[15] || 1;
  return [
    (m[0] * x + m[4] * y + m[8] * z + m[12]) / w,
    (m[1] * x + m[5] * y + m[9] * z + m[13]) / w,
    (m[2] * x + m[6] * y + m[10] * z + m[14]) / w,
  ];
}

/** Matrice 3×3 (colonne-major) de la partie linéaire, pour les normales si l'échelle est uniforme. */
export function normalMatrix3(m: Mat4): Float32Array {
  return new Float32Array([m[0], m[1], m[2], m[4], m[5], m[6], m[8], m[9], m[10]]);
}
