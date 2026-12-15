import { memo, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { readDrawio, type DrawioNode, type DrawioPage } from '../drawio';
import { connector, edgeRoutings, numberIn } from '../drawio-path';

const ZOOMS = [50, 75, 100, 125, 150, 200, 300, 400, 600, 800, 1200, 1600];
type Style = DrawioNode['style'];

/** Une couleur SVG peut aussi être une URL. Ne garder que des couleurs simples. */
function color(value: string | undefined, fallback: string): string {
  if (value && /^(?:#[\da-f]{3,4}|#[\da-f]{6}|#[\da-f]{8}|none|transparent|black|white|red|green|blue|gray|yellow|orange|purple)$/i.test(value)) return value;
  return fallback;
}

function pen(style: Style) {
  return {
    stroke: color(style.strokeColor, '#000'),
    strokeWidth: numberIn(style.strokeWidth, 1, 0, 24),
    strokeDasharray: style.dashed === '1' ? '4 4' : undefined,
    opacity: numberIn(style.opacity, 100, 0, 100) / 100,
  };
}

/** Texte reconstruit, y compris pour les libellés HTML. Aucun lien du fichier n'est activé. */
function Label({ text, style, x, y, width = 0, height = 0, edge = false }: {
  text: string; style: Style; x: number; y: number; width?: number; height?: number; edge?: boolean;
}) {
  if (!text) return null;
  const size = numberIn(style.fontSize, 12, 4, 200);
  const flags = Number(style.fontStyle);
  const lines: string[] = [];
  const columns = Math.max(1, Math.floor((width - 6) / (size * .53)));
  for (const paragraph of text.split('\n')) {
    if (style.whiteSpace !== 'wrap' || !width || paragraph.length <= columns) {
      lines.push(paragraph);
      continue;
    }
    let line = '';
    for (const word of paragraph.split(/\s+/)) {
      if (line && line.length + word.length + 1 > columns) { lines.push(line); line = ''; }
      line = line ? line + ' ' + word : word;
    }
    lines.push(line);
  }
  const left = style.align === 'left', right = style.align === 'right';
  const tx = x + (left ? 4 + numberIn(style.spacingLeft, 0, -500, 500)
    : right ? width - 4 - numberIn(style.spacingRight, 0, -500, 500) : width / 2);
  const lineHeight = size * 1.2;
  const offset = style.verticalAlign === 'top' ? 3 : style.verticalAlign === 'bottom'
    ? height - lines.length * lineHeight - 3 : (height - lines.length * lineHeight) / 2;
  return (
    <text fill={color(style.fontColor, '#000')} fontSize={size} textAnchor={left ? 'start' : right ? 'end' : 'middle'}
      fontWeight={flags & 1 ? 'bold' : undefined} fontStyle={flags & 2 ? 'italic' : undefined}
      textDecoration={flags & 4 ? 'underline' : undefined} stroke={edge ? '#fff' : 'none'} strokeWidth={4} paintOrder="stroke">
      {lines.map((line, i) => <tspan key={i} x={tx} y={y + offset + size + i * lineHeight}>{line}</tspan>)}
    </text>
  );
}

function shape({ width: w, height: h, style: s }: DrawioNode) {
  const x = w / 2, y = h / 2, d = Math.min(16, w / 4, h / 4);
  switch (s.shape) {
    case 'text': case 'label': case 'group': return null;
    case 'ellipse': case 'doubleEllipse':
      return <><ellipse cx={x} cy={y} rx={x} ry={y} />
        {s.shape === 'doubleEllipse' && <ellipse cx={x} cy={y} rx={Math.max(0, x - 4)} ry={Math.max(0, y - 4)} />}</>;
    case 'rhombus': return <path d={`M${x} 0 L${w} ${y} ${x} ${h} 0 ${y} Z`} />;
    case 'triangle': return <path d={`M0 0 L${w} ${y} 0 ${h} Z`} />;
    case 'hexagon': return <path d={`M${d} 0 H${w-d} L${w} ${y} ${w-d} ${h} H${d} L0 ${y} Z`} />;
    case 'parallelogram': return <path d={`M${d} 0 H${w} L${w-d} ${h} H0 Z`} />;
    case 'process':
      return <path d={`M0 0 H${w} V${h} H0 Z M${d} 0 V${h} M${w-d} 0 V${h}`} />;
    case 'umlActor':
      return <><ellipse cx={x} cy={h / 8} rx={Math.min(x, h / 8)} ry={h / 8} />
        <path d={`M${x} ${h / 4} V${h * .65} M0 ${h * .38} H${w} M0 ${h} L${x} ${h * .65} ${w} ${h}`} fill="none" /></>;
    case 'cloud':
      return <path transform={`scale(${w / 100} ${h / 100})`} vectorEffect="non-scaling-stroke"
        d="M20 30 C16 6 42 0 52 15 C70 -4 96 10 90 40 C110 52 98 88 78 83 C65 104 42 101 32 88 C5 98 -12 47 20 30 Z" />;
    case 'cylinder': case 'cylinder3':
      return <path d={`M0 ${d} C0 ${-d/3} ${w} ${-d/3} ${w} ${d} V${h-d} C${w} ${h+d/3} 0 ${h+d/3} 0 ${h-d} Z M0 ${d} C0 ${2*d} ${w} ${2*d} ${w} ${d}`} />;
    case 'document':
      return <path d={`M0 0 H${w} V${h-d} C${x} ${h-3*d} ${x} ${h+d} 0 ${h-d} Z`} />;
    case 'note':
      return <path d={`M0 0 H${w-d} L${w} ${d} V${h} H0 Z M${w-d} 0 V${d} H${w}`} />;
    case 'umlLifeline': {
      const header = numberIn(s.size, 40, 0, h);
      return <><rect width={w} height={header} /><path d={`M${x} ${header} V${h}`} strokeDasharray="5 5" /></>;
    }
    case 'swimlane': {
      const vertical = s.horizontal === '0';
      const size = numberIn(s.startSize, 40, 0, vertical ? w : h);
      return <><rect width={w} height={h} fill={color(s.swimlaneFillColor, 'none')} />
        <rect width={vertical ? size : w} height={vertical ? h : size} /></>;
    }
    case 'partialRectangle':
      return <><rect width={w} height={h} stroke="none" />
        <path d={[(s.top !== '0' && `M0 0 H${w}`), (s.right !== '0' && `M${w} 0 V${h}`),
          (s.bottom !== '0' && `M0 ${h} H${w}`), (s.left !== '0' && `M0 0 V${h}`)].filter(Boolean).join(' ')} /></>;
    case 'line': return <path d={`M0 ${y} H${w}`} />;
    case 'image': {
      // Uniquement les images matricielles intégrées au diagramme. Jamais de SVG ou d’URL distante.
      const match = /^data:image\/(png|jpe?g|gif|webp)(?:;base64)?,([a-z0-9+/]+=*)$/i.exec(s.image ?? '');
      if (match) return <image href={`data:image/${match[1]};base64,${match[2]}`} width={w} height={h} />;
      return <path strokeDasharray="4 4" d={`M0 0 H${w} V${h} H0 Z M0 0 L${w} ${h} M${w} 0 L0 ${h}`} />;
    }
    default:
      return <rect width={w} height={h} rx={s.rounded === '1' ? Math.min(x, y) * .3 : 0} />;
  }
}

export interface DrawioEditing {
  selectedKind: 'node' | 'edge' | null;
  selectedId: string | null;
  selectedWaypoint?: number | null;
  onNodePress(node: DrawioNode, event: React.PointerEvent): void;
  onNodeSelect(node: DrawioNode): void;
  onEdgePress(edgeId: string, event: React.PointerEvent): void;
  onWaypointPress?(edgeId: string, index: number, event: React.PointerEvent): void;
  onNodeKey(node: DrawioNode, event: React.KeyboardEvent): void;
}

function Vertex({ node, editing }: { node: DrawioNode; editing?: DrawioEditing }) {
  const { x, y, width, height, style, label } = node;
  const header = style.shape === 'swimlane' || style.shape === 'table' || style.shape === 'umlLifeline';
  const top = header && style.horizontal !== '0';
  const size = numberIn(style.shape === 'umlLifeline' ? style.size : style.startSize, 40, 0, top ? height : width);
  const angle = numberIn(style.rotation, 0, -360, 360);
  const selected = editing?.selectedKind === 'node' && editing.selectedId === node.id;
  return (
    <g transform={`translate(${x} ${y}) rotate(${angle} ${width / 2} ${height / 2})`} className="drawio-node"
      data-node-id={node.id}
      tabIndex={editing ? 0 : undefined}
      role={editing ? 'button' : undefined}
      aria-label={editing ? `Forme ${label || 'sans texte'}` : undefined}
      onPointerDown={editing ? (event) => editing.onNodePress(node, event) : undefined}
      onKeyDown={editing ? (event) => editing.onNodeKey(node, event) : undefined}
      onFocus={editing ? () => editing.onNodeSelect(node) : undefined}>
      {selected && <rect x={-6} y={-6} width={width + 12} height={height + 12} fill="none" stroke="#2563eb" strokeWidth={2} strokeDasharray="6 4" pointerEvents="none" />}
      {/* Jonction minuscule ou sans forme (carrefour de flèches) : point visible et zone de clic élargie en édition. */}
      {editing && (width <= 16 || height <= 16 || style.shape === 'text' || style.shape === 'label' || style.shape === 'group') && <>
        <circle cx={width / 2} cy={height / 2} r={13} fill="transparent" stroke="none" />
        <circle cx={width / 2} cy={height / 2} r={3.5} fill="#2563eb" opacity={0.55} pointerEvents="none" />
      </>}
      <g {...pen(style)} fill={color(style.fillColor, '#fff')} fillOpacity={numberIn(style.fillOpacity, 100, 0, 100) / 100}>
        {shape(node)}
        {style.shape === 'table' && <path d={top ? `M0 ${size} H${width}` : `M${size} 0 V${height}`} />}
      </g>
      <Label text={label} style={style} width={header && !top ? size : width} height={top ? size : height}
        x={style.labelPosition === 'left' ? -width : style.labelPosition === 'right' ? width : 0}
        y={style.verticalLabelPosition === 'bottom' ? height : style.verticalLabelPosition === 'top' ? -height : 0} />
    </g>
  );
}

function Arrow({ id, type, stroke }: { id: string; type: string; stroke: string }) {
  return (
    <marker id={id} markerWidth="10" markerHeight="10" refX="9" refY="5" orient="auto-start-reverse">
      {type === 'oval' ? <circle cx="5" cy="5" r="4" fill={stroke} />
        : <path d={type.startsWith('diamond') ? 'M0 5 L5 1 9 5 5 9 Z' : 'M1 1 L9 5 1 9'}
          stroke={stroke} fill={type.startsWith('open') ? 'none' : stroke} />}
    </marker>
  );
}

export const Drawing = memo(function Drawing({ page, editing }: { page: DrawioPage; editing?: DrawioEditing }) {
  const prefix = useId();
  const nodes = new Map(page.nodes.map(node => [node.id, node]));
  const routings = edgeRoutings(page);
  return <>
    {page.nodes.map(node => <Vertex key={node.id} node={node} editing={editing} />)}
    {page.edges.map((edge, index) => {
      const route = connector(edge, nodes, routings.get(edge.id));
      if (!route) return null;
      const start = edge.style.startArrow ?? 'none', end = edge.style.endArrow ?? 'classic';
      const attrs = pen(edge.style);
      const id = prefix + '-' + index;
      const selected = editing?.selectedKind === 'edge' && editing.selectedId === edge.id;
      return <g key={edge.id}>
        {start !== 'none' && <Arrow id={id + 's'} type={start} stroke={attrs.stroke} />}
        {end !== 'none' && <Arrow id={id + 'e'} type={end} stroke={attrs.stroke} />}
        {selected && <path d={route.d} fill="none" stroke="#2563eb" strokeWidth={attrs.strokeWidth + 5} opacity={0.4} pointerEvents="none" />}
        <path d={route.d} fill="none" {...attrs}
          markerStart={start !== 'none' ? `url(#${id}s)` : undefined}
          markerEnd={end !== 'none' ? `url(#${id}e)` : undefined} />
        {editing && <path d={route.d} fill="none" stroke="transparent" strokeWidth={14} className="drawio-edge-hit"
          data-edge-id={edge.id} onPointerDown={(event) => editing.onEdgePress(edge.id, event)} />}
        <Label text={edge.label} style={edge.style} edge {...route.label} />
        {editing?.selectedKind === 'edge' && editing.selectedId === edge.id && edge.points.map((point, waypoint) => (
          <circle key={waypoint} cx={point.x} cy={point.y} r={7} fill="#fff" stroke="#2563eb" strokeWidth={2}
            className="drawio-waypoint" data-waypoint-index={waypoint}
            onPointerDown={(event) => { event.stopPropagation(); editing.onWaypointPress?.(edge.id, waypoint, event); }} />
        ))}
      </g>;
    })}
  </>;
});

/** Recadrage sur le dessin entier, y compris les textes et les coordonnées négatives. */
function Canvas({ page, name, zoom }: { page: DrawioPage; name: string; zoom: number }) {
  const drawing = useRef<SVGGElement>(null);
  const viewport = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: number; x: number; y: number } | null>(null);
  const previous = useRef(zoom);
  const [frame, setFrame] = useState({ x: 0, y: 0, width: 1, height: 1 });
  useLayoutEffect(() => {
    const bounds = drawing.current?.getBBox?.();
    if (!bounds) return;
    const margin = 20;
    setFrame({ x: bounds.x - margin, y: bounds.y - margin, width: bounds.width + 2 * margin, height: bounds.height + 2 * margin });
  }, [page]);
  useLayoutEffect(() => {
    const area = viewport.current!;
    const ratio = zoom / previous.current;
    area.scrollLeft = (area.scrollLeft + area.clientWidth / 2) * ratio - area.clientWidth / 2;
    area.scrollTop = (area.scrollTop + area.clientHeight / 2) * ratio - area.clientHeight / 2;
    previous.current = zoom;
  }, [zoom]);

  return <div ref={viewport} className={'drawio-viewport' + (zoom > 100 ? ' is-zoomed' : '')}
    tabIndex={0} role="region" aria-label="Zone de lecture du diagramme"
    onPointerDown={e => {
      if (zoom <= 100 || e.button !== 0 || e.pointerType === 'touch') return;
      e.currentTarget.setPointerCapture(e.pointerId);
      drag.current = { id: e.pointerId, x: e.clientX + e.currentTarget.scrollLeft, y: e.clientY + e.currentTarget.scrollTop };
    }}
    onPointerMove={e => {
      if (drag.current?.id !== e.pointerId) return;
      e.currentTarget.scrollLeft = drag.current.x - e.clientX;
      e.currentTarget.scrollTop = drag.current.y - e.clientY;
    }}
    onLostPointerCapture={() => { drag.current = null; }}>
    <svg role="img" aria-label={`Diagramme ${name}`} width={zoom + '%'} height={zoom + '%'} viewBox={`${frame.x} ${frame.y} ${frame.width} ${frame.height}`}>
      {page.background && <rect {...frame} fill={color(page.background, '#fff')} />}
      <g ref={drawing}><Drawing page={page} /></g>
    </svg>
  </div>;
}

/** Même lecteur en pièce jointe et dans le dossier partagé. Une seule page décompressée à la fois. */
export function DrawioView({ bytes, name }: { bytes: Uint8Array; name: string }) {
  const book = useMemo(() => {
    try { return { pages: readDrawio(bytes), error: '' }; }
    catch (e) { return { pages: [], error: (e as Error).message }; }
  }, [bytes]);
  const [index, setIndex] = useState(0);
  const [page, setPage] = useState<DrawioPage | null>(null);
  const [error, setError] = useState('');
  const [zoom, setZoom] = useState(100);

  useEffect(() => {
    let active = true;
    setError('');
    setPage(null);
    setZoom(100);
    book.pages[index]?.read().then(
      result => { if (active) setPage(result); },
      (e: Error) => { if (active) setError(e.message); },
    );
    return () => { active = false; };
  }, [book, index]);

  if (book.error) return <p className="error" role="alert">{book.error}</p>;
  const empty = page !== null && !page.nodes.length && !page.edges.length;
  const level = ZOOMS.indexOf(zoom);
  return (
    <div className="drawio-view">
      <div className="drawio-tools">
        {book.pages.length > 1
          ? <select aria-label="Page du diagramme" value={index} onChange={e => setIndex(Number(e.target.value))}>
              {book.pages.map((tab, i) => <option key={i} value={i}>{tab.name}</option>)}
            </select>
          : <strong>{book.pages[0].name}</strong>}
        <div className="drawio-zoom">
          <button type="button" className="ghost" aria-label="Réduire" disabled={!page || empty || level === 0} onClick={() => setZoom(ZOOMS[level - 1])}>−</button>
          <output>{zoom} %</output>
          <button type="button" className="ghost" aria-label="Agrandir" disabled={!page || empty || level === ZOOMS.length - 1} onClick={() => setZoom(ZOOMS[level + 1])}>+</button>
          <button type="button" className="ghost" aria-label="Ajuster à la fenêtre" disabled={!page || empty} onClick={() => setZoom(100)}>Ajuster</button>
        </div>
      </div>
      {error ? <p className="error" role="alert">{error}</p>
        : !page ? <p role="status">Lecture du diagramme…</p>
        : empty ? <p className="empty">Cette page est vide.</p>
        : <Canvas name={name} page={page} zoom={zoom} />}
      <small>Aperçu simplifié en lecture seule · Les formes personnalisées et les liaisons peuvent différer de l’original.</small>
    </div>
  );
}
