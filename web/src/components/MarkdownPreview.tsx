import { useMemo, useRef, type DragEvent, type KeyboardEvent, type MouseEvent } from 'react';
import { flushSync } from 'react-dom';
import { listItemPositions, moveMarkdownListItem } from '../markdown';

type DropSide = 'before' | 'after';
type DropTarget = { element: HTMLElement; index: number; side: DropSide };

export function MarkdownPreview({ html, source, reorderable, onChange, onClick }: {
  html: string;
  source: string;
  reorderable: boolean;
  onChange: (source: string) => void;
  onClick: (event: MouseEvent<HTMLElement>) => void;
}) {
  const drag = useRef<{ element: HTMLElement; index: number; source: string } | null>(null);
  const destination = useRef<DropTarget | null>(null);
  const items = useMemo(() => reorderable ? listItemPositions(source, { sameMarker: true }) : [], [reorderable, source]);
  const markup = useMemo(() => ({ __html: html }), [html]);

  function showDestination(target: DropTarget | null) {
    const current = destination.current;
    if (current?.element === target?.element && current?.side === target?.side) return;
    if (current) delete current.element.dataset.listDropSide;
    if (target) target.element.dataset.listDropSide = target.side;
    destination.current = target;
  }

  function findDestination(event: DragEvent<HTMLElement>): DropTarget | null {
    const from = drag.current;
    if (!reorderable || !from || from.source !== source) return null;
    let element = (event.target as Element).closest<HTMLElement>('li[data-list-index]');
    // Toute la surface d'un élément parent, sous-liste comprise, accepte le dépôt.
    while (element && element.parentElement !== from.element.parentElement) {
      element = element.parentElement?.closest<HTMLElement>('li[data-list-index]') ?? null;
    }
    if (!element || element === from.element) return null;
    const index = Number(element.dataset.listIndex);
    const item = items[index];
    if (!item || item.listKey !== items[from.index]?.listKey) return null;
    const bounds = element.getBoundingClientRect();
    const side = event.clientY < bounds.top + bounds.height / 2 ? 'before' : 'after';
    const position = item.siblingIndex + (side === 'after' ? 1 : 0);
    const origin = items[from.index].siblingIndex;
    return position === origin || position === origin + 1 ? null : { element, index, side };
  }

  function onKeyDown(event: KeyboardEvent<HTMLElement>) {
    if (!reorderable || (event.key !== 'ArrowUp' && event.key !== 'ArrowDown')) return;
    const handle = (event.target as Element).closest<HTMLButtonElement>('button[data-list-drag-handle]');
    const item = items[Number(handle?.dataset.listDragHandle)];
    if (!item) return;
    event.preventDefault();
    const up = event.key === 'ArrowUp';
    const siblingIndex = item.siblingIndex + (up ? -1 : 1);
    const target = items.find(candidate => candidate.listKey === item.listKey && candidate.siblingIndex === siblingIndex);
    if (!target) return;
    const next = moveMarkdownListItem(source, item.index, target.index, up ? 'before' : 'after');
    if (next === source) return;
    const moved = listItemPositions(next, { sameMarker: true }).find(candidate =>
      candidate.listKey === item.listKey && candidate.siblingIndex === siblingIndex);
    const preview = event.currentTarget;
    flushSync(() => onChange(next));
    if (moved) preview.querySelector<HTMLButtonElement>(`button[data-list-drag-handle="${moved.index}"]`)?.focus();
  }

  return <article
    className="prose"
    aria-label="Aperçu"
    onClick={onClick}
    onKeyDown={onKeyDown}
    onDragStart={event => {
      const handle = (event.target as Element).closest<HTMLButtonElement>('button[data-list-drag-handle]');
      if (!handle) return;
      const index = Number(handle.dataset.listDragHandle);
      const element = handle.closest('li');
      if (!reorderable || !element || !items[index]) {
        event.preventDefault();
        return;
      }
      drag.current = { element, index, source };
      event.dataTransfer.effectAllowed = 'move';
      event.dataTransfer.setData('application/x-worklogs-list-item', String(index));
    }}
    onDragOver={event => {
      const target = findDestination(event);
      if (target) {
        event.preventDefault();
        event.dataTransfer.dropEffect = 'move';
      }
      showDestination(target);
    }}
    onDragLeave={event => {
      if (!(event.relatedTarget instanceof Node) || !event.currentTarget.contains(event.relatedTarget)) showDestination(null);
    }}
    onDrop={event => {
      const from = drag.current;
      if (!from) return;
      event.preventDefault();
      const target = findDestination(event);
      showDestination(null);
      drag.current = null;
      if (!target) return;
      const next = moveMarkdownListItem(source, from.index, target.index, target.side);
      if (next !== source) onChange(next);
    }}
    onDragEnd={() => {
      showDestination(null);
      drag.current = null;
    }}
    dangerouslySetInnerHTML={markup}
  />;
}
