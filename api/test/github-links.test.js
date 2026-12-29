import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGithubDiffReader, createGithubFileReader, createGithubOverviewReader, createGithubPullReader, createGithubReader, createGithubRepoReader } from '../src/github-links.js';
import { normalizeGithubRepo } from '../src/github-repo.js';

const address = 'https://github.com/Murgat-Ingenierie/deployer';
const metadata = { private: true, description: 'Déploiement des postes', default_branch: 'main' };
const textFile = (text, path = 'README.md') => ({ type: 'file', path, encoding: 'base64', size: Buffer.byteLength(text), content: Buffer.from(text).toString('base64') });
const missing = () => Object.assign(new Error('gh: Not Found (HTTP 404)'), { stderr: 'gh: Not Found (HTTP 404)' });

function fixture(responses) {
  const calls = [];
  const read = createGithubReader({ execFile: async (file, args, options) => {
    assert.equal(file, 'gh');
    assert.deepEqual(args.slice(0, 5), ['api', '--hostname', 'github.com', '--method', 'GET']);
    assert.equal(options.timeout, 10_000);
    assert.equal(options.maxBuffer, 16 * 1024 * 1024);
    assert.equal(options.env.GH_PROMPT_DISABLED, '1');
    calls.push(args[5]);
    const response = responses[calls.length - 1];
    if (response instanceof Error) throw response;
    assert.notEqual(response, undefined, `appel inattendu ${args[5]}`);
    return { stdout: JSON.stringify(response) };
  } });
  return { read, calls };
}

test('GitHub lit un dépôt privé avec le compte local, son README et tous les noms de la racine', async () => {
  const files = Array.from({ length: 100 }, (_, index) => ({ name: `document-${index}.md`, type: 'file' }));
  const { read, calls } = fixture([metadata, files, textFile('Consignes privées\n' + 'x'.repeat(140_000) + 'Fin du README')]);
  const result = await read(address + '.git');
  assert.equal(result.private, true);
  assert.equal(result.url, address + '.git');
  assert.match(result.text, /Dépôt Murgat-Ingenierie\/deployer \(privé\)/);
  assert.match(result.text, /Consignes privées/);
  assert.match(result.text, /document-99\.md/);
  assert.match(result.text, /Fin du README$/);
  assert.deepEqual(calls, ['/repos/Murgat-Ingenierie/deployer', '/repos/Murgat-Ingenierie/deployer/contents?ref=main', '/repos/Murgat-Ingenierie/deployer/readme?ref=main']);
});

test('GitHub rend le contexte du dépôt lorsque ce dossier ne possède aucun README', async () => {
  const { read } = fixture([{ ...metadata, private: false }, [{ type: 'dir', name: 'src' }], missing()]);
  const result = await read(address);
  assert.equal(result.private, false);
  assert.match(result.text, /Dossier "src"/);
  assert.match(result.text, /Aucun README trouvé/);
});

test('GitHub résout une branche contenant une barre oblique avant de lire un fichier', async () => {
  const { read, calls } = fixture([metadata, [{ ref: 'refs/heads/feature' }, { ref: 'refs/heads/feature/deploy' }], textFile('const version = 4;\n', 'src/app.js')]);
  const result = await read(address + '/blob/feature/deploy/src/app.js#L1');
  assert.match(result.text, /Fichier src\/app.js, référence feature\/deploy/);
  assert.match(result.text, /const version = 4/);
  assert.equal(calls.at(-1), '/repos/Murgat-Ingenierie/deployer/contents/src/app.js?ref=feature%2Fdeploy');
});

test('GitHub lit un dossier depuis une étiquette et n’annonce que les fichiers réellement lus', async () => {
  const { read, calls } = fixture([metadata, [], [{ ref: 'refs/tags/v1.2' }], [{ name: 'guide.md', type: 'file' }], textFile('Manuel du déploiement', 'docs/README.md')]);
  const result = await read(address + '/tree/v1.2/docs');
  assert.equal(calls.at(-2), '/repos/Murgat-Ingenierie/deployer/contents/docs?ref=v1.2');
  assert.equal(calls.at(-1), '/repos/Murgat-Ingenierie/deployer/readme/docs?ref=v1.2');
  assert.match(result.text, /noms uniquement/);
  assert.match(result.text, /Manuel du déploiement/);
});

