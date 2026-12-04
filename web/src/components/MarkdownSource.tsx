import { useMemo, useRef, useState, type DragEvent, type RefObject } from 'react';
import { flushSync } from 'react-dom';
import { listItemPositions, moveMarkdownListItem } from '../markdown';

type DropSide = 'before' | 'after';
type DropTarget = { index: number; line: number; side: DropSide };
const dragType = 'application/x-worklogs-list-item';

export function MarkdownSource({ source, sourceRef, disabled, onChange }: {
  source: string;
  sourceRef: RefObject<HTMLTextAreaElement | null>;
  disabled: boolean;
  onChange: (source: string) => void;
}) {
  const rowsRef = useRef<HTMLDivElement>(null);
  const dragged = useRef<{ index: number; source: string } | null>(null);
  const [destination, setDestination] = useState<DropTarget | null>(null);
  const items = useMemo(() => listItemPositions(source, { sameMarker: true }), [source]);
  const byLine = useMemo(() => new Map(items.filter(item => item.siblingCount > 1).map(item => [item.line, item])), [items]);

  const finishDrag = () => {
    dragged.current = null;
    setDestination(null);
  };

  const findDestination = (y: number): DropTarget | null => {
    if (disabled || dragged.current?.source !== source) return null;
    const from = items[dragged.current.index];
    const rows = rowsRef.current?.children;
    if (!from || !rows) return null;
    for (const to of byLine.values()) {
      if (to.listKey !== from.listKey || to === from) continue;
      const lastLine = to.line + to.raw.split(/\r\n?|\n/).length - 1;
      const firstRow = rows[to.line];
      const first = firstRow.getBoundingClientRect();
      const last = rows[lastLine].getBoundingClientRect();
      if (y < first.top || y >= last.bottom) continue;
      const grip = firstRow.querySelector('button')?.getBoundingClientRect() ?? first;
      const side = y < grip.top + grip.height / 2 ? 'before' : 'after';
      const position = to.siblingIndex + (side === 'after' ? 1 : 0);
      if (position === from.siblingIndex || position === from.siblingIndex + 1) return null;
      return { index: to.index, line: side === 'before' ? to.line : lastLine, side };
    }
    return null;
  };

  const onDragOver = (event: DragEvent) => {
    if (!dragged.current || !event.dataTransfer.types.includes(dragType)) return;
    const next = findDestination(event.clientY);
    if (next) {
      event.preventDefault();
      event.dataTransfer.dropEffect = 'move';
    }
    setDestination(current => current?.line === next?.line && current?.side === next?.side ? current : next);
  };

  const onDrop = (event: DragEvent) => {
    if (!dragged.current || !event.dataTransfer.types.includes(dragType)) return;
    event.preventDefault();
    const target = findDestination(event.clientY);
    const from = dragged.current.index;
    finishDrag();
    if (target) move(from, target.index, target.side, false);
  };

  const move = (fromIndex: number, toIndex: number, side: DropSide, keyboard: boolean) => {
    const next = moveMarkdownListItem(source, fromIndex, toIndex, side);
    if (next === source) return;
    const from = items[fromIndex];
    const to = items[toIndex];
    const position = to.siblingIndex + (side === 'after' ? 1 : 0) - (from.siblingIndex < to.siblingIndex ? 1 : 0);
    const moved = listItemPositions(next, { sameMarker: true }).find(item => item.listKey === from.listKey && item.siblingIndex === position);
    flushSync(() => onChange(next));
    if (!moved) return;
    if (keyboard) {
      rowsRef.current?.children[moved.line]?.querySelector('button')?.focus();
    } else {
      const start = next.slice(0, moved.start).replace(/\r\n?/g, '\n').length;
      sourceRef.current?.focus({ preventScroll: true });
      sourceRef.current?.setSelectionRange(start, start);
    }
  };

  return <div
    className="markdown-source no-print"
    onDragOver={onDragOver}
    onDragLeave={event => {
      if (!(event.relatedTarget instanceof Node) || !event.currentTarget.contains(event.relatedTarget)) setDestination(null);
    }}
    onDrop={onDrop}
  >
    <textarea
      ref={sourceRef}
      className="source no-print"
      aria-label="Contenu en Markdown"
      placeholder={'## Ce que j’ai fait\n\n- …\n\n> Décision : …'}
      value={source}
      spellCheck
      onChange={event => onChange(event.target.value)}
      onScroll={event => {
        if (rowsRef.current) rowsRef.current.scrollTop = event.currentTarget.scrollTop;
      }}
    />
    {byLine.size > 0 && <div className="markdown-source-layout" ref={rowsRef}>
      {/* Les lignes du miroir suivent les retours à la ligne du champ sans toucher au curseur. */}
      {source.split(/\r\n?|\n/).map((line, index) => {
        const item = byLine.get(index);
        return <div
          key={index}
          className="markdown-source-row"
          data-source-line={line}
          data-drop-side={dragged.current?.source === source && destination?.line === index ? destination.side : undefined}
        >
          {item && <button
            type="button"
            className="list-drag-handle"
            draggable={!disabled}
            disabled={disabled}
            aria-label={`Déplacer l’élément ${item.index + 1}`}
            title="Glisser pour déplacer · ↑/↓ au clavier"
            onDragStart={event => {
              event.dataTransfer.effectAllowed = 'move';
              event.dataTransfer.setData(dragType, String(item.index));
              dragged.current = { index: item.index, source };
            }}
            onDragEnd={finishDrag}
            onKeyDown={event => {
              if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
              event.preventDefault();
              const up = event.key === 'ArrowUp';
              const to = items.find(candidate => candidate.listKey === item.listKey && candidate.siblingIndex === item.siblingIndex + (up ? -1 : 1));
              if (to) move(item.index, to.index, up ? 'before' : 'after', true);
            }}
          />}
        </div>;
      })}
    </div>}
  </div>;
}
