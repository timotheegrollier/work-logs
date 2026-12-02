import { memo, useState, type CSSProperties } from 'react';
import { dayLabel, groupByDay, groupTabs, plainText, todayISO, type Category, type EntrySummary, type JournalItem, type Project } from '../lib';
import { groupByCategory } from '../categories';
import { CategoryBadge } from './CategoryPicker';

/** Mémoïsé : l'en-tête (recherche) se redessine à chaque frappe, pas le journal. */
export const EntryList = memo(function EntryList({
  entries,
  projects,
  categories = [],
  grouped = false,
  selectedId,
  onSelect,
  picked = [],
  onPick,
  onPin,
  onMerge,
  mergeInto,
  onCreate,
  onCreateDocument,
  searching,
}: {
  entries: EntrySummary[];
  projects: Project[];
  categories?: Category[];
  grouped?: boolean;
  selectedId: string | null;
  onSelect: (id: string) => void;
  /** Entrées cochées pour une fusion (§70). */
  picked?: string[];
  onPick?: (ids: string[]) => void;
  /** Épingle une note (ou la relâche) depuis la ligne du journal. */
  onPin?: (id: string, pinned: boolean) => void;
  onMerge?: (target?: string) => void;
  /** Note de tâche ouverte : elle peut recevoir les notes cochées (§102). */
  mergeInto?: { id: string; title: string } | null;
  onCreate: () => void;
  onCreateDocument: () => void;
  searching: boolean;
}) {
  // Archiver = masquer du journal sans rien détruire : les documents archivés
  // (locaux comme Google) restent ouvrables et restaurables depuis ci-dessous.
  const active = entries.filter((entry) => !entry.archived);
  const archived = entries.filter((entry) => entry.archived);
  // Épinglées : leur propre section en tête, hors des groupes de dates. On regroupe
  // d'abord les onglets Google, pour ne pas couper un document en deux listes.
  const groupedItems = groupTabs(active);
  const pinnedItems = groupedItems.filter((item) => item.entry.pinned);
  const pinnedIds = new Set(pinnedItems.flatMap((item) => [item.entry.id, ...item.tabs.map((tab) => tab.id)]));
  const others = active.filter((entry) => !pinnedIds.has(entry.id));
  // Les lignes archivées ne sont montées qu'une fois le dépliant ouvert :
  // le journal reste léger et les assertions « masqué » portent sur le DOM.
  const [archivesOpen, setArchivesOpen] = useState(false);
  const colors = new Map(projects.map((p) => [p.id, p.color]));

  return (
    <section className={'journal' + (picked.length ? ' is-picking' : '')} aria-label="Journal">
      {picked.length > 0 && onPick && (
        <div className="entry-pick-bar" role="group" aria-label="Entrées choisies">
          <span>{picked.length} choisie{picked.length > 1 ? 's' : ''}</span>
          <button className="task-primary" disabled={picked.length < 2} onClick={() => onMerge?.()}>✨ Fusionner</button>
          {mergeInto && picked.some((id) => id !== mergeInto.id) && <button className="task-primary" onClick={() => onMerge?.(mergeInto.id)}>✨ Fusionner dans « {mergeInto.title} »</button>}
          <button className="ghost" onClick={() => onPick([])}>Annuler</button>
        </div>
      )}
      <div className="journal-new">
        <button className="new-entry" onClick={() => onCreate()}>
          <span aria-hidden="true">＋</span> Nouvelle entrée
        </button>
        <button className="ghost new-document" onClick={onCreateDocument}>＋ Nouveau document</button>
      </div>

      {active.length === 0 && (
        <p className="empty">
          {searching ? 'Aucune entrée ne correspond.' : 'Rien encore. Écris la première.'}
        </p>
      )}

      {pinnedItems.length > 0 && (
        <section className="pinned-entries" aria-label="Épinglées">
          <h2 className="pinned-title"><span aria-hidden="true">★</span> Épinglées <span className="count">{pinnedItems.length}</span></h2>
          <ul>
            {pinnedItems.map((item) => (
              <EntryRow
                key={item.entry.id}
                item={item}
                colors={colors}
                categories={categories}
                selectedId={selectedId}
                onSelect={onSelect}
                picked={picked}
                onPick={onPick}
                onPin={onPin}
              />
            ))}
          </ul>
        </section>
      )}

      <EntryGroups entries={others} projects={projects} categories={categories} grouped={grouped} colors={colors} selectedId={selectedId} onSelect={onSelect} picked={picked} onPick={onPick} onPin={onPin} />

      {archived.length > 0 && (
        <details className="archives" open={archivesOpen} onToggle={(e) => setArchivesOpen(e.currentTarget.open)}>
          <summary>
            Archives <span className="count" title={`${archived.length} document${archived.length > 1 ? 's' : ''} archivé${archived.length > 1 ? 's' : ''}`}>{archived.length}</span>
          </summary>
          {archivesOpen && (
            <EntryGroups entries={archived} projects={projects} categories={categories} grouped={grouped} colors={colors} selectedId={selectedId} onSelect={onSelect} picked={picked} onPick={onPick} onPin={onPin} dimmed />
          )}
        </details>
      )}
    </section>
  );
});