test('GitHub accepte une référence explicitement encodée et un commit sans recherche de branches', async () => {
  for (const [ref, expected] of [['feature%2Fdeploy', 'feature%2Fdeploy'], ['12abcdef', '12abcdef']]) {
    const { read, calls } = fixture([metadata, textFile('version = 1', 'config.ini')]);
    await read(address + `/blob/${ref}/config.ini?plain=1`);
    assert.equal(calls.at(-1), `/repos/Murgat-Ingenierie/deployer/contents/config.ini?ref=${expected}`);
    assert.equal(calls.length, 2);
  }
});

test('GitHub refuse les destinations et chemins non pris en charge avant toute commande', async () => {
  const { read, calls } = fixture([]);
  for (const url of [undefined, 'http://github.com/a/b', 'https://github.com.attacker.example/a/b', 'https://user:token@github.com/a/b',
    'https://github.com:444/a/b', 'https://github.com/a/b/issues/1', 'https://github.com/a/b/blob/main',
    'https://github.com/a/b/blob/main/%2E%2E%2Fx', 'https://github.com/a/b/blob/main/%00test', 'https://github.com/a/b/blob/main/x\\test']) {
    await assert.rejects(read(url), { status: 400 });
  }
  assert.deepEqual(calls, []);
});

test('GitHub refuse les fichiers binaires, les encodages illisibles et le texte non UTF-8', async () => {
  for (const [content, code] of [[textFile('\x00\x01binaire'), 'GITHUB_UNREADABLE'],
    [{ ...textFile('x'), content: '/w==' }, 'GITHUB_UNREADABLE'],
    [{ type: 'file', encoding: 'none', content: '' }, 'GITHUB_UNREADABLE']]) {
    const { read } = fixture([metadata, content]);
    await assert.rejects(read(address + '/blob/12abcdef/file'), { code });
  }
});

test('GitHub traduit les refus et les limites sans exposer les sorties de la commande', async () => {
  for (const [cause, code] of [
    [Object.assign(new Error('missing'), { code: 'ENOENT' }), 'GITHUB_UNAVAILABLE'],
    [Object.assign(new Error('gh auth login ghp_secret'), { stderr: 'gh auth login ghp_secret' }), 'GITHUB_AUTH_REQUIRED'],
    [missing(), 'GITHUB_NOT_FOUND'],
    // Ce que renvoie vraiment execFile : `code` est le code de sortie de gh.
    [Object.assign(new Error('Command failed: gh api'), { code: 1, stderr: 'gh: Not Found (HTTP 404)' }), 'GITHUB_NOT_FOUND'],
    [Object.assign(new Error('Command failed: gh api'), { code: 1, stderr: 'gh: Resource protected (HTTP 403)' }), 'GITHUB_FORBIDDEN'],
    [Object.assign(new Error('secret'), { stderr: 'HTTP 403 ghp_secret' }), 'GITHUB_FORBIDDEN'],
    [Object.assign(new Error('secret'), { killed: true }), 'GITHUB_TIMEOUT'],
    [Object.assign(new Error('secret'), { code: 'ERR_CHILD_PROCESS_STDIO_MAXBUFFER', killed: true }), 'GITHUB_TOO_LARGE'],
    [new Error('ghp_secret'), 'GITHUB_READ_FAILED'],
  ]) {
    const { read } = fixture([cause]);
    await assert.rejects(read(address), (failure) => failure.code === code && !failure.message.includes('ghp_secret'));
  }
});

test('GitHub arrête la commande lorsque la demande est annulée', async () => {
  const controller = new AbortController();
  let started;
  const pending = new Promise((resolve) => { started = resolve; });
  const read = createGithubReader({ execFile: (_file, _args, { signal }) => new Promise((_resolve, reject) => {
    signal.addEventListener('abort', () => reject(Object.assign(new Error('arrêt'), { name: 'AbortError' })), { once: true });
    started();
  }) });
  const result = read(address, { signal: controller.signal });
  await pending;
  controller.abort();
  await assert.rejects(result, { code: 'GITHUB_TIMEOUT' });
});

