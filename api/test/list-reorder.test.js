import { test } from 'node:test';
import assert from 'node:assert/strict';
import { listItemPositions, reorderMarkdownListItem } from '../src/list-reorder.js';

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
});

test('bornes sans effet', () => {
  const source = '- a\n- b\n';
  assert.equal(reorderMarkdownListItem(source, 0, 'up'), source);
  assert.equal(reorderMarkdownListItem(source, 1, 'down'), source);
  assert.equal(reorderMarkdownListItem(source, 9, 'up'), source);
});
