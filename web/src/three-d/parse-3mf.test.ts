import { describe, expect, test } from 'vitest';
import { makeZip } from '../test/zip-writer';
import { triangleCount, MeshParseError } from './mesh';
import { meshFrom3mfModelXml, parse3mf } from './parse-3mf';

const CORE = 'http://schemas.microsoft.com/3dmanufacturing/core/2015/02';

const MESH = `
  <mesh>
    <vertices>
      <vertex x="0" y="0" z="0"/>
      <vertex x="10" y="0" z="0"/>
      <vertex x="0" y="10" z="0"/>
      <vertex x="0" y="0" z="10"/>
    </vertices>
    <triangles>
      <triangle v1="0" v2="1" v3="2"/>
      <triangle v1="0" v2="1" v3="3"/>
    </triangles>
  </mesh>`;

const model = (resources: string, build: string) =>
  `<?xml version="1.0" encoding="UTF-8"?><model unit="millimeter" xmlns="${CORE}"><resources>${resources}</resources><build>${build}</build></model>`;

describe('3MF', () => {
  test('objet simple avec build', () => {
    const xml = model(`<object id="1" type="model">${MESH}</object>`, `<item objectid="1"/>`);
    const mesh = meshFrom3mfModelXml(xml);
    expect(triangleCount(mesh)).toBe(2);
  });

  test('objet sans build : rendu si non référencé', () => {
    const xml = `<model xmlns="${CORE}"><resources><object id="1">${MESH}</object></resources><build></build></model>`;
    expect(triangleCount(meshFrom3mfModelXml(xml))).toBe(2);
  });

  test('transformation du build appliquée', () => {
    const xml = model(`<object id="1">${MESH}</object>`, `<item objectid="1" transform="1 0 0 0 1 0 0 0 1 100 0 0"/>`);
    const mesh = meshFrom3mfModelXml(xml);
    const xs = [...mesh.positions].filter((_, i) => i % 3 === 0);
    expect(Math.min(...xs)).toBeCloseTo(100);
  });

  test('composants suivis avec transformation, objet référencé non rendu seul', () => {
    const xml = model(
      `<object id="1">${MESH}</object>` +
      `<object id="2" type="model"><components><component objectid="1" transform="1 0 0 0 1 0 0 0 1 0 0 50"/></components></object>`,
      `<item objectid="2"/>`,
    );
    const mesh = meshFrom3mfModelXml(xml);
    // seulement via le composant (une fois), décalé en z
    expect(triangleCount(mesh)).toBe(2);
    const zs = [...mesh.positions].filter((_, i) => i % 3 === 2);
    expect(Math.min(...zs)).toBeCloseTo(50);
  });

  test('fichier 3MF ZIP complet', async () => {
    const xml = model(`<object id="1">${MESH}</object>`, `<item objectid="1"/>`);
    const zip = makeZip([
      { name: '[Content_Types].xml', data: new TextEncoder().encode('<Types/>') },
      { name: '3D/3dmodel.model', data: new TextEncoder().encode(xml) },
    ], { deflate: true });
    const mesh = await parse3mf(zip);
    expect(triangleCount(mesh)).toBe(2);
  });

  test('extension Production (Creality Print, Bambu Studio) : maillages dans une autre partie, identifiants propres à chaque partie', async () => {
    const PRODUCTION = 'http://schemas.microsoft.com/3dmanufacturing/production/2015/06';
    // L'objet 1 de la partie principale renvoie à l'objet 1 d'une autre partie : même identifiant, objets distincts.
    const main = `<model unit="millimeter" xmlns="${CORE}" xmlns:p="${PRODUCTION}" requiredextensions="p"><resources>`
      + `<object id="1" type="model"><components><component p:path="/3D/Objects/object_1.model" objectid="1" transform="1 0 0 0 1 0 0 0 1 0 0 0"/></components></object>`
      + `</resources><build><item objectid="1" transform="1 0 0 0 1 0 0 0 1 150 150 14.2"/></build></model>`;
    const part = `<model unit="millimeter" xmlns="${CORE}"><resources><object id="1" type="model">${MESH}</object></resources></model>`;
    const zip = makeZip([
      { name: '3D/3dmodel.model', data: new TextEncoder().encode(main) },
      { name: '3D/Objects/object_1.model', data: new TextEncoder().encode(part) },
    ], { deflate: true });
    const mesh = await parse3mf(zip);
    expect(triangleCount(mesh)).toBe(2);
    const xs = [...mesh.positions].filter((_, i) => i % 3 === 0);
    expect(Math.min(...xs)).toBeCloseTo(150);

    // Partie absente de l'archive : rien à rendre, l'erreur le dit.
    const missing = makeZip([{ name: '3D/3dmodel.model', data: new TextEncoder().encode(main) }]);
    await expect(parse3mf(missing)).rejects.toThrow('sans triangle exploitable');
  });

  test('XML invalide ou sans triangle → MeshParseError', () => {
    expect(() => meshFrom3mfModelXml('<model><')).toThrow(MeshParseError);
    expect(() => meshFrom3mfModelXml(model('<object id="1"><mesh></mesh></object>', '<item objectid="1"/>'))).toThrow(MeshParseError);
  });

  test('ZIP sans partie modèle → MeshParseError', async () => {
    const zip = makeZip([{ name: 'lisezmoi.txt', data: new TextEncoder().encode('x') }]);
    await expect(parse3mf(zip)).rejects.toBeInstanceOf(MeshParseError);
  });
});
