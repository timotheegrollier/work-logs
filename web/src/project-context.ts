import { plainText, type AppState, type EntrySummary, type Project, type Task } from './lib';
import { MAX_PROJECT_CONTEXT } from '../../api/src/project-context.js';

export { MAX_PROJECT_CONTEXT };

type ActivityState = Pick<AppState, 'tasks' | 'entries'>;
export interface ActivityLine { id: string; text: string }

const recent = (a: { updated_at: string; id: string }, b: typeof a) =>
  (b.updated_at ?? '').localeCompare(a.updated_at ?? '') || a.id.localeCompare(b.id);

function shorten(value: string, limit: number): string {
  const clean = value.replace(/\s+/g, ' ').trim();
  if (clean.length <= limit) return clean;
  const cut = clean.lastIndexOf(' ', limit - 1);
  return clean.slice(0, cut > limit * 0.7 ? cut : limit - 1) + '…';
}

// L'extrait est celui du journal. Un choix explicite, une contrainte ou un
// blocage apporte souvent plus qu'une première ligne de compte rendu.
const signal = /(?<!\p{L})(décisions?|retenue?s?|validée?s?|contraintes?|blocage|bloquée?s?|objectifs?|impératif|attention|interdit|obligatoire|doit)(?!\p{L})/iu;

function keyPoint(entry: EntrySummary | undefined): string {
  if (!entry?.excerpt) return '';
  const lines = entry.excerpt.replace(/!\[[^\]]*\]\([^)]*(?:\)|$)/g, ' ')
    .split(/\n+|(?<=[.!?])\s+/).map((text) => plainText(text))
    .filter((text) => text && text !== entry.title.trim());
  const point = lines.find((text) => signal.test(text))
    ?? lines.find((text) => text.length >= 15) ?? lines[0];
  return point ? shorten(point, 155) : '';
}

const status: Record<Task['status'], string> = { todo: 'À faire', doing: 'En cours', done: 'Terminée' };

/** Projection locale, jamais persistée. Une note de tâche ne doit pas compter
 * deux fois. Les identifiants restent côté client pour retirer une source. */
export function activityLines(state: ActivityState, projectId: string, skip = new Set<string>()): ActivityLine[] {
  const entries = new Map(state.entries.filter((entry) => entry.project_id === projectId).map((entry) => [entry.id, entry]));
  const usable = (entry: EntrySummary) => !entry.archived && !entry.google_document_id && !entry.google_tab_id && !skip.has(entry.id);
  const tasks = state.tasks.filter((task) => {
    if (task.project_id !== projectId || skip.has(task.id) || skip.has(task.entry_id)) return false;
    const main = entries.get(task.entry_id) ?? task.documents?.find(({ id }) => id === task.entry_id);
    // Terminer une tâche archive automatiquement sa note. Garder alors
    // le titre de la tâche terminée, sans relire le contenu archivé.
    return !main || usable(main) || (task.status === 'done' && !main.google_document_id && !main.google_tab_id);
  }).sort(recent);
  const primary = new Set(state.tasks.map((task) => task.entry_id));
  const notes = [...entries.values()].filter((entry) => usable(entry) && !entry.task && !primary.has(entry.id)).sort(recent);
  const open = tasks.filter((task) => task.status !== 'done');
  // Réserver une place à la dernière modification même si des urgences plus
  // anciennes restent épinglées. Les dates ne prouvent pas la réalisation.
  const important = open.filter((task) => task.priority === 'high' || task.pinned || task.status === 'doing');
  const current = [...new Set([...open.slice(0, 2), ...important, ...open])].slice(0, 5);
  const done = tasks.filter((task) => task.status === 'done').slice(0, 2);
  const pinned = notes.filter((entry) => entry.pinned);
  const decisions = notes.filter((entry) => signal.test(entry.excerpt));
  const selected = [...new Set([...notes.slice(0, 3), ...pinned, ...decisions, ...notes])].slice(0, 5);
  const taskLines = [...current, ...done].map((task) => {
    const flags = [status[task.status], task.status !== 'done' && task.priority === 'high' && 'priorité haute',
      task.status !== 'done' && task.due_date && `échéance ${task.due_date}`].filter(Boolean).join(', ');
    const main = entries.get(task.entry_id);
    const detail = main && usable(main) ? keyPoint(main) : '';
    return { id: task.entry_id || task.id, text: `${flags} — ${shorten(task.title, 100)}${detail ? ' · ' + detail : ''}` };
  });
  const noteLines = selected.map((entry) => {
    const label = entry.kind === 'procedure' ? 'Procédure' : `Note du ${entry.entry_date}`;
    const detail = keyPoint(entry);
    return { id: entry.id, text: `${label} — ${shorten(entry.title, 100)}${detail ? ' · ' + detail : ''}` };
  });
  // Même dans une demande qui compare plusieurs projets et ne garde que
  // quelques lignes, réserver une place aux dernières notes.
  return [...taskLines.slice(0, 2), ...noteLines.slice(0, 2), ...taskLines.slice(2), ...noteLines.slice(2)];
}

export function projectActivity(state: ActivityState, projectId: string): string {
  return activityLines(state, projectId).map(({ text }) => `- ${text}`).join('\n');
}

/** Pour les actions qui ne lisent pas le journal, seul le texte saisi accompagne
 * les données choisies. Par défaut il part en entier (jusqu’à la limite de
 * stockage) ; un budget explicite plus petit garde le début et la fin. */
export function projectSummary(project: Pick<Project, 'context_summary'> | undefined, limit = MAX_PROJECT_CONTEXT): string {
  const value = project?.context_summary?.trim() ?? '';
  if (value.length <= limit) return value;
  const end = Math.floor(limit / 4);
  return value.slice(0, limit - end - 5) + '\n[…]\n' + value.slice(-end);
}
