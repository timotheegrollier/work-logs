import { useEffect, useRef, useState, type ReactNode } from 'react';
import { AiCancelled, aiSettingsBudgetRefusal, MAX_DAILY_FOLLOW_UPS, MAX_REPLANNED_TASKS, generateDailyReview, localToday, readAiSettings, replanTasks, type AiSettings, type DailyChecklistChange, type DailyChecklistInput, type DailyFollowUpInput, type DailyReview, type TaskScheduleProposal } from '../ai-suggest';
import { readProjectAiBrief } from '../ai-context';
import { projectSummary } from '../project-context';
import { taskProjectContext } from '../task-advice-context';
import { flushPendingSaves } from '../autosave';
import { applyChecklistChanges } from '../checklist-edits';
import { getChecklistItems } from '../markdown';
import { useFollowUpBusy, useFollowUpHold } from '../follow-up-controller';
import { api, ApiError, dayLabel, isFollowed, PRIORITIES, priorityLabel, todayISO, type AppState, type Entry, type EntrySummary, type Project, type Task } from '../lib';
import { AiPending } from './AiMenu';

type Choice = TaskScheduleProposal & { selected: boolean; applied: boolean; previousDueDate: string | null };
type Work = 'daily' | 'schedule' | 'applying' | 'daily-checklists' | null;
type Busy = Work | 'daily-planning' | 'daily-applying';
type DailyChecklistProposal = { entry: Entry; changes: DailyChecklistChange[] };
type DailyResult = DailyReview & { checklistProposals: DailyChecklistProposal[] };
const changedMessage = 'Les tâches ou les suivis ont changé. Relance la replanification.';
const dailyChangedMessage = 'La journée ou les tâches ont changé pendant la replanification. Relance le bilan du jour.';
const openTasks = (tasks: Task[]) => tasks.filter((task) => task.status !== 'done');
const hasMissingOpenTasks = ({ stats, tasks }: AppState) => stats.tasks.todo + stats.tasks.doing > openTasks(tasks).length;
const projectKey = (projects: Project[]) => projects.map((project) => [project.id, project.name, readProjectAiBrief(project.id), projectSummary(project)]).sort((a, b) => String(a[0]).localeCompare(String(b[0])));
const planningContext = (projects: Project[]) => [projectKey(projects), readProjectAiBrief(null), readAiSettings().profile, todayISO()];
const planningKey = (tasks: Task[], projects: Project[], context = planningContext(projects)) => JSON.stringify([
  openTasks(tasks).map((task) => [task.id, task.title, task.status, task.priority, task.due_date, task.project_id, task.pinned, task.created_at, task.documents.length, task.follow_up_key, task.follow_up]).sort((a, b) => String(a[0]).localeCompare(String(b[0]))),
  context,
]);
const taskItem = (task: Task) => ({ id: task.id, projectId: task.project_id, kind: 'task' as const, title: task.title, follow_up: task.follow_up, follow_up_key: task.follow_up_key });
const plannedTaskItem = (task: Task) => ({ ...taskItem(task), status: task.status, priority: task.priority, due_date: task.due_date });
const followedEntries = (entries: EntrySummary[]) => entries.filter(isFollowed).map((entry) => ({ id: entry.id, projectId: entry.project_id, kind: 'entry' as const, title: entry.title, date: entry.entry_date, follow_up: entry.follow_up, follow_up_key: entry.follow_up_key }));
const followedItems = (tasks: Task[], entries: EntrySummary[]): DailyFollowUpInput[] => [...tasks.filter(isFollowed).map(taskItem), ...followedEntries(entries)];
const dailyItemsFor = (tasks: Task[], entries: EntrySummary[]): DailyFollowUpInput[] => [
  ...tasks.filter(isFollowed).map(plannedTaskItem), ...followedEntries(entries),
  ...openTasks(tasks).filter((task) => !isFollowed(task)).map(plannedTaskItem),
];
const dailyKey = (items: DailyFollowUpInput[], missingEntries: number, missingTasks: number, projects: Project[]) => JSON.stringify([items, planningContext(projects), missingEntries, missingTasks]);
const dailySnapshotKey = ({ tasks, entries, stats, projects }: AppState) => dailyKey(followedItems(tasks, entries), Math.max(0, stats.entries - entries.length),
  Math.max(0, stats.tasks.todo + stats.tasks.doing + stats.tasks.done - tasks.length), projects);
