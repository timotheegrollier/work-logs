import { createGithubAccounts } from './github-account.js';
import { createGithubDiffReader, createGithubFileReader, createGithubOverviewReader, createGithubPullReader, createGithubReader, createGithubRepoReader, createGithubWriter, isGithubError } from './github-links.js';
import { localOnly } from './shared-routes.js';

const LOCAL_ONLY = { error: 'GitHub : accès réservé à cet ordinateur.', code: 'GITHUB_LOCAL_ONLY' };
const READ_FAILED = { error: 'GitHub : impossible de lire ce contenu.', code: 'GITHUB_READ_FAILED' };
const WRITE_FAILED = { error: 'GitHub : action non confirmée. Vérifie son résultat sur GitHub avant de réessayer.', code: 'GITHUB_WRITE_FAILED' };

/** Rien n’est envoyé si la requête a été interrompue. */
async function answer(req, res, task, { status = 200, failure = READ_FAILED } = {}) {
  const controller = new AbortController();
  const disconnect = () => { if (!res.writableEnded) controller.abort(); };
  res.on('close', disconnect);
  res.setHeader('Cache-Control', 'no-store');
  try {
    const body = await task(controller.signal);
    if (!controller.signal.aborted) res.status(status).json(body);
  } catch (cause) {
    if (!controller.signal.aborted) {
      if (isGithubError(cause)) res.status(cause.status).json({ error: cause.message, code: cause.code });
      else res.status(502).json(failure);
    }
  } finally {
    res.off('close', disconnect);
  }
}

export function registerGithubRoutes(app, {
  db, accounts = createGithubAccounts({ db }),
  read = createGithubReader({ auth: accounts.env }), list = createGithubRepoReader({ auth: accounts.env }),
  pull = createGithubPullReader({ auth: accounts.env }), writer = createGithubWriter({ auth: accounts.env }),
  overview = createGithubOverviewReader({ auth: accounts.env }), file = createGithubFileReader({ auth: accounts.env }),
  diff = createGithubDiffReader({ auth: accounts.env }),
} = {}) {
  // Même frontière locale que les fichiers d’équipe. L’authentification reste dans gh.
  const local = (req, res, next) => localOnly(req, res, next, LOCAL_ONLY);
  const localWrite = (req, res, next) => local(req, res, () => {
    const origin = req.get('origin');
    if (origin && origin !== `${req.protocol}://${req.get('host').toLowerCase()}`) {
      return res.status(403).json(LOCAL_ONLY);
    }
    next();
  });
  app.get('/api/github/link', local, (req, res) => answer(req, res, (signal) => read(req.query.url, { signal })));

  // Compte GitHub de WorkLogs : choisi parmi ceux de GitHub CLI, ou connecté depuis l’application.
  app.get('/api/github/accounts', local, (req, res) => answer(req, res, () => accounts.list()));
  app.put('/api/github/account', local, (req, res) => answer(req, res, () => accounts.choose(req.body?.login ?? null)));
  app.post('/api/github/login', local, (req, res) => answer(req, res, () => accounts.startLogin()));
  app.get('/api/github/login', local, (req, res) => answer(req, res, async () => accounts.loginStatus()));
  app.delete('/api/github/login', local, (req, res) => answer(req, res, async () => accounts.cancelLogin()));

  function linkedRepo(id) {
    const project = db.prepare('SELECT github_repo FROM projects WHERE id=?').get(id);
    if (!project) throw Object.assign(new Error('GitHub : projet introuvable.'), { status: 404, code: 'GITHUB_PROJECT_NOT_FOUND' });
    if (!project.github_repo) {
      throw Object.assign(new Error('GitHub : ce projet n’est relié à aucun dépôt. Relie-le depuis la colonne GitHub.'), { status: 409, code: 'GITHUB_NOT_LINKED' });
    }
    return project.github_repo;
  }

  function writeRepo(req) {
    const repo = linkedRepo(req.params.id);
    const expected = req.body?.repo;
    if (typeof expected !== 'string' || expected.toLowerCase() !== repo.toLowerCase()) {
      throw Object.assign(new Error('GitHub : le dépôt du projet a changé. Actualise la colonne GitHub.'), {
        status: 409, code: 'GITHUB_REPO_CHANGED',
      });
    }
    return repo;
  }

  // Avant la route :section : « overview », « file » et « diff » ne sont pas des rubriques.
  app.get('/api/projects/:id/github/overview', local, (req, res) => answer(req, res,
    (signal) => overview(linkedRepo(req.params.id), { signal })));
  app.get('/api/projects/:id/github/file', local, (req, res) => answer(req, res,
    (signal) => file(linkedRepo(req.params.id), req.query.path, { signal })));
  app.get('/api/projects/:id/github/diff', local, (req, res) => answer(req, res,
    (signal) => diff(linkedRepo(req.params.id), req.query.target, { signal })));
  app.get('/api/projects/:id/github/:section', local, (req, res) => answer(req, res,
    (signal) => list(linkedRepo(req.params.id), req.params.section, { signal, page: req.query.page })));
  app.get('/api/projects/:id/github/pulls/:number', local, (req, res) => answer(req, res,
    (signal) => pull(linkedRepo(req.params.id), req.params.number, { signal })));
  app.put('/api/projects/:id/github/pulls/:number/merge', localWrite, (req, res) => answer(req, res,
    (signal) => writer.merge(writeRepo(req), req.params.number, req.body, { signal }), { failure: WRITE_FAILED }));
  app.post('/api/projects/:id/github/issues/:number/comments', localWrite, (req, res) => answer(req, res,
    (signal) => writer.comment(writeRepo(req), req.params.number, req.body.body, { signal }),
    { status: 201, failure: WRITE_FAILED }));
}
