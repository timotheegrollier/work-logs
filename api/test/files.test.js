import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { startApi, make } from './helpers.js';

describe('pièces jointes', () => {
  let api;
  before(async () => { api = await startApi(); });
  after(() => api.close());

  test('conserve les accents du nom transmis par le navigateur', async () => {
    const entry = await make.entry(api);
    const uploaded = await api.upload('pièce jointe été.txt', 'contenu', { entry_id: entry.id });
    assert.equal(uploaded.status, 201);
    assert.equal(uploaded.body.filename, 'pièce jointe été.txt');
    const downloaded = await fetch(`${api.base}/api/files/${uploaded.body.stored}`);
    assert.match(downloaded.headers.get('content-disposition'), /filename\*=UTF-8''pi%C3%A8ce/);
  });

  test('attache un fichier à une entrée et le relit', async () => {
    const entry = await make.entry(api);
    const up = await api.upload('compte rendu.txt', 'contenu du fichier', { entry_id: entry.id });

    assert.equal(up.status, 201);
    assert.equal(up.body.filename, 'compte rendu.txt', 'le nom d’origine est conservé');
    assert.match(up.body.stored, /^[a-z0-9]+_compte_rendu\.txt$/, 'le nom disque est assaini');
    assert.equal(up.body.size, Buffer.byteLength('contenu du fichier'));
    assert.equal(up.body.entry_id, entry.id);

    const res = await fetch(`${api.base}/api/files/${up.body.stored}`);
    assert.equal(res.status, 200);
    assert.equal(await res.text(), 'contenu du fichier');
    assert.match(res.headers.get('content-disposition'), /compte/);
  });

  test('conserve les contenus de deux fichiers homonymes envoyés à la même milliseconde', async (t) => {
    const [first, second] = await Promise.all([make.entry(api), make.entry(api)]);
    const now = Date.now();
    t.mock.method(Date, 'now', () => now);
    const [a, b] = await Promise.all([
      api.upload('releve.txt', 'premier relevé', { entry_id: first.id }),
      api.upload('releve.txt', 'second relevé', { entry_id: second.id }),
    ]);

    assert.equal(a.status, 201);
    assert.equal(b.status, 201);
    assert.notEqual(a.body.stored, b.body.stored);
    const responses = await Promise.all([a, b].map(({ body }) => fetch(`${api.base}/api/files/${body.stored}`)));
    assert.deepEqual(await Promise.all(responses.map((response) => response.text())), ['premier relevé', 'second relevé']);
  });

  test('refuse un upload sans entrée valide, sans laisser de fichier orphelin', async () => {
    for (const fields of [{}, { entry_id: '' }, { entry_id: 'en_nope' }]) {
      const up = await api.upload('x.txt', 'x', fields);
      assert.equal(up.status, 400, JSON.stringify(fields));
      assert.equal(up.body.error, 'entry_id requis et valide');
    }
    assert.deepEqual(fs.readdirSync(api.uploadDir).filter((f) => f.endsWith('x.txt')), []);
  });

  test('refuse une requête sans fichier', async () => {
    const entry = await make.entry(api);
    const res = await api.post('/api/uploads', { entry_id: entry.id });
    assert.equal(res.status, 400);
    assert.match(res.body.error, /fichier requis/);
  });

  test('404 sur un fichier inconnu', async () => {
    const res = await fetch(`${api.base}/api/files/inexistant.txt`);
    assert.equal(res.status, 404);
  });

  test('404 si la ligne existe mais le fichier a disparu du disque', async () => {
    const entry = await make.entry(api);
    const up = await api.upload('perdu.txt', 'x', { entry_id: entry.id });
    fs.rmSync(path.join(api.uploadDir, up.body.stored));

    const res = await fetch(`${api.base}/api/files/${up.body.stored}`);
    assert.equal(res.status, 404);
  });

  test('l’aperçu sert les mêmes octets en `inline`, avec le type enregistré', async () => {
    const entry = await make.entry(api);
    const up = await api.upload('tableau.csv', 'a;b\n1;2', { entry_id: entry.id });
    // Le helper envoie tout en text/plain : on pose le vrai type comme le ferait un navigateur.
    api.db.prepare('UPDATE attachments SET mime=? WHERE id=?').run('text/csv', up.body.id);

    const preview = await fetch(`${api.base}/api/files/${up.body.stored}/preview`);
    assert.equal(preview.status, 200);
    assert.match(preview.headers.get('content-disposition'), /^inline; /);
    assert.match(preview.headers.get('content-disposition'), /filename="tableau\.csv"/);
    assert.equal(preview.headers.get('content-type'), 'text/csv');
    assert.equal(await preview.text(), 'a;b\n1;2');

    // Le téléchargement, lui, n'a pas changé de nature.
    const download = await fetch(`${api.base}/api/files/${up.body.stored}`);
    assert.match(download.headers.get('content-disposition'), /^attachment; /);
  });

  test('l’aperçu neutralise un type affichable dangereux', async () => {
    const entry = await make.entry(api);
    const up = await api.upload('piege.svg', '<svg/>', { entry_id: entry.id });
    api.db.prepare('UPDATE attachments SET mime=? WHERE id=?').run('image/svg+xml', up.body.id);

    const preview = await fetch(`${api.base}/api/files/${up.body.stored}/preview`);
    assert.equal(preview.status, 200);
    assert.match(preview.headers.get('content-type'), /^text\/plain/);
    assert.equal(preview.headers.get('x-content-type-options'), 'nosniff');
  });

  test('404 sur l’aperçu d’un fichier inconnu, comme au téléchargement', async () => {
    assert.equal((await fetch(`${api.base}/api/files/inexistant.txt/preview`)).status, 404);
  });

  test('ne sort pas du dossier d’uploads via le nom de fichier', async () => {
    const res = await fetch(`${api.base}/api/files/${encodeURIComponent('../../src/app.js')}`);
    assert.equal(res.status, 404);
  });

  test('supprimer la pièce jointe efface aussi le fichier disque', async () => {
    const entry = await make.entry(api);
    const up = await api.upload('a-effacer.txt', 'x', { entry_id: entry.id });
    const file = path.join(api.uploadDir, up.body.stored);
    assert.ok(fs.existsSync(file));

    assert.equal((await api.del(`/api/attachments/${up.body.id}`)).status, 200);
    assert.equal(fs.existsSync(file), false);
    assert.equal((await api.del(`/api/attachments/${up.body.id}`)).status, 404);
  });

  test('supprimer l’entrée efface ses fichiers et ses lignes', async () => {
    const entry = await make.entry(api);
    const up = await api.upload('lie.txt', 'x', { entry_id: entry.id });
    const file = path.join(api.uploadDir, up.body.stored);

    await api.del(`/api/entries/${entry.id}`);

    assert.equal(fs.existsSync(file), false, 'fichier disque supprimé');
    assert.equal(
      api.db.prepare('SELECT COUNT(*) n FROM attachments WHERE entry_id=?').get(entry.id).n,
      0,
      'ligne supprimée en cascade'
    );
  });
});
