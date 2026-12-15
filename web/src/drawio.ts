import { inflate, ZipError } from './zip';

export interface Point { x: number; y: number }
export interface DrawioNode extends Point {
  id: string; width: number; height: number; label: string; style: Record<string, string>;
}
export interface DrawioEdge {
  id: string; source?: string; target?: string; start?: Point; end?: Point; points: Point[];
  label: string; style: Record<string, string>; offset?: Point; position?: number; distance?: number;
}
export interface DrawioPage { nodes: DrawioNode[]; edges: DrawioEdge[]; background?: string }

const LIMIT = 16 * 1024 * 1024;
const invalid = () => new Error('Ce diagramme draw.io est illisible ou endommagé.');
const complex = () => new Error('Ce diagramme draw.io est trop complexe pour l’aperçu.');
const child = (el: Element | undefined, tag: string) => el && Array.from(el.children).find((c) => c.localName === tag);

export function xml(text: string): Element {
  if (/<!DOCTYPE|<\?xml-stylesheet/i.test(text)) throw invalid();
  // Borner aussi le nombre de balises avant d’allouer l’arbre XML.
  let tags = 0;
  for (const _ of text.matchAll(/</g)) if (++tags > 100_000) throw complex();
  const doc = new DOMParser().parseFromString(text, 'application/xml');
  if (doc.getElementsByTagName('parsererror').length) throw invalid();
  return doc.documentElement;
}

/** Racine et pages du fichier, sans décompresser aucune page. */
export function drawioRoot(bytes: Uint8Array) {
  if (bytes.length > LIMIT) throw new Error('Fichier draw.io trop volumineux pour l’aperçu (16 Mo maximum).');
  const root = xml(new TextDecoder().decode(bytes));
  const pages = root.localName === 'mxfile' ? Array.from(root.children).filter((el) => el.localName === 'diagram') : [root];
  if (!pages.length || !['mxfile', 'diagram', 'mxGraphModel'].includes(root.localName)) throw invalid();
  if (pages.length > 256) throw complex();
  return { root, pages };
}

/** Le modèle d’une page : en place si le XML est là, décompressé sinon. */
export async function pageModel(page: Element): Promise<Element> {
  const model = page.localName === 'mxGraphModel' ? page : child(page, 'mxGraphModel');
  return model ?? unpack(page.textContent.trim());
}

/** Le contenu des pages compressées reste intact tant que la page n’est pas demandée. */
export function readDrawio(bytes: Uint8Array) {
  const { pages } = drawioRoot(bytes);
  return pages.map((page, i) => ({
    name: page.getAttribute('name')?.trim() || 'Page ' + (i + 1),
    read: async () => readModel(await pageModel(page)),
  }));
}

async function unpack(data: string): Promise<Element> {
  if (data.startsWith('<')) return xml(data); // XML échappé ou CDATA.
  if (!data) throw invalid();
  let text: string;
  try {
    const binary = atob(data);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < bytes.length; i++) bytes[i] = binary.charCodeAt(i);
    // Le plafond porte sur le contenu décompressé avant le décodage des séquences %xx.
    text = new TextDecoder().decode(await inflate(bytes, LIMIT));
    if (!text.trimStart().startsWith('<')) text = decodeURIComponent(text);
  } catch (e) {
    if (e instanceof ZipError) throw new Error('Page draw.io trop volumineuse pour l’aperçu.');
    throw invalid();
  }
  return xml(text);
}

function styles(cell: Element): Record<string, string> {
  const style: Record<string, string> = Object.create(null);
  const parts = (cell.getAttribute('style') || '').split(';', 256);
  for (let i = 0; i < parts.length; i++) {
    const item = parts[i].trim();
    const sep = item.indexOf('=');
    if (sep > 0) {
      const key = item.slice(0, sep);
      style[key] = item.slice(sep + 1);
      if (key === 'image' && parts[i + 1]?.startsWith('base64,')) style.image += ';' + parts[++i];
    } else if (item && !style.shape) style.shape = item;
  }
  return style;
}

function label(value: string, html: boolean): string {
  if (value.length > 32_768) throw complex();
  if (!html || !/[<&]/.test(value)) return value;
  // Seul le texte sort du fragment inerte. Aucun élément du fichier n’est monté.
  const template = document.createElement('template');
  template.innerHTML = value.replace(/<\/?(?:br|div|p|li|tr)\b[^<>]*>/gi, '\n');
  template.content.querySelectorAll('script,style').forEach((el) => el.remove());
  return template.content.textContent.replace(/\u00a0/g, ' ').replace(/\n+/g, '\n').trim();
}

