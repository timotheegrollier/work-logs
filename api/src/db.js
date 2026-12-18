import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import { TASK_CATEGORY_MIGRATION, inheritTaskCategories } from './task-categories.js';
import { migrateTaskNotes } from './task-notes-sqlite.js';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const DEFAULT_DATA_DIR = process.env.DATA_DIR || path.join(__dirname, '..', 'data');

export const uid = (p = '') =>
  p + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
export const nowISO = () => new Date().toISOString();
export const today = () => new Date().toISOString().slice(0, 10);
/** Texte comparé par la recherche : sans accents ni capitales (« procedure » trouve « Procédure »). */
export const fold = (text) => String(text ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

const SCHEMA = `
CREATE TABLE IF NOT EXISTS projects (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  color TEXT NOT NULL DEFAULT '#4f7cff',
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS categories (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  parent_id TEXT REFERENCES categories(id) ON DELETE SET NULL,
  color TEXT NOT NULL DEFAULT '#64748b',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS entries (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  content_md TEXT NOT NULL DEFAULT '',
  entry_date TEXT NOT NULL,
  project_id TEXT REFERENCES projects(id) ON DELETE SET NULL,
  archived INTEGER NOT NULL DEFAULT 0,
  kind TEXT NOT NULL DEFAULT 'note',
  status TEXT NOT NULL DEFAULT 'todo',
  pinned INTEGER NOT NULL DEFAULT 0,
  follow_up TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS tasks (
  id TEXT PRIMARY KEY,
  entry_id TEXT REFERENCES entries(id) ON DELETE CASCADE,
  progress INTEGER NOT NULL DEFAULT 0 CHECK (progress BETWEEN 0 AND 100),
  title TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'todo',
  due_date TEXT,
  pinned INTEGER NOT NULL DEFAULT 0,
  position INTEGER NOT NULL DEFAULT 0,
  priority TEXT NOT NULL DEFAULT 'normal',
  follow_up TEXT,
  project_id TEXT REFERENCES projects(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS attachments (
  id TEXT PRIMARY KEY,
  filename TEXT NOT NULL,
  stored TEXT NOT NULL,
  mime TEXT NOT NULL DEFAULT '',
  size INTEGER NOT NULL DEFAULT 0,
  entry_id TEXT REFERENCES entries(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS task_entries (
  task_id TEXT NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  entry_id TEXT NOT NULL REFERENCES entries(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  PRIMARY KEY (task_id, entry_id)
);
`;

// Séparés des tables : ils portent sur des colonnes V2, donc ne peuvent être
// créés qu'une fois la migration terminée.
const INDEXES = `
CREATE INDEX IF NOT EXISTS idx_entries_date ON entries(entry_date DESC);
CREATE INDEX IF NOT EXISTS idx_tasks_status ON tasks(status, position);
CREATE INDEX IF NOT EXISTS idx_attachments_entry ON attachments(entry_id);
CREATE INDEX IF NOT EXISTS idx_task_entries_entry ON task_entries(entry_id);
`;

const hasTable = (db, name) =>
  !!db.prepare("SELECT 1 ok FROM sqlite_master WHERE type='table' AND name=?").get(name);
const columns = (db, table) => db.prepare(`PRAGMA table_info(${table})`).all().map((c) => c.name);
/**
 * Migration V1 → V2 : le schéma V1 (projets à clé, tâches façon Jira, docs,
 * events) devient projects/entries/tasks/attachments. Rien n'est perdu — tout
 * texte saisi (doc, description d'événement ou de tâche) devient une entrée
 * de journal datée.
 *
 * `legacy_alter_table` est indispensable : sans lui, `ALTER TABLE … RENAME TO`
 * réécrit aussi les clauses REFERENCES des autres tables, qui pointeraient
 * alors vers `projects_v1` au lieu de `projects`.
 */
function migrate(db) {
  const oldProjects = hasTable(db, 'projects') && columns(db, 'projects').includes('pkey');
  const oldTasks = hasTable(db, 'tasks') && columns(db, 'tasks').includes('type');
  const oldAttachments = hasTable(db, 'attachments') && columns(db, 'attachments').includes('doc_id');
  const oldDocs = hasTable(db, 'docs');
  const oldEvents = hasTable(db, 'events');
  if (!oldProjects && !oldTasks && !oldAttachments && !oldDocs && !oldEvents) return;

  db.exec('PRAGMA foreign_keys = OFF; PRAGMA legacy_alter_table = ON;');

  // Les projets d'abord : les autres tables y font référence.
  if (oldProjects) {
    db.exec('ALTER TABLE projects RENAME TO projects_v1');
    db.exec(SCHEMA);
    db.exec(`INSERT INTO projects (id,name,color,created_at)
             SELECT id, name, COALESCE(NULLIF(color,''),'#4f7cff'), created_at FROM projects_v1`);
    db.exec('DROP TABLE projects_v1');
  }
  db.exec(SCHEMA);

  if (oldDocs) {
    db.exec(`INSERT OR IGNORE INTO entries (id,title,content_md,entry_date,project_id,created_at,updated_at)
             SELECT id, title, COALESCE(content_md,''), substr(created_at,1,10), project_id, created_at, updated_at
             FROM docs`);
  }
  // L'agenda a été retiré : chaque événement devient une entrée à sa date.
  if (oldEvents) {
    db.exec(`INSERT OR IGNORE INTO entries (id,title,content_md,entry_date,project_id,created_at,updated_at)
             SELECT id, title, COALESCE(description,''), substr(starts_at,1,10), project_id, created_at, created_at
             FROM events`);
  }
  // Les tâches perdent leur description : on la sauve en entrée plutôt que de la jeter.
  if (oldTasks) {
    db.exec(`INSERT OR IGNORE INTO entries (id,title,content_md,entry_date,project_id,created_at,updated_at)
             SELECT 'en_' || id, title, description, substr(created_at,1,10), project_id, created_at, updated_at
             FROM tasks WHERE description IS NOT NULL AND trim(description) != ''`);

    db.exec('ALTER TABLE tasks RENAME TO tasks_v1');
    db.exec(SCHEMA);
    db.exec(`INSERT INTO tasks (id,title,status,due_date,pinned,position,project_id,created_at,updated_at)
             SELECT id, title,
                    CASE status WHEN 'done' THEN 'done' WHEN 'todo' THEN 'todo' ELSE 'doing' END,
                    due_date,
                    CASE WHEN priority IN ('high','urgent') THEN 1 ELSE 0 END,
                    position, project_id, created_at, updated_at
             FROM tasks_v1`);
    db.exec(`INSERT OR IGNORE INTO task_entries (task_id,entry_id,created_at)
      SELECT t.id, e.id, t.created_at FROM tasks_v1 t JOIN entries e ON e.id='en_' || t.id
      WHERE t.description IS NOT NULL AND trim(t.description) != ''`);
    db.exec('DROP TABLE tasks_v1');
  }
  // attachments V1 : liés à un projet, une tâche ou un doc → liés à une entrée.
  // Ceux qui pendaient à une tâche ou un projet finissent non rattachés (entry_id NULL).
  if (oldAttachments) {
    db.exec('ALTER TABLE attachments RENAME TO attachments_v1');
    db.exec(SCHEMA);
    db.exec(`INSERT INTO attachments (id,filename,stored,mime,size,entry_id,created_at)
             SELECT a.id, a.filename, a.stored, COALESCE(a.mime,''), COALESCE(a.size,0),
                    (SELECT e.id FROM entries e WHERE e.id = a.doc_id), a.created_at
             FROM attachments_v1 a`);
    db.exec('DROP TABLE attachments_v1');
  }
  if (oldDocs) db.exec('DROP TABLE docs');
  if (oldEvents) db.exec('DROP TABLE events');

  db.exec('PRAGMA legacy_alter_table = OFF; PRAGMA foreign_keys = ON;');
  console.log('[worklogs] base migrée V1 → V2');
}

function seed(db) {
  if (db.prepare('SELECT COUNT(*) n FROM projects').get().n > 0) return;
  const t = nowISO();
  const d = today();
  const ins = db.prepare('INSERT INTO projects (id,name,color,created_at) VALUES (?,?,?,?)');
  ins.run('pr_perso', 'Perso', '#8b5cf6', t);
  ins.run('pr_pro', 'Pro', '#0ea5e9', t);

  db.prepare(
    'INSERT INTO entries (id,title,content_md,entry_date,project_id,kind,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?)'
  ).run(
    'en_welcome',
    'Comment ça marche',
    [
      '## Écrire',
      '',
      'Une **entrée** = un compte-rendu, une note, une décision. Le texte est en Markdown,',
      "l'aperçu se met à jour pendant que tu écris.",
      '',
      '| Tu tapes | Tu obtiens |',
      '| --- | --- |',
      '| `## Titre` | un titre de section |',
      '| `**gras**` | du **gras** |',
      '| `- item` | une liste à puces |',
      '| `- [ ] item` | une case à cocher |',
      '',
      '> Astuce : `Ctrl + S` enregistre, `Ctrl + P` imprime l\'entrée en PDF propre.',
      '',
      '## Organiser',
      '',
      'Le bouton **Tâches**, en tête du journal, montre les tâches en cours. Glisse une carte pour la faire avancer.',
      'Notes et tâches partagent les mêmes **projets** : le filtre est dans le bandeau sous l’en-tête, tout suit.',
    ].join('\n'),
    d,
    'pr_perso',
    'note',
    t,
    t
  );

  const ti = db.prepare(
    'INSERT INTO tasks (id,title,status,due_date,pinned,position,priority,project_id,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?)'
  );
  const plus = (n) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
  ti.run('tk_1', 'Écrire ma première entrée', 'todo', plus(0), 1, 0, 'normal', 'pr_perso', t, t);
  ti.run('tk_2', 'Créer mes projets', 'todo', null, 0, 1, 'normal', 'pr_perso', t, t);
  ti.run('tk_3', 'Prendre en main WorkLogs', 'doing', null, 0, 0, 'normal', 'pr_pro', t, t);
}

/**
 * Dossier partagé (2026-10-05) : données propres à **cet ordinateur** — chemin du
 * partage, brouillons, versions locales. Jamais exportées ni synchronisées, et
 * **sans clé étrangère** : `restoreBackup` vide puis réinsère projets et entrées
 * à chaque passage de la synchro Drive ; une cascade effacerait ces lignes, une
 * restriction ferait échouer la synchro. Voir `docs/05-DECISIONS.md` §25.
 */
const LOCAL_SCHEMA = `
CREATE TABLE IF NOT EXISTS local_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS shared_project_folders (
  project_id TEXT PRIMARY KEY,
  rel_dir TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS shared_files (
  rel_path TEXT PRIMARY KEY,
  base_hash TEXT,
  seen_hash TEXT,
  seen_size INTEGER,
  seen_mtime_ms INTEGER,
  template_hash TEXT,
  draft_json TEXT,
  draft_updated_at TEXT,
  send_hash TEXT,
  send_requested INTEGER NOT NULL DEFAULT 0,
  send_started_at TEXT,
  state TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT '',
  theirs_hash TEXT,
  theirs_deleted INTEGER NOT NULL DEFAULT 0,
  lock_nonce TEXT,
  lock_renewed_at TEXT,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS shared_versions (
  id TEXT PRIMARY KEY,
  rel_path TEXT NOT NULL,
  hash TEXT NOT NULL,
  size INTEGER NOT NULL,
  origin TEXT NOT NULL,
  state TEXT NOT NULL,
  author TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_shared_versions_path ON shared_versions(rel_path, created_at);
CREATE TABLE IF NOT EXISTS shared_dirs (
  rel_dir TEXT PRIMARY KEY,
  entries_json TEXT NOT NULL,
  listed_at TEXT NOT NULL
);
`;

export function openDb(dbPath, { withSeed = true } = {}) {
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA journal_mode = WAL;');
  migrate(db);
  db.exec(SCHEMA);
  db.exec(INDEXES);
  // Migration additive V2 : les entrées Markdown et leurs pièces jointes restent intactes.
  if (!columns(db, 'entries').includes('content_json')) db.exec('ALTER TABLE entries ADD COLUMN content_json TEXT');
  // Archivage (2026-09-18) : masque du journal sans rien détruire. Les entrées
  // existantes restent visibles (`0`), les associations sont conservées.
  if (!columns(db, 'entries').includes('archived')) db.exec('ALTER TABLE entries ADD COLUMN archived INTEGER NOT NULL DEFAULT 0');
  // Procédures : les anciennes entrées restent des notes, sans rien changer d'autre.
  if (!columns(db, 'entries').includes('kind')) db.exec("ALTER TABLE entries ADD COLUMN kind TEXT NOT NULL DEFAULT 'note'");
  if (!columns(db, 'entries').includes('status')) db.exec("ALTER TABLE entries ADD COLUMN status TEXT NOT NULL DEFAULT 'todo'");
  // Épingler une note (2026-12-02) : elle remonte en tête du journal, comme les tâches.
  if (!columns(db, 'entries').includes('pinned')) db.exec('ALTER TABLE entries ADD COLUMN pinned INTEGER NOT NULL DEFAULT 0');
  // Priorités (2026-09-18) : les tâches existantes deviennent « normale », sans toucher
  // à l'ordre des colonnes — la position et l'épingle gardent leur rôle.
  if (!columns(db, 'tasks').includes('priority')) db.exec("ALTER TABLE tasks ADD COLUMN priority TEXT NOT NULL DEFAULT 'normal'");
  const taskColumns = columns(db, 'tasks');
  if (!taskColumns.includes('entry_id')) db.exec('ALTER TABLE tasks ADD COLUMN entry_id TEXT REFERENCES entries(id) ON DELETE CASCADE');
  if (!taskColumns.includes('progress')) db.exec('ALTER TABLE tasks ADD COLUMN progress INTEGER NOT NULL DEFAULT 0 CHECK (progress BETWEEN 0 AND 100)');
  db.exec('CREATE UNIQUE INDEX IF NOT EXISTS idx_tasks_primary_entry ON tasks(entry_id)');
  // Classement du projet : une seule catégorie par document/tâche, nullable
  // pour conserver les données existantes et les éléments sans classement.
  for (const table of ['entries', 'tasks']) {
    if (!columns(db, table).includes('follow_up')) db.exec(`ALTER TABLE ${table} ADD COLUMN follow_up TEXT`);
    if (!columns(db, table).includes('category_id')) {
      db.exec(`ALTER TABLE ${table} ADD COLUMN category_id TEXT REFERENCES categories(id) ON DELETE SET NULL`);
    }
  }
  db.exec(`CREATE INDEX IF NOT EXISTS idx_categories_project ON categories(project_id, parent_id);
    CREATE INDEX IF NOT EXISTS idx_entries_category ON entries(category_id);
    CREATE INDEX IF NOT EXISTS idx_tasks_category ON tasks(category_id);`);
  // Synchro Drive (2026-09-22) : un renommage de projet doit pouvoir gagner la fusion,
  // et une suppression doit se propager (pierres tombales, purgées après 60 jours).
  if (!columns(db, 'projects').includes('updated_at')) {
    db.exec("ALTER TABLE projects ADD COLUMN updated_at TEXT NOT NULL DEFAULT ''");
    db.exec("UPDATE projects SET updated_at=created_at WHERE updated_at=''");
  }
  // Dossier du TSE relié au projet (2026-10-07) : son adresse complète
  // (`\\serveur\partage\…`), synchronisée par Drive avec le projet — chaque appareil
  // la traduit vers sa propre racine (desktop, relais de la PWA). §25, §29.
  if (!columns(db, 'projects').includes('shared_dir')) db.exec('ALTER TABLE projects ADD COLUMN shared_dir TEXT');
  if (!columns(db, 'projects').includes('shared_dirs')) db.exec('ALTER TABLE projects ADD COLUMN shared_dirs TEXT');
  // Dépôt GitHub relié au projet, `propriétaire/dépôt` (lecture locale par gh, rubriques du projet).
  if (!columns(db, 'projects').includes('github_repo')) db.exec('ALTER TABLE projects ADD COLUMN github_repo TEXT');
  if (!columns(db, 'projects').includes('context_summary')) db.exec('ALTER TABLE projects ADD COLUMN context_summary TEXT');
  db.exec(`CREATE TABLE IF NOT EXISTS sync_tombstones (
    kind TEXT NOT NULL, id TEXT NOT NULL, deleted_at TEXT NOT NULL, PRIMARY KEY (kind, id))`);
  const googleSchema = `CREATE TABLE IF NOT EXISTS google_documents (
    entry_id TEXT PRIMARY KEY REFERENCES entries(id) ON DELETE CASCADE,
    document_id TEXT NOT NULL,
    tab_id TEXT NOT NULL DEFAULT '',
    revision_id TEXT NOT NULL,
    synced_content_json TEXT NOT NULL,
    synced_at TEXT,
    UNIQUE(document_id, tab_id)
  )`;
  if (hasTable(db, 'google_documents') && !columns(db, 'google_documents').includes('tab_id')) {
    db.exec('BEGIN');
    try {
      db.exec('ALTER TABLE google_documents RENAME TO google_documents_previous');
      db.exec(googleSchema);
      db.exec(`INSERT INTO google_documents (entry_id,document_id,revision_id,synced_content_json,synced_at)
        SELECT entry_id,document_id,revision_id,synced_content_json,synced_at FROM google_documents_previous`);
      db.exec('DROP TABLE google_documents_previous; COMMIT');
    } catch (e) { db.exec('ROLLBACK'); throw e; }
  } else db.exec(googleSchema);
  // Ajouts additifs : pas de reconstruction de table, donc aucun risque sur les
  // clés étrangères. Ils portent les libellés nécessaires pour regrouper les
  // onglets d'un même document Google sous une seule entrée du journal.
  for (const [name, definition] of [
    ['document_title', "TEXT NOT NULL DEFAULT ''"],
    ['tab_title', "TEXT NOT NULL DEFAULT ''"],
    ['tab_order', 'INTEGER NOT NULL DEFAULT 0'],
    ['tab_depth', 'INTEGER NOT NULL DEFAULT 0'],
    ['readonly_reason', "TEXT NOT NULL DEFAULT ''"],
  ]) {
    if (!columns(db, 'google_documents').includes(name)) {
      db.exec(`ALTER TABLE google_documents ADD COLUMN ${name} ${definition}`);
    }
  }
  // Pièces jointes adossées à Drive (2026-09-19) : le binaire peut vivre sur
  // Google (`drive_file_id`) pour survivre à une restauration. Chaîne vide =
  // local seul, sans rien casser pour les lignes existantes.
  if (!columns(db, 'attachments').includes('drive_file_id')) db.exec("ALTER TABLE attachments ADD COLUMN drive_file_id TEXT NOT NULL DEFAULT ''");
  db.exec(LOCAL_SCHEMA);
  // Recherche sans accents (§58) : titre + texte repliés, propres à cette machine (jamais
  // sauvegardés ni synchronisés). Un titre ou un texte changé, par n'importe quel chemin,
  // efface la ligne ; `refreshSearch` replie à nouveau les seules lignes manquantes.
  db.exec(`CREATE TABLE IF NOT EXISTS entry_search (entry_id TEXT PRIMARY KEY, text TEXT NOT NULL);
    CREATE TRIGGER IF NOT EXISTS entry_search_stale AFTER UPDATE OF title, content_md ON entries
      BEGIN DELETE FROM entry_search WHERE entry_id IN (OLD.id, NEW.id); END;
    CREATE TRIGGER IF NOT EXISTS entry_search_gone AFTER DELETE ON entries
      BEGIN DELETE FROM entry_search WHERE entry_id = OLD.id; END;`);
  db.function('fold', { deterministic: true }, fold);
  db.exec('PRAGMA foreign_keys = ON;');
  if (withSeed) seed(db);
  if (!db.prepare('SELECT 1 FROM local_settings WHERE key=?').get(TASK_CATEGORY_MIGRATION)) {
    const time = nowISO();
    db.exec('BEGIN');
    try {
      inheritTaskCategories(db, time);
      db.prepare('INSERT INTO local_settings (key,value,updated_at) VALUES (?,?,?)').run(TASK_CATEGORY_MIGRATION, '1', time);
      db.exec('COMMIT');
    } catch (error) { db.exec('ROLLBACK'); db.close(); throw error; }
  }
  migrateTaskNotes(db);
  return db;
}

/** Replie les notes nouvelles ou modifiées depuis la dernière recherche, en une transaction. */
export function refreshSearch(db) {
  const stale = db.prepare(`SELECT e.id, e.title, e.content_md FROM entries e
    LEFT JOIN entry_search s ON s.entry_id = e.id WHERE s.entry_id IS NULL`).all();
  if (!stale.length) return;
  const insert = db.prepare('INSERT OR REPLACE INTO entry_search (entry_id, text) VALUES (?, ?)');
  // Déjà dans une transaction (appel interne) : elle porte aussi ces lignes.
  const own = !db.isTransaction;
  if (own) db.exec('BEGIN');
  try {
    for (const row of stale) insert.run(row.id, fold(`${row.title}\n${row.content_md}`));
    if (own) db.exec('COMMIT');
  } catch (error) { if (own) db.exec('ROLLBACK'); throw error; }
}

/** Note une suppression pour la synchro (ignoré si la table n'existe pas encore). */
export function tombstone(db, kind, id) {
  db.prepare('INSERT OR REPLACE INTO sync_tombstones (kind,id,deleted_at) VALUES (?,?,?)').run(kind, id, nowISO());
}
