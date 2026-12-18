import express from 'express';
import cors from 'cors';
import multer from 'multer';
import fs from 'node:fs';
import path from 'node:path';
import { uid, nowISO, today, tombstone, fold, refreshSearch } from './db.js';
import { decodeEntry, documentText, validateDocument } from './rich-document.js';
import { buildBackup } from './backup.js';
import { googleLink, registerGoogleRoutes } from './google-routes.js';
import { registerSharedRoutes } from './shared-routes.js';
import { registerGithubRoutes } from './github-routes.js';
import { attachmentHeader, inlineHeader } from './disposition.js';
import { categoryFor, nextCategory, categoryDescendants, registerCategoryRoutes } from './categories.js';
import { checklistProgress } from './checklist.js';
import { decodeProject, nextProjectFolders } from './project-folders.js';
import { normalizeGithubRepo } from './github-repo.js';
import { normalizeProjectContext } from './project-context.js';
import { inheritTaskCategories } from './task-categories.js';
import { createFollowUpAccess, registerFollowUpRoutes } from './follow-up-routes.js';
import { assertExpectedTaskPlanning, taskPlanningUsesDocuments } from './task-planning.js';
import { assertExpectedEntryEdit } from './entry-edit.js';
import { changedChecklistProgress, noteChecklistProgress, taskCreationStamp, taskIdForNote, taskState } from './task-state.js';
import { validateEntryMerge, assertEntryMergeSources, assertEntryMergeReplay, entryMergeTargetId, entryMergeClassification, isRewritableNote, assertTaskMergeSources, taskMergeTaskId, taskMergeAttributes } from './entry-merge.js';

export const STATUSES = ['todo', 'doing', 'done'];
export const PRIORITIES = ['low', 'normal', 'high'];
export const KINDS = ['note', 'procedure'];
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
/** `undefined`/`""` → priorité par défaut ; toute autre valeur inconnue est refusée. */
const priorityOf = (value, fallback = 'normal') => {
  const cleaned = str(value);
  if (cleaned === '') return fallback;
  return PRIORITIES.includes(cleaned) ? cleaned : null;
};
/** `undefined`/`""` → type par défaut ; toute autre valeur inconnue est refusée. */
const kindOf = (value, fallback = 'note') => {
  const cleaned = str(value);
  if (cleaned === '') return fallback;
  return KINDS.includes(cleaned) ? cleaned : null;
};

const bad = (res, msg) => res.status(400).json({ error: msg });
const notFound = (res, msg = 'introuvable') => res.status(404).json({ error: msg });
const str = (v) => (typeof v === 'string' ? v.trim() : '');
/** `""` et `undefined` → NULL, sinon la valeur nettoyée. */
const orNull = (v) => (str(v) === '' ? null : str(v));

/** Un champ optionnel n'est écrasé que s'il est explicitement fourni. */
const pick = (body, key, current, transform = (v) => v) =>
  body[key] === undefined ? current : transform(body[key]);

/**
 * La base parle `drive_file_id` (snake), l'API et le JSON parlent
 * `driveFileId` (comme la boîte mobile). Exposer les deux dupliquerait le
 * sens ; on ne sort que le camel, `null` quand le fichier est local seul.
 */
export const formatAttachment = (row) => {
  if (!row) return row;
  const { drive_file_id: _snake, driveFileId: _camel, ...rest } = row;
  return { ...rest, driveFileId: _snake || _camel || null };
};

