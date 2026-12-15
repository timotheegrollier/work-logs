import { drawioRoot, pageModel, readModel, xml, type DrawioPage } from './drawio';

/**
 * Édition d’un diagramme draw.io issu de ses propres octets.
 *
 * Le document XML d’origine est gardé tel quel : une page n’est réécrite que
 * si une de ses cellules a été touchée, les autres pages — compressées ou non —
 * ressortent octet pour octet. Les modifications s’appliquent aux cellules
 * (`mxCell`, géométrie, style, libellé) puis la page est relue par le même
 * lecteur que l’aperçu, donc coordonnées relatives et groupes restent justes.
 */

export interface DrawioDraft {
  format: 'drawio';
  /** Le fichier entier après édition, en XML décompressé pour les pages touchées. */
  xml: string;
}

export type DrawioShapeChoice =
  | 'rounded' | 'rectangle' | 'ellipse' | 'rhombus'
  | 'parallelogram' | 'triangle' | 'hexagon' | 'cylinder' | 'document';

/** Formes proposées à l’ajout et au changement de forme, libellé d’écran compris. */
export const SHAPE_CHOICES: { value: DrawioShapeChoice; label: string }[] = [
  { value: 'rounded', label: 'Rectangle arrondi' },
  { value: 'rectangle', label: 'Rectangle' },
  { value: 'ellipse', label: 'Ellipse' },
  { value: 'rhombus', label: 'Losange' },
  { value: 'parallelogram', label: 'Parallélogramme' },
  { value: 'triangle', label: 'Triangle' },
  { value: 'hexagon', label: 'Hexagone' },
  { value: 'cylinder', label: 'Cylindre' },
  { value: 'document', label: 'Document' },
];

const BARE_SHAPES = ['ellipse', 'doubleEllipse', 'rhombus', 'triangle', 'hexagon', 'parallelogram', 'process', 'cloud', 'cylinder', 'cylinder3', 'document', 'note', 'text', 'label', 'group', 'image', 'swimlane', 'umlActor', 'umlLifeline', 'line', 'partialRectangle'];

interface CellRecord {
  id: string;
  el: Element;
  geo?: Element;
  /** `<UserObject>`/`<object>` qui enveloppe la cellule, ou elle-même. */
  wrapper: Element;
  parent: string;
}

export interface EditablePage {
  index: number;
  name: string;
  /** `<mxGraphModel>` de la page : en place, ou détaché si la page était compressée. */
  model: Element;
  page: DrawioPage;
}

interface PageHandle {
  el: Element;
  name: string;
  model?: Element;
  dirty: boolean;
}

export interface DrawioDocument {
  pageNames: string[];
  /** Le document entier, pages non touchées comprises à l’identique. */
  serialize(): Uint8Array;
  serializeText(): string;
  loadPage(index: number): Promise<EditablePage>;
  refresh(editable: EditablePage): DrawioPage;
  setNodeBox(editable: EditablePage, id: string, box: { x?: number; y?: number; width?: number; height?: number }): boolean;
  setLabel(editable: EditablePage, kind: 'node' | 'edge', id: string, label: string): boolean;
  setNodeStyle(editable: EditablePage, id: string, change: { shape?: DrawioShapeChoice; fillColor?: string; strokeColor?: string }): boolean;
  addNode(editable: EditablePage, shape: DrawioShapeChoice, at: { x: number; y: number }, label: string): string;
  addEdge(editable: EditablePage, source: string, target: string, label: string): string;
  removeNode(editable: EditablePage, id: string): boolean;
  removeEdge(editable: EditablePage, id: string): boolean;
}

const child = (el: Element | undefined, tag: string) => el && Array.from(el.children).find((c) => c.localName === tag);
const num = (el: Element | undefined, attr: string) => {
  const n = Number(el?.getAttribute(attr) || 0);
  return Number.isFinite(n) ? n : 0;
};
const fmt = (n: number) => String(Math.round(n * 100) / 100);
const escapeHtml = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** La forme affichée par le lecteur, ramenée aux choix que l’éditeur sait poser. */
export function shapeChoiceOf(style: Record<string, string>): DrawioShapeChoice | 'original' {
  const shape = style.shape;
  if (!shape || shape === 'rectangle') return style.rounded === '1' ? 'rounded' : 'rectangle';
  return (SHAPE_CHOICES.some((c) => c.value === shape) ? shape : 'original') as DrawioShapeChoice | 'original';
}

