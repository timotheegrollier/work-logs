import { applyPoint, from3mf, identity, multiply, type Mat4 } from './mat4';
import { MeshParseError, type Mesh } from './mesh';
import { unzip } from './zip';

/**
 * 3MF (3D Manufacturing Format) : conteneur ZIP dont la partie `3D/3dmodel.model`
 * contient un XML de maillages. On rend les `<mesh>`, on suit les `<component>`
 * et les `<item>` du `<build>` avec leurs transformations 3×4. Extension
 * « Production » (Creality Print, Bambu Studio, Orca…) : un `<component p:path>`
 * renvoie à un objet d'une autre partie `.model` du ZIP. Unités et couleurs
 * ignorées : seul le volume imprimé compte pour l'aperçu.
 */

interface Object3mf {
  mesh: { vertices: number[]; triangles: number[] } | null;
  /** `ref` : « partie#id », les identifiants n'étant uniques que dans leur partie. */
  components: { ref: string; transform: Mat4 }[];
}

const CORE_NS = '*';
const PRODUCTION_NS = 'http://schemas.microsoft.com/3dmanufacturing/production/2015/06';
const MAIN_PART = '/3d/3dmodel.model';
/** Nom de partie normalisé : `/3D/Objects/object_1.model` et `3D/objects/OBJECT_1.model` se rejoignent. */
const partName = (name: string): string => `/${name.replace(/^\/+/, '')}`.toLowerCase();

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
  const decoder = new TextDecoder();
  const parts = new Map([...entries].map(([name, data]) => [partName(name), data]));
  const readPart = (part: string) => {
    const data = parts.get(part);
    return data && decoder.decode(data);
  };
  return meshFrom3mfModelXml(decoder.decode(entries.get(modelKey)!), readPart, partName(modelKey));
}

function findModelPart(entries: Map<string, Uint8Array>): string | null {
  const keys = [...entries.keys()];
  return keys.find((key) => key.toLowerCase() === '3d/3dmodel.model')
    ?? keys.find((key) => key.toLowerCase().endsWith('.model'))
    ?? null;
}

/**
 * XML `3dmodel.model` → maillage. `readPart` rend le XML d'une autre partie
 * (nom normalisé) pour les composants de l'extension Production. Exposé pour les tests.
 */
export function meshFrom3mfModelXml(xml: string, readPart: (part: string) => string | undefined = () => undefined, mainPart = MAIN_PART): Mesh {
  if (typeof DOMParser !== 'function') throw new MeshParseError('Analyse XML indisponible.');
  const objects = new Map<string, Object3mf>();
  const loaded = new Set<string>();
  const load = (part: string, source = readPart(part)): Document | null => {
    if (loaded.has(part) || source === undefined) return null;
    loaded.add(part);
    const doc = new DOMParser().parseFromString(source, 'application/xml');
    if (doc.getElementsByTagName('parsererror').length > 0) {
      throw new MeshParseError('Fichier 3MF invalide : XML illisible.');
    }
    for (const element of doc.getElementsByTagNameNS(CORE_NS, 'object')) {
      const id = element.getAttribute('id');
      if (id === null) continue;
      const meshEl = element.getElementsByTagNameNS(CORE_NS, 'mesh')[0];
      const object: Object3mf = { mesh: meshEl ? readMesh(meshEl) : null, components: [] };
      for (const component of element.getElementsByTagNameNS(CORE_NS, 'component')) {
        const objectid = component.getAttribute('objectid');
        if (objectid === null) continue;
        const path = component.getAttributeNS(PRODUCTION_NS, 'path');
        const target = path ? partName(path) : part;
        if (path) load(target);
        object.components.push({ ref: `${target}#${objectid}`, transform: from3mf(component.getAttribute('transform')) });
      }
      objects.set(`${part}#${id}`, object);
    }
    return doc;
  };
  const doc = load(mainPart, xml)!;

  const out: number[] = [];
  const items = doc.getElementsByTagNameNS(CORE_NS, 'item');
  if (items.length > 0) {
    for (const item of items) {
      const objectid = item.getAttribute('objectid');
      if (objectid !== null) collect(objects, `${mainPart}#${objectid}`, from3mf(item.getAttribute('transform')), out);
    }
  } else {
    // Sans <build>, on rend les objets de la partie principale non référencés par un <component>.
    const referenced = new Set([...objects.values()].flatMap(({ components }) => components.map(({ ref }) => ref)));
    for (const key of objects.keys()) {
      if (key.startsWith(`${mainPart}#`) && !referenced.has(key)) collect(objects, key, identity(), out);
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

function collect(objects: Map<string, Object3mf>, key: string, transform: Mat4, out: number[]): void {
  const object = objects.get(key);
  if (!object) return;
  if (object.mesh) emitMesh(object.mesh, transform, out);
  for (const component of object.components) {
    collect(objects, component.ref, multiply(transform, component.transform), out);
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
