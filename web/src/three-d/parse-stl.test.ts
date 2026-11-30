import { describe, expect, test } from 'vitest';
import { triangleCount } from './mesh';
import { parseStl } from './parse-stl';

const ASCII = `solid triangle
  facet normal 0 0 1
    outer loop
      vertex 0 0 0
      vertex 1 0 0
      vertex 0 1 0
    endloop
  endfacet
endsolid triangle`;

function binaryStl(triangles: number[][]): Uint8Array {
  const buffer = new ArrayBuffer(84 + triangles.length * 50);
  const view = new DataView(buffer);
  view.setUint32(80, triangles.length, true);
  let offset = 84;
  for (const tri of triangles) {
    // normale (3 floats) laissée à 0
    offset += 12;
    for (const value of tri) { view.setFloat32(offset, value, true); offset += 4; }
    offset += 2;
  }
  return new Uint8Array(buffer);
}

describe('STL', () => {
  test('ASCII : un triangle, normale recalculée', () => {
    const mesh = parseStl(new TextEncoder().encode(ASCII));
    expect(triangleCount(mesh)).toBe(1);
    expect([...mesh.positions]).toEqual([0, 0, 0, 1, 0, 0, 0, 1, 0]);
  });

  test('binaire : compteur uint32, 50 octets/triangle, little-endian', () => {
    const mesh = parseStl(binaryStl([[0, 0, 0, 1, 0, 0, 0, 1, 0], [0, 0, 0, 1, 0, 0, 0, 0, 1]]));
    expect(triangleCount(mesh)).toBe(2);
    expect(mesh.positions[9 + 8]).toBe(1); // dernier sommet du 2e triangle : z=1
  });

  test('vide sûr', () => {
    expect(triangleCount(parseStl(new Uint8Array()))).toBe(0);
  });
});
