import { describe, expect, test } from 'vitest';
import { triangleCount } from './mesh';
import { parseObj } from './parse-obj';

describe('OBJ Wavefront', () => {
  test('triangle simple', () => {
    const mesh = parseObj('v 0 0 0\nv 1 0 0\nv 0 1 0\nf 1 2 3\n');
    expect(triangleCount(mesh)).toBe(1);
    expect([...mesh.positions]).toEqual([0, 0, 0, 1, 0, 0, 0, 1, 0]);
  });

  test('quad triangulé en éventail', () => {
    const mesh = parseObj('v 0 0 0\nv 1 0 0\nv 1 1 0\nv 0 1 0\nf 1 2 3 4\n');
    expect(triangleCount(mesh)).toBe(2);
  });

  test('suffixes /vt/vn, indices relatifs négatifs, commentaires', () => {
    const text = [
      '# commentaire',
      'vn 0 0 1', 'vt 0 0',
      'v 0 0 0', 'v 1 0 0', 'v 0 1 0',
      'f 1/1/1 2/1/1 3/1/1',
      'f -3 -2 -1',
    ].join('\n');
    expect(triangleCount(parseObj(text))).toBe(2);
  });

  test('indices invalides ignorés', () => {
    expect(triangleCount(parseObj('v 0 0 0\nf 1 2 3\n'))).toBe(0);
    expect(triangleCount(parseObj('v 0 0 0\nv 1 0 0\nv 0 1 0\nf 1 2 99\n'))).toBe(0);
  });
});
