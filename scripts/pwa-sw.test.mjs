import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { renderSw, readRootVersion, SW_ASSETS_PLACEHOLDER, SW_VERSION_PLACEHOLDER } from './pwa-sw.mjs';

test('injecte la version racine à chaque occurrence du marqueur', () => {
  const rendered = renderSw(`const VERSION = '${SW_VERSION_PLACEHOLDER}'; // ${SW_VERSION_PLACEHOLDER}`, '0.15.1');
  assert.equal(rendered, "const VERSION = '0.15.1'; // 0.15.1");
  assert.ok(!rendered.includes(SW_VERSION_PLACEHOLDER));
});

test('précache les fichiers du build à la place de leur marqueur, aucun par défaut', () => {
  const template = `const V = '${SW_VERSION_PLACEHOLDER}'; const A = ${SW_ASSETS_PLACEHOLDER};`;
  assert.equal(renderSw(template, '0.15.1', ['./assets/index-abc.js', './assets/index-abc.css']),
    "const V = '0.15.1'; const A = [\"./assets/index-abc.js\",\"./assets/index-abc.css\"];");
  assert.equal(renderSw(template, '0.15.1'), "const V = '0.15.1'; const A = [];");
  assert.throws(() => renderSw(template, '0.15.1', ['ok', 42]), /fichiers/);
});

test('refuse un gabarit sans marqueur ou une version mal formée', () => {
  assert.throws(() => renderSw('sans marqueur', '0.15.1'), /marqueur/);
  assert.throws(() => renderSw(SW_VERSION_PLACEHOLDER, '0.15'), /Version/);
  assert.throws(() => renderSw(SW_VERSION_PLACEHOLDER, 'v0.15.1'), /Version/);
});

test('lit la version du paquet racine', () => {
  assert.equal(readRootVersion(JSON.stringify({ version: '0.15.1' })), '0.15.1');
  assert.throws(() => readRootVersion('{invalide'), /illisible/);
  assert.throws(() => readRootVersion(JSON.stringify({ version: '0.15' })), /invalide/);
});

const SW_TEMPLATE = fs.readFileSync(
  path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'web', 'src', 'sw-template.js'), 'utf8');

/** Charge le gabarit rendu avec des globaux stubés, comme dans un worker. */
function loadSw({ fetchImpl, files = [], upgrade = false, assets = [] }) {
  const createdStores = [];
  const openedVersions = [];
  const precached = [];
  const listeners = {};
  const cached = new Map();
  const sandbox = {
    self: {
      addEventListener: (type, handler) => { listeners[type] = handler; },
      skipWaiting: () => {},
      clients: { claim: () => {} },
      location: { origin: 'https://pwa.test' },
    },
    caches: {
      open: async () => ({
        put: async (key, value) => { cached.set(String(key.url || key), value); },
        match: async (key) => cached.get(String(key.url || key)),
        addAll: async (urls) => { precached.push(...urls); },
      }),
      keys: async () => [],
      delete: async () => true,
      match: async (key) => cached.get(String(key.url || key)),
    },
    fetch: fetchImpl,
    indexedDB: {
      open: (name, version) => {
        openedVersions.push({ name, version });
        const request = {};
        queueMicrotask(() => {
          request.result = {
            objectStoreNames: { contains: (name) => createdStores.includes(name) },
            createObjectStore: (name) => { createdStores.push(name); },
            transaction: () => ({
              objectStore: () => ({
                getAll: () => {
                  const got = {};
                  queueMicrotask(() => {
                    got.result = files;
                    got.onsuccess();
                  });
                  return got;
                },
              }),
            }),
          };
          if (upgrade) request.onupgradeneeded();
          request.onsuccess();
        });
        return request;
      },
    },
    Response,
    URL,
  };
  vm.createContext(sandbox);
  vm.runInContext(renderSw(SW_TEMPLATE, '9.9.9', assets), sandbox, { filename: 'sw-template.js' });
  return { listeners, cached, createdStores, openedVersions, precached };
}

test('installation : le précache garde aussi les éditeurs chargés à la demande pour le hors-ligne', async () => {
  const assets = ['./assets/index-abc.js', './assets/index-abc.css', './assets/RichEditor-def.js', './assets/SharedFileEditor-ghi.js'];
  const env = loadSw({ fetchImpl: async () => new Response('asset'), assets });
  let installation;
  env.listeners.install({ waitUntil: (promise) => { installation = promise; } });
  await installation;
  assert.deepEqual(env.precached, ['./', './index.html', './manifest.webmanifest', './confidentialite.html', ...assets]);
});

