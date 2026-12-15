import { useEffect, useImperativeHandle, useRef, useState } from 'react';
import { Drawing, DrawioView } from './DrawioView';
import {
  drawioDraftBytes, openDrawio, pageCenter, shapeChoiceOf, SHAPE_CHOICES,
  type DrawioDocument, type DrawioDraft, type DrawioShapeChoice, type EditablePage,
} from '../drawio-edit';
import type { DrawioEdge, DrawioNode, DrawioPage } from '../drawio';
import type { FileEditorProps } from '../file-formats';

const ZOOMS = [50, 75, 100, 125, 150, 200, 300, 400, 600, 800, 1200, 1600];
const MAX_HISTORY = 50;

/** Cadre du dessin, formes et points de liaison compris. */
function pageBounds(page: DrawioPage) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  const include = (x: number, y: number) => {
    minX = Math.min(minX, x); minY = Math.min(minY, y);
    maxX = Math.max(maxX, x); maxY = Math.max(maxY, y);
  };
  for (const node of page.nodes) { include(node.x, node.y); include(node.x + node.width, node.y + node.height); }
  for (const edge of page.edges) {
    for (const point of edge.points) include(point.x, point.y);
    if (edge.start) include(edge.start.x, edge.start.y);
    if (edge.end) include(edge.end.x, edge.end.y);
  }
  if (!Number.isFinite(minX)) return { x: 0, y: 0, width: 100, height: 100 };
  const margin = 24;
  return { x: minX - margin, y: minY - margin, width: maxX - minX + 2 * margin, height: maxY - minY + 2 * margin };
}

