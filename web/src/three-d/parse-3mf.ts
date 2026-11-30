import { applyPoint, from3mf, identity, multiply, type Mat4 } from './mat4';
import { MeshParseError, type Mesh } from './mesh';
import { unzip } from './zip';

/**
 * 3MF (3D Manufacturing Format) : conteneur ZIP dont la partie `3D/3dmodel.model`
 * contient un XML de maillages. On rend les `<mesh>`, on suit les `<component>`
 * et les `<item>` du `<build>` avec leurs transformations 3×4. Unités et
 * couleurs ignorées : seul le volume imprimé compte pour l'aperçu.
 */

interface Object3mf {
  id: string;
  mesh: { vertices: number[]; triangles: number[] } | null;
  components: { objectid: string; transform: Mat4 }[];
}

const CORE_NS = '*';

/** Fichier `.3mf` complet (octets ZIP) → maillage triangulaire. */
export async function parse3mf(bytes: Uint8Array): Promise<Mesh> {
  let entries: Map<string, Uint8Array>;
  try {
    entries = await unzip(bytes);
  } catch (cause) {
    throw new MeshParseError(`Fichier 3MF illisible : ${(cause as Error).message}`);
  }
  const modelKey = findModelPart(entries);
  if (!modelKey) throw new MeshParseError('Fichier 3MF sans partie 3D/3dmodel.model.');
  const xml = new TextDecoder().decode(entries.get(modelKey)!);
  return meshFrom3mfModelXml(xml);
}

function findModelPart(entries: Map<string, Uint8Array>): string | null {
  const keys = [...entries.keys()];
  return keys.find((key) => key.toLowerCase() === '3d/3dmodel.model')
    ?? keys.find((key) => key.toLowerCase().endsWith('.model'))
    ?? null;
}

/** XML `3dmodel.model` → maillage. Exposé pour les tests. */
export function meshFrom3mfModelXml(xml: string): Mesh {
  if (typeof DOMParser !== 'function') throw new MeshParseError('Analyse XML indisponible.');
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  if (doc.getElementsByTagName('parsererror').length > 0) {
    throw new MeshParseError('Fichier 3MF invalide : XML illisible.');
  }

  const objects = new Map<string, Object3mf>();
  const referenced = new Set<string>();
  for (const element of doc.getElementsByTagNameNS(CORE_NS, 'object')) {
    const id = element.getAttribute('id');
    if (id === null) continue;
    const object: Object3mf = { id, mesh: null, components: [] };
    const meshEl = element.getElementsByTagNameNS(CORE_NS, 'mesh')[0];
    if (meshEl) object.mesh = readMesh(meshEl);
    for (const component of element.getElementsByTagNameNS(CORE_NS, 'component')) {
      const objectid = component.getAttribute('objectid');
      if (objectid === null) continue;
      referenced.add(objectid);
      object.components.push({ objectid, transform: from3mf(component.getAttribute('transform')) });
    }
    objects.set(id, object);
  }

  const out: number[] = [];
  const items = doc.getElementsByTagNameNS(CORE_NS, 'item');
  if (items.length > 0) {
    for (const item of items) {
      const objectid = item.getAttribute('objectid');
      if (objectid !== null) collect(objects, objectid, from3mf(item.getAttribute('transform')), out);
    }
  } else {
    // Sans <build>, on rend les objets non référencés par un <component>.
    for (const object of objects.values()) {
      if (!referenced.has(object.id)) collect(objects, object.id, identity(), out);
    }
  }

  const count = Math.floor(out.length / 9);
  if (count === 0) throw new MeshParseError('Fichier 3MF sans triangle exploitable.');
  return { positions: new Float32Array(out.slice(0, count * 9)) };
}

function readMesh(meshEl: Element): { vertices: number[]; triangles: number[] } {
  const vertices: number[] = [];
  for (const vertex of meshEl.getElementsByTagNameNS(CORE_NS, 'vertex')) {
    vertices.push(
      Number(vertex.getAttribute('x')) || 0,
      Number(vertex.getAttribute('y')) || 0,
      Number(vertex.getAttribute('z')) || 0,
    );
  }
  const triangles: number[] = [];
  for (const triangle of meshEl.getElementsByTagNameNS(CORE_NS, 'triangle')) {
    triangles.push(
      Number(triangle.getAttribute('v1')),
      Number(triangle.getAttribute('v2')),
      Number(triangle.getAttribute('v3')),
    );
  }
  return { vertices, triangles };
}

function collect(objects: Map<string, Object3mf>, id: string, transform: Mat4, out: number[]): void {
  const object = objects.get(id);
  if (!object) return;
  if (object.mesh) emitMesh(object.mesh, transform, out);
  for (const component of object.components) {
    collect(objects, component.objectid, multiply(transform, component.transform), out);
  }
}

function emitMesh(mesh: { vertices: number[]; triangles: number[] }, transform: Mat4, out: number[]): void {
  const { vertices, triangles } = mesh;
  const vertexCount = vertices.length / 3;
  for (let i = 0; i + 2 < triangles.length; i += 3) {
    const a = triangles[i], b = triangles[i + 1], c = triangles[i + 2];
    if (!Number.isInteger(a) || !Number.isInteger(b) || !Number.isInteger(c)) continue;
    if (a < 0 || b < 0 || c < 0 || a >= vertexCount || b >= vertexCount || c >= vertexCount) continue;
    for (const index of [a, b, c]) {
      const [x, y, z] = applyPoint(transform, vertices[index * 3], vertices[index * 3 + 1], vertices[index * 3 + 2]);
      out.push(x, y, z);
    }
  }
}
