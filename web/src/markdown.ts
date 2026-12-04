import { marked } from 'marked';
import DOMPurify from 'dompurify';
import { getChecklistItems, updateChecklistItems } from '../../api/src/checklist.js';
import { listItemPositions } from '../../api/src/list-reorder.js';

export { checklistProgress, getChecklistItems, updateChecklistItems, type ChecklistChange, type ChecklistItem } from '../../api/src/checklist.js';

marked.use({
  gfm: true, // tableaux, cases à cocher, barré
  breaks: true, // un retour à la ligne suffit, comme dans une note
});

/**
 * Markdown → HTML assaini. DOMPurify est indispensable : le contenu part
 * dans `dangerouslySetInnerHTML`, et rien n'empêche de coller du HTML
 * arbitraire dans une entrée.
 *
 * `marked` rend les cases à cocher avec `disabled` : c'est le bon défaut
 * (aperçu d'écriture, aperçu de relecture IA), mais le mode Lire de
 * l'éditeur veut des cases cliquables. `interactiveCheckboxes` retire cet
 * attribut sur les cases Markdown et les relie à leur position dans la note.
 */
export function renderMarkdown(source: string, options: { interactiveCheckboxes?: boolean; reorderableLists?: boolean } = {}): string {
  if (!options.interactiveCheckboxes && !options.reorderableLists) {
    return DOMPurify.sanitize(marked.parse(source || '', { async: false }), { ADD_ATTR: ['target'] });
  }
  // Les éléments produits par Marked peuvent seuls agir sur le texte source.
  const renderer = new marked.Renderer();
  let marker = 'data-worklogs-box';
  const lowerSource = source.toLowerCase();
  for (let suffix = 1; lowerSource.includes(marker); suffix++) marker = `data-worklogs-box-${suffix}`;
  const renderCheckbox = renderer.checkbox;
  const renderItem = renderer.listitem;
  renderer.checkbox = function (token) {
    return renderCheckbox.call(this, token).replace('<input ', `<input ${marker} `);
  };
  renderer.listitem = function (token) {
    return renderItem.call(this, token).replace(/^<li(?=>|\s)/, `<li ${marker}`);
  };
  const html = marked.parse(source || '', { async: false, renderer });
  const body = DOMPurify.sanitize(html, { ADD_ATTR: ['target'], RETURN_DOM: true }) as HTMLElement;
  for (const attribute of ['data-checklist-index', 'data-list-index', 'data-list-drag-handle', 'data-list-drop-side']) {
    body.querySelectorAll(`[${attribute}]`).forEach((element) => element.removeAttribute(attribute));
  }
  const boxes = [...body.querySelectorAll<HTMLInputElement>(`input[${marker}]`)];
  const items = options.interactiveCheckboxes ? getChecklistItems(source) : [];
  const aligned = options.interactiveCheckboxes && boxes.length === items.length && boxes.every((box, index) => box.checked === items[index].checked);
  boxes.forEach((box, index) => {
    box.removeAttribute(marker);
    if (aligned) {
      box.dataset.checklistIndex = String(index);
      box.removeAttribute('disabled');
    }
  });
  const sourceItems = options.reorderableLists ? listItemPositions(source, { sameMarker: true }) : [];
  const renderedItems = [...body.querySelectorAll<HTMLLIElement>(`li[${marker}]`)];
  const listParents = new Map<string, HTMLElement | null>();
  if (renderedItems.length === sourceItems.length) {
    renderedItems.forEach((item, index) => {
      const { listKey } = sourceItems[index];
      if (!listParents.has(listKey)) listParents.set(listKey, item.parentElement);
      if (listParents.get(listKey) !== item.parentElement) listParents.set(listKey, null);
    });
  }
  renderedItems.forEach((item, index) => {
    item.removeAttribute(marker);
    const position = sourceItems[index];
    if (!position || position.siblingCount < 2 || listParents.get(position.listKey) !== item.parentElement) return;
    item.dataset.listIndex = String(index);
    const handle = document.createElement('button');
    handle.type = 'button';
    handle.className = 'list-drag-handle no-print';
    handle.draggable = true;
    handle.dataset.listDragHandle = String(index);
    handle.title = 'Glisser pour déplacer';
    handle.setAttribute('aria-label', `Déplacer l’élément ${index + 1}`);
    handle.setAttribute('aria-keyshortcuts', 'ArrowUp ArrowDown');
    item.prepend(handle);
  });
  return body.innerHTML;
}

