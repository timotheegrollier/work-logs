import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { api, ApiError, type GithubItem, type GithubMergeMethod, type GithubPullDetail, type GithubSection } from '../lib';
import { GithubIcon, type GithubIconName } from './GithubIcon';

export const GITHUB_SECTIONS = {
  pulls: { label: 'Pull requests', icon: 'pull' },
  actions: { label: 'Actions', icon: 'action' },
  issues: { label: 'Issues', icon: 'issue' },
  commits: { label: 'Commits', icon: 'commit' },
  releases: { label: 'Releases', icon: 'tag' },
} satisfies Record<GithubSection, { label: string; icon: GithubIconName }>;

const STATE_LABELS: Record<string, { label: string; tone: string; icon?: GithubIconName }> = {
  open: { label: 'Ouverte', tone: 'open' },
  closed: { label: 'Fermée', tone: 'closed' },
  draft: { label: 'Brouillon', tone: 'neutral', icon: 'draft' },
  merged: { label: 'Fusionnée', tone: 'merged', icon: 'merge' },
  published: { label: 'Publiée', tone: 'success' },
  prerelease: { label: 'Préversion', tone: 'pending' },
  success: { label: 'Réussie', tone: 'success', icon: 'check' },
  failure: { label: 'Échouée', tone: 'failure', icon: 'close' },
  error: { label: 'En erreur', tone: 'failure', icon: 'close' },
  cancelled: { label: 'Annulée', tone: 'neutral', icon: 'close' },
  skipped: { label: 'Ignorée', tone: 'neutral' },
  timed_out: { label: 'Expirée', tone: 'failure', icon: 'clock' },
  stale: { label: 'Obsolète', tone: 'neutral' },
  action_required: { label: 'Action requise', tone: 'pending', icon: 'alert' },
  neutral: { label: 'Neutre', tone: 'neutral' },
  in_progress: { label: 'En cours', tone: 'pending', icon: 'clock' },
  queued: { label: 'En attente', tone: 'pending', icon: 'clock' },
  completed: { label: 'Terminée', tone: 'neutral' },
  approved: { label: 'Approuvée', tone: 'success', icon: 'check' },
  changes_requested: { label: 'Modifications demandées', tone: 'failure', icon: 'alert' },
  review_required: { label: 'Revue requise', tone: 'pending', icon: 'clock' },
  commented: { label: 'Commentaire', tone: 'neutral', icon: 'comment' },
  dismissed: { label: 'Avis écarté', tone: 'neutral' },
  dirty: { label: 'Conflits', tone: 'failure', icon: 'alert' },
  behind: { label: 'Branche en retard', tone: 'pending' },
};

const STATUS_ALIASES: Record<string, string> = {
  ouverte: 'open', fermée: 'closed', brouillon: 'draft', fusionnée: 'merged', publiée: 'published', préversion: 'prerelease',
  réussie: 'success', échouée: 'failure', annulée: 'cancelled', ignorée: 'skipped', expirée: 'timed_out',
  'action requise': 'action_required', neutre: 'neutral', 'en cours': 'in_progress', 'en attente': 'queued',
  pending: 'queued', expected: 'queued', waiting: 'queued', requested: 'queued', startup_failure: 'failure',
};

export const FILTER_STATES: Record<GithubSection, string[]> = {
  pulls: ['open', 'draft', 'merged', 'closed'],
  issues: ['open', 'closed'],
  actions: ['success', 'failure', 'in_progress', 'queued', 'cancelled', 'skipped'],
  commits: [],
  releases: ['published', 'prerelease', 'draft'],
};

const normalizedStatus = (status: string) => Object.hasOwn(STATUS_ALIASES, status) ? STATUS_ALIASES[status] : status;
const stateInfo = (status: string) => Object.hasOwn(STATE_LABELS, status) ? STATE_LABELS[status] : { label: status, tone: 'neutral' };
export const stateLabel = (status: string) => stateInfo(normalizedStatus(status)).label;
export const githubStatus = (item: GithubItem) => normalizedStatus(item.status ?? item.state ?? '');

const dateFormatter = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium' });
function GithubDate({ value }: { value: string | null }) {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : <time dateTime={value}>{dateFormatter.format(date)}</time>;
}

export function githubItemLabel(item: GithubItem) {
  const title = item.title ?? '(sans titre)';
  return item.number === null ? title : `#${item.number} ${title}`;
}

function StateBadge({ state, prefix }: { state: string; prefix?: string }) {
  const { label, tone, icon } = stateInfo(normalizedStatus(state));
  return (
    <span className="github-badge" data-tone={tone}>
      {icon && <GithubIcon name={icon} />}
      {prefix ? `${prefix} ${label.toLocaleLowerCase('fr-FR')}` : label}
    </span>
  );
}

