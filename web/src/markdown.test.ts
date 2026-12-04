import { describe, expect, test } from 'vitest';
import { checklistProgress, getChecklistItems, updateChecklistItems, hasHtmlOrImage, insertCodeFence, renderAiProposal, renderMarkdown, toggleChecklistItem } from './markdown';

describe('rendu Markdown', () => {
  test('produit les titres et le gras', () => {
    expect(renderMarkdown('## Réunion')).toContain('<h2>Réunion</h2>');
    expect(renderMarkdown('du **gras**')).toContain('<strong>gras</strong>');
  });

  test('produit les listes à puces et numérotées', () => {
    expect(renderMarkdown('- un\n- deux')).toContain('<li>un</li>');
    expect(renderMarkdown('1. un\n2. deux')).toContain('<ol>');
  });

  test('produit les tableaux GitHub', () => {
    const html = renderMarkdown('| a | b |\n| --- | --- |\n| 1 | 2 |');
    expect(html).toContain('<table>');
    expect(html).toContain('<th>a</th>');
    expect(html).toContain('<td>1</td>');
  });

  test('produit des cases à cocher pour les listes de tâches', () => {
    const html = renderMarkdown('- [ ] à faire\n- [x] fait');
    expect(html).toContain('type="checkbox"');
    expect(html).toContain('checked');
  });

  test('produit les blocs de code, les citations et les liens', () => {
    expect(renderMarkdown('```js\nconst a = 1;\n```')).toContain('<pre>');
    expect(renderMarkdown('> note')).toContain('<blockquote>');
    expect(renderMarkdown('[doc](https://exemple.fr)')).toContain('href="https://exemple.fr"');
  });

  test('traite un simple retour à la ligne comme un saut de ligne', () => {
    expect(renderMarkdown('ligne 1\nligne 2')).toContain('<br>');
  });

  test('échappe les balises HTML dangereuses', () => {
    const html = renderMarkdown('<script>alert(1)</script>texte');
    expect(html).not.toContain('<script>');
    expect(html).toContain('texte');
  });

  test('retire les attributs d’événement injectés', () => {
    const html = renderMarkdown('<img src="x" onerror="alert(1)">');
    expect(html).not.toContain('onerror');
  });

  test('neutralise les liens javascript:', () => {
    expect(renderMarkdown('[clic](javascript:alert(1))')).not.toContain('javascript:alert');
  });

  test('rend une chaîne vide sans casser', () => {
    expect(renderMarkdown('')).toBe('');
  });

  test('les cases restent inertes par défaut', () => {
    const html = renderMarkdown('- [ ] à faire\n- [x] fait');
    expect(html).toContain('type="checkbox"');
    expect(html).toContain('disabled');
  });

  test('le mode Lire rend des cases cliquables, sans autre changement', () => {
    const html = renderMarkdown('- [ ] à faire\n- [x] fait', { interactiveCheckboxes: true });
    expect(html).toContain('type="checkbox"');
    expect(html).not.toContain('disabled');
    expect(html).toContain('checked');
  });

  test('les autres attributs survivent au retrait de `disabled`', () => {
    const html = renderMarkdown('- [x] fait', { interactiveCheckboxes: true });
    expect(html).toContain('checked');
    expect(html).not.toMatch(/disabled/i);
  });

  test('retirer `disabled` ne fabrique aucun attribut à partir d’un titre piégé', () => {
    const html = renderMarkdown('<input type=checkbox title="a disabled=b"><a title="style=animation-name:pulse;animation-duration:1ms onanimationstart=alert(1) x">y</a>', { interactiveCheckboxes: true });
    const input = new DOMParser().parseFromString(html, 'text/html').querySelector('input')!;
    expect(input.getAttributeNames().sort()).toEqual(['title', 'type']);
    expect(input.title).toBe('a disabled=b');
  });

  test('seules les cases à cocher perdent `disabled`', () => {
    expect(renderMarkdown('<input type="text" disabled>', { interactiveCheckboxes: true })).toContain('disabled');
  });

  test('une note vide en mode Lire reste vide', () => {
    expect(renderMarkdown('', { interactiveCheckboxes: true })).toBe('');
  });
});