function EntryGroups({ entries, projects, categories, grouped, ...props }: {
  entries: EntrySummary[];
  projects: Project[];
  categories: Category[];
  grouped: boolean;
  colors: Map<string, string>;
  selectedId: string | null;
  onSelect: (id: string) => void;
  picked: string[];
  onPick?: (ids: string[]) => void;
  onPin?: (id: string, pinned: boolean) => void;
  dimmed?: boolean;
}) {
  if (!grouped) return <DayGroups items={groupTabs(entries)} categories={categories} {...props} />;
  return <div className="category-item-groups">
    {groupByCategory(entries, categories, projects).map((group) => (
      <section key={group.id} className="category-item-group" aria-label={group.label}>
        <h3 className="category-group-title">{group.label} <span className="count">{group.items.length}</span></h3>
        <DayGroups items={groupTabs(group.items)} categories={categories} {...props} />
      </section>
    ))}
  </div>;
}

function DayGroups({
  items,
  colors,
  categories,
  selectedId,
  onSelect,
  picked,
  onPick,
  onPin,
  dimmed = false,
}: {
  items: JournalItem[];
  colors: Map<string, string>;
  categories: Category[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  picked: string[];
  onPick?: (ids: string[]) => void;
  onPin?: (id: string, pinned: boolean) => void;
  dimmed?: boolean;
}) {
  const byId = new Map(items.map((item) => [item.entry.id, item]));
  return (
    <ol className="days">
      {groupByDay(items.map(item => item.entry)).map(([date, ofDay]) => (
        <li key={date} className={date === todayISO() ? 'is-today' : undefined}>
          <h2 className="day">{dayLabel(date)}</h2>
          <ul>
            {ofDay.map((representative) => byId.get(representative.id)!).map((item) => (
              <EntryRow
                key={item.entry.id}
                item={item}
                colors={colors}
                categories={categories}
                selectedId={selectedId}
                onSelect={onSelect}
                picked={picked}
                onPick={onPick}
                onPin={onPin}
                dimmed={dimmed}
              />
            ))}
          </ul>
        </li>
      ))}
    </ol>
  );
}

function EntryRow({
  item,
  colors,
  categories,
  selectedId,
  onSelect,
  picked,
  onPick,
  onPin,
  dimmed = false,
}: {
  item: JournalItem;
  colors: Map<string, string>;
  categories: Category[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  picked: string[];
  onPick?: (ids: string[]) => void;
  onPin?: (id: string, pinned: boolean) => void;
  dimmed?: boolean;
}) {
  const { entry, title, tabs } = item;
  return (
    <li>
      <button
        className={'entry' + (tabs.some((t) => t.id === selectedId) || entry.id === selectedId ? ' is-selected' : '')
          + (dimmed ? ' is-archived' : '') + (entry.pinned ? ' is-pinned' : '')}
        aria-current={entry.id === selectedId || tabs.some(t => t.id === selectedId) ? 'true' : undefined}
        style={{ '--project': colors.get(entry.project_id ?? '') } as CSSProperties}
        onClick={() => onSelect(tabs.find(t => t.id === selectedId)?.id || entry.id)}
      >
        <span className="entry-title">
          {entry.project_id && (
            <span
              className="dot"
              style={{ background: colors.get(entry.project_id) }}
              aria-hidden="true"
            />
          )}
          {title}
          {/* Un document Google compte pour une ligne, quel que soit
              son nombre d'onglets : ils s'ouvrent dans l'éditeur. */}
          {tabs.length > 1 && (
            <span className="count" title={`${tabs.length} onglets`}>{tabs.length}</span>
          )}
        </span>
        <CategoryBadge categories={categories} categoryId={entry.category_id} />
        <span className="entry-excerpt">
          {plainText(entry.excerpt) || 'Vide'}
          {entry.attachments > 0 && (
            <span className="clip" title={`${entry.attachments} fichier(s)`}>
              {' '}📎 {entry.attachments}
            </span>
          )}
        </span>
      </button>
      {onPin && (
        <button
          className={'entry-pin icon' + (entry.pinned ? ' is-on' : '')}
          type="button"
          aria-label={entry.pinned ? `Désépingler ${title}` : `Épingler ${title}`}
          aria-pressed={!!entry.pinned}
          title={entry.pinned ? 'Désépingler' : 'Épingler en tête du journal'}
          onClick={() => onPin(entry.id, !entry.pinned)}
        >
          ★
        </button>
      )}
      {/* Les documents Google se fusionnent dans Google Docs, pas ici. */}
      {onPick && !entry.google_document_id && (
        <input
          type="checkbox"
          className="entry-pick"
          aria-label={`Choisir ${title} pour une fusion`}
          checked={picked.includes(entry.id)}
          onChange={(event) => onPick(event.target.checked ? [...picked, entry.id] : picked.filter((id) => id !== entry.id))}
        />
      )}
    </li>
  );
}
