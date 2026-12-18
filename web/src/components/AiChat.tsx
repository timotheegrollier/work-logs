import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { aiUsageLabel } from '../ai-budget';
import { AI_USED_EVENT, aiModelName } from '../ai-status';
import { applyChatProposal, askAssistant, chatStarters, isProjectTaskIdeasRequest, MAX_CHAT_MESSAGE, MORE_PROJECT_TASK_IDEAS_PROMPT, PROJECT_TASK_IDEAS_PROMPT, type ChatHistoryItem, type ChatProposal, type ChatQuestion, type ChatStarter } from '../ai-chat';
import { chatAttachmentBytes, createChatLink, MAX_CHAT_ATTACHMENTS, MAX_CHAT_ATTACHMENT_BYTES, readChatAttachment, type ChatAttachment } from '../ai-chat-attachments';
import { attachChatImages, resolveChatImages } from '../ai-chat-image-files';
import { AiCancelled, aiDailyDefault, isLocalOnlyAi, readAiSettings, truncate } from '../ai-suggest';
import { COLUMNS, type Task } from '../lib';
import { CHAT_REVIEW_LABELS, type ChatReviewFinding, type ChatReviewSource } from '../ai-chat-review';
import { renderChatReply } from '../markdown';
import { readChatConversations, writeChatConversations, type ChatProposalItem, type ChatSession, type ChatTurn } from '../store/chat-conversations';
import { ColumnResizer } from './ColumnResizer';

const CHAT_PANEL_ID = 'worklogs-assistant-panel';
const CHAT_WIDTH_KEY = 'worklogs-assistant-width';
const CHAT_MIN_WIDTH = 500;
const CHAT_DEFAULT_WIDTH = 1460;
const CHAT_MAX_WIDTH = 2400;
// Chaque aperçu réécrit la conversation : dix par seconde suffisent pour le flux.
const STREAM_PREVIEW_MS = 100;
const MAX_ACTIVITY_STEPS = 24;

function readChatWidth() {
  try {
    const width = Number(localStorage.getItem(CHAT_WIDTH_KEY));
    if (Number.isInteger(width) && width >= CHAT_MIN_WIDTH && width <= CHAT_MAX_WIDTH) return width;
  } catch { /* Le stockage peut être désactivé dans le navigateur. */ }
  return CHAT_DEFAULT_WIDTH;
}

const newSession = (id: number): ChatSession => ({
  id, storageId: crypto.randomUUID?.() ?? `chat-${Date.now()}-${Math.random()}`,
  createdAt: Date.now(), draft: '', turns: [], allowSharedContent: false,
});
const hasContent = (session: ChatSession) => Boolean(session.turns.length || session.draft || session.draftAttachments?.length || session.allowSharedContent);
const isRunning = (session: ChatSession) => session.turns.some(({ answer, error, stopped }) => !answer && !error && !stopped);
const isApplying = (session: ChatSession) => session.turns.some(({ answer }) => answer?.proposals.some(({ status }) => status === 'applying'));
const conversationName = (id: number) => `Conversation ${id}`;
const conversationTitle = (session: ChatSession) => session.title
  || truncate(session.turns[0]?.question ?? '', 80)
  || truncate(session.turns[0]?.attachments?.[0]?.name ?? '', 80)
  || conversationName(session.id);
function conversationActivity(session: ChatSession) {
  if (isRunning(session)) return session.turns.at(-1)?.live ? 'Rédaction en cours' : 'Recherche en cours';
  return isApplying(session) ? 'Écriture en cours' : '';
}

const PROPOSAL_WORDS: Record<ChatProposalItem['status'], string> = { open: 'proposée', applying: 'en cours', applied: 'appliquée', ignored: 'ignorée', failed: 'échouée' };
const CHAT_ICONS = {
  sparkle: 'M12 2.5 14.6 9.4 21.5 12l-6.9 2.6-2.6 6.9-2.6-6.9L2.5 12l6.9-2.6L12 2.5Z',
  history: 'M3.5 5.5h17v13h-17zM9 5.5v13',
  close: 'm6 6 12 12M18 6 6 18',
  settings: 'M4 6h16M4 12h16M4 18h16M8 3.5v5M15 9.5v5M10 15.5v5',
  add: 'M12 5v14M5 12h14',
  clock: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM12 7v5l3 2',
  list: 'm3 6 1 1 2-2m-3 7 1 1 2-2m-3 7 1 1 2-2M10 6h10m-10 6h10m-10 6h7',
  calendar: 'M4 5.5h16v15H4zM4 10h16M8 3.5v4m8-4v4M8 15h4',
  folder: 'M3 19V5h6l2 2h10v12z',
  note: 'M6 3.5h8l4 4v13H6zM14 3.5v4h4M9 12h6m-6 4h6',
  refresh: 'M20 12a8 8 0 1 1-2.3-5.7M20 4.5v4h-4',
  next: 'M5 12h14m-5-5 5 5-5 5',
  down: 'M12 5v14m-5-5 5 5 5-5',
  attach: 'm9 15 6.5-6.5a2 2 0 0 1 3 3L10 20a4 4 0 0 1-5.7-5.7l8.8-8.8',
  link: 'm10 13 4-4m-4 7-1 1a3.5 3.5 0 1 1-5-5l4-4a3.5 3.5 0 0 1 5 0m-2 8a3.5 3.5 0 0 0 5 0l4-4a3.5 3.5 0 0 0-5-5l-1 1',
  send: 'M12 19V5m-6 6 6-6 6 6',
  stop: 'M7 7h10v10H7z',
  copy: 'M8 8h12v12H8zM16 4H4v12',
  check: 'm5 12 4 4 10-10',
};

function ChatIcon({ name }: { name: keyof typeof CHAT_ICONS }) {
  return <svg className="ai-chat-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={CHAT_ICONS[name]} /></svg>;
}

function ChatMark({ welcome = false }: { welcome?: boolean }) {
  return <span className={`ai-chat-mark${welcome ? ' ai-chat-empty-mark' : ''}`}><ChatIcon name="sparkle" /></span>;
}
type ProposalTarget = { item: ChatProposalItem; index: number };
interface AttachmentFeedback { reading?: boolean; error?: string }
const attachmentCountError = `Tu peux joindre jusqu’à ${MAX_CHAT_ATTACHMENTS} fichiers ou liens par message.`;
interface ChatNavigation {
  onTask: (task: Task) => void;
  onAppliedTask?: (id: string, title: string) => void;
  onDocument: (id: string) => void;
  onSharedDocument: (path: string) => void;
}