const dailyChecklistEntries = (entries: EntrySummary[], day: string) => entries.filter((entry) =>
  entry.checklist_progress != null && !entry.archived && !entry.google_document_id && !entry.google_tab_id && entry.task?.status !== 'done'
  && (isFollowed(entry) || (entry.kind === 'note' && entry.entry_date === day)));
const freshReportEvidence = (item: Task | Entry | undefined, day: string) => {
  const report = item?.follow_up?.report;
  if (!report || report.source_key !== item?.follow_up_key || new Date(report.generated_at).toDateString() !== new Date(`${day}T12:00:00`).toDateString()) return [];
  return [report.completed.join('\n'), report.summary];
};

async function readDailyChecklists(snapshot: AppState, day: string): Promise<{ entry: Entry; input: DailyChecklistInput }[]> {
  const entries = new Map(snapshot.entries.map((entry) => [entry.id, entry]));
  const tasks = new Map(openTasks(snapshot.tasks).filter((task) => task.entry_id && (task.checklist_progress != null || entries.get(task.entry_id)?.checklist_progress != null))
    .map((task) => [task.entry_id, task]));
  const ids = [...new Set([...tasks.keys(), ...dailyChecklistEntries(snapshot.entries, day).map((entry) => entry.id)])].slice(0, MAX_DAILY_FOLLOW_UPS);
  const read = await Promise.all(ids.map(async (id) => {
    const entry = await api.entry(id).catch(() => null);
    if (!entry || entry.google_sync || entry.content_json || entry.archived || entry.task?.status === 'done') return [];
    const items = getChecklistItems(entry.content_md);
    if (!items.length) return [];
    const summary = entries.get(id);
    if (summary && summary.updated_at !== entry.updated_at) return [];
    // Le modèle reçoit les libellés séparément ; une ligne de checklist ne vaut pas constat.
    const prose = entry.content_md.split('\n').filter((line) => !/^\s*(?:>\s*)*(?:[-+*]|\d+[.)])\s+\[[ xX]\](?:\s|$)/.test(line)).join('\n');
    const evidence = [prose, ...freshReportEvidence(tasks.get(id), day), ...freshReportEvidence(entry, day)].filter((text) => text.trim());
    return [{ entry, input: { entryId: id, projectId: entry.project_id, title: entry.title, items, evidence } }];
  }));
  return read.flat();
}

const validDate = (value: string, today: string) => /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value && value >= today;

const proposeSchedule = (settings: AiSettings, tasks: Task[], projects: Project[], today: string) => replanTasks(settings, tasks.map((task) => ({
  ...task, ...taskProjectContext(task.project_id, projects), documents: task.documents.length,
})), { today });

const scheduleChangesTask = (task: Task, choice: TaskScheduleProposal) => task.priority !== choice.priority || task.due_date !== choice.due_date;
const saveSchedule = (task: Task, choice: TaskScheduleProposal) => api.updateTask(task.id, {
  priority: choice.priority, due_date: choice.due_date, expected_planning: {
    title: task.title, status: task.status, priority: task.priority, due_date: task.due_date,
    project_id: task.project_id, pinned: task.pinned, follow_up_key: task.follow_up_key ?? null,
  },
});
const savedCount = (count: number) => `${count} tâche${count > 1 ? 's' : ''} enregistrée${count > 1 ? 's' : ''}.`;

