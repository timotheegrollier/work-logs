import type { ChatImageRef } from './ai-chat';
import type { ChatAttachment } from './ai-chat-attachments';
import { readAttachmentBlob } from './attachment-download';
import { api, type Attachment } from './lib';

type ChatImageFile = { name: string; file: Blob };

export function resolveChatImages(refs: readonly ChatImageRef[], sources: readonly ChatAttachment[]): ChatImageFile[] {
  return refs.map(({ id, name }) => {
    const source = sources.find((attachment) => attachment.id === id);
    if (source?.kind !== 'image') throw new Error(`L’image « ${name} » n’est plus disponible dans cette conversation.`);
    return { name: source.name, file: source.file };
  });
}

async function findUploadedImage(image: ChatImageFile, attachments: Attachment[]): Promise<Attachment | undefined> {
  const candidates = attachments.filter(({ filename, mime, size }) =>
    filename === image.name && mime === image.file.type && size === image.file.size);
  if (!candidates.length) return;
  const source = new Uint8Array(await image.file.arrayBuffer());
  for (const candidate of candidates) {
    const blob = await readAttachmentBlob(candidate);
    const bytes = new Uint8Array(await blob.arrayBuffer());
    if (bytes.length === source.length && bytes.every((byte, index) => byte === source[index])) return candidate;
  }
}

export async function attachChatImages(entryId: string, images: readonly ChatImageFile[], retry: boolean): Promise<void> {
  const remaining = retry ? [...(await api.entry(entryId)).attachments] : [];
  for (const image of images) {
    try {
      // Une réponse perdue a pu enregistrer l’image avant le nouvel essai. Consomme
      // chaque fichier retrouvé une seule fois si plusieurs sources portent le même nom.
      const uploaded = await findUploadedImage(image, remaining);
      if (uploaded) remaining.splice(remaining.indexOf(uploaded), 1);
      else await api.upload(new File([image.file], image.name, { type: image.file.type }), entryId);
    } catch (cause) {
      throw new Error(`L’entrée est créée. L’ajout de l’image « ${image.name} » a échoué.`, { cause });
    }
  }
}
