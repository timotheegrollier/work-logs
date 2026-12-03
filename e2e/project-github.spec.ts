import { expect, test } from '@playwright/test';
import type { AppState, GithubList } from '../web/src/lib';

const projectName = 'Intégration GitHub E2E';
const repo = 'worklogs-fixtures/repository-with-a-long-name-for-the-github-panel';
const url = `https://github.com/${repo}/pull/42`;
const pullTitle = '#42 Déploiement de la recette';
const filePath = 'api/src/deployment/a-very-long-file-name-for-the-github-panel.ts';
const pullList: GithubList = {
  repo,
  section: 'pulls',
  items: [
    {
      id: '42', number: 42, title: 'Déploiement de la recette', url,
      state: 'ouverte', status: 'open', author: 'lea-reviewer', date: '2026-11-26T10:00:00Z',
      ref: 'feature/prepare-deployment-with-a-very-long-branch-name', baseRef: 'main',
      labels: [{ name: 'automatisation', color: '0969da' }],
      changedFiles: 1, additions: 12, deletions: 3, checksStatus: 'success', reviewDecision: 'approved',
    },
    {
      id: '41', number: 41, title: 'Prépare les données', url: `https://github.com/${repo}/pull/41`,
      state: 'fusionnée', status: 'merged', author: 'camille', date: '2026-11-25T10:00:00Z', ref: 'fixture',
    },
  ],
};