/** DOM assaini d'un Markdown, dans un document inerte, sans ce qui charge autrement que par `src`. */
function inertDom(markdown: string): HTMLElement {
  const body = DOMPurify.sanitize(renderMarkdown(markdown), {
    ADD_ATTR: ['target'],
    FORBID_TAGS: ['style', 'svg', 'math'],
    FORBID_ATTR: ['srcset', 'poster', 'background'],
    RETURN_DOM: true,
  }) as HTMLElement;
  // Sans fonction CSS (`url()`, `image-set()`…), un style ne charge rien : les tailles restent.
  body.querySelectorAll('[style*="("]').forEach((element) => element.removeAttribute('style'));
  return body;
}

/**
 * Aperçu d'un texte écrit par l'IA : le navigateur irait chercher ses images dès
 * l'affichage, avant tout clic, et révélerait l'adresse IP et le moment de la
 * lecture à qui le modèle désigne (§82). Seule se charge une adresse déjà
 * présente, entière, dans le texte d'origine ; sinon, son texte alternatif.
 */
export function renderAiProposal(proposal: string, original: string): string {
  const known = new Set([...inertDom(original).querySelectorAll('[src], [href]')]
    .flatMap((element) => [element.getAttribute('src'), element.getAttribute('href')]));
  const body = inertDom(proposal);
  body.querySelectorAll('[src]').forEach((element) => {
    if (!known.has(element.getAttribute('src'))) element.replaceWith(element.getAttribute('alt') || '[image non chargée]');
  });
  return body.innerHTML;
}

/** Les réponses acceptent le Markdown, sans HTML fourni par le modèle ni chargement automatique. */
export function renderChatReply(reply: string): string {
  const renderer = new marked.Renderer();
  renderer.html = () => '';
  renderer.image = () => '';
  renderer.checkbox = ({ checked }) => checked ? '☑ ' : '☐ ';
  const html = marked.parse(reply, { async: false, renderer });
  const body = DOMPurify.sanitize(html, {
    ALLOWED_TAGS: ['a', 'blockquote', 'br', 'code', 'del', 'em', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'hr', 'li', 'ol', 'p', 'pre', 'strong', 'table', 'tbody', 'td', 'th', 'thead', 'ul'],
    ALLOWED_ATTR: ['href', 'start', 'title'],
    ALLOWED_URI_REGEXP: /^https?:\/\//i,
    ALLOW_ARIA_ATTR: false,
    ALLOW_DATA_ATTR: false,
    RETURN_DOM: true,
  }) as HTMLElement;
  body.querySelectorAll('a[href]').forEach((link) => {
    link.setAttribute('target', '_blank');
    link.setAttribute('rel', 'noopener noreferrer');
  });
  return body.innerHTML;
}

/** Sur les jetons : `<VirtualHost>` dans un bloc de code n'est pas du HTML. */
export function hasHtmlOrImage(source: string): boolean {
  let found = false;
  marked.walkTokens(marked.lexer(source), (token) => {
    found ||= token.type === 'html' || token.type === 'image';
  });
  return found;
}

/**
 * Bouton « Bloc de code » du mode Écrire : entoure de clôtures les lignes
 * touchées par la sélection, ou insère un bloc vide au curseur. Chaque clôture
 * tient sur sa propre ligne et dépasse tout ``` déjà présent dans le code, qui
 * sinon fermerait le bloc. Renvoie le texte et la sélection à rétablir : le
 * code entouré, ou la ligne vide du nouveau bloc.
 */
export function insertCodeFence(source: string, start: number, end: number): { text: string; start: number; end: number } {
  if (end > start) {
    if (start > 0) start = source.lastIndexOf('\n', start - 1) + 1;
    // Une sélection qui s'arrête en début de ligne n'emporte pas cette ligne.
    if (source[end - 1] === '\n') end -= 1;
    const lineEnd = source.indexOf('\n', end);
    end = lineEnd === -1 ? source.length : lineEnd;
  }
  const code = source.slice(start, end);
  const longest = Math.max(0, ...(code.match(/^ {0,3}`{3,}/gm) ?? []).map((run) => run.trim().length));
  const fence = '`'.repeat(Math.max(3, longest + 1));
  const before = source.slice(0, start);
  const after = source.slice(end);
  const open = (before && !before.endsWith('\n') ? '\n' : '') + fence + '\n';
  const close = '\n' + fence + (after && !after.startsWith('\n') ? '\n' : '');
  const codeStart = before.length + open.length;
  return { text: before + open + code + close + after, start: codeStart, end: codeStart + code.length };
}

/** Inverse la case Markdown dans l'ordre du rendu, en préservant le texte. */
export function toggleChecklistItem(source: string, index: number): string {
  const item = getChecklistItems(source)[index];
  return item ? updateChecklistItems(source, [{ index, checked: !item.checked }]) : source;
}

export { listItemPositions, moveMarkdownListItem, reorderMarkdownListItem } from '../../api/src/list-reorder.js';
