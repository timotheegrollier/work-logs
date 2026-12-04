export interface MarkdownListItem {
  index: number;
  start: number;
  end: number;
  raw: string;
  indent: number;
  contentIndent: number;
  kind: 'ul' | 'ol';
  ordered: boolean;
  marker: string;
  line: number;
  lineStart: number;
  lineEnd: number;
  container: string;
  parent: number | null;
  listKey: string;
  listStart?: number;
  siblingIndex: number;
  siblingCount: number;
}

export function listItemPositions(source: string, options?: { sameMarker?: boolean }): MarkdownListItem[];
export function reorderMarkdownListItem(source: string, index: number, direction: 'up' | 'down'): string;
export function moveMarkdownListItem(source: string, fromIndex: number, toIndex: number, placement: 'before' | 'after'): string;