/** Monté avec l'application pour laisser les conversations travailler quand le dialogue est fermé. */
export function AiChat({ open, projectId, projectName, tasks, categoryId, openTitle, openEntryId, compact, opener, onClose, onSettings, onChanged, ...navigation }: {
  open: boolean;
  projectId: string;
  /** Nourrissent les demandes suggérées, tirées sur l’appareil : rien ne part au modèle. */
  projectName?: string;
  tasks?: readonly Task[];
  categoryId?: string | null;
  openTitle?: string;
  openEntryId?: string;
  compact: boolean;
  opener: { current: HTMLElement | null };
  onClose: () => void;
  onSettings?: () => void;
  onChanged: (proposals: ChatProposal[]) => void | Promise<void>;
} & ChatNavigation) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const sidebarRef = useRef<HTMLElement>(null);
  const columnsRef = useRef<HTMLDivElement>(null);
  const sidebarToggleRef = useRef<HTMLButtonElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const focusNewPane = useRef(false);
  const requests = useRef(new Map<number, { controller: AbortController; turnId: number }>());
  const [progress, setProgress] = useState<Record<number, string>>({});
  // Modèle choisi par le Worker pour la dernière réponse (Gemini Flash, Flash-Lite ou Gemma 4).
  const [lastModel, setLastModel] = useState('');
  useEffect(() => {
    const onUsed = (event: Event) => setLastModel(String((event as CustomEvent<{ model?: string }>).detail?.model ?? ''));
    window.addEventListener(AI_USED_EVENT, onUsed);
    return () => window.removeEventListener(AI_USED_EVENT, onUsed);
  }, []);
  const attachmentReads = useRef(new Set<number>());
  const [attachmentFeedback, setAttachmentFeedback] = useState<Record<number, AttachmentFeedback>>({});
  const pendingProposals = useRef(new Set<string>());
  const writeQueue = useRef<Promise<void> | null>(null);
  const lastTurnId = useRef(0);
  const lastSessionId = useRef(1);
  const [sessions, renderSessions] = useState(() => [newSession(1)]);
  const currentSessions = useRef(sessions);
  const historyAvailable = useRef(typeof indexedDB !== 'undefined');
  const [historyLoaded, setHistoryLoaded] = useState(!historyAvailable.current);
  const [historyError, setHistoryError] = useState('');
  const [activeId, setActiveId] = useState(1);
  const [showSidebar, setShowSidebar] = useState(false);
  const [width, setWidth] = useState(readChatWidth);
  const active = sessions.find(({ id }) => id === activeId) ?? sessions[0];
  const [starters, setStarters] = useState<{ round: number; items: ChatStarter[] }>({ round: 0, items: [] });
  const shownStarters = useRef<string[]>([]);
  const needsStarters = open && historyLoaded && active.turns.length === 0;
  const mobileSidebar = compact && showSidebar;
  const inProgress = sessions.filter(conversationActivity).length;
  const aiSettings = readAiSettings();
  const localAi = isLocalOnlyAi(aiSettings);
  const latestOnChanged = useRef(onChanged);
  latestOnChanged.current = onChanged;
  const shuffleStarters = () => {
    const items = chatStarters({
      tasks: projectId ? tasks?.filter(({ project_id }) => project_id === projectId) : tasks, projectName, openTitle,
    }, shownStarters.current);
    shownStarters.current = items.map(({ prompt }) => prompt);
    setStarters(({ round }) => ({ round: round + 1, items }));
  };
  // Chaque fil vide affiché tire d’autres demandes, sans appel au modèle ni quota consommé.
  useEffect(() => { if (needsStarters) shuffleStarters(); }, [needsStarters, active.id]);
  useEffect(() => {
    try {
      if (width === CHAT_DEFAULT_WIDTH) localStorage.removeItem(CHAT_WIDTH_KEY);
      else localStorage.setItem(CHAT_WIDTH_KEY, String(width));
    } catch { /* La largeur reste utilisable. */ }
  }, [width]);
  useEffect(() => {
    if (!historyAvailable.current) return;
    let disposed = false;
    void readChatConversations().then((restored) => {
      if (disposed) return;
      const last = restored.at(-1);
      if (last) {
        lastSessionId.current = last.id;
        lastTurnId.current = restored.reduce((latest, session) =>
          session.turns.reduce((id, turn) => Math.max(id, turn.id), latest), 0);
        currentSessions.current = restored;
        renderSessions(restored);
        setActiveId(last.id);
      }
      setHistoryLoaded(true);
    }, () => {
      if (disposed) return;
      historyAvailable.current = false;
      setHistoryError('Impossible de charger l’historique des conversations sur cet appareil.');
      setHistoryLoaded(true);
    });
    return () => { disposed = true; };
  }, []);
  const setSessions = (update: (current: ChatSession[]) => ChatSession[]) => {
    const before = currentSessions.current;
    const after = update(before);
    currentSessions.current = after;
    renderSessions(after);
    if (!historyAvailable.current) return;
    const previous = new Map(before.map((session) => [session.storageId, session]));
    const retained = new Map(after.filter(hasContent).map((session) => [session.storageId, session]));
    const upsert = [...retained.values()].filter((session) => previous.get(session.storageId) !== session);
    const remove = before.filter((session) => hasContent(session) && !retained.has(session.storageId)).map(({ storageId }) => storageId);
    if (!upsert.length && !remove.length) return;
    return writeChatConversations(upsert, remove).then(() => true, () => {
      setHistoryError('Certaines modifications de l’historique n’ont pas pu être enregistrées.');
      return false;
    });
  };
  const updateSession = (id: number, patch: (session: ChatSession) => ChatSession) =>
    setSessions((current) => current.map((session) => session.id === id ? patch(session) : session));
  const onTurns = (id: number, patch: (turns: ChatTurn[]) => ChatTurn[]) =>
    updateSession(id, (session) => ({ ...session, turns: patch(session.turns) }));
  const pane = (id: number) => columnsRef.current?.querySelector<HTMLElement>(`[data-conversation="${id}"]`);
  useEffect(() => {
    if (!open || !historyLoaded) return;
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (!dialog.open) {
      try { dialog.showModal(); } catch { dialog.setAttribute('open', ''); }
    }
    const field = pane(active.id)?.querySelector('textarea');
    if (compact) closeRef.current?.focus();
    else if (field) {
      field.focus();
      // Le brouillon gardé se reprend à sa suite, pas devant.
      field.setSelectionRange(field.value.length, field.value.length);
    }
    // Le dialogue retiré ne rend pas le focus de lui-même.
    return () => opener.current?.focus();
  }, [open, historyLoaded, opener]);
  useEffect(() => {
    if (!open || !historyLoaded) return;
    if (mobileSidebar) {
      focusNewPane.current = false;
      sidebarRef.current?.querySelector<HTMLButtonElement>('[aria-current="true"]')?.focus();
      return;
    }
    const selected = pane(active.id);
    if (!focusNewPane.current) return;
    focusNewPane.current = false;
    if (compact) sidebarToggleRef.current?.focus();
    else selected?.querySelector('textarea')?.focus();
  }, [open, historyLoaded, active.id, compact, mobileSidebar]);
  useEffect(() => () => {
    const pending = [...requests.current.values()];
    requests.current.clear();
    pending.forEach(({ controller }) => controller.abort());
  }, []);
  const setFeedback = (sessionId: number, feedback: AttachmentFeedback) => {
    setAttachmentFeedback((current) => ({ ...current, [sessionId]: feedback }));
  };
  const appendAttachments = (session: ChatSession, incoming: ChatAttachment[]): string[] => {
    const attachments = [...(session.draftAttachments ?? [])];
    let bytes = attachments.reduce((total, attachment) => total + chatAttachmentBytes(attachment), 0);
    const errors: string[] = [];
    for (const attachment of incoming) {
      const size = chatAttachmentBytes(attachment);
      if (attachments.length >= MAX_CHAT_ATTACHMENTS) {
        errors.push(attachmentCountError);
        break;
      }
      if (bytes + size > MAX_CHAT_ATTACHMENT_BYTES) {
        errors.push(`« ${attachment.name} » dépasse la taille totale de 10 Mio par message.`);
        continue;
      }
      bytes += size;
      attachments.push(attachment);
    }
    if (attachments.length !== (session.draftAttachments?.length ?? 0)) {
      updateSession(session.id, (current) => ({ ...current, draftAttachments: attachments }));
    }
    return errors;
  };
  const attachFiles = async (sessionId: number, files: File[]) => {
    const session = currentSessions.current.find(({ id }) => id === sessionId);
    if (!session || !files.length || attachmentReads.current.has(sessionId)) return;
    const available = MAX_CHAT_ATTACHMENTS - (session.draftAttachments?.length ?? 0);
    if (available <= 0) {
      setFeedback(sessionId, { error: attachmentCountError });
      return;
    }
    attachmentReads.current.add(sessionId);
    setFeedback(sessionId, { reading: true });
    const results = await Promise.allSettled(files.slice(0, available).map((file) => readChatAttachment(file)));
    attachmentReads.current.delete(sessionId);
    const latest = currentSessions.current.find(({ id }) => id === sessionId);
    if (!latest) return;
    const readable: ChatAttachment[] = [];
    const errors = files.length > available ? [attachmentCountError] : [];
    results.forEach((result, index) => {
      if (result.status === 'fulfilled') readable.push(result.value);
      else errors.push(`« ${files[index].name} » — ${(result.reason as Error).message}`);
    });
    errors.push(...appendAttachments(latest, readable));
    setFeedback(sessionId, { error: errors.join(' ') });
  };
  const attachLink = (sessionId: number, value: string) => {
    const session = currentSessions.current.find(({ id }) => id === sessionId);
    if (!session || attachmentReads.current.has(sessionId)) return false;
    try {
      const errors = appendAttachments(session, [createChatLink(value)]);
      setFeedback(sessionId, { error: errors.join(' ') });
      return errors.length === 0;
    } catch (cause) {
      setFeedback(sessionId, { error: (cause as Error).message });
      return false;
    }
  };
  const clearProgress = (turnId: number) => setProgress((current) => {
    if (!(turnId in current)) return current;
    const next = { ...current };
    delete next[turnId];
    return next;
  });
  const send = async (sessionId: number, choice?: string, retry?: ChatTurn) => {
    const session = currentSessions.current.find(({ id }) => id === sessionId);
    if (!session || requests.current.has(sessionId) || attachmentReads.current.has(sessionId)) return;
    const draft = retry?.question ?? choice ?? session.draft;
    const text = draft.trim() ? draft : '';
    const isDraft = choice === undefined && !retry;
    const attachments = retry?.attachments ?? (isDraft && session.draftAttachments?.length ? session.draftAttachments : undefined);
    if (!text && !attachments) return;
    const id = ++lastTurnId.current;
    const patch = (next: Partial<ChatTurn>) => onTurns(sessionId, (current) => current.map((turn) => (turn.id === id ? { ...turn, ...next } : turn)));
    // Seuls les échanges où le modèle a répondu : ni demande coupée, ni recherche locale.
    // Les actions et ce qui était affiché d'abord : « mets-la en priorité haute », « et la deuxième ? » les désignent.
    // « Régénérer » remplace le dernier échange : sa première réponse ne sert pas d’historique.
    const history = session.turns.filter((turn) => turn.id !== retry?.id).flatMap((turn): ChatHistoryItem[] => {
      if (!turn.answer?.usedAi || (turn.answer.usedSharedContent && !session.allowSharedContent)) return [];
      const { proposals, tasks, documents, sharedDocuments, reply, usedSharedContent, question, consultedLinks, review, agentPrompt } = turn.answer;
      const actions = proposals.map(({ status, proposal }) => `[${PROPOSAL_WORDS[status]}] ${proposal.label}`);
      const comparison = (review ?? []).map(({ kind, older, newer, evidence }) =>
        `[constat à vérifier] ${CHAT_REVIEW_LABELS[kind]} : « ${older.item.title} » / « ${newer.item.title} ». ${evidence}`);
      const shown = [...tasks, ...documents, ...(sharedDocuments ?? [])].map(({ title }) => `[affiché] « ${title} »`);
      const createdTasks = proposals.flatMap(({ result, proposal }) =>
        proposal.kind === 'create_task' && result?.taskId ? [{ id: result.taskId, title: proposal.title }] : []);
      const proposedProjectTasks = isProjectTaskIdeasRequest(turn.question)
        ? proposals.flatMap(({ proposal }) => proposal.kind === 'create_task' ? [{ title: proposal.title, project_id: proposal.project_id }] : [])
        : [];
      return [{ role: 'user', text: turn.question, ...(turn.attachments?.length && { attachments: turn.attachments }) }, {
        role: 'assistant', text: [...actions, ...comparison, ...shown, reply].join('\n'), ...(usedSharedContent && { sharedContent: true }),
        ...(createdTasks.length > 0 && { createdTasks }),
        ...(proposedProjectTasks.length > 0 && { proposedProjectTasks }),
        ...(question && { question }),
        ...(consultedLinks && { consultedLinks }),
        ...(agentPrompt && { agentPrompt }),
      }];
    });
    updateSession(sessionId, (current) => ({
      ...current,
      ...(isDraft && { draft: '', draftAttachments: undefined }),
      turns: [...current.turns.filter((turn) => turn.id !== retry?.id), { id, question: text, ...(attachments && { attachments }) }],
    }));
    if (isDraft) setFeedback(sessionId, {});
    const controller = new AbortController();
    requests.current.set(sessionId, { controller, turnId: id });
    const isCurrent = () => requests.current.get(sessionId)?.controller === controller;
    const activity: string[] = [];
    let previewTimer: number | undefined;
    let previewAt = 0;
    let queuedPreview = '';
    let visiblePreview = '';
    const showPreview = () => {
      window.clearTimeout(previewTimer);
      previewTimer = undefined;
      if (!isCurrent() || queuedPreview === visiblePreview) return;
      visiblePreview = queuedPreview;
      previewAt = visiblePreview ? Date.now() : 0;
      patch({ live: visiblePreview });
    };
    try {
      const { proposals, conversationTitle: title, ...answer } = await askAssistant({ ...readAiSettings(), signal: controller.signal }, {
        text, history, projectId, categoryId, openTitle,
        ...(attachments && { attachments }),
        ...(openEntryId && { openEntryId }),
        ...(!session.title && { needsConversationTitle: true }),
        ...(session.allowSharedContent && { allowSharedContent: true }),
        onProgress: (label) => {
          const step = truncate(label, 180);
          if (!isCurrent() || !step || step === activity.at(-1)) return;
          if (activity.length === MAX_ACTIVITY_STEPS) activity.shift();
          activity.push(step);
          setProgress((current) => ({ ...current, [id]: step }));
        },
        onPartial: (text) => {
          if (!isCurrent()) return;
          queuedPreview = text;
          const delay = STREAM_PREVIEW_MS - (Date.now() - previewAt);
          // La remise à zéro passe tout de suite. Un morceau arrivé trop tôt est gardé pour le rendu suivant.
          if (!text || delay <= 0) showPreview();
          else previewTimer ??= window.setTimeout(showPreview, delay);
        },
      });
      if (isCurrent()) {
        updateSession(sessionId, (current) => ({
          ...current,
          ...(!current.title && title && { title }),
          turns: current.turns.map((turn) => turn.id === id
            ? { ...turn, live: undefined, answer: { ...answer, ...(activity.length && { activity }), proposals: proposals.map((proposal) => ({ proposal, status: 'open' })) } }
            : turn),
        }));
      }
    } catch (cause) {
      if (isCurrent()) patch(cause instanceof AiCancelled ? { stopped: true, live: undefined } : { error: (cause as Error).message || 'La demande à l’assistant a échoué.', live: undefined });
    } finally {
      window.clearTimeout(previewTimer);
      if (isCurrent()) {
        requests.current.delete(sessionId);
        clearProgress(id);
      }
    }
  };
  const stop = (sessionId: number) => {
    const running = requests.current.get(sessionId);
    if (!running) return;
    requests.current.delete(sessionId);
    running.controller.abort();
    clearProgress(running.turnId);
    onTurns(sessionId, (current) => current.map((turn) => turn.id === running.turnId ? { ...turn, stopped: true, live: undefined } : turn));
  };
  const selectConversation = (id: number) => {
    if (id === active.id && !mobileSidebar) {
      if (compact) return;
      pane(id)?.querySelector('textarea')?.focus();
      return;
    }
    focusNewPane.current = true;
    setShowSidebar(false);
    setActiveId(id);
  };
  const addConversation = () => {
    const session = newSession(++lastSessionId.current);
    setSessions((current) => [...current, session]);
    selectConversation(session.id);
  };
  const removeConversation = (sessionId: number) => {
    const index = sessions.findIndex(({ id }) => id === sessionId);
    const remaining = sessions.filter(({ id }) => id !== sessionId);
    const next = remaining[Math.min(index, remaining.length - 1)] ?? newSession(++lastSessionId.current);
    stop(sessionId);
    setAttachmentFeedback((current) => {
      const next = { ...current };
      delete next[sessionId];
      return next;
    });
    setSessions(() => remaining.length ? remaining : [next]);
    if (active.id === sessionId) selectConversation(next.id);
  };

  const patchProposal = (sessionId: number, turnId: number, index: number, next: Partial<ChatProposalItem>) => onTurns(sessionId, (current) => current.map((turn) => (turn.id === turnId && turn.answer
    ? { ...turn, answer: { ...turn.answer, proposals: turn.answer.proposals.map((item, position) => (position === index ? { ...item, ...next } : item)) } }
    : turn)));
  const proposalKey = (turnId: number, index: number) => `${turnId}:${index}`;
  const apply = (sessionId: number, turnId: number, targets: ProposalTarget[]) => {
    const queued = targets.filter(({ index }) => !pendingProposals.current.has(proposalKey(turnId, index)));
    if (!queued.length) return;
    // Réserver avant le rendu : aucun autre clic ne peut doubler une écriture qui attend son tour.
    queued.forEach(({ index }) => {
      pendingProposals.current.add(proposalKey(turnId, index));
      patchProposal(sessionId, turnId, index, { status: 'applying', error: '' });
    });
    const run = async () => {
      for (const { item, index } of queued) {
        try {
          const sources = item.proposal.sourceImages ?? [];
          const session = currentSessions.current.find(({ id }) => id === sessionId);
          const images = sources.length ? resolveChatImages(sources, session?.turns.flatMap(({ attachments }) => attachments ?? []) ?? []) : [];
          if (!item.since) {
            // Après un rechargement, une écriture déjà envoyée se reprend avec le même repère.
            const saved = patchProposal(sessionId, turnId, index, { since: new Date().toISOString() });
            if (saved && !await saved) {
              patchProposal(sessionId, turnId, index, { since: undefined });
              throw new Error('Impossible de préparer l’écriture de cette proposition. Réessaie.');
            }
          }
          const result = item.result ?? (await applyChatProposal(item.proposal, item.since ? { since: item.since } : undefined) || undefined);
          if (images.length) {
            if (!result?.entryId) throw new Error('L’entrée à laquelle joindre ces images est introuvable.');
            const saved = patchProposal(sessionId, turnId, index, { result });
            if (saved && !await saved) throw new Error('L’entrée est créée. Impossible de préparer l’ajout des images. Réessaie.');
            await attachChatImages(result.entryId, images, Boolean(item.since));
          }
          patchProposal(sessionId, turnId, index, { status: 'applied', result });
        } catch (cause) {
          patchProposal(sessionId, turnId, index, { status: 'failed', error: (cause as Error).message || 'Impossible d’appliquer cette proposition.' });
        } finally {
          pendingProposals.current.delete(proposalKey(turnId, index));
        }
      }
      // Une réponse perdue peut avoir été écrite : relire même après un échec.
      await latestOnChanged.current(queued.map(({ item }) => item.proposal));
    };
    // Les recherches restent parallèles. Les écritures validées prennent leur tour, toutes conversations confondues.
    const pending = writeQueue.current ? writeQueue.current.then(run, run) : run();
    writeQueue.current = pending;
    const release = () => { if (writeQueue.current === pending) writeQueue.current = null; };
    void pending.then(release, release);
  };

  if (!open || !historyLoaded) return null;
  const close = () => { setShowSidebar(false); onClose(); };
  const maxWidth = Math.max(CHAT_MIN_WIDTH, Math.min(CHAT_MAX_WIDTH, window.innerWidth));
  return createPortal((
    <dialog id={CHAT_PANEL_ID} className="settings-dialog ai-chat-dialog no-print" aria-label="Assistant IA" aria-modal="true"
      style={{ '--ai-chat-width': `${width}px` } as CSSProperties} ref={dialogRef} onCancel={(event) => { event.preventDefault(); close(); }}>
      {!compact && <ColumnResizer side="right" area="ai-chat" label="Redimensionner le panneau de l’assistant"
        panelId={CHAT_PANEL_ID} min={CHAT_MIN_WIDTH} max={maxWidth} value={Math.min(width, maxWidth)} onChange={setWidth} />}
      <header className="ai-chat-header">
        <div className="ai-chat-brand"><ChatMark /><h2>Assistant IA</h2></div>
        <div className="ai-chat-header-actions">
          {compact && (
            <button className="ghost" type="button" ref={sidebarToggleRef} aria-expanded={mobileSidebar} aria-controls="ai-chat-conversations" onClick={() => {
              focusNewPane.current = true;
              setShowSidebar(!mobileSidebar);
            }}><ChatIcon name="history" />{mobileSidebar ? 'Revenir au chat' : 'Conversations'}</button>
          )}
          {onSettings && <button className="ghost" type="button" aria-label="Réglages IA" title="Réglages IA" onClick={onSettings}>
            <ChatIcon name="settings" />
          </button>}
          <button className="ghost ai-chat-close" type="button" aria-label="Fermer l’assistant" title="Fermer l’assistant (Échap)" ref={closeRef} onClick={close}>
            <ChatIcon name="close" />
          </button>
        </div>
      </header>
      {historyError && <p className="ai-chat-storage-error error" role="alert">{historyError}</p>}

      <div className={'ai-chat-workspace' + (compact ? ' is-compact' : '')}>
        <nav className="ai-chat-sidebar" id="ai-chat-conversations" ref={sidebarRef} aria-label="Conversations" hidden={compact && !mobileSidebar}>
          <button className="ghost ai-chat-new" type="button" aria-label="Nouvelle conversation" onClick={addConversation}>
            <ChatIcon name="add" /> Nouvelle conversation
          </button>
          <p className="ai-chat-history-label">Conversations</p>
          <ul className="ai-chat-session-list">
            {sessions.map((session) => {
              const activity = conversationActivity(session);
              const title = conversationTitle(session);
              const name = conversationName(session.id);
              return (
                <li key={session.id}>
                  <button className="ghost ai-chat-session-button" type="button"
                    aria-current={session.id === active.id ? true : undefined}
                    aria-label={title === name ? name : `${name} · ${title}`}
                    aria-describedby={activity ? `ai-chat-session-activity-${session.id}` : undefined}
                    aria-controls={session.id === active.id ? `ai-chat-pane-${session.id}` : undefined}
                    title={title}
                    onClick={() => selectConversation(session.id)}
                  >
                    <span className="ai-chat-session-title">{title}</span>
                    {activity && <span className="ai-chat-session-activity" id={`ai-chat-session-activity-${session.id}`}><WorkingIcon />{activity}</span>}
                  </button>
                </li>
              );
            })}
          </ul>
          <p className="ai-chat-usage ai-hint">
            {localAi ? 'IA sur cet appareil · sans quota quotidien' : aiUsageLabel(aiDailyDefault(aiSettings))}
            {!localAi && lastModel && ` · Dernier modèle utilisé : ${aiModelName(lastModel)}`}
          </p>
        </nav>

        <div className="ai-chat-columns" ref={columnsRef} hidden={mobileSidebar}>
          {sessions.map((session) => (
            <ChatPane
              key={session.id}
              session={session}
              hidden={mobileSidebar || session.id !== active.id}
              starters={starters}
              onShuffleStarters={shuffleStarters}
              onFocus={() => setActiveId(session.id)}
              onSend={(choice) => void send(session.id, choice)}
              onRetry={(turn) => void send(session.id, undefined, turn)}
              progress={progress[session.turns.at(-1)?.id ?? 0]}
              onStop={() => stop(session.id)}
              onDraft={(draft) => updateSession(session.id, (current) => ({ ...current, draft }))}
              attachmentFeedback={attachmentFeedback[session.id]}
              onFiles={(files) => void attachFiles(session.id, files)}
              onLink={(value) => attachLink(session.id, value)}
              onForget={(id) => updateSession(session.id, (current) => ({
                ...current, draftAttachments: current.draftAttachments?.filter((attachment) => attachment.id !== id),
              }))}
              onAllowShared={(allowSharedContent) => updateSession(session.id, (current) => ({ ...current, allowSharedContent }))}
              onApply={(turnId, targets) => apply(session.id, turnId, targets)}
              onIgnore={(turnId, index) => {
                if (!pendingProposals.current.has(proposalKey(turnId, index))) patchProposal(session.id, turnId, index, { status: 'ignored' });
              }}
              onRemove={() => removeConversation(session.id)}
              canRemove={!isApplying(session) && (sessions.length > 1 || hasContent(session))}
              compact={compact}
              navigation={navigation}
            />
          ))}
        </div>
      </div>
      <p className="ai-chat-announcement" aria-live="polite">{inProgress > 0 && `${inProgress} conversation${inProgress > 1 ? 's' : ''} en cours`}</p>
    </dialog>
  ), document.body);
}

