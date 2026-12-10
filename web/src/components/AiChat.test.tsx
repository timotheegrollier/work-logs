import { useRef, type ComponentProps } from 'react';
import { afterEach, describe, expect, onTestFinished, test, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { applyChatProposal, askAssistant, type ChatAnswer, type ChatProposal } from '../ai-chat';
import { AiCancelled, BROWSER_AI_ENDPOINT, BROWSER_AI_MODEL, saveAiSettings } from '../ai-suggest';
import * as attachmentDownload from '../attachment-download';
import { api, type Attachment, type Entry, type EntrySummary, type Task } from '../lib';
import { pngImage } from '../test/docx-fixture';
import { AiChat } from './AiChat';

vi.mock('../ai-chat', async (importOriginal) => ({
  ...await importOriginal<typeof import('../ai-chat')>(),
  askAssistant: vi.fn(),
  applyChatProposal: vi.fn(),
}));
const ask = vi.mocked(askAssistant);
const applyProposal = vi.mocked(applyChatProposal);

afterEach(() => {
  vi.resetAllMocks();
  localStorage.clear();
});

const answer = (patch: Partial<ChatAnswer> = {}): ChatAnswer => ({ reply: 'Réponse de l’assistant.', notice: '', tasks: [], documents: [], proposals: [], usedAi: true, ...patch });
const createTask = (title: string): ChatProposal => ({ kind: 'create_task', title, priority: 'normal', status: 'todo', due_date: null, project_id: null, label: `Créer la tâche « ${title} »` });
const task = { id: 'tk_1', title: 'Réparer la pompe', status: 'doing' } as Task;
const documentSummary = { id: 'en_1', title: 'Réglage de la pompe', kind: 'note' } as EntrySummary;
const onChanged = vi.fn();
const onClose = vi.fn();
const onTask = vi.fn();
const onAppliedTask = vi.fn();
const onDocument = vi.fn();
const onSharedDocument = vi.fn();

/** `App` en réduction : le contrôleur reste monté quand son dialogue se ferme. */
function Host({ open = true, ...props }: { open?: boolean } & Partial<ComponentProps<typeof AiChat>>) {
  const opener = useRef<HTMLButtonElement>(null);
  return <>
    <button ref={opener}>Ouvrir</button>
    <AiChat open={open} projectId="pj_1" openTitle="Note ouverte" compact={false} opener={opener} onClose={onClose} onChanged={onChanged} onTask={onTask} onAppliedTask={onAppliedTask} onDocument={onDocument} onSharedDocument={onSharedDocument} {...props} />
  </>;
}

const dialog = () => screen.getByRole('dialog', { name: 'Assistant IA' });
const workspace = () => within(dialog());
const conversations = () => within(workspace().getByRole('navigation', { name: 'Conversations' }));
const pane = (id: string) => workspace().getByRole('region', { name: `Conversation ${id}` });
const chat = () => {
  const selected = workspace().queryByRole('navigation')?.querySelector('[aria-current="true"]')?.getAttribute('aria-label');
  const id = /^Conversation (\d+)/.exec(selected ?? '')?.[1];
  return within(id ? pane(id) : workspace().getByRole('region', { name: /^Conversation \d+/ }));
};
const log = () => within(chat().getByRole('log'));
const field = () => chat().getByRole('textbox', { name: 'Message pour l’assistant' });
const newConversation = () => fireEvent.click(conversations().getByRole('button', { name: 'Nouvelle conversation' }));
const switchConversation = (id: string) => fireEvent.click(conversations().getByRole('button', { name: new RegExp(`^Conversation ${id}(?: ·|$)`) }));
function say(text: string) {
  fireEvent.change(field(), { target: { value: text } });
  fireEvent.keyDown(field(), { key: 'Enter' });
}
/** Une demande qui n'aboutit qu'à `resolve`, ou à son signal d'arrêt. */
function pendingAnswer() {
  let resolve!: (value: ChatAnswer) => void;
  let reject!: (cause: Error) => void;
  ask.mockImplementationOnce((settings) => new Promise<ChatAnswer>((done, fail) => {
    resolve = done;
    reject = fail;
    settings.signal?.addEventListener('abort', () => fail(new AiCancelled()));
  }));
  return { resolve: (value: ChatAnswer) => act(async () => resolve(value)), reject: (cause: Error) => act(async () => reject(cause)) };
}
/** Une demande qui expose l'aperçu du flux avant sa réponse complète. */
function streamingAnswer() {
  let partial!: (text: string) => void;
  let resolve!: (value: ChatAnswer) => void;
  ask.mockImplementationOnce((settings, input) => new Promise<ChatAnswer>((done, fail) => {
    partial = (text) => input.onPartial?.(text);
    resolve = done;
    settings.signal?.addEventListener('abort', () => fail(new AiCancelled()));
  }));
  return {
    partial: (text: string) => act(async () => partial(text)),
    resolve: (value: ChatAnswer) => act(async () => resolve(value)),
  };
}
async function answered(value: ChatAnswer, question = 'Une question') {
  ask.mockResolvedValueOnce(value);
  say(question);
  await chat().findByText(value.reply);
}
const proposalButton = (name: string) => chat().getByRole('button', { name });

describe('assistant : conversation', () => {
  test('le pied du panneau nomme le dernier modèle choisi par le Worker', () => {
    render(<Host />);
    const usage = document.querySelector('.ai-chat-usage')!;
    expect(usage).not.toHaveTextContent('Dernier modèle utilisé');
    act(() => { window.dispatchEvent(new CustomEvent('worklogs:ai-used', { detail: { model: 'gemini-3.5-flash-lite' } })); });
    expect(usage).toHaveTextContent('Dernier modèle utilisé : Gemini 3.5 Flash-Lite');
  });

  test('le pied du panneau indique une IA locale sans compteur', () => {
    saveAiSettings({ endpoint: BROWSER_AI_ENDPOINT, model: BROWSER_AI_MODEL, key: '', profile: '' });
    render(<Host />);
    const usage = document.querySelector('.ai-chat-usage')!;
    expect(usage).toHaveTextContent('IA sur cet appareil · sans quota quotidien');
    expect(usage).not.toHaveTextContent('requêtes');
  });

  test('l’historique garde ce qui était affiché, dans l’ordre de l’écran : « et la deuxième ? » a un référent', async () => {
    render(<Host />);
    const other = { ...documentSummary, id: 'en_2', title: 'Vidange' };
    await answered(answer({ reply: 'Voici.', tasks: [task], documents: [documentSummary, other], proposals: [createTask('A')] }), 'Où en est la pompe ?');
    await answered(answer({ reply: 'Ensuite.' }), 'Et la deuxième ?');
    expect(ask.mock.calls.at(-1)![1].history[1].text).toBe('[proposée] Créer la tâche « A »\n[affiché] « Réparer la pompe »\n[affiché] « Réglage de la pompe »\n[affiché] « Vidange »\nVoici.');
  });

  test('le prompt se copie séparément de la réponse, se relit en texte et reste disponible pour la relance', async () => {
    const user = userEvent.setup();
    const reply = 'Commence par repérer le regroupement des devis.';
    const agentPrompt = 'Inspecte la page Devis.\n\n1. Sépare les devis.\n2. Allège le panneau repliable.\nExemple littéral <img src="exemple.png">';
    render(<Host />);
    await answered(answer({ reply, agentPrompt }), 'Modifier la page Devis.');

    const summary = chat().getByText('Prompt pour ton agent');
    const preview = summary.closest('details')!;
    expect(preview).not.toHaveAttribute('open');
    await user.click(chat().getByRole('button', { name: 'Copier le prompt' }));
    expect(await navigator.clipboard.readText()).toBe(agentPrompt);
    expect(chat().getByRole('button', { name: 'Prompt copié' })).toBeVisible();

    await user.click(summary);
    expect(preview).toHaveAttribute('open');
    expect(preview.querySelector('pre')?.textContent).toBe(agentPrompt);
    expect(preview.querySelector('img')).toBeNull();
    await user.click(chat().getByRole('button', { name: 'Copier la réponse' }));
    expect(await navigator.clipboard.readText()).toBe(reply);

    await answered(answer({ reply: 'Je le raccourcis.' }), 'Raccourcis le prompt.');
    expect(ask.mock.calls.at(-1)![1].history[1]).toMatchObject({ role: 'assistant', text: reply, agentPrompt });
  });

  test('Entrée envoie, Maj+Entrée va à la ligne et la réponse affiche du Markdown assaini', async () => {
    render(<Host />);
    expect(field()).toHaveFocus();
    fireEvent.change(field(), { target: { value: 'Première ligne' } });
    fireEvent.keyDown(field(), { key: 'Enter', shiftKey: true });
    expect(ask).not.toHaveBeenCalled();

    ask.mockResolvedValueOnce(answer({
      reply: '## Prochaines étapes\n\n- **Commander le joint**\n- [Guide](https://exemple.test/guide)\n\n<img src=x onerror=alert(1)> ![image](https://exemple.test/x.png)\n\n[Lien trompeur](/api/export)',
      notice: '1 action écartée : statut inconnu.',
    }));
    fireEvent.keyDown(field(), { key: 'Enter' });
    expect(await log().findByRole('heading', { name: 'Prochaines étapes' })).toBeInTheDocument();
    expect(log().getByText('Commander le joint').tagName).toBe('STRONG');
    expect(log().getByRole('link', { name: 'Guide' })).toHaveAttribute('rel', 'noopener noreferrer');
    expect(log().getByText('Lien trompeur')).not.toHaveAttribute('href');
    expect(dialog().querySelector('img')).toBeNull();
    expect(chat().getByText('1 action écartée : statut inconnu.')).toBeInTheDocument();
    expect(field()).toHaveValue('');
    expect(ask).toHaveBeenCalledOnce();
    expect(ask.mock.calls[0][1]).toMatchObject({ text: 'Première ligne', history: [], projectId: 'pj_1', openTitle: 'Note ouverte', needsConversationTitle: true });
  });

  test('Entrée pendant une composition IME n’envoie pas', () => {
    render(<Host />);
    fireEvent.change(field(), { target: { value: 'にほん' } });
    fireEvent.keyDown(field(), { key: 'Enter', isComposing: true });
    expect(ask).not.toHaveBeenCalled();
    expect(field()).toHaveValue('にほん');
  });

  test('Envoie une pièce seule et signale une adresse invalide avant de l’ajouter', async () => {
    render(<Host />);
    fireEvent.click(chat().getByRole('button', { name: 'Joindre un lien' }));
    const link = chat().getByRole('textbox', { name: 'Adresse du lien' });
    fireEvent.change(link, { target: { value: 'file:///etc/passwd' } });
    fireEvent.keyDown(link, { key: 'Enter' });
    expect(chat().getByRole('alert')).toBeInTheDocument();
    expect(ask).not.toHaveBeenCalled();
    fireEvent.change(link, { target: { value: 'https://example.org/guide' } });
    fireEvent.keyDown(link, { key: 'Enter' });
    expect(chat().queryByRole('alert')).not.toBeInTheDocument();
    const response = answer();
    ask.mockResolvedValueOnce(response);
    fireEvent.click(chat().getByRole('button', { name: 'Envoyer' }));
    await chat().findByText(response.reply);
    expect(ask.mock.calls[0][1]).toMatchObject({
      text: '',
      attachments: [{ kind: 'link', name: 'https://example.org/guide' }],
    });
  });

  test('garde un fichier que l’assistant ne sait pas lire et l’envoie comme pièce non lue', async () => {
    render(<Host />);
    const input = chat().getByLabelText('Fichiers à joindre');
    fireEvent.change(input, { target: { files: [new File([new Uint8Array([0x50, 0x4b, 0x03, 0x04])], 'revue.pptx')] } });
    const draft = await chat().findByRole('list', { name: 'Pièces jointes du brouillon' });
    expect(await within(draft).findByText('revue.pptx')).toBeInTheDocument();
    expect(within(draft).getByText('Non lu')).toBeInTheDocument();
    const response = answer();
    ask.mockResolvedValueOnce(response);
    fireEvent.click(chat().getByRole('button', { name: 'Envoyer' }));
    expect(await chat().findByText(response.reply)).toBeInTheDocument();
    expect(ask.mock.calls[0][1].attachments).toEqual([expect.objectContaining({ kind: 'file', name: 'revue.pptx' })]);
  });

  test('le titre proposé pour le sujet s’affiche dans la liste et reste stable', async () => {
    render(<Host />);
    await answered(answer({ conversationTitle: 'Atelier · Entretien de la pompe' }), 'Peux-tu me dire où on en est ?');
    expect(conversations().getByRole('button', { name: 'Conversation 1 · Atelier · Entretien de la pompe' })).toBeInTheDocument();
    expect(chat().getByRole('heading', { name: 'Atelier · Entretien de la pompe' })).toBeInTheDocument();
    await answered(answer({ reply: 'Le joint est commandé.', conversationTitle: 'Commande du joint' }), 'Et le joint ?');
    expect(ask.mock.calls[1][1].needsConversationTitle).toBeUndefined();
    expect(chat().getByRole('heading', { name: 'Atelier · Entretien de la pompe' })).toBeInTheDocument();
  });

  test('la catégorie filtrée accompagne la demande', async () => {
    render(<Host categoryId="ct_devis" />);
    await answered(answer());
    expect(ask.mock.calls[0][1].categoryId).toBe('ct_devis');
  });

  test('« Envoyer » n’accepte ni un message vide, ni un second envoi pendant l’attente', async () => {
    render(<Host />);
    const send = chat().getByRole('button', { name: 'Envoyer' });
    expect(send).toBeDisabled();
    fireEvent.keyDown(field(), { key: 'Enter' });
    expect(ask).not.toHaveBeenCalled();

    const pending = pendingAnswer();
    say('Une question');
    expect(chat().getByRole('status')).toHaveTextContent('L’assistant cherche');
    fireEvent.change(field(), { target: { value: 'La suivante' } });
    expect(chat().queryByRole('button', { name: 'Envoyer' })).not.toBeInTheDocument();
    expect(chat().getByRole('button', { name: 'Arrêter la demande IA' })).toBeEnabled();
    fireEvent.keyDown(field(), { key: 'Enter' });
    expect(ask).toHaveBeenCalledOnce();
    expect(field()).toHaveValue('La suivante');
    await pending.resolve(answer());
    expect(chat().queryByRole('status')).not.toBeInTheDocument();
  });

  test('affiche le texte du flux, puis le remplace par la réponse complète', async () => {
    render(<Host />);
    const pending = streamingAnswer();
    say('Résume la réunion');
    await waitFor(() => expect(ask).toHaveBeenCalledOnce());
    await pending.partial('**Le compte rendu**');
    expect(log().getByText('Le compte rendu').tagName).toBe('STRONG');
    expect(chat().getByRole('status')).toHaveTextContent('Rédaction de la réponse…');
    await pending.partial('**Le compte rendu** est presque prêt.');
    expect(await log().findByText('est presque prêt.', { exact: false })).toBeVisible();
    await pending.resolve(answer({ reply: 'Le compte rendu est prêt.' }));
    expect(await log().findByText('Le compte rendu est prêt.')).toBeInTheDocument();
    expect(log().queryByText('Le compte rendu')).not.toBeInTheDocument();
  });

  test('un repli local garde les résultats et permet de relancer la même demande', async () => {
    render(<Host />);
    await answered(answer({ reply: 'La recherche locale a trouvé un document.', notice: 'Service WorkLogs indisponible.', usedAi: false }), 'Retrouve le planning');
    expect(chat().getByRole('status')).toHaveTextContent('Service WorkLogs indisponible.');
    ask.mockResolvedValueOnce(answer({ reply: 'Le planning est prêt.' }));
    fireEvent.click(chat().getByRole('button', { name: 'Réessayer la demande' }));
    expect(await log().findByText('Le planning est prêt.')).toBeVisible();
    expect(ask.mock.calls[1][1].text).toBe('Retrouve le planning');
    expect(log().queryByText('La recherche locale a trouvé un document.')).not.toBeInTheDocument();
  });

  test('l’historique ne contient que les échanges où le modèle a répondu', async () => {
    render(<Host />);
    await answered(answer({ reply: 'Première réponse.' }), 'Question 1');
    await answered(answer({ reply: 'Recherche locale : 0 résultat.', usedAi: false, notice: 'Clé IA absente.' }), 'Question locale');
    pendingAnswer();
    say('Question coupée');
    fireEvent.click(chat().getByRole('button', { name: 'Arrêter la demande IA' }));
    await chat().findByText('Demande arrêtée.');

    await answered(answer({ reply: 'Deuxième réponse.' }), 'Question 2');
    expect(ask.mock.calls.at(-1)![1].history).toEqual([{ role: 'user', text: 'Question 1' }, { role: 'assistant', text: 'Première réponse.' }]);
  });

  test('« Arrêter » rend le champ, garde le brouillon et permet de réessayer le même message', async () => {
    render(<Host />);
    pendingAnswer();
    say('Une question');
    fireEvent.change(field(), { target: { value: 'Une autre idée' } });
    const signal = ask.mock.calls[0][0].signal!;
    expect(signal.aborted).toBe(false);
    fireEvent.click(chat().getByRole('button', { name: 'Arrêter la demande IA' }));
    expect(signal.aborted).toBe(true);
    expect(await chat().findByText('Demande arrêtée.')).toBeInTheDocument();
    expect(chat().queryByRole('alert')).not.toBeInTheDocument();
    expect(chat().queryByRole('button', { name: 'Arrêter la demande IA' })).not.toBeInTheDocument();
    expect(field()).toHaveFocus();
    expect(log().getByText('Une question')).toBeInTheDocument();
    ask.mockResolvedValueOnce(answer());
    fireEvent.click(chat().getByRole('button', { name: 'Réessayer la demande' }));
    expect(await log().findByText('Réponse de l’assistant.')).toBeInTheDocument();
    expect(ask.mock.calls[1][1].text).toBe('Une question');
    expect(field()).toHaveValue('Une autre idée');
  });

  test('une erreur de lecture s’affiche dans le journal', async () => {
    render(<Host />);
    const pending = pendingAnswer();
    say('Une question');
    await pending.reject(new Error('Impossible de lire tes tâches et tes notes : réessaie.'));
    expect(chat().getByRole('alert')).toHaveTextContent('Impossible de lire tes tâches');
    expect(chat().getByRole('button', { name: 'Envoyer' })).toBeDisabled();
  });

  const starterTexts = () => within(chat().getByRole('list', { name: 'Demandes suggérées' })).getAllByRole('button').map(({ textContent }) => textContent);

  test('une demande suggérée part au clic, sans passer par le champ', async () => {
    render(<Host />);
    ask.mockResolvedValueOnce(answer({ reply: 'Deux tâches sont en retard.' }));
    const [prompt] = starterTexts();
    fireEvent.click(within(chat().getByRole('list', { name: 'Demandes suggérées' })).getByRole('button', { name: prompt! }));
    expect(await chat().findByText('Deux tâches sont en retard.')).toBeVisible();
    expect(ask).toHaveBeenCalledTimes(1);
    expect(ask.mock.calls[0][1].text).toBe(prompt);
    expect(field()).toHaveValue('');
    expect(chat().queryByRole('list', { name: 'Demandes suggérées' })).not.toBeInTheDocument();
  });

  test('les suggestions viennent de la note ouverte et des tâches du projet, et changent à la demande comme à chaque nouveau fil', () => {
    const tasks = [
      { ...task, id: 'tk_2', title: 'Réparer la pompe', status: 'doing', project_id: 'pj_1' },
      { ...task, id: 'tk_3', title: 'Tâche d’un autre projet', status: 'doing', project_id: 'pj_2' },
    ] as Task[];
    render(<Host tasks={tasks} projectName="Atelier" />);
    const first = starterTexts();
    expect(first).toHaveLength(4);
    expect(first.slice(0, 2).every((text) => /Note ouverte|Atelier|Réparer la pompe/.test(text!))).toBe(true);
    expect(first.join(' ')).not.toContain('autre projet');
    fireEvent.click(chat().getByRole('button', { name: 'Proposer d’autres demandes' }));
    const second = starterTexts();
    expect(second).toHaveLength(4);
    expect(second.filter((text) => first.includes(text))).toEqual([]);
    newConversation();
    expect(starterTexts().filter((text) => second.includes(text))).toEqual([]);
    // Le tirage est local : aucune demande ne part au modèle.
    expect(ask).not.toHaveBeenCalled();
  });

  test('« Régénérer » rejoue la dernière demande sans lui donner sa première réponse en historique', async () => {
    render(<Host />);
    await answered(answer({ reply: 'Première version.' }), 'Fais le point');
    ask.mockResolvedValueOnce(answer({ reply: 'Seconde version.' }));
    fireEvent.click(chat().getByRole('button', { name: 'Régénérer la réponse' }));
    expect(await chat().findByText('Seconde version.')).toBeVisible();
    expect(chat().queryByText('Première version.')).not.toBeInTheDocument();
    expect(log().getAllByRole('group', { name: 'Ton message' })).toHaveLength(1);
    expect(ask.mock.calls[1][1]).toMatchObject({ text: 'Fais le point', history: [] });
  });

  test('une réponse dont une action est appliquée ne se régénère pas', async () => {
    render(<Host />);
    applyProposal.mockResolvedValueOnce({ taskId: 'tk_9' });
    await answered(answer({ proposals: [createTask('Relancer le fournisseur')] }), 'Crée la tâche');
    expect(chat().getByRole('button', { name: 'Régénérer la réponse' })).toBeInTheDocument();
    fireEvent.click(chat().getByRole('button', { name: 'Appliquer : Créer la tâche « Relancer le fournisseur »' }));
    await waitFor(() => expect(chat().queryByRole('button', { name: 'Régénérer la réponse' })).not.toBeInTheDocument());
  });

  test('les suites proposées après une réponse partent d’un clic, sous la dernière réponse seulement', async () => {
    render(<Host />);
    await answered(answer({ reply: 'La pompe attend une pièce.', suggestions: ['Relance le fournisseur', 'Mets la tâche en priorité haute'] }), 'Alors ?');
    const followUps = chat().getByRole('list', { name: 'Suites suggérées' });
    expect(within(followUps).getAllByRole('button').map((button) => button.textContent)).toEqual(['Relance le fournisseur', 'Mets la tâche en priorité haute']);
    const pending = pendingAnswer();
    fireEvent.click(within(followUps).getByRole('button', { name: 'Relance le fournisseur' }));
    expect(ask.mock.calls.at(-1)![1].text).toBe('Relance le fournisseur');
    // Pendant la demande, puis sous une réponse qui n'en propose pas : plus de suites affichées.
    expect(chat().queryByRole('list', { name: 'Suites suggérées' })).not.toBeInTheDocument();
    await pending.resolve(answer({ reply: 'Message prêt.' }));
    expect(chat().queryByRole('list', { name: 'Suites suggérées' })).not.toBeInTheDocument();
  });

  test('une demande échouée se repose avec le même texte et efface l’alerte', async () => {
    render(<Host />);
    const pending = pendingAnswer();
    say('Où en est la pompe ?');
    await pending.reject(new Error('Réseau coupé.'));
    ask.mockResolvedValueOnce(answer({ reply: 'La pompe est réparée.' }));
    fireEvent.click(chat().getByRole('button', { name: 'Réessayer la demande' }));
    expect(await chat().findByText('La pompe est réparée.')).toBeInTheDocument();
    expect(ask).toHaveBeenCalledTimes(2);
    expect(ask.mock.calls[1][1]).toMatchObject({ text: 'Où en est la pompe ?' });
    expect(chat().queryByRole('alert')).not.toBeInTheDocument();
    expect(log().getAllByText('Où en est la pompe ?')).toHaveLength(1);
    expect(chat().getByRole('log')).toHaveAttribute('aria-busy', 'false');
  });

  test('refermer laisse finir la demande en arrière-plan et garde le brouillon', async () => {
    const view = render(<Host />);
    const pending = pendingAnswer();
    say('Une question');
    const signal = ask.mock.calls[0][0].signal!;
    fireEvent.change(field(), { target: { value: 'Brouillon à garder' } });

    view.rerender(<Host open={false} />);
    expect(signal.aborted).toBe(false);
    expect(screen.getByRole('button', { name: 'Ouvrir' })).toHaveFocus();
    await pending.resolve(answer({ reply: 'Finie en arrière-plan.' }));

    view.rerender(<Host />);
    expect(log().getByText('Une question')).toBeInTheDocument();
    expect(chat().getByText('Finie en arrière-plan.')).toBeInTheDocument();
    expect(field()).toHaveValue('Brouillon à garder');
  });

  test('une seule conversation s’affiche et les autres travaillent en arrière-plan, avec leurs brouillons et historiques', async () => {
    const view = render(<Host openEntryId="en_1" />);
    await answered(answer({ reply: 'Un premier échange.' }), 'Question A');
    const first = pendingAnswer();
    say('Suite de A');
    const progressA = ask.mock.calls[1][1].onProgress;
    act(() => progressA?.('Lecture de la note A…'));
    fireEvent.change(field(), { target: { value: 'Brouillon de A' } });
    const firstSignal = ask.mock.calls[1][0].signal!;
    expect(ask.mock.calls[1][1]).toMatchObject({
      projectId: 'pj_1', openEntryId: 'en_1',
      history: [{ role: 'user', text: 'Question A' }, { role: 'assistant', text: 'Un premier échange.' }],
    });

    newConversation();
    view.rerender(<Host projectId="pj_2" openEntryId="en_2" />);
    expect(workspace().getAllByRole('region', { name: /^Conversation \d/ })).toHaveLength(1);
    expect(workspace().queryByRole('region', { name: 'Conversation 1' })).not.toBeInTheDocument();
    expect(field()).toHaveValue('');
    expect(chat().queryByText('Un premier échange.')).not.toBeInTheDocument();
    const second = pendingAnswer();
    say('Question B');
    act(() => ask.mock.calls[2][1].onProgress?.('Recherche dans le dossier B…'));
    const secondSignal = ask.mock.calls[2][0].signal!;
    expect(ask.mock.calls[2][1]).toMatchObject({ projectId: 'pj_2', openEntryId: 'en_2', history: [] });
    expect(firstSignal.aborted).toBe(false);
    expect(workspace().getByText('2 conversations en cours')).toBeInTheDocument();
    expect(within(pane('2')).getByRole('status')).toHaveTextContent('Recherche dans le dossier B…');
    expect(conversations().getAllByText('Recherche en cours')).toHaveLength(2);
    fireEvent.change(field(), { target: { value: 'Brouillon de B' } });

    await second.resolve(answer({ reply: 'B a fini.' }));
    expect(chat().getByText('B a fini.')).toBeInTheDocument();
    const activityB = chat().getByText('Étapes de l’assistant').closest('details')!;
    expect(activityB).not.toHaveAttribute('open');
    expect(activityB).toHaveTextContent('Recherche dans le dossier B…');
    expect(activityB).not.toHaveTextContent('Lecture de la note A…');
    expect(workspace().getByText('1 conversation en cours')).toBeInTheDocument();
    expect(within(pane('2')).queryByRole('status')).not.toBeInTheDocument();
    switchConversation('1');
    expect(field()).toHaveValue('Brouillon de A');
    expect(field()).toHaveFocus();
    expect(chat().getByRole('status')).toHaveTextContent('Lecture de la note A…');
    expect(chat().queryByText('B a fini.')).not.toBeInTheDocument();
    switchConversation('2');
    await first.resolve(answer({ reply: 'A a fini.' }));
    expect(chat().getByText('B a fini.')).toBeInTheDocument();
    expect(chat().queryByText('A a fini.')).not.toBeInTheDocument();
    expect(conversations().queryByText('Recherche en cours')).not.toBeInTheDocument();
    expect(firstSignal.aborted).toBe(false);
    switchConversation('1');
    expect(chat().getByText('A a fini.')).toBeInTheDocument();
    expect(chat().getByText('Étapes de l’assistant').closest('details')).toHaveTextContent('Lecture de la note A…');
    expect(log().getByText('Un premier échange.')).toBeInTheDocument();
    expect(field()).toHaveValue('Brouillon de A');
    switchConversation('2');
    expect(secondSignal.aborted).toBe(false);
    expect(field()).toHaveValue('Brouillon de B');
    expect(chat().queryByText('A a fini.')).not.toBeInTheDocument();
  });

  test('arrêter puis effacer une conversation ne touche pas à l’autre et ignore les réponses tardives', async () => {
    render(<Host />);
    const first = pendingAnswer();
    say('Recherche à garder');
    const firstSignal = ask.mock.calls[0][0].signal!;
    newConversation();
    // Un fournisseur qui ignore le signal ne doit pas réinjecter une réponse après Arrêter.
    let resolve!: (value: ChatAnswer) => void;
    ask.mockImplementationOnce(() => new Promise((done) => { resolve = done; }));
    say('Recherche à arrêter');
    const report = ask.mock.calls[1][1].onProgress;
    const signal = ask.mock.calls[1][0].signal!;
    fireEvent.click(chat().getByRole('button', { name: 'Arrêter la demande IA' }));
    expect(signal.aborted).toBe(true);
    expect(firstSignal.aborted).toBe(false);
    expect(chat().getByText('Demande arrêtée.')).toBeInTheDocument();
    await act(async () => {
      report?.('Étape arrivée trop tard.');
      resolve(answer({ reply: 'Trop tard.' }));
    });
    expect(chat().queryByText('Trop tard.')).not.toBeInTheDocument();
    expect(chat().queryByText('Étape arrivée trop tard.')).not.toBeInTheDocument();
    fireEvent.click(chat().getByRole('button', { name: 'Effacer la conversation' }));
    expect(chat().queryByText('Recherche à arrêter')).not.toBeInTheDocument();
    expect(log().getByText('Recherche à garder')).toBeInTheDocument();
    await first.resolve(answer({ reply: 'Résultat à garder.' }));
    expect(chat().getByText('Résultat à garder.')).toBeInTheDocument();
  });

  test('changer de conversation conserve le lien en cours de saisie et les choix de sondage non envoyés', async () => {
    render(<Host />);
    await answered(answer({ question: { text: 'Quels points faut-il vérifier ?', options: ['La pression', 'Les raccords'], multiple: true } }));
    fireEvent.click(chat().getByRole('checkbox', { name: 'La pression' }));
    fireEvent.click(chat().getByRole('button', { name: 'Joindre un lien' }));
    fireEvent.change(chat().getByRole('textbox', { name: 'Adresse du lien' }), { target: { value: 'https://example.org/guide-en-cours' } });

    newConversation();
    expect(workspace().getAllByRole('region', { name: /^Conversation \d/ })).toHaveLength(1);
    expect(chat().queryByRole('checkbox', { name: 'La pression' })).not.toBeInTheDocument();
    expect(chat().queryByRole('textbox', { name: 'Adresse du lien' })).not.toBeInTheDocument();
    switchConversation('1');
    expect(chat().getByRole('checkbox', { name: 'La pression' })).toBeChecked();
    expect(chat().getByRole('checkbox', { name: 'Les raccords' })).not.toBeChecked();
    expect(chat().getByRole('textbox', { name: 'Adresse du lien' })).toHaveValue('https://example.org/guide-en-cours');
    expect(chat().getByRole('button', { name: 'Répondre avec ces choix' })).toBeEnabled();
  });

  test.each([{ options: [] }, { options: ['La pression', 'Les raccords'] }])('une précision permet de répondre librement sur téléphone (choix : $options)', async ({ options }) => {
    const question = { text: 'Que veux-tu vérifier ?', options };
    render(<Host compact />);
    await answered(answer({ question }), 'Prépare le contrôle.');
    fireEvent.change(field(), { target: { value: 'La température de sortie uniquement.' } });
    const prompt = chat().getByRole('group', { name: question.text });
    fireEvent.click(within(prompt).getByRole('button', { name: 'Répondre librement' }));
    expect(field()).toHaveFocus();
    expect(field()).toHaveValue('La température de sortie uniquement.');
    ask.mockResolvedValueOnce(answer({ reply: 'Je retiens la température de sortie.' }));
    fireEvent.keyDown(field(), { key: 'Enter' });
    await chat().findByText('Je retiens la température de sortie.');
    expect(ask.mock.calls.at(-1)![1]).toMatchObject({
      text: 'La température de sortie uniquement.',
      history: [
        { role: 'user', text: 'Prépare le contrôle.' },
        { role: 'assistant', question },
      ],
    });
    expect(chat().queryByRole('button', { name: 'Répondre librement' })).not.toBeInTheDocument();
  });

  test('l’autorisation de lire des extraits du partage reste propre à la conversation', async () => {
    render(<Host />);
    const permission = () => chat().getByRole('checkbox', { name: /Autoriser l’envoi d’extraits/, hidden: true });
    expect(permission()).not.toBeChecked();
    fireEvent.click(permission());
    await answered(answer({ usedSharedContent: true, reply: 'Réponse issue du fichier.' }), 'Recherche A');
    expect(ask.mock.calls[0][1].allowSharedContent).toBe(true);
    newConversation();
    expect(permission()).not.toBeChecked();
    await answered(answer(), 'Recherche B');
    expect(ask.mock.calls[1][1].allowSharedContent).toBeUndefined();
    switchConversation('1');
    expect(permission()).toBeChecked();
    await answered(answer({ usedSharedContent: true, reply: 'Suite issue du fichier.' }), 'Et ensuite ?');
    expect(ask.mock.calls[2][1].history[1]).toEqual({ role: 'assistant', text: 'Réponse issue du fichier.', sharedContent: true });
    fireEvent.click(permission());
    await answered(answer({ reply: 'Réponse sans les extraits.' }), 'Une autre recherche');
    expect(ask.mock.calls[3][1].history).toEqual([]);
    expect(chat().getByText('Réponse issue du fichier.')).toBeInTheDocument();
  });

  test('le téléphone n’ouvre pas le clavier tout seul', () => {
    render(<Host compact />);
    expect(field()).not.toHaveFocus();
  });

  test('sur téléphone, le volet sélectionne une seule conversation en conservant son brouillon', async () => {
    render(<Host compact />);
    await answered(answer({ reply: 'Première réponse.' }), 'Premier chantier');
    fireEvent.change(field(), { target: { value: 'Brouillon du chantier' } });
    const toggle = () => workspace().getByRole('button', { name: 'Conversations' });
    expect(workspace().queryByRole('navigation')).not.toBeInTheDocument();
    fireEvent.click(toggle());
    expect(workspace().queryByRole('region', { name: 'Conversation 1' })).not.toBeInTheDocument();
    newConversation();
    expect(toggle()).toHaveFocus();
    await answered(answer({ reply: 'Deuxième réponse.' }), 'Deuxième chantier');
    expect(workspace().getAllByRole('region', { name: /^Conversation \d/ })).toHaveLength(1);
    fireEvent.click(toggle());
    switchConversation('1');
    expect(field()).toHaveValue('Brouillon du chantier');
    expect(field()).not.toHaveFocus();
    expect(log().getByText('Première réponse.')).toBeInTheDocument();
    expect(workspace().getByText('Deuxième réponse.')).not.toBeVisible();
  });

  test('sur téléphone, rouvrir une conversation place le focus sur « Fermer », pas sur « Nouvelle conversation »', async () => {
    const view = render(<Host compact />);
    await answered(answer());
    view.rerender(<Host compact open={false} />);
    view.rerender(<Host compact />);
    expect(workspace().getByRole('button', { name: 'Fermer l’assistant' })).toHaveFocus();
  });

  test('rouvrir reprend le brouillon à sa suite', () => {
    const view = render(<Host />);
    fireEvent.change(field(), { target: { value: 'Brouillon gardé' } });
    view.rerender(<Host open={false} />);
    view.rerender(<Host />);
    expect(field()).toHaveFocus();
    expect((field() as HTMLTextAreaElement).selectionStart).toBe('Brouillon gardé'.length);
  });

  test('Échap et « Fermer » referment, le focus revient au bouton d’ouverture', () => {
    const view = render(<Host />);
    fireEvent(dialog(), new Event('cancel', { cancelable: true }));
    fireEvent.click(workspace().getByRole('button', { name: 'Fermer l’assistant' }));
    expect(onClose).toHaveBeenCalledTimes(2);
    view.rerender(<Host open={false} />);
    expect(screen.getByRole('button', { name: 'Ouvrir' })).toHaveFocus();
  });

  test('ouvrir une tâche ou un document passe par les gestes de l’application', async () => {
    render(<Host />);
    await answered(answer({ tasks: [task], documents: [documentSummary] }));
    fireEvent.click(chat().getByRole('button', { name: 'Ouvrir la tâche Réparer la pompe' }));
    expect(onTask).toHaveBeenCalledWith(task);
    fireEvent.click(chat().getByRole('button', { name: 'Ouvrir le document Réglage de la pompe' }));
    expect(onDocument).toHaveBeenCalledWith('en_1');
  });

  test('un résultat du partage ouvre le chemin que la recherche a trouvé', async () => {
    render(<Host />);
    await answered(answer({ sharedDocuments: [{ path: 'Atelier/Pompe.docx', title: 'Pompe.docx' }] }));
    fireEvent.click(chat().getByRole('button', { name: 'Ouvrir le fichier partagé Atelier/Pompe.docx' }));
    expect(onSharedDocument).toHaveBeenCalledExactlyOnceWith('Atelier/Pompe.docx');
  });

  test('un document Google n’est pas étiqueté comme une note', async () => {
    render(<Host />);
    await answered(answer({ documents: [
      { ...documentSummary, id: 'en_2', title: 'Factures', google_document_id: 'doc_1' },
      { ...documentSummary, id: 'en_3', title: 'Onglet', google_tab_id: 'tab_1' },
      documentSummary,
      { ...documentSummary, id: 'en_4', title: 'Vidange', kind: 'procedure' },
    ] }));
    expect(chat().getByRole('button', { name: 'Ouvrir le document Factures' })).toHaveTextContent('Document Google');
    expect(chat().getByRole('button', { name: 'Ouvrir le document Onglet' })).toHaveTextContent('Document Google');
    expect(chat().getByRole('button', { name: 'Ouvrir le document Réglage de la pompe' })).toHaveTextContent(/Note$/);
    expect(chat().getByRole('button', { name: 'Ouvrir le document Vidange' })).toHaveTextContent(/Procédure$/);
  });

  test('le pied dit ce qui part et la consommation, et rien n’est gardé dans localStorage', async () => {
    render(<Host />);
    expect(chat().getByText(/Pour un document Google, il reçoit le titre et la date seuls/)).toBeInTheDocument();
    expect(chat().getByText(/le texte de notes et procédures locales dans une limite de taille/)).toBeInTheDocument();
    expect(conversations().getByText(/^Aujourd’hui : 0 \/ 150 requêtes/)).toBeInTheDocument();
    await answered(answer(), 'Une question confidentielle');
    expect(localStorage.length).toBe(0);
  });
});

describe('assistant : propositions', () => {
  const label = (title: string) => `Créer la tâche « ${title} »`;

  test('Appliquer écrit au clic, une seule fois, puis relit l’écran', async () => {
    render(<Host />);
    const proposal = createTask('A');
    await answered(answer({ proposals: [proposal] }));
    expect(applyProposal).not.toHaveBeenCalled();
    expect(chat().queryByRole('button', { name: /^Tout appliquer/ })).not.toBeInTheDocument();

    let finish!: () => void;
    applyProposal.mockImplementationOnce(() => new Promise<void>((done) => { finish = done; }));
    fireEvent.click(proposalButton(`Appliquer : ${label('A')}`));
    expect(chat().getByRole('status')).toHaveTextContent('En cours…');
    expect(chat().queryByRole('button', { name: `Appliquer : ${label('A')}` })).not.toBeInTheDocument();
    expect(onChanged).not.toHaveBeenCalled();
    await act(async () => finish());
    expect(applyProposal).toHaveBeenCalledExactlyOnceWith(proposal, undefined);
    expect(chat().getByRole('status')).toHaveTextContent('✓ Appliqué');
    expect(onChanged).toHaveBeenCalledOnce();
    expect(field()).toHaveFocus();
  });

  test('la mise à jour de l’application reçoit le type de chaque écriture', async () => {
    render(<Host />);
    const note: ChatProposal = { kind: 'create_note', title: 'N', content_md: '', project_id: null, label: 'Créer la note « N »' };
    const task = createTask('A');
    await answered(answer({ proposals: [task, note] }));
    applyProposal.mockResolvedValue();
    fireEvent.click(proposalButton('Appliquer : Créer la note « N »'));
    await waitFor(() => expect(onChanged).toHaveBeenLastCalledWith([note]));
    fireEvent.click(proposalButton(`Appliquer : ${label('A')}`));
    await waitFor(() => expect(onChanged).toHaveBeenLastCalledWith([task]));
  });

  test('une tâche créée s’ouvre par sa carte seule et reste liée dans le fil', async () => {
    render(<Host />);
    await answered(answer({ proposals: [createTask('Contrôler le filtre')] }));
    expect(chat().queryByRole('button', { name: 'Ouvrir la tâche' })).not.toBeInTheDocument();
    applyProposal.mockResolvedValueOnce({ taskId: 'tk_nouvelle', entryId: 'en_liee' });
    fireEvent.click(proposalButton(`Appliquer : ${label('Contrôler le filtre')}`));
    fireEvent.click(await chat().findByRole('button', { name: 'Ouvrir la tâche' }));
    expect(chat().queryByRole('button', { name: 'Ouvrir la note' })).not.toBeInTheDocument();
    expect(onAppliedTask).toHaveBeenCalledExactlyOnceWith('tk_nouvelle', 'Contrôler le filtre');
    expect(onDocument).not.toHaveBeenCalled();
    await answered(answer({ reply: 'Suite.' }), 'Complète sa note.');
    expect(ask.mock.calls[1][1].history[1].createdTasks).toEqual([{ id: 'tk_nouvelle', title: 'Contrôler le filtre' }]);
  });

  test('une note créée s’ouvre depuis son résultat appliqué', async () => {
    render(<Host />);
    const note: ChatProposal = { kind: 'create_note', title: 'N', content_md: '', project_id: null, label: 'Créer la note « N »' };
    await answered(answer({ proposals: [note] }));
    applyProposal.mockResolvedValueOnce({ entryId: 'en_note' });
    fireEvent.click(proposalButton('Appliquer : Créer la note « N »'));
    fireEvent.click(await chat().findByRole('button', { name: 'Ouvrir la note' }));
    expect(onDocument).toHaveBeenCalledExactlyOnceWith('en_note');
    expect(chat().queryByRole('button', { name: 'Ouvrir la tâche' })).not.toBeInTheDocument();
  });

  test('l’historique garde les propositions et leur état : « mets-la en priorité haute » a un référent', async () => {
    render(<Host />);
    await answered(answer({ reply: 'Voici ce que je te propose.', proposals: ['Acheter un filtre', 'Nettoyer', 'Vidanger', 'Purger'].map(createTask) }), 'Prépare l’entretien');
    applyProposal.mockResolvedValueOnce();
    fireEvent.click(proposalButton(`Appliquer : ${label('Acheter un filtre')}`));
    await chat().findByText('✓ Appliqué');
    fireEvent.click(proposalButton(`Ignorer : ${label('Nettoyer')}`));
    applyProposal.mockRejectedValueOnce(new Error('Réseau coupé.'));
    fireEvent.click(proposalButton(`Appliquer : ${label('Vidanger')}`));
    await chat().findByRole('alert');

    await answered(answer({ reply: 'Ensuite.' }), 'Mets-la en priorité haute');
    expect(ask.mock.calls.at(-1)![1].history).toEqual([
      { role: 'user', text: 'Prépare l’entretien' },
      { role: 'assistant', text: `[appliquée] ${label('Acheter un filtre')}\n[ignorée] ${label('Nettoyer')}\n[échouée] ${label('Vidanger')}\n[proposée] ${label('Purger')}\nVoici ce que je te propose.` },
    ]);
  });

  test('une autre conversation peut travailler pendant une écriture, les écritures validées restent sérielles', async () => {
    render(<Host />);
    await answered(answer({ proposals: [createTask('A'), createTask('B')] }));
    const finished: (() => void)[] = [];
    applyProposal.mockImplementation(() => new Promise<void>((done) => { finished.push(done); }));
    fireEvent.click(chat().getByRole('button', { name: 'Tout appliquer (2)' }));
    expect(chat().getByRole('button', { name: 'Effacer la conversation' })).toBeDisabled();
    newConversation();
    await answered(answer({ proposals: [createTask('C')] }));
    fireEvent.click(proposalButton(`Appliquer : ${label('C')}`));
    expect(applyProposal).toHaveBeenCalledTimes(1);
    await act(async () => finished[0]());
    expect(applyProposal).toHaveBeenCalledTimes(2);
    await act(async () => finished[1]());
    expect(applyProposal).toHaveBeenCalledTimes(3);
    await act(async () => finished[2]());
    expect(chat().getByText('✓ Appliqué')).toBeInTheDocument();
    switchConversation('1');
    expect(chat().getAllByText('✓ Appliqué')).toHaveLength(2);
  });

  test('le texte complet d’une note se relit avant d’appliquer', async () => {
    render(<Host />);
    const content = '# La procédure\n\nVérifier tous les raccords.\n\nEnsuite, reprendre la mesure.';
    const note: ChatProposal = { kind: 'create_note', title: 'N', content_md: content, project_id: null, label: 'Créer la note « N »' };
    await answered(answer({ proposals: [note] }));
    fireEvent.click(chat().getByText('Relire le texte proposé'));
    expect(dialog().querySelector('pre')?.textContent).toBe(content);
    expect(applyProposal).not.toHaveBeenCalled();
  });

  test('une correction de document riche montre le texte relu et l’avertissement de mise à plat', async () => {
    render(<Host />);
    const warning = 'La correction a été appliquée au texte : les couleurs, surlignages et alignements de ce document riche sont remis à plat.';
    const entryProposal: ChatProposal = {
      kind: 'update_entry', entryId: 'en_1', title: 'Contrôle', changes: { content_json: { type: 'doc', content: [] } },
      expected: { title: 'Contrôle', entry_date: '2026-10-21', project_id: null, category_id: null, archived: 0, status: 'todo', kind: 'note', updated_at: '2026-10-21T00:00:00.000Z', google_document_id: null },
      label: '« Contrôle » : corriger les passages proposés', preview: '**Pression** à contrôler.', warning,
    };
    await answered(answer({ proposals: [entryProposal] }));
    expect(chat().getByText(warning)).toBeInTheDocument();
    fireEvent.click(chat().getByText('Relire le texte proposé'));
    expect(dialog().querySelector('pre')?.textContent).toBe('**Pression** à contrôler.');
  });

  test('Ignorer écarte la proposition sans rien écrire', async () => {
    render(<Host />);
    await answered(answer({ proposals: [createTask('A'), createTask('B')] }));
    fireEvent.click(proposalButton(`Ignorer : ${label('A')}`));
    expect(chat().getByText('Ignorée')).toBeInTheDocument();
    expect(chat().queryByRole('button', { name: `Appliquer : ${label('A')}` })).not.toBeInTheDocument();
    expect(chat().queryByRole('button', { name: /^Tout appliquer/ })).not.toBeInTheDocument();
    expect(applyProposal).not.toHaveBeenCalled();
    expect(onChanged).not.toHaveBeenCalled();
  });

  test('Tout appliquer avance une écriture à la fois, continue après un échec et relit une seule fois', async () => {
    render(<Host />);
    const proposals = [createTask('A'), createTask('B'), createTask('C')];
    await answered(answer({ proposals }));
    const finished: (() => void)[] = [];
    const refused: ((cause: Error) => void)[] = [];
    applyProposal.mockImplementation(() => new Promise<void>((done, fail) => { finished.push(done); refused.push(fail); }));

    fireEvent.click(chat().getByRole('button', { name: 'Tout appliquer (3)' }));
    expect(chat().getAllByText('En cours…')).toHaveLength(3);
    expect(chat().queryByRole('button', { name: `Appliquer : ${label('C')}` })).not.toBeInTheDocument();
    expect(applyProposal).toHaveBeenCalledTimes(1);

    await act(async () => finished[0]());
    expect(applyProposal).toHaveBeenCalledTimes(2);
    expect(applyProposal.mock.calls[1][0]).toBe(proposals[1]);
    await act(async () => refused[1](new Error('Cette tâche a changé depuis la proposition : redemande à l’assistant.')));
    expect(applyProposal).toHaveBeenCalledTimes(3);
    expect(onChanged).not.toHaveBeenCalled();
    await act(async () => finished[2]());

    expect(chat().getAllByText('✓ Appliqué')).toHaveLength(2);
    expect(chat().getByRole('alert')).toHaveTextContent('Cette tâche a changé');
    expect(chat().getByRole('button', { name: `Réessayer : ${label('B')}` })).toBeInTheDocument();
    expect(onChanged).toHaveBeenCalledOnce();
  });

  test('Réessayer transmet la date du premier essai, relit l’écran et efface l’échec', async () => {
    render(<Host />);
    const proposal = createTask('A');
    await answered(answer({ proposals: [proposal] }));
    applyProposal.mockRejectedValueOnce(new Error('Réseau coupé.'));
    fireEvent.click(proposalButton(`Appliquer : ${label('A')}`));
    expect(await chat().findByRole('alert')).toHaveTextContent('Réseau coupé.');
    expect(onChanged).toHaveBeenCalledOnce();

    applyProposal.mockResolvedValueOnce();
    fireEvent.click(proposalButton(`Réessayer : ${label('A')}`));
    await waitFor(() => expect(chat().getByRole('status')).toHaveTextContent('✓ Appliqué'));
    const since = applyProposal.mock.calls[1][1]?.since;
    expect(since).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    expect(applyProposal.mock.calls[1][0]).toBe(proposal);
    expect(chat().queryByRole('alert')).not.toBeInTheDocument();
    expect(onChanged).toHaveBeenCalledTimes(2);
  });

  test('reprend l’ajout des images d’un échange précédent sans recréer la tâche ni renvoyer une image enregistrée', async () => {
    render(<Host />);
    const first = new File([new Uint8Array(pngImage(2, 3))], 'Pompe.png', { type: 'image/png' });
    const second = new File([new Uint8Array(pngImage(3, 4))], 'Plaque.png', { type: 'image/png' });
    fireEvent.change(chat().getByLabelText('Fichiers à joindre'), { target: { files: [first, second] } });
    await chat().findByText('Plaque.png');
    const read = answer({ reply: 'La photo montre une plaque et une pompe.' });
    ask.mockResolvedValueOnce(read);
    fireEvent.click(chat().getByRole('button', { name: 'Envoyer' }));
    await chat().findByText(read.reply);
    const sourceImages = ask.mock.calls[0][1].attachments!.map(({ id, name }) => ({ id, name }));

    const taskTitle = 'Relever la référence de la pompe';
    const proposal = { ...createTask(taskTitle), sourceImages };
    await answered(answer({ reply: 'Voici la tâche avec ses images.', proposals: [proposal] }), 'Crée la tâche et joins les images.');

    const stored: Attachment = {
      id: 'at_saved', entry_id: 'en_pompe', filename: first.name, mime: first.type, size: first.size, stored: 'pompe.png', created_at: '',
    };
    const sameName = { ...stored, id: 'at_other', stored: 'autre-pompe.png' };
    const differentBytes = new Uint8Array(await first.arrayBuffer());
    differentBytes[differentBytes.length - 1] ^= 1;
    const entry = vi.spyOn(api, 'entry').mockResolvedValue({ attachments: [sameName, stored] } as Entry);
    const download = vi.spyOn(attachmentDownload, 'readAttachmentBlob')
      .mockResolvedValueOnce(new Blob([differentBytes], { type: first.type }))
      .mockResolvedValueOnce(first);
    const upload = vi.spyOn(api, 'upload')
      .mockRejectedValueOnce(new Error('Réponse perdue.'))
      .mockResolvedValueOnce({ ...stored, id: 'at_second', filename: second.name });
    onTestFinished(() => { entry.mockRestore(); download.mockRestore(); upload.mockRestore(); });
    applyProposal.mockResolvedValueOnce({ taskId: 'tk_pompe', entryId: 'en_pompe' });
    expect(upload).not.toHaveBeenCalled();

    fireEvent.click(proposalButton(`Appliquer : ${label(taskTitle)}`));
    expect(await chat().findByRole('alert')).toHaveTextContent('L’ajout de l’image « Pompe.png » a échoué.');
    expect(chat().queryByRole('button', { name: 'Régénérer la réponse' })).not.toBeInTheDocument();

    fireEvent.click(proposalButton(`Réessayer : ${label(taskTitle)}`));
    expect(await chat().findByText('✓ Appliqué')).toBeInTheDocument();
    expect(applyProposal).toHaveBeenCalledOnce();
    expect(entry).toHaveBeenCalledExactlyOnceWith('en_pompe');
    expect(download.mock.calls).toEqual([[sameName], [stored]]);
    expect(upload.mock.calls.map(([file, id]) => [file.name, id])).toEqual([[first.name, 'en_pompe'], [second.name, 'en_pompe']]);
    expect(new Uint8Array(await upload.mock.calls[1][0].arrayBuffer())).toEqual(new Uint8Array(await second.arrayBuffer()));
  });

  test('« Tout appliquer » reprend aussi les échecs, avec leur première date', async () => {
    render(<Host />);
    await answered(answer({ proposals: [createTask('A'), createTask('B')] }));
    applyProposal.mockRejectedValueOnce(new Error('Réseau coupé.')).mockRejectedValueOnce(new Error('Réseau coupé.'));
    fireEvent.click(chat().getByRole('button', { name: 'Tout appliquer (2)' }));
    await waitFor(() => expect(chat().getAllByRole('alert')).toHaveLength(2));
    await waitFor(() => expect(onChanged).toHaveBeenCalledOnce());

    applyProposal.mockResolvedValue();
    fireEvent.click(chat().getByRole('button', { name: 'Tout appliquer (2)' }));
    await waitFor(() => expect(chat().getAllByText('✓ Appliqué')).toHaveLength(2));
    expect(applyProposal.mock.calls.slice(2).map(([, retry]) => retry?.since)).toEqual([expect.any(String), expect.any(String)]);
    expect(chat().queryByRole('button', { name: /^Tout appliquer/ })).not.toBeInTheDocument();
  });

  test('refermer ne coupe pas une écriture en cours : son résultat attend la réouverture', async () => {
    const view = render(<Host />);
    await answered(answer({ proposals: [createTask('A')] }));
    let finish!: () => void;
    applyProposal.mockImplementationOnce(() => new Promise<void>((done) => { finish = done; }));
    fireEvent.click(proposalButton(`Appliquer : ${label('A')}`));
    view.rerender(<Host open={false} />);
    await act(async () => finish());
    expect(onChanged).toHaveBeenCalledOnce();
    view.rerender(<Host />);
    expect(chat().getByRole('status')).toHaveTextContent('✓ Appliqué');
  });
});
