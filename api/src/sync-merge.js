// Fusion par élément de deux instantanés WorkLogs (desktop ⇄ Drive ⇄ PWA).
// JavaScript pur, sans dépendance : partagé avec la PWA comme backup-format.js.
//
// Règles (docs/05-DECISIONS.md §20) :
// - entrées, tâches, projets : la version au `updated_at` le plus récent gagne ;
// - une suppression (pierre tombale) gagne sur toute version antérieure, mais
//   une modification postérieure à la suppression ressuscite l'élément ;
// - le contenu d'amorçage jamais modifié ne gagne jamais sur une version modifiée
//   (le téléphone installé après le PC ne doit pas écraser le mode d'emploi édité) ;
// - liens tâche ⇄ document et pièces jointes : union, moins les suppressions ;
// - deux copies locales du même onglet Google (ouvert sur les deux appareils) :
//   la plus récente est gardée, l'autre supprimée proprement.
// - le suivi IA fusionne ses propres horloges : un bilan ne date jamais une saisie.

import { mergeFollowUp } from './follow-up.js';
import { decodeProject, mergeProjectFolders } from './project-folders.js';
import { legacyTaskNoteId, normalizeTaskNotes, storedTaskProgress } from './task-notes.js';

export const TOMBSTONE_KINDS = ['project', 'category', 'entry', 'task', 'link', 'attachment'];
export const TOMBSTONE_TTL_MS = 60 * 24 * 3600 * 1000;
const SEED_TASKS = ['tk_1', 'tk_2', 'tk_3'];
export const SEED_IDS = new Set(['pr_perso', 'pr_pro', 'en_welcome', ...SEED_TASKS, ...SEED_TASKS.map(legacyTaskNoteId)]);
const MAX_TOMBSTONES = 100_000;

export const linkKey = (link) => `${link.task_id}|${link.entry_id}`;
const tombKey = (kind, id) => `${kind}:${id}`;
const stamp = (row) => row.updated_at || row.created_at || '';
const pristine = (row) => SEED_IDS.has(row.id) && (!row.updated_at || row.updated_at === row.created_at);

/** Une même note peut déjà être suivie sous deux identifiants historiques. */
function coalescePrimaryOwners(tasks, tombs) {
  const owners = new Map();
  const aliases = new Map();
  const result = new Map(tasks.map((row) => [row.id, row]));
  for (const task of [...tasks].sort((a, b) => a.id < b.id ? -1 : 1)) {
    if (!task.entry_id) continue;
    const previous = owners.get(task.entry_id);
    if (!previous) { owners.set(task.entry_id, task); continue; }
    const latest = stamp(task) > stamp(previous) ? task : previous;
    const owner = { ...latest, id: previous.id, created_at: previous.created_at,
      follow_up: mergeFollowUp(previous.follow_up, task.follow_up) };
    owners.set(task.entry_id, owner);
    aliases.set(task.id, owner.id);
    tombs.set(tombKey('task', task.id), { kind: 'task', id: task.id, deleted_at: stamp(latest) });
    result.delete(task.id);
    result.set(owner.id, owner);
  }
  return { tasks: [...result.values()], aliases };
}

/** Pierres tombales venues d'un fichier distant : on ne garde que le bien formé. */
export function validateTombstones(input) {
  if (input === undefined || input === null) return [];
  if (!Array.isArray(input) || input.length > MAX_TOMBSTONES) throw new Error('Suppressions synchronisées invalides.');
  return input.filter((item) => item && TOMBSTONE_KINDS.includes(item.kind) && typeof item.id === 'string'
    && item.id.length > 0 && item.id.length <= 500 && typeof item.deleted_at === 'string' && !Number.isNaN(Date.parse(item.deleted_at)))
    .map(({ kind, id, deleted_at }) => ({ kind, id, deleted_at }));
}