function WorkingIcon() {
  return <span className="ai-chat-working-icon" aria-hidden="true" />;
}

function nearLastMessage(log: HTMLElement) {
  return log.scrollHeight - log.clientHeight - log.scrollTop <= 48;
}

function ChatReply({ reply }: { reply: string }) {
  const html = useMemo(() => renderChatReply(reply), [reply]);
  return <div className="ai-chat-reply prose" dangerouslySetInnerHTML={{ __html: html }} />;
}

function copyFromClick(text: string): boolean {
  // Electron refuse l’API asynchrone. Le clic peut écrire via l’événement copy natif.
  const onCopy = (event: ClipboardEvent) => {
    if (!event.clipboardData) return;
    event.clipboardData.setData('text/plain', text);
    event.preventDefault();
  };
  document.addEventListener('copy', onCopy);
  try {
    return document.execCommand('copy');
  } catch {
    return false;
  } finally {
    document.removeEventListener('copy', onCopy);
  }
}

const COPY_CHAT_LABELS = {
  reply: { label: 'Copier la réponse', caption: 'Copier', success: 'Réponse copiée', failure: 'Impossible de copier la réponse' },
  prompt: { label: 'Copier le prompt', caption: 'Copier le prompt', success: 'Prompt copié', failure: 'Impossible de copier le prompt' },
};