function GithubStats({ additions, deletions }: { additions?: number | null; deletions?: number | null }) {
  if (additions == null && deletions == null) return null;
  return (
    <span className="github-stats">
      {additions != null && <span data-tone="open" aria-label={`${additions} ajouts`}>+{additions}</span>}
      {deletions != null && <span data-tone="closed" aria-label={`${deletions} suppressions`}>−{deletions}</span>}
    </span>
  );
}

function countLabel(shown: number, total: number) {
  return shown < total ? `${shown}/${total}` : String(total);
}

const MERGE_LABELS = { merge: 'Fusionner', squash: 'Fusionner et compacter' };
const MERGE_METHODS: GithubMergeMethod[] = ['merge', 'squash'];

function GithubPullMerge({ methods, label, base, onMerge, onRefresh }: {
  methods: GithubMergeMethod[];
  label: string;
  base: string | null | undefined;
  onMerge: (method: GithubMergeMethod) => Promise<void>;
  onRefresh: () => void;
}) {
  const [method, setMethod] = useState<GithubMergeMethod | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [stale, setStale] = useState(false);
  const promptId = useId();

  async function confirm() {
    if (!method || busy) return;
    setBusy(true);
    try {
      await onMerge(method);
    } catch (cause) {
      setError((cause as Error).message);
      setStale(cause instanceof ApiError && cause.code === 'GITHUB_STALE_PULL');
      setMethod(null);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="github-write">
      {method ? (
        <div role="group" aria-labelledby={promptId} className="github-write">
          <p id={promptId}>{MERGE_LABELS[method]} « {label} »{base ? <> dans <code>{base}</code></> : ''} ?</p>
          <div className="github-row-actions">
            <button type="button" className="task-primary" disabled={busy} onClick={() => void confirm()}>
              {busy ? 'Fusion en cours…' : 'Confirmer la fusion'}
            </button>
            <button type="button" className="ghost" disabled={busy} autoFocus onClick={() => setMethod(null)}>Annuler</button>
          </div>
        </div>
      ) : (
        <div className="github-row-actions">
          {stale ? (
            <button type="button" className="ghost" onClick={onRefresh}>Actualiser la pull request</button>
          ) : methods.map((option) => (
            <button type="button" className="ghost" key={option} onClick={() => { setError(''); setMethod(option); }}>
              <GithubIcon name="merge" /> {MERGE_LABELS[option]}
            </button>
          ))}
        </div>
      )}
      {error && <div className="github-message"><p role="alert">{error}</p></div>}
    </div>
  );
}

function GithubPullDetails({ projectId, repo, number, item, id, onMerged, onRefresh }: {
  projectId: string;
  repo: string;
  number: number;
  item: GithubItem;
  id: string;
  onMerged: () => void;
  onRefresh: () => void;
}) {
  const [detail, setDetail] = useState<GithubPullDetail | null>(null);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    void api.githubPullDetail(projectId, number, controller.signal).then((next) => {
      if (!controller.signal.aborted) setDetail(next);
    }).catch((cause: Error) => {
      if (!controller.signal.aborted) setError(cause.message);
    });
    return () => controller.abort();
  }, [projectId, number, revision]);

  const { url } = item;
  const sha = detail ? detail.headSha : item.sha;
  const methods = detail?.mergeMethods ?? MERGE_METHODS;
  const open = githubStatus(item) === 'open' && (!detail?.status || detail.status === 'open');

  return (
    <div className="github-details" id={id}>
      {error ? (
        <div className="github-message">
          <p role="alert">{error}</p>
          <button type="button" className="ghost" onClick={() => { setError(''); setRevision((value) => value + 1); }}>Réessayer les détails</button>
        </div>
      ) : !detail ? <p className="github-message" role="status">Chargement des détails…</p> : (
        <>
          {detail.body && <p className="github-description">{detail.body}</p>}
          <section className="github-detail-group" aria-label="Vérifications">
            <h3>Vérifications <span>{countLabel(detail.checks.length, detail.checksCount)}</span></h3>
            {detail.checks.length ? (
              <ul className="github-detail-list">
                {detail.checks.map((check, index) => (
                  <li key={index} className="github-detail-row">
                    {check.url ? <a href={check.url} target="_blank" rel="noreferrer">{check.name}</a> : <span>{check.name}</span>}
                    {check.status && <StateBadge state={check.status} />}
                  </li>
                ))}
              </ul>
            ) : <p>Aucune vérification affichée.</p>}
            {url && detail.checksCount > detail.checks.length && <a href={`${url}/checks`} target="_blank" rel="noreferrer">Toutes les vérifications sur GitHub</a>}
          </section>
          <section className="github-detail-group" aria-label="Revues">
            <h3>Revues <span>{countLabel(detail.reviews.length, detail.reviewsCount)}</span></h3>
            {detail.reviews.length ? (
              <ul className="github-detail-list">
                {detail.reviews.map((review, index) => (
                  <li key={index} className="github-detail-row">
                    <span>
                      {review.url ? <a href={review.url} target="_blank" rel="noreferrer">{review.author ?? 'Compte GitHub'}</a> : review.author ?? 'Compte GitHub'}
                      {review.date && <> · <GithubDate value={review.date} /></>}
                    </span>
                    {review.state && <StateBadge state={review.state} />}
                  </li>
                ))}
              </ul>
            ) : <p>Aucune revue affichée.</p>}
            {url && detail.reviewsCount > detail.reviews.length && <a href={url} target="_blank" rel="noreferrer">Toutes les revues sur GitHub</a>}
          </section>
          <section className="github-detail-group" aria-label="Fichiers modifiés">
            <h3>Fichiers modifiés <span>{countLabel(detail.files.length, detail.filesCount)}</span></h3>
            {detail.files.length ? (
              <ul className="github-detail-list">
                {detail.files.map((file) => (
                  <li key={file.path} className="github-detail-row">
                    <code>{file.path}</code>
                    <GithubStats additions={file.additions} deletions={file.deletions} />
                  </li>
                ))}
              </ul>
            ) : <p>Aucun fichier modifié affiché.</p>}
            {url && <a href={`${url}/files`} target="_blank" rel="noreferrer">Voir les modifications sur GitHub</a>}
          </section>
        </>
      )}
      {(detail || error) && open && sha && /^[a-f0-9]{40}$/i.test(sha) && methods.length > 0 && (
        <GithubPullMerge key={sha} methods={methods} label={githubItemLabel(item)} base={item.baseRef} onRefresh={onRefresh}
          onMerge={async (method) => {
            await api.githubMergePull(projectId, repo, number, method, sha);
            onMerged();
          }} />
      )}
    </div>
  );
}

