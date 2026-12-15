import { deflateRawSync } from 'node:zlib';
import { describe, expect, test } from 'vitest';
import { arrowheadsOf, openDrawio } from './drawio-edit';
import { readDrawio } from './drawio';

const model = (content: string) => `<mxGraphModel><root><mxCell id="0"/><mxCell id="1" parent="0"/>${content}</root></mxGraphModel>`;
const compress = (text: string) => deflateRawSync(encodeURIComponent(text)).toString('base64');
const bytes = (text: string) => new TextEncoder().encode(text);
const box = (id: string, label: string, x: number, y: number, style = 'rounded=1;html=1;fillColor=#DAEEF3;strokeColor=#6C8EBF;') =>
  `<mxCell id="${id}" parent="1" vertex="1" value="${label}" style="${style}"><mxGeometry x="${x}" y="${y}" width="160" height="60" as="geometry"/></mxCell>`;
const link = (id: string, from: string, to: string, label = '') =>
  `<mxCell id="${id}" parent="1" edge="1" source="${from}" target="${to}" value="${label}" style="edgeStyle=orthogonalEdgeStyle;html=1;endArrow=classic;"><mxGeometry relative="1" as="geometry"/></mxCell>`;

const simpleModel = model(box('a', 'Départ', 0, 0) + box('b', 'Arrivée', 300, 0) + link('l1', 'a', 'b'));
const twoPages = bytes(`<mxfile><diagram name="Une">${simpleModel}</diagram><diagram name="Deux">${compress(model(box('c', 'Autre page', 10, 10)))}</diagram></mxfile>`);

async function reread(docBytes: Uint8Array) {
  const pages = readDrawio(docBytes);
  return Promise.all(pages.map((p) => p.read()));
}

