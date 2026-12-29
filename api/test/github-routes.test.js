import { test } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import http from 'node:http';
import express from 'express';
import { registerGithubRoutes } from '../src/github-routes.js';
import { startApi } from './helpers.js';
import { createGithubPullReader, createGithubRepoReader, createGithubWriter } from '../src/github-links.js';

const address = 'https://github.com/Murgat-Ingenierie/deployer';

async function serverFor(read) {
  const app = express();
  registerGithubRoutes(app, { read });
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  return { url: `http://127.0.0.1:${server.address().port}/api/github/link?url=${encodeURIComponent(address)}`,
    close: () => new Promise((resolve) => { server.close(resolve); server.closeIdleConnections(); }) };
}

test('la route GitHub est enregistrée sur l’API et valide l’adresse avant gh', async () => {
  const api = await startApi();
  try {
    const result = await api.get('/api/github/link?url=https%3A%2F%2Fevil.example%2Frepo');
    assert.equal(result.status, 400);
    assert.equal(result.body.code, 'GITHUB_INVALID_URL');
  } finally { await api.close(); }
});

test('la route GitHub livre un extrait privé à WorkLogs local et interdit sa mise en cache', async () => {
  const server = await serverFor(async (url, { signal }) => {
    assert.equal(url, address);
    assert.equal(signal.aborted, false);
    return { url, text: 'Déploiement des postes', private: true };
  });
  try {
    const response = await fetch(server.url);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    assert.deepEqual(await response.json(), { url: address, text: 'Déploiement des postes', private: true });
  } finally { await server.close(); }
});

test('la route GitHub bloque une page distante et un hôte non local avant de consulter le compte', async () => {
  let called = false;
  const server = await serverFor(async () => { called = true; return {}; });
  try {
    const response = await fetch(server.url, { headers: { 'Sec-Fetch-Site': 'cross-site' } });
    assert.equal(response.status, 403);
    assert.equal((await response.json()).code, 'GITHUB_LOCAL_ONLY');
    const foreignHost = await new Promise((resolve, reject) => {
      http.get(server.url, { headers: { Host: 'foreign.example' } }, (result) => {
        result.resume();
        resolve(result.statusCode);
      }).on('error', reject);
    });
    assert.equal(foreignHost, 403);
    assert.equal(called, false);
  } finally { await server.close(); }
});

test('la route GitHub conserve le refus d’accès précis et masque les erreurs internes', async () => {
  for (const [cause, status, code] of [
    [Object.assign(new Error('GitHub : connecte le compte local.'), { status: 401, code: 'GITHUB_AUTH_REQUIRED' }), 401, 'GITHUB_AUTH_REQUIRED'],
    [new Error('secret interne'), 502, 'GITHUB_READ_FAILED'],
    [Object.assign(new Error('secret interne'), { code: 1 }), 502, 'GITHUB_READ_FAILED'],
  ]) {
    const server = await serverFor(async () => { throw cause; });
    try {
      const response = await fetch(server.url);
      assert.equal(response.status, status);
      const body = await response.json();
      assert.equal(body.code, code);
      assert.doesNotMatch(body.error, /secret interne/);
    } finally { await server.close(); }
  }
});

test('les rubriques GitHub d’un projet relié sont servies sans cache', async () => {
  const api = await startApi();
  const calls = [];
  const app = express();
  registerGithubRoutes(app, { db: api.db, list: async (repo, section, { page }) => {
    calls.push([repo, section, page]);
    return { repo, section, items: [{ id: '1', title: 'Liste' }] };
  } });
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    const project = await api.post('/api/projects', { name: 'Déploiement', github_repo: 'a/b' });
    const response = await fetch(`${base}/api/projects/${project.body.id}/github/releases`);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    assert.deepEqual(await response.json(), { repo: 'a/b', section: 'releases', items: [{ id: '1', title: 'Liste' }] });
    const page = await fetch(`${base}/api/projects/${project.body.id}/github/commits?page=2`);
    assert.equal(page.status, 200);
    assert.deepEqual(calls, [['a/b', 'releases', undefined], ['a/b', 'commits', '2']]);

    const unlinked = await api.post('/api/projects', { name: 'Sans dépôt' });
    const notLinked = await fetch(`${base}/api/projects/${unlinked.body.id}/github/pulls`);
    assert.equal(notLinked.status, 409);
    assert.equal((await notLinked.json()).code, 'GITHUB_NOT_LINKED');

    const missing = await fetch(`${base}/api/projects/pr_inconnu/github/pulls`);
    assert.equal(missing.status, 404);
    assert.equal((await missing.json()).code, 'GITHUB_PROJECT_NOT_FOUND');
  } finally {
    await new Promise((resolve) => { server.close(resolve); server.closeIdleConnections(); });
    await api.close();
  }
});

