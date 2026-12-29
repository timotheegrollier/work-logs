# 🏗️ WorkLogs — architecture

> Application desktop **publiée** : [dossier technique](06-DESKTOP-CICD.md).
> Les ports fixes décrits ensuite concernent le web ; le desktop écoute sur un port éphémère.

## Application desktop

`desktop/main.mjs` lance une `BrowserWindow` et le serveur de `desktop/server.mjs`.
Celui-ci réutilise `createApp()`/`openDb()`, écoute sur 127.0.0.1 à un port éphémère et
exige un jeton aléatoire. Le protocole Electron `worklogs://app` relaie les requêtes avec
le `fetch` Node en ajoutant le jeton. Cette origine stable conserve le thème au redémarrage.
Le renderer utilise `nodeIntegration: false`, `contextIsolation: true`, `sandbox: true`.

Le preload expose `window.worklogsDesktop` : `onBeforeClose`, la vue Google (`googleDocs`),
`openAttachment`, le partage (`shared`) et les mises à jour (`checkUpdatesNow`,
`onUpdateProgress`). La fermeture attend `flushPendingSaves()` ; un échec garde la fenêtre
ouverte. `web/src/autosave.ts` sérialise
les écritures et envoie le brouillon au changement d’entrée. Les sources et dépendances
API sont préparées dans `.desktop-app/`, puis empaquetées dans `release/`.

Données : `${XDG_DATA_HOME:-~/.local/share}/worklogs/` ; profil : `~/.config/worklogs/`.
`WORKLOGS_DATA_DIR` et `WORKLOGS_PROFILE_DIR` permettent les tests isolés. Pas d’import
automatique depuis la base web dans ce lot.

```
┌──────────────┐   fetch /api/*   ┌──────────────┐  node:sqlite  ┌──────────────┐
│  web  :8411  │ ───────────────▶ │  api  :8410  │ ────────────▶ │ worklogs.db  │
│ React + Vite │ ◀─────────────── │   Express    │               │  + uploads/  │
└──────────────┘      JSON        └──────────────┘               └──────────────┘
```
En production, `npm start` construit le front et l'API le sert elle-même : **une seule URL**
(`http://localhost:8410`). En développement, Vite proxifie `/api` vers `:8410`.

## PWA statique (mobile, sans serveur)

Le même `web/dist/` (base relative `./`, donc rejouable à la racine comme dans
un sous-dossier), construit avec `VITE_PWA=1`, est publié par `PWA` (`pwa.yml`, artefact
GitHub Pages, sous `/work-logs/`). Le Worker Cloudflare (`worker-cloudflare.yml`) ne sert
plus de front depuis le 2026-11-24 (§97) : relais de jetons et IA seulement. Les dépôts Linux n'y
passent pas : seul « Dépôts » pousse sur la branche gh-pages (`/deb/`, `/rpm/`), servie en
brut par `raw.githubusercontent.com`. Contenu PWA : `index.html`,
`manifest.webmanifest`, icônes 256/512 (`web/public/icons/`, dérivées de
`desktop/icons/`) et `sw.js` émis au build (`scripts/emit-sw.mjs`, version =
paquet racine, testé dans `scripts/pwa-sw.test.mjs`).

Le service worker (`web/src/sw-template.js`) met en cache la coquille et les
ressources même origine, **jamais `/api/`** ; les navigations sont réseau
d'abord avec repli hors-ligne, et le changement de version purge l'ancien
cache (`skipWaiting` + `clients.claim` : mise à jour transparente). Il ne
s'enregistre qu'en production sur http(s) — jamais sur `worklogs://` ni en dev.
Les données locales (IndexedDB) n'ont besoin d'aucun serveur ; la connexion Google du
client intégré (OAuth « Web ») passe par le relais de jetons `oauth-proxy/`, qui détient le secret.

## Base — tables synchronisées et tables de la machine