function CopyChatText({ text, kind }: { text: string; kind: keyof typeof COPY_CHAT_LABELS }) {
  const { label, caption, success, failure } = COPY_CHAT_LABELS[kind];
  const [feedback, setFeedback] = useState('');
  const timer = useRef<number>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const copy = async () => {
    let copied = false;
    try {
      await navigator.clipboard.writeText(text);
      copied = true;
    } catch {
      copied = copyFromClick(text);
    }
    setFeedback(copied ? success : failure);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setFeedback(''), 2500);
  };
  return <button className="ghost" type="button" aria-label={feedback || label} title={feedback || label} onClick={() => void copy()}>
    <ChatIcon name={feedback === success ? 'check' : 'copy'} />
    <span aria-live="polite">{feedback || caption}</span>
  </button>;
}

function ChatPane({
  session, hidden, starters, onShuffleStarters, onFocus, onSend, onRetry, progress, onStop, onDraft, attachmentFeedback, onFiles, onLink, onForget,
  onAllowShared, onApply, onIgnore, onRemove, canRemove, compact, navigation,
}: {
  session: ChatSession;
  hidden: boolean;
  starters: { round: number; items: ChatStarter[] };
  onShuffleStarters: () => void;
  onFocus: () => void;
  onSend: (choice?: string) => void;
  onRetry: (turn: ChatTurn) => void;
  progress?: string;
  onStop: () => void;
  onDraft: (text: string) => void;
  attachmentFeedback?: AttachmentFeedback;
  onFiles: (files: File[]) => void;
  onLink: (value: string) => boolean;
  onForget: (id: string) => void;
  onAllowShared: (allowed: boolean) => void;
  onApply: (turnId: number, targets: ProposalTarget[]) => void;
  onIgnore: (turnId: number, index: number) => void;
  onRemove: () => void;
  canRemove: boolean;
  compact: boolean;
  navigation: ChatNavigation;
}) {
  const logRef = useRef<HTMLDivElement>(null);
  const lastAnswerRef = useRef<HTMLDivElement>(null);
  const lastSeen = useRef<{ id: number; busy: boolean; live: boolean }>(undefined);
  const following = useRef(true);
  const fieldRef = useRef<HTMLTextAreaElement>(null);
  const filesRef = useRef<HTMLInputElement>(null);
  const [showJump, setShowJump] = useState(false);
  const [showLink, setShowLink] = useState(false);
  const [link, setLink] = useState('');
  const { id, turns, draft, draftAttachments, allowSharedContent } = session;
  const lastTurn = turns.at(-1);
  const lastTurnId = lastTurn?.id;
  const liveReply = lastTurn?.live;
  const linkFieldId = `ai-chat-link-${id}`;
  const busy = isRunning(session);
  const activity = conversationActivity(session);
  const focusField = () => { if (!compact && !hidden) fieldRef.current?.focus(); };
  const reading = Boolean(attachmentFeedback?.reading);
  const canSend = !busy && !reading && Boolean(draft.trim() || draftAttachments?.length);
  const addLink = () => {
    if (!onLink(link)) return;
    setShowLink(false);
    setLink('');
    focusField();
  };
  const submit = () => {
    if (canSend) onSend();
  };
  useLayoutEffect(() => {
    const log = logRef.current;
    if (hidden || !log || lastTurnId === undefined) return;
    const previous = lastSeen.current;
    if (previous?.id !== lastTurnId || (previous.busy && following.current)) {
      const answer = lastAnswerRef.current;
      const end = log.scrollHeight - log.clientHeight;
      // Pour une réponse plus haute que le fil, conserver son début à l’écran.
      const start = answer && !busy && !previous?.live
        ? log.scrollTop + answer.getBoundingClientRect().top - log.getBoundingClientRect().top - 16
        : end;
      log.scrollTop = Math.min(start, end);
      following.current = nearLastMessage(log);
    }
    setShowJump(!nearLastMessage(log));
    lastSeen.current = { id: lastTurnId, busy, live: Boolean(liveReply) };
  }, [lastTurnId, busy, progress, liveReply, hidden]);
  useEffect(() => {
    const log = logRef.current;
    if (hidden || !log?.firstElementChild || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => setShowJump(!nearLastMessage(log)));
    observer.observe(log);
    observer.observe(log.firstElementChild);
    return () => observer.disconnect();
  }, [hidden]);
  const jumpToEnd = () => {
    const log = logRef.current;
    if (!log) return;
    log.scrollTop = log.scrollHeight;
    log.focus({ preventScroll: true });
    following.current = true;
    setShowJump(false);
  };

  return (
    <section className="ai-chat-pane" id={`ai-chat-pane-${id}`} data-conversation={id} hidden={hidden} aria-label={conversationName(id)} onFocusCapture={onFocus}
      onDragOver={(event) => {
        if (!event.dataTransfer.types.includes('Files')) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = reading ? 'none' : 'copy';
      }}
      onDrop={(event) => {
        const files = Array.from(event.dataTransfer.files);
        if (!files.length) return;
        event.preventDefault();
        onFocus();
        onFiles(files);
      }}>
      <header className="ai-chat-pane-header">
        <div className="ai-chat-pane-heading">
          <h3 title={conversationTitle(session)}>{conversationTitle(session)}</h3>
          <span className="ai-chat-pane-activity" aria-live="polite">{activity && <><WorkingIcon />{activity}</>}</span>
        </div>
        <button className="ghost ai-chat-remove" type="button" aria-label="Effacer la conversation" disabled={!canRemove} onClick={onRemove}>Effacer</button>
      </header>
      <div className="ai-chat-log-frame">
        <div className="ai-chat-log" role="log" aria-label="Conversation avec l’assistant" aria-busy={busy} tabIndex={0} ref={logRef}
          onScroll={(event) => {
            following.current = nearLastMessage(event.currentTarget);
            setShowJump(!following.current);
          }}>
          <div className="ai-chat-log-content">
            {turns.length === 0 && (
              <div className="ai-chat-empty">
                <ChatMark welcome />
                <h4 className="ai-chat-empty-title">Par où commencer ?</h4>
                <button className="ghost ai-chat-project-ideas" type="button" disabled={reading}
                  onClick={() => { focusField(); onSend(PROJECT_TASK_IDEAS_PROMPT); }}>
                  <span className="ai-chat-starter-icon"><ChatIcon name="sparkle" /></span>
                  <span><strong>Proposer des tâches</strong><small>À partir des résumés de tes projets, tâches et notes. Rien n’est écrit sans ton clic.</small></span>
                  <ChatIcon name="next" />
                </button>
                {/* La clé rejoue l’entrée animée des cartes à chaque tirage. */}
                <ul className="ai-chat-suggestions" aria-label="Demandes suggérées" key={starters.round}>
                  {starters.items.map(({ prompt, icon }, index) => (
                    <li key={prompt} style={{ '--i': index } as CSSProperties}>
                      <button className="ghost" type="button" disabled={busy || reading} onClick={() => { focusField(); onSend(prompt); }}>
                        <span className="ai-chat-starter-icon"><ChatIcon name={icon} /></span>
                        <span className="ai-chat-starter-title">{prompt}</span>
                        <span className="ai-chat-starter-arrow"><ChatIcon name="next" /></span>
                      </button>
                    </li>
                  ))}
                </ul>
                <button className="ghost ai-chat-shuffle" type="button" aria-label="Proposer d’autres demandes" title="Proposer d’autres demandes" onClick={onShuffleStarters}>
                  <ChatIcon name="refresh" /><span>Autres idées</span>
                </button>
              </div>
            )}
            {turns.map((turn) => {
              const { answer } = turn;
              const latest = turn === lastTurn;
              const reply = answer?.reply !== answer?.question?.text ? answer?.reply : undefined;
              const projectIdeas = isProjectTaskIdeasRequest(turn.question);
              const localFallback = Boolean(answer && !answer.usedAi && answer.notice);
              const targets = (answer?.proposals ?? []).map((item, index) => ({ item, index })).filter(({ item }) => item.status === 'open' || item.status === 'failed');
              // Une action appliquée doit rester visible : on ne régénère que ce qui n’a rien écrit.
              const canRegenerate = latest && !busy && !reading && !answer?.proposals.some(({ status, result }) => status === 'applied' || status === 'applying' || result);
              return (
                <div className={'ai-chat-turn' + (latest ? ' is-latest' : '')} key={turn.id}>
                  <div className="ai-chat-user" role="group" aria-label="Ton message">
                    {turn.question && <p className="ai-chat-bubble is-user">{turn.question}</p>}
                    {turn.attachments?.length ? <ChatAttachments attachments={turn.attachments} unreadIds={answer?.unreadAttachmentIds} /> : null}
                  </div>
                  <div className="ai-chat-answer" ref={latest ? lastAnswerRef : undefined}>
                    <div className="ai-chat-answer-header"><ChatMark /><span>Assistant</span></div>
                    {latest && busy && !answer && <>
                      <div className={'ai-chat-working' + (turn.live ? ' is-writing' : '')} role="status">
                        <span className="ai-chat-dots" aria-hidden="true"><i /><i /><i /></span>
                        <span className="ai-chat-working-label" key={turn.live ? 'writing' : progress}>{turn.live ? 'Rédaction de la réponse…' : progress ?? 'L’assistant cherche et prépare sa réponse…'}</span>
                      </div>
                      {turn.live && <div className="ai-chat-live" aria-hidden="true" inert>
                        <ChatReply reply={turn.live} />
                      </div>}
                    </>}
                    {(turn.error || turn.stopped) && (
                      <div className="ai-chat-error">
                        {turn.error ? <p className="error" role="alert">{turn.error}</p> : <p className="ai-hint">Demande arrêtée.</p>}
                        {latest && !busy && (
                          <button className="ghost" type="button" disabled={reading} onClick={() => { focusField(); onRetry(turn); }}>Réessayer la demande</button>
                        )}
                      </div>
                    )}
                    {answer && <>
                      {reply && <ChatReply reply={reply} />}
                      {answer.agentPrompt && <div className="ai-chat-agent-prompt">
                        <details className="ai-chat-review">
                          <summary>Prompt pour ton agent</summary>
                          <pre tabIndex={0}>{answer.agentPrompt}</pre>
                        </details>
                        <div className="ai-chat-reply-actions">
                          <CopyChatText text={answer.agentPrompt} kind="prompt" />
                        </div>
                      </div>}
                      {answer.notice && <p className="notice" role={localFallback ? 'status' : undefined}>{answer.notice}</p>}
                      {answer.question && <ChatQuestionCard question={answer.question}
                        onReply={latest && !busy && !reading ? (choice) => {
                          focusField();
                          onSend(choice);
                        } : undefined}
                        onFreeReply={() => fieldRef.current?.focus()}
                      />}
                      {answer.review && answer.review.length > 0 && <ChatReview findings={answer.review} navigation={navigation} />}
                      <ChatResults answer={answer} navigation={navigation} />
                      {answer.proposals.length > 0 && <div className="ai-chat-proposal-group">
                        <h4>Actions proposées</h4>
                        <ul className="ai-action-list ai-chat-proposals">
                          {answer.proposals.map((item, index) => (
                            <ChatProposalRow key={index} item={item} navigation={navigation}
                              onApply={() => { focusField(); onApply(turn.id, [{ item, index }]); }}
                              onIgnore={() => { focusField(); onIgnore(turn.id, index); }}
                            />
                          ))}
                        </ul>
                        {targets.length >= 2 && <button className="task-primary ai-chat-apply-all" type="button" onClick={() => { focusField(); onApply(turn.id, targets); }}>Tout appliquer ({targets.length})</button>}
                      </div>}
                      {(reply || canRegenerate || Boolean(answer.activity?.length)) && <div className="ai-chat-reply-actions">
                        {reply && <CopyChatText text={reply} kind="reply" />}
                        {canRegenerate && !(projectIdeas && answer.usedAi) && <button className="ghost" type="button" aria-label={localFallback ? 'Réessayer la demande' : 'Régénérer la réponse'}
                          onClick={() => { focusField(); onRetry(turn); }}>
                          <ChatIcon name="refresh" /><span>{localFallback ? 'Réessayer la demande' : 'Régénérer'}</span>
                        </button>}
                        {latest && projectIdeas && answer.usedAi && !busy && !reading && <button className="ghost" type="button"
                          onClick={() => { focusField(); onSend(MORE_PROJECT_TASK_IDEAS_PROMPT); }}>
                          <ChatIcon name="refresh" /><span>Autres propositions de tâches</span>
                        </button>}
                        {Boolean(answer.activity?.length) && (
                          <details className="ai-chat-activity">
                            <summary>Étapes de l’assistant</summary>
                            <ol>{answer.activity?.map((step, index) => <li key={index}>{step}</li>)}</ol>
                          </details>
                        )}
                      </div>}
                      {latest && !busy && !reading && Boolean(answer.suggestions?.length) && (
                        <ul className="ai-chat-suggestions is-followups" aria-label="Suites suggérées">
                          {answer.suggestions?.map((suggestion, index) => (
                            <li key={suggestion} style={{ '--i': index } as CSSProperties}>
                              <button className="ghost" type="button" onClick={() => { focusField(); onSend(suggestion); }}>{suggestion}<ChatIcon name="next" /></button>
                            </li>
                          ))}
                        </ul>
                      )}
                    </>}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
        {lastTurn && showJump && <button className="ghost ai-chat-jump" type="button" aria-label="Aller au dernier message" title="Aller au dernier message" onClick={jumpToEnd}>
          <ChatIcon name="down" />
        </button>}
      </div>
      <footer className="ai-chat-footer">
        <form className="ai-chat-composer" onSubmit={(event) => { event.preventDefault(); submit(); }}>
          <textarea
            ref={fieldRef}
            aria-label="Message pour l’assistant"
            placeholder={lastTurn?.answer?.question ? 'Écris ta réponse…' : 'Écris un message…'}
            rows={1}
            maxLength={MAX_CHAT_MESSAGE}
            enterKeyHint="send"
            value={draft}
            onChange={(event) => onDraft(event.target.value)}
            onPaste={(event) => {
              const files = Array.from(event.clipboardData.files);
              if (!files.length || reading) return;
              if (!event.clipboardData.getData('text/plain')) event.preventDefault();
              onFiles(files);
            }}
            onKeyDown={(event) => {
              if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) return;
              event.preventDefault();
              submit();
            }}
          />
          {draftAttachments?.length ? <ChatAttachments attachments={draftAttachments} onForget={onForget} /> : null}
          {showLink && <div className="ai-chat-link" id={linkFieldId}>
            <input aria-label="Adresse du lien" inputMode="url" placeholder="https://…" value={link} autoFocus
              onChange={(event) => setLink(event.target.value)}
              onKeyDown={(event) => {
                if (event.key !== 'Enter' || event.nativeEvent.isComposing) return;
                event.preventDefault();
                if (link.trim() && !reading) addLink();
              }}
            />
            <button className="ghost" type="button" disabled={!link.trim() || reading} onClick={addLink}>Ajouter le lien</button>
          </div>}
          {reading && <p className="ai-hint ai-chat-attachment-feedback" role="status">Préparation des fichiers…</p>}
          {attachmentFeedback?.error && <p className="error ai-chat-attachment-feedback" role="alert">{attachmentFeedback.error}</p>}
          <div className="ai-chat-composer-actions">
            <input type="file" hidden multiple ref={filesRef} aria-label="Fichiers à joindre"
              onChange={(event) => {
                onFiles(Array.from(event.target.files ?? []));
                event.target.value = '';
              }}
            />
            <div className="ai-chat-composer-tools">
              <button className="ghost" type="button" aria-label="Joindre des fichiers" disabled={reading}
                title="Joindre des fichiers Word, Excel, PDF, images, texte ou code" onClick={() => filesRef.current?.click()}>
                <ChatIcon name="attach" /><span>Fichiers</span>
              </button>
              <button className="ghost" type="button" aria-label="Joindre un lien" aria-expanded={showLink}
                aria-controls={showLink ? linkFieldId : undefined} onClick={() => setShowLink(!showLink)}>
                <ChatIcon name="link" /><span>Lien</span>
              </button>
            </div>
            <div className="ai-chat-composer-submit">
              {busy
                ? <button className="ghost ai-chat-stop" type="button" aria-label="Arrêter la demande IA" onClick={() => { onStop(); focusField(); }}>
                  <ChatIcon name="stop" /><span>Arrêter</span>
                </button>
                : <button className="task-primary ai-chat-send" type="submit" aria-label="Envoyer" title="Envoyer" disabled={!canSend}>
                  <span>Envoyer</span><ChatIcon name="send" />
                </button>}
            </div>
          </div>
        </form>
        <div className="ai-chat-composer-meta">
          <details className="overview-ai-scope ai-chat-data">
            <summary>Données envoyées au service IA</summary>
            <p>Les demandes suggérées sont tirées sur cet appareil : elles n’envoient rien au service IA.</p>
            <p>Le service IA reçoit ta demande, les derniers échanges, ton profil, les repères du projet affiché, les résumés et l’activité récente des projets concernés, le nom des projets et catégories, les tâches pertinentes, le titre de la note ouverte et le début des notes utiles. Si un projet concerné est relié à un dépôt GitHub, l’application desktop (via `gh` sur cet ordinateur) lui joint aussi la description, l’arborescence racine, les branches et un extrait du README du dépôt, les pull requests, tickets, commits, Actions ou versions quand ta demande les nomme, plus le contenu des fichiers ou la liste des dossiers que tu nommes (par exemple `web/src/foo.ts` ou `web/src/`) ; la PWA garde « GitHub non disponible ». Il peut lire le texte de notes et procédures locales dans une limite de taille. Pour un document Google, il reçoit le titre et la date seuls. Une recherche dans le dossier partagé lui transmet les chemins trouvés.</p>
            <p>Les pièces jointes sont utilisées à l’envoi et peuvent resservir dans cette conversation. WorkLogs extrait le texte des fichiers Word, Excel et texte. Avec le service gratuit, le Worker WorkLogs hébergé chez Cloudflare convertit les PDF en texte. Le modèle reçoit seulement l’extrait du PDF. Les images peuvent être envoyées telles quelles. Pour une pièce marquée « Non lu », le modèle ne reçoit que son nom et son type. Les liens GitHub peuvent être lus avec la connexion GitHub locale. Seul l’extrait lu est transmis au service IA.</p>
            <label className="ai-chat-content-setting">
              <input type="checkbox" checked={allowSharedContent} onChange={(event) => onAllowShared(event.target.checked)} />
              Autoriser l’envoi d’extraits des fichiers partagés dans cette conversation
            </label>
            <p>Ce réglage s’applique à l’envoi des prochains messages. L’historique et les brouillons sont enregistrés sur cet appareil.</p>
          </details>
          <span className="ai-chat-shortcut"><kbd>Maj</kbd> + <kbd>Entrée</kbd> pour un saut de ligne</span>
        </div>
      </footer>
    </section>
  );
}

function ChatAttachments({ attachments, unreadIds, onForget }: { attachments: ChatAttachment[]; unreadIds?: string[]; onForget?: (id: string) => void }) {
  return <ul className={`ai-chat-attachments${onForget ? '' : ' is-sent'}`} aria-label={onForget ? 'Pièces jointes du brouillon' : 'Pièces jointes envoyées'}>
    {attachments.map((attachment) => <li key={attachment.id} title={attachment.name}>
      <span>{attachment.name}</span>
      {(attachment.kind === 'file' || unreadIds?.includes(attachment.id)) && <small title="Le fichier reste dans la conversation ; l’assistant ne peut pas lire son contenu.">Non lu</small>}
      {'truncated' in attachment && attachment.truncated && <small>Extrait</small>}
      {onForget && <button type="button" className="ghost" aria-label={`Retirer ${attachment.name}`} onClick={() => onForget(attachment.id)}>×</button>}
    </li>)}
  </ul>;
}

function ChatQuestionCard({ question, onReply, onFreeReply }: { question: ChatQuestion; onReply?: (options: string) => void; onFreeReply: () => void }) {
  const [selected, setSelected] = useState<string[]>([]);
  if (!onReply) {
    if (!question.options.length) return <p className="ai-chat-bubble ai-chat-question">{question.text}</p>;
    return <div className="ai-chat-bubble ai-chat-question">
      <p>{question.text}</p>
      <ul>{question.options.map((option) => <li key={option}>{option}</li>)}</ul>
    </div>;
  }
  return <fieldset className="ai-chat-question ai-chat-poll">
    <legend>{question.text}</legend>
    <div className="ai-chat-poll-options">
      {question.options.map((option) => question.multiple
        ? <label key={option}>
          <input type="checkbox" checked={selected.includes(option)} onChange={(event) => {
            setSelected(event.target.checked ? [...selected, option] : selected.filter((value) => value !== option));
          }} />
          {option}
        </label>
        : <button className="ghost" type="button" key={option} onClick={() => onReply(option)}>{option}</button>)}
    </div>
    {question.multiple && <button className="task-primary" type="button" disabled={!selected.length}
      onClick={() => onReply(question.options.filter((option) => selected.includes(option)).join('\n'))}>Répondre avec ces choix</button>}
    <button className="ghost" type="button" onClick={onFreeReply}>Répondre librement</button>
  </fieldset>;
}

function ChatReviewSourceCard({ source, quote, navigation }: {
  source: ChatReviewSource; quote: string; navigation: ChatNavigation;
}) {
  const title = source.item.title;
  const kind = source.kind === 'task' ? 'tâche' : source.item.kind === 'procedure' ? 'procédure' : 'note';
  const date = source.kind === 'task' ? source.item.created_at?.slice(0, 10) : source.item.entry_date;
  return <div className="ai-chat-review-source">
    <button className="ghost" type="button" aria-label={`Ouvrir : ${kind} ${title}`}
      onClick={() => source.kind === 'task' ? navigation.onTask(source.item) : navigation.onDocument(source.item.id)}>
      <small>{kind}{date && ` · ${date}`}</small><span>{title}</span>
    </button>
    <blockquote>{quote}</blockquote>
  </div>;
}

function ChatReview({ findings, navigation }: { findings: ChatReviewFinding[]; navigation: ChatNavigation }) {
  return <section className="ai-chat-results ai-chat-comparisons" aria-label="Rapprochements à vérifier">
    <h4>Rapprochements à vérifier ({findings.length})</h4>
    <p className="ai-hint">Ces constats sont des suggestions. Rien n’a été modifié.</p>
    <ul className="ai-action-list">
      {findings.map((item, index) => <li className="ai-action-row" key={index}>
        <strong className="ai-chat-comparison-kind">{CHAT_REVIEW_LABELS[item.kind]}</strong>
        <div className="ai-chat-review-sources">
          <ChatReviewSourceCard source={item.older} quote={item.olderQuote} navigation={navigation} />
          <ChatReviewSourceCard source={item.newer} quote={item.newerQuote} navigation={navigation} />
        </div>
        <p>{item.evidence}</p>
        <p><strong>À vérifier : </strong>{item.recommendation}</p>
      </li>)}
    </ul>
  </section>;
}

function ChatResults({ answer, navigation }: { answer: NonNullable<ChatTurn['answer']>; navigation: ChatNavigation }) {
  if (!answer.tasks.length && !answer.documents.length && !answer.sharedDocuments?.length) return null;
  return (
    <div className="ai-chat-results">
      <h4>Éléments à ouvrir</h4>
      <ul className="ai-chat-found">
        {answer.tasks.map((task) => (
          <li key={task.id}>
            <button className="ghost" type="button" aria-label={`Ouvrir la tâche ${task.title}`} onClick={() => navigation.onTask(task)}>
              <span>{task.title}</span><small>{COLUMNS.find(({ id }) => id === task.status)?.label}</small>
            </button>
          </li>
        ))}
        {answer.documents.map((document) => {
          const kind = document.google_document_id || document.google_tab_id ? 'Document Google' : document.kind === 'procedure' ? 'Procédure' : 'Note';
          const status = document.status === 'done' ? 'Terminée' : document.status === 'doing' ? 'En cours' : undefined;
          return (
            <li key={document.id}>
              <button className="ghost" type="button" aria-label={`Ouvrir le document ${document.title}`} onClick={() => navigation.onDocument(document.id)}>
                <span>{document.title}</span><small>{status ? `${kind} · ${status}` : kind}</small>
              </button>
            </li>
          );
        })}
        {answer.sharedDocuments?.map(({ path, title }) => (
          <li key={path}>
            <button className="ghost" type="button" aria-label={`Ouvrir le fichier partagé ${path}`} onClick={() => navigation.onSharedDocument(path)}>
              <span>{title}</span><small>Partage</small>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

function ChatProposalRow({ item, navigation, onApply, onIgnore }: {
  item: ChatProposalItem;
  navigation: ChatNavigation;
  onApply: () => void;
  onIgnore: () => void;
}) {
  const { proposal, result } = item;
  const { label, sourceImages } = proposal;
  const body = proposal.kind === 'update_entry' ? proposal.preview ?? proposal.changes.content_md : 'content_md' in proposal ? proposal.content_md : undefined;
  const taskTitle = proposal.kind === 'update_task' ? proposal.changes.title ?? proposal.title
    : proposal.kind === 'create_task_note' || proposal.kind === 'link_task_document' ? proposal.taskTitle : proposal.title;
  const retry = item.status === 'failed';
  const applyLabel = retry ? 'Réessayer' : proposal.kind === 'link_task_document' ? 'Lier les éléments' : 'Appliquer';
  const taskId = result?.taskId;
  // Une tâche créée s’ouvre par sa carte : sa note liée n’est pas proposée séparément.
  const entryId = proposal.kind === 'create_task' ? undefined : result?.entryId;
  const sharedPath = result?.sharedPath;
  return (
    <li className={'ai-action-row' + (item.status === 'ignored' ? ' is-ignored' : '')}>
      <p className="ai-chat-proposal">{label}</p>
      {proposal.kind === 'update_entry' && proposal.warning && <p className="ai-hint ai-chat-warning">{proposal.warning}</p>}
      {body !== undefined && <details className="ai-chat-review">
        <summary>Relire le texte proposé</summary>
        <pre>{body || 'Texte vide'}</pre>
      </details>}
      {sourceImages?.length ? <ul className="ai-chat-attachments" aria-label="Images de la proposition">
        {sourceImages.map(({ id, name }) => <li key={id} title={name}><span>{name}</span></li>)}
      </ul> : null}
      {proposal.kind === 'link_task_document' && (item.status === 'open' || retry) && <>
        <p className="ai-hint">Relie les éléments existants, sans créer de tâche ni recopier de note. Si la tâche est terminée, WorkLogs archive ses notes liées.</p>
        <div className="ai-chat-open-results">
          {navigation.onAppliedTask && <button className="ghost" type="button" onClick={() => navigation.onAppliedTask?.(proposal.taskId, proposal.taskTitle)}>Voir la tâche</button>}
          <button className="ghost" type="button" onClick={() => navigation.onDocument(proposal.entryId)}>Voir le document</button>
        </div>
      </>}
      {item.status === 'applying' && <p className="ai-hint" role="status">{proposal.kind === 'link_task_document' ? 'Enregistrement du lien…' : 'En cours…'}</p>}
      {item.status === 'applied' && (
        <p className="task-message" role="status">{proposal.kind === 'link_task_document' ? '✓ Lien enregistré' : '✓ Appliqué'}</p>
      )}
      {(item.status === 'applied' || retry) && (taskId || entryId || sharedPath) && (
        <div className="ai-chat-open-results">
          {taskId && navigation.onAppliedTask && <button className="ghost" type="button" onClick={() => navigation.onAppliedTask?.(taskId, taskTitle)}>Ouvrir la tâche</button>}
          {entryId && <button className="ghost" type="button" onClick={() => navigation.onDocument(entryId)}>{proposal.kind === 'create_procedure' || proposal.kind === 'update_entry' ? 'Ouvrir le document' : 'Ouvrir la note'}</button>}
          {sharedPath && <button className="ghost" type="button" onClick={() => navigation.onSharedDocument(sharedPath)}>Ouvrir le fichier partagé</button>}
        </div>
      )}
      {item.status === 'ignored' && <p className="ai-hint">Ignorée</p>}
      {retry && <p className="error" role="alert">{item.error}</p>}
      {(item.status === 'open' || retry) && (
        <div className="task-creator-actions">
          <button className={retry ? 'ghost' : 'task-primary'} type="button" aria-label={`${applyLabel} : ${label}`} onClick={onApply}>{applyLabel}</button>
          {!result && <button className="ghost" type="button" aria-label={`Ignorer : ${label}`} onClick={onIgnore}>Ignorer</button>}
        </div>
      )}
    </li>
  );
}
