import { expect, test } from '@playwright/test';
import fs from 'node:fs';
import { deflateRawSync } from 'node:zlib';

const graph = (cells: string) => `<mxGraphModel><root><mxCell id="0"/><mxCell id="1" parent="0"/>${cells}</root></mxGraphModel>`;
const box = (id: string, label: string, x: number, y: number, style: string, height = 72) =>
  `<mxCell id="${id}" parent="1" vertex="1" value="${label}" style="html=1;fontSize=18;fontStyle=1;strokeWidth=2;${style}">
    <mxGeometry x="${x}" y="${y}" width="190" height="${height}" as="geometry"/></mxCell>`;
const arrow = (from: string, to: string, label = '') =>
  `<mxCell id="${from}-${to}" edge="1" parent="1" source="${from}" target="${to}" value="${label}"
    style="endArrow=block;strokeWidth=2;strokeColor=#526580;fontSize=15"><mxGeometry relative="1" as="geometry"/></mxCell>`;

const cycle = graph([
  box('a', 'Devis envoyé', 0, 34, 'rounded=1;fillColor=#DBEAFE;strokeColor=#5487CE;fontColor=#163F80'),
  box('b', 'Accepté ?', 280, 0, 'rhombus;fillColor=#FEF3C7;strokeColor=#D79B30;fontColor=#80430C', 140),
  box('c', 'Acompte de 30 %', 560, 34, 'rounded=1;fillColor=#CCFBF1;strokeColor=#289B89;fontColor=#115E59'),
  box('d', 'À réviser', 280, 228, 'rounded=1;fillColor=#FFE4E6;strokeColor=#DD7184;fontColor=#8C2944'),
  box('e', 'Commande', 560, 228, 'ellipse;fillColor=#DCFCE7;strokeColor=#40A576;fontColor=#166534'),
  arrow('a', 'b'), arrow('b', 'c', 'Oui'), arrow('b', 'd', 'Non'), arrow('c', 'e'),
].join(''));
const label = "&lt;b&gt;Facture émise&lt;/b&gt;&lt;img src='/drawio-probe.png' onerror='document.body.dataset.drawioProbe=1'&gt;";
const invoice = graph(box('f', label, 0, 0, 'rounded=1'));
const original = Buffer.from(`<mxfile><diagram name="Validation">${cycle}</diagram>
  <diagram name="Facturation">${deflateRawSync(encodeURIComponent(invoice)).toString('base64')}</diagram></mxfile>`);

test('un .drawio joint s’ouvre par son nom, se parcourt et se télécharge intact', async ({ page, request }, testInfo) => {
  const name = 'Cycle du devis.drawio';
  const entry = await (await request.post('/api/entries', { data: { title: 'Circuit des devis' } })).json();
  try {
    let probe = false;
    await page.route('**/drawio-probe.png', route => { probe = true; return route.abort(); });
    await page.goto('/');
    await page.getByRole('region', { name: 'Journal', exact: true }).getByText(entry.title, { exact: true }).click();
    await expect(page.getByLabel('Titre de l’entrée')).toHaveValue(entry.title);
    await page.getByLabel('Joindre un fichier', { exact: true }).setInputFiles({ name, mimeType: 'application/octet-stream', buffer: original });
    await page.getByRole('region', { name: 'Entrée', exact: true }).getByRole('link', { name, exact: true }).click();
    const viewer = page.getByRole('dialog', { name: `Aperçu de ${name}` });
    const diagram = viewer.getByRole('img', { name: `Diagramme ${name}` });
    await expect(diagram).toContainText('Devis envoyé');
    await expect(diagram.locator('rect[rx]')).toHaveCount(3);
    await expect(diagram.locator('ellipse')).toBeVisible();
    await expect(diagram.locator('path[marker-end]')).toHaveCount(4);
    await page.screenshot({ path: testInfo.outputPath('drawio.png') });
    const width = () => diagram.locator('ellipse').evaluate(el => el.getBoundingClientRect().width);
    const initial = await width();
    await expect(viewer.getByText('100 %', { exact: true })).toBeVisible();
    await viewer.getByRole('button', { name: 'Agrandir' }).click();
    await expect(viewer.getByText('125 %', { exact: true })).toBeVisible();
    await expect.poll(width).toBeGreaterThan(initial);
    const area = viewer.getByRole('region', { name: 'Zone de lecture du diagramme' });
    const left = await area.evaluate(el => el.scrollLeft);
    await area.dragTo(area, { sourcePosition: { x: 150, y: 100 }, targetPosition: { x: 110, y: 100 } });
    expect(await area.evaluate(el => el.scrollLeft)).toBeGreaterThan(left);
    await viewer.getByRole('button', { name: 'Réduire' }).click();
    await expect.poll(width).toBeCloseTo(initial);
    await page.setViewportSize({ width: 412, height: 900 });
    await expect(viewer).toBeVisible();
    await viewer.getByRole('button', { name: 'Fermer' }).click();

    await page.getByRole('group', { name: 'Panneaux latéraux' }).getByRole('button', { name: 'Écriture', exact: true }).click();
    await page.getByRole('button', { name: `Aperçu de ${name}` }).click();
    await viewer.getByRole('button', { name: 'Agrandir' }).click();
    await viewer.getByRole('button', { name: 'Ajuster à la fenêtre' }).click();
    await expect(viewer.getByText('100 %', { exact: true })).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath('drawio-mobile.png') });
    expect(await viewer.evaluate(el => el.scrollWidth <= el.clientWidth)).toBeTruthy();

    const pages = viewer.getByLabel('Page du diagramme');
    await expect(pages.locator('option')).toHaveText(['Validation', 'Facturation']);
    await pages.selectOption('1');
    await expect(diagram).toContainText('Facture émise');
    await expect(diagram).not.toContainText(/Devis envoyé|<img|<b>/);
    await expect(diagram.locator('script, img, image, [onerror]')).toHaveCount(0);
    expect(await page.evaluate(() => document.body.dataset.drawioProbe)).toBeUndefined();
    expect(probe).toBe(false);
    const download = page.waitForEvent('download');
    await viewer.getByRole('link', { name: 'Télécharger' }).click();
    const saved = await download;
    expect(saved.suggestedFilename()).toBe(name);
    expect(fs.readFileSync(await saved.path())).toEqual(original);
    await viewer.getByRole('button', { name: 'Fermer' }).click();
    await expect(viewer).toBeHidden();
  } finally {
    await request.delete(`/api/entries/${entry.id}`);
  }
});

test('un diagramme du dossier partagé se consulte sur place en lecture seule', async ({ page }) => {
  const name = 'Circuit.DRAWIO';
  const path = `.e2e-share/${name}`;
  fs.writeFileSync(path, original);
  try {
    await page.goto('/');
    await expect(page.getByRole('region', { name: 'Journal', exact: true })).toBeVisible();
    if (await page.locator('#workspace-procedures').isHidden()) await page.getByRole('button', { name: 'Procédures', exact: true }).click();
    await page.getByRole('button', { name: /^Ouvrir Circuit\.DRAWIO/ }).click();
    const shared = page.getByRole('region', { name: 'Fichier partagé' });
    await expect(shared.getByRole('img', { name: `Diagramme ${name}` })).toContainText('Devis envoyé');
    await expect(shared.getByRole('button', { name: 'Enregistrer sur le partage' })).toBeDisabled();
    await shared.getByRole('button', { name: 'Fermer', exact: true }).click();
    expect(fs.readFileSync(path)).toEqual(original);
  } finally {
    fs.rmSync(path, { force: true });
  }
});