describe('hasHtmlOrImage', () => {
  test.each([
    ['image', '![x](https://exemple.net/a.png)'],
    ['image par référence', '![x][1]\n\n[1]: https://exemple.net/a.png'],
    ['balise en ligne', 'Voir <input type="image" src="https://exemple.net/a">'],
    ['bloc HTML', '<div style="background-image:url(https://exemple.net/a)">x</div>'],
    ['dans un tableau', '| a |\n| --- |\n| <span style="color:red">x</span> |'],
    ['dans une liste', '- ![x](https://exemple.net/a.png)'],
    ['dans une citation', '> <style>a{}</style>'],
    ['dans un titre', '# <svg></svg>'],
    ['dans du gras', '**<span>x</span>**'],
    ['dans un lien', '[![x](https://exemple.net/a.png)](https://exemple.net)'],
  ])('détecte : %s', (_name, source) => {
    expect(hasHtmlOrImage(source)).toBe(true);
  });

  test.each([
    ['bloc de code', '```apache\n<VirtualHost *:80>\n![x](y)\n```'],
    ['code en ligne', 'Remplacer `<nom-du-serveur>` puis `![x](y)`.'],
    ['autolien', '<https://exemple.fr>'],
    ['inégalité', 'Vérifier que a<b.'],
    ['Markdown ordinaire', '## Bilan\n**Tout** va [bien](https://exemple.fr).\n\n- [x] fait'],
  ])('laisse passer : %s', (_name, source) => {
    expect(hasHtmlOrImage(source)).toBe(false);
  });
});

describe('renderAiProposal', () => {
  const connue = 'https://intranet.exemple/a.png';
  const origine = `![plan](${connue})`;
  const traceur = 'https://traceur.exemple';

  test.each([
    ['image Markdown', `![x](${traceur}/a.png)`],
    ['image par référence', `![x][1]\n\n[1]: ${traceur}/a.png`],
    ['balise img', `<img src="${traceur}/a.png">`],
    ['srcset sur une image connue', `<img src="${connue}" srcset="${traceur}/a.png 2x">`],
    ['source de picture', `<picture><source srcset="${traceur}/a.png"><img src="${connue}"></picture>`],
    ['affiche de vidéo', `<video poster="${traceur}/a.png"></video>`],
    ['vidéo', `<video src="${traceur}/a.mp4"></video>`],
    ['source de vidéo', `<video><source src="${traceur}/a.mp4"></video>`],
    ['audio', `<audio src="${traceur}/a.mp3"></audio>`],
    ['bouton image', `<input type="image" src="${traceur}/a.png">`],
    ['fond de tableau', `<table background="${traceur}/a.png"><tr><td background="${traceur}/b.png">x</td></tr></table>`],
    ['url() en style', `<div style="background:url(${traceur}/a.png)">x</div>`],
    ['url() échappée en style', `<div style="background:u\\72 l(${traceur}/a.png)">x</div>`],
    ['image-set() en style', `<div style="background-image:image-set('${traceur}/a.png' 1x)">x</div>`],
    ['feuille de style', `<div>x<style>div{background:url(${traceur}/a.png)}</style></div>`],
    ['image SVG', `<div><svg><image href="${traceur}/a.png"/></svg></div>`],
    ['peinture SVG', `<div><svg><rect fill="url(${traceur}/a.svg#a)"/></svg></div>`],
    ['glyphe MathML', `<math><mglyph src="${traceur}/a.png"/></math>`],
    ['lien MathML', `<math href="${traceur}/a"><mi>x</mi></math>`],
  ])('ne garde aucune adresse choisie par le modèle : %s', (_name, proposal) => {
    expect(renderAiProposal(proposal, origine)).not.toContain('traceur.exemple');
  });

  test('rend à l’identique un texte dont les images viennent de l’origine', () => {
    const texte = [
      `![plan](${connue} "Plan")`,
      '![accent](<https://intranet.exemple/é t.png>)',
      '![parenthèses](https://intranet.exemple/a_(b).png)',
      '![requête](https://intranet.exemple/a.png?x=1&y=2)',
      '![réf][1]',
      `<img src="${connue}" width="200" style="width:50%">`,
      '<a href="https://exemple.net" target="_blank">lien</a>',
      '[1]: https://intranet.exemple/ref.png',
    ].join('\n\n');
    expect(renderMarkdown(texte).match(/<img/g)).toHaveLength(6);
    expect(renderAiProposal(texte, texte)).toBe(renderMarkdown(texte));
  });

  test.each([
    ['lien', `[plan](${connue})`],
    ['adresse en clair', `voir ${connue} pour le plan`],
    ['balise HTML', `<img src="${connue}">`],
  ])('accepte une adresse déjà dans le texte : %s', (_name, original) => {
    expect(renderAiProposal(origine, original)).toContain(`src="${connue}"`);
  });

  test('exige l’adresse entière : son début peut désigner un autre site', () => {
    expect(renderAiProposal('![x](https://exemple.co)', 'https://exemple.com/a.png')).not.toContain('<img');
    expect(renderAiProposal('![x](https://intranet.exemple/a)', origine)).not.toContain('<img');
  });

  test('met le texte alternatif, ou un libellé neutre, à la place', () => {
    expect(renderAiProposal(`![Schéma](${traceur}/a.png)`, '')).toBe('<p>Schéma</p>\n');
    expect(renderAiProposal(`![](${traceur}/a.png)`, '')).toBe('<p>[image non chargée]</p>\n');
    // Du texte, jamais du balisage.
    expect(renderAiProposal(`<img src="${traceur}/a.png" alt="<img src=x>">`, '')).not.toContain('<img');
  });
});

