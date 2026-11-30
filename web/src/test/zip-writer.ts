import { deflateRawSync } from 'node:zlib';

/** Table CRC-32 (polynôme IEEE 802.3), construite une fois. */
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

export function crc32(data: Uint8Array): number {
  let crc = 0xffffffff;
  for (const byte of data) crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

const u16 = (n: number): number[] => [n & 0xff, (n >>> 8) & 0xff];
const u32 = (n: number): number[] => [n & 0xff, (n >>> 8) & 0xff, (n >>> 16) & 0xff, (n >>> 24) & 0xff];

export interface ZipEntryInput { name: string; data: Uint8Array }

/** ZIP minimal valide, entrées stockées (`method=0`) ou déflates (`method=8`). Pour les tests. */
export function makeZip(entries: ZipEntryInput[], { deflate = false, comment = '' } = {}): Uint8Array {
  const encoder = new TextEncoder();
  const locals: number[] = [];
  const centrals: number[] = [];
  let offset = 0;

  for (const entry of entries) {
    const name = encoder.encode(entry.name);
    const raw = entry.data;
    const stored = deflate ? new Uint8Array(deflateRawSync(raw)) : raw;
    const method = deflate ? 8 : 0;
    const crc = crc32(raw);
    const local = [
      ...u32(0x04034b50), ...u16(20), ...u16(0), ...u16(method), ...u16(0), ...u16(0),
      ...u32(crc), ...u32(stored.length), ...u32(raw.length), ...u16(name.length), ...u16(0),
      ...name, ...stored,
    ];
    const central = [
      ...u32(0x02014b50), ...u16(20), ...u16(20), ...u16(0), ...u16(method), ...u16(0), ...u16(0),
      ...u32(crc), ...u32(stored.length), ...u32(raw.length), ...u16(name.length),
      ...u16(0), ...u16(0), ...u16(0), ...u16(0), ...u32(0), ...u32(offset), ...name,
    ];
    locals.push(...local);
    centrals.push(...central);
    offset += local.length;
  }

  const centralDir = centrals;
  const eocd = [
    ...u32(0x06054b50), ...u16(0), ...u16(0), ...u16(entries.length), ...u16(entries.length),
    ...u32(centralDir.length), ...u32(locals.length), ...u16(encoder.encode(comment).length),
    ...encoder.encode(comment),
  ];
  return new Uint8Array([...locals, ...centralDir, ...eocd]);
}
