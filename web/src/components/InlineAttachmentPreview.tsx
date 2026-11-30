import { useEffect, useState } from 'react';
import { api, type Attachment } from '../lib';
import { readAttachmentBlob } from '../attachment-download';
import { previewKind } from '../file-preview';
import { ThreeDView } from './ThreeDView';

/**
 * Aperçu intégré sans clic : image, PDF, extrait de texte, modèle 3D. Renvoie
 * `null` pour les formats qui gardent l'aperçu au clic (`FileViewer`). Les
 * erreurs de chargement sont discrètes : la pièce reste listée et cliquable.
 */
export function InlineAttachmentPreview({ file }: { file: Attachment }) {
  const kind = previewKind(file);
  if (kind === 'image') {
    return (
      <div className="entry-file-inline is-image">
        <img src={api.previewUrl(file.stored)} alt={file.filename} loading="lazy" onError={(e) => { (e.currentTarget.parentElement as HTMLElement).hidden = true; }} />
      </div>
    );
  }
  if (kind === 'pdf') {
    return (
      <div className="entry-file-inline is-pdf">
        <iframe title={`Aperçu de ${file.filename}`} src={api.previewUrl(file.stored)} loading="lazy" />
      </div>
    );
  }
  if (kind === '3d') {
    return (
      <div className="entry-file-inline is-3d">
        <ThreeDView file={file} />
      </div>
    );
  }
  if (kind === 'text') {
    return <TextSnippet file={file} />;
  }
  return null;
}

function TextSnippet({ file }: { file: Attachment }) {
  const [snippet, setSnippet] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    setSnippet(null);
    readAttachmentBlob(file)
      .then((blob) => blob.text())
      .then((text) => { if (alive) setSnippet(text.slice(0, 600)); })
      .catch(() => { if (alive) setSnippet(null); });
    return () => { alive = false; };
  }, [file, file.stored, file.id]);
  if (snippet === null || snippet.trim() === '') return null;
  return (
    <div className="entry-file-inline is-text">
      <pre className="viewer-text">{snippet}</pre>
    </div>
  );
}