const getEvent = (url, mode = 'cors') => {
  const event = { request: { method: 'GET', mode, url }, responses: [],
    respondWith(promise) { this.responses.push(promise); } };
  return event;
};

describe('routage fetch du service worker', () => {
  test("l'API hors fichiers n'est jamais interceptée", async () => {
    const { listeners } = loadSw({ fetchImpl: async () => new Response('{}') });
    for (const url of ['https://pwa.test/api/state', 'https://pwa.test/api/uploads']) {
      const event = getEvent(url);
      listeners.fetch(event);
      assert.equal(event.responses.length, 0);
    }
  });

  test('navigation : réseau d’abord, repli hors-ligne sur la coquille', async () => {
    const shell = new Response('<html></html>');
    const online = loadSw({ fetchImpl: async () => new Response('frais') });
    const nav = getEvent('https://pwa.test/', 'navigate');
    online.listeners.fetch(nav);
    assert.equal(await nav.responses[0].then((r) => r.text()), 'frais');

    const offline = loadSw({ fetchImpl: async () => { throw new Error('hors-ligne'); } });
    offline.cached.set('./index.html', shell);
    const retry = getEvent('https://pwa.test/', 'navigate');
    offline.listeners.fetch(retry);
    assert.equal(await retry.responses[0].then((r) => r.text()), '<html></html>');
  });

  test('navigation vers la politique : elle garde son URL et n’écrase pas la coquille', async () => {
    const env = loadSw({ fetchImpl: async () => new Response('<html>politique</html>') });
    const nav = getEvent('https://pwa.test/confidentialite.html', 'navigate');
    env.listeners.fetch(nav);
    assert.equal(await nav.responses[0].then((r) => r.text()), '<html>politique</html>');
    await new Promise((resolve) => setTimeout(resolve, 0));
    assert.equal(env.cached.has('https://pwa.test/confidentialite.html'), true);
    assert.equal(env.cached.has('./index.html'), false);

    const offline = loadSw({ fetchImpl: async () => { throw new Error('hors-ligne'); } });
    offline.cached.set('https://pwa.test/confidentialite.html', new Response('<html>politique</html>'));
    const retry = getEvent('https://pwa.test/confidentialite.html', 'navigate');
    offline.listeners.fetch(retry);
    assert.equal(await retry.responses[0].then((r) => r.text()), '<html>politique</html>');

    // GitHub Pages sert la PWA sous `/work-logs/` : ce chemin reste la coquille.
    const base = loadSw({ fetchImpl: async () => new Response('<html>base</html>') });
    const baseNav = getEvent('https://pwa.test/work-logs/', 'navigate');
    base.listeners.fetch(baseNav);
    assert.equal(await baseNav.responses[0].then((r) => r.text()), '<html>base</html>');
    await new Promise((resolve) => setTimeout(resolve, 0));
    assert.equal(base.cached.has('./index.html'), true);
  });

  test('ressource : cache d’abord, puis réseau mis en cache', async () => {
    const env = loadSw({ fetchImpl: async () => new Response('asset') });
    const first = getEvent('https://pwa.test/assets/app.js');
    env.listeners.fetch(first);
    assert.equal(await first.responses[0].then((r) => r.text()), 'asset');
    const failing = loadSw({ fetchImpl: async () => { throw new Error('hors-ligne'); } });
    failing.cached.set('https://pwa.test/assets/app.js', new Response('asset'));
    const second = getEvent('https://pwa.test/assets/app.js');
    failing.listeners.fetch(second);
    assert.equal(await second.responses[0].then((r) => r.text()), 'asset');
  });

  test('pièce jointe : réseau d’abord, sinon blob IndexedDB, sinon 404', async () => {
    const file = { stored: 'abc.pdf', mime: 'application/pdf', blob: new Blob(['contenu']) };
    const online = loadSw({ fetchImpl: async () => new Response('serveur'), files: [file] });
    const hit = getEvent('https://pwa.test/api/files/abc.pdf');
    online.listeners.fetch(hit);
    assert.equal(hit.responses.length, 1);
    assert.equal(await hit.responses[0].then((r) => r.text()), 'serveur');

    const offline = loadSw({ fetchImpl: async () => { throw new Error('hors-ligne'); }, files: [file] });
    const local = getEvent('https://pwa.test/api/files/abc.pdf');
    offline.listeners.fetch(local);
    const response = await local.responses[0];
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('content-type'), 'application/pdf');
    assert.equal(await response.text(), 'contenu');

    const missing = getEvent('https://pwa.test/api/files/absent.pdf');
    offline.listeners.fetch(missing);
    assert.equal((await missing.responses[0]).status, 404);
  });

  test('hébergement statique : une 404 réseau replie vers le blob local', async () => {
    const file = { stored: 'archi.ods', filename: 'archi.ods', mime: 'application/vnd.oasis.opendocument.spreadsheet', blob: new Blob(['tableur']) };
    const pages = loadSw({ fetchImpl: async () => new Response('<h1>404</h1>', { status: 404 }), files: [file] });
    const local = getEvent('https://pwa.test/api/files/archi.ods');
    pages.listeners.fetch(local);
    const response = await local.responses[0];
    assert.equal(response.status, 200);
    assert.equal(await response.text(), 'tableur');

    const unknown = getEvent('https://pwa.test/api/files/inconnu.ods');
    pages.listeners.fetch(unknown);
    assert.equal((await unknown.responses[0]).status, 404);
  });

  test('aperçu : mêmes octets servis `inline` et nommés, téléchargement toujours `attachment`', async () => {
    const file = { stored: 'abc.pdf', filename: 'devis é.pdf', mime: 'application/pdf', blob: new Blob(['contenu']) };

    // Hors-ligne : seuls les binaires locaux peuvent répondre, c'est le cas réel.
    const offline = loadSw({ fetchImpl: async () => { throw new Error('hors-ligne'); }, files: [file] });
    const preview = getEvent('https://pwa.test/api/files/abc.pdf/preview');
    offline.listeners.fetch(preview);
    const inline = await preview.responses[0];
    assert.equal(inline.status, 200);
    assert.equal(inline.headers.get('content-type'), 'application/pdf');
    assert.equal(inline.headers.get('content-disposition'), 'inline; filename="devis _.pdf"; filename*=UTF-8\'\'devis%20%C3%A9.pdf');
    assert.equal(await inline.text(), 'contenu');

    const download = getEvent('https://pwa.test/api/files/abc.pdf');
    offline.listeners.fetch(download);
    assert.match((await download.responses[0]).headers.get('content-disposition'), /^attachment; /);
  });

  test('joint un nom Unicode au téléchargement local sans altérer les octets', async () => {
    const bytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47]);
    const file = { stored: 'photo.png', filename: 'Relevé 🐟 30 € (été).png', mime: 'image/png', blob: new Blob([bytes]) };
    const env = loadSw({ fetchImpl: async () => new Response(null, { status: 404 }), files: [file] });
    const download = getEvent('https://pwa.test/work-logs/api/files/photo.png');
    env.listeners.fetch(download);
    const response = await download.responses[0];
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('content-disposition'),
      'attachment; filename="Relev_ _ 30 _ (_t_).png"; filename*=UTF-8\'\'Relev%C3%A9%20%F0%9F%90%9F%2030%20%E2%82%AC%20%28%C3%A9t%C3%A9%29.png');
    assert.deepEqual(new Uint8Array(await response.arrayBuffer()), bytes);
  });
});

