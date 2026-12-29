import { execFile as runFile } from 'node:child_process';
import { promisify } from 'node:util';
import { GITHUB_REPO_MESSAGE, normalizeGithubRepo } from './github-repo.js';

const executeFile = promisify(runFile);
function execute(file, args, options, input) {
  const execution = executeFile(file, args, options);
  if (input !== undefined) {
    // gh peut quitter avant d’avoir lu l’entrée. L’appel signale déjà son erreur.
    execution.child.stdin?.on('error', () => {});
    execution.child.stdin?.end(input);
  }
  return execution;
}
// Garde-fou du processus gh. Au-delà, l’appel échoue explicitement, sans extrait partiel.
const MAX_OUTPUT_BYTES = 16 * 1024 * 1024;
const PAGE_SIZE = 100;
const error = (status, code, message) => Object.assign(new Error(message), { status, code });
// `code` vaut aussi le code de sortie (un nombre) quand `gh` échoue.
export const isGithubError = (cause) => typeof cause?.code === 'string' && cause.code.startsWith('GITHUB_');
const invalidUrl = () => error(400, 'GITHUB_INVALID_URL', 'Saisis un lien https://github.com vers un dépôt, un dossier, un fichier, une PR, un commit ou une comparaison.');
const clip = (text, max) => text.length > max ? text.slice(0, max - 20) + '\n[Extrait tronqué.]' : text;
const encodePath = (value) => value.split('/').map(encodeURIComponent).join('/');

const validNumber = (value) => ['string', 'number'].includes(typeof value) && /^[1-9]\d{0,9}$/.test(value) && Number(value) <= 2_147_483_647;
function validRef(ref) {
  return !ref.includes('..') && !ref.endsWith('.') && !ref.startsWith('-')
    && ref.split('/').every((part) => /^[\p{L}\p{N}_+-][\p{L}\p{N}_.+-]*$/u.test(part) && !part.endsWith('.lock'));
}

// Chaque référence est un paramètre, même quand son nom contient des /.
function diffPath(target) {
  if (typeof target === 'string') {
    if (target.startsWith('pull/') && validNumber(target.slice(5))) return 'pulls/' + target.slice(5);
    if (/^commit\/[a-f\d]{7,40}$/i.test(target)) return 'commits/' + target.slice(7);
    if (target.startsWith('compare/')) {
      const refs = target.slice(8).split('...');
      if (refs.length === 2 && refs.every(validRef)) return 'compare/' + refs.map(encodeURIComponent).join('...');
    }
  }
  throw error(400, 'GITHUB_INVALID_DIFF', 'GitHub : indique une PR, un identifiant de commit ou une comparaison base...branche.');
}

