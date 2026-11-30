import { expect, test, type Page } from '@playwright/test';
import { makeZip } from '../web/src/test/zip-writer';

const editor = (page: Page) => page.getByRole('region', { name: 'Entrée', exact: true });

const MODEL = `<model xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02"><resources><object id="1" type="model"><mesh><vertices><vertex x="0" y="0" z="0"/><vertex x="10" y="0" z="0"/><vertex x="0" y="10" z="0"/><vertex x="0" y="0" z="10"/></vertices><triangles><triangle v1="0" v2="1" v3="2"/><triangle v1="0" v2="1" v3="3"/></triangles></mesh></object></resources><build><item objectid="1"/></build></model>`;

function minimal3mf(): Buffer {
  return Buffer.from(makeZip([{ name: '3D/3dmodel.model', data: new TextEncoder().encode(MODEL) }]));
}

test.beforeEach(async ({ page }) => { await page.goto('/'); });

test('une pièce 3MF d’impression 3D s’affiche en 3D sans clic, WebGL inclus', async ({ page }) => {
  await page.getByRole('button', { name: 'Nouvelle entrée' }).click();
  await page.getByLabel('Titre de l’entrée').fill('Pièce 3D');
  await expect(editor(page).getByText('Enregistré')).toBeVisible();

  await page.getByLabel('Joindre un fichier', { exact: true }).setInputFiles({
    name: 'piece.3mf', mimeType: 'model/3mf', buffer: minimal3mf(),
  });

  // Aperçu 3D automatique, sans clic
  const canvas = editor(page).getByRole('img', { name: /Modèle 3D piece\.3mf/ });
  await expect(canvas).toBeVisible();
  await expect(editor(page).getByText(/2 triangles/)).toBeVisible();
  await expect(editor(page).getByText('Rendu 3D (WebGL) indisponible sur cet appareil.')).toHaveCount(0);

  // WebGL a réellement produit une image non vide
  const dataUrl = await canvas.evaluate((el) => (el as HTMLCanvasElement).toDataURL());
  expect(dataUrl.startsWith('data:image/png;base64,')).toBe(true);
  expect(dataUrl.length).toBeGreaterThan(100);
});
