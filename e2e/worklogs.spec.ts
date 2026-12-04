import { expect, test, type Locator, type Page } from '@playwright/test';

const journal = (page: Page) => page.getByRole('region', { name: 'Journal', exact: true });
const board = (page: Page) => page.getByRole('region', { name: 'Tâches', exact: true });
const editor = (page: Page) => page.getByRole('region', { name: 'Entrée', exact: true });
const title = (page: Page) => page.getByLabel('Titre de l’entrée');
// Notes et tâches se partagent la colonne de gauche (§102) : la bascule choisit la liste visible.
const sideSwitch = (page: Page) => page.getByRole('group', { name: 'Notes ou tâches' });
const showTasks = (page: Page) => sideSwitch(page).getByRole('button', { name: /^Tâches/ }).click();
const showNotes = (page: Page) => sideSwitch(page).getByRole('button', { name: 'Notes', exact: true }).click();

/** Crée une entrée et renseigne son titre, avec l'assurance qu'elle est enregistrée. */
async function newEntry(page: Page, name: string, markdown = '') {
  await page.getByRole('button', { name: 'Nouvelle entrée' }).click();
  await expect(title(page)).toHaveValue('Sans titre');
  await title(page).fill(name);
  if (markdown) {
    await editor(page).getByRole('button', { name: 'Écrire', exact: true }).click();
    await page.getByLabel('Contenu en Markdown').fill(markdown);
  }
  await expect(editor(page).getByText('Enregistré')).toBeVisible();
}

async function openListEntry(page: Page, name: string, content_md: string) {
  const response = await page.request.post('/api/entries', { data: { title: name, content_md } });
  expect(response.ok()).toBe(true);
  const { id } = await response.json() as { id: string };
  await page.reload();
  await journal(page).getByText(name, { exact: true }).click();
  return id;
}

async function dragListItem(source: Locator, target: Locator, side: 'before' | 'after') {
  await expect(target).toBeVisible();
  const { width, height } = (await target.boundingBox())!;
  await source.dragTo(target, {
    steps: 8,
    targetPosition: { x: width / 2, y: height * (side === 'before' ? 0.25 : 0.75) },
  });
}

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await expect(journal(page)).toBeVisible();
});

test('tout tient sur un écran, sans navigation', async ({ page }) => {
  await expect(journal(page)).toBeVisible();
  await expect(editor(page)).toBeVisible();

  // Aucun menu : la page ne propose qu'une seule vue ; les tâches sont à un clic de la bascule.
  await expect(page.getByRole('navigation', { name: 'Projets' })).toBeVisible();
  await showTasks(page);
  await expect(board(page)).toBeVisible();
  await expect(editor(page)).toBeVisible();
  for (const column of ['À faire', 'En cours', 'Terminé']) {
    await expect(board(page).getByRole('heading', { name: new RegExp(column) })).toBeVisible();
  }
});

test('la première visite montre le mode d’emploi', async ({ page }) => {
  // On sélectionne l'entrée explicitement : les recettes de `rich-document.spec.ts`
  // s'exécutent avant celle-ci dans la même base et y laissent des documents plus
  // récents, donc l'amorçage n'est pas forcément ce qui s'ouvre au démarrage.
  await journal(page).getByText('Comment ça marche').click();
  await expect(title(page)).toHaveValue('Comment ça marche');
  await expect(editor(page).getByRole('heading', { name: 'Écrire' })).toBeVisible();
});

test('écrire une entrée, la relire après rechargement', async ({ page }) => {
  await newEntry(page, 'Compte rendu chantier', '## Points\n\n- Devis signé\n- Livraison jeudi');

  await page.reload();

  await expect(title(page)).toHaveValue('Compte rendu chantier');
  await expect(editor(page).getByRole('heading', { name: 'Points' })).toBeVisible();
  await expect(editor(page).getByText('Devis signé')).toBeVisible();
  await expect(journal(page).getByText('Compte rendu chantier')).toBeVisible();
});

