/** Résultat d'un flux SSE compatible OpenAI, reconstitué comme une réponse complète. */
export interface OpenAiStreamResult {
  content: string;
  model?: string;
  finish?: string;
  usage?: { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number };
  /** Erreur annoncée dans le flux, ou flux coupé avant sa fin. */
  error?: string;
}

interface StreamChunk {
  model?: unknown;
  error?: { message?: unknown } | string;
  usage?: OpenAiStreamResult['usage'];
  choices?: {
    delta?: { content?: unknown };
    message?: { content?: unknown };
    finish_reason?: unknown;
  }[];
}

const INTERRUPTED = 'La réponse IA s’est interrompue. Réessaie.';

/**
 * Lit `data:` jusqu'au `[DONE]`, sans dépendre des frontières de paquets : un
 * événement peut arriver en plusieurs morceaux. `onContent` reçoit le texte
 * accumulé, pas le morceau, pour que l'affichage ne recompose rien.
 */
export async function readOpenAiStream(
  body: ReadableStream<Uint8Array>,
  onContent?: (content: string) => void,
): Promise<OpenAiStreamResult> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  const result: OpenAiStreamResult = { content: '' };
  let buffer = '';
  let completed = false;
  // `[DONE]` est la seule fin certaine : la connexion peut rester ouverte après.
  let ended = false;

  const consume = (event: string) => {
    const data = event.split(/\r?\n/)
      .filter((line) => line.startsWith('data:'))
      .map((line) => line.slice(5).replace(/^ /, ''))
      .join('\n')
      .trim();
    if (!data) return;
    if (data === '[DONE]') {
      completed = true;
      ended = true;
      return;
    }
    let chunk: StreamChunk;
    try {
      chunk = JSON.parse(data) as StreamChunk;
    } catch {
      return;
    }
    if (typeof chunk.model === 'string') result.model = chunk.model;
    if (chunk.error) {
      const message = typeof chunk.error === 'string' ? chunk.error : chunk.error.message;
      result.error = typeof message === 'string' && message.trim() ? message.trim() : INTERRUPTED;
    }
    if (chunk.usage && !result.usage) result.usage = chunk.usage;
    const choice = chunk.choices?.[0];
    const piece = choice?.delta?.content ?? choice?.message?.content;
    if (typeof piece === 'string' && piece) {
      result.content += piece;
      onContent?.(result.content);
    }
    if (typeof choice?.finish_reason === 'string') {
      result.finish = choice.finish_reason;
      completed = true;
    }
  };

  try {
    while (!ended) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      for (;;) {
        const lf = buffer.indexOf('\n\n');
        const crlf = buffer.indexOf('\r\n\r\n');
        const boundary = lf < 0 ? crlf : crlf < 0 ? lf : Math.min(lf, crlf);
        if (boundary < 0) break;
        const event = buffer.slice(0, boundary);
        buffer = buffer.slice(boundary + (boundary === crlf ? 4 : 2));
        consume(event);
        if (ended) break;
      }
    }
    if (ended) {
      // Ne pas attendre une connexion que le fournisseur laisse ouverte après `[DONE]`.
      await reader.cancel().catch(() => {});
    } else {
      buffer += decoder.decode();
      if (buffer.trim()) consume(buffer);
    }
  } finally {
    reader.releaseLock();
  }
  if (result.content.trim() && !completed && !result.error) result.error = INTERRUPTED;
  return result;
}
