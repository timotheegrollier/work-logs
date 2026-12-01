import { useEffect, useRef, useState } from 'react';
import type { Attachment } from '../lib';
import { readAttachmentBlob } from '../attachment-download';
import { extensionOf } from '../file-preview';
import { loadMesh } from '../three-d/load-mesh';
import { triangleCount, type Mesh } from '../three-d/mesh';
import { DEFAULT_DISTANCE, MeshRenderer } from '../three-d/renderer';

/**
 * Aperçu 3D d'une pièce jointe d'impression 3D (3MF, STL, OBJ), sans clic ni
 * dépendance : rendu WebGL maison, glisser pour orbiter, molette pour zoomer.
 * Les octets sont lus par `readAttachmentBlob` (rapatriés de Drive au besoin).
 */
export function ThreeDView({ file, className }: { file: Attachment; className?: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rendererRef = useRef<MeshRenderer | null>(null);
  const [mesh, setMesh] = useState<Mesh | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [webgl, setWebgl] = useState(true);
  const drag = useRef<{ x: number; y: number; pointerId: number } | null>(null);

  // Renderer WebGL : créé une fois, sur le canvas monté.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const renderer = new MeshRenderer(canvas);
    rendererRef.current = renderer;
    setWebgl(renderer.available);
    renderer.render();
    const observer = typeof ResizeObserver === 'function'
      ? new ResizeObserver(() => renderer.render())
      : null;
    observer?.observe(canvas);
    return () => { observer?.disconnect(); renderer.dispose(); rendererRef.current = null; };
  }, []);

  // Chargement + parsing du maillage.
  useEffect(() => {
    let alive = true;
    setLoading(true);
    setError('');
    setMesh(null);
    (async () => {
      const blob = await readAttachmentBlob(file);
      const bytes = new Uint8Array(await blob.arrayBuffer());
      const loaded = await loadMesh(bytes, file.filename);
      if (!alive) return;
      setMesh(loaded);
      const renderer = rendererRef.current;
      renderer?.setMesh(loaded);
      renderer?.render();
    })().catch((cause: Error) => { if (alive) setError(cause.message || 'Aperçu 3D impossible.'); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [file, file.filename, file.stored, file.driveFileId, file.id]);

  const render = () => rendererRef.current?.render();

  const onPointerDown = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const renderer = rendererRef.current;
    if (!renderer) return;
    drag.current = { x: event.clientX, y: event.clientY, pointerId: event.pointerId };
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const onPointerMove = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const renderer = rendererRef.current;
    const start = drag.current;
    if (!renderer || !start || start.pointerId !== event.pointerId) return;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    start.x = event.clientX;
    start.y = event.clientY;
    renderer.yaw += dx * 0.01;
    renderer.pitch = clamp(renderer.pitch + dy * 0.01, -1.5, 1.5);
    render();
  };
  const onPointerUp = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (drag.current?.pointerId === event.pointerId) drag.current = null;
    try { event.currentTarget.releasePointerCapture(event.pointerId); } catch { /* déjà relâché */ }
  };
  const onWheel = (event: React.WheelEvent<HTMLCanvasElement>) => {
    const renderer = rendererRef.current;
    if (!renderer) return;
    renderer.distance = clamp(renderer.distance * (event.deltaY > 0 ? 1.1 : 0.9), 1.4, 12);
    render();
  };
  const resetView = () => {
    const renderer = rendererRef.current;
    if (!renderer) return;
    renderer.yaw = 0.6;
    renderer.pitch = -0.5;
    renderer.distance = DEFAULT_DISTANCE;
    render();
  };

  const label = file.filename;
  return (
    <figure className={'threed-view' + (className ? ` ${className}` : '')} aria-label={`Aperçu 3D de ${label}`}>
      {/* En erreur, la zone 3D resterait vide : seul le message s'affiche. */}
      <div className="threed-stage" hidden={Boolean(error)}>
        <canvas
          ref={canvasRef}
          className="threed-canvas"
          role="img"
          aria-label={`Modèle 3D ${label} — glisser pour orbiter, molette pour zoomer`}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          onWheel={onWheel}
        />
        {loading && <span className="threed-status" role="status">Chargement du modèle 3D…</span>}
        {!loading && !error && !webgl && <span className="threed-status" role="status">Rendu 3D (WebGL) indisponible sur cet appareil.</span>}
      </div>
      <figcaption className="threed-caption">
        <span className="threed-format">{extensionOf(label).toUpperCase() || '3D'}</span>
        {mesh && <small>{triangleCount(mesh).toLocaleString('fr-FR')} triangles</small>}
        <button type="button" className="ghost threed-reset" onClick={resetView} disabled={!mesh}>Recentrer</button>
      </figcaption>
      {error && <p className="error threed-error" role="alert">Aperçu 3D impossible : {error}</p>}
    </figure>
  );
}

const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value));