test('un dépôt relié accepte propriétaire/dépôt ou son lien et refuse le reste', () => {
  assert.equal(normalizeGithubRepo(' Murgat-Ingenierie/deployer '), 'Murgat-Ingenierie/deployer');
  assert.equal(normalizeGithubRepo('https://github.com/Murgat-Ingenierie/deployer.git'), 'Murgat-Ingenierie/deployer');
  assert.equal(normalizeGithubRepo('https://github.com/a/b/tree/main/docs'), 'a/b');
  assert.equal(normalizeGithubRepo(''), null);
  assert.equal(normalizeGithubRepo(null), null);
  for (const value of ['a', 'a/b/c', 'a/..', 'https://evil.example/a/b', 'https://github.com/a', 'a/b c', 42]) {
    assert.throws(() => normalizeGithubRepo(value), { code: 'GITHUB_INVALID_REPO', status: 400 }, value);
  }
});

function listFixture(responses) {
  const calls = [];
  const execFile = async (file, args, options) => {
    assert.equal(file, 'gh');
    assert.equal(options.env.GH_PROMPT_DISABLED, '1');
    assert.equal(options.env.GH_TOKEN, 'fake-local-account-token');
    calls.push(args);
    const response = responses[calls.length - 1];
    if (response instanceof Error) throw response;
    assert.notEqual(response, undefined, `appel inattendu ${args[5]}`);
    return { stdout: JSON.stringify(response) };
  };
  const options = { execFile, auth: async () => ({ GH_TOKEN: 'fake-local-account-token' }) };
  return { list: createGithubRepoReader(options), pull: createGithubPullReader(options), calls };
}