function cellsOf(model: Element): Map<string, CellRecord> {
  const root = child(model, 'root');
  const cells = new Map<string, CellRecord>();
  if (!root) return cells;
  for (const wrapper of root.children) {
    const el = wrapper.localName === 'mxCell' ? wrapper : child(wrapper, 'mxCell');
    if (!el) continue;
    const id = wrapper.getAttribute('id') || el.getAttribute('id') || 'cell-' + cells.size;
    if (cells.has(id)) continue;
    cells.set(id, { id, el, geo: child(el, 'mxGeometry'), wrapper, parent: el.getAttribute('parent') || '' });
  }
  return cells;
}

/** Pose le libellé là où le lecteur le lit : attribut du conteneur, sinon `value`. */
function writeLabel(record: CellRecord, label: string, html: boolean) {
  const value = html ? label.split('\n').map(escapeHtml).join('<br>') : label;
  if (record.wrapper !== record.el && record.wrapper.hasAttribute('label')) record.wrapper.setAttribute('label', value);
  else record.el.setAttribute('value', value);
}

/** Un seul jeton de style ; les autres restent tels quels, `image=…;base64,…` compris. */
function setToken(style: string, key: string, value: string | null): string {
  const parts = style.split(';').filter((p) => p !== '');
  const at = parts.findIndex((p) => p.startsWith(key + '='));
  if (value === null) {
    if (at >= 0) parts.splice(at, 1);
  } else if (at >= 0) parts[at] = `${key}=${value}`;
  else parts.push(`${key}=${value}`);
  return parts.join(';') + (parts.length ? ';' : '');
}

function writeShape(style: string, choice: DrawioShapeChoice): string {
  let parts = style.split(';').filter((p) => p !== '' && !(p.includes('=') ? p.startsWith('shape=') : BARE_SHAPES.includes(p)));
  if (choice === 'rectangle' || choice === 'rounded') {
    parts = parts.filter((p) => !p.startsWith('rounded='));
    if (choice === 'rounded') parts.push('rounded=1');
  } else {
    parts.unshift(choice);
  }
  return parts.join(';') + ';';
}

function layerId(cells: Map<string, CellRecord>): string {
  return cells.has('1') ? '1' : '0';
}

function freshId(cells: Map<string, CellRecord>, prefix: string): string {
  let n = cells.size + 1;
  while (cells.has(`${prefix}-${n}`)) n++;
  return `${prefix}-${n}`;
}