function colorValue(raw: string | undefined, fallback: string): string {
  if (!raw) return fallback;
  if (/^#[0-9a-f]{6}$/i.test(raw)) return raw.toLowerCase();
  if (/^#[0-9a-f]{8}$/i.test(raw)) return raw.slice(0, 7).toLowerCase();
  if (/^#[0-9a-f]{3}$/i.test(raw)) return '#' + [...raw.slice(1)].map((c) => c + c).join('').toLowerCase();
  return fallback;
}

type Selection = { kind: 'node' | 'edge'; id: string } | null;

/**
 * `.drawio` éditable dans WorkLogs, pièce jointe comme dossier partagé.
 * Glisser une forme la déplace, les flèches du clavier aussi ; le panneau
 * d’une sélection règle texte, position, taille, forme et couleurs, ajoute
 * une liaison ou supprime l’élément. Le brouillon garde le fichier entier
 * édité, l’envoi produit les mêmes octets que `serialize` ici.
 */
export function DrawioFileEditor({ name, bytes, initialDraft, readOnly, onEdit, handleRef }: FileEditorProps) {
  // Le composant est remonté (`key`) à chaque chargement par ses parents.
  const [startBytes] = useState(() => drawioDraftBytes(bytes, initialDraft));
  const [doc, setDoc] = useState<DrawioDocument | null>(null);
  const [docError, setDocError] = useState('');
  const [docVersion, setDocVersion] = useState(0);
  const [pageIndex, setPageIndex] = useState(0);
  const [editable, setEditable] = useState<EditablePage | null>(null);
  const [pageError, setPageError] = useState('');
  const [selection, setSelection] = useState<Selection>(null);
  const [zoom, setZoom] = useState(100);
  const [addShape, setAddShape] = useState<DrawioShapeChoice>('rounded');
  const [canUndo, setCanUndo] = useState(false);
  const [canRedo, setCanRedo] = useState(false);

  const docRef = useRef<DrawioDocument | null>(null);
  const editableRef = useRef<EditablePage | null>(null);
  const originalXml = useRef('');
  const undoStack = useRef<string[]>([]);
  const redoStack = useRef<string[]>([]);
  const addedCount = useRef(0);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const boundsRef = useRef({ x: 0, y: 0, width: 100, height: 100 });
  const panRef = useRef<{ id: number; x: number; y: number } | null>(null);
  editableRef.current = editable;

  useImperativeHandle(handleRef, () => ({
    isDirty: () => {
      const current = docRef.current;
      return Boolean(current && originalXml.current && current.serializeText() !== originalXml.current);
    },
    draft: (): DrawioDraft => ({ format: 'drawio', xml: docRef.current?.serializeText() ?? new TextDecoder().decode(startBytes) }),
    problems: () => [],
    serialize: async () => docRef.current?.serialize() ?? startBytes,
  }), [startBytes]);

  useEffect(() => {
    let opened: DrawioDocument;
    try {
      opened = openDrawio(startBytes);
    } catch (e) {
      setDocError((e as Error).message);
      return;
    }
    docRef.current = opened;
    originalXml.current = opened.serializeText();
    setDoc(opened);
    return () => { docRef.current = null; };
  }, [startBytes]);

  useEffect(() => {
    const current = docRef.current;
    if (!current || readOnly) return;
    let alive = true;
    setEditable(null);
    setPageError('');
    setSelection(null);
    setZoom(100);
    current.loadPage(pageIndex).then((loaded) => { if (alive) setEditable(loaded); }, (e: Error) => { if (alive) setPageError(e.message); });
    return () => { alive = false; };
  }, [doc, pageIndex, readOnly]);

  if (readOnly) return <DrawioView bytes={startBytes} name={name} />;

  const syncHistory = () => {
    setCanUndo(undoStack.current.length > 0);
    setCanRedo(redoStack.current.length > 0);
  };
  /** Un état par geste : à appeler avant la première modification du geste. */
  const remember = () => {
    const current = docRef.current;
    if (!current) return;
    const xml = current.serializeText();
    if (undoStack.current.at(-1) === xml) return;
    undoStack.current.push(xml);
    if (undoStack.current.length > MAX_HISTORY) undoStack.current.shift();
    redoStack.current = [];
    syncHistory();
  };
  const committed = () => {
    const current = editableRef.current;
    if (current) setEditable({ ...current });
    onEdit();
  };
  const restore = (xml: string) => {
    try {
      const next = openDrawio(new TextEncoder().encode(xml));
      docRef.current = next;
      setDoc(next);
      setDocVersion((v) => v + 1);
      onEdit();
    } catch {
      // Un instantané produit par l’éditeur se rouvre toujours ; sans filet, on le laisse.
    }
  };
  const travel = (from: string[], to: string[]) => {
    const previous = from.pop();
    const current = docRef.current;
    if (!previous || !current) return;
    to.push(current.serializeText());
    syncHistory();
    restore(previous);
  };

  const svgDelta = (dx: number, dy: number) => {
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0 || rect.height <= 0) return { x: dx, y: dy };
    const bounds = boundsRef.current;
    return { x: (dx * bounds.width) / rect.width, y: (dy * bounds.height) / rect.height };
  };

  const pressNode = (node: DrawioNode, event: React.PointerEvent) => {
    setSelection({ kind: 'node', id: node.id });
    if (event.button !== 0) return;
    const started = { id: node.id, clientX: event.clientX, clientY: event.clientY, x: node.x, y: node.y, moved: false };
    const move = (moveEvent: PointerEvent) => {
      const current = editableRef.current;
      const currentDoc = docRef.current;
      if (!current || !currentDoc) return;
      const delta = svgDelta(moveEvent.clientX - started.clientX, moveEvent.clientY - started.clientY);
      if (!started.moved) {
        if (Math.abs(delta.x) < 0.001 && Math.abs(delta.y) < 0.001) return;
        started.moved = true;
        remember();
      }
      if (currentDoc.setNodeBox(current, started.id, { x: started.x + delta.x, y: started.y + delta.y })) {
        setEditable({ ...current });
      }
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      if (started.moved) onEdit();
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
  };

  const keyNode = (node: DrawioNode, event: React.KeyboardEvent) => {
    const step = event.shiftKey ? 1 : 10;
    const deltas: Record<string, { x: number; y: number }> = {
      ArrowLeft: { x: -step, y: 0 }, ArrowRight: { x: step, y: 0 },
      ArrowUp: { x: 0, y: -step }, ArrowDown: { x: 0, y: step },
    };
    const delta = deltas[event.key];
    const current = editableRef.current;
    const currentDoc = docRef.current;
    if (!delta || !current || !currentDoc) return;
    event.preventDefault();
    remember();
    if (currentDoc.setNodeBox(current, node.id, { x: node.x + delta.x, y: node.y + delta.y })) committed();
  };

  const addForme = () => {
    const current = editableRef.current;
    const currentDoc = docRef.current;
    if (!current || !currentDoc) return;
    remember();
    const center = pageCenter(current.page);
    const offset = (addedCount.current++ % 6) * 24;
    const id = currentDoc.addNode(current, addShape, { x: center.x + offset, y: center.y + offset }, 'Nouvelle forme');
    setSelection({ kind: 'node', id });
    committed();
  };

  const removeSelection = () => {
    const current = editableRef.current;
    const currentDoc = docRef.current;
    if (!current || !currentDoc || !selection) return;
    const message = selection.kind === 'node'
      ? 'Supprimer cette forme, ce qu’elle contient et les liaisons qui y touchent ?'
      : 'Supprimer cette liaison ?';
    if (!confirm(message)) return;
    remember();
    const done = selection.kind === 'node' ? currentDoc.removeNode(current, selection.id) : currentDoc.removeEdge(current, selection.id);
    if (!done) return;
    setSelection(null);
    committed();
  };

  if (docError) return <p className="error" role="alert">{docError}</p>;

  const page = editable?.page;
  const frame = page ? pageBounds(page) : boundsRef.current;
  boundsRef.current = frame;
  const empty = page !== null && page !== undefined && !page.nodes.length && !page.edges.length;
  const level = ZOOMS.indexOf(zoom);
  const selectedNode = selection?.kind === 'node' ? page?.nodes.find((n) => n.id === selection.id) : undefined;
  const selectedEdge = selection?.kind === 'edge' ? page?.edges.find((e) => e.id === selection.id) : undefined;

  return (
    <div className="drawio-view drawio-editor">
      <div className="drawio-tools">
        {doc && doc.pageNames.length > 1
          ? <select aria-label="Page du diagramme" value={pageIndex} onChange={(e) => setPageIndex(Number(e.target.value))}>
              {doc.pageNames.map((tab, i) => <option key={i} value={i}>{tab}</option>)}
            </select>
          : <strong>{doc?.pageNames[pageIndex] ?? name}</strong>}
        <span className="drawio-addform">
          <label>
            Forme à ajouter
            <select aria-label="Forme à ajouter" value={addShape} onChange={(e) => setAddShape(e.target.value as DrawioShapeChoice)}>
              {SHAPE_CHOICES.map((choice) => <option key={choice.value} value={choice.value}>{choice.label}</option>)}
            </select>
          </label>
          <button type="button" className="ghost" disabled={!editable} onClick={addForme}>Ajouter une forme</button>
        </span>
        <button type="button" className="ghost" disabled={!canUndo} onClick={() => travel(undoStack.current, redoStack.current)}>Annuler</button>
        <button type="button" className="ghost" disabled={!canRedo} onClick={() => travel(redoStack.current, undoStack.current)}>Rétablir</button>
        <div className="drawio-zoom">
          <button type="button" className="ghost" aria-label="Réduire" disabled={!editable || empty || level === 0} onClick={() => setZoom(ZOOMS[level - 1])}>−</button>
          <output>{zoom} %</output>
          <button type="button" className="ghost" aria-label="Agrandir" disabled={!editable || empty || level === ZOOMS.length - 1} onClick={() => setZoom(ZOOMS[level + 1])}>+</button>
          <button type="button" className="ghost" aria-label="Ajuster à la fenêtre" disabled={!editable || empty} onClick={() => setZoom(100)}>Ajuster</button>
        </div>
      </div>
      {pageError ? <p className="error" role="alert">{pageError}</p>
        : !editable ? <p role="status">Lecture du diagramme…</p>
          : <>
              <div className={'drawio-viewport' + (zoom > 100 ? ' is-zoomed' : '')} role="region" aria-label="Zone de lecture du diagramme"
                onPointerDown={(event) => {
                  // Zoomé, glisser le fond déplace la vue ; une forme garde son glisser propre.
                  if (zoom <= 100 || event.button !== 0 || event.pointerType === 'touch') return;
                  if ((event.target as Element).closest('[data-node-id],[data-edge-id]')) return;
                  event.currentTarget.setPointerCapture(event.pointerId);
                  panRef.current = { id: event.pointerId, x: event.clientX + event.currentTarget.scrollLeft, y: event.clientY + event.currentTarget.scrollTop };
                }}
                onPointerMove={(event) => {
                  if (panRef.current?.id !== event.pointerId) return;
                  event.currentTarget.scrollLeft = panRef.current.x - event.clientX;
                  event.currentTarget.scrollTop = panRef.current.y - event.clientY;
                }}
                onLostPointerCapture={() => { panRef.current = null; }}>
                <svg ref={svgRef} role="img" aria-label={`Diagramme ${name}`} width={zoom + '%'} height={zoom + '%'}
                  viewBox={`${frame.x} ${frame.y} ${frame.width} ${frame.height}`}
                  onPointerDown={(event) => {
                    if (!(event.target as Element).closest('[data-node-id],[data-edge-id]')) setSelection(null);
                  }}>
                  {page?.background && /^#[0-9a-f]{3,8}$/i.test(page.background) && <rect {...frame} fill={page.background} />}
                  {page && <Drawing page={page} editing={{
                    selectedKind: selection?.kind ?? null,
                    selectedId: selection?.id ?? null,
                    onNodePress: pressNode,
                    onNodeSelect: (node) => setSelection({ kind: 'node', id: node.id }),
                    onEdgePress: (id) => setSelection({ kind: 'edge', id }),
                    onNodeKey: keyNode,
                  }} />}
                </svg>
              </div>
              {empty && <p className="empty">Cette page est vide : « Ajouter une forme » pose la première.</p>}
              {selectedNode && page && (
                <SelectionPanel key={`${pageIndex}:node:${selectedNode.id}:${docVersion}:${Math.round(selectedNode.x)}:${Math.round(selectedNode.y)}:${Math.round(selectedNode.width)}:${Math.round(selectedNode.height)}`} node={selectedNode} nodes={page.nodes}
                  onApply={(label, box) => {
                    const current = editableRef.current; const currentDoc = docRef.current;
                    if (!current || !currentDoc) return;
                    remember();
                    currentDoc.setLabel(current, 'node', selectedNode.id, label);
                    if (box) currentDoc.setNodeBox(current, selectedNode.id, box);
                    committed();
                  }}
                  onShape={(shape) => {
                    const current = editableRef.current; const currentDoc = docRef.current;
                    if (!current || !currentDoc) return;
                    remember();
                    currentDoc.setNodeStyle(current, selectedNode.id, { shape });
                    committed();
                  }}
                  onColor={(change) => {
                    const current = editableRef.current; const currentDoc = docRef.current;
                    if (!current || !currentDoc) return;
                    remember();
                    currentDoc.setNodeStyle(current, selectedNode.id, change);
                    committed();
                  }}
                  onLink={(target) => {
                    const current = editableRef.current; const currentDoc = docRef.current;
                    if (!current || !currentDoc) return;
                    remember();
                    const id = currentDoc.addEdge(current, selectedNode.id, target, '');
                    committed();
                    setSelection({ kind: 'edge', id });
                  }}
                  onRemove={removeSelection} />
              )}
              {selectedEdge && (
                <SelectionPanel key={`${pageIndex}:edge:${selectedEdge.id}:${docVersion}`} edge={selectedEdge} nodes={page?.nodes ?? []}
                  onApply={(label) => {
                    const current = editableRef.current; const currentDoc = docRef.current;
                    if (!current || !currentDoc) return;
                    remember();
                    currentDoc.setLabel(current, 'edge', selectedEdge.id, label);
                    committed();
                  }}
                  onRemove={removeSelection} />
              )}
            </>}
      <small>Édition simple : glisse les formes ou utilise les flèches du clavier, puis règle texte, forme et couleurs ci-dessous. Les pages non touchées restent telles quelles dans le fichier.</small>
    </div>
  );
}

function SelectionPanel(props: {
  node?: DrawioNode;
  edge?: DrawioEdge;
  nodes: DrawioNode[];
  onApply(label: string, box?: { x: number; y: number; width: number; height: number }): void;
  onShape?(shape: DrawioShapeChoice): void;
  onColor?(change: { fillColor?: string; strokeColor?: string }): void;
  onLink?(target: string): void;
  onRemove(): void;
}) {
  const { node, edge, nodes, onApply, onRemove } = props;
  const current = node ?? edge;
  const [label, setLabel] = useState(() => current?.label ?? '');
  const [x, setX] = useState(() => String(Math.round(node?.x ?? 0)));
  const [y, setY] = useState(() => String(Math.round(node?.y ?? 0)));
  const [width, setWidth] = useState(() => String(Math.round(node?.width ?? 0)));
  const [height, setHeight] = useState(() => String(Math.round(node?.height ?? 0)));
  const choice = node ? shapeChoiceOf(node.style) : 'original';
  const [shape, setShape] = useState<string>(choice);
  const [target, setTarget] = useState(() => nodes.find((n) => n.id !== node?.id)?.id ?? '');
  const isImage = Boolean(node && (node.style.shape === 'image' || node.style.image));
  const others = node ? nodes.filter((n) => n.id !== node.id) : [];
  const nameOf = (id?: string) => nodes.find((n) => n.id === id)?.label || id || '—';

  const apply = () => {
    if (node) {
      const box = { x: Number(x), y: Number(y), width: Number(width), height: Number(height) };
      if (Object.values(box).some((v) => !Number.isFinite(v))) return;
      onApply(label, box);
    } else {
      onApply(label);
    }
  };

  return (
    <fieldset className="drawio-inspector">
      <legend>{node ? 'Forme sélectionnée' : 'Liaison sélectionnée'}</legend>
      {edge && <p className="drawio-link-summary">De « {nameOf(edge.source)} » vers « {nameOf(edge.target)} »</p>}
      <label className="drawio-field-wide">
        Texte
        <textarea aria-label={node ? 'Texte de la forme' : 'Texte de la liaison'} rows={2} value={label} onChange={(e) => setLabel(e.target.value)} />
      </label>
      {node && (
        <>
          <label>X<input aria-label="Position X" inputMode="decimal" value={x} onChange={(e) => setX(e.target.value)} /></label>
          <label>Y<input aria-label="Position Y" inputMode="decimal" value={y} onChange={(e) => setY(e.target.value)} /></label>
          <label>Largeur<input aria-label="Largeur" inputMode="decimal" value={width} onChange={(e) => setWidth(e.target.value)} /></label>
          <label>Hauteur<input aria-label="Hauteur" inputMode="decimal" value={height} onChange={(e) => setHeight(e.target.value)} /></label>
          {!isImage && props.onShape && (
            <label>
              Forme
              <select aria-label="Forme" value={shape} onChange={(e) => {
                setShape(e.target.value);
                props.onShape?.(e.target.value as DrawioShapeChoice);
              }}>
                {choice === 'original' && <option value="original" disabled>Forme d’origine</option>}
                {SHAPE_CHOICES.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
              </select>
            </label>
          )}
          {!isImage && props.onColor && (
            <>
              <label>
                Fond
                <input type="color" aria-label="Couleur de remplissage" value={colorValue(node.style.fillColor, '#ffffff')}
                  onChange={(e) => props.onColor?.({ fillColor: e.target.value })} />
              </label>
              <label>
                Bordure
                <input type="color" aria-label="Couleur de bordure" value={colorValue(node.style.strokeColor, '#000000')}
                  onChange={(e) => props.onColor?.({ strokeColor: e.target.value })} />
              </label>
            </>
          )}
          {isImage && <p className="drawio-link-summary">Image intégrée : déplacement et texte seulement.</p>}
        </>
      )}
      <span className="drawio-inspector-actions">
        <button type="button" className="task-primary" onClick={apply}>Appliquer</button>
        {node && props.onLink && others.length > 0 && (
          <>
            <label>
              Relier à
              <select aria-label="Forme de destination" value={target} onChange={(e) => setTarget(e.target.value)}>
                {others.map((other) => <option key={other.id} value={other.id}>{other.label || 'Forme sans texte'}</option>)}
              </select>
            </label>
            <button type="button" className="ghost" disabled={!target} onClick={() => props.onLink?.(target)}>Ajouter la liaison</button>
          </>
        )}
        <button type="button" className="ghost danger" onClick={onRemove}>{node ? 'Supprimer la forme' : 'Supprimer la liaison'}</button>
      </span>
    </fieldset>
  );
}
