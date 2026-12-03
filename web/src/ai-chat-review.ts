import type { EntrySummary, Task } from './lib';

export const CHAT_REVIEW_LIMIT = 6;
export const CHAT_REVIEW_LABELS = {
  duplicate: 'Doublon probable',
  supersedes: 'Remplacement probable',
  partial: 'Validation partielle',
  obsolete: 'Élément possiblement obsolète',
} as const;

export type ChatReviewKind = keyof typeof CHAT_REVIEW_LABELS;
export type ChatReviewSource = { kind: 'task'; item: Task } | { kind: 'document'; item: EntrySummary };
export interface ChatReviewFinding {
  kind: ChatReviewKind;
  older: ChatReviewSource;
  newer: ChatReviewSource;
  evidence: string;
  olderQuote: string;
  newerQuote: string;
  recommendation: string;
}

export const CHAT_REVIEW_PROMPT = `Pour une demande de tri, de nettoyage ou de comparaison, recherche les éléments précis puis lis leurs contenus avec « read_entries » ; pour une tâche, lis sa note principale si elle existe. Une note et la tâche dont elle est la note principale ne constituent pas un doublon. Une date, un titre semblable ou un statut ne prouvent ni remplacement ni réalisation.
Compare le périmètre, le résultat et les étapes des tâches, notes ou procédures consultées. « duplicate » : même travail sans différence utile ; « supersedes » : un élément plus récent reprend explicitement l’intégralité de l’ancien ; « partial » : un résultat ou une étape est confirmé, mais le reste demeure ouvert ; « obsolete » : une décision ou procédure plus récente rend l’ancienne inadaptée, explique pourquoi.
Signale au plus ${CHAT_REVIEW_LIMIT} constats étayés dans « review » : [{"kind":"duplicate|supersedes|partial|obsolete","older":"T1 ou D1","newer":"T2 ou D2","older_quote":"courte citation exacte du contenu ancien","newer_quote":"courte citation exacte du contenu récent","evidence":"passage, action ou résultat précis constaté ; indique aussi ce qui reste ouvert en cas de validation partielle","recommendation":"suggestion courte et prudente, sans dire que c’est fait"}]. Utilise les références du catalogue uniquement dans les champs older/newer, jamais dans le texte. Les deux citations doivent être des extraits exacts des contenus lus, pas des titres ou des reformulations. Une case non cochée reste ouverte sauf preuve explicite dans le contenu récent. Une correspondance incertaine sans preuve ne devient pas un constat ; précise dans « reply » ce qu’il faudrait encore lire ou vérifier. Ne marque rien comme terminé, n’archive, ne supprime et ne modifie rien sur une demande de nettoyage ou de diagnostic ; laisse l’utilisateur décider après lecture.`;

function readSource(reference: unknown, tasks: readonly Task[], documents: readonly EntrySummary[]): ChatReviewSource | undefined {
  if (typeof reference !== 'string') return;
  const match = /^([TD])([1-9]\d{0,3})$/.exec(reference.trim());
  if (!match) return;
  const index = Number(match[2]) - 1;
  if (match[1] === 'T') {
    const item = tasks[index];
    return item?.id ? { kind: 'task', item } : undefined;
  }
  const item = documents[index];
  return item?.id ? { kind: 'document', item } : undefined;
}

function sourceKey(source: ChatReviewSource): string {
  if (source.kind === 'task') return source.item.entry_id ? `entry:${source.item.entry_id}` : `task:${source.item.id}`;
  if (source.item.task?.id && !source.item.task.entry_id) return `task:${source.item.task.id}`;
  return `entry:${source.item.id}`;
}

function readQuote(value: unknown): string {
  if (typeof value !== 'string') return '';
  const quote = value.trim();
  return quote.length >= 8 && quote.length <= 240 ? quote : '';
}

function compactText(value: unknown, limit: number): string {
  if (typeof value !== 'string') return '';
  const text = value.replace(/\s+/g, ' ').trim();
  return text.length <= limit ? text : `${text.slice(0, limit - 1).trimEnd()}…`;
}

/** Resolves only real catalogue entries; a model's explanation is a finding to review, not a confirmed change. */
export function readChatReview(value: unknown, tasks: readonly Task[], documents: readonly EntrySummary[]): ChatReviewFinding[] {
  if (!Array.isArray(value)) return [];
  const findings: ChatReviewFinding[] = [];
  const seen = new Set<string>();
  for (const raw of value.slice(0, CHAT_REVIEW_LIMIT * 4)) {
    if (!raw || typeof raw !== 'object') continue;
    const { kind, older: olderRef, newer: newerRef, older_quote: olderText, newer_quote: newerText, evidence: rawEvidence, recommendation: rawRecommendation } = raw as Record<string, unknown>;
    if (typeof kind !== 'string' || !Object.hasOwn(CHAT_REVIEW_LABELS, kind)) continue;
    const older = readSource(olderRef, tasks, documents);
    const newer = readSource(newerRef, tasks, documents);
    if (!older || !newer) continue;
    const sides = [sourceKey(older), sourceKey(newer)].sort();
    const key = JSON.stringify(sides);
    if (sides[0] === sides[1] || seen.has(key)) continue;
    const evidence = compactText(rawEvidence, 500);
    const recommendation = compactText(rawRecommendation, 240);
    const olderQuote = readQuote(olderText);
    const newerQuote = readQuote(newerText);
    if (!evidence || !recommendation || !olderQuote || !newerQuote) continue;
    findings.push({ kind: kind as ChatReviewKind, older, newer, olderQuote, newerQuote, evidence, recommendation });
    seen.add(key);
    if (findings.length >= CHAT_REVIEW_LIMIT) break;
  }
  return findings;
}
