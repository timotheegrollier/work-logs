import { describe, expect, test } from 'vitest';
import { applyPoint, from3mf, identity, multiply, perspective, rotationY, translation } from './mat4';

const close = (a: number[], b: number[]) => {
  expect(a.length).toBe(b.length);
  a.forEach((v, i) => expect(v).toBeCloseTo(b[i], 6));
};

describe('mat4 minimal', () => {
  test('identité et produit', () => {
    close([...multiply(identity(), identity())], [...identity()]);
    close([...applyPoint(identity(), 1, 2, 3)], [1, 2, 3]);
  });

  test('translation', () => {
    close([...applyPoint(translation(5, 6, 7), 0, 0, 0)], [5, 6, 7]);
    close([...applyPoint(multiply(translation(1, 0, 0), translation(0, 2, 0)), 0, 0, 0)], [1, 2, 0]);
  });

  test('rotation Y quart de tour : +x → -z', () => {
    close([...applyPoint(rotationY(Math.PI / 2), 1, 0, 0)], [0, 0, -1]);
  });

  test('transformation 3MF 12 nombres, identité sûre', () => {
    // identité
    close([...applyPoint(from3mf('1 0 0 0 1 0 0 0 1 0 0 0'), 1, 2, 3)], [1, 2, 3]);
    // translation (m30 m31 m32 = 3 derniers nombres)
    close([...applyPoint(from3mf('1 0 0 0 1 0 0 0 1 5 6 7'), 0, 0, 0)], [5, 6, 7]);
    // échelle ×2
    close([...applyPoint(from3mf('2 0 0 0 2 0 0 0 2 0 0 0'), 1, 1, 1)], [2, 2, 2]);
    // valeurs invalides → identité
    close([...applyPoint(from3mf('non sens'), 1, 2, 3)], [1, 2, 3]);
    close([...applyPoint(from3mf(null), 1, 2, 3)], [1, 2, 3]);
  });

  test('projection perspective produit un w', () => {
    const p = perspective(Math.PI / 2, 1, 0.1, 100);
    expect(p[11]).toBe(-1);
  });
});
