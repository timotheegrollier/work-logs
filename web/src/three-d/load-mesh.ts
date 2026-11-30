import { extensionOf, THREE_D_EXTENSIONS, is3dFile } from '../file-preview';
import { fitMesh, MeshParseError, triangleCount, type Mesh } from './mesh';
import { parse3mf } from './parse-3mf';
import { parseObj } from './parse-obj';
import { parseStl } from './parse-stl';

export { THREE_D_EXTENSIONS, is3dFile };

/**
 * Octets d'une pièce jointe → maillage recentré et mis à l'échelle (`fitMesh`).
 * `filename` (ou `extension`) choisit le lecteur. `MeshParseError` si rien
 * d'exploitable.
 */
export async function loadMesh(bytes: Uint8Array, filenameOrExtension: string): Promise<Mesh> {
  const ext = extensionOf(filenameOrExtension) || filenameOrExtension.toLowerCase();
  let mesh: Mesh;
  if (ext === '3mf') {
    mesh = await parse3mf(bytes);
  } else if (ext === 'stl') {
    mesh = parseStl(bytes);
  } else if (ext === 'obj') {
    mesh = parseObj(new TextDecoder().decode(bytes));
  } else {
    throw new MeshParseError(`Format 3D non pris en charge : « ${filenameOrExtension} ».`);
  }
  if (triangleCount(mesh) === 0) throw new MeshParseError(`Aucun triangle trouvé dans « ${filenameOrExtension} ».`);
  return fitMesh(mesh);
}