test('le Markdown est vraiment mis en page', async ({ page }) => {
  await newEntry(
    page,
    'Mise en page',
    [
      '# Titre',
      '',
      '| Poste | Montant |',
      '| --- | ---: |',
      '| Toiture | 1 200 € |',
      '',
      '- [x] Devis envoyé',
      '- [ ] Relance',
      '',
      '> Décision : on part là-dessus.',
      '',
      '```js',
      'const total = 1200;',
      '```',
    ].join('\n')
  );

  const preview = editor(page).getByRole('article', { name: 'Aperçu' });
  await expect(preview.getByRole('heading', { name: 'Titre' })).toBeVisible();
  await expect(preview.getByRole('table')).toBeVisible();
  await expect(preview.getByRole('cell', { name: 'Toiture' })).toBeVisible();
  // `| ---: |` doit vraiment aligner la colonne à droite (montants).
  await expect(preview.getByRole('cell', { name: '1 200 €' })).toHaveCSS('text-align', 'right');
  await expect(preview.getByRole('checkbox').first()).toBeChecked();
  await expect(preview.locator('blockquote')).toContainText('Décision');
  await expect(preview.locator('pre code')).toContainText('const total = 1200');

  // Une ligne à cocher ne doit pas porter en plus une puce de liste.
  const bullet = await preview
    .locator('li', { has: page.getByRole('checkbox').first() })
    .first()
    .evaluate((li) => getComputedStyle(li).listStyleType);
  expect(bullet).toBe('none');
});

test('réordonne les puces et les cases au glisser-déposer en mode Lire', async ({ page }) => {
  const id = await openListEntry(page, 'Réordonner en lecture', [
    '## Étapes', '', '- Préparer', '  - Sous-étape', '- Contrôler', '- Archiver', '',
    '## Vérifications', '', '- [x] Vérifier', '- [ ] Envoyer',
  ].join('\n'));
  const preview = editor(page).getByRole('article', { name: 'Aperçu' });
  const grab = (index: number) => preview.getByRole('button', { name: `Déplacer l’élément ${index}`, exact: true });
  const lists = preview.locator(':scope > ul');
  const bullets = lists.nth(0).locator(':scope > li');
  const checklist = lists.nth(1).locator(':scope > li');

  await dragListItem(grab(1), bullets.last(), 'after');
  await expect(bullets).toHaveText([/^Contrôler$/, /^Archiver$/, /Préparer\s+Sous-étape/]);

  await dragListItem(grab(6), checklist.first(), 'before');
  await expect(checklist).toHaveText(['Envoyer', 'Vérifier']);
  const sent = checklist.first().getByRole('checkbox');
  await expect(sent).not.toBeChecked();
  await expect(checklist.last().getByRole('checkbox')).toBeChecked();
  await sent.click();
  await expect(sent).toBeChecked();
  await expect.poll(async () => (await (await page.request.get(`/api/entries/${id}`)).json()).content_md).toBe([
    '## Étapes', '', '- Contrôler', '- Archiver', '- Préparer', '  - Sous-étape', '',
    '## Vérifications', '', '- [x] Envoyer', '- [x] Vérifier',
  ].join('\n'));

  await page.reload();
  await expect(bullets).toHaveText([/^Contrôler$/, /^Archiver$/, /Préparer\s+Sous-étape/]);
  await expect(checklist).toHaveText(['Envoyer', 'Vérifier']);
  await expect(sent).toBeChecked();
});

test('réordonne les puces et les cases dans la source Markdown en mode Écrire', async ({ page }) => {
  await page.setViewportSize({ width: 1080, height: 980 });
  const intro = 'Le paragraphe au-dessus de la liste occupe plusieurs lignes à l’écran. '.repeat(3).trim();
  const id = await openListEntry(page, 'Réordonner en écriture', `${intro}\n\n- Première puce\n- [x] Vérifiée\n- [ ] À faire`);
  await editor(page).getByRole('button', { name: 'Écrire', exact: true }).click();
  const markdown = page.getByLabel('Contenu en Markdown');
  const grab = (index: number) => editor(page).getByRole('button', { name: `Déplacer l’élément ${index}`, exact: true });
  await expect(editor(page).getByRole('article', { name: 'Aperçu' })).toBeHidden();

  await dragListItem(grab(3), grab(1), 'before');
  await expect(markdown).toHaveValue(`${intro}\n\n- [ ] À faire\n- Première puce\n- [x] Vérifiée`);
  const lastLine = (await grab(3).boundingBox())!;
  const field = (await markdown.boundingBox())!;
  const targetPosition = { x: 42, y: lastLine.y - field.y + lastLine.height * 0.75 };
  await markdown.click({ position: targetPosition });
  expect(await markdown.evaluate((field: HTMLTextAreaElement) => {
    const lineStart = field.value.lastIndexOf('\n', field.selectionStart - 1) + 1;
    return field.value.slice(lineStart).split('\n')[0];
  })).toBe('- [x] Vérifiée');
  await grab(2).dragTo(markdown, { steps: 8, targetPosition });
  const reordered = `${intro}\n\n- [ ] À faire\n- [x] Vérifiée\n- Première puce`;
  await expect(markdown).toHaveValue(reordered);
  await expect(markdown).toBeFocused();

  await markdown.press('Control+End');
  await markdown.pressSequentially(' modifiée');
  await expect.poll(async () => (await (await page.request.get(`/api/entries/${id}`)).json()).content_md).toBe(`${reordered} modifiée`);
  await page.reload();
  await editor(page).getByRole('button', { name: 'Écrire', exact: true }).click();
  await expect(markdown).toHaveValue(`${reordered} modifiée`);
});