```sql
projects(id, name, color, shared_dir, shared_dirs JSON|NULL, github_repo TEXT|NULL, context_summary TEXT|NULL, created_at, updated_at)

categories(id, name, project_id → projects ON DELETE CASCADE,
           parent_id → categories ON DELETE SET NULL, color, created_at, updated_at)

entries(id, title, content_md, content_json JSON|NULL, entry_date 'AAAA-MM-JJ',
        project_id → projects ON DELETE SET NULL, category_id → categories ON DELETE SET NULL,
        archived 0|1 DEFAULT 0, status ∈ {todo, doing, done} DEFAULT 'todo',
        kind ∈ {'note','procedure'} DEFAULT 'note', follow_up JSON|NULL, created_at, updated_at)

tasks(id, entry_id → entries ON DELETE CASCADE UNIQUE, title,
      status ∈ {todo, doing, done}, progress ∈ [0, 100], due_date 'AAAA-MM-JJ'|NULL,
      pinned 0|1, position, priority ∈ {low, normal, high} DEFAULT 'normal',
      project_id → projects ON DELETE SET NULL, category_id → categories ON DELETE SET NULL,
      follow_up JSON|NULL, created_at, updated_at)

task_entries(task_id → tasks ON DELETE CASCADE, entry_id → entries ON DELETE CASCADE,
             created_at, PRIMARY KEY(task_id, entry_id))

attachments(id, filename, stored, mime, size, drive_file_id DEFAULT '',
            entry_id → entries ON DELETE CASCADE, created_at)

google_documents(entry_id → entries ON DELETE CASCADE PRIMARY KEY,
                 document_id, tab_id DEFAULT '', revision_id, synced_content_json, synced_at,
                 document_title, tab_title, tab_order, tab_depth DEFAULT 0, readonly_reason,
                 UNIQUE(document_id, tab_id))

sync_tombstones(kind, id, deleted_at, PRIMARY KEY(kind, id))   -- suppressions à propager, oubliées après 60 jours
```

- **IDs** : chaînes `préfixe + base36(horodatage) + 6 aléatoires` (`en_`, `pr_`, `at_`, `ca_`). Les nouveaux suivis dérivent leur identifiant de leur note.
- `entry_date` est une date pure, comparée en texte — pas de fuseau horaire, pas de surprise.
- Une note peut porter le suivi d’une tâche. Elle fournit le titre, le contenu, le projet et
  la catégorie. La tâche fournit le statut, l’avancement et la planification. Les deux lignes
  reflètent les champs partagés. L’archivage manuel reste indépendant du statut.
- `position` : ordre dans une colonne. Après chaque déplacement ou suppression, la colonne est
  **renumérotée 0,1,2…** (`renumber()` dans `app.js`) : jamais de trou ni de doublon.
- Supprimer un projet **détache** entrées et tâches (`SET NULL`), il ne les perd pas.
- Supprimer une entrée supprime son suivi de tâche éventuel, ses pièces jointes, ses
  associations, les lignes `google_documents` et les fichiers disque. Le fichier Google est
  conservé. Retirer le suivi seul conserve la note.
- Une tâche sans catégorie hérite du classement unique de ses documents de référence du même projet,
  au lien ou au reclassement d'une entrée. Un classement existant est conservé. La résolution
  vit dans `api/src/task-categories.js` ; SQLite inclut l'héritage dans la transaction de la
  mutation. Le miroir PWA sérialise les écritures et inscrit les tâches dans sa boîte d'envoi
  avant notification. Le remplissage de l'existant est unique : marqueur
  `worklogs-task-document-categories-v1` dans `local_settings` ou localStorage, sans nouveau schéma.

`content_json` est une colonne TEXT nullable contenant le document riche sérialisé.
La migration est additive ; les entrées Markdown gardent NULL. Pour un document riche,
`content_md` contient le texte de recherche et le JSON fait autorité. `google_documents`
suit les révisions et le dernier contenu envoyé ; aucun jeton OAuth n’est stocké dans
SQLite. Supprimer une entrée locale ne supprime jamais le fichier Google.