function sourceUrl(value) {
  if (typeof value !== 'string' || value.length > 2000 || /[\u0000-\u0020\u007f\\]/.test(value)) throw invalidUrl();
  let url;
  try { url = new URL(value); } catch { throw invalidUrl(); }
  if (url.protocol !== 'https:' || url.hostname !== 'github.com' || url.username || url.password || url.port) throw invalidUrl();
  let parts;
  try { parts = url.pathname.replace(/\/$/, '').slice(1).split('/').map(decodeURIComponent); }
  catch { throw invalidUrl(); }
  const [owner, rawRepo, kind, ...suffix] = parts;
  const repo = rawRepo?.replace(/\.git$/, '');
  if (!/^[a-z\d](?:[a-z\d-]{0,38})$/i.test(owner ?? '') || !/^[\w.-]{1,100}$/.test(repo ?? '') || /^\.+$/.test(repo)
    || parts.some((part) => !part || part.split('/').some((segment) => !segment || segment === '.' || segment === '..')
      || /[\u0000-\u001f\u007f?#\\]/.test(part))) throw invalidUrl();
  if (['pull', 'commit', 'compare'].includes(kind)) {
    if (kind === 'pull' && suffix.length === 2 && suffix[1] === 'files') suffix.pop();
    const target = [kind, ...suffix].join('/');
    return { url: url.href, owner, repo, target, diff: diffPath(target) };
  }
  if (kind && !['tree', 'blob'].includes(kind)) {
    throw error(400, 'GITHUB_UNSUPPORTED_URL', 'Ce lien GitHub doit désigner un dépôt, un dossier, un fichier, une PR, un commit ou une comparaison.');
  }
  if ((kind && !suffix.length) || (kind === 'blob' && suffix.length < 2)) throw invalidUrl();
  return { url: url.href, owner, repo, kind, suffix };
}

function commandError(cause) {
  const detail = String(cause.stderr ?? cause.message ?? '');
  if (cause.code === 'ENOENT') return error(503, 'GITHUB_UNAVAILABLE', 'GitHub : GitHub CLI (gh) est nécessaire sur cet ordinateur pour lire un dépôt privé.');
  if (cause.code === 'ERR_CHILD_PROCESS_STDIO_MAXBUFFER') return error(413, 'GITHUB_TOO_LARGE', 'GitHub : cette réponse dépasse la limite de lecture.');
  if (['AbortError', 'TimeoutError'].includes(cause.name) || cause.killed || cause.code === 'ABORT_ERR') return error(504, 'GITHUB_TIMEOUT', 'GitHub : la lecture a été arrêtée ou a dépassé le délai.');
  if (/HTTP 401|gh auth login|not logged|authentication|GH_TOKEN/i.test(detail)) {
    return error(401, 'GITHUB_AUTH_REQUIRED', 'GitHub : connecte GitHub CLI sur cet ordinateur avec gh auth login pour lire les dépôts privés autorisés.');
  }
  if (/HTTP 404|Could not resolve to a (Repository|PullRequest)/i.test(detail)) {
    return error(404, 'GITHUB_NOT_FOUND', 'GitHub : dépôt ou contenu introuvable, ou inaccessible au compte connecté dans GitHub CLI.');
  }
  if (/HTTP 403/.test(detail)) return error(403, 'GITHUB_FORBIDDEN', 'GitHub : le compte connecté dans GitHub CLI ne peut pas lire ce contenu, ou sa limite de requêtes est atteinte.');
  return error(502, 'GITHUB_READ_FAILED', 'GitHub : impossible de lire ce contenu depuis cet ordinateur.');
}

function writeCommandError(cause, operation) {
  const status = Number(String(cause.stderr ?? cause.message ?? '').match(/\bHTTP (\d{3})\b/)?.[1]);
  if (operation === 'merge' && status === 409) {
    return error(409, 'GITHUB_STALE_PULL', 'GitHub : la pull request a changé. Actualise-la avant de confirmer la fusion.');
  }
  if (operation === 'merge' && (status === 405 || status === 422)) {
    return error(status, 'GITHUB_MERGE_BLOCKED', 'GitHub : fusion refusée. Vérifie l’état de la pull request, la méthode de fusion et les règles de la branche.');
  }
  if (operation === 'comment' && status === 410) {
    return error(410, 'GITHUB_COMMENT_CLOSED', 'GitHub : cette discussion n’accepte plus de commentaires.');
  }
  if (operation === 'comment' && status === 422) {
    return error(422, 'GITHUB_COMMENT_REJECTED', 'GitHub : commentaire refusé. Vérifie son contenu ou réessaie si la limite de requêtes a été atteinte.');
  }
  if (status === 403) {
    return error(403, 'GITHUB_FORBIDDEN', 'GitHub : le compte connecté ne peut pas effectuer cette action, ou sa limite de requêtes est atteinte.');
  }
  const common = commandError(cause);
  if (common.code === 'GITHUB_TIMEOUT') {
    return error(504, common.code, 'GitHub : délai dépassé. Vérifie sur GitHub si l’action a abouti avant de réessayer.');
  }
  if (common.code === 'GITHUB_READ_FAILED') {
    return error(502, 'GITHUB_WRITE_FAILED', 'GitHub : action non confirmée. Vérifie son résultat sur GitHub avant de réessayer.');
  }
  return common;
}

function decodeText(bytes) {
  let text;
  try { text = new TextDecoder('utf-8', { fatal: true }).decode(bytes); }
  catch { throw error(415, 'GITHUB_UNREADABLE', 'GitHub : ce fichier doit contenir du texte UTF-8.'); }
  if (/[\u0000-\u0008\u000e-\u001f\u007f-\u009f]/.test(text)) throw error(415, 'GITHUB_UNREADABLE', 'GitHub : ce fichier contient des données binaires.');
  return text;
}

// L’API Contents s’arrête à 1 000 entrées. Dans ce cas, lire ce seul dossier
// avec Git Trees (référence « branche:chemin »), sans descendre dans ses enfants.
async function contents(get, base, ref, path = '', readme = false) {
  const endpoint = base + (readme ? '/readme' : '/contents') + (path ? '/' + encodePath(path) : '')
    + (ref ? '?ref=' + encodeURIComponent(ref) : '');
  const file = await get(endpoint);
  if (Array.isArray(file)) {
    if (file.length < 1000) return file;
    const tree = await get(base + '/git/trees/' + encodeURIComponent((ref || 'HEAD') + (path ? ':' + path : '')));
    if (tree.truncated) throw error(413, 'GITHUB_TOO_LARGE', 'GitHub : la liste de ce dossier est incomplète.');
    return tree.tree.map((item) => ({ name: item.path, type: item.type === 'tree' ? 'dir' : 'file' }));
  }
  if (file?.type === 'file') {
    if (file.encoding === 'base64' && typeof file.content === 'string') return { path: file.path, text: decodeText(Buffer.from(file.content, 'base64')) };
    // Au-delà d’un Mio, Contents ne renvoie que les métadonnées. Relire le
    // même chemin en format brut, jamais une URL fournie dans la réponse.
    if (file.encoding === 'none' && file.size > 0) return { path: file.path, text: await get(endpoint, 'raw+json') };
  }
  throw error(415, 'GITHUB_UNREADABLE', 'GitHub : ce contenu ne peut pas être lu comme un fichier texte.');
}

function directoryEntries(items) {
  if (!Array.isArray(items)) throw error(415, 'GITHUB_UNREADABLE', 'GitHub : ce lien ne désigne pas un dossier.');
  return items.filter((item) => item && typeof item.name === 'string' && ['file', 'dir', 'symlink', 'submodule'].includes(item.type))
    .map(({ name, type }) => ({ name, type }));
}

function directoryText(items, path) {
  const lines = directoryEntries(items).map(({ name, type }) => `${type === 'dir' ? 'Dossier' : 'Fichier'} ${JSON.stringify(name)}`);
  return [`Contenu de ${path || 'la racine'} (${lines.length} éléments renvoyés par GitHub).`,
    ...lines, 'Cette liste présente les noms uniquement. Le contenu des fichiers listés doit être lu depuis leurs liens.'].join('\n');
}

/** Un appel à l’API GitHub par `gh`, avec l’authentification déjà présente sur cet ordinateur. */
async function ghRequest(execFile, args, requestSignal, auth, { operation, input, raw = false } = {}) {
  try {
    requestSignal?.throwIfAborted();
    const { stdout } = await execFile('gh', ['api', '--hostname', 'github.com', ...args], {
      encoding: raw ? 'buffer' : 'utf8', timeout: 10_000, maxBuffer: MAX_OUTPUT_BYTES, signal: requestSignal, windowsHide: true,
      env: { ...process.env, ...auth, GH_PROMPT_DISABLED: '1', GH_PAGER: 'cat', PAGER: 'cat' },
    }, input);
    requestSignal?.throwIfAborted();
    if (Buffer.byteLength(stdout) > MAX_OUTPUT_BYTES) throw error(413, 'GITHUB_TOO_LARGE', 'GitHub : cette réponse dépasse la limite de lecture.');
    return raw ? decodeText(typeof stdout === 'string' ? Buffer.from(stdout) : stdout) : JSON.parse(stdout);
  } catch (cause) {
    if (isGithubError(cause)) throw cause;
    throw operation ? writeCommandError(cause, operation) : commandError(cause);
  }
}

const ghGet = (execFile, requestSignal, auth) => (endpoint, format) => ghRequest(execFile,
  ['--method', 'GET', endpoint, '--header', 'Accept: application/vnd.github' + (format ? '.' + format : '+json')],
  requestSignal, auth, { raw: !!format });

const ghWrite = (execFile, method, endpoint, requestSignal, auth, operation, body) => ghRequest(execFile,
  ['--method', method, endpoint, '--header', 'Accept: application/vnd.github+json',
    '--header', 'Content-Type: application/json', '--input', '-'],
  requestSignal, auth, { operation, input: JSON.stringify(body) });

const requestSignalFor = (signal) => (signal ? AbortSignal.any([signal, AbortSignal.timeout(25_000)]) : AbortSignal.timeout(25_000));

/**
 * Lecture ciblée avec l’authentification GitHub CLI déjà présente sur cet ordinateur.
 * `auth()` donne l’environnement du compte choisi dans WorkLogs (`github-account.js`).
 */
export function createGithubReader({ execFile = execute, auth = async () => ({}) } = {}) {
  return async (value, { signal } = {}) => {
    const source = sourceUrl(value);
    const requestSignal = requestSignalFor(signal);
    const env = await auth();
    const api = ghGet(execFile, requestSignal, env);
    const base = `/repos/${source.owner}/${source.repo}`;
    const metadata = await api(base);
    const heading = `Dépôt ${source.owner}/${source.repo}${metadata.private ? ' (privé)' : ''}.`;
    if (source.diff) {
      const diff = await api(base + '/' + source.diff, 'diff');
      return { url: source.url, text: [heading, 'Diff ' + source.target, diff].join('\n\n'), private: metadata.private === true };
    }
    let ref = metadata.default_branch;
    let path = '';
    if (source.kind) {
      const suffix = source.suffix.join('/');
      const first = source.suffix[0];
      if (first.includes('/') || /^[a-f\d]{7,40}$/i.test(first)) ref = first;
      else {
        const references = await api(`${base}/git/matching-refs/heads/${encodeURIComponent(first)}`);
        const branches = Array.isArray(references) ? references.map(({ ref }) => String(ref).replace(/^refs\/heads\//, '')) : [];
        ref = branches.filter((branch) => suffix === branch || suffix.startsWith(branch + '/')).sort((a, b) => b.length - a.length)[0];
        if (!ref) {
          const references = await api(`${base}/git/matching-refs/tags/${encodeURIComponent(first)}`);
          ref = (Array.isArray(references) ? references : []).map(({ ref }) => String(ref).replace(/^refs\/tags\//, ''))
            .filter((tag) => suffix === tag || suffix.startsWith(tag + '/')).sort((a, b) => b.length - a.length)[0];
        }
        if (!ref) throw error(404, 'GITHUB_NOT_FOUND', 'GitHub : branche ou version introuvable dans ce dépôt.');
      }
      path = suffix.slice(ref.length).replace(/^\//, '');
      if (source.kind === 'blob' && !path) throw invalidUrl();
    }
    let text;
    const files = await contents(api, base, ref, path);
    if (source.kind === 'blob') {
      if (Array.isArray(files)) throw invalidUrl();
      text = [heading, `Fichier ${path}, référence ${ref}.`, files.text].join('\n\n');
    } else {
      let readme = '';
      try {
        const content = await contents(api, base, ref, path, true);
        readme = `README ${content.path || 'du dépôt'}\n${content.text}`;
      } catch (cause) {
        if (!['GITHUB_NOT_FOUND', 'GITHUB_UNREADABLE', 'GITHUB_TOO_LARGE'].includes(cause.code)) throw cause;
        readme = cause.code === 'GITHUB_NOT_FOUND' ? 'Aucun README trouvé dans ce dossier.' : cause.message;
      }
      text = [heading, metadata.description && `Description ${metadata.description}`,
        `Référence ${ref || 'par défaut'}.`, directoryText(files, path), readme].filter(Boolean).join('\n\n');
    }
    return { url: source.url, text, private: metadata.private === true };
  };
}

const invalidPath = () => error(400, 'GITHUB_INVALID_PATH', 'GitHub : saisis un chemin de fichier du dépôt (ex. src/app.js).');

function repoFilePath(value) {
  if (typeof value !== 'string') throw invalidPath();
  // Un chemin finissant par / désigne un dossier : il est listé, pas lu comme un fichier.
  const path = value.trim().replace(/^\.\//, '').replace(/\/+$/, '');
  if (!path || path.length > 512 || path.startsWith('/') || /[\u0000-\u001f\u007f?#\\]/.test(path)
    || path.split('/').some((segment) => !segment || segment === '.' || segment === '..')) throw invalidPath();
  return path;
}

/** Aperçu du dépôt relié. L’absence de README est normale. Toute autre
 * lecture incomplète reste signalée sans priver l’assistant du reste. */
export function createGithubOverviewReader({ execFile = execute, auth = async () => ({}) } = {}) {
  return async (repo, { signal } = {}) => {
    const name = normalizeGithubRepo(repo);
    if (!name) throw error(400, 'GITHUB_INVALID_REPO', GITHUB_REPO_MESSAGE);
    const base = `/repos/${name}`;
    // Délai de 10 s par commande, sans délai global partagé par toutes les pages.
    const get = ghGet(execFile, signal, await auth());
    const metadata = await get(base);
    const ref = typeof metadata.default_branch === 'string' && metadata.default_branch ? metadata.default_branch : null;
    const warnings = [];
    const warn = (label, cause) => {
      if (signal?.aborted) throw cause;
      warnings.push(isGithubError(cause) ? label + ' ' + cause.message : label);
    };
    let tree = [];
    try {
      tree = directoryEntries(await contents(get, base, ref));
    } catch (cause) {
      warn('Racine indisponible.', cause);
    }
    let readme = null;
    try {
      readme = (await contents(get, base, ref, '', true)).text;
    } catch (cause) {
      if (cause.code !== 'GITHUB_NOT_FOUND') warn('README indisponible.', cause);
    }
    const branches = new Set();
    try {
      for (let page = 1; ; page++) {
        const rows = await get(`${base}/branches?per_page=${PAGE_SIZE}` + (page > 1 ? '&page=' + page : ''));
        const before = branches.size;
        for (const row of rows) if (typeof row?.name === 'string') branches.add(row.name);
        if (rows.length < PAGE_SIZE) break;
        if (branches.size === before) throw error(502, 'GITHUB_READ_FAILED', 'GitHub a renvoyé la même page.');
      }
    } catch (cause) {
      warn('Liste des branches incomplète.', cause);
    }
    return {
      repo: name,
      private: metadata.private === true,
      description: metadata.description || null,
      defaultBranch: ref,
      readme,
      tree,
      branches: [...branches],
      ...(warnings.length ? { warnings } : {}),
    };
  };
}

/** Un fichier texte ou la liste des noms d’un dossier, sur la branche par défaut. */
export function createGithubFileReader({ execFile = execute, auth = async () => ({}) } = {}) {
  return async (repo, path, { signal } = {}) => {
    const name = normalizeGithubRepo(repo);
    if (!name) throw error(400, 'GITHUB_INVALID_REPO', GITHUB_REPO_MESSAGE);
    const clean = repoFilePath(path);
    const get = ghGet(execFile, requestSignalFor(signal), await auth());
    // Sans ref, Contents lit la branche par défaut, sans appel de métadonnées par fichier.
    const content = await contents(get, `/repos/${name}`, null, clean);
    const text = Array.isArray(content) ? directoryText(content, clean) : content.text;
    return { repo: name, path: content.path || clean, text };
  };
}

/** Diff unifié fourni par GitHub, sans droit d’écriture supplémentaire. */
export function createGithubDiffReader({ execFile = execute, auth = async () => ({}) } = {}) {
  return async (repo, target, { signal } = {}) => {
    const name = normalizeGithubRepo(repo);
    if (!name) throw error(400, 'GITHUB_INVALID_REPO', GITHUB_REPO_MESSAGE);
    const path = diffPath(target);
    const get = ghGet(execFile, requestSignalFor(signal), await auth());
    return { repo: name, target, text: await get(`/repos/${name}/${path}`, 'diff') };
  };
}

/** Colonne GitHub : 30 éléments récents en l’absence de pagination. */
const LIST_SIZE = 30;
const LABELS_SIZE = 12;
const ASSIGNEES_SIZE = 8;
const REVIEWS_SIZE = 20;
const MAX_PULL_BODY = 8_000;
const MAX_COMMENT_BODY = 65_536;
const text = (value, max = 300) => (typeof value === 'string' && value ? value.slice(0, max) : null);
const gitSha = (value) => typeof value === 'string' && /^[a-f\d]{40}$/i.test(value);
const invalidPullNumber = () => error(400, 'GITHUB_INVALID_PULL', 'GitHub : le numéro de la pull request doit être un entier positif.');

function checkUrl(value) {
  if (typeof value !== 'string' || value.length > 1000 || !/^https?:\/\//i.test(value)
    || /[\u0000-\u0020\u007f\\]/.test(value)) return null;
  try {
    const url = new URL(value);
    return url.username || url.password ? null : url.href;
  } catch { return null; }
}

const webUrl = (value) => {
  const url = checkUrl(value);
  return url?.startsWith('https://github.com/') ? url : null;
};
const login = (user) => text(user?.login, 100);
const rowsOf = (body) => (Array.isArray(body) ? body : []).filter((row) => row && typeof row === 'object');
const count = (value) => Number.isSafeInteger(value) && value >= 0 ? value : null;
const statusOf = (value) => text(value, 40)?.toLowerCase() ?? null;
const names = (users) => rowsOf(users).slice(0, ASSIGNEES_SIZE).map(login).filter(Boolean);

function labelsOf(labels) {
  return rowsOf(labels).slice(0, LABELS_SIZE).flatMap((label) => {
    const name = text(label.name, 100);
    const color = typeof label.color === 'string' && /^[\da-f]{6}$/i.test(label.color) ? label.color : null;
    return name ? [{ name, color }] : [];
  });
}

const ITEM_STATES = { open: 'ouverte', closed: 'fermée', merged: 'fusionnée', draft: 'brouillon',
  prerelease: 'préversion', published: 'publiée' };
const RUN_STATES = { success: 'réussie', failure: 'échouée', cancelled: 'annulée', skipped: 'ignorée', timed_out: 'expirée',
  action_required: 'action requise', neutral: 'neutre', in_progress: 'en cours', queued: 'en attente',
  waiting: 'en attente', requested: 'en attente', pending: 'en attente', stale: 'obsolète', completed: 'terminée',
  startup_failure: 'échec au démarrage' };
const runState = (status) => Object.hasOwn(RUN_STATES, status) ? RUN_STATES[status] : status;
const pullStatus = (state, draft) => state === 'open' ? (draft ? 'draft' : 'open') : (state === 'merged' ? 'merged' : 'closed');

const PULL_LIST_QUERY = `query($owner: String!, $repo: String!) {
  repository(owner: $owner, name: $repo) {
    pullRequests(first: ${LIST_SIZE}, orderBy: {field: UPDATED_AT, direction: DESC}) {
      nodes {
        id number title url state isDraft updatedAt headRefName baseRefName headRefOid
        author { login }
        labels(first: ${LABELS_SIZE}) { nodes { name color } }
        assignees(first: ${ASSIGNEES_SIZE}) { nodes { login } }
        comments(first: 1) { totalCount }
        reviewDecision mergeStateStatus changedFiles additions deletions
        statusCheckRollup { state }
      }
    }
  }
}`;

const PULL_DETAIL_QUERY = `query($owner: String!, $repo: String!, $number: Int!) {
  repository(owner: $owner, name: $repo) {
    mergeCommitAllowed squashMergeAllowed
    pullRequest(number: $number) {
      body changedFiles headRefOid state isDraft
      files(first: ${LIST_SIZE}) { nodes { path changeType additions deletions } }
      reviews(last: ${REVIEWS_SIZE}) { totalCount nodes { author { login } state submittedAt url } }
      statusCheckRollup {
        contexts(first: ${LIST_SIZE}) {
          totalCount
          nodes {
            ... on CheckRun { name status conclusion url detailsUrl }
            ... on StatusContext { context state targetUrl }
          }
        }
      }
    }
  }
}`;

async function ghRepository(execFile, name, query, requestSignal, auth, number) {
  const [owner, repo] = name.split('/');
  const args = ['--method', 'POST', 'graphql', '--raw-field', `query=${query}`,
    '--raw-field', `owner=${owner}`, '--raw-field', `repo=${repo}`];
  if (number !== undefined) args.push('--field', `number=${number}`);
  const body = await ghRequest(execFile, args, requestSignal, auth);
  if (!body?.data?.repository) throw error(502, 'GITHUB_READ_FAILED', 'GitHub : impossible de lire ce dépôt depuis cet ordinateur.');
  return body.data.repository;
}

function graphqlPull(pr) {
  const status = pullStatus(statusOf(pr.state), pr.isDraft);
  return { id: String(pr.id), number: pr.number ?? null, title: text(pr.title), url: webUrl(pr.url),
    state: ITEM_STATES[status], status, author: login(pr.author), date: text(pr.updatedAt, 40), ref: text(pr.headRefName, 200),
    baseRef: text(pr.baseRefName, 200), sha: text(pr.headRefOid, 64), labels: labelsOf(pr.labels?.nodes),
    assignees: names(pr.assignees?.nodes), comments: count(pr.comments?.totalCount),
    reviewDecision: statusOf(pr.reviewDecision), mergeStatus: statusOf(pr.mergeStateStatus),
    checksStatus: statusOf(pr.statusCheckRollup?.state), changedFiles: count(pr.changedFiles),
    additions: count(pr.additions), deletions: count(pr.deletions) };
}

const SECTIONS = {
  pulls: {
    path: 'pulls?state=all&sort=updated&direction=desc',
    rows: rowsOf,
    map: (pr, field) => {
      const status = pullStatus(pr.merged_at ? 'merged' : pr.state, pr.draft);
      return { id: String(pr.id), number: pr.number ?? null, title: field(pr.title), url: webUrl(pr.html_url),
        state: ITEM_STATES[status], status, author: login(pr.user), date: text(pr.updated_at, 40), ref: field(pr.head?.ref, 200),
        baseRef: field(pr.base?.ref, 200), sha: text(pr.head?.sha, 64), labels: labelsOf(pr.labels),
        assignees: names(pr.assignees), comments: count(pr.comments) };
    },
  },
  issues: {
    path: 'issues?state=all&sort=updated&direction=desc',
    rows: (body) => rowsOf(body).filter((issue) => !issue.pull_request),
    map: (issue, field) => {
      const status = issue.state === 'open' ? 'open' : 'closed';
      return { id: String(issue.id), number: issue.number ?? null, title: field(issue.title), url: webUrl(issue.html_url),
        state: ITEM_STATES[status], status, author: login(issue.user), date: text(issue.updated_at, 40), ref: null,
        labels: labelsOf(issue.labels), assignees: names(issue.assignees), comments: count(issue.comments) };
    },
  },
  actions: {
    path: 'actions/runs',
    rows: (body) => rowsOf(body?.workflow_runs),
    map: (run, field) => {
      const status = statusOf(run.conclusion) ?? statusOf(run.status);
      return { id: String(run.id), number: run.run_number ?? null, title: field(run.display_title) ?? field(run.name), url: webUrl(run.html_url),
        state: runState(status), status, author: login(run.actor), date: text(run.created_at, 40), ref: field(run.head_branch, 200),
        workflow: field(run.name), event: statusOf(run.event), sha: text(run.head_sha, 64) };
    },
  },
  commits: {
    path: 'commits',
    rows: rowsOf,
    map: (commit, field) => ({ id: String(commit.sha), number: null, title: field(String(commit.commit?.message ?? '').split('\n')[0]), url: webUrl(commit.html_url),
      state: null, author: login(commit.author) ?? field(commit.commit?.author?.name, 100), date: text(commit.commit?.author?.date, 40), ref: null,
      sha: text(commit.sha, 64) }),
  },
  releases: {
    path: 'releases',
    rows: rowsOf,
    map: (release, field) => {
      const status = release.draft ? 'draft' : release.prerelease ? 'prerelease' : 'published';
      return { id: String(release.id), number: null, title: field(release.name) ?? field(release.tag_name), url: webUrl(release.html_url),
        state: ITEM_STATES[status], status, author: login(release.author), date: text(release.published_at ?? release.created_at, 40),
        ref: field(release.tag_name, 200) };
    },
  },
};

export const GITHUB_SECTION_IDS = Object.keys(SECTIONS);

/** Lecture d’une rubrique (`pulls`, `actions`, `issues`, `commits`, `releases`) d’un dépôt relié. */
export function createGithubRepoReader({ execFile = execute, auth = async () => ({}) } = {}) {
  return async (repo, section, { signal, page } = {}) => {
    const spec = Object.hasOwn(SECTIONS, section) ? SECTIONS[section] : null;
    if (!spec) throw error(404, 'GITHUB_UNKNOWN_SECTION', 'GitHub : cette rubrique n’existe pas.');
    const paged = page !== undefined;
    if (paged && !validNumber(page)) {
      throw error(400, 'GITHUB_INVALID_PAGE', 'GitHub : la page doit être un entier positif.');
    }
    const name = normalizeGithubRepo(repo);
    if (!name) throw error(400, 'GITHUB_INVALID_REPO', GITHUB_REPO_MESSAGE);
    const requestSignal = requestSignalFor(signal);
    const env = await auth();
    if (section === 'pulls' && !paged) {
      try {
        const repository = await ghRepository(execFile, name, PULL_LIST_QUERY, requestSignal, env);
        if (Array.isArray(repository.pullRequests?.nodes)) {
          return { repo: name, section, items: rowsOf(repository.pullRequests.nodes).slice(0, LIST_SIZE).map(graphqlPull) };
        }
      } catch (cause) {
        // Certains comptes accèdent au dépôt via REST même si GraphQL refuse les données enrichies.
        if (!['GITHUB_FORBIDDEN', 'GITHUB_READ_FAILED'].includes(cause.code)) throw cause;
      }
    }
    const size = paged ? PAGE_SIZE : LIST_SIZE;
    const query = (spec.path.includes('?') ? '&' : '?') + 'per_page=' + size + (paged ? '&page=' + page : '');
    const body = await ghGet(execFile, requestSignal, env)(`/repos/${name}/${spec.path}${query}`);
    // Les titres et références sont abrégés uniquement dans la colonne GitHub.
    const field = paged ? (value) => text(value, Infinity) : text;
    const items = spec.rows(body).slice(0, size).map((row) => spec.map(row, field));
    const result = { repo: name, section, items };
    // GitHub compte les PR dans les pages de tickets, même si on les retire ensuite.
    if (paged) result.hasMore = (section === 'actions' ? body.workflow_runs : body).length === size;
    return result;
  };
}

/** Détail à la demande d’une PR. La requête GraphQL est fixe et ne demande aucun diff. */
export function createGithubPullReader({ execFile = execute, auth = async () => ({}) } = {}) {
  return async (repo, number, { signal } = {}) => {
    const name = normalizeGithubRepo(repo);
    if (!name) throw error(400, 'GITHUB_INVALID_REPO', GITHUB_REPO_MESSAGE);
    if (!validNumber(number)) throw invalidPullNumber();
    const requestSignal = requestSignalFor(signal);
    const repository = await ghRepository(execFile, name, PULL_DETAIL_QUERY, requestSignal, await auth(), number);
    const pr = repository.pullRequest;
    if (!pr) throw error(404, 'GITHUB_NOT_FOUND', 'GitHub : pull request introuvable dans ce dépôt.');

    const contexts = pr.statusCheckRollup?.contexts;
    const checks = rowsOf(contexts?.nodes).slice(0, LIST_SIZE).flatMap((check) => {
      const name = text(check.name ?? check.context);
      return name ? [{ name, status: statusOf(check.conclusion ?? check.status ?? check.state),
        url: webUrl(check.url) ?? checkUrl(check.detailsUrl ?? check.targetUrl) }] : [];
    });
    const reviews = rowsOf(pr.reviews?.nodes).slice(-REVIEWS_SIZE).reverse().map((review) => ({
      author: login(review.author), state: statusOf(review.state), date: text(review.submittedAt, 40), url: webUrl(review.url),
    }));
    const files = rowsOf(pr.files?.nodes).slice(0, LIST_SIZE).flatMap((file) => {
      const path = text(file.path, 1024);
      return path ? [{ path, status: statusOf(file.changeType), additions: count(file.additions) ?? 0,
        deletions: count(file.deletions) ?? 0 }] : [];
    });
    const mergeMethods = typeof repository.mergeCommitAllowed === 'boolean' && typeof repository.squashMergeAllowed === 'boolean'
      ? [['merge', repository.mergeCommitAllowed], ['squash', repository.squashMergeAllowed]]
        .filter(([, allowed]) => allowed).map(([method]) => method)
      : null;
    return {
      body: typeof pr.body === 'string' && pr.body ? clip(pr.body, MAX_PULL_BODY) : null,
      headSha: gitSha(pr.headRefOid) ? pr.headRefOid : null,
      status: typeof pr.state === 'string' ? pullStatus(statusOf(pr.state), pr.isDraft) : null,
      mergeMethods,
      checks, reviews, files, checksCount: count(contexts?.totalCount) ?? checks.length,
      reviewsCount: count(pr.reviews?.totalCount) ?? reviews.length, filesCount: count(pr.changedFiles) ?? files.length,
    };
  };
}

/** Actions explicites sur le dépôt relié, avec le même compte que les lectures. */
export function createGithubWriter({ execFile = execute, auth = async () => ({}) } = {}) {
  async function write(repo, path, method, operation, body, signal) {
    const name = normalizeGithubRepo(repo);
    if (!name) throw error(400, 'GITHUB_INVALID_REPO', GITHUB_REPO_MESSAGE);
    const requestSignal = requestSignalFor(signal);
    return ghWrite(execFile, method, `/repos/${name}/${path}`, requestSignal, await auth(), operation, body);
  }

  return {
    async merge(repo, number, { method, sha }, { signal } = {}) {
      if (!validNumber(number)) throw invalidPullNumber();
      if (method !== 'merge' && method !== 'squash') {
        throw error(400, 'GITHUB_INVALID_MERGE_METHOD', 'GitHub : choisis une fusion standard ou une fusion squash.');
      }
      if (!gitSha(sha)) {
        throw error(400, 'GITHUB_INVALID_SHA', 'GitHub : actualise la pull request pour connaître le commit à fusionner.');
      }
      const result = await write(repo, `pulls/${number}/merge`, 'PUT', 'merge', { merge_method: method, sha: sha.toLowerCase() }, signal);
      if (result?.merged !== true || !gitSha(result.sha)) {
        throw error(502, 'GITHUB_WRITE_FAILED', 'GitHub : fusion non confirmée. Vérifie son résultat sur GitHub avant de réessayer.');
      }
      return { merged: true, sha: result.sha };
    },
    async comment(repo, number, body, { signal } = {}) {
      if (!validNumber(number)) {
        throw error(400, 'GITHUB_INVALID_ISSUE', 'GitHub : le numéro du ticket ou de la pull request doit être un entier positif.');
      }
      if (typeof body !== 'string' || !body.trim() || body.length > MAX_COMMENT_BODY) {
        throw error(400, 'GITHUB_INVALID_COMMENT', 'GitHub : saisis un commentaire de 1 à 65 536 caractères.');
      }
      // L’API Issues gère les commentaires de discussion des tickets et des PR.
      const result = await write(repo, `issues/${number}/comments`, 'POST', 'comment', { body }, signal);
      return { url: webUrl(result?.html_url) };
    },
  };
}