test('une carte se déplace d’une colonne à l’autre au glisser-déposer', async ({ page, request }) => {
  // Les colonnes et leur glisser-déposer sont ceux d'un projet : « Tout » montre une liste rangée.
  await request.post('/api/projects', { data: { name: 'Chantier glisser', color: '#2f9e6f' } });
  await page.reload();
  await page.getByRole('group', { name: 'Filtrer par projet' }).getByRole('button', { name: /Chantier glisser/ }).click();
  await showTasks(page);
  await expect(board(page).getByRole('heading', { name: /^En cours/ })).toBeVisible();
  await page.getByLabel('Nouvelle tâche').fill('Carte à glisser');
  await page.getByLabel('Nouvelle tâche').press('Enter');

  const card = board(page).locator('.card', { hasText: 'Carte à glisser' });
  await expect(card).toBeVisible();

  // Le glisser-déposer HTML5 ne se rejoue pas à la souris : on émet les
  // événements natifs avec un DataTransfer partagé, comme le ferait le navigateur.
  await page.evaluate(() => {
    const source = [...document.querySelectorAll('.card')].find((c) =>
      c.textContent?.includes('Carte à glisser')
    )!;
    const target = [...document.querySelectorAll('.column')].find((c) =>
      c.querySelector('h2')?.textContent?.includes('En cours')
    )!;
    const dataTransfer = new DataTransfer();
    const fire = (el: Element, type: string) =>
      el.dispatchEvent(new DragEvent(type, { dataTransfer, bubbles: true, cancelable: true }));
    fire(source, 'dragstart');
    fire(target, 'dragover');
    fire(target, 'drop');
  });

  const doing = board(page).locator('.column', { has: page.getByRole('heading', { name: /En cours/ }) });
  await expect(doing.locator('.card', { hasText: 'Carte à glisser' })).toBeVisible();

  await page.reload();
  await expect(doing.locator('.card', { hasText: 'Carte à glisser' })).toBeVisible();
});

test('cocher une tâche la barre et la range dans Terminé', async ({ page }) => {
  await showTasks(page);
  await page.getByLabel('Nouvelle tâche').fill('À cocher');
  await page.getByLabel('Nouvelle tâche').press('Enter');

  await board(page).getByLabel('Terminer À cocher').click();

  const done = board(page).locator('.column', { has: page.getByRole('heading', { name: /Terminé/ }) });
  const completedCard = done.locator('.card', { hasText: 'À cocher' });
  await expect(completedCard).toBeHidden();
  await done.getByRole('button', { name: 'Afficher les tâches terminées (1)' }).click();
  await expect(completedCard).toBeVisible();
  await expect(completedCard).toHaveClass(/is-done/);
});

test('joindre un fichier à une entrée puis le récupérer', async ({ page }) => {
  await newEntry(page, 'Avec pièce jointe');

  await page.getByLabel('Joindre un fichier', { exact: true }).setInputFiles({
    name: 'devis.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from('montant : 1200 euros'),
  });

  const link = editor(page).getByRole('link', { name: 'devis.txt' });
  await expect(link).toBeVisible();
  await expect(journal(page).getByText('Avec pièce jointe')).toBeVisible();

  const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
  expect(download.suggestedFilename()).toBe('devis.txt');

  page.once('dialog', (dialog) => dialog.accept());
  await editor(page).getByLabel('Supprimer devis.txt').click();
  await expect(link).toBeHidden();
});