function mergeTombstones(local, remote, now) {
  const map = new Map();
  for (const item of [...local, ...remote]) {
    if (now - Date.parse(item.deleted_at) > TOMBSTONE_TTL_MS) continue;
    const key = tombKey(item.kind, item.id);
    const current = map.get(key);
    if (!current || item.deleted_at > current.deleted_at) map.set(key, item);
  }
  return map;
}

/** Choisit une version par identifiant, puis applique les suppressions. */
function mergeRows(kind, localRows, remoteRows, tombs, keyOf = (row) => row.id) {
  const byKey = new Map();
  for (const row of remoteRows) byKey.set(keyOf(row), row);
  for (const row of localRows) {
    const key = keyOf(row);
    const other = byKey.get(key);
    if (!other) { byKey.set(key, row); continue; }
    // Amorçage intact contre version modifiée : la modifiée gagne, quelle que soit l'heure.
    if (pristine(row) !== pristine(other)) { if (pristine(other)) byKey.set(key, row); continue; }
    if (stamp(row) >= stamp(other)) byKey.set(key, row); // égalité : le local, stable
  }
  const kept = [];
  for (const [key, row] of byKey) {
    const tomb = tombs.get(tombKey(kind, key));
    if (tomb && (pristine(row) || tomb.deleted_at >= stamp(row))) continue;
    if (tomb) tombs.delete(tombKey(kind, key)); // modifié après la suppression : ressuscité
    kept.push(row);
  }
  return kept;
}

/** Le texte/statut garde sa règle habituelle ; le suivi ne peut le faire gagner
 * ni ressusciter une ligne supprimée. Activation et bilan suivent leurs horloges. */
function mergeSourceRows(kind, localRows, remoteRows, tombs) {
  const local = new Map(localRows.map((row) => [row.id, row]));
  const remote = new Map(remoteRows.map((row) => [row.id, row]));
  return mergeRows(kind, localRows, remoteRows, tombs).map((row) => {
    const left = local.get(row.id)?.follow_up;
    const right = remote.get(row.id)?.follow_up;
    return left || right ? { ...row, follow_up: mergeFollowUp(left, right) } : row;
  });
}

/** Représentation canonique pour comparer deux instantanés sans faux positifs d'ordre. */
export function canonical(snapshot) {
  const sortBy = (rows, keyOf) => [...rows].sort((a, b) => (keyOf(a) < keyOf(b) ? -1 : keyOf(a) > keyOf(b) ? 1 : 0));
  const clean = (row) => JSON.stringify(Object.keys(row).sort().reduce((out, key) => {
    if (row[key] !== undefined) out[key] = row[key];
    return out;
  }, {}));
  return JSON.stringify({
    projects: sortBy(snapshot.projects, (r) => r.id).map(clean),
    categories: sortBy(snapshot.categories || [], (r) => r.id).map(clean),
    entries: sortBy(snapshot.entries, (r) => r.id).map(clean),
    tasks: sortBy(snapshot.tasks, (r) => r.id).map(clean),
    task_entries: sortBy(snapshot.task_entries, linkKey).map(clean),
    google_documents: sortBy(snapshot.google_documents || [], (r) => r.entry_id).map(clean),
    attachments: sortBy(snapshot.attachments, (r) => r.id).map(clean),
    deleted: sortBy(snapshot.deleted || [], (r) => tombKey(r.kind, r.id)).map(clean),
  });
}

/**
 * Fusionne `local` et `remote` (déjà validés, avec leurs `deleted`). `remote`
 * peut être `null` (aucun fichier encore sur Drive). Renvoie l'instantané fusionné
 * et ce qui doit être réécrit de chaque côté.
 */
