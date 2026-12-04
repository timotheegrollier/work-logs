import { test } from 'node:test';
import assert from 'node:assert/strict';
import { listItemPositions, moveMarkdownListItem, reorderMarkdownListItem } from '../src/list-reorder.js';

test('ordonnée : renumérote sans toucher aux puces', () => {
  assert.equal(reorderMarkdownListItem('1. a\n2. b\n3. c\n', 1, 'up'), '1. b\n2. a\n3. c\n');
  assert.equal(reorderMarkdownListItem('1) a\n2) b\n', 1, 'up'), '1) b\n2) a\n');
  assert.equal(reorderMarkdownListItem('5. a\n6. b\n', 1, 'up'), '5. b\n6. a\n');
});

test('non ordonnée + checklist : préserve puce, état, indentation, fins de ligne', () => {
  const source = '- [ ] a\n- [x] b\r\n- [ ] c\n';
  assert.equal(reorderMarkdownListItem(source, 1, 'up'), '- [x] b\n- [ ] a\r\n- [ ] c\n');
  const nested = '- a\n  - a1\n  - a2\n- b\n';
  assert.equal(reorderMarkdownListItem(nested, 3, 'up'), '- b\n- a\n  - a1\n  - a2\n');
  assert.equal(reorderMarkdownListItem('+ a\n* b\n', 1, 'up'), '* b\n+ a\n');
});

test('blockquote : liste dans citation', () => {
  assert.equal(reorderMarkdownListItem('> - e\n> - f\n', 1, 'up'), '> - f\n> - e\n');
});

test('blocs de code exclus', () => {
  const source = '- a\n```\n- not a list\n```\n- b\n';
  assert.equal(listItemPositions(source).length, 2);
  assert.equal(moveMarkdownListItem(source, 0, 1, 'after'), source);
  const indentedCode = '    - code\n    - encore du code\n\n- a\n- b';
  assert.equal(listItemPositions(indentedCode).length, 2);
  assert.equal(moveMarkdownListItem(indentedCode, 0, 1, 'after'), indentedCode.replace('- a\n- b', '- b\n- a'));
});

test('bornes sans effet', () => {
  const source = '- a\n- b\n';
  assert.equal(reorderMarkdownListItem(source, 0, 'up'), source);
  assert.equal(reorderMarkdownListItem(source, 1, 'down'), source);
  assert.equal(reorderMarkdownListItem(source, 9, 'up'), source);
});

test('déplace un sous-arbre sur plusieurs rangs en conservant la citation et les CRLF', () => {
  const source = '> 7. Parent\r\n>    - Enfant\r\n> 8. Milieu\r\n> 9. Dernier';
  assert.equal(moveMarkdownListItem(source, 0, 3, 'after'), '> 7. Milieu\r\n> 8. Dernier\r\n> 9. Parent\r\n>    - Enfant');
  assert.equal(moveMarkdownListItem(source, 3, 0, 'before'), '> 7. Dernier\r\n> 8. Parent\r\n>    - Enfant\r\n> 9. Milieu');
});

test('refuse un dépôt dans une autre liste ou à un autre niveau', () => {
  const source = '- Parent\n  - Enfant\n- Deuxième\n\n## Autre liste\n\n- Autre';
  assert.equal(moveMarkdownListItem(source, 0, 1, 'after'), source);
  assert.equal(moveMarkdownListItem(source, 0, 3, 'before'), source);
  assert.equal(moveMarkdownListItem(source, 0, 2, 'before'), source);
  const separated = '- A\n\n ---\n\n- B';
  assert.equal(moveMarkdownListItem(separated, 0, 1, 'after'), separated);
});

test('emporte le code clôturé imbriqué avec son item sans créer de fausses puces', () => {
  const tree = '- A\n  - enfant\n    ```\n    - faux\n    - autre faux\n    ```';
  const source = `${tree}\n- B`;
  assert.deepEqual(listItemPositions(source).map((item) => item.line), [0, 1, 6]);
  assert.equal(moveMarkdownListItem(source, 0, 2, 'after'), `- B\n${tree}`);
});

test('adapte le retrait des enfants à la largeur du nouveau numéro', () => {
  const source = '8. Parent\n   - Enfant\n9. Milieu\n10. Dernier';
  const moved = '8. Milieu\n9. Dernier\n10. Parent\n    - Enfant';
  assert.equal(moveMarkdownListItem(source, 0, 3, 'after'), moved);
  assert.equal(moveMarkdownListItem(moved, 2, 0, 'before'), source);
});