test('l’aperçu, le fichier et le diff d’un dépôt relié passent avant la route des rubriques', async () => {
  const api = await startApi();
  const calls = [];
  const app = express();
  registerGithubRoutes(app, {
    db: api.db,
    overview: async (repo) => { calls.push(['overview', repo]); return { repo, readme: 'Consignes', tree: [] }; },
    file: async (repo, path) => { calls.push(['file', repo, path]); return { repo, path, text: 'code' }; },
    diff: async (repo, target, { signal }) => {
      assert.equal(signal.aborted, false);
      calls.push(['diff', repo, target]);
      return { repo, target, text: '-avant\n+après' };
    },
    list: async () => { throw new Error('rubrique inattendue'); },
  });
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    const project = await api.post('/api/projects', { name: 'Déploiement', github_repo: 'a/b' });
    const id = project.body.id;
    const overview = await fetch(`${base}/api/projects/${id}/github/overview`);
    assert.equal(overview.status, 200);
    assert.equal(overview.headers.get('cache-control'), 'no-store');
    assert.deepEqual(await overview.json(), { repo: 'a/b', readme: 'Consignes', tree: [] });

    const file = await fetch(`${base}/api/projects/${id}/github/file?path=${encodeURIComponent('src/app.js')}`);
    assert.equal(file.status, 200);
    assert.deepEqual(await file.json(), { repo: 'a/b', path: 'src/app.js', text: 'code' });

    const url = `${base}/api/projects/${id}/github/diff?target=pull%2F42&repo=autre%2Fdepot`;
    const remote = await fetch(url, { headers: { 'Sec-Fetch-Site': 'cross-site' } });
    assert.equal(remote.status, 403);
    const diff = await fetch(url);
    assert.equal(diff.status, 200);
    assert.equal(diff.headers.get('cache-control'), 'no-store');
    assert.deepEqual(await diff.json(), { repo: 'a/b', target: 'pull/42', text: '-avant\n+après' });
    assert.deepEqual(calls, [['overview', 'a/b'], ['file', 'a/b', 'src/app.js'], ['diff', 'a/b', 'pull/42']]);

    const unlinked = await api.post('/api/projects', { name: 'Sans dépôt' });
    const denied = await fetch(`${base}/api/projects/${unlinked.body.id}/github/diff?target=pull%2F42`);
    assert.equal(denied.status, 409);
    const refused = await fetch(`${base}/api/projects/${unlinked.body.id}/github/overview`);
    assert.equal(refused.status, 409);
    assert.equal((await refused.json()).code, 'GITHUB_NOT_LINKED');
  } finally {
    await new Promise((resolve) => { server.close(resolve); server.closeIdleConnections(); });
    await api.close();
  }
});

test('la vraie lecture par rubrique refuse une rubrique inconnue avec un message français', async () => {
  const api = await startApi();
  const app = express();
  registerGithubRoutes(app, { db: api.db, list: createGithubRepoReader({ execFile: async () => { throw new Error('gh ne doit pas être appelé'); } }) });
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  try {
    const project = await api.post('/api/projects', { name: 'Déploiement', github_repo: 'a/b' });
    const response = await fetch(`http://127.0.0.1:${server.address().port}/api/projects/${project.body.id}/github/wiki`);
    assert.equal(response.status, 404);
    assert.equal((await response.json()).code, 'GITHUB_UNKNOWN_SECTION');
  } finally {
    await new Promise((resolve) => { server.close(resolve); server.closeIdleConnections(); });
    await api.close();
  }
});

