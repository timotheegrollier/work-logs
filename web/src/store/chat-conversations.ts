import type { ChatAnswer, ChatAppliedResult, ChatProposal } from '../ai-chat';
import type { ChatAttachment } from '../ai-chat-attachments';
import { createIndexedDbDatabase } from './storage';

export interface ChatProposalItem {
  proposal: ChatProposal;
  status: 'open' | 'applying' | 'applied' | 'ignored' | 'failed';
  error?: string;
  result?: ChatAppliedResult;
  /** Horodatage du premier essai : un réessai ne recrée pas ce qui a abouti sans réponse. */
  since?: string;
}

export interface ChatTurn {
  id: number;
  question: string;
  attachments?: ChatAttachment[];
  answer?: Omit<ChatAnswer, 'proposals' | 'conversationTitle'> & { proposals: ChatProposalItem[] };
  /** Aperçu du flux en cours ; effacé dès que la réponse complète arrive. */
  live?: string;
  error?: string;
  stopped?: boolean;
}

export interface ChatSession {
  id: number;
  storageId: string;
  createdAt: number;
  title?: string;
  draft: string;
  draftAttachments?: ChatAttachment[];
  turns: ChatTurn[];
  allowSharedContent: boolean;
}

type SavedSession = Omit<ChatSession, 'id'>;
const table = 'conversations';
// Le profil WorkLogs conserve le chat indépendamment du journal et de ses sauvegardes.
const database = createIndexedDbDatabase({ name: 'worklogs-assistant', version: 1, stores: { [table]: 'storageId' } });

function restoreTurn(turn: ChatTurn): ChatTurn {
  // Un aperçu de flux n’a de sens que pendant la requête : une session rouverte ne le rejoue pas.
  const { live: _live, ...saved } = turn;
  if (!saved.answer) return saved.error || saved.stopped ? saved : { ...saved, stopped: true };
  const proposals = saved.answer.proposals.map((item): ChatProposalItem => {
    if (item.status !== 'applying') return item;
    if (!item.since) return { ...item, status: 'open' };
    return { ...item, status: 'failed', error: 'L’enregistrement a été interrompu. Réessaie pour vérifier la proposition.' };
  });
  return { ...saved, answer: { ...saved.answer, proposals } };
}

export async function readChatConversations(): Promise<ChatSession[]> {
  const saved = await database.table<SavedSession>(table).all();
  return saved
    .sort((left, right) => left.createdAt - right.createdAt || left.storageId.localeCompare(right.storageId))
    .map((session, index) => ({ ...session, id: index + 1, turns: session.turns.map(restoreTurn) }));
}

export function writeChatConversations(upsert: readonly ChatSession[], remove: readonly string[]): Promise<void> {
  return database.writeAll([
    ...upsert.map(({ id: _id, turns, ...value }) => ({
      table,
      // L'aperçu n'a de sens que pendant la requête : il ne part jamais dans l'historique.
      value: { ...value, turns: turns.map(({ live: _live, ...turn }) => turn) },
    })),
    ...remove.map((key) => ({ table, key, operation: 'delete' as const })),
  ]);
}
