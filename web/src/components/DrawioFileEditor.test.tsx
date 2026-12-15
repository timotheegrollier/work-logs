import { createRef } from 'react';
import { expect, test, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { DrawioFileEditor } from './DrawioFileEditor';
import type { FileEditorHandle } from '../file-formats';

const model = `<mxGraphModel><root><mxCell id="0"/><mxCell id="1" parent="0"/>
  <mxCell id="a" parent="1" vertex="1" value="Départ" style="rounded=1;html=1;fillColor=#DAEEF3;strokeColor=#6C8EBF;"><mxGeometry x="0" y="0" width="160" height="60" as="geometry"/></mxCell>
  <mxCell id="b" parent="1" vertex="1" value="Arrivée" style="ellipse;html=1;fillColor=#DCFCE7;strokeColor=#40A576;"><mxGeometry x="300" y="0" width="160" height="60" as="geometry"/></mxCell>
  <mxCell id="j" parent="1" vertex="1" value="" style="ellipse;fillColor=#ffffff;strokeColor=#526580;"><mxGeometry x="230" y="26" width="8" height="8" as="geometry"/></mxCell>
  <mxCell id="l1" parent="1" edge="1" source="a" target="b" value="Suite" style="html=1;endArrow=classic;strokeColor=#526580;"><mxGeometry relative="1" as="geometry"/></mxCell>
  </root></mxGraphModel>`;
const bytes = new TextEncoder().encode(`<mxfile><diagram name="Page">${model}</diagram></mxfile>`);

function setup(readOnly: string | null = null) {
  const handleRef = createRef<FileEditorHandle>();
  const onEdit = vi.fn();
  render(<DrawioFileEditor name="plan.drawio" bytes={bytes} initialDraft={null} readOnly={readOnly} onEdit={onEdit} handleRef={handleRef} />);
  return { handleRef, onEdit };
}

test('sélectionner une forme permet de la renommer, la recolorer et l’enregistrer', async () => {
  const user = userEvent.setup();
  const { handleRef, onEdit } = setup();
  const diagram = await screen.findByRole('img', { name: 'Diagramme plan.drawio' });
  expect(diagram).toHaveTextContent('Départ');
  expect(handleRef.current?.isDirty()).toBe(false);

  await user.click(screen.getByRole('button', { name: 'Forme Départ' }));
  const label = screen.getByLabelText('Texte de la forme');
  expect(label).toHaveValue('Départ');
  await user.clear(label);
  await user.type(label, 'Nouveau départ');
  fireEvent.change(screen.getByLabelText('Couleur de remplissage'), { target: { value: '#ff0000' } });
  await user.click(screen.getByRole('button', { name: 'Appliquer' }));

  expect(onEdit).toHaveBeenCalled();
  expect(handleRef.current?.isDirty()).toBe(true);
  const out = new TextDecoder().decode(await handleRef.current!.serialize());
  expect(out).toContain('Nouveau départ');
  expect(out).toContain('fillColor=#ff0000');
  expect(out).toContain('value="Arrivée"');
});

test('le clavier déplace la forme sélectionnée, glisser aussi', async () => {
  const user = userEvent.setup();
  const { handleRef } = setup();
  await screen.findByRole('img', { name: 'Diagramme plan.drawio' });
  const forme = screen.getByRole('button', { name: 'Forme Départ' });
  await user.click(forme);
  forme.focus();
  expect(screen.getByLabelText('Position X')).toHaveValue('0');
  await user.keyboard('{ArrowRight}{ArrowRight}');
  expect(screen.getByLabelText('Position X')).toHaveValue('20');

  fireEvent.pointerDown(forme, { button: 0, clientX: 10, clientY: 10 });
  fireEvent.pointerMove(window, { clientX: 25, clientY: 10 });
  fireEvent.pointerUp(window);
  expect(screen.getByLabelText('Position X')).toHaveValue('35');
  const out = new TextDecoder().decode(await handleRef.current!.serialize());
  expect(out).toContain('x="35"');
});

test('ajouter une forme, la relier puis annuler et rétablir', async () => {
  const user = userEvent.setup();
  const { handleRef } = setup();
  await screen.findByRole('img', { name: 'Diagramme plan.drawio' });

  await user.selectOptions(screen.getByLabelText('Forme à ajouter'), 'ellipse');
  await user.click(screen.getByRole('button', { name: 'Ajouter une forme' }));
  expect(screen.getByLabelText('Texte de la forme')).toHaveValue('Nouvelle forme');
  expect(screen.getByLabelText('Forme')).toHaveValue('ellipse');

  await user.click(screen.getByRole('button', { name: 'Forme Départ' }));
  await user.click(screen.getByRole('button', { name: 'Ajouter la liaison' }));
  expect(await screen.findByText(/vers « Arrivée »/)).toBeVisible();

  await user.click(screen.getByRole('button', { name: 'Annuler' }));
  expect(screen.getByRole('button', { name: 'Forme Départ' })).toBeVisible();
  let out = new TextDecoder().decode(await handleRef.current!.serialize());
  expect(out).toContain('Nouvelle forme');
  expect(out).not.toContain('wl-lien');

  await user.click(screen.getByRole('button', { name: 'Rétablir' }));
  out = new TextDecoder().decode(await handleRef.current!.serialize());
  expect(out).toContain('wl-lien');
});

test('supprimer une liaison puis une forme fait disparaître leurs cellules', async () => {
  const user = userEvent.setup();
  const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);
  const { handleRef } = setup();
  await screen.findByRole('img', { name: 'Diagramme plan.drawio' });

  await user.click(document.querySelector('[data-edge-id="l1"]')!);
  expect(screen.getByLabelText('Texte de la liaison')).toHaveValue('Suite');
  await user.click(screen.getByRole('button', { name: 'Supprimer la liaison' }));
  let out = new TextDecoder().decode(await handleRef.current!.serialize());
  expect(out).not.toContain('id="l1"');

  await user.click(screen.getByRole('button', { name: 'Forme Arrivée' }));
  await user.click(screen.getByRole('button', { name: 'Supprimer la forme' }));
  out = new TextDecoder().decode(await handleRef.current!.serialize());
  expect(out).not.toContain('Arrivée');
  expect(confirm).toHaveBeenCalled();
  confirm.mockRestore();
});

