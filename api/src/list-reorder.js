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
function lineEnding(line) { return line.match(/[\r\n]+$/)?.[0] ?? ''; }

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
  const contentIndent = indent + match[1].length + marker.length + match[3].length;
  return { match, body, marker, ordered, kind, indent, contentIndent };
}

function quoteDepthOf(rawBody) {
  let out = rawBody;
  let depth = 0;
  while (quotePrefix.test(out)) { out = out.replace(quotePrefix, ''); depth++; }
  return depth;
}

function blankInsideQuote(body) { return unquote(body).trim() === ''; }

/**
 * @returns {Array<object>} items en ordre source.
 * Champs : `start`,`end`,`raw`,`indent`,`contentIndent`,`kind`,`ordered`,`marker`,`lineStart`,
 * `listKey`,`listStart`,`parent`,`container`,`siblingIndex`,`siblingCount`.
 */
export function listItemPositions(source) {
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
    const fence = fenceMarker.exec(fenceBody);

    if (inFence) {
      if (fence && fence[1][0] === inFence.marker[0] && fence[1].length >= inFence.marker.length) inFence = null;
      continue;
    }
    if (fence) { inFence = { marker: fence[1] }; continue; }

    const parsed = matchListItem(rawBody);
    if (!parsed) continue;

    const start = starts[i];
    const endLine = endOfItem(lines, starts, i, parsed, src);
    const end = endLine < lines.length ? starts[endLine] : src.length;
    const raw = src.slice(start, end);
    const itemEnd = trimTrailingBlank(raw, start, end);
    const container = `q${quoteDepthOf(rawBody)}`;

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

  // siblings : même conteneur + type + niveau + parent + liste contiguë
  const stack = [];
  items.sort((a, b) => a.start - b.start);
  items.forEach((item, index) => {
    item.index = index;
    while (stack.length && stack[stack.length - 1].indent >= item.indent && stack[stack.length - 1].container === item.container) stack.pop();
    item.parent = stack.length && stack[stack.length - 1].container === item.container ? stack[stack.length - 1].start : null;
    item.listKey = `${item.container}:${item.kind}:${item.indent}:${item.parent ?? ''}`;
    stack.push(item);
  });

  const groups = new Map();
  for (const item of items) {
    const list = groups.get(item.listKey) ?? [];
    item.siblingIndex = list.length;
    list.push(item);
    groups.set(item.listKey, list);
  }
  for (const list of groups.values()) {
    const listStart = Math.min(...list.map((item) => item.start));
    list.sort((a, b) => a.start - b.start);
    list.forEach((item, i) => { item.siblingIndex = i; item.siblingCount = list.length; item.listStart = listStart; });
  }

  return items;
}

function endOfItem(lines, starts, i, parsed, src) {
  let endLine = i + 1;
  let j = i + 1;
  let innerFence = null;
  while (j < lines.length) {
    const rawBody = stripEol(lines[j]);
    const fenceBody = unquote(rawBody);
    const fence = fenceMarker.exec(fenceBody);
    if (innerFence) {
      if (fence && fence[1][0] === innerFence.marker[0] && fence[1].length >= innerFence.marker.length) innerFence = null;
      j++; endLine = j; continue;
    }
    if (fence) { innerFence = { marker: fence[1] }; j++; endLine = j; continue; }
    if (blankInsideQuote(rawBody)) { j++; continue; }

    const nextIndent = indentationOf(unquote(rawBody));
    const nextItem = matchListItem(rawBody);
    if (nextItem && nextIndent <= parsed.indent && quoteDepthOf(rawBody) === quoteDepthOf(lines[i])) break;
    if (nextIndent >= parsed.contentIndent) { j++; endLine = j; continue; }
    if (nextIndent <= parsed.indent) break;
    if (nextIndent >= parsed.indent + 1) { j++; endLine = j; continue; }
    break;
  }
  return endLine;
}

function trimTrailingBlank(raw, start, end) {
  let end2 = end;
  while (end2 > start && /[\s\r\n]/.test(raw[end2 - start - 1] ?? '')) end2--;
  return end2 > start ? end2 : end;
}

/** Renumber ordered siblings at `indent` inside a contiguous list slice. */
function renumberOrdered(block, indent, startNumber = 1) {
  const lines = splitLinesKeepEnds(block);
  let n = null;
  const out = [];
  for (const line of lines) {
    const rawBody = stripEol(line);
    const parsed = matchListItem(rawBody);
    if (parsed && parsed.ordered && parsed.indent === indent) {
      if (n === null) n = startNumber;
      const style = parsed.marker.endsWith(')') ? ')' : '.';
      const newMarker = `${n}${style}`;
      const markerAt = parsed.match[1].length; // after removing quote; raw line may have `> ` prefix
      const rawIndex = rawBody.indexOf(parsed.marker, markerAt);
      // blockquote prefix isn't renumbered; find marker in raw line
      const idx = rawIndex >= 0 ? rawIndex : rawBody.indexOf(parsed.marker);
      out.push(rawBody.slice(0, idx) + newMarker + rawBody.slice(idx + parsed.marker.length) + lineEnding(line));
      n += 1;
    } else {
      out.push(line);
    }
  }
  return out.join('');
}

/** Déplace un item Markdown vers le haut/le bas dans sa liste, avec son sous-arbre. */
export function reorderMarkdownListItem(source, index, direction) {
  if (!source || (direction !== 'up' && direction !== 'down')) return source;
  const src = String(source);
  const items = listItemPositions(src);
  const from = items[index];
  if (!from) return source;

  const siblings = items.filter((item) => item.listKey === from.listKey).sort((a, b) => a.start - b.start);
  const pos = siblings.findIndex((item) => item.start === from.start);
  const to = siblings[pos + (direction === 'up' ? -1 : 1)];
  if (!to) return source;

  const first = from.start < to.start ? from : to;
  const second = from.start < to.start ? to : from;

  const listStart = Math.min(...siblings.map((item) => item.start));
  const listEnd = Math.max(...siblings.map((item) => item.end));
  const listSlice = src.slice(listStart, listEnd);

  const aStart = first.start - listStart;
  const aEnd = first.end - listStart;
  const bStart = second.start - listStart;
  const bEnd = second.end - listStart;

  const aRaw = listSlice.slice(aStart, aEnd);
  const bRaw = listSlice.slice(bStart, bEnd);
  const middle = listSlice.slice(aEnd, bStart);

  const reordered = listSlice.slice(0, aStart) + bRaw + middle + aRaw + listSlice.slice(bEnd);

  const orderedFirst = siblings.find((item) => item.ordered);
  const startNumber = orderedFirst ? Number.parseInt(orderedFirst.marker, 10) || 1 : 1;
  const renumbered = renumberOrdered(reordered, from.indent, startNumber);

  return src.slice(0, listStart) + renumbered + src.slice(listEnd);
}