test('GitHub : filtre une PR, consulte ses vérifications et suit sa note dans une colonne redimensionnable', async ({ page, request, context }) => {
  const created = await request.post('/api/projects', { data: { name: projectName, github_repo: repo } });
  expect(created.ok()).toBe(true);
  const { id } = await created.json();

  try {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.route(`**/api/projects/${id}/github/pulls`, (route) => route.fulfill({ json: pullList }));
    let detailRequests = 0;
    await page.route(`**/api/projects/${id}/github/pulls/42`, (route) => {
      detailRequests++;
      return route.fulfill({ json: {
        body: 'Vérifier le déploiement avant la mise en production.',
        checks: [{ name: 'Validation de la recette', status: 'success', url: `https://github.com/${repo}/actions/runs/21` }],
        reviews: [{ author: 'camille', state: 'approved', date: '2026-11-26T10:30:00Z', url: null }],
        files: [{ path: filePath, status: 'modified', additions: 12, deletions: 3 }],
        checksCount: 1, reviewsCount: 1, filesCount: 1,
      } });
    });
    await page.addInitScript(() => {
      localStorage.setItem('worklogs-show-procedures', '0');
    });
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.goto('/');
    await page.getByRole('group', { name: 'Filtrer par projet' }).getByRole('button', { name: projectName }).click();
    await page.getByRole('group', { name: 'Panneaux latéraux' }).getByRole('button', { name: 'GitHub', exact: true }).click();

    const panel = page.getByRole('region', { name: `GitHub du projet ${projectName}` });
    const open = panel.getByRole('link', { name: pullTitle });
    const merged = panel.getByRole('link', { name: '#41 Prépare les données' });
    const filter = panel.getByRole('combobox', { name: 'Filtrer par état' });
    const search = panel.getByRole('searchbox', { name: 'Rechercher dans Pull requests' });
    await expect(open).toHaveAttribute('href', url);
    expect(detailRequests).toBe(0);

    await filter.selectOption('merged');
    await expect(merged).toBeVisible();
    await expect(open).toHaveCount(0);
    await filter.selectOption('');
    await search.fill('DEPLOIEMENT');
    await expect(open).toBeVisible();
    await expect(merged).toHaveCount(0);
    await expect(panel.getByText('1/2 résultat', { exact: true })).toBeVisible();
    await panel.getByRole('button', { name: `Copier le lien de ${pullTitle}` }).click();
    await expect(panel.getByText('Lien copié.', { exact: true })).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(url);

    const details = panel.getByRole('button', { name: `Détails de ${pullTitle}` });
    await details.click();
    await expect(details).toHaveAttribute('aria-expanded', 'true');
    await expect(panel.getByRole('link', { name: 'Validation de la recette' })).toBeVisible();
    await expect(panel.getByText(filePath, { exact: true })).toBeVisible();
    expect(detailRequests).toBe(1);

    const edge = page.getByRole('separator', { name: 'Redimensionner la colonne GitHub' });
    const sidebar = page.locator('#workspace-github');
    await edge.press('Home');
    await expect(sidebar).toHaveCSS('width', '120px');
    await page.getByRole('button', { name: 'Changer de thème' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    await expect(panel.getByRole('button', { name: 'Releases' })).toBeVisible();
    const layout = await panel.evaluate((element) => {
      const { left, right } = element.getBoundingClientRect();
      return {
        fitsDocument: document.documentElement.scrollWidth <= document.documentElement.clientWidth,
        fitsPanel: element.scrollWidth <= element.clientWidth,
        controlsInside: [...element.querySelectorAll('button, a, input, select')]
          .filter((control) => control.getClientRects().length > 0)
          .every((control) => {
            const bounds = control.getBoundingClientRect();
            return bounds.left >= left - 1 && bounds.right <= right + 1;
          }),
      };
    });
    expect(layout).toEqual({ fitsDocument: true, fitsPanel: true, controlsInside: true });
    await edge.press('End');
    await expect(sidebar).toHaveCSS('width', '600px');

    const taskResponse = page.waitForResponse((response) => (
      response.url().endsWith('/api/tasks') && response.request().method() === 'POST'
    ));
    await panel.getByRole('button', { name: `Suivre ${pullTitle} comme tâche` }).click();
    const task = await taskResponse;
    expect(task.ok()).toBe(true);
    const { entry_id } = await task.json();
    await expect(page.getByLabel('Titre de l’entrée')).toHaveValue(pullTitle);
    const entry = await (await request.get(`/api/entries/${entry_id}`)).json();
    expect(entry.content_md).toBe(`[${pullTitle}](${url})`);
    await expect(panel.getByRole('button', { name: `Ouvrir la tâche ${pullTitle}` })).toBeVisible();
  } finally {
    const state: AppState = await (await request.get('/api/state')).json();
    for (const task of state.tasks.filter((task) => task.project_id === id)) {
      if (task.entry_id) await request.delete(`/api/entries/${task.entry_id}`);
      else await request.delete(`/api/tasks/${task.id}`);
    }
    await request.delete(`/api/projects/${id}`);
  }
});

test('GitHub : seule la colonne défile sur une longue liste de pull requests', async ({ page, request }) => {
  const created = await request.post('/api/projects', { data: { name: projectName, github_repo: repo } });
  expect(created.ok()).toBe(true);
  const { id } = await created.json();

  try {
    await page.setViewportSize({ width: 1440, height: 770 });
    await page.addInitScript(() => {
      localStorage.setItem('worklogs-show-github', '1');
      localStorage.setItem('worklogs-show-procedures', '0');
    });
    await page.route(`**/api/projects/${id}/github/pulls`, (route) => route.fulfill({ json: {
      ...pullList,
      items: Array.from({ length: 30 }, (_, index) => {
        const number = index + 1;
        return {
          ...pullList.items[0],
          id: String(number),
          number,
          title: `Déploiement ${number}`,
          url: `https://github.com/${repo}/pull/${number}`,
          comments: 2,
        };
      }),
    } }));
    await page.goto('/');
    await page.getByRole('group', { name: 'Filtrer par projet' }).getByRole('button', { name: projectName }).click();

    const sidebar = page.locator('#workspace-github');
    const lastPull = sidebar.getByRole('link', { name: '#30 Déploiement 30' });
    await expect(lastPull).toBeAttached();

    expect(await sidebar.evaluate((element) => element.scrollHeight > element.clientHeight)).toBe(true);
    // Les libellés masqués des compteurs et des branches suivent les cartes, même hors écran.
    expect(await page.evaluate(() => {
      const documentScroller = document.scrollingElement!;
      return documentScroller.scrollHeight - documentScroller.clientHeight;
    })).toBe(0);

    await sidebar.hover();
    await page.mouse.wheel(0, 300);
    await expect.poll(() => sidebar.evaluate((element) => element.scrollTop)).toBeGreaterThan(0);
    await lastPull.scrollIntoViewIfNeeded();
    await expect(lastPull).toBeInViewport();
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
  } finally {
    await request.delete(`/api/projects/${id}`);
  }
});

test('GitHub : publie sur une PR et une issue, puis confirme une fusion qui compacte les commits', async ({ page, request }) => {
  const name = 'Actions GitHub E2E';
  const created = await request.post('/api/projects', { data: { name, github_repo: repo } });
  expect(created.ok()).toBe(true);
  const { id } = await created.json();
  const headSha = 'a'.repeat(40);
  const issueTitle = '#8 Préparer la documentation';
  const issueUrl = `https://github.com/${repo}/issues/8`;
  const calls: { method: string; body: unknown }[] = [];

  try {
    await page.route(`**/api/projects/${id}/github/pulls`, (route) => route.fulfill({ json: pullList }));
    await page.route(`**/api/projects/${id}/github/pulls/42`, (route) => route.fulfill({ json: {
      body: null, headSha, status: 'open', mergeMethods: ['merge', 'squash'],
      checks: [], reviews: [], files: [],
      checksCount: 0, reviewsCount: 0, filesCount: 0,
    } }));
    await page.route(`**/api/projects/${id}/github/issues`, (route) => route.fulfill({ json: {
      repo, section: 'issues', items: [{ id: '8', number: 8, title: 'Préparer la documentation', url: issueUrl, state: 'fermée', author: null, date: null, ref: null, comments: 0 }],
    } }));
    await page.route(`**/api/projects/${id}/github/issues/*/comments`, (route) => {
      const request = route.request();
      const number = request.url().split('/').at(-2);
      calls.push({ method: `${request.method()} ${number}`, body: request.postDataJSON() });
      return route.fulfill({ status: 201, json: { url: `${number === '42' ? url : issueUrl}#issuecomment-1` } });
    });
    await page.route(`**/api/projects/${id}/github/pulls/42/merge`, (route) => {
      const request = route.request();
      calls.push({ method: `${request.method()} fusion`, body: request.postDataJSON() });
      return route.fulfill({ json: { merged: true, sha: 'b'.repeat(40) } });
    });
    await page.addInitScript(() => {
      localStorage.setItem('worklogs-show-github', '1');
      localStorage.setItem('worklogs-show-procedures', '0');
    });
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.goto('/');
    await page.getByRole('group', { name: 'Filtrer par projet' }).getByRole('button', { name }).click();
    const panel = page.getByRole('region', { name: `GitHub du projet ${name}` });

    await panel.getByRole('button', { name: `Commenter ${pullTitle}` }).click();
    await panel.getByRole('textbox', { name: 'Commentaire' }).fill('Recette validée.');
    await panel.getByRole('button', { name: 'Publier le commentaire' }).click();
    await expect(panel.getByRole('link', { name: 'Voir le commentaire sur GitHub' })).toHaveAttribute('href', `${url}#issuecomment-1`);

    await panel.getByRole('button', { name: 'Issues', exact: true }).click();
    await panel.getByRole('button', { name: `Commenter ${issueTitle}` }).click();
    await panel.getByRole('textbox', { name: 'Commentaire' }).fill('Documentation prête.');
    await panel.getByRole('button', { name: 'Publier le commentaire' }).click();
    await expect(panel.getByRole('link', { name: 'Voir le commentaire sur GitHub' })).toHaveAttribute('href', `${issueUrl}#issuecomment-1`);

    await panel.getByRole('button', { name: 'Pull requests' }).click();
    await panel.getByRole('button', { name: `Détails de ${pullTitle}` }).click();
    await panel.getByRole('button', { name: 'Fusionner et compacter' }).click();
    const prompt = panel.getByRole('group', { name: `Fusionner et compacter « ${pullTitle} » dans main ?` });
    await expect(prompt).toBeVisible();
    expect(calls).toHaveLength(2);
    await prompt.getByRole('button', { name: 'Confirmer la fusion' }).click();
    await expect(panel.getByText(`« ${pullTitle} » a été fusionnée.`)).toBeVisible();
    await expect(panel.getByRole('listitem').filter({ has: page.getByRole('link', { name: pullTitle }) })
      .getByText('Fusionnée', { exact: true })).toBeVisible();
    expect(calls).toEqual([
      { method: 'POST 42', body: { repo, body: 'Recette validée.' } },
      { method: 'POST 8', body: { repo, body: 'Documentation prête.' } },
      { method: 'PUT fusion', body: { repo, method: 'squash', sha: headSha } },
    ]);
  } finally {
    await request.delete(`/api/projects/${id}`);
  }
});
