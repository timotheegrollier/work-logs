/**
 * Réordonnancement source-level des listes Markdown.
 *
 * On ne réécrit pas le document : on déplace un item **avec son sous-arbre**
 * dans la même liste (même niveau, même type, même conteneur), puis on renumérote
 * les listes ordonnées. Puces, cases `[ ]`/`[x]`, indentation, texte, blancs et
 * fins de ligne sont préservés. Les blocs de code sont ignorés.
 *
 * Scanner dédié (marked ne donne pas les offsets source). Couvre les listes
 * `-`, `+`, `*`, `1.`, `1)`, checklists `- [ ]`/`- [x]`, listes imbriquées et
 * listes dans blockquote `>`. Les listes dans blocs de code sont exclues.
 */

const listMarker = /^([ \t]*)([-+*]|\d{1,9}[.)])([ \t]+|$)/;
const thematicBreak = /^[ \t]*(?:(?:-[ \t]*){3,}|(?:\*[ \t]*){3,}|(?:_[ \t]*){3,})$/;
const fenceMarker = /^[ \t]{0,3}(`{3,}(?!`)(?=[^`]*$)|~{3,})/;
const fenceClose = /^[ \t]*(`{3,}|~{3,})[ \t]*$/;
const quotePrefix = /^ {0,3}>[ \t]?/;

/** @returns {string[]} lignes avec fins de ligne conservées (CRLF/CR/LF), sans entrée vide finale. */
function splitLinesKeepEnds(source) {
  if (!source) return [];
  const lines = [];
  let start = 0;
  for (let i = 0; i < source.length; i++) {
    if (source[i] !== '\n' && source[i] !== '\r') continue;
    const end = source[i] === '\r' && source[i + 1] === '\n' ? i + 2 : i + 1;
    lines.push(source.slice(start, end));
    start = end;
    i = end - 1;
  }
  if (start < source.length) lines.push(source.slice(start));
  return lines;
}

function stripEol(line) { return line.replace(/[\r\n]+$/, ''); }

/** Retire les préfixes blockquote pour reconnaître une liste, en gardant le brut pour la source. */
function unquote(body) {
  let out = body;
  while (quotePrefix.test(out)) out = out.replace(quotePrefix, '');
  return out;
}

function indentationOf(body) {
  const match = /^[ \t]*/.exec(body)?.[0] ?? '';
  let columns = 0;
  for (const ch of match) columns += ch === '\t' ? 4 - columns % 4 : 1;
  return columns;
}

function matchListItem(rawBody) {
  const body = unquote(rawBody);
  if (thematicBreak.test(body)) return null;
  const match = listMarker.exec(body);
  if (!match) return null;
  const marker = match[2];
  const ordered = /^\d/.test(marker);
  const kind = ordered ? 'ol' : 'ul';
  const indent = indentationOf(match[1]);
  const contentIndent = indentationOf(match[1] + ' '.repeat(marker.length) + match[3]);
  return { match, body, marker, ordered, kind, indent, contentIndent };
}

function quoteDepthOf(rawBody) {
  let out = rawBody;
  let depth = 0;
  while (quotePrefix.test(out)) { out = out.replace(quotePrefix, ''); depth++; }
  return depth;
}

function blankInsideQuote(body) { return unquote(body).trim() === ''; }

function closesFence(body, open) {
  const marker = fenceClose.exec(body)?.[1];
  return marker?.[0] === open[0] && marker.length >= open.length;
}

/**
 * @returns {Array<object>} items en ordre source.
 * Champs : `start`,`end`,`raw`,`indent`,`contentIndent`,`kind`,`ordered`,`marker`,`lineStart`,
 * `listKey`,`listStart`,`parent`,`container`,`siblingIndex`,`siblingCount`.
 */
export function listItemPositions(source, { sameMarker = false } = {}) {
  const src = String(source ?? '');
  const lines = splitLinesKeepEnds(src);
  const starts = [];
  let off = 0;
  for (const line of lines) { starts.push(off); off += line.length; }

  /** @type {Array<object>} */
  const items = [];
  let inFence = null;

  for (let i = 0; i < lines.length; i++) {
    const rawBody = stripEol(lines[i]);
    const fenceBody = unquote(rawBody);
    const start = starts[i];
    const indent = indentationOf(fenceBody);
    const depth = quoteDepthOf(rawBody);
    const container = `q${depth}`;

    if (inFence && depth >= inFence.depth && (indent >= inFence.indent || !fenceBody.trim())) {
      if (indent < inFence.indent + 4 && closesFence(fenceBody, inFence.marker)) inFence = null;
      continue;
    }
    inFence = null;
    const fence = fenceMarker.exec(fenceBody.trimStart())?.[1];
    if (fence) {
      const containingItem = items.findLast(item => item.container === container && item.end > start && indent >= item.contentIndent);
      const base = containingItem?.contentIndent ?? 0;
      if (indent < base + 4) inFence = { marker: fence, indent: base, depth };
      continue;
    }

    const parsed = matchListItem(rawBody);
    if (!parsed) continue;

    const itemFence = fenceMarker.exec(parsed.body.slice(parsed.match[0].length))?.[1];
    const endLine = endOfItem(lines, i, parsed, depth, itemFence);
    const end = endLine < lines.length ? starts[endLine] : src.length;
    const raw = src.slice(start, end);
    const itemEnd = start + stripEol(raw).length;
    if (itemFence) inFence = { marker: itemFence, indent: parsed.contentIndent, depth };

    items.push({
      start,
      lineStart: start,
      end: itemEnd,
      raw: src.slice(start, itemEnd),
      indent: parsed.indent,
      contentIndent: parsed.contentIndent,
      kind: parsed.kind,
      ordered: parsed.ordered,
      marker: parsed.marker,
      line: i,
      container,
      lineEnd: start + parsed.body.length + (lines[i].length - rawBody.length),
    });
  }

  // Les éléments d'une même liste ne sont séparés que par des lignes vides.
  const stack = [];
  const activeGroups = new Map();
  const groups = [];
  const positions = [];
  for (const item of items) {
    while (stack.length) {
      const parent = stack.at(-1);
      if (parent.indent < item.indent && parent.end > item.start) break;
      stack.pop();
    }
    const parent = stack.at(-1);
    const quoteDepth = Number(item.container.slice(1));
    const baseIndent = parent?.container === item.container ? parent.contentIndent : 0;
    if (item.indent >= baseIndent + 4) continue;
    item.parent = parent?.start ?? null;
    item.index = positions.length;
    const level = `${item.container}:${item.indent}:${item.parent ?? ''}`;
    let list = activeGroups.get(level);
    const previous = list?.at(-1);
    const sameFamily = previous?.kind === item.kind && (!sameMarker || previous.marker.at(-1) === item.marker.at(-1));
    if (!sameFamily || !isListGap(src.slice(previous.end, item.start), quoteDepth)) {
      list = [];
      activeGroups.set(level, list);
      groups.push(list);
    }
    item.siblingIndex = list.length;
    item.listKey = String(list[0]?.start ?? item.start);
    list.push(item);
    positions.push(item);
    stack.push(item);
  }
  for (const list of groups) {
    for (const item of list) {
      item.siblingCount = list.length;
      item.listStart = list[0].start;
    }
  }
  return positions;
}

function isListGap(gap, quoteDepth) {
  const between = gap.replace(/^(?:\r\n|\n|\r)/, '');
  return splitLinesKeepEnds(between).every((line) => blankInsideQuote(line) && quoteDepthOf(line) === quoteDepth);
}

function endOfItem(lines, i, parsed, depth, innerFence) {
  let endLine = i + 1;
  let j = i + 1;
  while (j < lines.length) {
    const rawBody = stripEol(lines[j]);
    const fenceBody = unquote(rawBody);
    const nextIndent = indentationOf(fenceBody);
    const blank = !fenceBody.trim();
    const inItem = quoteDepthOf(rawBody) >= depth && (nextIndent >= parsed.contentIndent || blank);
    if (innerFence) {
      if (!inItem) break;
      if (closesFence(fenceBody, innerFence)) innerFence = undefined;
      j++; endLine = j; continue;
    }
    const fence = fenceMarker.exec(fenceBody.trimStart())?.[1];
    if (fence) {
      if (!inItem) break;
      innerFence = fence;
    }
    if (blank) { j++; continue; }

    if (nextIndent < parsed.contentIndent) break;
    j++; endLine = j;
  }
  return endLine;
}

function renumberItem(item, number) {
  const marker = `${number}${item.marker.at(-1)}`;
  const widthChange = marker.length - item.marker.length;
  const markerAt = item.raw.indexOf(item.marker);
  const text = item.raw.slice(0, markerAt) + marker + item.raw.slice(markerAt + item.marker.length);
  if (!widthChange) return text;

  // En passant de 9. à 10., les lignes continuées doivent suivre le retrait du texte.
  const [first, ...rest] = splitLinesKeepEnds(text);
  return first + rest.map(line => {
    let body = line;
    for (let depth = Number(item.container.slice(1)); depth > 0; depth--) body = body.replace(quotePrefix, '');
    const indent = /^[ \t]*/.exec(body)[0];
    const columns = indentationOf(indent);
    if (columns < item.contentIndent || !body.trim()) return line;
    const shifted = widthChange > 0 ? indent + ' '.repeat(widthChange) : ' '.repeat(columns + widthChange);
    return line.slice(0, line.length - body.length) + shifted + body.slice(indent.length);
  }).join('');
}

function moveWithinList(source, siblings, from, position) {
  const destination = position > from.siblingIndex ? position - 1 : position;
  if (destination === from.siblingIndex) return source;
  const first = siblings[0];
  const last = siblings.at(-1);
  const moved = [...siblings];
  moved.splice(from.siblingIndex, 1);
  moved.splice(destination, 0, from);
  const startNumber = Number.parseInt(first.marker, 10);
  const block = moved.map((item, index) => {
    const separator = index === 0 ? '' : source.slice(siblings[index - 1].end, siblings[index].start);
    return separator + (first.ordered ? renumberItem(item, startNumber + index) : item.raw);
  }).join('');
  return source.slice(0, first.start) + block + source.slice(last.end);
}

/** Déplace un item Markdown vers le haut/le bas dans sa liste, avec son sous-arbre. */
export function reorderMarkdownListItem(source, index, direction) {
  if (!source || (direction !== 'up' && direction !== 'down')) return source;
  const items = listItemPositions(source);
  const from = items[index];
  if (!from) return source;
  const siblings = items.filter((item) => item.listKey === from.listKey);
  const next = from.siblingIndex + (direction === 'up' ? -1 : 1);
  if (!siblings[next]) return source;
  return moveWithinList(source, siblings, from, direction === 'up' ? next : next + 1);
}

/** Dépose un item avant ou après un autre item de sa liste. */
export function moveMarkdownListItem(source, fromIndex, toIndex, placement) {
  if (fromIndex === toIndex || (placement !== 'before' && placement !== 'after')) return source;
  const items = listItemPositions(source, { sameMarker: true });
  const from = items[fromIndex];
  const to = items[toIndex];
  if (!from || !to || from.listKey !== to.listKey) return source;
  const siblings = items.filter((item) => item.listKey === from.listKey);
  return moveWithinList(source, siblings, from, to.siblingIndex + (placement === 'after' ? 1 : 0));
}
