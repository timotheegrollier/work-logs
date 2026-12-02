import { describe, expect, test } from 'vitest';
import { readOpenAiStream } from './ai-stream';

function streamOf(...chunks: string[]) {
  return new ReadableStream<Uint8Array>({
    start(controller) {
      for (const chunk of chunks) controller.enqueue(new TextEncoder().encode(chunk));
      controller.close();
    },
  });
}

const event = (value: unknown) => `data: ${JSON.stringify(value)}\n\n`;

describe('lecture d’un flux SSE compatible OpenAI', () => {
  test('recolle les morceaux, annonce le texte accumulé et retient modèle et usage', async () => {
    const seen: string[] = [];
    const result = await readOpenAiStream(streamOf(
      event({ model: 'modele-test', choices: [{ delta: { role: 'assistant', content: 'Bon' } }] }),
      'data: {"choices":[{"delta":{"content":"jour"}}]}\n\n',
      event({ choices: [{ delta: {}, finish_reason: 'stop' }], usage: { prompt_tokens: 4, completion_tokens: 2, total_tokens: 6 } }),
      'data: [DONE]\n\n',
    ), (text) => seen.push(text));
    expect(result).toMatchObject({ content: 'Bonjour', model: 'modele-test', finish: 'stop', usage: { total_tokens: 6 } });
    expect(result.error).toBeUndefined();
    expect(seen).toEqual(['Bon', 'Bonjour']);
  });

  test('accepte les fins de ligne CRLF et un message complet au lieu d’un delta', async () => {
    const result = await readOpenAiStream(streamOf(
      'data: {"choices":[{"message":{"content":"Terminé"},"finish_reason":"stop"}]}\r\n\r\n',
      'data: [DONE]\r\n\r\n',
    ));
    expect(result.content).toBe('Terminé');
    expect(result.error).toBeUndefined();
  });

  test('remonte une erreur annoncée dans le flux', async () => {
    const result = await readOpenAiStream(streamOf(
      event({ choices: [{ delta: { content: 'Début' } }] }),
      event({ error: { message: 'Quota dépassé.' } }),
    ));
    expect(result.content).toBe('Début');
    expect(result.error).toBe('Quota dépassé.');
  });

  test('s’arrête au [DONE] sans attendre la fermeture de la connexion', async () => {
    let pulls = 0;
    const body = new ReadableStream<Uint8Array>({
      pull(controller) {
        pulls += 1;
        if (pulls === 1) controller.enqueue(new TextEncoder().encode(
          event({ choices: [{ delta: { content: 'Fini' } }] }) + 'data: [DONE]\n\n',
        ));
        // La connexion reste ouverte après `[DONE]` : la lecture doit s’arrêter seule.
      },
    });
    const result = await Promise.race([
      readOpenAiStream(body),
      new Promise<never>((_, reject) => setTimeout(() => reject(new Error('lecture bloquée')), 500)),
    ]);
    expect(result.content).toBe('Fini');
    expect(result.error).toBeUndefined();
  });

  test('un flux coupé sans fin ni [DONE] n’est pas pris pour une réponse complète', async () => {
    const result = await readOpenAiStream(streamOf(event({ choices: [{ delta: { content: 'Partiel' } }] })));
    expect(result.content).toBe('Partiel');
    expect(result.error).toMatch(/interrompue/);
  });
});