function number(el: Element | undefined, attr: string): number {
  const n = Number(el?.getAttribute(attr) || 0);
  if (!Number.isFinite(n) || Math.abs(n) > 1e6) throw invalid();
  return n;
}
const point = (el: Element, base?: Point): Point => ({
  x: number(el, 'x') + (base?.x ?? 0), y: number(el, 'y') + (base?.y ?? 0),
});
const control = (geo: Element | undefined, role: string, base?: Point) => {
  const el = geo && Array.from(geo.children).find((p) => p.localName === 'mxPoint' && p.getAttribute('as') === role);
  return el && point(el, base);
};

// D’anciens fichiers gardent ici des coordonnées absolues. Dans ce cas
// l’aperçu centre le libellé sur le tracé.
function edgeLabel(geo?: Element) {
  const relative = geo?.getAttribute('relative') === '1';
  return {
    position: relative ? number(geo, 'x') : 0,
    distance: relative ? number(geo, 'y') : 0,
    offset: control(geo, 'offset'),
  };
}

interface Cell {
  id: string; el: Element; geo?: Element; parent: string; value: string;
  hidden?: boolean; box?: DrawioNode;
}

export function readModel(model: Element): DrawioPage {
  const root = child(model, 'root');
  if (!root || model.localName !== 'mxGraphModel') throw invalid();
  if (root.childElementCount > 10_000) throw complex();
  const cells = new Map<string, Cell>();
  // Le retour à la ligne et l'habillage peuvent chacun produire un élément SVG par mot.
  let textBudget = 100_000;
  for (const wrapper of root.children) {
    const el = wrapper.localName === 'mxCell' ? wrapper : child(wrapper, 'mxCell');
    if (!el) continue;
    const id = wrapper.getAttribute('id') || el.getAttribute('id') || 'cell-' + cells.size;
    if (cells.has(id)) throw invalid();
    const value = wrapper.getAttribute('label') ?? el.getAttribute('value') ?? '';
    cells.set(id, { id, el, geo: child(el, 'mxGeometry'), parent: el.getAttribute('parent') || '', value });
  }

  // Les cellules sont à plat et les parents peuvent suivre leurs enfants dans le fichier.
  function locate(cell: Cell, depth = 0): DrawioNode {
    if (cell.box) return cell.box;
    if (depth > 64) throw complex(); // inclut les cycles
    const parent = cells.get(cell.parent);
    const base = parent && locate(parent, depth + 1);
    const { el, geo } = cell;
    cell.hidden = parent?.hidden || parent?.el.getAttribute('collapsed') === '1' || el.getAttribute('visible') === '0';
    const style = styles(el);
    const relative = geo?.getAttribute('relative') === '1' ? base : undefined;
    const offset = relative && control(geo, 'offset');
    const x = (base?.x ?? 0) + number(geo, 'x') * (relative?.width ?? 1) + (offset?.x ?? 0);
    const y = (base?.y ?? 0) + number(geo, 'y') * (relative?.height ?? 1) + (offset?.y ?? 0);
    if (Math.abs(x) > 1e7 || Math.abs(y) > 1e7) throw invalid();
    const text = style.noLabel === '1' ? '' : label(cell.value, style.html === '1');
    textBudget -= text.split(/\s/).length;
    if (textBudget < 0) throw complex();
    cell.box = {
      id: cell.id, x, y, width: Math.max(0, number(geo, 'width')), height: Math.max(0, number(geo, 'height')),
      label: text, style,
    };
    return cell.box;
  }
  for (const cell of cells.values()) locate(cell);

  const nodes: DrawioNode[] = [];
  const edges = new Map<string, DrawioEdge>();
  for (const { id, el, geo, parent, hidden, box } of cells.values()) {
    if (!box || hidden || el.getAttribute('edge') !== '1') continue;
    const source = el.getAttribute('source') || undefined;
    const target = el.getAttribute('target') || undefined;
    if ((source && cells.get(source)?.hidden) || (target && cells.get(target)?.hidden)) continue;
    const base = cells.get(parent)?.box;
    const points = Array.from(child(geo, 'Array')?.children ?? []).filter((p) => p.localName === 'mxPoint');
    if (points.length > 2000) throw complex();
    edges.set(id, {
      id, source, target, label: box.label, style: box.style,
      start: control(geo, 'sourcePoint', base), end: control(geo, 'targetPoint', base),
      points: points.map((p) => point(p, base)),
      ...edgeLabel(geo),
    });
  }
  for (const { el, geo, parent, hidden, box } of cells.values()) {
    if (!box || hidden || el.getAttribute('vertex') !== '1') continue;
    if (cells.get(parent)?.el.getAttribute('edge') !== '1') nodes.push(box);
    else {
      // Un libellé de liaison peut avoir sa propre cellule, rattachée à l’arête.
      const edge = edges.get(parent);
      if (!edge || !box.label) continue;
      if (!edge.label) Object.assign(edge, edgeLabel(geo));
      edge.label = edge.label ? edge.label + '\n' + box.label : box.label;
    }
  }
  return { nodes, edges: [...edges.values()], background: model.getAttribute('background') || undefined };
}
