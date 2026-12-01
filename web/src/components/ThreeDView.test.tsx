import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import type { Attachment } from '../lib';

vi.mock('../attachment-download', () => ({ readAttachmentBlob: vi.fn() }));
import { readAttachmentBlob } from '../attachment-download';
import { ThreeDView } from './ThreeDView';

const STL = 'solid t\nfacet normal 0 0 1\nouter loop\nvertex 0 0 0\nvertex 1 0 0\nvertex 0 1 0\nendloop\nendfacet\nendsolid t';

const file: Attachment = {
  id: 'at_1', filename: 'piece.stl', stored: 'x_piece.stl', mime: 'model/stl', size: 200, entry_id: 'en', created_at: '',
};

describe('ThreeDView', () => {
  beforeEach(() => {
    vi.mocked(readAttachmentBlob).mockResolvedValue(new Blob([new TextEncoder().encode(STL)]));
  });

  test('rend un canvas 3D sans clic et compte les triangles', async () => {
    render(<ThreeDView file={file} />);
    expect(screen.getByRole('img', { name: /Modèle 3D piece\.stl/ })).toBeInTheDocument();
    await waitFor(() => expect(screen.getByText(/1 triangle/)).toBeInTheDocument());
    expect(screen.getByText('STL')).toBeInTheDocument();
    expect(readAttachmentBlob).toHaveBeenCalled();
  });

  test('bouton Recentrer', async () => {
    const user = userEvent.setup();
    render(<ThreeDView file={file} />);
    const reset = screen.getByRole('button', { name: 'Recentrer' });
    await waitFor(() => expect(reset).toBeEnabled());
    await user.click(reset); // pas de crash
  });

  test('erreur de chargement affichée, sans crash', async () => {
    vi.mocked(readAttachmentBlob).mockRejectedValue(new Error('introuvable'));
    render(<ThreeDView file={file} />);
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('introuvable'));
    // Pas de zone 3D vide à côté du message.
    expect(screen.queryByRole('img', { name: /Modèle 3D piece\.stl/ })).not.toBeInTheDocument();
  });
});