export function openDrawio(bytes: Uint8Array): DrawioDocument {
  const { root, pages } = drawioRoot(bytes);
  const handles: PageHandle[] = pages.map((el, i) => ({
    el,
    name: el.getAttribute('name')?.trim() || 'Page ' + (i + 1),
    dirty: false,
  }));
  const handleOf = (editable: EditablePage) => handles[editable.index];

  const doc: DrawioDocument = {
    pageNames: handles.map((h) => h.name),

    serializeText() {
      for (const handle of handles) {
        if (!handle.dirty || !handle.model || handle.el.localName === 'mxGraphModel') continue;
        // Page touchée : son modèle remplace le texte compressé d’origine.
        // Les autres gardent leurs octets, compressés compris.
        while (handle.el.firstChild) handle.el.removeChild(handle.el.firstChild);
        handle.el.appendChild(root.ownerDocument.importNode(handle.model, true));
      }
      return new XMLSerializer().serializeToString(root);
    },

    serialize() {
      return new TextEncoder().encode(this.serializeText());
    },

    async loadPage(index) {
      const handle = handles[index];
      handle.model ??= await pageModel(handle.el);
      return { index, name: handle.name, model: handle.model, page: readModel(handle.model) };
    },

    refresh(editable) {
      editable.page = readModel(editable.model);
      return editable.page;
    },

    setNodeBox(editable, id, box) {
      const record = cellsOf(editable.model).get(id);
      const node = editable.page.nodes.find((n) => n.id === id);
      if (!record?.geo || !node) return false;
      // Un enfant relatif est posé en fraction de son parent : même déplacement,
      // rapporté à cette échelle. La taille, elle, est toujours en unités du dessin.
      const parent = editable.page.nodes.find((n) => n.id === record.parent);
      const scaleX = record.geo.getAttribute('relative') === '1' && parent?.width ? parent.width : 1;
      const scaleY = record.geo.getAttribute('relative') === '1' && parent?.height ? parent.height : 1;
      if (box.x !== undefined) record.geo.setAttribute('x', fmt(num(record.geo, 'x') + (box.x - node.x) / scaleX));
      if (box.y !== undefined) record.geo.setAttribute('y', fmt(num(record.geo, 'y') + (box.y - node.y) / scaleY));
      if (box.width !== undefined) record.geo.setAttribute('width', fmt(Math.max(1, box.width)));
      if (box.height !== undefined) record.geo.setAttribute('height', fmt(Math.max(1, box.height)));
      handleOf(editable).dirty = true;
      this.refresh(editable);
      return true;
    },

    setLabel(editable, kind, id, label) {
      const cells = cellsOf(editable.model);
      const record = cells.get(id);
      if (!record) return false;
      if (kind === 'node') {
        const node = editable.page.nodes.find((n) => n.id === id);
        if (!node) return false;
        writeLabel(record, label, node.style.html === '1');
      } else {
        const edge = editable.page.edges.find((e) => e.id === id);
        if (!edge) return false;
        // Le libellé lu par le lecteur peut vivre dans une cellule enfant :
        // on l’y écrit et on vide celui de l’arête pour ne pas le doubler.
        const childRecord = [...cells.values()].find((c) => c.parent === id);
        if (childRecord) {
          writeLabel(childRecord, label, childRecord.el.getAttribute('style')?.includes('html=1') ?? false);
          record.el.removeAttribute('value');
          if (record.wrapper !== record.el) record.wrapper.removeAttribute('label');
        } else {
          writeLabel(record, label, edge.style.html === '1');
        }
      }
      handleOf(editable).dirty = true;
      this.refresh(editable);
      return true;
    },

    setNodeStyle(editable, id, change) {
      const record = cellsOf(editable.model).get(id);
      const node = editable.page.nodes.find((n) => n.id === id);
      if (!record || !node) return false;
      let style = record.el.getAttribute('style') || '';
      if (change.shape) style = writeShape(style, change.shape);
      if (change.fillColor !== undefined) style = setToken(style, 'fillColor', change.fillColor);
      if (change.strokeColor !== undefined) style = setToken(style, 'strokeColor', change.strokeColor);
      record.el.setAttribute('style', style);
      handleOf(editable).dirty = true;
      this.refresh(editable);
      return true;
    },

    addNode(editable, shape, at, label) {
      const model = editable.model;
      const rootEl = child(model, 'root');
      if (!rootEl) throw new Error('Ce diagramme draw.io est illisible ou endommagé.');
      const cells = cellsOf(model);
      const id = freshId(cells, 'wl-forme');
      const document_ = model.ownerDocument;
      const cell = document_.createElement('mxCell');
      cell.setAttribute('id', id);
      cell.setAttribute('parent', layerId(cells));
      cell.setAttribute('vertex', '1');
      cell.setAttribute('value', label.split('\n').map(escapeHtml).join('<br>'));
      const style = shape === 'rectangle' || shape === 'rounded'
        ? `rounded=${shape === 'rounded' ? 1 : 0};whiteSpace=wrap;html=1;fillColor=#DAEEF3;strokeColor=#6C8EBF;fontColor=#12314E;`
        : `${shape};whiteSpace=wrap;html=1;fillColor=#DAEEF3;strokeColor=#6C8EBF;fontColor=#12314E;`;
      cell.setAttribute('style', style);
      const geo = document_.createElement('mxGeometry');
      geo.setAttribute('x', fmt(at.x));
      geo.setAttribute('y', fmt(at.y));
      geo.setAttribute('width', '160');
      geo.setAttribute('height', '60');
      geo.setAttribute('as', 'geometry');
      cell.appendChild(geo);
      rootEl.appendChild(cell);
      handleOf(editable).dirty = true;
      this.refresh(editable);
      return id;
    },

    addEdge(editable, source, target, label) {
      const model = editable.model;
      const rootEl = child(model, 'root');
      if (!rootEl) throw new Error('Ce diagramme draw.io est illisible ou endommagé.');
      const cells = cellsOf(model);
      const id = freshId(cells, 'wl-lien');
      const document_ = model.ownerDocument;
      const cell = document_.createElement('mxCell');
      cell.setAttribute('id', id);
      cell.setAttribute('parent', layerId(cells));
      cell.setAttribute('edge', '1');
      cell.setAttribute('source', source);
      cell.setAttribute('target', target);
      if (label) cell.setAttribute('value', label.split('\n').map(escapeHtml).join('<br>'));
      cell.setAttribute('style', `edgeStyle=orthogonalEdgeStyle;rounded=0;html=1;endArrow=classic;strokeColor=#6C8EBF;fontColor=#12314E;`);
      const geo = document_.createElement('mxGeometry');
      geo.setAttribute('width', '50');
      geo.setAttribute('height', '50');
      geo.setAttribute('relative', '1');
      geo.setAttribute('as', 'geometry');
      cell.appendChild(geo);
      rootEl.appendChild(cell);
      handleOf(editable).dirty = true;
      this.refresh(editable);
      return id;
    },

    removeNode(editable, id) {
      const cells = cellsOf(editable.model);
      if (!cells.has(id)) return false;
      const toRemove = new Set<string>([id]);
      // Contenu de la forme, liaisons qui y touchent et leurs libellés d’enfants.
      let spread = true;
      while (spread) {
        spread = false;
        for (const record of cells.values()) {
          if (toRemove.has(record.id)) continue;
          const linked = record.el.getAttribute('edge') === '1' && (toRemove.has(record.el.getAttribute('source') || '') || toRemove.has(record.el.getAttribute('target') || ''));
          if (toRemove.has(record.parent) || linked) { toRemove.add(record.id); spread = true; }
        }
      }
      for (const rid of toRemove) cells.get(rid)?.wrapper.remove();
      handleOf(editable).dirty = true;
      this.refresh(editable);
      return true;
    },

    removeEdge(editable, id) {
      const cells = cellsOf(editable.model);
      const record = cells.get(id);
      if (!record) return false;
      record.wrapper.remove();
      for (const other of cells.values()) if (other.parent === id) other.wrapper.remove();
      handleOf(editable).dirty = true;
      this.refresh(editable);
      return true;
    },
  };

  return doc;
}

/** Les octets de départ d’un brouillon draw.io, ou ceux du fichier si rien n’a été gardé. */
export function drawioDraftBytes(bytes: Uint8Array, draft: unknown): Uint8Array {
  const saved = draft as DrawioDraft | null;
  if (saved?.format === 'drawio' && typeof saved.xml === 'string' && saved.xml.trim()) {
    try {
      xml(saved.xml);
      return new TextEncoder().encode(saved.xml);
    } catch {
      // Brouillon illisible : on repart du fichier plutôt que de le perdre.
    }
  }
  return bytes;
}

/** La forme d’une page pour placer un ajout : centre du dessin connu. */
export function pageCenter(page: DrawioPage): { x: number; y: number } {
  const xs = page.nodes.flatMap((n) => [n.x, n.x + n.width]);
  const ys = page.nodes.flatMap((n) => [n.y, n.y + n.height]);
  if (!xs.length) return { x: 0, y: 0 };
  return {
    x: (Math.min(...xs) + Math.max(...xs)) / 2 - 80,
    y: (Math.min(...ys) + Math.max(...ys)) / 2 - 30,
  };
}