test('une liaison se retourne et ses pointes se règlent des deux côtés', async () => {
  const user = userEvent.setup();
  const { handleRef } = setup();
  await screen.findByRole('img', { name: 'Diagramme plan.drawio' });

  await user.click(document.querySelector('[data-edge-id="l1"]')!);
  expect(screen.getByText(/De « Départ » vers « Arrivée »/)).toBeVisible();
  await user.click(screen.getByRole('button', { name: 'Inverser le sens' }));
  expect(screen.getByText(/De « Arrivée » vers « Départ »/)).toBeVisible();

  await user.selectOptions(screen.getByLabelText('Pointe au départ'), 'block');
  await user.selectOptions(screen.getByLabelText('Pointe à l’arrivée'), 'open');
  fireEvent.change(screen.getByLabelText('Couleur de la flèche'), { target: { value: '#ff0000' } });
  const out = new TextDecoder().decode(await handleRef.current!.serialize());
  expect(out).toMatch(/source="b" target="a"/);
  expect(out).toContain('startArrow=block');
  expect(out).toContain('endArrow=open');
  expect(out).toContain('strokeColor=#ff0000');
});

test('un point de passage s’ajoute, se glisse, se retire, puis le trajet redevient automatique', async () => {
  const user = userEvent.setup();
  const { handleRef } = setup();
  await screen.findByRole('img', { name: 'Diagramme plan.drawio' });

  await user.click(document.querySelector('[data-edge-id="l1"]')!);
  await user.click(screen.getByRole('button', { name: 'Ajouter un point' }));
  const handle = document.querySelector('[data-waypoint-index="0"]')!;
  expect(handle).not.toBeNull();
  const beforeX = Number(handle.getAttribute('cx'));

  fireEvent.pointerDown(handle, { button: 0, clientX: 0, clientY: 0 });
  fireEvent.pointerMove(window, { clientX: 30, clientY: 20 });
  fireEvent.pointerUp(window);
  expect(Number(document.querySelector('[data-waypoint-index="0"]')!.getAttribute('cx'))).toBe(beforeX + 30);

  await user.click(screen.getByRole('button', { name: 'Retirer le point' }));
  expect(document.querySelector('[data-waypoint-index="0"]')).toBeNull();

  await user.click(screen.getByRole('button', { name: 'Ajouter un point' }));
  expect(document.querySelector('[data-waypoint-index="0"]')).not.toBeNull();
  await user.click(screen.getByRole('button', { name: 'Trajet automatique' }));
  expect(document.querySelector('[data-waypoint-index="0"]')).toBeNull();
  const out = new TextDecoder().decode(await handleRef.current!.serialize());
  expect(out).not.toContain('as="points"');
});

test('une branche part du carrefour d’une flèche, et une jonction minuscule se sélectionne', async () => {
  const user = userEvent.setup();
  const { handleRef } = setup();
  await screen.findByRole('img', { name: 'Diagramme plan.drawio' });

  // La jonction de 8 px reçoit un point visible et une zone de clic élargie en édition.
  expect(document.querySelector('[data-node-id="j"] circle')).not.toBeNull();
  await user.click(screen.getByRole('button', { name: 'Forme sans texte' }));
  expect(screen.getByText('Forme sélectionnée')).toBeVisible();

  await user.click(document.querySelector('[data-edge-id="l1"]')!);
  await user.selectOptions(screen.getByLabelText('Origine de la branche'), 'b');
  await user.selectOptions(screen.getByLabelText('Forme de branchement'), 'a');
  await user.click(screen.getByRole('button', { name: 'Ajouter la branche' }));
  expect(screen.getByText(/De « Arrivée » vers « Départ »/)).toBeVisible();
  const out = new TextDecoder().decode(await handleRef.current!.serialize());
  expect(out).toMatch(/source="b" target="a"/);
});

test('en lecture seule, l’éditeur rend l’aperçu sans commandes d’édition', async () => {
  setup('Règle d’abord le conflit.');
  const diagram = await screen.findByRole('img', { name: 'Diagramme plan.drawio' });
  expect(diagram).toHaveTextContent('Départ');
  expect(screen.queryByRole('button', { name: 'Ajouter une forme' })).not.toBeInTheDocument();
  expect(screen.queryByLabelText('Texte de la forme')).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: /Forme Départ/ })).not.toBeInTheDocument();
});