describe('édition draw.io dans le fichier d’origine', () => {
  test('sans modification, les pages — compressées comprises — restent identiques', async () => {
    const doc = openDrawio(twoPages);
    const out = doc.serialize();
    expect(new TextDecoder().decode(out)).toContain(compress(model(box('c', 'Autre page', 10, 10))));
    const [first, second] = await reread(out);
    expect(first.nodes.map((n) => n.label)).toEqual(['Départ', 'Arrivée']);
    expect(second.nodes.map((n) => n.label)).toEqual(['Autre page']);
  });

  test('déplacer, renommer et relooker une forme se relit dans le fichier produit', async () => {
    const doc = openDrawio(bytes(`<diagram>${simpleModel}</diagram>`));
    const page = await doc.loadPage(0);
    expect(doc.setNodeBox(page, 'a', { x: 40, y: 25 })).toBe(true);
    expect(doc.setLabel(page, 'node', 'a', 'Bonjour\nMonde & vous')).toBe(true);
    expect(doc.setNodeStyle(page, 'a', { shape: 'rhombus', fillColor: '#ff0000', strokeColor: '#00ff00' })).toBe(true);
    const [rereadPage] = await reread(doc.serialize());
    expect(rereadPage.nodes.find((n) => n.id === 'a')).toMatchObject({
      x: 40, y: 25, label: 'Bonjour\nMonde & vous',
      style: { shape: 'rhombus', fillColor: '#ff0000', strokeColor: '#00ff00' },
    });
    expect(rereadPage.nodes.find((n) => n.id === 'b')?.x).toBe(300);
  });

  test('un enfant relatif se déplace dans le dessin, pas dans les coordonnées du parent', async () => {
    const content = model(`
      <mxCell id="g" vertex="1" parent="1" style="group;"><mxGeometry x="20" y="30" width="120" height="60"/></mxCell>
      <mxCell id="a" vertex="1" parent="g" value="Port"><mxGeometry x="0.5" y="0.5" width="10" height="10" relative="1"/></mxCell>`);
    const doc = openDrawio(bytes(content));
    const page = await doc.loadPage(0);
    const before = page.page.nodes.find((n) => n.id === 'a');
    expect(before).toMatchObject({ x: 80, y: 60 });
    doc.setNodeBox(page, 'a', { x: before!.x + 12, y: before!.y + 30 });
    const [rereadPage] = await reread(doc.serialize());
    expect(rereadPage.nodes.find((n) => n.id === 'a')).toMatchObject({ x: 92, y: 90 });
  });

  test('ajouter une forme et une liaison, puis les supprimer', async () => {
    const doc = openDrawio(bytes(`<mxfile><diagram>${simpleModel}</diagram></mxfile>`));
    const page = await doc.loadPage(0);
    const added = doc.addNode(page, 'ellipse', { x: 600, y: 200 }, 'Nouveau');
    const addedEdge = doc.addEdge(page, 'b', added, 'Suite');
    let [rereadPage] = await reread(doc.serialize());
    expect(rereadPage.nodes.find((n) => n.id === added)).toMatchObject({ label: 'Nouveau', x: 600, style: { shape: 'ellipse' } });
    expect(rereadPage.edges.find((e) => e.id === addedEdge)).toMatchObject({ source: 'b', target: added, label: 'Suite' });

    expect(doc.removeEdge(page, addedEdge)).toBe(true);
    expect(doc.removeNode(page, 'a')).toBe(true);
    [rereadPage] = await reread(doc.serialize());
    expect(rereadPage.nodes.map((n) => n.id)).not.toContain('a');
    // La liaison a → b part avec la forme supprimée.
    expect(rereadPage.edges).toEqual([]);
  });

  test('le libellé d’une liaison peut vivre dans sa cellule enfant', async () => {
    const content = model(box('a', 'Départ', 0, 0) + box('b', 'Arrivée', 300, 0)
      + `<mxCell id="e" parent="1" edge="1" source="a" target="b" style="html=1;endArrow=classic;"><mxGeometry relative="1" as="geometry"/></mxCell>`
      + `<mxCell id="l" vertex="1" parent="e" value="Oui" style="html=1;"><mxGeometry relative="1" x="0.5" y="0"/></mxCell>`);
    const doc = openDrawio(bytes(content));
    const page = await doc.loadPage(0);
    expect(doc.setLabel(page, 'edge', 'e', 'Non')).toBe(true);
    const [rereadPage] = await reread(doc.serialize());
    expect(rereadPage.edges.find((e) => e.id === 'e')?.label).toBe('Non');
  });

  test('une page compressée modifiée repart en XML ; l’autre page ne bouge pas', async () => {
    const compressed = compress(simpleModel);
    const other = model(box('c', 'Intacte', 5, 5));
    const doc = openDrawio(bytes(`<mxfile><diagram name="A">${compressed}</diagram><diagram name="B">${other}</diagram></mxfile>`));
    const page = await doc.loadPage(0);
    doc.setLabel(page, 'node', 'b', 'Renommée');
    const out = doc.serializeText();
    expect(out).not.toContain(compressed);
    expect(out).toContain(other);
    const [first, second] = await reread(doc.serialize());
    expect(first.nodes.find((n) => n.id === 'b')?.label).toBe('Renommée');
    expect(second.nodes.map((n) => n.label)).toEqual(['Intacte']);
  });

  test('inverser une liaison échange extrémités, ancres et ordre des points, pas les pointes', async () => {
    const content = model(box('a', 'Départ', 0, 0) + box('b', 'Arrivée', 300, 0)
      + `<mxCell id="e" parent="1" edge="1" source="a" target="b" style="html=1;endArrow=block;exitX=1;exitY=0.2;"><mxGeometry relative="1" as="geometry"><Array as="points"><mxPoint x="100" y="10"/><mxPoint x="200" y="10"/></Array></mxGeometry></mxCell>`);
    const doc = openDrawio(bytes(content));
    const page = await doc.loadPage(0);
    expect(doc.flipEdge(page, 'e')).toBe(true);
    const [rereadPage] = await reread(doc.serialize());
    expect(rereadPage.edges[0]).toMatchObject({
      source: 'b', target: 'a',
      points: [{ x: 200, y: 10 }, { x: 100, y: 10 }],
      style: { entryX: '1', entryY: '0.2', endArrow: 'block' },
    });
    expect(rereadPage.edges[0].style.exitX).toBeUndefined();
  });

  test('régler les pointes de départ et d’arrivée, double flèche comprise', async () => {
    const doc = openDrawio(bytes(`<diagram>${simpleModel}</diagram>`));
    const page = await doc.loadPage(0);
    expect(arrowheadsOf(page.page.edges[0].style)).toEqual({ start: 'none', end: 'classic' });
    expect(doc.setArrowheads(page, 'l1', { start: 'open', end: 'none' })).toBe(true);
    const [rereadPage] = await reread(doc.serialize());
    expect(rereadPage.edges[0].style).toMatchObject({ startArrow: 'open', endArrow: 'none' });
    expect(doc.setArrowheads(page, 'l1', { start: 'block', end: 'block' })).toBe(true);
    const [again] = await reread(doc.serialize());
    expect(again.edges[0].style).toMatchObject({ startArrow: 'block', endArrow: 'block' });
    expect(doc.setEdgeStrokeColor(page, 'l1', '#ff0000')).toBe(true);
    const [colored] = await reread(doc.serialize());
    expect(colored.edges[0].style).toMatchObject({ strokeColor: '#ff0000', startArrow: 'block' });
  });

  test('écrire puis retirer les points de passage d’une liaison', async () => {
    const doc = openDrawio(bytes(`<diagram>${simpleModel}</diagram>`));
    const page = await doc.loadPage(0);
    expect(doc.setEdgePoints(page, 'l1', [{ x: 230, y: -40 }, { x: 230, y: 120 }])).toBe(true);
    let [rereadPage] = await reread(doc.serialize());
    expect(rereadPage.edges[0].points).toEqual([{ x: 230, y: -40 }, { x: 230, y: 120 }]);
    expect(doc.setEdgePoints(page, 'l1', [])).toBe(true);
    [rereadPage] = await reread(doc.serialize());
    expect(rereadPage.edges[0].points).toEqual([]);
    expect(new TextDecoder().decode(doc.serialize())).not.toContain('as="points"');
  });

  test('une seconde liaison entre les mêmes formes écrit sa voie décalée et un raccord réparti', async () => {
    const content = model(box('a', 'Départ', 0, 0) + box('b', 'Arrivée', 300, 0) + box('c', 'Autre', 300, 200));
    const doc = openDrawio(bytes(content));
    const page = await doc.loadPage(0);
    const first = doc.addEdge(page, 'a', 'b', '');
    const second = doc.addEdge(page, 'a', 'b', '');
    const third = doc.addEdge(page, 'a', 'c', '');
    const [rereadPage] = await reread(doc.serialize());
    const byId = new Map(rereadPage.edges.map((e) => [e.id, e]));
    expect(byId.get(first)?.points).toEqual([{ x: 230, y: 21 }]);
    expect(byId.get(second)?.points).toEqual([{ x: 230, y: 39 }]);
    // Éventail depuis « Départ » : la troisième liaison part plus bas sur la face droite.
    expect(byId.get(third)?.style).toMatchObject({ exitX: '1', exitY: '0.68' });
    expect(byId.get(first)?.style.exitY).toBeUndefined();
  });

  test('un fichier hors format est refusé comme par l’aperçu', () => {
    expect(() => openDrawio(bytes('<svg/>'))).toThrow(/illisible/);
    expect(() => openDrawio(bytes('<mxfile>'))).toThrow(/illisible/);
  });
});
