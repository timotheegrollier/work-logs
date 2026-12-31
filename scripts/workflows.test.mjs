// Tests unitaires des workflows GitHub Actions.
// Validation statique : YAML parse, structure attendue, variables/secrets présents.
// Ces tests compensent l'absence d'analyseur de workflows (actionlint) dans les outils.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

// Pas de repli silencieux : sans js-yaml (dépendance transitive d'electron-builder), les
// assertions de structure sautaient et un YAML cassé passait.
const yaml = await import(pathToFileURL('./node_modules/js-yaml/dist/js-yaml.mjs').href);

describe('workflow Worker Cloudflare (relais de jetons et IA, sans front : la PWA est sur Pages)', () => {
  test('le workflow existe et est un YAML valide', () => {
    const content = readFileSync('./.github/workflows/worker-cloudflare.yml', 'utf8');
    assert.ok(content.trim().length > 0, 'fichier non vide');
    const wf = yaml.load(content);
    assert.equal(wf.name, 'Worker Cloudflare');
    assert.equal(wf.on.push.branches?.[0], 'master');
    assert.ok(wf.on.push.paths.some(p => p === 'oauth-proxy/**'), 'déclenche sur oauth-proxy/**');
    assert.ok(!wf.on.push.paths.includes('web/**'), 'un changement web ne redéploie pas le Worker');
    assert.equal(wf.jobs['deploy-cloudflare']['runs-on'], 'ubuntu-24.04');
    // Pas le groupe « gh-pages » de « Dépôts » : ce workflow ne pousse pas sur gh-pages,
    // et un run de « Dépôts » en attente serait annulé par le sien.
    assert.equal(wf.concurrency?.group, 'worker-cloudflare');
  });

  test('les credentials Cloudflare sont des secrets, pas en dur', () => {
    const content = readFileSync('./.github/workflows/worker-cloudflare.yml', 'utf8');
    assert.ok(content.includes('secrets.CLOUDFLARE_API_TOKEN'), 'CLOUDFLARE_API_TOKEN est un secret GitHub');
    assert.ok(content.includes('secrets.CLOUDFLARE_ACCOUNT_ID'), 'CLOUDFLARE_ACCOUNT_ID est un secret GitHub');
    assert.ok(
      !content.match(/CLOUDFLARE_API_TOKEN:\s*['"][A-Za-z0-9]{40,}/),
      'pas de token en dur',
    );
    assert.ok(
      !content.match(/CLOUDFLARE_ACCOUNT_ID:\s*['"][0-9]{1,20}/),
      'pas d\'ID en dur',
    );
  });

  test('le deploy part de oauth-proxy/ (wrangler lit le wrangler.toml du relais)', () => {
    const content = readFileSync('./.github/workflows/worker-cloudflare.yml', 'utf8');
    // Sans `cd oauth-proxy`, wrangler verrait un dossier sans wrangler.toml et
    // lancerait un setup interactif (« wrangler init ») qui échoue en CI.
    assert.ok(content.includes('cd oauth-proxy'), 'deploy depuis oauth-proxy/');
    assert.ok(/npx --yes "wrangler@\$WRANGLER" deploy/.test(content), 'wrangler épinglé sur le lockfile');
    // Ni le groupe de « Dépôts » (gh-pages), qui seul pousse encore sur gh-pages.
    assert.ok(!content.includes('group: gh-pages'), 'pas de groupe gh-pages partagé');
  });

  test('aucun front construit ni publié : la PWA vit sur GitHub Pages', () => {
    const content = readFileSync('./.github/workflows/worker-cloudflare.yml', 'utf8');
    assert.ok(!content.includes('npm --prefix web'), 'pas de build web');
    assert.ok(!readFileSync('./oauth-proxy/wrangler.toml', 'utf8').includes('[assets]'), 'pas d’assets dans wrangler.toml');
  });
});

describe('workflow Dépôts (vérification des URLs publiques)', () => {
  const content = readFileSync('./.github/workflows/repos.yml', 'utf8');

  test('est un YAML valide, déclenché par la fin de « Release Linux »', () => {
    assert.ok(content.trim().length > 0, 'fichier non vide');
    const wf = yaml.load(content);
    assert.equal(wf.name, 'Dépôts');
    assert.equal(wf.on.workflow_run.workflows?.[0], 'Release Linux');
    assert.equal(wf.concurrency?.group, 'gh-pages');
    assert.equal(wf.jobs.repos['timeout-minutes'], 35);
  assert.ok(content.includes('filter: blob:none'), 'checkout partiel (D8)');
  });

  test('vérifie les URLs publiques après le push, avec un échec explicite', () => {
    const push = content.indexOf('origin publication:gh-pages');
    const verify = content.indexOf('node scripts/verify-repo.mjs');
    assert.ok(push >= 0, 'le push gh-pages existe');
    assert.ok(verify > push, 'la vérification suit le push');
    assert.match(content, /"\$TAG" "\$PAGES"/);
    assert.match(content, /--skip-deb/);
  });

  test('publier remplace l’unique commit de gh-pages et garde le reste de la branche', () => {
    const { run } = yaml.load(content).jobs.repos.steps.find((step) => step.name === 'Publier sur gh-pages');
    const dir = mkdtempSync(path.join(tmpdir(), 'worklogs-gh-pages-'));
    const bash = (script, env) => execFileSync('bash', ['-ec', script], { cwd: dir, encoding: 'utf8', env: { ...process.env, ...env } }).trim();
    const clone = 'rm -rf .pages; git clone -q --branch gh-pages --depth 1 "file://$PWD/origin.git" .pages';
    try {
      bash(`git init -q --bare origin.git
        git init -q -b gh-pages source; cd source
        mkdir rpm deb; echo page > index.html; echo 1 > rpm/a-1.rpm; echo 1 > deb/a-1.deb
        git add -A; git -c user.name=t -c user.email=t@t commit -q -m v1
        git push -q ../origin.git gh-pages`);
      for (const v of ['2', '3']) {
        bash(`${clone}; rm .pages/*/a-*; echo ${v} > .pages/rpm/a-${v}.rpm; echo ${v} > .pages/deb/a-${v}.deb`);
        bash(run, { TAG: `v${v}`, KEEP: '1' });
        assert.equal(bash('git -C origin.git rev-list --count gh-pages'), '1', 'aucun historique');
        assert.deepEqual(bash('git -C origin.git ls-tree -r --name-only gh-pages').split('\n'), [`deb/a-${v}.deb`, 'index.html', `rpm/a-${v}.rpm`]);
      }
      const before = bash('git -C origin.git rev-parse gh-pages');
      bash(clone);
      assert.match(bash(run, { TAG: 'v3', KEEP: '1' }), /rien de neuf/);
      assert.equal(bash('git -C origin.git rev-parse gh-pages'), before, 'rien de neuf, rien de poussé');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test('le vérificateur attend un délai borné et échoue explicitement', () => {
    const script = readFileSync('./scripts/verify-repo.mjs', 'utf8');
    assert.match(script, /DEFAULT_TIMEOUT_MS = 10 \* 60 \* 1000/);
    assert.match(script, /::error::/);
  });

  test('le checkout n’a plus à télécharger les blobs de gh-pages', () => {
    assert.ok(content.includes('filter: blob:none'), 'checkout partiel (D8)');
  });
});

describe('workflow CI Linux (tests et paquets en parallèle)', () => {
  const content = readFileSync('./.github/workflows/ci.yml', 'utf8');
  const wf = yaml.load(content);

  test('est un YAML valide, mêmes déclencheurs', () => {
    assert.equal(wf.name, 'CI Linux');
    assert.ok(wf.on.push.branches?.includes('**'));
    assert.ok('pull_request' in wf.on, 'toujours déclenché sur pull_request');
  });

  test('check.sh en trois parties parallèles qui couvrent toute la recette, chacune une fois', () => {
    const runs = Object.entries(wf.jobs).flatMap(([id, job]) => job.steps.filter((step) => step.run?.includes('scripts/check.sh')).map((step) => [id, step.run.trim()]));
    assert.deepEqual(runs, [['validate', './scripts/check.sh unit'], ['browser', './scripts/check.sh browser'], ['desktop', './scripts/check.sh desktop']]);
    const check = readFileSync('./scripts/check.sh', 'utf8');
    assert.match(check, /all \| unit \| browser \| desktop\)/, 'les mêmes parties dans check.sh');
    assert.ok(JSON.stringify(wf.jobs.browser).includes('playwright install --with-deps chromium'));
    assert.ok(JSON.stringify(wf.jobs.desktop).includes('install -y xvfb'));
    assert.equal(wf.jobs.desktop.env.WORKLOGS_TEST_NO_SANDBOX, '1');
    assert.ok(JSON.stringify(wf.jobs.validate).includes('check-release.mjs'), 'la version reste vérifiée');
    const reports = ['browser', 'desktop'].map((id) => wf.jobs[id].steps.find((step) => step.with?.name?.startsWith('test-reports')).with.name);
    assert.deepEqual(reports, ['test-reports-browser', 'test-reports-desktop']);
  });

  test('les paquets se construisent sans attendre les tests, une cible par job', () => {
    assert.ok(wf.jobs.build, 'job build présent');
    assert.equal(wf.jobs.build['timeout-minutes'], 15);
    assert.deepEqual(wf.jobs.build.strategy.matrix.target, ['AppImage', 'deb', 'rpm']);
    const validate = JSON.stringify(wf.jobs.validate);
    assert.ok(!validate.includes('desktop:dist'), 'validate ne construit plus les paquets');
    const steps = wf.jobs.build.steps;
    const dist = steps.find((step) => step.run?.includes('desktop:dist'));
    assert.match(dist.run, /-c\.linux\.target="\$TARGET"/, 'la cible du job, pas les trois');
    assert.equal(dist.env.XZ_DEFAULTS, '-T0');
    assert.ok(dist.env.WORKLOGS_GOOGLE_CLIENT_ID.includes('secrets.GOOGLE_DESKTOP_CLIENT_ID'));
    assert.ok(steps.some((step) => step.run?.includes('verify-package.mjs') && !step.if), 'chaque paquet vérifié');
    assert.equal(steps.find((step) => step.run?.includes('appimage-blockmap.mjs')).if, "matrix.target == 'AppImage'");
    assert.equal(steps.find((step) => step.run?.includes('install -y rpm')).if, "matrix.target == 'rpm'");
    assert.ok(steps.some((step) => step.run?.includes('release/latest-linux-$TARGET.yml')), 'entrée de mise à jour renommée par cible');
  });

  test('les installations attendent les trois cibles, pas leur fusion', () => {
    assert.equal(wf.jobs.packages.needs, 'build');
    const upload = wf.jobs.build.steps.find((step) => step.uses?.startsWith('actions/upload-artifact'));
    assert.equal(upload.with.name, 'pkg-${{ matrix.target }}');
    assert.equal(upload.with['if-no-files-found'], 'error');
    const download = wf.jobs.packages.steps.find((step) => step.uses?.startsWith('actions/download-artifact'));
    assert.deepEqual([download.with.pattern, download.with['merge-multiple']], ['pkg-*', true]);
  });

  test('la release garde son unique artefact linux-packages, avec un latest-linux.yml réuni et vérifié', () => {
    const merge = wf.jobs.merge;
    assert.equal(merge.needs, 'build');
    const run = merge.steps.map((step) => step.run ?? '').join('\n');
    assert.match(run, /node scripts\/merge-update-info\.mjs release/);
    const upload = merge.steps.find((step) => step.uses?.startsWith('actions/upload-artifact'));
    assert.equal(upload.with.name, 'linux-packages');
    assert.equal(upload.with['if-no-files-found'], 'error');
    assert.equal(upload.with['retention-days'], 14, 'le chemin rapide de la release relit un run de push');
    assert.ok(upload.with.path.includes('release/latest-linux.yml'));
    assert.ok(!upload.with.path.includes('latest-linux-*'), 'pas les entrées partielles');
  });
});

describe('workflow Release Linux (réutilise la CI de la branche)', () => {
  const wf = yaml.load(readFileSync('./.github/workflows/release.yml', 'utf8'));
  const precheck = wf.jobs.precheck.steps[0].run;

  test('le commit tagué doit appartenir à master', () => {
    assert.match(precheck, /compare\/\$SHA\.\.\.master/);
    assert.match(precheck, /identical/);
    assert.match(precheck, /ahead/);
  });

  test('un run de push vert sur ce SHA suffit, branche ou master', () => {
    assert.match(precheck, /\.event == "push"/);
    assert.ok(!precheck.includes('headBranch == "master"'), 'plus de seconde CI imposée sur master');
  });

  test('le checkout ne télécharge plus les blobs de gh-pages', () => {
    assert.ok(JSON.stringify(wf.jobs.release).includes('"filter":"blob:none"'));
  });
});
