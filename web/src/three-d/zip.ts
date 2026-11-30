/**
 * Lecture d'une archive ZIP minimale, sans dépendance : entrées stockées ou
 * compressées en Deflate brut (`DecompressionStream`, présent dans Chromium,
 * Electron et les navigateurs récents). Suffisant pour lire les conteneurs
 * 3MF (ZIP + XML). Pas d'écriture, pas de chiffrement, pas de ZIP64.
 */

const EOCD_SIG = 0x06054b50;
const CENTRAL_SIG = 0x02014b50;
const LOCAL_SIG = 0x04034b50;
const STORED = 0;
const DEFLATED = 8;

export class ZipError extends Error {}

const u16 = (bytes: Uint8Array, offset: number): number => bytes[offset] | (bytes[offset + 1] << 8);
const u32 = (bytes: Uint8Array, offset: number): number =>
  (bytes[offset] | (bytes[offset + 1] << 8) | (bytes[offset + 2] << 16) | (bytes[offset + 3] << 24)) >>> 0;

async function inflateRaw(data: Uint8Array): Promise<Uint8Array> {
  if (typeof DecompressionStream !== 'function') {
    throw new ZipError('Décompression ZIP indisponible dans cet environnement.');
  }
  const copy = new Uint8Array(data.byteLength);
  copy.set(data);
  const body = new Response(copy.buffer).body;
  if (!body) throw new ZipError('Décompression ZIP impossible.');
  const stream = body.pipeThrough(new DecompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/** Décompresse une entrée de `unzip` déjà localisée ; `method` = compression ZIP. */
async function inflateEntry(method: number, data: Uint8Array): Promise<Uint8Array> {
  if (method === STORED) return data;
  if (method === DEFLATED) return inflateRaw(data);
  throw new ZipError(`Compression ZIP non prise en charge (méthode ${method}).`);
}

/** Localise l'enregistrement « End Of Central Directory » (commentaire de fin toléré). */
function findEndOfCentralDirectory(bytes: Uint8Array): number {
  const min = Math.max(0, bytes.length - 22 - 65_535);
  for (let offset = bytes.length - 22; offset >= min; offset--) {
    if (u32(bytes, offset) === EOCD_SIG) return offset;
  }
  throw new ZipError('Archive ZIP invalide : fin de répertoire central introuvable.');
}

/** Extrait toutes les entrées d'un ZIP en mémoire. Les dossiers sont ignorés. */
export async function unzip(bytes: Uint8Array): Promise<Map<string, Uint8Array>> {
  const eocd = findEndOfCentralDirectory(bytes);
  const count = u16(bytes, eocd + 10);
  let offset = u32(bytes, eocd + 16);
  const entries = new Map<string, Uint8Array>();
  const decoder = new TextDecoder();

  for (let index = 0; index < count; index++) {
    if (u32(bytes, offset) !== CENTRAL_SIG) throw new ZipError('Archive ZIP invalide : répertoire central illisible.');
    const method = u16(bytes, offset + 10);
    const compressedSize = u32(bytes, offset + 20);
    const nameLength = u16(bytes, offset + 28);
    const extraLength = u16(bytes, offset + 30);
    const commentLength = u16(bytes, offset + 32);
    const localOffset = u32(bytes, offset + 42);
    const name = decoder.decode(bytes.subarray(offset + 46, offset + 46 + nameLength));

    if (!name.endsWith('/')) {
      if (u32(bytes, localOffset) !== LOCAL_SIG) throw new ZipError('Archive ZIP invalide : en-tête local illisible.');
      const localNameLength = u16(bytes, localOffset + 26);
      const localExtraLength = u16(bytes, localOffset + 28);
      const dataStart = localOffset + 30 + localNameLength + localExtraLength;
      const data = bytes.subarray(dataStart, dataStart + compressedSize);
      entries.set(name, await inflateEntry(method, data));
    }
    offset += 46 + nameLength + extraLength + commentLength;
  }
  return entries;
}