export function OverviewAiActions({ tasks, entries, projects, missingOpen = 0, missingEntries = 0, missingTasks = 0, onChanged, onEntriesChanged, onTask, children }: {
  tasks: Task[];
  entries: EntrySummary[];
  projects: Project[];
  missingOpen?: number;
  missingEntries?: number;
  missingTasks?: number;
  onChanged: () => void | Promise<void>;
  onEntriesChanged?: (ids: string[]) => void | Promise<void>;
  onTask: (task: Task) => void;
  children?: ReactNode;
}) {
  const [busy, setBusy] = useState<Busy>(null);
  const work = useRef<Work>(null);
  const controller = useRef<AbortController | null>(null);
  const [daily, setDaily] = useState<DailyResult | null>(null);
  const [dailyDate, setDailyDate] = useState(todayISO);
  const [choices, setChoices] = useState<Choice[] | null>(null);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');
  const expected = useRef<Task[] | null>(null);
  const scheduleInput = useRef<string | null>(null);
  const scheduleContext = useRef<ReturnType<typeof planningContext> | null>(null);
  const dailyInput = useRef<string | null>(null);
  const dailyHead = useRef<HTMLHeadingElement>(null);
  const scheduleHead = useRef<HTMLHeadingElement>(null);
  const currentPlanning = planningKey(tasks, projects);
  const open = openTasks(tasks);
  const followed = followedItems(tasks, entries);
  const followUpsRunning = useFollowUpBusy();
  useFollowUpHold(Boolean(busy || daily || choices));
  const dailyItems = dailyItemsFor(tasks, entries);
  // La clé de détection de changement ne porte que sur les suivis : le statut d'une
  // tâche ouverte ne doit pas invalider un bilan déjà demandé.
  const currentDaily = dailyKey(followed, missingEntries, missingTasks, projects);
  const today = todayISO();
  const canReview = dailyItems.some((item) => item.follow_up?.report) || open.length > 0 || dailyChecklistEntries(entries, localToday()).length > 0;
  const selected = choices?.filter((choice) => choice.selected && !choice.applied) ?? [];
  const invalidDates = selected.some((choice) => !validDate(choice.due_date, today));
  const hasSchedule = choices !== null;
  const choiceChanged = (choice: Choice) => {
    const task = tasks.find((candidate) => candidate.id === choice.id);
    return Boolean(task && scheduleChangesTask(task, choice));
  };
  const changedCount = choices?.filter((choice) => !choice.applied && choiceChanged(choice)).length ?? 0;

  const finish = (request: AbortController) => {
    if (controller.current === request) { controller.current = null; work.current = null; setBusy(null); }
  };
  useEffect(() => {
    if (work.current !== 'applying' && scheduleInput.current && currentPlanning !== scheduleInput.current) {
      if (work.current === 'schedule') { controller.current?.abort(); controller.current = null; work.current = null; setBusy(null); }
      scheduleInput.current = null;
      expected.current = null;
      setChoices(null);
      setError(changedMessage);
    }
    if (work.current !== 'daily-checklists' && dailyInput.current && currentDaily !== dailyInput.current) {
      if (work.current === 'daily') { controller.current?.abort(); controller.current = null; work.current = null; setBusy(null); }
      dailyInput.current = null;
      setDaily(null);
      if (work.current !== 'applying') setError('La journée ou les suivis ont changé. Relance le bilan du jour pour les prendre en compte.');
    }
  }, [currentPlanning, currentDaily]);
  useEffect(() => () => controller.current?.abort(), []);
  useEffect(() => { if (daily) dailyHead.current?.focus({ preventScroll: true }); }, [daily]);
  useEffect(() => { if (hasSchedule) scheduleHead.current?.focus({ preventScroll: true }); }, [hasSchedule]);

  const generate = async (kind: 'daily' | 'schedule') => {
    if (work.current) return;
    const request = new AbortController();
    const date = todayISO();
    controller.current = request;
    work.current = kind; setBusy(kind === 'daily' ? 'daily-planning' : kind); setError(''); setFeedback('');
    if (kind === 'daily') { dailyInput.current = null; setDaily(null); }
    else { scheduleContext.current = planningContext(projects); scheduleInput.current = planningKey(tasks, projects, scheduleContext.current); expected.current = open; setChoices(null); }
    let written = 0;
    try {
      await flushPendingSaves();
      if (request.signal.aborted) return;
      const settings = { ...readAiSettings(), signal: request.signal };
      if (kind === 'daily') {
        // La date annoncée et l'activité portent sur le même jour local : après minuit, le jour UTC est encore la veille.
        const day = localToday();
        let snapshot = await api.state();
        if (request.signal.aborted) return;
        const active = openTasks(snapshot.tasks);
        if (hasMissingOpenTasks(snapshot)) throw new Error('Des tâches ouvertes manquent. Le bilan du jour nécessite de toutes les replanifier.');
        if (dailyItemsFor(snapshot.tasks, snapshot.entries).length > MAX_DAILY_FOLLOW_UPS) throw new Error(`Le bilan accepte ${MAX_DAILY_FOLLOW_UPS} sources au maximum.`);
        if (active.length) {
          const originalPlan = planningKey(snapshot.tasks, snapshot.projects);
          const plan = await proposeSchedule(settings, active, snapshot.projects, day);
          if (request.signal.aborted) return;
          const byId = new Map(plan.map((choice) => [choice.id, choice]));
          if (active.some((task) => !byId.has(task.id))) throw new Error(`Replanification incomplète (${plan.length} sur ${active.length} tâches). Relance le bilan du jour.`);
          await flushPendingSaves();
          if (request.signal.aborted) return;
          snapshot = await api.state();
          if (request.signal.aborted) return;
          if (hasMissingOpenTasks(snapshot) || planningKey(snapshot.tasks, snapshot.projects) !== originalPlan || localToday() !== day) throw new Error(dailyChangedMessage);

          const refusal = aiSettingsBudgetRefusal(settings);
          if (refusal) throw new Error(refusal);
          const changes = active.flatMap((task) => {
            const choice = byId.get(task.id);
            return choice && scheduleChangesTask(task, choice) ? [{ task, choice }] : [];
          });
          if (changes.length) {
            // Une ancienne proposition manuelle ne doit plus pouvoir être appliquée sur ces dates.
            scheduleInput.current = null; expected.current = null; setChoices(null);
            setBusy('daily-applying');
            const nextPlan = planningKey(snapshot.tasks.map((task) => {
              const choice = byId.get(task.id);
              return choice ? { ...task, priority: choice.priority, due_date: choice.due_date } : task;
            }), snapshot.projects);
            try {
              for (const { task, choice } of changes) {
                if (request.signal.aborted) return;
                await saveSchedule(task, choice);
                written += 1;
              }
            } finally {
              // Même une réponse perdue peut avoir modifié la planification affichée.
              await onChanged();
            }
            if (request.signal.aborted) return;
            snapshot = await api.state();
            if (request.signal.aborted) return;
            if (hasMissingOpenTasks(snapshot) || planningKey(snapshot.tasks, snapshot.projects) !== nextPlan) throw new Error(dailyChangedMessage);
          }
        }
        if (localToday() !== day) throw new Error(dailyChangedMessage);
        dailyInput.current = dailySnapshotKey(snapshot);
        const checklists = await readDailyChecklists(snapshot, day);
        if (request.signal.aborted) return;
        if (localToday() !== day) throw new Error(dailyChangedMessage);
        if (written) setFeedback(`${written} tâche${written > 1 ? 's' : ''} replanifiée${written > 1 ? 's' : ''}.`);
        setBusy('daily');
        const result = await generateDailyReview(settings, dailyItemsFor(snapshot.tasks, snapshot.entries), { today: day, projects: snapshot.projects, todayActivity: {
          doneTasks: snapshot.tasks.filter((task) => task.status === 'done' && new Date(task.updated_at).toDateString() === new Date().toDateString()).map((task) => task.title),
          notes: snapshot.entries.filter((entry) => entry.kind === 'note' && entry.entry_date === day && !entry.google_document_id && !entry.google_tab_id).map((entry) => entry.title),
        }, ...(checklists.length > 0 && { checklists: checklists.map(({ input }) => input) }) });
        if (!request.signal.aborted) {
          const checklistProposals = checklists.flatMap(({ entry }) => {
            const changes = (result.checklistChanges ?? []).filter(({ entryId }) => entryId === entry.id);
            return changes.length ? [{ entry, changes }] : [];
          });
          setDailyDate(day);
          setDaily({ ...result, checklistProposals });
        }
      } else {
        const result = await proposeSchedule(settings, open, projects, date);
        if (!request.signal.aborted) setChoices(result.map((choice) => ({ ...choice, selected: true, applied: false, previousDueDate: open.find((task) => task.id === choice.id)?.due_date ?? null })));
      }
    } catch (cause) {
      if (!request.signal.aborted && !(cause instanceof AiCancelled)) {
        // Aucun résultat à invalider : le prochain changement ne doit pas recouvrir cette erreur.
        if (kind === 'daily') dailyInput.current = null; else scheduleInput.current = null;
        if (written) setFeedback(savedCount(written));
        setError((cause as Error).message || 'La demande IA a échoué.');
      }
    } finally { finish(request); }
  };
  const edit = (id: string, update: Partial<Choice>) => setChoices((current) => current?.map((choice) => choice.id === id ? { ...choice, ...update } : choice) ?? null);
  const apply = async () => {
    if (work.current || !selected.length || invalidDates || !expected.current || !scheduleInput.current) return;
    work.current = 'applying'; setBusy('applying'); setError(''); setFeedback('');
    let written = 0;
    try {
      await flushPendingSaves();
      const state = await api.state();
      if (hasMissingOpenTasks(state) || planningKey(state.tasks, state.projects) !== scheduleInput.current) {
        setChoices(null); expected.current = null; scheduleInput.current = null;
        throw new Error(changedMessage);
      }
      // Les réussites sont retirées de la sélection au fur et à mesure : après un
      // refus, Réessayer ne renvoie pas les écritures déjà confirmées.
      for (const choice of selected) {
        const task = expected.current.find((candidate) => candidate.id === choice.id);
        if (!task || task.status === 'done') throw new Error(changedMessage);
        if (scheduleChangesTask(task, choice)) {
          const updated = await saveSchedule(task, choice);
          // Le PUT ne recharge pas les liens (absents côté serveur, liste vide
          // côté PWA) : garder les documents du contexte relu avant l'écriture.
          expected.current = expected.current.map((candidate) => candidate.id === updated.id ? { ...candidate, ...updated, documents: candidate.documents } : candidate);
          written += 1;
        }
        edit(choice.id, { applied: true, selected: false });
      }
      setFeedback(`${selected.length} tâche${selected.length > 1 ? 's' : ''} replanifiée${selected.length > 1 ? 's' : ''}.`);
      // Toutes les tâches sélectionnées ont été écrites : la proposition se referme.
      setChoices(null); expected.current = null; scheduleInput.current = null;
    } catch (cause) {
      setError((written ? savedCount(written) + ' ' : '') + ((cause as Error).message || 'Impossible d’appliquer les dates.'));
    } finally {
      work.current = null;
      setBusy(null);
      if (expected.current && scheduleContext.current) scheduleInput.current = planningKey(expected.current, projects, scheduleContext.current);
      // Une réponse perdue peut avoir été écrite : relire même après un refus.
      try { await onChanged(); } catch (cause) { setError((cause as Error).message || 'Impossible de relire les tâches.'); }
    }
  };
  const applyDailyChecklist = async ({ entry, changes }: DailyChecklistProposal) => {
    if (work.current || !dailyInput.current) return;
    work.current = 'daily-checklists'; setBusy('daily-checklists'); setError(''); setFeedback('');
    let attempted = false;
    const removeProposal = () => setDaily((current) => current && { ...current, checklistProposals: current.checklistProposals.filter((proposal) => proposal.entry.id !== entry.id) });
    try {
      await flushPendingSaves();
      const snapshot = await api.state();
      if (localToday() !== dailyDate || dailySnapshotKey(snapshot) !== dailyInput.current) {
        dailyInput.current = null;
        setDaily(null);
        throw new Error('La journée ou les suivis ont changé. Relance le bilan du jour.');
      }
      attempted = true;
      await applyChecklistChanges(entry, changes);
      removeProposal();
      setFeedback(changes.length === 1 ? '1 case mise à jour.' : `${changes.length} cases mises à jour.`);
      // La note modifiée peut périmer son propre suivi. Le bilan déjà lu reste affiché.
      const refreshed = await api.state();
      dailyInput.current = dailySnapshotKey(refreshed);
      if (scheduleInput.current && planningKey(refreshed.tasks, refreshed.projects) !== scheduleInput.current) {
        scheduleInput.current = null; expected.current = null; setChoices(null);
      }
    } catch (cause) {
      if (cause instanceof ApiError && cause.code === 'ENTRY_EDIT_STALE') {
        removeProposal();
        setError('Cette entrée a changé depuis la proposition. Relance le bilan du jour.');
      } else setError((cause as Error).message || 'Impossible de mettre à jour les cases.');
    } finally {
      try {
        if (attempted) await (onEntriesChanged ? onEntriesChanged([entry.id]) : onChanged());
      } catch (cause) {
        setError((cause as Error).message || 'Impossible de relire les données.');
      } finally {
        work.current = null;
        setBusy(null);
      }
    }
  };
  const list = (title: string, values: string[]) => values.length > 0 && <div><h4>{title}</h4><ul>{values.map((value, index) => <li key={index}>{value}</li>)}</ul></div>;
  const canPlan = missingOpen === 0 && open.length <= MAX_REPLANNED_TASKS;
  const writing = busy === 'applying' || busy === 'daily-applying' || busy === 'daily-checklists';

  return <section className="overview-ai no-print" aria-label="Bilan du jour et planification IA" aria-busy={Boolean(busy)}>
    <div className="overview-ai-actions">
      <button className="task-primary" type="button" aria-label="Bilan du jour" disabled={Boolean(busy) || followUpsRunning || !canPlan || !canReview || dailyItems.length > MAX_DAILY_FOLLOW_UPS} onClick={() => void generate('daily')}><span aria-hidden="true">✨ </span>Bilan du jour</button>
      <button className="ghost" type="button" aria-label="Replanifier avec l’IA" disabled={Boolean(busy) || followUpsRunning || !open.length || !canPlan} onClick={() => void generate('schedule')}><span aria-hidden="true">↻ </span>Replanifier</button>
      {children}
    </div>
    {canPlan && open.length > 0 && <p className="ai-hint overview-ai-note">Le bilan du jour met à jour les échéances et les priorités des tâches ouvertes avant la synthèse.</p>}
    {followed.length === 0 && <p className="ai-hint overview-ai-note">Ajoute une tâche ou une entrée aux suivis IA pour retrouver ici leurs bilans.</p>}
    {followUpsRunning && <p className="ai-hint overview-ai-note">Bilans de suivi en cours d’actualisation : le bilan du jour et la replanification attendent leur fin.</p>}
    <details className="overview-ai-scope">
      <summary>Données envoyées au service IA</summary>
      <p>Pour le bilan du jour, le service IA reçoit ton profil, les bilans de suivi, le titre, le statut, la priorité et l’échéance des tâches ouvertes, les titres des tâches terminées et des notes du jour, ainsi que les cases et des extraits des notes locales qui les contiennent. Pour replanifier, il reçoit ton profil, les champs des tâches, leurs bilans, les repères et les résumés saisis pour leurs projets.</p>
    </details>
    {(missingEntries > 0 || missingTasks > 0) && <p className="notice">Le bilan couvre uniquement {dailyItems.length} source{dailyItems.length > 1 ? 's' : ''} chargée{dailyItems.length > 1 ? 's' : ''}. Éléments non chargés : {missingEntries > 0 ? `${missingEntries} entrée${missingEntries > 1 ? 's' : ''}` : ''}{missingEntries > 0 && missingTasks > 0 ? ' et ' : ''}{missingTasks > 0 ? `${missingTasks} tâche${missingTasks > 1 ? 's' : ''}` : ''}. D’autres sources peuvent manquer.</p>}
    {(dailyItems.length > MAX_DAILY_FOLLOW_UPS || open.length > MAX_REPLANNED_TASKS) && <p className="notice">{dailyItems.length > MAX_DAILY_FOLLOW_UPS ? `Le bilan accepte ${MAX_DAILY_FOLLOW_UPS} sources au maximum. ` : ''}{open.length > MAX_REPLANNED_TASKS ? `La replanification accepte ${MAX_REPLANNED_TASKS} tâches ouvertes au maximum ; termine les tâches devenues inutiles.` : ''}</p>}
    {busy && <div className="overview-ai-pending"><AiPending label={busy === 'daily' ? 'L’IA rassemble les bilans de suivi…' : busy === 'daily-checklists' ? 'Enregistrement des cases…' : writing ? 'Enregistrement des dates et priorités…' : busy === 'daily-planning' ? 'L’IA replanifie les tâches ouvertes avant le bilan…' : 'L’IA propose les priorités et les dates…'} />{!writing && <button className="ghost" type="button" onClick={() => {
      // Seule la référence de la demande coupée tombe : l'autre garde encore un résultat affiché.
      if (work.current === 'daily') dailyInput.current = null; else scheduleInput.current = null;
      controller.current?.abort(); controller.current = null; work.current = null; setBusy(null);
    }}>Arrêter</button>}</div>}
    {error && <p className="error" role="alert">{error}</p>}
    {feedback && <p className="overview-ai-feedback" role="status">{feedback}</p>}
    {daily && <section className="overview-daily" aria-label="Bilan IA du jour">
      <div className="overview-ai-result-head"><div className="overview-result-heading"><h3 ref={dailyHead} tabIndex={-1}>Bilan du {new Date(dailyDate + 'T12:00:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })}</h3></div><button className="ghost" type="button" aria-label="Fermer le bilan du jour" disabled={busy === 'daily-checklists'} onClick={() => { dailyInput.current = null; setDaily(null); }}>Fermer</button></div>
      <p>{daily.summary}</p>
      <div className="overview-daily-lists">{list('Avancées attestées', daily.completed)}{list('Prochaines actions', daily.next_steps)}{list('Blocages', daily.blockers)}</div>
      {daily.checklistProposals.length > 0 && <section aria-label="Cases à mettre à jour">
        <h4>Cases à mettre à jour</h4>
        {daily.checklistProposals.map((proposal) => <div key={proposal.entry.id}>
          <h5>{proposal.entry.title}</h5>
          <ul>{proposal.changes.map((change) => <li key={change.index}>
            <strong>{change.checked ? 'Cocher' : 'Décocher'} « {change.text} »</strong> — {change.quote}
          </li>)}</ul>
          <button className="ghost" type="button" aria-label={`Appliquer les cases de ${proposal.entry.title}`} disabled={Boolean(busy)}
            onClick={() => void applyDailyChecklist(proposal)}>Appliquer les cases</button>
        </div>)}
      </section>}
      {daily.warnings.length > 0 && <details className="overview-daily-limits"><summary>Sources et limites du bilan ({daily.warnings.length})</summary><ul>{daily.warnings.map((warning, index) => <li key={index}>{warning}</li>)}</ul></details>}
      <p className="ai-hint">La date de génération des bilans de suivi ne date pas les avancées.</p>
    </section>}
    {choices && <section className="overview-schedule" aria-label="Dates et priorités proposées par l’IA">
      <div className="overview-ai-result-head">
        <div className="overview-result-heading"><h3 ref={scheduleHead} tabIndex={-1}>Replanification</h3></div>
        <div className="overview-result-actions">
          <span className="overview-result-count">{choices.length} tâche{choices.length > 1 ? 's' : ''}{changedCount > 0 ? ` · ${changedCount} changement${changedCount > 1 ? 's' : ''}` : ' · aucun changement'}</span>
          <button className="ghost" type="button" disabled={Boolean(busy)} onClick={() => { setChoices(null); expected.current = null; scheduleInput.current = null; }}>Ignorer</button>
        </div>
      </div>
      <p className="ai-hint">Dates de travail estimées d’après l’importance, les échéances et les suivis. Corrige-les puis applique les tâches cochées.</p>
      {choices.length < open.length && <p className="notice" role="status">Réponse incomplète : {choices.length} tâche{choices.length > 1 ? 's' : ''} sur {open.length}. Les autres gardent leur date et leur priorité.</p>}
      <ul className="overview-schedule-list">{choices.map((choice) => {
        const task = tasks.find((candidate) => candidate.id === choice.id);
        if (!task) return null;
        const changed = !choice.applied && choiceChanged(choice);
        return <li key={choice.id} className={'overview-schedule-item' + (choice.applied ? ' is-applied' : '') + (changed ? ' is-changed' : '')}>
          <div className="overview-schedule-check"><input type="checkbox" aria-label={`Replanifier ${task.title}`} checked={choice.selected} disabled={Boolean(busy) || choice.applied} onChange={(event) => edit(choice.id, { selected: event.target.checked })} /></div>
          <div className="overview-schedule-body">
            <div className="overview-schedule-task">
              <button className="overview-task-title" type="button" disabled={Boolean(busy)} onClick={() => onTask(task)}>{task.title}</button>
              {choice.applied
                ? <span className="overview-schedule-badge is-applied">✓ Enregistrée</span>
                : <span className={'overview-schedule-badge' + (changed ? ' is-changed' : '')}>{changed ? 'À modifier' : 'Inchangée'}</span>}
            </div>
            <div className="overview-schedule-compare">
              <span>Actuel : <b>{priorityLabel(task.priority)}</b>{task.due_date ? ` · ${dayLabel(task.due_date)}` : ' · sans date'}</span>
              <span>Proposé : <b>{priorityLabel(choice.priority)}</b> · {dayLabel(choice.due_date)}</span>
            </div>
            <div className="overview-schedule-fields"><label>Priorité <select aria-label={`Priorité proposée pour ${task.title}`} disabled={Boolean(busy) || choice.applied} value={choice.priority} onChange={(event) => edit(choice.id, { priority: event.target.value as Task['priority'] })}>{PRIORITIES.map((priority) => <option key={priority.id} value={priority.id}>{priority.label}</option>)}</select></label><label>Date proposée <input type="date" aria-label={`Date proposée pour ${task.title}`} min={today} value={choice.due_date} disabled={Boolean(busy) || choice.applied} onChange={(event) => edit(choice.id, { due_date: event.target.value })} /></label></div>
            {choice.reason && <p className="overview-schedule-reason">{choice.reason}</p>}
          </div>
        </li>;
      })}</ul>
      {invalidDates && <p className="error" role="alert">Choisis pour chaque tâche cochée une date valide, à partir d’aujourd’hui.</p>}
      <div className="overview-schedule-apply">
        <span>{selected.length > 0 ? `${selected.length} tâche${selected.length > 1 ? 's' : ''} sélectionnée${selected.length > 1 ? 's' : ''}` : 'Aucune tâche sélectionnée'}</span>
        <button className="task-primary" type="button" disabled={Boolean(busy) || !selected.length || invalidDates} onClick={() => void apply()}>Appliquer {selected.length} tâche{selected.length > 1 ? 's' : ''}</button>
      </div>
    </section>}
  </section>;
}
