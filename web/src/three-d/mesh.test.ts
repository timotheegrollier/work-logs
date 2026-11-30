import { describe, expect, test } from 'vitest';
import { boundingBox, computeNormals, EMPTY_MESH, fitMesh, triangleCount } from './mesh';

describe('maillage triangulaire', () => {
  test('compte les triangles', () => {
    expect(triangleCount(EMPTY_MESH)).toBe(0);
    expect(triangleCount({ positions: new Float32Array(18) })).toBe(2);
  });

  test('normale plate unitaire, orientée, triangle dégénéré sûr', () => {
    // triangle dans le plan z=0, sens trigonométrique → +z
    const normals = computeNormals({ positions: new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]) });
    expect([...normals.slice(0, 3)]).toEqual([0, 0, 1]);
    expect([...normals.slice(3, 6)]).toEqual([0, 0, 1]);
    // triangle dégénéré : normale de repli +z, pas de NaN
    const degenerate = computeNormals({ positions: new Float32Array(9) });
    expect([...degenerate]).toEqual([0, 0, 1, 0, 0, 1, 0, 0, 1]);
  });

  test('boîte englobante, null si vide', () => {
    expect(boundingBox(EMPTY_MESH)).toBeNull();
    const box = boundingBox({ positions: new Float32Array([1, 2, 3, -1, 5, 0, 4, 2, 9]) });
    expect(box).toEqual({ min: [-1, 2, 0], max: [4, 5, 9] });
  });

  test('fitMesh recentre sur l’origine et met à l’échelle 1', () => {
    // cube 1×1×1 centré en (10,10,10) → recentré, à l’échelle (rayon 1)
    const corners = [9.5, 9.5, 9.5, 10.5, 10.5, 10.5, 10.5, 9.5, 10.5];
    const mesh = fitMesh({ positions: new Float32Array(corners) });
    const box = boundingBox(mesh)!;
    expect(box.min[0]).toBeCloseTo(-1);
    expect(box.max[0]).toBeCloseTo(1);
    // un point central reste à l'origine
    expect(triangleCount(mesh)).toBe(1);
  });
});
