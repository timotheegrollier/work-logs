import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { MAX_PROJECT_CONTEXT } from '../../../api/src/project-context.js';
import { api, type Project } from '../lib';
import { projectActivity } from '../project-context';

export function ProjectContext({ project, onChanged, onClose }: {
  project: Project;
  onChanged: () => void;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const [initial] = useState(project.context_summary ?? '');
  const [text, setText] = useState(initial);
  const [activity, setActivity] = useState<string | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const summary = text.trim();
  const dirty = summary !== initial;
  // maxLength tronquerait silencieusement le collage d'un long AGENTS.md.
  const tooLong = summary.length > MAX_PROJECT_CONTEXT;

  useLayoutEffect(() => {
    const el = dialog.current!;
    try { el.showModal(); } catch { el.setAttribute('open', ''); }
    if (window.matchMedia?.('(pointer: fine)').matches) el.querySelector('textarea')?.focus();
    return () => el.close?.();
  }, []);

  useEffect(() => {
    // Une recherche ou une catégorie affichée dans le journal ne limite pas le résumé.
    let alive = true;
    void api.state('', project.id).then((state) => {
      if (!alive) return;
      setActivity(projectActivity(state, project.id));
      setCopied(false);
      setLoadError(false);
    }).catch(() => { if (alive) setLoadError(true); });
    return () => { alive = false; };
  }, [project]);

  useEffect(() => {
    if (!dirty) return;
    const guard = (event: BeforeUnloadEvent) => event.preventDefault();
    const unsubscribe = window.worklogsDesktop?.onBeforeClose(async () => {
      throw new Error(`Le résumé du contexte de « ${project.name} » contient des modifications à enregistrer.`);
    });
    window.addEventListener('beforeunload', guard);
    return () => {
      unsubscribe?.();
      window.removeEventListener('beforeunload', guard);
    };
  }, [dirty, project.name]);

  const close = () => {
    if (!busy && (!dirty || confirm('Quitter sans enregistrer le résumé du contexte ?'))) onClose();
  };

  const save = async () => {
    if (busy || !dirty || tooLong) return;
    if ((project.context_summary ?? '') !== initial && !confirm('Le résumé a changé depuis son ouverture. Remplacer la nouvelle version ?')) return;
    setBusy(true);
    setError('');
    try {
      await api.updateProject(project.id, { context_summary: summary || null });
      await onChanged();
      onClose();
    } catch (cause) {
      setError((cause as Error).message);
      setBusy(false);
    }
  };

  // Lecture locale uniquement : le fichier ne transite pas, seul le texte
  // importé (vérifié contre la limite) remplace le contenu du champ.
  const importFile = async (file: File | undefined) => {
    if (!file) return;
    setError('');
    if (!/\.(md|markdown|txt)$/i.test(file.name)) {
      setError('Choisis un fichier .md (AGENTS.md, CLAUDE.md…) à importer dans le résumé.');
      return;
    }
    try {
      const imported = await file.text();
      if (imported.trim().length > MAX_PROJECT_CONTEXT) {
        setError(`Ce fichier fait ${imported.trim().length} caractères : raccourcis-le avant de l’importer (12 000 maximum).`);
        return;
      }
      setText(imported);
      setCopied(false);
    } catch {
      setError('Lecture du fichier impossible. Réessaie ou colle son contenu à la place.');
    }
  };

  const copy = async () => {
    setError('');
    setCopied(false);
    const parts = [`# ${project.name}`, summary, activity && `## Activité récente\n\n${activity}`];
    try {
      await navigator.clipboard.writeText(parts.filter(Boolean).join('\n\n'));
      setCopied(true);
    } catch {
      setError('Copie impossible. Sélectionne le texte pour le copier manuellement.');
    }
  };

  return createPortal(
    <dialog
      className="settings-dialog project-context"
      aria-labelledby="project-context-title project-context-label"
      ref={dialog}
      onCancel={(event) => { event.preventDefault(); event.stopPropagation(); close(); }}
      onClick={(event) => { if (event.target === event.currentTarget) close(); }}
    >
      <div className="settings-dialog-heading">
        <h2 id="project-context-title">Projet · {project.name}</h2>
        <button type="button" className="ghost" onClick={close} disabled={busy}>Fermer</button>
      </div>
      <div className="settings-content">
        <label id="project-context-label" htmlFor="project-summary">Résumé du contexte</label>
        <p id="project-context-help">Décris les objectifs, les contraintes ou les conventions du projet. Tu peux coller du Markdown depuis AGENTS.md ou CLAUDE.md, ou importer un fichier .md avec le bouton ci-dessous.</p>
        <textarea
          id="project-summary"
          aria-describedby="project-context-help project-context-length"
          aria-invalid={tooLong}
          placeholder="Quels choix faut-il respecter pour travailler sur ce projet ?"
          rows={7}
          value={text}
          disabled={busy}
          onChange={(event) => { setText(event.target.value); setCopied(false); setError(''); }}
        />
        <p id="project-context-length" className={tooLong ? 'error' : ''}>
          {tooLong && 'Raccourcis le résumé pour l’enregistrer. '}{summary.length} / {MAX_PROJECT_CONTEXT}
        </p>
        <h3>Activité récente</h3>
        <p>Les tâches et notes du projet alimentent cette partie automatiquement, sans appel à l’IA.</p>
        {loadError ? <p className="error" role="alert">Impossible de charger l’activité du projet.</p>
          : <p className="project-activity">{activity === null ? 'Chargement…' : activity || 'Aucune activité à afficher pour le moment.'}</p>}
        <p>Ton texte est enregistré avec le projet. Une fois renseigné, il accompagne les demandes IA du projet. Pour les suggestions et la rédaction, l’IA peut aussi recevoir des extraits de l’activité récente.</p>
      </div>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="project-context-actions">
        <input
          ref={fileInput}
          type="file"
          accept=".md,.markdown,.txt"
          aria-label="Importer un fichier .md dans le résumé"
          className="project-context-file"
          disabled={busy}
          onChange={(event) => { const file = event.target.files?.[0]; event.target.value = ''; void importFile(file); }}
        />
        <button type="button" className="ghost" onClick={() => fileInput.current?.click()} disabled={busy}>Importer un .md</button>
        <button type="button" className="ghost" onClick={copy} disabled={loadError || activity === null || (!summary && !activity)}>
          {copied ? 'Copié !' : 'Copier le tout'}
        </button>
        <button type="button" className="task-primary" disabled={busy || !dirty || tooLong} onClick={save}>
          {busy ? 'Enregistrement…' : 'Enregistrer'}
        </button>
      </div>
    </dialog>,
    document.body
  );
}