describe('insertCodeFence', () => {
  test('sans sélection : un bloc vide au curseur, le curseur sur sa ligne vide', () => {
    expect(insertCodeFence('', 0, 0)).toEqual({ text: '```\n\n```', start: 4, end: 4 });
    const source = 'Relancer :';
    expect(insertCodeFence(source, source.length, source.length)).toEqual({ text: 'Relancer :\n```\n\n```', start: 15, end: 15 });
    // Au milieu d'un texte, les clôtures prennent leurs propres lignes.
    expect(insertCodeFence('Avant\nAprès', 6, 6).text).toBe('Avant\n```\n\n```\nAprès');
  });

  test('entoure toutes les lignes touchées par la sélection, et sélectionne le code', () => {
    const source = 'Avant\nsudo systemctl stop app\n\nsudo systemctl start app\nAprès';
    // De « systemctl » (ligne 2) à « start » (ligne 4) : les lignes entières partent.
    const fenced = insertCodeFence(source, source.indexOf('systemctl'), source.indexOf('start') + 2);
    expect(fenced.text).toBe('Avant\n```\nsudo systemctl stop app\n\nsudo systemctl start app\n```\nAprès');
    expect(fenced.text.slice(fenced.start, fenced.end)).toBe('sudo systemctl stop app\n\nsudo systemctl start app');
    expect(renderMarkdown(fenced.text)).toContain('<pre><code>sudo systemctl stop app\n\nsudo systemctl start app\n</code></pre>');
    // Sélection partie d'une première ligne vide : elle reste dans le bloc.
    expect(insertCodeFence('\nls', 0, 3).text).toBe('```\n\nls\n```');
  });

  test('une sélection qui finit en début de ligne n’emporte pas cette ligne', () => {
    const source = 'ls -la\nTexte';
    expect(insertCodeFence(source, 0, 7).text).toBe('```\nls -la\n```\nTexte');
  });

  test('une clôture plus longue que les ``` déjà présents dans le code', () => {
    const source = 'Exemple :\n```\necho 1\n```';
    const fenced = insertCodeFence(source, 0, source.length);
    expect(fenced.text).toBe('````\nExemple :\n```\necho 1\n```\n````');
    expect(renderMarkdown(fenced.text)).toContain('<pre><code>Exemple :\n```\necho 1\n```\n</code></pre>');
  });
});

describe('toggleChecklistItem', () => {
  test('coche la Nième case en gardant le texte intact', () => {
    expect(toggleChecklistItem('- [ ] Relire\n- [ ] Payer', 1)).toBe('- [ ] Relire\n- [x] Payer');
  });

  test('décoche une case déjà cochée, quelle que soit la casse', () => {
    expect(toggleChecklistItem('- [X] Payé', 0)).toBe('- [ ] Payé');
  });

  test('ignore les lignes sans case et les index inconnus', () => {
    const source = 'Intro.\n- Simple puce\n- [ ] Garder';
    expect(toggleChecklistItem(source, 0)).toBe('Intro.\n- Simple puce\n- [x] Garder');
    expect(toggleChecklistItem(source, 5)).toBe(source);
    expect(toggleChecklistItem(source, -1)).toBe(source);
    expect(toggleChecklistItem('Sans case', 0)).toBe('Sans case');
  });
});

