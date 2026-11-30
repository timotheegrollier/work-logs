import { describe, expect, test } from 'vitest';
import { makeZip } from '../test/zip-writer';
import { is3dFile } from '../file-preview';
import { loadMesh, THREE_D_EXTENSIONS } from './load-mesh';
import { MeshParseError, triangleCount } from './mesh';

const enc = new TextEncoder();
const STL_ASCII = 'solid t\nfacet normal 0 0 1\nouter loop\nvertex 0 0 0\nvertex 1 0 0\nvertex 0 1 0\nendloop\nendfacet\nendsolid t';

describe('reconnaissance et chargement 3D', () => {
  test('extensions 3D d’impression', () => {
    expect(THREE_D_EXTENSIONS).toContain('3mf');
    expect(is3dFile('pièce.3MF')).toBe(true);
    expect(is3dFile('a.stl')).toBe(true);
    expect(is3dFile('a.obj')).toBe(true);
    expect(is3dFile('a.gcode')).toBe(false);
    expect(is3dFile('a.txt')).toBe(false);
  });

  test('STL ASCII recentré', async () => {
    const mesh = await loadMesh(enc.encode(STL_ASCII), 'piece.stl');
    expect(triangleCount(mesh)).toBe(1);
  });

  test('OBJ', async () => {
    const mesh = await loadMesh(enc.encode('v 0 0 0\nv 1 0 0\nv 0 1 0\nf 1 2 3'), 'piece.obj');
    expect(triangleCount(mesh)).toBe(1);
  });

  test('3MF', async () => {
    const xml = `<model xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02"><resources><object id="1"><mesh><vertices><vertex x="0" y="0" z="0"/><vertex x="1" y="0" z="0"/><vertex x="0" y="1" z="0"/></vertices><triangles><triangle v1="0" v2="1" v3="2"/></triangles></mesh></object></resources><build><item objectid="1"/></build></model>`;
    const zip = makeZip([{ name: '3D/3dmodel.model', data: enc.encode(xml) }]);
    expect(triangleCount(await loadMesh(zip, 'piece.3mf'))).toBe(1);
  });

  test('format inconnu ou vide → MeshParseError', async () => {
    await expect(loadMesh(enc.encode('x'), 'a.gcode')).rejects.toBeInstanceOf(MeshParseError);
    await expect(loadMesh(enc.encode('rien'), 'a.stl')).rejects.toBeInstanceOf(MeshParseError);
  });
});