export function createApp({ db, uploadDir, staticDir = null, google = null, autoSync = false, shared = null }) {
  fs.mkdirSync(uploadDir, { recursive: true });

  const app = express();
  app.use(cors());
  app.use(express.json({ limit: '5mb' }));
  // Synchro Drive : toute écriture réussie relance un passage (regroupé par le moteur).
  // Le dossier partagé et l'IA locale ne changent pas les données synchronisées.
  app.use((req, res, next) => {
    if (req.method !== 'GET' && req.path.startsWith('/api/')
      && !/^\/api\/(?:google\/(?:sync|status|connect|disconnect|configure|use-builtin|backup)|shared\/)/.test(req.path)) {
      res.on('finish', () => { if (res.statusCode < 400) app.locals.googleSync?.schedule(); });
    }
    next();
  });

  const upload = multer({
    storage: multer.diskStorage({
      destination: (_req, _file, cb) => cb(null, uploadDir),
      filename: (_req, file, cb) =>
        cb(null, uid() + '_' + file.originalname.replace(/[^\w.\-]+/g, '_')),
    }),
    limits: { fileSize: 100 * 1024 * 1024 },
  });

  const followUp = createFollowUpAccess(db);
  db.function('checklist_progress', { deterministic: true }, (markdown) => checklistProgress(markdown));
  const taskForEntry = db.prepare('SELECT * FROM tasks WHERE entry_id=?');
  const noteProgress = db.prepare('SELECT CASE WHEN content_json IS NULL THEN checklist_progress(content_md) END progress FROM entries WHERE id=?');
  const getEntryTask = (id) => followUp.metadata('task', taskForEntry.get(id));
  const getEntry = (id) => {
    const row = db.prepare('SELECT * FROM entries WHERE id=?').get(id);
    return row ? { ...followUp.metadata('entry', decodeEntry(row)), google_sync: googleLink(db, row), task: getEntryTask(id) ?? null } : row;
  };
  const getTask = (id) => followUp.metadata('task', db.prepare('SELECT * FROM tasks WHERE id=?').get(id));
  const getTaskWithDocuments = (id) => {
    const task = getTask(id);
    if (!task) return task;
    const documents = db.prepare(
      `SELECT e.id, e.title, e.entry_date, e.project_id, e.category_id, e.archived, e.status, e.updated_at,
              '' excerpt, 0 attachments,
              g.document_id google_document_id, g.tab_id google_tab_id,
              g.document_title google_document_title, g.tab_title google_tab_title
       FROM task_entries te
       JOIN entries e ON e.id = te.entry_id
       LEFT JOIN google_documents g ON g.entry_id = e.id
       WHERE te.task_id=?
       ORDER BY e.entry_date DESC, e.updated_at DESC, e.id ASC`
    ).all(id);
    return { ...task, documents };
  };
  const getProject = (id) => decodeProject(db.prepare('SELECT * FROM projects WHERE id=?').get(id));

  app.get('/api/health', (_req, res) => res.json({ ok: true, ts: nowISO() }));
  registerCategoryRoutes(app, db);
  registerFollowUpRoutes(app, db, followUp);

  // ---------------------------------------------------------------- état global
  // Un seul appel alimente tout l'écran : projets, entrées (sans le corps),
  // tâches et compteurs. Le front recharge cet endpoint après chaque mutation.
  app.get('/api/state', (req, res) => {
    const q = str(req.query.q);
    const projectId = str(req.query.project_id);
    const where = [];
    const args = [];
    if (projectId) {
      where.push('project_id=?');
      args.push(projectId);
    }
    const categoryId = str(req.query.category_id);
    if (categoryId === '__none__') where.push('category_id IS NULL');
    else if (categoryId) {
      const ids = categoryDescendants(db, categoryId);
      where.push(ids.length ? `category_id IN (${ids.map(() => '?').join(',')})` : '0=1');
      args.push(...ids);
    }

    // Les entrées sont jointes à google_documents : leurs colonnes doivent être
    // qualifiées, alors que la requête des tâches partage le même filtre brut.
    const entryWhere = where.map((clause) => clause === '0=1' ? clause : 'entries.' + clause);
    const entryArgs = [...args];
    if (q) {
      refreshSearch(db);
      entryWhere.push('entries.id IN (SELECT entry_id FROM entry_search WHERE text LIKE ?)');
      entryArgs.push(`%${fold(q)}%`);
    }
    const checklistByEntry = new Map();
    const entries = db
      .prepare(
        `SELECT entries.id, entries.title, entries.entry_date, entries.project_id, entries.category_id, entries.archived, entries.kind, entries.status, entries.pinned, entries.updated_at, entries.follow_up,
                substr(entries.content_md, 1, 240) excerpt,
                CASE WHEN entries.content_json IS NULL THEN checklist_progress(entries.content_md) END checklist_progress,
                (SELECT COUNT(*) FROM attachments a WHERE a.entry_id = entries.id) attachments,
                g.document_id google_document_id, g.tab_id google_tab_id,
                g.document_title google_document_title, g.tab_title google_tab_title,
                g.tab_order google_tab_order, g.tab_depth google_tab_depth, g.readonly_reason google_sync_blocked,
                (entries.content_json != g.synced_content_json) google_dirty
         FROM entries LEFT JOIN google_documents g ON g.entry_id = entries.id
          ${entryWhere.length ? 'WHERE ' + entryWhere.join(' AND ') : ''}
          ORDER BY entries.pinned DESC, entries.entry_date DESC, entries.updated_at DESC
          LIMIT 500`
      )
      .all(...entryArgs).map((entry) => {
        const task = getEntryTask(entry.id);
        checklistByEntry.set(entry.id, entry.checklist_progress);
        return { ...followUp.metadata('entry', entry), ...(task ? { task } : {}) };
      });

    const taskWhere = [...where];
    const taskArgs = [...args];
    if (q) {
      taskWhere.push('(fold(title) LIKE ? OR entry_id IN (SELECT entry_id FROM entry_search WHERE text LIKE ?))');
      const pattern = `%${fold(q)}%`;
      taskArgs.push(pattern, pattern);
    }
    const taskDocuments = db.prepare(
      `SELECT te.task_id, e.id, e.title, e.entry_date, e.project_id, e.category_id, e.archived, e.status, e.updated_at,
              g.document_id google_document_id, g.tab_id google_tab_id,
              g.document_title google_document_title, g.tab_title google_tab_title
       FROM task_entries te
       JOIN entries e ON e.id = te.entry_id
       LEFT JOIN google_documents g ON g.entry_id = e.id
       ORDER BY te.task_id, e.entry_date DESC, e.updated_at DESC, e.id ASC`
    ).all();
    const documentsByTask = new Map();
    for (const document of taskDocuments) {
      const documents = documentsByTask.get(document.task_id) || [];
      const { task_id: _taskId, ...summary } = document;
      documents.push(summary);
      documentsByTask.set(document.task_id, documents);
    }

    const tasks = db
      .prepare(
        `SELECT * FROM tasks
         ${taskWhere.length ? 'WHERE ' + taskWhere.join(' AND ') : ''}
         ORDER BY position ASC, updated_at DESC, id ASC
         LIMIT 500`
      )
      .all(...taskArgs)
      .map((task) => ({
        ...followUp.metadata('task', task), documents: documentsByTask.get(task.id) || [],
        checklist_progress: checklistByEntry.has(task.entry_id)
          ? checklistByEntry.get(task.entry_id) : noteProgress.get(task.entry_id)?.progress ?? null,
      }));

    // Pièces jointes rassemblées pour le panneau Procédures : celles des
    // procédures du filtre courant, métadonnées seules (binaires via /api/files).
    const procedureAttachments = db
      .prepare(
        `SELECT a.id, a.filename, a.stored, a.mime, a.size, a.entry_id, a.created_at, a.drive_file_id,
                entries.title entry_title, entries.entry_date, entries.project_id
         FROM attachments a JOIN entries ON entries.id = a.entry_id
          ${entryWhere.length ? 'WHERE ' + entryWhere.join(' AND ') + ' AND ' : 'WHERE '}entries.kind='procedure'
         ORDER BY a.created_at DESC
         LIMIT 500`
      )
      .all(...entryArgs)
      .map(formatAttachment);

    res.json({
      projects: db
        .prepare(
          `SELECT *,
                  (SELECT COUNT(*) FROM entries e WHERE e.project_id = projects.id) entries,
                  (SELECT COUNT(*) FROM tasks t WHERE t.project_id = projects.id AND t.status != 'done') open_tasks
           FROM projects ORDER BY name`
        )
        .all().map(decodeProject),
      entries,
      tasks,
      categories: db.prepare(`SELECT c.*,
        (SELECT COUNT(*) FROM entries e WHERE e.category_id=c.id) entries,
        (SELECT COUNT(*) FROM tasks t WHERE t.category_id=c.id AND t.status!='done') open_tasks
        FROM categories c ORDER BY c.name COLLATE NOCASE, c.id`).all(),
      procedure_attachments: procedureAttachments,
      stats: stats(db),
    });
  });

  // ---------------------------------------------------------------- entrées
  app.get('/api/entries/:id', (req, res) => {
    const entry = getEntry(req.params.id);
    if (!entry) return notFound(res, 'entrée introuvable');
    entry.attachments = db
      .prepare('SELECT * FROM attachments WHERE entry_id=? ORDER BY created_at DESC')
      .all(entry.id)
      .map(formatAttachment);
    res.json(entry);
  });

  app.post('/api/entries', (req, res) => {
    const b = req.body || {};
    const title = str(b.title);
    if (!title) return bad(res, 'titre requis');
    const date = str(b.entry_date) || today();
    if (!DATE_RE.test(date)) return bad(res, 'date invalide (AAAA-MM-JJ attendu)');
    if (orNull(b.project_id) && !getProject(str(b.project_id)))
      return bad(res, 'projet introuvable');
    const kind = kindOf(b.kind);
    if (!kind) return bad(res, 'type de document invalide (note ou procédure attendu)');
    const status = b.status === undefined ? 'todo' : b.status;
    if (!STATUSES.includes(status)) return bad(res, 'statut invalide');
    const categoryId = categoryFor(db, orNull(b.project_id), b.category_id);

    const id = uid('en_');
    const t = nowISO();
    const rich = b.content_json == null ? null : validateDocument(b.content_json);
    db.prepare(
      'INSERT INTO entries (id,title,content_md,entry_date,project_id,kind,status,created_at,updated_at,content_json,category_id) VALUES (?,?,?,?,?,?,?,?,?,?,?)'
    ).run(id, title, rich ? documentText(rich) : typeof b.content_md === 'string' ? b.content_md : '', date, orNull(b.project_id), kind, status, t, t, rich ? JSON.stringify(rich) : null, categoryId);
    res.status(201).json(getEntry(id));
  });

  app.put('/api/entries/:id', (req, res) => {
    const b = req.body || {};
    db.exec('BEGIN IMMEDIATE');
    try {
      const cur = getEntry(req.params.id);
      if (!cur) { db.exec('ROLLBACK'); return notFound(res, 'entrée introuvable'); }
      assertExpectedEntryEdit(b.expected_entry, cur, b.content_md !== undefined || b.content_json !== undefined);
      const reject = (message) => { db.exec('ROLLBACK'); return bad(res, message); };
      const title = pick(b, 'title', cur.title, str);
      if (!title) return reject('titre requis');
      const date = pick(b, 'entry_date', cur.entry_date, (v) => str(v) || cur.entry_date);
      if (!DATE_RE.test(date)) return reject('date invalide (AAAA-MM-JJ attendu)');
      const projectId = pick(b, 'project_id', cur.project_id, orNull);
      if (projectId && !getProject(projectId)) return reject('projet introuvable');
      const categoryId = nextCategory(db, b, cur, projectId);
      const archived = pick(b, 'archived', cur.archived ?? 0, (v) => (v ? 1 : 0));
      const pinned = pick(b, 'pinned', cur.pinned ?? 0, (v) => (v ? 1 : 0));
      const kind = pick(b, 'kind', cur.kind ?? 'note', (v) => kindOf(v, cur.kind ?? 'note'));
      if (!kind) return reject('type de document invalide (note ou procédure attendu)');
      if (cur.task && kind !== 'note') return reject('Retire le suivi de tâche avant de transformer la note en procédure.');
      const requestedStatus = pick(b, 'status', cur.status);
      if (!STATUSES.includes(requestedStatus)) return reject('statut invalide');

      const rich = b.content_json === undefined ? cur.content_json : b.content_json;
      if (rich !== null) validateDocument(rich);
      if (cur.content_json && rich === null) return reject('la conversion d’un document riche en Markdown n’est pas prise en charge');

      const time = nowISO();
      const content = rich ? documentText(rich) : pick(b, 'content_md', cur.content_md, (v) => typeof v === 'string' ? v : cur.content_md);
      const serialized = rich ? JSON.stringify(rich) : null;
      const state = cur.task && taskState(b.status, undefined, cur.task,
        changedChecklistProgress(cur, { content_md: content, content_json: rich }));
      const status = state?.status ?? requestedStatus;
      const changedClassification = categoryId !== cur.category_id || projectId !== cur.project_id;
      const changedSharedFields = title !== cur.title || changedClassification;
      const changedNote = !cur.task || changedSharedFields || content !== cur.content_md || date !== cur.entry_date
        || archived !== cur.archived || pinned !== (cur.pinned ?? 0) || kind !== cur.kind
        || serialized !== (cur.content_json ? JSON.stringify(cur.content_json) : null);
      db.prepare(
        'UPDATE entries SET title=?, content_md=?, entry_date=?, project_id=?, archived=?, pinned=?, kind=?, status=?, updated_at=?, content_json=?, category_id=? WHERE id=?'
      ).run(title, content, date, projectId, archived, pinned, kind, status, changedNote ? time : cur.updated_at,
        serialized, categoryId, cur.id);
      const statusChanged = cur.task && cur.task.status !== status;
      const progressChanged = state && state.progress !== cur.task.progress;
      if (state && (changedSharedFields || statusChanged || progressChanged)) {
        db.prepare('UPDATE tasks SET title=?, project_id=?, category_id=?, status=?, progress=?, updated_at=? WHERE id=?')
          .run(title, projectId, categoryId, status, state.progress, statusChanged || progressChanged ? time : cur.task.updated_at, cur.task.id);
        if (statusChanged) moveTaskToEnd(cur.task, status, time);
      }
      if (changedClassification) inheritTaskCategories(db, time, { entryId: cur.id, excludeTaskId: cur.task?.id });
      db.exec('COMMIT');
    } catch (error) { db.exec('ROLLBACK'); throw error; }
    res.json(getEntry(req.params.id));
  });

  app.delete('/api/entries/:id', (req, res) => {
    const cur = getEntry(req.params.id);
    if (!cur) return notFound(res, 'entrée introuvable');
    for (const a of db.prepare('SELECT stored FROM attachments WHERE entry_id=?').all(cur.id)) {
      fs.rmSync(path.join(uploadDir, a.stored), { force: true });
    }
    db.exec('BEGIN IMMEDIATE');
    try {
      if (cur.task) removeTask(cur.task);
      db.prepare('DELETE FROM entries WHERE id=?').run(cur.id);
      tombstone(db, 'entry', cur.id);
      db.exec('COMMIT');
    } catch (error) { db.exec('ROLLBACK'); throw error; }
    res.json({ ok: true });
  });

  app.post('/api/entries/:id/copy', (req, res) => {
    const original = getEntry(req.params.id);
    if (!original) return notFound(res, 'entrée introuvable');
    const id = uid('en_'), time = nowISO(), written = [];
    const rich = original.content_json ? structuredClone(original.content_json) : null;
    let markdown = original.content_md;
    const replaceImage = (node, from, to) => {
      if (node.attrs?.src === from) node.attrs.src = to;
      for (const child of node.content || []) replaceImage(child, from, to);
    };
    db.exec('BEGIN');
    try {
      db.prepare('INSERT INTO entries (id,title,content_md,content_json,entry_date,project_id,kind,created_at,updated_at,category_id) VALUES (?,?,?,?,?,?,?,?,?,?)')
        .run(id, `${original.title} — copie locale`, markdown, rich ? JSON.stringify(rich) : null, original.entry_date, original.project_id, original.kind ?? 'note', time, time, original.category_id);
      for (const attachment of db.prepare('SELECT * FROM attachments WHERE entry_id=?').all(original.id)) {
        const stored = uid('copy_') + path.extname(attachment.stored);
        const target = path.join(uploadDir, stored);
        fs.copyFileSync(path.join(uploadDir, attachment.stored), target);
        written.push(target);
        db.prepare('INSERT INTO attachments (id,filename,stored,mime,size,entry_id,created_at,drive_file_id) VALUES (?,?,?,?,?,?,?,?)')
          .run(uid('at_'), attachment.filename, stored, attachment.mime, attachment.size, id, time, attachment.drive_file_id || '');
        const from = `/api/files/${attachment.stored}`, to = `/api/files/${stored}`;
        markdown = markdown.split(from).join(to);
        if (rich) replaceImage(rich, from, to);
      }
      db.prepare('UPDATE entries SET content_md=?,content_json=? WHERE id=?')
        .run(rich ? documentText(rich) : markdown, rich ? JSON.stringify(rich) : null, id);
      db.exec('COMMIT');
      res.status(201).json(getEntry(id));
    } catch (e) {
      db.exec('ROLLBACK');
      for (const file of written) fs.rmSync(file, { force: true });
      throw e;
    }
  });

  /** La note fusionnée reprend les pièces jointes et les liens aux tâches de sa source, qui disparaît. */
  const absorbEntry = (targetId, sourceId, time) => {
    db.prepare('UPDATE attachments SET entry_id=? WHERE entry_id=?').run(targetId, sourceId);
    db.prepare('INSERT OR IGNORE INTO task_entries (task_id,entry_id,created_at) SELECT task_id,?,? FROM task_entries WHERE entry_id=?')
      .run(targetId, time, sourceId);
    db.prepare('DELETE FROM entries WHERE id=?').run(sourceId);
    tombstone(db, 'entry', sourceId);
  };

  // Fusion d’entrées (§70) : la note relue remplace ses sources, en une transaction.
  // Pièces jointes et liens aux tâches passent sur la nouvelle entrée ; une source
  // modifiée depuis la proposition (source_key) refuse tout, et rejouer la même
  // demande rend la même entrée.
  app.post('/api/entries/merge', async (req, res, next) => {
    try {
      const body = validateEntryMerge(req.body);
      // Calculé avant BEGIN : aucune autre requête ne s'intercale dans la transaction.
      const id = await entryMergeTargetId(body);
      const replay = getEntry(id);
      if (replay) {
        assertEntryMergeReplay(body, replay);
        return res.json(replay);
      }
      const sources = body.sources.map((source) => getEntry(source.id));
      assertEntryMergeSources(body, sources);
      const tracked = sources.filter((entry) => entry.task);
      if (tracked.length > 1) return bad(res, 'Fusionne les tâches depuis le tableau pour réunir leurs notes.');
      const primary = tracked[0];
      const task = primary?.task;
      const { project_id, category_id, kind } = primary ?? entryMergeClassification(sources);
      const time = nowISO();
      db.exec('BEGIN');
      try {
        db.prepare('INSERT INTO entries (id,title,content_md,entry_date,project_id,category_id,kind,status,archived,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)')
          .run(id, body.title, body.content_md, today(), project_id, category_id, kind, task?.status ?? 'todo', primary?.archived ?? 0, time, time);
        if (task) db.prepare('UPDATE tasks SET entry_id=?,title=?,project_id=?,category_id=?,updated_at=? WHERE id=?')
          .run(id, body.title, project_id, category_id, time, task.id);
        for (const source of sources) absorbEntry(id, source.id, time);
        db.exec('COMMIT');
      } catch (error) {
        db.exec('ROLLBACK');
        throw error;
      }
      res.json(getEntry(id));
    } catch (error) {
      next(error);
    }
  });

  // ---------------------------------------------------------------- tâches
  const nextTaskPosition = db.prepare('SELECT COALESCE(MAX(position),-1)+1 p FROM tasks WHERE status=?');
  const insertTask = db.prepare(`INSERT INTO tasks
    (id,entry_id,title,status,progress,due_date,pinned,position,priority,project_id,category_id,created_at,updated_at)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`);
  const insertTaskNote = db.prepare(`INSERT INTO entries
    (id,title,content_md,entry_date,project_id,category_id,kind,status,created_at,updated_at)
    VALUES (?,?,?,?,?,?,'note',?,?,?)`);
  const linkTaskEntry = db.prepare('INSERT INTO task_entries (task_id,entry_id,created_at) VALUES (?,?,?)');
  const googlePushPending = new Set();
  const addTask = ({ id, entryId, title, status, progress, dueDate, pinned, priority, projectId, categoryId, time }) => {
    insertTask.run(id, entryId, title, status, progress, dueDate, pinned, nextTaskPosition.get(status).p, priority, projectId, categoryId, time, time);
    linkTaskEntry.run(id, entryId, time);
    db.prepare("DELETE FROM sync_tombstones WHERE kind='task' AND id=?").run(id);
  };
  const moveTaskToEnd = (task, status, time) => {
    db.prepare('UPDATE tasks SET position=? WHERE id=?').run(nextTaskPosition.get(status).p, task.id);
    renumber(db, task.status);
    renumber(db, status);
    if (status === 'done') archiveTaskDocuments(db, task.id, time, { withNote: true });
    else if (task.status === 'done') restoreTaskNote(db, task.id, time);
  };
  const removeTask = (task) => {
    for (const { entry_id } of db.prepare('SELECT entry_id FROM task_entries WHERE task_id=?').all(task.id)) {
      if (entry_id !== task.entry_id) tombstone(db, 'link', `${task.id}|${entry_id}`);
    }
    db.prepare('DELETE FROM tasks WHERE id=?').run(task.id);
    tombstone(db, 'task', task.id);
    renumber(db, task.status);
  };

  app.post('/api/entries/:id/task', (req, res) => {
    const source = getEntry(req.params.id);
    if (!source) return notFound(res, 'entrée introuvable');
    const b = req.body || {};
    const title = b.title === undefined ? source.title : str(b.title);
    if (!title) return bad(res, 'titre requis');
    const dueDate = orNull(b.due_date);
    if (dueDate && !DATE_RE.test(dueDate)) return bad(res, 'échéance invalide (AAAA-MM-JJ attendu)');
    const priority = priorityOf(b.priority);
    if (!priority) return bad(res, 'priorité invalide (basse, normale ou haute attendue)');
    if (b.content_md !== undefined && typeof b.content_md !== 'string') return bad(res, 'contenu Markdown invalide');

    const convert = isRewritableNote(source) && title === source.title && b.content_md === undefined;
    const note = convert ? source : { content_md: b.content_md ?? title };
    const { status, progress } = taskState(b.status, b.progress, { status: convert ? source.status : 'todo', progress: 0 }, noteChecklistProgress(note));
    if (convert && source.task) return res.json(getTaskWithDocuments(source.task.id));
    if (convert && googlePushPending.has(source.id)) {
      return res.status(409).json({ error: 'Attends la fin de la synchronisation Google avant de suivre cette note comme tâche.' });
    }
    const entryId = convert ? source.id : uid('en_');
    const id = taskIdForNote(entryId);
    db.exec('BEGIN IMMEDIATE');
    try {
      const deletedAt = db.prepare("SELECT deleted_at FROM sync_tombstones WHERE kind='task' AND id=?").get(id)?.deleted_at;
      const time = taskCreationStamp(nowISO(), deletedAt);
      if (convert) {
        db.prepare('UPDATE entries SET status=? WHERE id=?').run(status, entryId);
      } else {
        insertTaskNote.run(entryId, title, b.content_md ?? title, today(), source.project_id, source.category_id, status, time, time);
      }
      addTask({ id, entryId, title, status, progress, dueDate, pinned: 0, priority, projectId: source.project_id, categoryId: source.category_id, time });
      if (!convert) linkTaskEntry.run(id, source.id, time);
      if (status === 'done') archiveTaskDocuments(db, id, time, { withNote: true });
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
    res.status(201).json(getTaskWithDocuments(id));
  });

  // Fusion de tâches : réunit leurs notes et reprend les références sans les modifier.
  // Clé de source et rejeu comme pour la fusion d’entrées.
  app.post('/api/tasks/merge', async (req, res, next) => {
    try {
      const body = validateEntryMerge(req.body, 'tâches');
      // Calculé avant BEGIN : aucune autre requête ne s'intercale dans la transaction.
      const entryId = await entryMergeTargetId(body);
      const taskId = taskMergeTaskId(entryId);
      if (getTask(taskId)) {
        const replay = getEntry(entryId) ?? {};
        assertEntryMergeReplay(body, replay);
        return res.json(replay);
      }
      const sources = body.sources.map((source) => getTask(source.id));
      const documentsOf = (id) => db.prepare('SELECT entry_id FROM task_entries WHERE task_id=?').all(id).map((link) => getEntry(link.entry_id));
      assertTaskMergeSources(body, sources, documentsOf);
      const { status, progress, due_date, pinned, priority, project_id, category_id } = taskMergeAttributes(sources);
      const selectedNotes = new Set(sources.map((task) => task.entry_id));
      const documents = new Map(sources.flatMap((task) => documentsOf(task.id)).map((entry) => [entry.id, entry]));
      const time = nowISO();
      db.exec('BEGIN');
      try {
        insertTaskNote.run(entryId, body.title, body.content_md, today(), project_id, category_id, status, time, time);
        addTask({ id: taskId, entryId, title: body.title, status, progress, dueDate: due_date, pinned, priority, projectId: project_id, categoryId: category_id, time });
        for (const entry of documents.values()) {
          if (selectedNotes.has(entry.id)) absorbEntry(entryId, entry.id, time);
          else linkTaskEntry.run(taskId, entry.id, time);
        }
        for (const task of sources) removeTask(task);
        renumber(db, status);
        if (status === 'done') archiveTaskDocuments(db, taskId, time, { withNote: true });
        db.exec('COMMIT');
      } catch (error) {
        db.exec('ROLLBACK');
        throw error;
      }
      res.json(getEntry(entryId));
    } catch (error) {
      next(error);
    }
  });

  // Répare une ancienne tâche sans note, après contrôle de l'instantané de l'assistant.
  app.post('/api/tasks/:id/entry', (req, res) => {
    const b = req.body || {};
    const id = uid('en_');
    db.exec('BEGIN IMMEDIATE');
    try {
      const source = taskPlanningUsesDocuments(b.expected_planning)
        ? getTaskWithDocuments(req.params.id) : getTask(req.params.id);
      if (!source) { db.exec('ROLLBACK'); return notFound(res, 'tâche introuvable'); }
      assertExpectedTaskPlanning(b.expected_planning, source);
      const title = b.title === undefined ? source.title : str(b.title);
      if (!title) { db.exec('ROLLBACK'); return bad(res, 'titre requis'); }
      if (source.entry_id) {
        db.exec('ROLLBACK');
        return res.status(409).json({ error: 'Cette tâche a déjà une note. Modifie sa note pour compléter le contenu.' });
      }
      const content = typeof b.content_md === 'string' ? b.content_md : '';
      const time = nowISO();
      const { status, progress } = taskState(undefined, undefined, source, noteChecklistProgress({ content_md: content }));
      insertTaskNote.run(id, title, content, today(), source.project_id, source.category_id, status, time, time);
      db.prepare('UPDATE tasks SET entry_id=?,title=?,status=?,progress=?,updated_at=? WHERE id=?').run(id, title, status, progress, time, source.id);
      linkTaskEntry.run(source.id, id, time);
      if (source.status !== status) moveTaskToEnd(source, status, time);
      if (source.status === 'done') archiveTaskDocuments(db, source.id, time);
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
    res.status(201).json(getEntry(id));
  });

  app.post('/api/tasks', (req, res) => {
    const b = req.body || {};
    const title = str(b.title);
    if (!title) return bad(res, 'titre requis');
    if (b.content_md !== undefined && typeof b.content_md !== 'string') return bad(res, 'contenu Markdown invalide');
    const { status, progress } = taskState(str(b.status) || undefined, b.progress, undefined, noteChecklistProgress({ content_md: b.content_md ?? '' }));
    const dueDate = orNull(b.due_date);
    if (dueDate && !DATE_RE.test(dueDate)) return bad(res, 'échéance invalide (AAAA-MM-JJ attendu)');
    const priority = priorityOf(b.priority);
    if (!priority) return bad(res, 'priorité invalide (basse, normale ou haute attendue)');
    if (orNull(b.project_id) && !getProject(str(b.project_id)))
      return bad(res, 'projet introuvable');
    const categoryId = categoryFor(db, orNull(b.project_id), b.category_id);

    const entryId = uid('en_');
    const id = taskIdForNote(entryId);
    const time = nowISO();
    const projectId = orNull(b.project_id);
    db.exec('BEGIN');
    try {
      insertTaskNote.run(entryId, title, b.content_md ?? '', today(), projectId, categoryId, status, time, time);
      addTask({ id, entryId, title, status, progress, dueDate, pinned: b.pinned ? 1 : 0, priority, projectId, categoryId, time });
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
    res.status(201).json(getTaskWithDocuments(id));
  });

  app.put('/api/tasks/:id', (req, res) => {
    const b = req.body || {};
    // Lecture attendue et écriture sous le même verrou : une synchronisation ne
    // peut pas changer la tâche entre la comparaison et la nouvelle date.
    db.exec('BEGIN IMMEDIATE');
    try {
      const cur = taskPlanningUsesDocuments(b.expected_planning)
        ? getTaskWithDocuments(req.params.id) : getTask(req.params.id);
      if (!cur) { db.exec('ROLLBACK'); return notFound(res, 'tâche introuvable'); }
      assertExpectedTaskPlanning(b.expected_planning, cur);
      const reject = (message) => { db.exec('ROLLBACK'); return bad(res, message); };
      const title = pick(b, 'title', cur.title, str);
      if (!title) return reject('titre requis');
      const { status, progress } = taskState(str(b.status) || undefined, b.progress, cur);
      const priority = pick(b, 'priority', cur.priority ?? 'normal', (v) => priorityOf(v, cur.priority ?? 'normal'));
      if (!priority) return reject('priorité invalide (basse, normale ou haute attendue)');
      const projectId = pick(b, 'project_id', cur.project_id, orNull);
      if (projectId && !getProject(projectId)) return reject('projet introuvable');
      const categoryId = nextCategory(db, b, cur, projectId);
      const dueDate = pick(b, 'due_date', cur.due_date, orNull);
      if (b.due_date !== undefined && dueDate && !DATE_RE.test(dueDate)) return reject('échéance invalide (AAAA-MM-JJ attendu)');
      const pinned = pick(b, 'pinned', cur.pinned, (v) => v ? 1 : 0);
      const time = nowISO();
      const changedNote = title !== cur.title || projectId !== cur.project_id || categoryId !== cur.category_id;
      const changedTask = !cur.entry_id || status !== cur.status || progress !== cur.progress || dueDate !== cur.due_date
        || pinned !== cur.pinned || priority !== cur.priority;
      db.prepare('UPDATE tasks SET title=?, status=?, progress=?, due_date=?, pinned=?, priority=?, project_id=?, updated_at=?, category_id=? WHERE id=?')
        .run(title, status, progress, dueDate, pinned, priority, projectId, changedTask ? time : cur.updated_at, categoryId, cur.id);
      if (cur.entry_id && changedNote) {
        db.prepare('UPDATE entries SET title=?,status=?,project_id=?,category_id=?,updated_at=? WHERE id=?')
          .run(title, status, projectId, categoryId, time, cur.entry_id);
        if (projectId !== cur.project_id || categoryId !== cur.category_id) {
          inheritTaskCategories(db, time, { entryId: cur.entry_id, excludeTaskId: cur.id });
        }
      } else if (cur.status !== status) {
        db.prepare('UPDATE entries SET status=? WHERE id=?').run(status, cur.entry_id);
      }
      if (cur.status !== status) moveTaskToEnd(cur, status, time);
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
    res.json(getTask(req.params.id));
  });

  // Déplacement kanban : insère la carte à `position` dans la colonne `status`,
  // puis renumérote la colonne pour garder 0,1,2… sans trou.
  app.patch('/api/tasks/:id/move', (req, res) => {
    const cur = getTask(req.params.id);
    if (!cur) return notFound(res, 'tâche introuvable');
    const { status, position } = req.body || {};
    if (!STATUSES.includes(status)) return bad(res, 'statut invalide');
    const target = Number.isFinite(Number(position)) ? Math.max(0, Number(position)) : 0;

    const time = nowISO();
    db.exec('BEGIN');
    try {
      const { progress } = taskState(status, undefined, cur);
      db.prepare('UPDATE tasks SET status=?, progress=?, position=?, updated_at=? WHERE id=?')
        .run(status, progress, target - 0.5, time, cur.id);
      if (cur.status !== status) db.prepare('UPDATE entries SET status=? WHERE id=?').run(status, cur.entry_id);
      renumber(db, status);
      if (cur.status !== status) renumber(db, cur.status);
      if (cur.status !== 'done' && status === 'done') archiveTaskDocuments(db, cur.id, time, { withNote: true });
      else if (cur.status === 'done' && status !== 'done') restoreTaskNote(db, cur.id, time);
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
    res.json(getTask(cur.id));
  });

  app.post('/api/tasks/:id/documents/:entryId', (req, res) => {
    const task = getTask(req.params.id);
    if (!task) return notFound(res, 'tâche introuvable');
    const entry = getEntry(req.params.entryId);
    if (!entry) return notFound(res, 'entrée introuvable');
    const existing = db.prepare('SELECT * FROM task_entries WHERE task_id=? AND entry_id=?').get(task.id, entry.id);
    if (existing) return res.json(existing);
    const association = { task_id: task.id, entry_id: entry.id, created_at: nowISO() };
    db.exec('BEGIN');
    try {
      db.prepare('INSERT INTO task_entries (task_id, entry_id, created_at) VALUES (?,?,?)').run(
        association.task_id,
        association.entry_id,
        association.created_at
      );
      inheritTaskCategories(db, association.created_at, { taskId: task.id });
      if (task.status === 'done') archiveTaskDocuments(db, task.id, association.created_at);
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
    res.status(201).json(association);
  });

  app.delete('/api/tasks/:id/documents/:entryId', (req, res) => {
    const task = getTask(req.params.id);
    if (!task) return notFound(res, 'tâche introuvable');
    const entry = getEntry(req.params.entryId);
    if (!entry) return notFound(res, 'entrée introuvable');
    if (task.entry_id === entry.id) return res.status(409).json({ error: 'Cette note contient la tâche. Retire le suivi de tâche pour la conserver comme note.' });
    const result = db.prepare('DELETE FROM task_entries WHERE task_id=? AND entry_id=?').run(task.id, entry.id);
    if (!result.changes) return notFound(res, 'association introuvable');
    tombstone(db, 'link', `${task.id}|${entry.id}`);
    res.json({ ok: true });
  });

  app.delete('/api/tasks/:id', (req, res) => {
    const cur = getTask(req.params.id);
    if (!cur) return notFound(res, 'tâche introuvable');
    db.exec('BEGIN IMMEDIATE');
    try {
      db.prepare('UPDATE entries SET updated_at=? WHERE id=?').run(nowISO(), cur.entry_id);
      removeTask(cur);
      db.exec('COMMIT');
    } catch (error) { db.exec('ROLLBACK'); throw error; }
    res.json({ ok: true });
  });

  // ---------------------------------------------------------------- projets
  app.post('/api/projects', (req, res) => {
    const b = req.body || {};
    const name = str(b.name);
    if (!name) return bad(res, 'nom requis');
    let folders;
    let githubRepo;
    let contextSummary;
    try {
      folders = nextProjectFolders(b);
      githubRepo = normalizeGithubRepo(b.github_repo);
      contextSummary = normalizeProjectContext(b.context_summary);
    } catch (error) { return bad(res, error.message); }
    const id = uid('pr_');
    const time = nowISO();
    db.prepare('INSERT INTO projects (id,name,color,created_at,updated_at,shared_dir,shared_dirs,github_repo,context_summary) VALUES (?,?,?,?,?,?,?,?,?)').run(
      id,
      name,
      str(b.color) || '#4f7cff',
      time,
      time,
      folders.shared_dir,
      JSON.stringify(folders.shared_dirs),
      githubRepo,
      contextSummary
    );
    res.status(201).json(getProject(id));
  });

  app.put('/api/projects/:id', (req, res) => {
    const cur = getProject(req.params.id);
    if (!cur) return notFound(res, 'projet introuvable');
    const b = req.body || {};
    const name = pick(b, 'name', cur.name, str);
    if (!name) return bad(res, 'nom requis');
    let folders;
    let githubRepo;
    let contextSummary;
    try {
      folders = nextProjectFolders(b, cur);
      githubRepo = pick(b, 'github_repo', cur.github_repo ?? null, normalizeGithubRepo);
      contextSummary = pick(b, 'context_summary', cur.context_summary, normalizeProjectContext);
    } catch (error) { return bad(res, error.message); }
    db.prepare('UPDATE projects SET name=?, color=?, shared_dir=?, shared_dirs=?, github_repo=?, context_summary=?, updated_at=? WHERE id=?').run(
      name,
      pick(b, 'color', cur.color, (v) => str(v) || cur.color),
      folders.shared_dir,
      JSON.stringify(folders.shared_dirs),
      githubRepo,
      contextSummary,
      nowISO(),
      cur.id
    );
    res.json(getProject(cur.id));
  });

  // Les entrées et tâches sont conservées, simplement détachées (ON DELETE SET NULL).
  app.delete('/api/projects/:id', (req, res) => {
    const cur = getProject(req.params.id);
    if (!cur) return notFound(res, 'projet introuvable');
    const time = nowISO();
    db.exec('BEGIN');
    try {
      for (const category of db.prepare('SELECT id FROM categories WHERE project_id=?').all(cur.id)) {
        tombstone(db, 'category', category.id);
      }
      db.prepare('UPDATE entries SET project_id=NULL,category_id=NULL,updated_at=? WHERE project_id=?').run(time, cur.id);
      db.prepare('UPDATE tasks SET project_id=NULL,category_id=NULL,updated_at=CASE WHEN entry_id IS NULL THEN ? ELSE updated_at END WHERE project_id=?')
        .run(time, cur.id);
      db.prepare('DELETE FROM projects WHERE id=?').run(cur.id);
      // Lien vers un sous-dossier du partage : local, sans clé étrangère (§25).
      db.prepare('DELETE FROM shared_project_folders WHERE project_id=?').run(cur.id);
      tombstone(db, 'project', cur.id);
      db.exec('COMMIT');
    } catch (error) { db.exec('ROLLBACK'); throw error; }
    res.json({ ok: true });
  });

  // ---------------------------------------------------------------- fichiers
  app.post('/api/uploads', upload.single('file'), (req, res) => {
    if (!req.file) return bad(res, 'fichier requis (multipart "file")');
    const entryId = orNull((req.body || {}).entry_id);
    if (!entryId || !getEntry(entryId)) {
      fs.rmSync(path.join(uploadDir, req.file.filename), { force: true });
      return bad(res, 'entry_id requis et valide');
    }
    const id = uid('at_');
    // Les navigateurs transmettent les noms en UTF-8, Busboy les lit en latin1.
    // Conserver le nom initial si ce n’est pas une séquence UTF-8 valide.
    let filename = req.file.originalname;
    try { filename = new TextDecoder('utf-8', { fatal: true }).decode(Buffer.from(filename, 'latin1')); } catch {}
    db.prepare(
      'INSERT INTO attachments (id,filename,stored,mime,size,entry_id,created_at,drive_file_id) VALUES (?,?,?,?,?,?,?,?)'
    ).run(id, filename, req.file.filename, req.file.mimetype || '', req.file.size, entryId, nowISO(), '');
    res.status(201).json(formatAttachment(db.prepare('SELECT * FROM attachments WHERE id=?').get(id)));
  });

  /**
   * Retrouve une pièce jointe et son chemin absolu. `null` si la ligne, le nom
   * enregistré ou le fichier disque manque — les trois cas mènent au même 404,
   * la route ne devant rien laisser deviner de l'état interne.
   */
  const findAttachment = (storedParam) => {
    const stored = path.basename(storedParam);
    const att = db.prepare('SELECT * FROM attachments WHERE stored=?').get(stored);
    const file = path.join(uploadDir, stored);
    if (!att || !fs.existsSync(file)) return null;
    return { att, file: path.resolve(file) };
  };

  app.get('/api/files/:stored', (req, res) => {
    const found = findAttachment(req.params.stored);
    if (!found) return notFound(res, 'fichier introuvable');
    res.setHeader('Content-Disposition', attachmentHeader(found.att.filename));
    res.sendFile(found.file); // res.download() résolvait ce chemin ; sendFile l'exige déjà absolu.
  });

  /**
   * Mêmes octets, mais servis pour l'affichage : `inline` et le type réellement
   * enregistré à l'envoi, au lieu de forcer un téléchargement. Permet d'ouvrir
   * PDF, images, texte ou tableur dans l'aperçu intégré. Le chemin disque reste
   * `path.basename` : aucune traversée possible depuis l'URL.
   */
  app.get('/api/files/:stored/preview', (req, res) => {
    const found = findAttachment(req.params.stored);
    if (!found) return notFound(res, 'fichier introuvable');
    res.setHeader('Content-Disposition', inlineHeader(found.att.filename));
    const mime = found.att.mime || 'application/octet-stream';
    res.setHeader('Content-Type', mime);
    // Un type inconnu affiché tel quel deviendrait du HTML actif : on neutralise.
    if (/^(text\/html|application\/xhtml\+xml|image\/svg\+xml)$/i.test(mime)) {
      res.setHeader('Content-Type', 'text/plain; charset=utf-8');
      res.setHeader('X-Content-Type-Options', 'nosniff');
    }
    res.sendFile(found.file);
  });

  /**
   * Fichiers utilisés par les projets : toutes les pièces jointes des entrées,
   * avec leur entrée et leur projet, pour le panneau « Fichiers des projets ».
   * Métadonnées seules ; les binaires restent servis par /api/files.
   */
  app.get('/api/project-files', (req, res) => {
    const projectId = str(req.query.project_id);
    const rows = db
      .prepare(
        `SELECT a.id, a.filename, a.stored, a.mime, a.size, a.entry_id, a.created_at, a.drive_file_id,
                entries.title entry_title, entries.kind entry_kind, entries.entry_date, entries.project_id,
                projects.name project_name
         FROM attachments a
         JOIN entries ON entries.id = a.entry_id
         LEFT JOIN projects ON projects.id = entries.project_id
          ${projectId ? 'WHERE entries.project_id = ?' : ''}
         ORDER BY a.created_at DESC
         LIMIT 1000`
      )
      .all(...(projectId ? [projectId] : []))
      .map(formatAttachment);
    res.json(rows);
  });

  app.delete('/api/attachments/:id', async (req, res) => {
    const att = db.prepare('SELECT * FROM attachments WHERE id=?').get(req.params.id);
    if (!att) return notFound(res, 'pièce jointe introuvable');
    fs.rmSync(path.join(uploadDir, att.stored), { force: true });
    db.prepare('DELETE FROM attachments WHERE id=?').run(att.id);
    tombstone(db, 'attachment', att.id);
    // L'exemplaire Drive part à la corbeille (récupérable 30 jours), sauf si une
    // « copie locale » d'entrée le partage encore. Best-effort : la suppression
    // locale est faite, un Drive injoignable ne doit pas la faire échouer.
    let driveTrashed = false;
    const driveId = att.drive_file_id || '';
    if (driveId && /^[\w-]{1,200}$/.test(driveId) && google?.status().connected
      && !db.prepare('SELECT 1 FROM attachments WHERE drive_file_id=?').get(driveId)) {
      try {
        await google.request(`/drive/v3/files/${driveId}?supportsAllDrives=true&fields=id,trashed`, {
          method: 'PATCH', body: JSON.stringify({ trashed: true }),
        });
        driveTrashed = true;
      } catch {
        // Déjà supprimé, accès retiré, hors ligne : rien à faire de plus.
      }
    }
    res.json({ ok: true, driveTrashed });
  });

  // ---------------------------------------------------------------- export
  app.get('/api/export', (_req, res) => res.json(buildBackup(db)));

  registerGoogleRoutes(app, { db, google, uploadDir, autoSync, googlePushPending });
  app.locals.shared = shared;
  registerSharedRoutes(app, { shared });
  registerGithubRoutes(app, { db });
  app.use('/api', (_req, res) => notFound(res, 'route inconnue'));

  // En production, l'API sert aussi le front construit : une seule URL.
  // En dev, Vite s'en charge sur :8411 et proxifie /api vers ici.
  if (staticDir && fs.existsSync(staticDir)) {
    app.use(express.static(staticDir));
    app.get(/.*/, (_req, res) => res.sendFile(path.join(staticDir, 'index.html')));
  }

  // Toute erreur (dont les rejets multer : fichier trop gros, etc.) sort en {error}.
  app.use((err, _req, res, _next) => {
    const status = err.status || (err.code === 'LIMIT_FILE_SIZE' ? 413 : 500);
    res.status(status).json({ error: err.code === 'LIMIT_FILE_SIZE' ? 'fichier trop volumineux (100 Mo max)' : err.message,
      ...(err.code?.startsWith('GOOGLE_') || ['FOLLOW_UP_STALE', 'TASK_PLANNING_STALE', 'ENTRY_EDIT_STALE'].includes(err.code) ? { code: err.code, ...(err.help_url ? { help_url: err.help_url } : {}) } : {}) });
  });

  return app;
}

/**
 * Archive les références d’une tâche terminée, et sa propre note quand elle vient d’être terminée.
 * Les notes d’autres tâches restent visibles : elles suivent leur propre tâche.
 */
function archiveTaskDocuments(db, taskId, time = nowISO(), { withNote = false } = {}) {
  db.prepare(
    `UPDATE entries SET archived=1, updated_at=?
     WHERE archived=0 AND id IN (SELECT entry_id FROM task_entries WHERE task_id=?)
     AND NOT EXISTS (SELECT 1 FROM tasks WHERE entry_id=entries.id AND (id<>? OR ?=0))`
  ).run(time, taskId, taskId, withNote ? 1 : 0);
}

/** Une tâche rouverte fait revenir sa note dans le journal ; ses références restent archivées. */
function restoreTaskNote(db, taskId, time = nowISO()) {
  db.prepare('UPDATE entries SET archived=0, updated_at=? WHERE archived=1 AND id=(SELECT entry_id FROM tasks WHERE id=?)').run(time, taskId);
}

/** Réécrit les positions d'une colonne en 0,1,2… (ordre courant conservé). */
function renumber(db, status) {
  const rows = db
    .prepare('SELECT id FROM tasks WHERE status=? ORDER BY position ASC, updated_at DESC')
    .all(status);
  const set = db.prepare('UPDATE tasks SET position=? WHERE id=?');
  rows.forEach((row, i) => set.run(i, row.id));
}

function stats(db) {
  const byStatus = Object.fromEntries(STATUSES.map((s) => [s, 0]));
  for (const r of db.prepare('SELECT status, COUNT(*) n FROM tasks GROUP BY status').all()) {
    if (r.status in byStatus) byStatus[r.status] = r.n;
  }
  const day = today();
  const weekAgo = new Date(Date.now() - 7 * 864e5).toISOString().slice(0, 10);
  return {
    entries: db.prepare('SELECT COUNT(*) n FROM entries').get().n,
    entriesThisWeek: db.prepare('SELECT COUNT(*) n FROM entries WHERE entry_date >= ?').get(weekAgo).n,
    tasks: byStatus,
    overdue: db
      .prepare("SELECT COUNT(*) n FROM tasks WHERE status!='done' AND due_date IS NOT NULL AND due_date < ?")
      .get(day).n,
  };
}