const COMMENT_MAX_LENGTH = 65_536;

export function GithubItemRow({ item, section, projectId, repo, expanded, onToggle, onCommented, onMerged, onRefresh, children }: {
  item: GithubItem;
  section: GithubSection;
  projectId: string;
  repo: string;
  expanded: boolean;
  onToggle: () => void;
  onCommented: () => void;
  onMerged: () => void;
  onRefresh: () => void;
  children?: ReactNode;
}) {
  const detailsId = useId();
  const commentId = useId();
  const commentButton = useRef<HTMLButtonElement>(null);
  const [feedback, setFeedback] = useState('');
  const [commentOpen, setCommentOpen] = useState(false);
  const [body, setBody] = useState('');
  const [commentBusy, setCommentBusy] = useState(false);
  const [commentError, setCommentError] = useState('');
  const [published, setPublished] = useState<{ url: string | null } | null>(null);
  const commentable = (section === 'pulls' || section === 'issues') && item.number !== null;
  const label = githubItemLabel(item);
  const status = githubStatus(item);
  const { tone, icon } = stateInfo(status);
  const rowIcon = section === 'pulls' && (status === 'merged' || status === 'draft') ? icon : undefined;
  const name = (
    <>
      {item.number !== null && <span className="github-number">#{item.number} </span>}
      {item.title ?? '(sans titre)'}
    </>
  );

  async function copyLink() {
    if (!item.url) return;
    try {
      await navigator.clipboard.writeText(item.url);
      setFeedback('Lien copié.');
    } catch {
      setFeedback('La copie du lien a échoué.');
    }
  }

  async function publish(event: FormEvent) {
    event.preventDefault();
    if (item.number === null || commentBusy || !body.trim() || body.length > COMMENT_MAX_LENGTH) return;
    setCommentBusy(true);
    setCommentError('');
    try {
      const comment = await api.githubPostComment(projectId, repo, item.number, body);
      setPublished(comment);
      setBody('');
      setCommentOpen(false);
      onCommented();
    } catch (cause) {
      setCommentError((cause as Error).message);
    } finally {
      setCommentBusy(false);
    }
  }

  useEffect(() => {
    if (published && document.activeElement === document.body) commentButton.current?.focus({ preventScroll: true });
  }, [published]);

  return (
    <li className="github-card">
      <div className="github-row-head">
        <span className="github-item-icon" data-tone={tone}><GithubIcon name={rowIcon ?? GITHUB_SECTIONS[section].icon} /></span>
        {item.url
          ? <a href={item.url} target="_blank" rel="noreferrer" className="github-title" aria-label={label}>{name}</a>
          : <span className="github-title">{name}</span>}
      </div>
      <div className="github-badges">
        {status && <StateBadge state={status} />}
        {item.checksStatus && <StateBadge state={item.checksStatus} prefix="CI" />}
        {item.reviewDecision && <StateBadge state={item.reviewDecision} />}
        {(item.mergeStatus === 'dirty' || item.mergeStatus === 'behind') && <StateBadge state={item.mergeStatus} />}
        {item.comments != null && item.comments > 0 && <span className="github-badge" title="Commentaires"><GithubIcon name="comment" />{item.comments}<span className="github-sr-only"> commentaires</span></span>}
        {item.changedFiles != null && <span className="github-badge" title="Fichiers modifiés"><GithubIcon name="file" />{item.changedFiles}<span className="github-sr-only"> fichiers modifiés</span></span>}
        <GithubStats additions={item.additions} deletions={item.deletions} />
        {item.sha && <code className="github-badge" title={item.sha}>{item.sha.slice(0, 7)}</code>}
      </div>
      {(item.author || item.date || item.workflow || item.event) && (
        <div className="github-meta">
          {item.author && <span>{item.author}</span>}
          <GithubDate value={item.date} />
          {item.workflow && item.workflow !== item.title && <span>{item.workflow}</span>}
          {item.event && <code>{item.event}</code>}
        </div>
      )}
      {(item.ref || item.baseRef) && (
        <div className="github-refs">
          <GithubIcon name={section === 'releases' ? 'tag' : 'branch'} />
          {item.ref && <code title={item.ref}>{item.ref}</code>}
          {item.ref && item.baseRef && <><GithubIcon name="arrow" /><span className="github-sr-only">vers</span></>}
          {item.baseRef && <code title={item.baseRef}>{item.baseRef}</code>}
        </div>
      )}
      {!!item.labels?.length && (
        <ul className="github-labels" aria-label="Étiquettes">
          {item.labels.map(({ name, color }) => (
            <li className="github-label" key={name} data-color={color && /^[0-9a-f]{6}$/i.test(color) ? `#${color}` : undefined}>{name}</li>
          ))}
        </ul>
      )}
      {!!item.assignees?.length && <div className="github-meta">Assignée à {item.assignees.join(', ')}</div>}
      {(children || item.url || commentable) && (
        <div className="github-row-actions">
          {section === 'pulls' && item.number !== null && (
            <button type="button" className="ghost" aria-label={`Détails de ${label}`} aria-expanded={expanded}
              aria-controls={expanded ? detailsId : undefined} onClick={onToggle}>
              <GithubIcon name={expanded ? 'collapse' : 'chevron'} /> Détails
            </button>
          )}
          {children}
          {commentable && (
            <button type="button" className="ghost" ref={commentButton} aria-label={`Commenter ${label}`} aria-expanded={commentOpen}
              aria-controls={commentOpen ? commentId : undefined} disabled={commentBusy}
              onClick={() => { setPublished(null); setCommentError(''); setCommentOpen((value) => !value); }}>
              <GithubIcon name="comment" /> Commenter
            </button>
          )}
          {item.url && (
            <button type="button" className="github-icon-button" aria-label={`Copier le lien de ${label}`} title="Copier le lien" onClick={() => void copyLink()}>
              <GithubIcon name={feedback === 'Lien copié.' ? 'check' : 'copy'} />
            </button>
          )}
        </div>
      )}
      {feedback && <p role="status" className="github-message">{feedback}</p>}
      {commentOpen && (
        <form className="github-write" id={commentId} aria-label={`Commentaire sur ${label}`} onSubmit={(event) => void publish(event)}>
          <label>
            Commentaire
            <textarea autoFocus value={body} rows={3} maxLength={COMMENT_MAX_LENGTH} disabled={commentBusy}
              onChange={(event) => setBody(event.target.value)} />
          </label>
          <div className="github-row-actions">
            <button type="submit" className="task-primary" disabled={commentBusy || !body.trim()}>
              {commentBusy ? 'Publication…' : 'Publier le commentaire'}
            </button>
            <button type="button" className="ghost" disabled={commentBusy}
              onClick={() => { setCommentOpen(false); commentButton.current?.focus(); }}>Annuler</button>
          </div>
          {commentError && <div className="github-message"><p role="alert">{commentError}</p></div>}
        </form>
      )}
      {published && <p role="status" className="github-message">Commentaire publié.
        {published.url && <> <a href={published.url} target="_blank" rel="noreferrer">Voir le commentaire sur GitHub</a></>}
      </p>}
      {expanded && item.number !== null && (
        <GithubPullDetails projectId={projectId} repo={repo} number={item.number} item={item} id={detailsId} onMerged={onMerged} onRefresh={onRefresh} />
      )}
    </li>
  );
}
