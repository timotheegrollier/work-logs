import type { Mesh } from './mesh';

/**
 * STL (stéréolithographie), binaire ou ASCII. En-tête 80 octets + compteur
 * uint32 + 50 octets/triangle (normale + 3 sommets + attribut uint16), ou
 * texte `solid … facet … vertex … endfacet … endsolid`. La normale d'entrée
 * est ignorée : elle est recalculée au rendu.
 */
export function parseStl(bytes: Uint8Array): Mesh {
  const binary = looksBinaryStl(bytes);
  if (binary) return parseBinaryStl(bytes);
  return parseAsciiStl(new TextDecoder().decode(bytes));
}

function looksBinaryStl(bytes: Uint8Array): boolean {
  if (bytes.length < 84) return false;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const count = view.getUint32(80, true);
  return bytes.length >= 84 + count * 50;
}

function parseBinaryStl(bytes: Uint8Array): Mesh {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const count = view.getUint32(80, true);
  const positions = new Float32Array(count * 9);
  let offset = 84;
  for (let triangle = 0; triangle < count; triangle++) {
    offset += 12; // normale du fichier, recalculée au rendu
    for (let vertex = 0; vertex < 9; vertex++) {
      positions[triangle * 9 + vertex] = view.getFloat32(offset, true);
      offset += 4;
    }
    offset += 2; // attribut uint16
  }
  return { positions };
}

function parseAsciiStl(text: string): Mesh {
  const positions: number[] = [];
  const vertexRe = /\bvertex\s+([-+0-9.eE]+)\s+([-+0-9.eE]+)\s+([-+0-9.eE]+)/gi;
  let match: RegExpExecArray | null;
  while ((match = vertexRe.exec(text)) !== null) {
    positions.push(Number(match[1]), Number(match[2]), Number(match[3]));
  }
  const count = Math.floor(positions.length / 9);
  return { positions: new Float32Array(positions.slice(0, count * 9)) };
}