test('les rubriques d’un dépôt relié sont lues en lecture seule et bornées', async () => {
  const { list, calls } = listFixture([
    { data: { repository: { pullRequests: { nodes: [
      { id: 'PR_7', number: 7, title: 'Ajoute le déploiement', url: 'https://github.com/a/b/pull/7', state: 'MERGED',
        author: { login: 'timo' }, updatedAt: '2026-11-21T10:00:00Z', headRefName: 'feat', baseRefName: 'main', headRefOid: 'f'.repeat(40),
        labels: { nodes: [{ name: 'API', color: 'a1b2c3' }, { name: 'Important', color: '#bad' }, { name: '', color: 'a1b2c3' }] },
        assignees: { nodes: [{ login: 'ana' }, null] }, reviewDecision: 'APPROVED', mergeStateStatus: 'CLEAN',
        statusCheckRollup: { state: 'SUCCESS' }, comments: { totalCount: 2 }, changedFiles: 5, additions: 33, deletions: 8 },
      { id: 'PR_8', number: 8, title: 'Brouillon', url: 'https://evil.example/pull/8', state: 'OPEN', isDraft: true,
        updatedAt: '2026-11-22T10:00:00Z', headRefName: 'wip', statusCheckRollup: { state: 'PENDING' } },
      ...Array.from({ length: 30 }, (_, index) => ({ id: `PR_${index + 20}`, number: index + 20, state: 'CLOSED' })),
    ] } } } },
    [{ id: 3, number: 9, title: 'Bug', html_url: 'https://github.com/a/b/issues/9', state: 'open', user: { login: 'ana' },
      updated_at: '2026-11-19T08:00:00Z', labels: [{ name: 'bug', color: 'abcdef' }], assignees: [{ login: 'li' }], comments: 4 },
      { id: 4, number: 10, title: 'PR déguisée', pull_request: {}, state: 'open' }],
    { workflow_runs: [{ id: 5, run_number: 12, display_title: 'CI', name: 'Validation', html_url: 'https://github.com/a/b/actions/runs/5',
      status: 'completed', conclusion: 'failure', actor: { login: 'timo' }, created_at: '2026-11-18T09:00:00Z', head_branch: 'main', event: 'push' },
    { id: 6, run_number: 13, name: 'Tests', status: 'in_progress', conclusion: null }] },
    [{ sha: 'abc123', commit: { message: 'Corrige le rapport\n\nDétails', author: { name: 'Timo', date: '2026-11-17T07:00:00Z' } }, html_url: 'https://github.com/a/b/commit/abc123', author: { login: 'timo' } }],
    [{ id: 8, name: '', tag_name: 'v1.2.0', html_url: 'https://github.com/a/b/releases/tag/v1.2.0', draft: false, prerelease: true, author: { login: 'timo' }, published_at: '2026-11-16T06:00:00Z' }],
  ]);
  const pulls = await list('a/b', 'pulls');
  assert.equal(pulls.items.length, 30);
  assert.deepEqual(pulls.items[0], {
    id: 'PR_7', number: 7, title: 'Ajoute le déploiement', url: 'https://github.com/a/b/pull/7', state: 'fusionnée', status: 'merged',
    author: 'timo', date: '2026-11-21T10:00:00Z', ref: 'feat', baseRef: 'main', sha: 'f'.repeat(40),
    labels: [{ name: 'API', color: 'a1b2c3' }, { name: 'Important', color: null }], assignees: ['ana'], comments: 2,
    reviewDecision: 'approved', mergeStatus: 'clean', checksStatus: 'success', changedFiles: 5, additions: 33, deletions: 8,
  });
  assert.deepEqual(pulls.items.slice(1, 3).map((pr) => [pr.status, pr.url, pr.checksStatus]), [['draft', null, 'pending'], ['closed', null, null]]);
  assert.deepEqual(calls[0].slice(0, 7), ['api', '--hostname', 'github.com', '--method', 'POST', 'graphql', '--raw-field']);
  assert.match(calls[0][7], /^query=query\(/);
  assert.match(calls[0][7], /pullRequests\(first: 30/);
  assert.deepEqual(calls[0].slice(8), ['--raw-field', 'owner=a', '--raw-field', 'repo=b']);

  const issues = (await list('a/b', 'issues')).items;
  assert.equal(issues.length, 1);
  assert.deepEqual([issues[0].status, issues[0].labels, issues[0].assignees, issues[0].comments],
    ['open', [{ name: 'bug', color: 'abcdef' }], ['li'], 4]);
  assert.deepEqual((await list('a/b', 'actions')).items.map((run) => [run.title, run.state, run.status, run.ref, run.workflow, run.event]),
    [['CI', 'échouée', 'failure', 'main', 'Validation', 'push'], ['Tests', 'en cours', 'in_progress', null, 'Tests', null]]);
  assert.deepEqual((await list('a/b', 'commits')).items, [{ id: 'abc123', number: null, title: 'Corrige le rapport', url: 'https://github.com/a/b/commit/abc123', state: null, author: 'timo', date: '2026-11-17T07:00:00Z', ref: null, sha: 'abc123' }]);
  assert.deepEqual((await list('a/b', 'releases')).items, [{ id: '8', number: null, title: 'v1.2.0', url: 'https://github.com/a/b/releases/tag/v1.2.0', state: 'préversion', status: 'prerelease', author: 'timo', date: '2026-11-16T06:00:00Z', ref: 'v1.2.0' }]);
  assert.equal(calls.length, 5);
});

test('la liste des pull requests reste disponible via REST si GraphQL la refuse', async () => {
  const { list, calls } = listFixture([
    Object.assign(new Error('gh: Forbidden (HTTP 403)'), { code: 1 }),
    [{ id: 1, number: 7, title: 'Ajoute le déploiement', html_url: 'https://github.com/a/b/pull/7', state: 'closed',
      merged_at: '2026-11-20', user: { login: 'timo' }, updated_at: '2026-11-21T10:00:00Z', head: { ref: 'feat' }, base: { ref: 'main' } }],
  ]);
  assert.deepEqual((await list('a/b', 'pulls')).items[0], {
    id: '1', number: 7, title: 'Ajoute le déploiement', url: 'https://github.com/a/b/pull/7', state: 'fusionnée', status: 'merged',
    author: 'timo', date: '2026-11-21T10:00:00Z', ref: 'feat', baseRef: 'main', sha: null, labels: [], assignees: [], comments: null,
  });
  assert.match(calls[1][5], /^\/repos\/a\/b\/pulls\?state=all/);
});

test('le détail d’une PR réunit contrôles, avis et fichiers sans transmettre de diff', async () => {
  const timestamp = '2026-11-21T10:00:00Z';
  const headSha = 'c'.repeat(40);
  const { pull, calls } = listFixture([{ data: { repository: { mergeCommitAllowed: false, squashMergeAllowed: true, pullRequest: {
    headRefOid: headSha, state: 'OPEN', isDraft: false,
    body: 'Déploie le nouveau rapport.\n' + 'x'.repeat(9000), changedFiles: 42,
    files: { nodes: Array.from({ length: 42 }, (_, index) => ({ path: `src/file-${index}.js`, changeType: 'MODIFIED', additions: 2, deletions: 1 })) },
    reviews: { totalCount: 2, nodes: [{ author: { login: 'ana' }, state: 'CHANGES_REQUESTED', submittedAt: timestamp },
      { author: { login: 'timo' }, state: 'APPROVED', submittedAt: timestamp, url: 'https://github.com/a/b/pull/7#pullrequestreview-10' }] },
    statusCheckRollup: { contexts: { totalCount: 35, nodes: [
      { name: 'Tests', status: 'COMPLETED', conclusion: 'SUCCESS', url: 'https://github.com/a/b/runs/4', detailsUrl: 'https://ci.example/checks/1' },
      { context: 'Analyse', state: 'PENDING', targetUrl: 'https://ci.example/checks/2' },
      { context: 'Lien invalide', state: 'FAILURE', targetUrl: 'javascript:alert(1)' },
      { context: 'Lien avec identifiants', state: 'ERROR', targetUrl: 'https://user:password@ci.example/checks/4' },
    ] } },
  } } } }]);
  const result = await pull('a/b', '7');
  assert.equal(result.body.length <= 8000, true);
  assert.match(result.body, /Extrait tronqué/);
  assert.equal(result.headSha, headSha);
  assert.equal(result.status, 'open');
  assert.deepEqual(result.mergeMethods, ['squash']);
  assert.deepEqual(result.checks, [
    { name: 'Tests', status: 'success', url: 'https://github.com/a/b/runs/4' },
    { name: 'Analyse', status: 'pending', url: 'https://ci.example/checks/2' },
    { name: 'Lien invalide', status: 'failure', url: null },
    { name: 'Lien avec identifiants', status: 'error', url: null },
  ]);
  assert.deepEqual(result.reviews, [
    { author: 'timo', state: 'approved', date: timestamp, url: 'https://github.com/a/b/pull/7#pullrequestreview-10' },
    { author: 'ana', state: 'changes_requested', date: timestamp, url: null },
  ]);
  assert.equal(result.files.length, 30);
  assert.deepEqual(result.files[0], { path: 'src/file-0.js', status: 'modified', additions: 2, deletions: 1 });
  assert.deepEqual([result.checksCount, result.reviewsCount, result.filesCount], [35, 2, 42]);
  assert.match(calls[0][7], /pullRequest\(number: \$number\)/);
  assert.doesNotMatch(calls[0][7], /diff|patch|mutation/);
  assert.deepEqual(calls[0].slice(8), ['--raw-field', 'owner=a', '--raw-field', 'repo=b', '--field', 'number=7']);
  assert.equal(calls.length, 1);
});

test('le détail refuse les numéros invalides et signale une pull request absente', async () => {
  const { pull, calls } = listFixture([{ data: { repository: { pullRequest: null } } }]);
  for (const number of ['0', '-2', '2.5', '0007', '2147483648', '7/files']) {
    await assert.rejects(pull('a/b', number), { status: 400, code: 'GITHUB_INVALID_PULL' });
  }
  await assert.rejects(pull('a/b/../c', '7'), { status: 400, code: 'GITHUB_INVALID_REPO' });
  assert.equal(calls.length, 0);
  await assert.rejects(pull('a/b', '7'), { status: 404, code: 'GITHUB_NOT_FOUND' });
});

test('le détail traduit aussi un refus GraphQL NOT_FOUND sans réponse HTTP 404', async () => {
  const { pull } = listFixture([Object.assign(new Error('commande GitHub en échec'), {
    code: 1, stderr: 'gh: Could not resolve to a PullRequest with the number of 42.',
  })]);
  await assert.rejects(pull('a/b', '42'), { status: 404, code: 'GITHUB_NOT_FOUND' });
});

test('une rubrique inconnue ou un dépôt invalide est refusé avant gh', async () => {
  const { list, calls } = listFixture([]);
  await assert.rejects(list('a/b', 'secrets'), { code: 'GITHUB_UNKNOWN_SECTION', status: 404 });
  await assert.rejects(list('a/b/../c', 'pulls'), { code: 'GITHUB_INVALID_REPO', status: 400 });
  assert.deepEqual(calls, []);
});

test('les erreurs GitHub de la lecture par dépôt gardent leur code sans fuite de jeton', async () => {
  const { list } = listFixture([Object.assign(new Error('secret'), { stderr: 'HTTP 404 ghp_secret' })]);
  await assert.rejects(list('a/b', 'pulls'), (failure) => failure.code === 'GITHUB_NOT_FOUND' && !failure.message.includes('ghp_secret'));
});

function overviewFixture(responses) {
  const calls = [];
  const execFile = async (file, args) => {
    assert.equal(file, 'gh');
    calls.push(args[5]);
    const response = responses[calls.length - 1];
    if (response instanceof Error) throw response;
    assert.notEqual(response, undefined, `appel inattendu ${args[5]}`);
    return { stdout: JSON.stringify(response) };
  };
  return { calls, execFile };
}

test('l’aperçu d’un dépôt relié donne description, arborescence et README en entier', async () => {
  const files = [...Array.from({ length: 80 }, (_, index) => ({ name: `f${index}.js`, type: 'file' })), { name: 'src', type: 'dir' }];
  const { calls, execFile } = overviewFixture([metadata, files, textFile('# Déploiement\n' + 'x'.repeat(20_000)), [{ name: 'main' }, { name: 'preprod' }]]);
  const overview = createGithubOverviewReader({ execFile });
  const result = await overview('Murgat-Ingenierie/deployer');
  assert.equal(result.repo, 'Murgat-Ingenierie/deployer');
  assert.equal(result.private, true);
  assert.equal(result.description, 'Déploiement des postes');
  assert.equal(result.defaultBranch, 'main');
  assert.match(result.readme, /# Déploiement/);
  assert.equal(result.readme, '# Déploiement\n' + 'x'.repeat(20_000));
  assert.equal(result.tree.length, 81);
  assert.deepEqual(result.branches, ['main', 'preprod']);
  assert.deepEqual(calls, [
    '/repos/Murgat-Ingenierie/deployer',
    '/repos/Murgat-Ingenierie/deployer/contents?ref=main',
    '/repos/Murgat-Ingenierie/deployer/readme?ref=main',
    '/repos/Murgat-Ingenierie/deployer/branches?per_page=100',
  ]);
});

test('l’aperçu tolère un README absent mais refuse un dépôt invalide avant gh', async () => {
  const { calls, execFile } = overviewFixture([{ ...metadata, private: false, description: null }, [], missing(), []]);
  const overview = createGithubOverviewReader({ execFile });
  const result = await overview('a/b');
  assert.equal(result.readme, null);
  assert.equal(result.description, null);
  assert.deepEqual(result.tree, []);
  assert.deepEqual(result.branches, []);
  await assert.rejects(overview('pas un dépôt'), { code: 'GITHUB_INVALID_REPO', status: 400 });
  assert.equal(calls.length, 4);
});

test('la lecture d’un fichier du dépôt relié suit sa branche par défaut sans couper le texte', async () => {
  const { calls, execFile } = overviewFixture([textFile('const x = 1;\n' + 'y'.repeat(20000), 'src/app.js')]);
  const file = createGithubFileReader({ execFile });
  const result = await file('Murgat-Ingenierie/deployer', 'src/app.js');
  assert.equal(result.repo, 'Murgat-Ingenierie/deployer');
  assert.equal(result.path, 'src/app.js');
  assert.match(result.text, /const x = 1;/);
  assert.equal(result.text, 'const x = 1;\n' + 'y'.repeat(20000));
  assert.deepEqual(calls, [
    '/repos/Murgat-Ingenierie/deployer/contents/src/app.js',
  ]);
});

test('un chemin de dossier est listé, noms seuls, plutôt que lu comme un fichier', async () => {
  const { calls, execFile } = overviewFixture([[{ name: 'app.js', type: 'file' }, { name: 'lib', type: 'dir' }]]);
  const file = createGithubFileReader({ execFile });
  const result = await file('Murgat-Ingenierie/deployer', 'src/components/');
  assert.equal(result.repo, 'Murgat-Ingenierie/deployer');
  assert.equal(result.path, 'src/components');
  assert.match(result.text, /Contenu de src\/components/);
  assert.match(result.text, /Fichier "app\.js"/);
  assert.match(result.text, /Dossier "lib"/);
  assert.match(result.text, /noms uniquement/);
  assert.deepEqual(calls, [
    '/repos/Murgat-Ingenierie/deployer/contents/src/components',
  ]);
});

test('la lecture d’un fichier refuse les chemins hors du dépôt avant gh', async () => {
  const { calls, execFile } = overviewFixture([]);
  const file = createGithubFileReader({ execFile });
  for (const path of ['', '  ', '/etc/passwd', '../secret.js', 'src/../../secret.js', 'src\\app.js', 'src//app.js', undefined]) {
    await assert.rejects(file('a/b', path), { code: 'GITHUB_INVALID_PATH', status: 400 });
  }
  assert.deepEqual(calls, []);
});

test('un fichier sans contenu base64 est lu en texte brut à la même adresse, jamais depuis download_url', async () => {
  const calls = [];
  const text = 'x'.repeat(1024 * 1024) + 'fin du fichier';
  const file = createGithubFileReader({ execFile: async (_file, args) => {
    calls.push([args[5], args.at(-1)]);
    if (calls.length === 1) return { stdout: JSON.stringify({ type: 'file', encoding: 'none', size: text.length, download_url: 'https://other.example/file' }) };
    return { stdout: Buffer.from(text) };
  } });
  assert.equal((await file('a/b', 'docs/long.md')).text, text);
  assert.deepEqual(calls, [
    ['/repos/a/b/contents/docs/long.md', 'Accept: application/vnd.github+json'],
    ['/repos/a/b/contents/docs/long.md', 'Accept: application/vnd.github.raw+json'],
  ]);
});

test('la liste des branches parcourt toutes les pages et garde les noms longs', async () => {
  const first = Array.from({ length: 100 }, (_, i) => ({ name: 'branche-' + i }));
  const last = 'feat/' + 'a'.repeat(150);
  const { calls, execFile } = overviewFixture([metadata, [], missing(), first, [{ name: last }]]);
  const result = await createGithubOverviewReader({ execFile })('a/b');
  assert.equal(result.branches.length, 101);
  assert.equal(result.branches.at(-1), last);
  assert.equal(calls.at(-1), '/repos/a/b/branches?per_page=100&page=2');

  const repeated = overviewFixture([metadata, [], missing(), first, first, [{ name: last }]]);
  const partial = await createGithubOverviewReader({ execFile: repeated.execFile })('a/b');
  assert.equal(partial.branches.length, first.length);
  assert.match(partial.warnings[0], /branches/);
});

test('un dossier à la limite de Contents est relu via Git Trees sans inventer une liste complète en cas de troncature', async () => {
  const files = Array.from({ length: 1000 }, (_, i) => ({ name: 'f' + i, type: 'file' }));
  const tree = [...files.map(({ name }) => ({ path: name, type: 'blob' })), { path: 'suite', type: 'tree' }];
  const { calls, execFile } = overviewFixture([files, { tree, truncated: false }, files, { tree, truncated: true }]);
  const read = createGithubFileReader({ execFile });
  const result = await read('a/b', 'src/lib/');
  assert.match(result.text, /Dossier "suite"/);
  assert.equal(calls[1], '/repos/a/b/git/trees/HEAD%3Asrc%2Flib');
  await assert.rejects(read('a/b', 'src/lib/'), { code: 'GITHUB_TOO_LARGE' });
});

test('un aperçu signale les lectures partielles sans masquer le reste ni les erreurs par des listes vides', async () => {
  const { execFile } = overviewFixture([metadata, [{ name: 'code', type: 'dir' }], textFile('\0'), new Error('détail confidentiel')]);
  const result = await createGithubOverviewReader({ execFile })('a/b');
  assert.deepEqual(result.tree, [{ name: 'code', type: 'dir' }]);
  assert.match(result.warnings[0], /README/);
  assert.match(result.warnings[1], /branches/);
  assert.doesNotMatch(result.warnings.join(' '), /confidentiel/);
});

test('les pages des rubriques IA passent par REST et comptent les tickets avant filtrage des PR', async () => {
  const title = 'x'.repeat(320) + ' fin du titre';
  const branch = 'feat/' + 'a'.repeat(220);
  const { list, calls } = listFixture([
    Array.from({ length: 100 }, (_, id) => ({ id, pull_request: {} })),
    [{ id: 101, title }], [{ id: 77, number: 42, title: 'Une PR', head: { ref: branch } }],
    { workflow_runs: Array.from({ length: 100 }, (_, id) => ({ id })) },
  ]);
  assert.deepEqual(await list('a/b', 'issues', { page: '1' }), { repo: 'a/b', section: 'issues', items: [], hasMore: true });
  const last = await list('a/b', 'issues', { page: '2' });
  assert.equal(last.items[0].title, title);
  assert.equal(last.hasMore, false);
  assert.equal((await list('a/b', 'pulls', { page: '1' })).items[0].ref, branch);
  assert.equal((await list('a/b', 'actions', { page: '3' })).hasMore, true);
  assert.deepEqual(calls.map((args) => args[5]), [
    '/repos/a/b/issues?state=all&sort=updated&direction=desc&per_page=100&page=1',
    '/repos/a/b/issues?state=all&sort=updated&direction=desc&per_page=100&page=2',
    '/repos/a/b/pulls?state=all&sort=updated&direction=desc&per_page=100&page=1',
    '/repos/a/b/actions/runs?per_page=100&page=3',
  ]);
  for (const page of ['0', '1&state=open', '1.2', '', ['2']]) {
    await assert.rejects(list('a/b', 'issues', { page }), { status: 400, code: 'GITHUB_INVALID_PAGE' });
  }
  assert.equal(calls.length, 4);
});

test('les diffs des PR, commits et comparaisons utilisent le compte local et le format unifié pour le dépôt et les liens', async () => {
  const calls = [];
  const text = 'diff --git a/test b/test\n@@ -1 +1 @@\n-avant\n+' + 'x'.repeat(20000) + 'après\n';
  const options = { auth: async () => ({ GH_TOKEN: 'compte-test' }), execFile: async (file, args, { env }) => {
    assert.equal(file, 'gh');
    assert.equal(env.GH_TOKEN, 'compte-test');
    assert.deepEqual(args.slice(0, 5), ['api', '--hostname', 'github.com', '--method', 'GET']);
    if (args[5] === '/repos/a/b') return { stdout: JSON.stringify(metadata) };
    calls.push(args[5]);
    assert.deepEqual(args.slice(6), ['--header', 'Accept: application/vnd.github.diff']);
    return { stdout: Buffer.from(text) };
  } };
  const diff = createGithubDiffReader(options);
  const link = createGithubReader(options);
  for (const [target, endpoint] of [
    ['pull/42', 'pulls/42'], ['commit/9d00d35', 'commits/9d00d35'],
    ['compare/feat/base...feat/nouvelle', 'compare/feat%2Fbase...feat%2Fnouvelle'],
  ]) {
    assert.deepEqual(await diff('a/b', target), { repo: 'a/b', target, text });
    const read = await link('https://github.com/a/b/' + target);
    assert.ok(read.text.endsWith(text));
    assert.equal(read.private, true);
    assert.deepEqual(calls.splice(0), ['/repos/a/b/' + endpoint, '/repos/a/b/' + endpoint]);
  }
  assert.ok((await link('https://github.com/a/b/pull/42/files#diff-e7')).text.endsWith(text));
  assert.deepEqual(calls, ['/repos/a/b/pulls/42']);
});

test('les cibles de diff sont validées avant tout accès au compte local', async () => {
  let calls = 0;
  const options = { auth: async () => { calls++; throw new Error('appel inattendu'); } };
  const diff = createGithubDiffReader(options);
  const link = createGithubReader(options);
  for (const target of [undefined, ['pull/2'], 'pull/0', 'pull/42/files', 'pull/2/merge', 'commit/main', 'commit/aabbcc',
    'compare/../a...main', 'compare/a...b...c', 'compare/a...b?x', 'compare/a...b#c', 'compare/a...%2F', 'compare/...main']) {
    await assert.rejects(diff('a/b', target), { code: 'GITHUB_INVALID_DIFF', status: 400 });
  }
  for (const target of ['pull/0', 'pull/42/merge', 'commit/main', 'compare/abc', 'compare/main...%2e%2e%2fother']) {
    await assert.rejects(link('https://github.com/a/b/' + target), { status: 400 });
  }
  assert.equal(calls, 0);
});
