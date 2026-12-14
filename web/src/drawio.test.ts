import { deflateRawSync } from 'node:zlib';
import { describe, expect, test } from 'vitest';
import { readDrawio } from './drawio';

const model = (content: string) => `<mxGraphModel background="#eebb55"><root><mxCell id="0"/><mxCell id="1" parent="0"/>${content}</root></mxGraphModel>`;
const pages = (text: string) => readDrawio(new TextEncoder().encode(text));
const compress = (text: string) => deflateRawSync(encodeURIComponent(text)).toString('base64');

describe('lecture locale draw.io', () => {
  test('pages XML et DEFLATE, accents, retours à la ligne et texte des libellés HTML', async () => {
    const content = model(`<UserObject id="a" label="&lt;b&gt;Démarrer&lt;/b&gt;&lt;br&gt;A &amp;amp; B&lt;img src='https://invalid/'&gt;&lt;script&gt;non&lt;/script&gt;">
      <mxCell vertex="1" parent="1" style="ellipse;html=1;fillColor=#ccddee;">
        <mxGeometry x="-50" y="12.5" width="60" height="32" as="geometry"/>
      </mxCell>
    </UserObject>`);
    const file = pages(`<mxfile><diagram name="Début">${content}</diagram>
      <diagram>${compress(content)}</diagram><diagram>abîmé</diagram></mxfile>`);
    expect(file.map((p) => p.name)).toEqual(['Début', 'Page 2', 'Page 3']);
    const first = await file[0].read();
    expect(first.background).toBe('#eebb55');
    expect(first.nodes).toMatchObject([{
      id: 'a', label: 'Démarrer\nA & B', style: { shape: 'ellipse', fillColor: '#ccddee' },
      x: -50, y: 12.5, width: 60, height: 32,
    }]);
    expect(await file[1].read()).toEqual(first);
    await expect(file[2].read()).rejects.toThrow(/illisible/);
  });

  test('positions absolues des groupes, des enfants relatifs et des points de liaison', async () => {
    const [page] = pages(model(`
      <object id="a" label="Port"><mxCell vertex="1" parent="g">
        <mxGeometry x="1" y="0.5" width="10" height="10" relative="1"><mxPoint x="-5" y="-5" as="offset"/></mxGeometry>
      </mxCell></object>
      <mxCell id="g" vertex="1" parent="1" style="group;"><mxGeometry x="20" y="30" width="120" height="60"/></mxCell>
      <mxCell id="l" vertex="1" value="Oui" parent="e"><mxGeometry relative="1" x="-0.4" y="15"><mxPoint y="8" as="offset"/></mxGeometry></mxCell>
      <mxCell id="e" edge="1" source="a" parent="g"><mxGeometry relative="1">
        <Array as="points"><mxPoint x="150" y="40"/><mxPoint x="150" y="70"/></Array>
        <mxPoint x="200" y="70" as="targetPoint"/>
      </mxGeometry></mxCell>
      <mxCell id="h" parent="0" visible="0"/>
      <mxCell id="b" vertex="1" parent="h"/>
      <mxCell id="ignored" edge="1" source="a" target="b" parent="1"/>
    `));
    const { nodes, edges } = await page.read();
    expect(nodes).toMatchObject([{ id: 'a', label: 'Port', x: 135, y: 55 }, { id: 'g', x: 20, y: 30 }]);
    expect(edges).toMatchObject([{
      id: 'e', source: 'a', label: 'Oui', position: -0.4, distance: 15, offset: { x: 0, y: 8 },
      points: [{ x: 170, y: 70 }, { x: 170, y: 100 }], end: { x: 220, y: 100 },
    }]);
  });

  test('les coordonnées absolues d’une ancienne liaison ne déplacent pas son libellé hors du dessin', async () => {
    const [page] = pages(model(`<mxCell edge="1" value="Sortie"><mxGeometry x="340" y="120">
      <mxPoint x="30" y="15" as="sourcePoint"/><mxPoint x="120" y="15" as="targetPoint"/>
    </mxGeometry></mxCell>`));
    const { edges } = await page.read();
    expect(edges).toMatchObject([{
      start: { x: 30, y: 15 }, end: { x: 120, y: 15 }, position: 0, distance: 0, label: 'Sortie',
    }]);
  });

  test('reconnaît la forme courte même après une propriété sans remplacer une forme explicite', async () => {
    const [page] = pages(model(`
      <mxCell vertex="1" style="html=1;whiteSpace=wrap;ellipse;"/>
      <mxCell vertex="1" style="html=1;rhombus;strokeColor=#999999;"/>
      <mxCell vertex="1" style="shape=cylinder;plain-green;"/>
    `));
    const { nodes } = await page.read();
    expect(nodes.map((n) => n.style.shape)).toEqual(['ellipse', 'rhombus', 'cylinder']);
  });

  test('images intégrées, texte simple et styles sans prototype', async () => {
    const [page] = pages(`<diagram>${model(`
      <mxCell vertex="1" value="&lt;b&gt;" style="image;image=data:image/png;base64,QUJDRA==;rounded=1;__proto__=x;"/>
      <mxCell vertex="1" style="shape=image;image=data:image/png,QUJDRA==;"/>
    `)}</diagram>`);
    const { nodes } = await page.read();
    expect(nodes.map((n) => n.style.image)).toEqual(['data:image/png;base64,QUJDRA==', 'data:image/png,QUJDRA==']);
    expect(nodes[0].label).toBe('<b>');
    expect(nodes[0].style.rounded).toBe('1');
    expect(Object.getPrototypeOf(nodes[0].style)).toBeNull();
  });

  test('refuse les autres formats, XML malformés, entités externes, cycles et dimensions anormales', async () => {
    for (const data of ['<svg/>', '<mxfile>', '<mxfile/>', '<!DOCTYPE mxfile SYSTEM "https://invalid/"><mxfile/>']) {
      expect(() => pages(data)).toThrow(/illisible/);
    }
    await expect(pages(model('<mxCell id="a" parent="b"/><mxCell id="b" parent="a"/>'))[0].read()).rejects.toThrow(/complexe/);
    await expect(pages(model('<mxCell vertex="1"><mxGeometry x="Infinity"/></mxCell>'))[0].read()).rejects.toThrow(/illisible/);
  });

  test('borne le nombre de pages et interrompt une expansion excessive', async () => {
    expect(() => pages('<mxfile>' + '<diagram/>'.repeat(257) + '</mxfile>')).toThrow(/complexe/);
    const data = deflateRawSync(Buffer.alloc(17 * 1024 * 1024)).toString('base64');
    await expect(pages(`<diagram>${data}</diagram>`)[0].read()).rejects.toThrow(/volumineuse/);
  });
});
