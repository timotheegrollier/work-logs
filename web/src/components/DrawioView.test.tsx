import { expect, test } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { DrawioView } from './DrawioView';

const encode = (xml: string) => new TextEncoder().encode(xml);

test('une page illisible ou vide ne bloque pas la consultation du reste du fichier', async () => {
  const user = userEvent.setup();
  const bytes = encode(`<mxfile><diagram>invalide</diagram>
    <diagram><mxGraphModel><root/></mxGraphModel></diagram>
    <diagram><mxGraphModel><root>
      <mxCell vertex="1" value="Vérification"><mxGeometry width="150" height="50"/></mxCell>
    </root></mxGraphModel></diagram></mxfile>`);
  render(<DrawioView bytes={bytes} name="plan.drawio" />);
  expect(await screen.findByRole('alert')).toHaveTextContent('illisible');
  expect(screen.getByRole('button', { name: 'Agrandir' })).toBeDisabled();
  const select = screen.getByLabelText('Page du diagramme');
  await user.selectOptions(select, '1');
  expect(await screen.findByText('Cette page est vide.')).toBeVisible();
  await user.selectOptions(select, '2');
  expect(await screen.findByRole('img', { name: 'Diagramme plan.drawio' })).toHaveTextContent('Vérification');
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
});

test('les styles SVG et les images ne reprennent aucune URL du fichier', async () => {
  const bytes = encode(`<mxGraphModel background="url(https://invalid/fond)"><root>
    <mxCell vertex="1" value="Test" style="fillColor=url(https://invalid/1);strokeColor=url(https://invalid/2);fontColor=url(https://invalid/3);">
      <mxGeometry width="120" height="60"/>
    </mxCell>
    <mxCell vertex="1" style="image;image=https://invalid/photo.png;"><mxGeometry width="50" height="50"/></mxCell>
    <mxCell vertex="1" style="image;image=data:image/svg+xml;base64,PHN2Zy8+;"><mxGeometry width="50" height="50"/></mxCell>
    <mxCell vertex="1" style="image;image=data:image/png,iVBORw0KGgo="><mxGeometry width="50" height="50"/></mxCell>
  </root></mxGraphModel>`);
  render(<DrawioView bytes={bytes} name="plan.drawio" />);
  const svg = await screen.findByRole('img', { name: 'Diagramme plan.drawio' });
  expect(svg.outerHTML).not.toContain('https://invalid');
  expect(svg.querySelectorAll('image')).toHaveLength(1);
  expect(svg.querySelector('image')).toHaveAttribute('href', 'data:image/png;base64,iVBORw0KGgo=');
});