export function mergeSnapshots(local, remote, now = Date.now()) {
  const empty = { projects: [], categories: [], entries: [], tasks: [], task_entries: [], google_documents: [], attachments: [], deleted: [] };
  const other = remote || empty;
  const tombs = mergeTombstones(local.deleted || [], other.deleted || [], now);

  const localProjects = new Map(local.projects.map((row) => [row.id, row]));
  const remoteProjects = new Map(other.projects.map((row) => [row.id, row]));
  const projects = mergeRows('project', local.projects, other.projects, tombs).map((row) => {
    const previous = row === localProjects.get(row.id) ? remoteProjects.get(row.id) : localProjects.get(row.id);
    return {
      ...row, ...mergeProjectFolders(row, previous ? decodeProject(previous) : undefined),
      // Un ancien client peut renommer le projet sans connaître le résumé.
      ...(row.context_summary === undefined && previous?.context_summary !== undefined && { context_summary: previous.context_summary }),
    };
  });
  const projectIds = new Set(projects.map((row) => row.id));
  const categories = mergeRows('category', local.categories || [], other.categories || [], tombs)
    .filter((row) => projectIds.has(row.project_id)).map((row) => ({ ...row }));
  const byCategory = new Map(categories.map((row) => [row.id, row]));
  const oldCategories = new Map(mergeRows('category', local.categories || [], other.categories || [], new Map()).map((row) => [row.id, row]));
  // Concurrent reparentings can form a cycle although each device's tree was valid.
  // Break it deterministically at the first id, then keep every category and item.
  const checked = new Set();
  for (const category of [...categories].sort((a, b) => a.id < b.id ? -1 : 1)) {
    const path = new Set();
    let current = category;
    while (current && !checked.has(current.id)) {
      if (path.has(current.id)) { current.parent_id = null; break; }
      path.add(current.id);
      let parent = byCategory.get(current.parent_id);
      if (current.parent_id && !parent) {
        let ancestor = oldCategories.get(current.parent_id)?.parent_id || null;
        const ancestors = new Set([current.id, current.parent_id]);
        while (ancestor && !byCategory.has(ancestor) && !ancestors.has(ancestor)) {
          ancestors.add(ancestor); ancestor = oldCategories.get(ancestor)?.parent_id || null;
        }
        current.parent_id = ancestor && byCategory.get(ancestor)?.project_id === current.project_id && !ancestors.has(ancestor) ? ancestor : null;
        parent = byCategory.get(current.parent_id);
      }
      if (parent && parent.project_id !== current.project_id) { current.parent_id = null; break; }
      current = parent;
    }
    for (const id of path) checked.add(id);
  }
  const detach = (row) => {
    const projectId = row.project_id && !projectIds.has(row.project_id) ? null : row.project_id;
    let categoryId = row.category_id || null;
    const visited = new Set();
    while (categoryId && !byCategory.has(categoryId) && !visited.has(categoryId)) {
      visited.add(categoryId);
      categoryId = oldCategories.get(categoryId)?.parent_id || null;
    }
    if (categoryId && byCategory.get(categoryId)?.project_id !== projectId) categoryId = null;
    return projectId !== row.project_id || categoryId !== (row.category_id || null)
      ? { ...row, project_id: projectId, category_id: categoryId } : row;
  };
  let entries = mergeSourceRows('entry', local.entries, other.entries, tombs).map(detach);
  const known = new Map([...other.tasks, ...local.tasks].filter((row) => row.entry_id).map((row) => [row.id, row]));
  let tasks = mergeSourceRows('task', local.tasks, other.tasks, tombs).map((row) => {
    const task = detach(row);
    const prior = known.get(task.id);
    if (!prior) return task;
    return { ...task, entry_id: task.entry_id || prior.entry_id, progress: storedTaskProgress({
      status: task.status, progress: task.progress ?? (task.status === prior.status ? prior.progress : undefined),
    }) };
  });

  // Un même onglet Google ouvert sur deux appareils = deux copies locales : on garde la plus récente.
  const entryById = new Map(entries.map((row) => [row.id, row]));
  const docs = new Map();
  for (const row of [...(other.google_documents || []), ...(local.google_documents || [])]) {
    if (!entryById.has(row.entry_id)) continue;
    docs.set(row.entry_id, row); // le local remplace le distant pour la même entrée
  }
  const byTab = new Map();
  const dropped = new Set();
  for (const row of docs.values()) {
    const key = `${row.document_id}|${row.tab_id || ''}`;
    const seen = byTab.get(key);
    if (!seen) { byTab.set(key, row); continue; }
    const keep = stamp(entryById.get(row.entry_id)) > stamp(entryById.get(seen.entry_id)) ? row : seen;
    const lose = keep === row ? seen : row;
    byTab.set(key, keep);
    dropped.add(lose.entry_id);
  }
  const deletedAt = new Date(now).toISOString();
  for (const id of dropped) tombs.set(tombKey('entry', id), { kind: 'entry', id, deleted_at: deletedAt });
  entries = entries.filter((row) => !dropped.has(row.id));
  const entryIds = new Set(entries.map((row) => row.id));
  const survivingPrimary = new Map([...other.tasks, ...local.tasks]
    .filter((task) => entryIds.has(task.entry_id)).map((task) => [task.id, task.entry_id]));
  tasks = tasks.map((task) => task.entry_id && !entryIds.has(task.entry_id) && survivingPrimary.has(task.id)
    ? { ...task, entry_id: survivingPrimary.get(task.id) } : task);
  tasks = tasks.filter((task) => {
    const primary = task.entry_id || legacyTaskNoteId(task.id);
    if (entryIds.has(primary) || (!task.entry_id && !tombs.has(tombKey('entry', primary)))) return true;
    // A newer progress update on another device cannot bring back a deleted note.
    const deleted = tombs.get(tombKey('entry', primary))?.deleted_at ?? deletedAt;
    tombs.set(tombKey('task', task.id), { kind: 'task', id: task.id, deleted_at: deleted > stamp(task) ? deleted : stamp(task) });
    return false;
  });
  const { tasks: canonicalTasks, aliases } = coalescePrimaryOwners(tasks, tombs);
  const taskIds = new Set(canonicalTasks.map((row) => row.id));
  const google_documents = [...byTab.values()].filter((row) => entryIds.has(row.entry_id));

  const keptLinks = new Map();
  for (const row of mergeRows('link', local.task_entries, other.task_entries, tombs, linkKey)) {
    const id = aliases.get(row.task_id) ?? row.task_id;
    if (!taskIds.has(id) || !entryIds.has(row.entry_id)) continue;
    const link = id === row.task_id ? row : { ...row, task_id: id };
    const key = linkKey(link);
    if (id !== row.task_id) {
      const tomb = tombKey('link', key);
      if (tombs.get(tomb)?.deleted_at >= stamp(link)) continue;
      tombs.delete(tomb);
    }
    const previous = keptLinks.get(key);
    if (!previous || previous.created_at > link.created_at) keptLinks.set(key, link);
  }
  const task_entries = [...keptLinks.values()];

  // Pièces jointes : même fichier des deux côtés, on garde l'identifiant Drive connu.
  const remoteAttachments = new Map(other.attachments.map((row) => [row.id, row]));
  const attachments = mergeRows('attachment', local.attachments, other.attachments, tombs)
    .filter((row) => entryIds.has(row.entry_id))
    .map((row) => (row.driveFileId ? row : { ...row, driveFileId: remoteAttachments.get(row.id)?.driveFileId || local.attachments.find((a) => a.id === row.id)?.driveFileId || null }));

  const merged = normalizeTaskNotes({
    projects, categories, entries, tasks: canonicalTasks, task_entries, google_documents, attachments,
    deleted: [...tombs.values()],
  });
  const text = canonical(merged);
  return {
    merged,
    changedLocal: text !== canonical({ ...empty, ...local }),
    changedRemote: !remote || text !== canonical({ ...empty, ...remote }),
  };
}