`follow_up` est une colonne TEXT nullable sur les entrées et les tâches, décodée en
`{enabled, enabled_at, report, cleared_at?}` par l’API et les sauvegardes. Le rapport conserve l’état proposé
(`unclear`, `todo`, `doing`, `blocked`, `done`), le bilan, les avancées, prochaines actions,
blocages, limites de lecture, `generated_at` et `source_key`. La migration est additive ;
les anciennes sauvegardes restent acceptées. Le miroir IndexedDB utilise les mêmes magasins.
Les résumés et tâches suivis exposent `follow_up_key`, recalculé sur les sources enregistrées :
le rapport, `updated_at` et, pour une tâche, le statut et l’échéance sont exclus (§77). `follow-up.js` partage construction, validation et
empreinte entre serveur et PWA ; `follow-up-controller.tsx` sérialise les demandes IA à l’écran.
Le suivi ne change pas le `updated_at` du texte ou de la tâche. La synchronisation fusionne
séparément l’activation par `enabled_at` et le rapport par `generated_at` : un bilan récent
ne peut ni remplacer une saisie distante plus récente, ni réactiver un suivi désactivé ailleurs.

`tab_depth` est ajouté par migration additive. Les entrées détaillées fournissent
`google_sync.tabs` (tous les onglets locaux du fichier, même sous un filtre),
`preserved_elements` et `tab_depth`. Les résumés ajoutent `google_dirty` et
`google_tab_depth`. `readonly_reason` identifie les anciens imports aplatis à recharger.

`google-preserve.js` importe tableaux/paragraphes et calcule des patches ciblés.
Les nœuds `googleInline`/`googleBlock` représentent les éléments natifs conservés ;
leurs identifiants ne servent jamais d’indices d’écriture. Les attributs sont validés
par `rich-document.js` et conservés par `web/src/google-content.ts`. Un verrou par
document sérialise les envois ; `requiredRevisionId` protège chaque batch Google.

### Tables de cette machine (dossier partagé, §25)

```sql
local_settings(key PRIMARY KEY, value, updated_at)      -- shared.root, shared.fs_type…
shared_project_folders(project_id PRIMARY KEY, rel_dir, updated_at)
shared_files(rel_path PRIMARY KEY, base_hash, seen_hash, seen_size, seen_mtime_ms,
             template_hash, draft_json, draft_updated_at, send_hash, send_requested,
             send_started_at, state, note, theirs_hash, theirs_deleted,
             lock_nonce, lock_renewed_at, updated_at)
shared_versions(id PRIMARY KEY, rel_path, hash, size, origin, state, author, created_at)
                                                         -- origin : base|mine|theirs|restored|merged
shared_dirs(rel_dir PRIMARY KEY, entries_json, listed_at) -- dernière liste vue (arbre hors ligne)
entry_search(entry_id PRIMARY KEY, text)                 -- titre + texte sans accents ni capitales (§58)
                                                         -- effacé par déclencheur à chaque titre/texte changé
-- `projects.shared_dirs` contient les adresses reliées, synchronisées par Drive.
-- `projects.shared_dir` conserve la première. `shared_project_folders` sert à reprendre les anciens liens.
```

**Aucune clé étrangère** : `restoreBackup` vide et réinsère projets et entrées à chaque synchro.
Jamais exportées ni synchronisées. `base_hash` = version que le brouillon remplacera ;
`seen_hash` = dernière version vue sur le partage ; `template_hash` = octets dont part le
brouillon ; `send_hash` = octets dont l'envoi est demandé. Les octets vivent dans
`<données>/shared-blobs/aa/<sha256>`.

### Migration V1 → V2
`migrate()` dans `db.js` s'exécute à l'ouverture si les tables V1 sont détectées, **sans perte** :
`docs` → entrées · `events` → entrées à leur date · descriptions de tâches → entrées
`en_<id>` · `in_progress`/`review` → `doing` · priorités `high`/`urgent` → épingle.

Deux points non évidents, couverts par `api/test/migration.test.js` :
1. `PRAGMA legacy_alter_table = ON` est **obligatoire** pendant la migration. Sans lui,
   `ALTER TABLE projects RENAME TO projects_v1` réécrit aussi les clauses `REFERENCES` des
   autres tables, qui se mettraient à pointer vers `projects_v1`.
