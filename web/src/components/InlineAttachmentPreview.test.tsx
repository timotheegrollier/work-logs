import { render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, test, vi } from 'vitest';

vi.mock('../attachment-download', () => ({ readAttachmentBlob: vi.fn() }));
import { readAttachmentBlob } from '../attachment-download';
import { InlineAttachmentPreview } from './InlineAttachmentPreview';

const base = { id: 'at', stored: 's', mime: '', size: 1, entry_id: 'en', created_at: '' };

describe('aperçu intégré sans clic', () => {
  beforeEach(() => { vi.mocked(readAttachmentBlob).mockResolvedValue(new Blob(['x'])); });

  test('image affichée directement', () => {
    render(<InlineAttachmentPreview file={{ ...base, filename: 'photo.png' }} />);
    expect(screen.getByRole('img', { name: 'photo.png' })).toHaveAttribute('src', '/api/files/s/preview');
  });

  test('PDF dans une iframe', () => {
    render(<InlineAttachmentPreview file={{ ...base, filename: 'doc.pdf', mime: 'application/pdf' }} />);
    expect(screen.getByTitle('Aperçu de doc.pdf')).toHaveAttribute('src', '/api/files/s/preview');
  });

  test('extrait de texte', async () => {
    vi.mocked(readAttachmentBlob).mockResolvedValue(new Blob(['bonjour le monde']));
    render(<InlineAttachmentPreview file={{ ...base, filename: 'note.txt' }} />);
    await waitFor(() => expect(screen.getByText('bonjour le monde')).toBeInTheDocument());
  });

  test('fichier d’impression 3D → vue 3D', async () => {
    vi.mocked(readAttachmentBlob).mockResolvedValue(new Blob([new TextEncoder().encode('solid t\nfacet normal 0 0 1\nouter loop\nvertex 0 0 0\nvertex 1 0 0\nvertex 0 1 0\nendloop\nendfacet\nendsolid t')]));
    render(<InlineAttachmentPreview file={{ ...base, filename: 'piece.3mf', mime: 'model/3mf' }} />);
    await waitFor(() => expect(screen.getByRole('img', { name: /Modèle 3D piece\.3mf/ })).toBeInTheDocument());
  });

  test('format sans aperçu intégré → rien', () => {
    const { container } = render(<InlineAttachmentPreview file={{ ...base, filename: 'archive.zip' }} />);
    expect(container).toBeEmptyDOMElement();
  });
});