describe('checklists Markdown', () => {
  test('les mêmes cases comptent dans le rendu, la progression et les modifications ciblées', () => {
    const source = ['```md', '- [x] exemple', '```', '- Parent', '  > 1. [ ] Contrôler', '  > 2. [X] Raccorder', '+ [ ] Tester'].join('\r\n');
    const dom = new DOMParser().parseFromString(renderMarkdown(source, { interactiveCheckboxes: true }), 'text/html');
    const boxes = [...dom.querySelectorAll<HTMLInputElement>('input[type="checkbox"]')];
    expect(boxes.map((box) => [box.dataset.checklistIndex, box.checked])).toEqual([['0', false], ['1', true], ['2', false]]);
    expect(getChecklistItems(source).map((item) => item.text)).toEqual(['Contrôler', 'Raccorder', 'Tester']);
    expect(checklistProgress(source)).toBe(33);
    expect(updateChecklistItems(source, [{ index: 0, checked: true }, { index: 1, checked: false }])).toBe(
      source.replace('1. [ ] Contrôler', '1. [x] Contrôler').replace('2. [X] Raccorder', '2. [ ] Raccorder'),
    );
  });

  test('ignore les marqueurs en prose, code et HTML et distingue les cases HTML', () => {
    const source = '[x] texte\n\n    - [x] bloc indenté\n\n<div>\n- [x] bloc HTML\n</div>';
    expect(checklistProgress(source)).toBeNull();
    const html = renderMarkdown('<input type="checkbox" data-checklist-index="7">\n\n- [ ] Vraie case', { interactiveCheckboxes: true });
    const dom = new DOMParser().parseFromString(html, 'text/html');
    expect([...dom.querySelectorAll<HTMLInputElement>('input')].map((box) => box.dataset.checklistIndex)).toEqual([undefined, '0']);
  });

  test('conserve les tabulations du Markdown imbriqué', () => {
    const source = '- [x] Parent\n\t- [ ] Enfant';
    expect(checklistProgress(source)).toBe(50);
    expect(toggleChecklistItem(source, 1)).toBe('- [x] Parent\n\t- [x] Enfant');
  });

  test('ignore une tabulation dans les crochets et reconnaît une liste après un bloc indenté', () => {
    const source = '- [\t] Sans case\n\n    code\n2. [x] Vraie case';
    expect(getChecklistItems(source)).toEqual([{ index: 0, text: 'Vraie case', checked: true }]);
    expect(renderMarkdown(source, { interactiveCheckboxes: true })).toContain('data-checklist-index="0"');
  });

  test('réserve 100 % à une liste entièrement cochée', () => {
    expect(checklistProgress('- [x] Élément fait\n'.repeat(199) + '- [ ] Dernière étape')).toBe(99);
    expect(checklistProgress('- [x] Tous faits')).toBe(100);
  });
});

describe('poignées de glisser-déposer Markdown', () => {
  test('ajoute une poignée aux puces et aux cases qui ont un voisin dans leur liste', () => {
    const source = '- Première puce\n- [x] Une case\n\n### Autre liste\n\n- Élément isolé';
    const html = renderMarkdown(source, { reorderableLists: true });
    const body = new DOMParser().parseFromString(html, 'text/html').body;
    const handles = [...body.querySelectorAll<HTMLButtonElement>('li > button[data-list-drag-handle]')];
    expect(handles.map((handle) => [handle.draggable, handle.getAttribute('aria-label')])).toEqual([
      [true, 'Déplacer l’élément 1'],
      [true, 'Déplacer l’élément 2'],
    ]);
    expect(body.querySelector<HTMLInputElement>('input[type="checkbox"]')?.disabled).toBe(true);
    expect(renderMarkdown(source, { interactiveCheckboxes: true })).not.toContain('data-list-drag-handle');
  });

  test('ignore les poignées et index ajoutés dans le HTML de la note', () => {
    const source = '<ul><li data-list-index="7"><button data-list-drag-handle="7">Texte</button></li></ul>\n\n- a\n- b';
    const html = renderMarkdown(source, { reorderableLists: true });
    const body = new DOMParser().parseFromString(html, 'text/html').body;
    expect(body.querySelector('ul:first-child [data-list-drag-handle]')).toBeNull();
    expect(body.querySelector('ul:first-child [data-list-index]')).toBeNull();
    expect(body.querySelectorAll('button[data-list-drag-handle]')).toHaveLength(2);
  });
});