test('le détail GitHub résout le dépôt du projet et bloque les appels non locaux ou invalides', async () => {
  const api = await startApi();
  const calls = [];
  const app = express();
  const pull = createGithubPullReader({ execFile: async (_file, args, { signal }) => {
    assert.equal(signal.aborted, false);
    calls.push(args.slice(8));
    const pullRequest = args.at(-1) === 'number=7' ? { body: 'Déploiement', changedFiles: 1,
      files: { nodes: [{ path: 'script.sh', additions: 1, deletions: 0, changeType: 'ADDED' }] } } : null;
    return { stdout: JSON.stringify({ data: { repository: { pullRequest } } }) };
  } });
  registerGithubRoutes(app, { db: api.db, pull });
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  try {
    const project = await api.post('/api/projects', { name: 'Déploiement', github_repo: 'a/b' });
    const unlinked = await api.post('/api/projects', { name: 'Sans dépôt' });
    const path = (id, number) => `http://127.0.0.1:${server.address().port}/api/projects/${id}/github/pulls/${number}`;
    const validPath = path(project.body.id, 7);
    const remote = await fetch(validPath, { headers: { 'Sec-Fetch-Site': 'cross-site' } });
    assert.equal(remote.status, 403);
    assert.equal((await remote.json()).code, 'GITHUB_LOCAL_ONLY');
    for (const [url, status, code] of [
      [path(project.body.id, '7%2Ffiles'), 400, 'GITHUB_INVALID_PULL'],
      [path(unlinked.body.id, 7), 409, 'GITHUB_NOT_LINKED'],
      [path('projet-inconnu', 7), 404, 'GITHUB_PROJECT_NOT_FOUND'],
    ]) {
      const response = await fetch(url);
      assert.equal(response.status, status);
      assert.equal((await response.json()).code, code);
    }
    assert.deepEqual(calls, []);

    const missing = await fetch(path(project.body.id, 8));
    assert.equal(missing.status, 404);
    assert.equal((await missing.json()).code, 'GITHUB_NOT_FOUND');
    const response = await fetch(validPath);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    assert.deepEqual(await response.json(), {
      body: 'Déploiement', headSha: null, status: null, mergeMethods: null,
      checks: [], reviews: [], files: [{ path: 'script.sh', additions: 1, deletions: 0, status: 'added' }],
      checksCount: 0, reviewsCount: 0, filesCount: 1,
    });
    assert.deepEqual(calls, ['8', '7'].map((number) => ['--raw-field', 'owner=a', '--raw-field', 'repo=b', '--field', `number=${number}`]));
  } finally {
    await new Promise((resolve) => { server.close(resolve); server.closeIdleConnections(); });
    await api.close();
  }
});

const headSha = 'a'.repeat(40);
const mergeSha = 'b'.repeat(40);

async function githubWrites(t, execFile) {
  const api = await startApi();
  const project = (await api.post('/api/projects', { name: 'Déploiement', github_repo: 'a/b' })).body;
  const app = express();
  app.use(express.json());
  registerGithubRoutes(app, { db: api.db, writer: createGithubWriter({ execFile, auth: async () => ({ GH_TOKEN: 'compte-test' }) }) });
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(async () => {
    await new Promise((resolve) => { server.close(resolve); server.closeIdleConnections(); });
    await api.close();
  });
  const origin = `http://127.0.0.1:${server.address().port}`;
  const path = `${origin}/api/projects/${project.id}/github`;
  const request = async (method, endpoint, data, headers = {}) => {
    const result = await fetch(path + endpoint, { method, headers: { 'Content-Type': 'application/json', Origin: origin, ...headers },
      body: JSON.stringify({ repo: 'a/b', ...data }) });
    return { status: result.status, cache: result.headers.get('cache-control'), body: await result.json() };
  };
  return {
    merge: (data, headers, number = 7) => request('PUT', `/pulls/${number}/merge`, { method: 'merge', sha: headSha, ...data }, headers),
    comment: (number, data, headers) => request('POST', `/issues/${number}/comments`, data, headers),
    relink: (github_repo) => api.put(`/api/projects/${project.id}`, { github_repo }),
  };
}

test('la fusion GitHub transmet le commit attendu et la méthode choisie au compte actif dans WorkLogs', async (t) => {
  const calls = [];
  const { merge } = await githubWrites(t, async (file, args, { env, signal }, input) => {
    assert.equal(file, 'gh');
    assert.equal(env.GH_TOKEN, 'compte-test');
    assert.equal(signal.aborted, false);
    calls.push([args, JSON.parse(input)]);
    return { stdout: JSON.stringify({ merged: true, sha: mergeSha, message: 'Donnée distante' }) };
  });
  for (const method of ['merge', 'squash']) {
    assert.deepEqual(await merge({ method, repo: 'A/B' }), { status: 200, cache: 'no-store', body: { merged: true, sha: mergeSha } });
  }
  assert.deepEqual(calls, ['merge', 'squash'].map((method) => [[
    'api', '--hostname', 'github.com', '--method', 'PUT', '/repos/a/b/pulls/7/merge',
    '--header', 'Accept: application/vnd.github+json', '--header', 'Content-Type: application/json', '--input', '-',
  ], { merge_method: method, sha: headSha }]));
});

