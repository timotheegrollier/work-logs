import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { startApi, make } from './helpers.js';

describe('sauvegardes Google Drive', () => {
  test('exporte, liste, télécharge et restaure une sauvegarde WorkLogs', async () => {
    let stored;
    const calls = [];
    const remoteFiles = [];
    const google = {
      status: () => ({ available: true, configured: true, connected: true, pending: false, selectedIds: [] }),
      configure: () => ({}),
      connect: async () => ({}),
      disconnect: async () => ({}),
      async request(url, options = {}) {
        calls.push({ url, options });
        if (url.startsWith('/upload/drive/v3/files') && options.method === 'POST') {
          const file = { id: 'backup-1', name: 'WorkLogs backup.json', modifiedTime: '2026-09-17T10:00:00.000Z', size: '1234', mimeType: 'application/json' };
          remoteFiles.splice(0, remoteFiles.length, file);
          return file;
        }
        if (url.startsWith('/upload/drive/v3/files/backup-1') && options.method === 'PATCH') {
          return { id: 'backup-1', name: 'WorkLogs backup.json', modifiedTime: '2026-09-18T10:00:00.000Z', size: '1234', mimeType: 'application/json' };
        }
        if (url.startsWith('/drive/v3/files?') && url.includes('worklogs_type')) return { files: remoteFiles };
        if (url.startsWith('/drive/v3/files/backup-1?alt=media')) return JSON.stringify(stored);
        throw new Error(`appel Google inattendu: ${url}`);
      },
    };
    const api = await startApi({ google });
    try {
      const project = await make.project(api, 'Projet sauvegardé');
      const entry = await make.entry(api, { title: 'Contexte sauvegardé', project_id: project.id });
      const rich = '{"type":"doc","content":[{"type":"paragraph"}]}';
      api.db.prepare('UPDATE entries SET content_json=? WHERE id=?').run(rich, entry.id);
      api.db.prepare(`INSERT INTO google_documents
        (entry_id,document_id,tab_id,revision_id,synced_content_json,document_title,tab_title)
        VALUES (?,?,?,?,?,?,?)`).run(entry.id, 'google-backup-doc', 'tab-1', 'r1', rich, 'Dossier sauvegardé', 'Contexte');
      const task = await make.task(api, { title: 'Tâche sauvegardée', project_id: project.id });
      await api.post(`/api/tasks/${task.id}/documents/${entry.id}`);
      stored = (await api.get('/api/export')).body;

      const exported = await api.post('/api/google/backup/export');
      assert.equal(exported.status, 201);
      assert.deepEqual(exported.body, { id: 'backup-1', name: 'WorkLogs backup.json', modifiedTime: '2026-09-17T10:00:00.000Z', size: 1234, binaries: 0 });
      const upload = calls.find(call => call.url.startsWith('/upload/'));
      assert.match(upload.options.headers['Content-Type'], /^multipart\/related; boundary=/);
      assert.ok(Buffer.isBuffer(upload.options.body));
      assert.match(upload.options.body.toString(), /worklogs_type/);
      // Le multipart Drive exige de vrais CRLF (13,10), pas des antislashs littéraux.
      const boundary = upload.options.headers['Content-Type'].split('boundary=')[1];
      assert.ok(boundary && !/[\r\n]/.test(boundary));
      assert.ok(upload.options.body.includes(Buffer.from('\r\n')), 'le corps multipart utilise des CRLF');
      assert.ok(!upload.options.body.includes(Buffer.from('\\r\\n')), 'pas de séquence antislash-r-n littérale');
      assert.ok(upload.options.body.subarray(0, boundary.length + 4).equals(Buffer.from(`--${boundary}\r\n`)));
      assert.ok(upload.options.body.subarray(-boundary.length - 8).equals(Buffer.from(`\r\n--${boundary}--\r\n`)));

      const replaced = await api.post('/api/google/backup/export');
      assert.equal(replaced.status, 201);
      assert.equal(replaced.body.id, 'backup-1');
      assert.equal(calls.filter((call) => call.url.startsWith('/upload/drive/v3/files') && call.options.method === 'POST').length, 1);
      assert.equal(calls.filter((call) => call.url.startsWith('/upload/drive/v3/files/backup-1') && call.options.method === 'PATCH').length, 1);

      const listed = await api.get('/api/google/backup/list');
      assert.deepEqual(listed.body.files, [{ id: 'backup-1', name: 'WorkLogs backup.json', modifiedTime: '2026-09-17T10:00:00.000Z', size: 1234 }]);
      const downloaded = await api.get('/api/google/backup/backup-1');
      assert.equal(downloaded.body.version, 2);
      assert.equal(downloaded.body.google_documents.length, 1);
      assert.equal(downloaded.body.google_documents[0].document_id, 'google-backup-doc');

      await api.db.prepare('DELETE FROM task_entries').run();
      await api.db.prepare('DELETE FROM tasks').run();
      const restored = await api.post('/api/google/backup/backup-1/import');
      assert.equal(restored.status, 200);
      assert.deepEqual(restored.body, { ok: true, projects: 1, entries: 2, tasks: 1, binaries: 0, missingFiles: 0 });
      assert.equal(api.db.prepare("SELECT title FROM entries WHERE title='Contexte sauvegardé'").get().title, 'Contexte sauvegardé');
      assert.equal(api.db.prepare('SELECT COUNT(*) n FROM task_entries').get().n, 2);
      assert.equal(api.db.prepare('SELECT document_id FROM google_documents').get().document_id, 'google-backup-doc');
    } finally {
      await api.close();
    }
  });

  test('remplace la sauvegarde canonique et met les doublons à la corbeille, y compris paginés', async () => {
    const calls = [];
    const google = {
      status: () => ({ available: true, configured: true, connected: true, pending: false, selectedIds: [] }),
      configure: () => ({}), connect: async () => ({}), disconnect: async () => ({}),
      async request(url, options = {}) {
        calls.push({ url, options });
        if (url.startsWith('/drive/v3/files?') && !url.includes('pageToken=')) {
          return { files: [{ id: 'backup-newest', name: 'WorkLogs backup 2026.json', modifiedTime: '2026-09-18T10:00:00.000Z', size: '20', mimeType: 'application/json' }], nextPageToken: 'page-2' };
        }
        if (url.startsWith('/drive/v3/files?') && url.includes('pageToken=page-2')) {
          return { files: [{ id: 'backup-old', name: 'WorkLogs backup 2026-09-17.json', modifiedTime: '2026-09-17T10:00:00.000Z', size: '20', mimeType: 'application/json' }] };
        }
        if (url.startsWith('/upload/drive/v3/files/backup-newest') && options.method === 'PATCH') {
          return { id: 'backup-newest', name: 'WorkLogs backup.json', modifiedTime: '2026-09-18T11:00:00.000Z', size: '30', mimeType: 'application/json' };
        }
        if (url.startsWith('/drive/v3/files/backup-old') && options.method === 'PATCH') return { id: 'backup-old', trashed: true };
        throw new Error(`appel Google inattendu: ${url}`);
      },
    };
    const api = await startApi({ google });
    try {
      const result = await api.post('/api/google/backup/export');
      assert.equal(result.status, 201);
      assert.equal(result.body.id, 'backup-newest');
      assert.equal(calls.filter((call) => call.url.startsWith('/upload/drive/v3/files') && call.options.method === 'POST').length, 0);
      assert.equal(calls.filter((call) => call.url.startsWith('/upload/drive/v3/files/backup-newest') && call.options.method === 'PATCH').length, 1);
      const trash = calls.find((call) => call.url.startsWith('/drive/v3/files/backup-old'));
      assert.equal(trash.options.method, 'PATCH');
      assert.deepEqual(JSON.parse(trash.options.body), { trashed: true });
    } finally {
      await api.close();
    }
  });

  test('refuse une sauvegarde invalide sans modifier la base', async () => {
    let stored = { version: 999 };
    const google = {
      status: () => ({ available: true, configured: true, connected: true, pending: false, selectedIds: [] }),
      configure: () => ({}), connect: async () => ({}), disconnect: async () => ({}),
      request: async () => typeof stored === 'string' ? stored : JSON.stringify(stored),
    };
    const api = await startApi({ google });
    try {
      await make.project(api, 'À conserver');
      const result = await api.post('/api/google/backup/backup-1/import');
      assert.equal(result.status, 400);
      assert.match(result.body.error, /Version de sauvegarde/);
      assert.equal(api.db.prepare('SELECT COUNT(*) n FROM projects').get().n, 1);
      stored = '{bad';
      const malformed = await api.get('/api/google/backup/backup-1');
      assert.equal(malformed.status, 422);
    } finally {
      await api.close();
    }
  });

  test('le dépôt GitHub relié survit à l’export ; un ancien export le laisse vide', async () => {
    const { restoreBackup } = await import('../src/backup.js');
    const api = await startApi();
    try {
      const project = await make.project(api, 'Déploiement');
      await api.put(`/api/projects/${project.id}`, { github_repo: 'Murgat-Ingenierie/deployer' });
      const exported = (await api.get('/api/export')).body;
      assert.equal(exported.projects.find((row) => row.id === project.id).github_repo, 'Murgat-Ingenierie/deployer');

      await api.del(`/api/projects/${project.id}`);
      restoreBackup(api.db, exported);
      assert.equal(api.db.prepare('SELECT github_repo FROM projects WHERE id=?').get(project.id).github_repo, 'Murgat-Ingenierie/deployer');

      const legacy = structuredClone(exported);
      for (const row of legacy.projects) delete row.github_repo;
      await api.del(`/api/projects/${project.id}`);
      restoreBackup(api.db, legacy);
      assert.equal(api.db.prepare('SELECT github_repo FROM projects WHERE id=?').get(project.id).github_repo, null);
    } finally {
      await api.close();
    }
  });

  test('la restauration valide et conserve le résumé du projet et accepte les anciens exports', async () => {
    const { restoreBackup } = await import('../src/backup.js');
    const api = await startApi();
    try {
      const context_summary = '# MM\nDevis et facturation';
      const { body: project } = await api.post('/api/projects', { name: 'MM', context_summary });
      const exported = (await api.get('/api/export')).body;
      const read = () => api.db.prepare('SELECT context_summary FROM projects WHERE id=?').get(project.id).context_summary;
      assert.equal(exported.projects[0].context_summary, context_summary);
      await api.del(`/api/projects/${project.id}`);
      restoreBackup(api.db, exported);
      assert.equal(read(), context_summary);
      exported.projects[0].context_summary = true;
      assert.throws(() => restoreBackup(api.db, exported), /résumé du contexte/);
      assert.equal(read(), context_summary);
      delete exported.projects[0].context_summary;
      restoreBackup(api.db, exported);
      assert.equal(read(), null);
    } finally { await api.close(); }
  });

  test('les priorités survivent à l’export et les anciens exports reviennent en « normale »', async () => {
    const { restoreBackup } = await import('../src/backup.js');
    const api = await startApi();
    try {
      const haute = await make.task(api, { title: 'Prioritaire', priority: 'high' });
      const exported = (await api.get('/api/export')).body;
      assert.equal(exported.tasks.find((task) => task.id === haute.id).priority, 'high');

      await api.del(`/api/tasks/${haute.id}`);
      restoreBackup(api.db, exported);
      assert.equal(api.db.prepare('SELECT priority FROM tasks WHERE id=?').get(haute.id).priority, 'high');

      // Export d’avant la fonctionnalité : pas de champ priority.
      const legacy = structuredClone(exported);
      for (const task of legacy.tasks) delete task.priority;
      await api.del(`/api/tasks/${haute.id}`);
      restoreBackup(api.db, legacy);
      assert.equal(api.db.prepare('SELECT priority FROM tasks WHERE id=?').get(haute.id).priority, 'normal');

      legacy.tasks[0].priority = 'critique';
      assert.throws(() => restoreBackup(api.db, legacy), /Priorité de tâche invalide/);
    } finally {
      await api.close();
    }
  });

  test('restaure la note principale et son pourcentage sans dupliquer le contenu', async () => {
    const { restoreBackup } = await import('../src/backup.js');
    const api = await startApi();
    try {
      const created = await make.task(api, { title: 'Suivre le devis', progress: 35, content_md: 'Contrôler les devis reçus' });
      const exported = (await api.get('/api/export')).body;
      await api.del(`/api/entries/${created.entry_id}`);
      assert.equal((await api.get(`/api/entries/${created.entry_id}`)).status, 404);
      restoreBackup(api.db, exported);
      const { body } = await api.get('/api/state');
      assert.equal(body.entries.length, 1);
      assert.equal(body.tasks.length, 1);
      assert.equal(body.tasks[0].entry_id, created.entry_id);
      assert.equal(body.tasks[0].progress, 35);
      const restored = (await api.get(`/api/entries/${created.entry_id}`)).body;
      assert.equal(restored.status, 'doing');
      assert.equal(restored.content_md, 'Contrôler les devis reçus');
    } finally {
      await api.close();
    }
  });

  test('statut et archivage survivent à l’export et se normalisent pour les anciens exports', async () => {
    const { restoreBackup } = await import('../src/backup.js');
    const api = await startApi();
    try {
      const entry = await make.entry(api, { title: 'À archiver' });
      await api.put(`/api/entries/${entry.id}`, { archived: 1, status: 'done', pinned: 1 });
      const exported = (await api.get('/api/export')).body;
      assert.equal(exported.entries.find((row) => row.id === entry.id).archived, 1);
      assert.equal(exported.entries.find((row) => row.id === entry.id).status, 'done');
      assert.equal(exported.entries.find((row) => row.id === entry.id).pinned, 1);

      await api.del(`/api/entries/${entry.id}`);
      restoreBackup(api.db, exported);
      assert.equal(api.db.prepare('SELECT archived FROM entries WHERE id=?').get(entry.id).archived, 1);
      assert.equal(api.db.prepare('SELECT status FROM entries WHERE id=?').get(entry.id).status, 'done');
      assert.equal(api.db.prepare('SELECT pinned FROM entries WHERE id=?').get(entry.id).pinned, 1);

      const legacy = structuredClone(exported);
      for (const row of legacy.entries) {
        delete row.archived;
        delete row.status;
        delete row.pinned;
      }
      await api.del(`/api/entries/${entry.id}`);
      restoreBackup(api.db, legacy);
      assert.equal(api.db.prepare('SELECT archived FROM entries WHERE id=?').get(entry.id).archived, 0);
      assert.equal(api.db.prepare('SELECT status FROM entries WHERE id=?').get(entry.id).status, 'todo');
      assert.equal(api.db.prepare('SELECT pinned FROM entries WHERE id=?').get(entry.id).pinned, 0);

      legacy.entries[0].status = 'blocked';
      assert.throws(() => restoreBackup(api.db, legacy), /Statut d’entrée invalide/);
      delete legacy.entries[0].status;
      legacy.entries[0].archived = 2;
      assert.throws(() => restoreBackup(api.db, legacy), /Archivage d’entrée invalide/);
      delete legacy.entries[0].archived;
      legacy.entries[0].pinned = 2;
      assert.throws(() => restoreBackup(api.db, legacy), /Épinglage d’entrée invalide/);
    } finally {
      await api.close();
    }
  });

  test('signale que les sauvegardes Drive sont réservées au desktop', async () => {
    const api = await startApi();
    try {
      assert.equal((await api.post('/api/google/backup/export')).status, 503);
      assert.equal((await api.get('/api/google/backup/list')).status, 503);
    } finally {
      await api.close();
    }
  });
});
