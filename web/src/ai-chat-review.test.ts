import { describe, expect, test } from 'vitest';
import { CHAT_REVIEW_LIMIT, readChatReview } from './ai-chat-review';
import type { EntrySummary, Task } from './lib';

const task = (id: string, entry_id = '') => ({ id, entry_id, title: `Tâche ${id}` }) as Task;
const document = (id: string, kind: EntrySummary['kind'] = 'note') => ({ id, kind, title: `Document ${id}` }) as EntrySummary;
const finding = (patch: Record<string, unknown> = {}) => ({
  kind: 'partial',
  older: 'T1',
  newer: 'D1',
  older_quote: 'Vérifier Cindy et Philippe',
  newer_quote: 'Cindy a confirmé son retour',
  evidence: 'La note confirme le retour de Cindy. Le retour de Philippe reste ouvert.',
  recommendation: 'Garder ouverte l’étape concernant Philippe.',
  ...patch,
});

describe('comparaisons de nettoyage de l’assistant', () => {
  test('résout les deux sources, sans réécrire leur titre ni modifier leur état', () => {
    const older = task('ancienne');
    const newer = document('nouvelle', 'procedure');
    expect(readChatReview([finding()], [older], [newer])).toEqual([{
      kind: 'partial',
      older: { kind: 'task', item: older },
      newer: { kind: 'document', item: newer },
      olderQuote: 'Vérifier Cindy et Philippe',
      newerQuote: 'Cindy a confirmé son retour',
      evidence: 'La note confirme le retour de Cindy. Le retour de Philippe reste ouvert.',
      recommendation: 'Garder ouverte l’étape concernant Philippe.',
    }]);
  });

  test('écarte les références inventées, les types inconnus et les constats sans justification', () => {
    const result = readChatReview([
      null,
      finding({ newer: 1 }),
      finding({ newer: 'D02' }),
      finding({ newer: 'D2' }),
      finding({ older: 'T0' }),
      finding({ kind: '__proto__' }),
      finding({ evidence: '  \n\t' }),
      finding({ older_quote: 'court' }),
      finding({ newer_quote: undefined }),
      finding({ recommendation: undefined }),
    ], [task('ancienne')], [document('nouvelle')]);
    expect(result).toEqual([]);
  });

  test('ne confond pas une tâche et sa note principale, et garde un seul constat par paire', () => {
    const tasks = [task('ancienne', 'principale'), task('nouvelle')];
    const documents = [document('principale'), document('annexe')];
    expect(readChatReview([
      finding(),
      finding({ newer: 'T1' }),
      finding({ older: 'D1', newer: 'T2', kind: 'supersedes' }),
      finding({ older: 'T2', newer: 'T1', kind: 'duplicate' }),
      finding({ older: 'T1', newer: 'D2', kind: 'obsolete' }),
    ], tasks, documents).map(({ kind }) => kind)).toEqual(['supersedes', 'obsolete']);
  });

  test('borne les résultats et le texte du modèle', () => {
    const documents = Array.from({ length: 10 }, (_, index) => document(String(index)));
    const findings = readChatReview(documents.map((_, index) =>
      finding({ newer: `D${index + 1}`, evidence: ` \n${'a'.repeat(600)} `, recommendation: 'b'.repeat(300) }),
    ), [task('ancienne')], documents);
    expect(findings).toHaveLength(CHAT_REVIEW_LIMIT);
    expect(findings[0].evidence).toHaveLength(500);
    expect(findings[0].recommendation).toHaveLength(240);
  });
});