test('une pièce jointe qui ouvre IndexedDB en premier crée aussi le schéma des catégories', async () => {
  const env = loadSw({ fetchImpl: async () => { throw new Error('hors-ligne'); }, upgrade: true });
  const event = getEvent('https://pwa.test/api/files/absent.txt');
  env.listeners.fetch(event);
  assert.equal((await event.responses[0]).status, 404);
  assert.deepEqual(env.openedVersions, [{ name: 'worklogs', version: 2 }]);
  assert.deepEqual(env.createdStores.sort(), ['projects', 'categories', 'entries', 'tasks', 'task_entries', 'attachments', 'google_documents'].sort());
});

// Google (Branding) exige une page d'accueil publique qui nomme l'application et
// renvoie à sa politique de confidentialité : un lien relatif cassé la ferait refuser.
test('page d’accueil publique : nomme WorkLogs et ses liens relatifs existent', () => {
  const publicDir = fileURLToPath(new URL('../web/public/', import.meta.url));
  const html = fs.readFileSync(path.join(publicDir, 'accueil.html'), 'utf8');
  assert.match(html, /<h1>WorkLogs<\/h1>/);
  const local = [...html.matchAll(/href="([^"]+)"/g)].map((m) => m[1]).filter((href) => !/^(https?:|mailto:)/.test(href));
  assert.ok(local.includes('confidentialite.html'));
  for (const href of local) assert.ok(fs.existsSync(path.join(publicDir, href)), href);
});