test('affiche un fichier joint directement dans l’app', async ({ page }) => {
  await newEntry(page, 'Aperçu intégré');

  await page.getByLabel('Joindre un fichier', { exact: true }).setInputFiles({
    name: 'notes.md',
    mimeType: 'text/markdown',
    buffer: Buffer.from('# Compte rendu\n\nDeux points à retenir'),
  });
  await expect(editor(page).getByRole('link', { name: 'notes.md' })).toBeVisible();

  await editor(page).getByRole('button', { name: 'Aperçu de notes.md' }).click();

  const viewer = page.getByRole('dialog', { name: 'Aperçu de notes.md' });
  await expect(viewer).toBeVisible();
  await expect(viewer.getByText('Deux points à retenir')).toBeVisible();
  // Le corps est servi en `inline`, pas en pièce jointe à télécharger.
  const downloadHref = await viewer.getByRole('link', { name: 'Télécharger' }).getAttribute('href');
  const response = await page.request.get(`${page.url().replace(/\/$/, '')}${downloadHref}/preview`);
  expect(response.ok()).toBe(true);
  expect(response.headers()['content-disposition']).toMatch(/^inline; /);

  await viewer.getByRole('button', { name: 'Fermer' }).click();
  await expect(viewer).toBeHidden();
});

test('la recherche filtre le journal et les tâches d’un coup', async ({ page }) => {
  await newEntry(page, 'Dossier ravalement');
  await showTasks(page);
  await page.getByLabel('Nouvelle tâche').fill('Devis ravalement');
  await page.getByLabel('Nouvelle tâche').press('Enter');
  await expect(board(page).getByRole('button', { name: 'Devis ravalement', exact: true })).toBeVisible();

  await page.getByLabel('Rechercher').fill('ravalement');

  await expect(board(page).getByRole('button', { name: 'Devis ravalement', exact: true })).toBeVisible();
  await expect(board(page).getByText('Créer mes projets')).toBeHidden();
  await showNotes(page);
  await expect(journal(page).getByText('Dossier ravalement')).toBeVisible();
  await expect(journal(page).getByText('Comment ça marche')).toBeHidden();
});

test('filtrer par projet restreint les deux colonnes', async ({ page }) => {
  const filters = page.getByRole('group', { name: 'Filtrer par projet' });
  await filters.getByRole('button', { name: /Pro/ }).click();

  await expect(journal(page).getByText('Comment ça marche')).toBeHidden();
  await showTasks(page);
  await expect(board(page).getByText('Prendre en main WorkLogs')).toBeVisible();
  await expect(board(page).getByText('Créer mes projets')).toBeHidden();

  await filters.getByRole('button', { name: 'Tout' }).click();
  await showNotes(page);
  await expect(journal(page).getByText('Comment ça marche')).toBeVisible();
});

test('le thème choisi est retenu', async ({ page }) => {
  await page.getByLabel('Changer de thème').click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');

  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
});

test('à l’impression, seule la fiche reste', async ({ page }) => {
  await newEntry(page, 'Rapport à imprimer', '## Résumé\n\nTout va bien.\n\n> Point clé à retenir.');

  await page.emulateMedia({ media: 'print' });

  await expect(page.locator('header.head')).toBeHidden();
  await expect(journal(page)).toBeHidden();
  await expect(board(page)).toBeHidden();
  await expect(page.locator('.print-title')).toHaveText('Rapport à imprimer');
  await expect(editor(page).getByRole('heading', { name: 'Résumé' })).toBeVisible();

  // Sur papier, le gris clair de l'écran devient illisible.
  await expect(editor(page).locator('blockquote')).toHaveCSS('color', 'rgb(51, 51, 51)');
});

test('supprimer une entrée ouvre la suivante', async ({ page }) => {
  await newEntry(page, 'Entrée éphémère');

  page.once('dialog', (dialog) => dialog.accept());
  await editor(page).getByRole('button', { name: 'Supprimer' }).click();

  await expect(journal(page).getByText('Entrée éphémère')).toBeHidden();
  await expect(title(page)).not.toHaveValue('Entrée éphémère');
  await expect(editor(page)).toBeVisible();
});