2. Les index sont créés **après** la migration (constante `INDEXES`, séparée de `SCHEMA`) :
   `idx_attachments_entry` porte sur une colonne qui n'existe pas encore en V1.

## API

| Méthode | Route | Effet |
|---|---|---|
| GET | `/api/health` | `{ok, ts}` |
| GET | `/api/state?q=&project_id=&category_id=` | **tout l'écran en un appel** : projets, catégories, entrées (extrait seul, avec `kind`), tâches avec `documents`, pièces jointes des procédures du filtre, compteurs ; catégorie et descendants ou `__none__` |
| GET | `/api/entries/:id` | l’entrée complète, ses pièces jointes et ses métadonnées `task` si elle est suivie |
| GET | `/api/follow-up/:kind/:id` | `kind=entry\|task` : configuration, bilan, empreinte courante et sources enregistrées (entrée seule ou documents explicitement liés) |
| PUT | `/api/follow-up/:kind/:id` | `{enabled?}` règle l’automatisme ; `{report, source_key}` conserve un bilan daté par le serveur, refusé en 409 si les sources ont changé ; `{enabled: false, report: null}` désactive, retire le bilan et date le retrait (`cleared_at`, §65) ; ne modifie ni texte ni statut |
| POST · PUT · DELETE | `/api/entries[/:id]` | créer · modifier (dont `status`) · supprimer |
| POST | `/api/entries/:id/task` | active le suivi sur la note existante, ou crée la note d’une action extraite avec l’entrée source comme référence |
| POST | `/api/entries/:id/copy` | copie locale indépendante, fichiers compris |
| POST | `/api/entries/merge` | remplace les entrées sources par une note fusionnée, en une transaction (contrat `entry-merge.js`) |
| GET · POST | `/api/google/*` | état, configuration desktop, connexion, déconnexion, liste et ouverture |
| POST | `/api/google/documents` | crée un Google Docs nommé et son entrée locale associée |
| GET · POST | `/api/google/backup/list`, `/api/google/backup/export` | liste ou enregistre un JSON WorkLogs dans Drive |
| GET · POST | `/api/google/backup/:id`, `/:id/import` | lit ou restaure une sauvegarde après validation transactionnelle |
| GET | `/api/google/documents/:id/tabs` | onglets, imbrication et compatibilité d’édition |
| POST | `/api/entries/:id/google/push` · `pull` | envoyer ou recharger avec contrôle de révision/brouillon |
| POST · PUT · DELETE | `/api/tasks[/:id]` | créer une note de tâche avec `content_md` facultatif · modifier l’état ou la planification · retirer le suivi en conservant la note |
| POST | `/api/tasks/:id/entry` | rattache une note principale à une ancienne tâche sans note ; renvoie `409` si elle possède déjà sa note. L’instantané facultatif `expected_planning` protège l’opération |
| POST · DELETE | `/api/tasks/:id/documents/:entryId` | associer ou retirer un document de référence local ou Google ; la note principale reste attachée |
| POST | `/api/tasks/merge` | fusionne les notes des tâches choisies et conserve les références, en une transaction (contrat `entry-merge.js`) |
| PATCH | `/api/tasks/:id/move` | `{status, position}` puis renumérotation |
| POST · PUT · DELETE | `/api/projects[/:id]` | créer · modifier le nom, la couleur ou le résumé manuel (`context_summary`, texte sans limite de taille, vide → NULL) · supprimer |
| POST · PUT · DELETE | `/api/categories[/:id]` | créer · renommer/recolorer/reparent · supprimer en remontant contenu et enfants dans le parent |
| POST | `/api/uploads` | multipart `file` + `entry_id` (obligatoire) |
| GET | `/api/files/:stored` | télécharger (`Content-Disposition: attachment`, nom RFC 6266) |
| GET | `/api/files/:stored/preview` | afficher dans l’app : mêmes octets, `inline` + type enregistré |
| DELETE | `/api/attachments/:id` | supprimer la ligne et le fichier disque |
| GET | `/api/export` | toute la base en JSON : tâches, associations, liens Google et métadonnées de pièces jointes |
| GET | `/api/github/link?url=` | Lecture locale avec GitHub CLI d’un dépôt, dossier, fichier ou diff de PR, commit ou comparaison. Renvoie `{url, text, private}`. Les routes GitHub sont réservées au poste local (`GITHUB_LOCAL_ONLY`). Au-delà de 16 Mio par sortie de `gh`, la lecture échoue explicitement. |
| GET | `/api/projects/:id/github/:section` | Rubriques du dépôt lié (`pulls`, `actions`, `issues`, `commits`, `releases`). Sans paramètre, la colonne reçoit jusqu’à 30 éléments récents et les PR enrichies si disponibles. Pour l’assistant, `?page=1` et suivantes renvoient `{repo, section, items, hasMore}` par pages REST de 100. Le calcul de `hasMore` précède le retrait des PR de la liste des tickets. |
| GET | `/api/projects/:id/github/overview` | Renvoie `{repo, private, description, defaultBranch, readme, tree, branches, warnings?}`. Racine et branches en noms seuls, README texte, avertissements en cas de lecture incomplète. |
| GET | `/api/projects/:id/github/file?path=` | Fichier UTF-8 ou noms des éléments d’un dossier de la branche par défaut. Renvoie `{repo, path, text}`. Chemin validé côté serveur (`GITHUB_INVALID_PATH`). |
| GET | `/api/projects/:id/github/diff?target=` | Diff unifié fourni par GitHub pour `pull/42`, `commit/7fb412c` ou `compare/main...feat/essai`. Renvoie `{repo, target, text}`. Cible validée avant la commande (`GITHUB_INVALID_DIFF`). |
| GET | `/api/projects/:id/github/pulls/:number` | détail d’une pull request du dépôt relié. État, SHA de tête et méthodes de fusion selon les données disponibles ; description bornée à 8 000 caractères, jusqu’à 30 contrôles, 20 avis et 30 chemins de fichiers modifiés avec leurs compteurs. Réservé à cet ordinateur. `GITHUB_INVALID_PULL` (400) si le numéro est invalide |
| PUT | `/api/projects/:id/github/pulls/:number/merge` | fusion via le compte GitHub CLI du poste. Reçoit `{repo, method, sha}`, avec `method` valant `merge` ou `squash` et le SHA du commit de tête consulté. Renvoie `{merged: true, sha}`. `GITHUB_STALE_PULL` ou `GITHUB_REPO_CHANGED` (409) si le commit de tête ou le dépôt lié a changé |
| POST | `/api/projects/:id/github/issues/:number/comments` | publie un commentaire GitHub sur une issue ou une PR du dépôt relié. Reçoit `{repo, body}` (Markdown non vide, 65 536 caractères au plus). Réservé à cet ordinateur. Renvoie `{url}` (201) ou `GITHUB_REPO_CHANGED` (409) si le dépôt lié a changé |
| GET | `/api/shared/status` | dossier partagé : `available`, racine, montage, `reach` (`ok`, `offline`, `unmounted`, `blocked`, `unconfigured`), envois en attente, conflits |
| GET | `/api/shared/list?dir=` | un niveau du partage : fichiers, dossiers, verrous lus, état local ; hors ligne `503` + fichiers gardés ici |
| GET | `/api/shared/file?path=` · `/api/shared/content?hash=` | métadonnées et brouillon · octets d'une version du magasin local |
| GET | `/api/shared/preview?hash=&name=` | mêmes octets en `inline`, `application/pdf`, sous `name` — **PDF seulement** (`%PDF-` dans le premier Ko), sinon `415 SHARED_NOT_PDF` |
| PUT | `/api/shared/draft?path=` | brouillon local (modèle JSON) ; ne touche jamais le partage |
| POST | `/api/shared/draft/discard?path=` | abandonne le brouillon, ses octets restent dans l'historique |
| POST | `/api/shared/push?path=&base=` | envoi gardé des octets : `200 written` · `202 pending/offline/interrupted` · `409 SHARED_CONFLICT` |
| POST | `/api/shared/resolve` | `{path, choice: mine\|theirs\|both, theirs}` |
| GET · PUT | `/api/shared/versions?path=` · `/api/shared/settings` | historique local · nom affiché |
| POST | `/api/shared/merge?path=&theirs=` (octets) | « Fusionner » un conflit : la version réunie part avec la leur pour base (envoi gardé) |
| POST | `/api/shared/create?path=` (octets) | fichier neuf (modèle fait par le front), création exclusive : `409 SHARED_EXISTS` si le nom est pris |
| DELETE | `/api/shared/file?path=` | supprime un fichier du partage, gardé sur la dernière version vue : `409 SHARED_STALE` s'il a changé, refusé avec un brouillon, un envoi en attente ou un verrou d'un autre |
| POST | `/api/shared/dir?path=` | dossier neuf : `201`, `409 SHARED_EXISTS` si le nom est pris (dossier ou fichier) |
| POST | `/api/shared/dir/rename?path=` | `{name}` : renomme au même endroit, sans rien remplacer ; les lignes locales suivent ; refusé (`409`) avec un brouillon, un envoi, un conflit ou un verrou d'un autre dans le dossier |
| GET | `/api/shared/dir?path=` | bilan avant suppression : `{files, dirs, size, token}` ou le refus (`409 SHARED_LOCKED`, `SHARED_DRAFT_OPEN`, `SHARED_DIR_SPECIAL`, `SHARED_DIR_TOO_BIG`…) |
| DELETE | `/api/shared/dir?path=&expect=` | supprime le dossier et son contenu s'il est encore celui du bilan (`409 SHARED_STALE` sinon) ; chaque fichier est gardé ici avant de partir ; arrêt en route : `409 SHARED_DIR_PARTIAL` |
| GET | `/api/shared/search?q=&dir=` | noms (sans casse ni accents, tous les mots), borné : 100 résultats, 3 000 dossiers, 8 s ; hors ligne : listes gardées |
| POST | `/api/shared/versions/:id/restore?path=` | la version devient le brouillon (rien n'est envoyé) |
| POST · DELETE | `/api/shared/lock?path=` | prendre/renouveler la main (`{take_over}`) · la rendre ; `409 SHARED_LOCKED` / `SHARED_LOCK_STALE` + `{lock}` |
| PUT · DELETE | `/api/shared/projects/:id/folder` | relier un projet à un sous-dossier (`{dir}`) · le délier |

`PUT /api/tasks/:id` accepte l’instantané facultatif `expected_planning` avec `status`, `priority`
et `due_date`. `title`, `project_id`, `category_id`, `pinned` et `follow_up_key` sont facultatifs.
`active_document_ids` compare les documents liés actifs avant de terminer la tâche.
Une différence refuse l’écriture en 409 avec le code `TASK_PLANNING_STALE`.

`PUT /api/entries/:id` accepte l’instantané facultatif `expected_entry` avec `title`,
`entry_date`, `project_id`, `category_id`, `archived`, `kind`, `status`, `updated_at` et
`google_document_id`. Si la modification inclut le corps de l’entrée, `source_key` compare aussi
le texte enregistré, y compris après une modification dans la même milliseconde. Une différence
refuse l’écriture en 409 avec le code `ENTRY_EDIT_STALE`.

Un instantané invalide reçoit un 400. La comparaison et l’écriture sont sous le même verrou SQLite.
La PWA les sérialise avec les autres mutations et la synchronisation locale.

Formats du dossier partagé, côté front (le serveur ne voit que des octets) : `text-codec.ts`,
`text-file.ts`, `csv-file.ts`, `zip.ts` (archive, réécriture fidèle), `xml-scan.ts` (XML à
positions), `ooxml.ts` (relations, propriétés : commun à Word et Excel), `docx.ts` +
`docx-extensions.ts` (Word, §26) + `docx-markdown.ts` (pont Word ⇄ Markdown pour l'IA :
objets en marqueurs, paragraphes gardés, styles du document — §30), `xlsx.ts` + `xlsx-format.ts` (formats à la française,
saisie) + `xlsx-formula.ts` (syntaxe, traduction, dépendances) (Excel, §27), `shared-merge.ts`
(fusion à trois voies : à la ligne pour le texte et les CSV, à la cellule pour Excel),
`new-files.ts` (modèles des fichiers neufs : Word, Excel, Markdown, texte, CSV, et
`procedureFileBytes` : une procédure locale envoyée vers le partage en docx/md/txt — §36).

Sur la PWA, les mêmes routes sont servies par le **relais** (`api/src/relay.js`, VM du bureau,
Tailscale sans code d'accès, CORS et `Origin` limités à la PWA — §29, §55, `docs/09-RELAIS.md`) ;
le front y passe par `sharedClient(base)`, réglé dans Paramètres (`web/src/relay-settings.ts`).

Les routes `/api/shared/*` ne répondent qu'à cet ordinateur (`localOnly`) et ne fixent jamais
le chemin du partage (dialogue natif desktop ou `WORKLOGS_SHARED_ROOT`). Elles passent par
`shared-service.js` (garde, versions, réessais) et `shared-io.js` (worker borné, disjoncteur).

Conventions : erreurs `{"error": "…"}` en français, `400` pour une validation, `404` pour un
identifiant inconnu, `201` à la création. Un champ absent d'un `PUT` **n'est pas écrasé** ;
une chaîne vide vaut NULL.

`state.categories` contient tous les arbres de projets et leurs compteurs directs
`entries` / `open_tasks`, indépendamment des filtres. `category_id` sur `/api/state`
filtre les entrées, tâches et pièces jointes de procédures sur la catégorie et ses
descendants ; `__none__` sélectionne les éléments sans catégorie. Les liens de documents
d'une tâche restent complets. Les résumés et documents liés portent `category_id`.
Le serveur et le backend PWA refusent les cycles et les affectations entre projets.
Changer le projet d'un élément libère son ancienne catégorie ; copier une entrée ou
créer un élément lié conserve le classement de la source. La table est incluse dans
les sauvegardes v2 (champ absent accepté), les boîtes mobiles et les fusions Drive,
avec suppression synchronisée `category`. IndexedDB passe à la version 2, alignée sur le SW.

`/api/state` est le cœur du front : une seule requête alimente les trois colonnes, et le front
la rejoue après chaque mutation. Chaque tâche porte `documents`, un tableau de résumés
`{id, title, entry_date, project_id, updated_at,
google_document_id, google_tab_id, google_document_title, google_tab_title}`. Le filtre
`project_id` filtre les tâches (et les entrées principales), mais pas les documents associés à
une tâche : ils restent son contexte, même s'ils appartiennent à un autre projet.

Le champ `entry_id` désigne la note principale. `documents` contient cette note et ses
références. Les résumés du journal exposent `task` pour les notes suivies. Une conversion locale
garde l’identifiant de l’entrée. Une action extraite ou issue d’une procédure ou d’un onglet
Google possède une note locale et conserve sa source comme référence.

`/api/state` fournit `checklist_progress` sur les résumés des entrées et des tâches. Ce
pourcentage est calculé à partir des cases Markdown de la note, avec `null` en l’absence
de checklist. Le champ enregistré `progress` reste lié au statut de la tâche pour les
échanges et les sauvegardes. À faire correspond à 0 %, terminé à 100 %, en cours accepte
0 à 99 %. Terminer une tâche archive sa note et ses références (`archiveTaskDocuments`),
sauf les notes d’autres tâches. La rouvrir désarchive sa note (`restoreTaskNote`).

Les associations sont créées avec `POST /api/tasks/:id/documents/:entryId` : `201` à la première
création, puis `200` avec la ligne existante en cas de doublon. La suppression renvoie `200` ;
une tâche, une entrée ou une association inconnue renvoie `404` avec un message distinct.
`entryId` désigne aussi bien une entrée locale qu'un onglet Google importé.

## Front

| Fichier | Rôle |
|---|---|
| `App.tsx` | état global (`state`, recherche, projet, entrée ouverte, thème), en-tête, 3 colonnes |
| `lib.ts` | types, client API, helpers purs (`dayLabel`, `isOverdue`, `plainText`, `groupByDay`) |
| `markdown.ts` | `marked` (GFM, `breaks`) puis `DOMPurify` — le rendu part en `dangerouslySetInnerHTML` ; clôtures du bouton « Bloc de code » |
| `rich-code.ts` | « Bloc de code » de l'éditeur riche : plusieurs lignes sélectionnées → un seul bloc |
| `ai-suggest.ts` | client IA compatible OpenAI (Gemini par défaut, chaîne de secours) : sous-tâches, mise en page, procédures — dont `draftProcedure`, une procédure tirée d'une entrée ou d'une tâche |
| `ai-budget.ts` | plafond quotidien par appareil (`localStorage`), jour de Los Angeles, réservations en mémoire pour les appels parallèles, un tiers au plus pour le suivi automatique |
| `ai-chat.ts` | lectures bornées par message, propositions validées à partir du JSON du fournisseur, application au clic |
| `ai-chat-shared.ts` | recherche et extraits bornés dans le partage configuré, création exclusive de procédures Word |
| `components/AiChat.tsx` | conversations parallèles, annulation par conversation, file commune des écritures validées |
| `store/chat-conversations.ts` | historique et brouillons de l’assistant dans une base IndexedDB propre au profil WorkLogs |
| `components/ProcedureDraft.tsx` | relecture d'une procédure rédigée par l'IA (titre modifiable, aperçu), puis création par `POST /api/entries` |
| `components/EntryList.tsx` | journal groupé par jour, extrait sur une ligne |
| `components/ProcedureList.tsx` | procédures du projet (entrées `kind='procedure'`) + pièces jointes rassemblées |
| `components/EntryEditor.tsx` | titre, date, projet, Écrire/Lire (entrées Markdown et procédures locales), enregistrement auto, pièces jointes |
| `components/RichEditor.tsx` | éditeur Tiptap et barre de mise en forme ; `readOnly` = mode Lire d'une procédure |
| `components/GoogleDrive.tsx` | dialogue Drive dédié : configuration, connexion, sauvegardes, pièces jointes, boîte mobile |
| `components/GoogleDocuments.tsx` | fenêtre Documents Google : recherche, ouverture, projet, création, corbeille |
| `components/TaskBoard.tsx` | ajout rapide, 3 colonnes (ou la liste rangée de « Tout », `overviewOrder`), glisser-déposer HTML5, ▶ en cours, édition en place, associations de documents, menu ✨ IA du panneau (priorités proposées, `prioritizeTasks`) et de la carte |
| `components/ProjectContext.tsx` et `project-context.ts` | saisie du résumé manuel et sélection locale de l’activité récente par identifiant de projet |
| `components/ProjectOverview.tsx` | vue d'ensemble des projets au centre (`projectProgress`) : une voie par projet, terminées comptées, nœuds des tâches ouvertes, barre d'avancement, dernière note |
| `components/AiMenu.tsx` | menu « ✨ IA » : les actions IA d'une note, d'un fichier du partage ou d'une carte derrière un bouton (clavier du menu du compte) |
| `components/ProjectBar.tsx` | pastilles de filtre + panneau de gestion repliable |
| `styles.css` | thèmes clair/sombre par variables, typographie du document, feuille d'impression |

`EntryEditor` est monté avec `key={entry.id}` : changer d'entrée remonte le composant, donc
un brouillon ne peut pas fuir d'une entrée à l'autre (test dédié dans `App.test.tsx`).

## Choix assumés
- **Un seul écran, pas de routeur** : tout ce qui ajouterait un onglet est à discuter avant.
- Pas d'authentification : usage mono-poste.
- Front : react, marked, dompurify, complétés par Tiptap et ses extensions approuvées.
- `node:sqlite` natif, synchrone : parfait en local, à ne pas exposer à du trafic.

Les erreurs Google peuvent ajouter `code` et `help_url` au champ français `error`.
La liste Drive remet les dernières sélections en tête, complète les fichiers absents
de l’index et renvoie `warnings` pour les autorisations perdues. L’ouverture accepte
`tab_id` ; le brouillon et la révision existants ne sont jamais écrasés par une réouverture.