test('la même route publie un commentaire Markdown sur la discussion d’un ticket ou d’une PR', async (t) => {
  const calls = [];
  const body = '    du code indenté\n\n**Merci** @equipe\n';
  const { comment } = await githubWrites(t, async (_file, args, _options, input) => {
    calls.push([args[4], args[5], args.slice(-2), JSON.parse(input)]);
    const page = args[5].includes('/7/') ? 'pull/7' : 'issues/21';
    return { stdout: JSON.stringify({ html_url: `https://github.com/a/b/${page}#issuecomment-1` }) };
  });
  for (const [number, page] of [[7, 'pull/7'], [21, 'issues/21']]) {
    assert.deepEqual(await comment(number, { body }), { status: 201, cache: 'no-store',
      body: { url: `https://github.com/a/b/${page}#issuecomment-1` } });
  }
  assert.deepEqual(calls, [7, 21].map((number) => ['POST', `/repos/a/b/issues/${number}/comments`, ['--input', '-'], { body }]));
});

test('les écritures GitHub refusent une provenance distante, un dépôt changé et les entrées invalides avant gh', async (t) => {
  let executions = 0;
  const { merge, comment, relink } = await githubWrites(t, async () => { executions += 1; });
  for (const [result, status, code] of [
    [await merge({}, { 'Sec-Fetch-Site': 'cross-site' }), 403, 'GITHUB_LOCAL_ONLY'],
    [await comment(21, { body: 'Merci' }, { Origin: 'https://other.example' }), 403, 'GITHUB_LOCAL_ONLY'],
    [await merge({}, {}, '7%2F8'), 400, 'GITHUB_INVALID_PULL'],
    [await merge({ method: 'rebase' }), 400, 'GITHUB_INVALID_MERGE_METHOD'],
    [await merge({ sha: ['a'.repeat(40)] }), 400, 'GITHUB_INVALID_SHA'],
    [await comment(0, { body: 'Merci' }), 400, 'GITHUB_INVALID_ISSUE'],
    [await comment(21, { body: ' \n ' }), 400, 'GITHUB_INVALID_COMMENT'],
    [await comment(21, { body: 'a'.repeat(65_537) }), 400, 'GITHUB_INVALID_COMMENT'],
  ]) {
    assert.equal(result.status, status);
    assert.equal(result.body.code, code);
  }
  assert.equal((await relink('a/c')).status, 200);
  assert.equal((await merge({})).body.code, 'GITHUB_REPO_CHANGED');
  assert.equal((await comment(21, { body: 'Merci' })).body.code, 'GITHUB_REPO_CHANGED');
  assert.equal(executions, 0);
});

test('GitHub signale une fusion périmée ou interdite et un commentaire refusé sans exposer la sortie de gh', async (t) => {
  const { merge, comment } = await githubWrites(t, async (_file, args) => {
    const upstream = { 7: 409, 8: 405, 9: 422, 21: 403, 22: 410, 23: 422 }[args[5].split('/')[5]];
    throw Object.assign(new Error('gh a échoué'), { code: 1, stderr: `gh: détail confidentiel (HTTP ${upstream})` });
  });
  for (const [result, status, code] of [
    [await merge({}), 409, 'GITHUB_STALE_PULL'],
    [await merge({}, {}, 8), 405, 'GITHUB_MERGE_BLOCKED'],
    [await merge({}, {}, 9), 422, 'GITHUB_MERGE_BLOCKED'],
    [await comment(21, { body: 'Merci' }), 403, 'GITHUB_FORBIDDEN'],
    [await comment(22, { body: 'Merci' }), 410, 'GITHUB_COMMENT_CLOSED'],
    [await comment(23, { body: 'Merci' }), 422, 'GITHUB_COMMENT_REJECTED'],
  ]) {
    assert.equal(result.status, status);
    assert.equal(result.body.code, code);
    assert.doesNotMatch(result.body.error, /confidentiel/);
  }
});
