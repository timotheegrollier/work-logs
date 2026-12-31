# 🤝 WorkLogs — fiche de relève (LIRE EN PREMIER)

## Dépôts : gh-pages sans historique — 2026-12-31, sans nouvelle version

- « Dépôts » remplace l’unique commit de `gh-pages` à chaque version, au lieu d’empiler
  environ 175 Mo de paquets (§115). Adresses apt et dnf inchangées. L’effet se verra à la
  première publication après la fusion : vérifier alors que « Dépôts » est vert.
- `./scripts/check.sh` vert, ses trois parties lancées séparément. **2 566 tests** dont un
  échec attendu (423 API · 1 797 front · 52 desktop · 62 scripts · 45 Worker · 11 relais ·
  154 navigateur · 22 Electron). Test : `workflows` (l’étape de publication exécutée sur un
  dépôt jetable).

## Assistant GitHub et panneau Procédures — 2026-12-29, v0.114.0

- Les demandes du projet reçoivent le README et les noms de branches et fichiers
  sans coupe. L’assistant parcourt les pages des rubriques et lit tous les chemins
  demandés. Il peut analyser les diffs de PR, de commits ou de comparaisons entre
  branches. Le service WorkLogs peut prendre plusieurs appels pour les grands
  volumes, 20 parties au plus (§114). Les accès GitHub restent locaux et en lecture seule pour l’IA.
- Le changement de projet conserve l’état du panneau Procédures, même quand
  une procédure est automatiquement sélectionnée ou réapparaît derrière un fichier
  partagé. L’ouverture depuis une tâche continue de déplier le panneau (§45).
- `./scripts/check.sh` vert avant et après le lot. **2 565 tests** dont un échec
  attendu (423 API · 1 797 front · 52 desktop · 61 scripts · 45 Worker · 11 relais ·
  154 navigateur · 22 Electron). Essai complémentaire dans Chromium avec GitHub réel
  et fournisseur IA simulé sur le diff de `7fb412c` et le fichier `package.json`.

## Assistant : tout GitHub consultable à la demande — 2026-12-18, v0.113.2

- L’aperçu du dépôt relié comprend désormais ses **branches GitHub** (pas les clones
  locaux, inconnus de l’app) : « liste les branches du dépôt » reçoit la vraie liste.
- Quand la demande nomme une rubrique, l’assistant consulte en plus **PR, tickets,
  commits, Actions ou versions** du dépôt relié (huit éléments récents par rubrique,
  deux rubriques au plus, en lecture seule, sans diff).
- Un **chemin de dossier** nommé (`web/src/`) est listé (noms seuls) au lieu d’être
  pris pour un fichier ; un fichier nommé reste lu en entier dans l’extrait serveur.
- `./scripts/check.sh` vert avec **2 547 tests** dont un échec attendu (416 API ·
  1 787 front · 52 desktop · 61 scripts · 45 Worker · 11 relais · 153 navigateur ·
  22 Electron). Tests : `github-links` (branches, listing de dossier), `ai-chat`
  (branches dans le prompt, rubriques nommées pour un seul projet, aucune lecture
  sans mot de rubrique), `ai-context` (branches).

## Résumé du contexte sans limite de taille — 2026-12-18, v0.113.1

- Le plafond de 12 000 caractères du résumé du contexte (§113) est supprimé partout :
  stockage API et PWA, import `.md`, collage manuel et envois à l’IA. Un fichier de
  56 106 caractères s’importe et se conserve en entier sur le projet ; le résumé part
  au complet dans les demandes du projet, des gestes IA à l’assistant (§114 révisé,
  limite JSON du serveur portée par `express.json` à 5 Mio). Les seuls refus qui
  restent sont le type (texte attendu, zéro interdit) et l’extension à l’import.
- `./scripts/check.sh` vert avec **2 545 tests** dont un échec attendu (mêmes comptes
  que la v0.113.0). Tests adaptés : `projects` et `localApi` (56 106 caractères
  conservés), `App.tasks` (saisie et import d’un long `.md`, refus du `.pdf` conservé).

## Dépôt GitHub relié et contexte au complet dans l’IA — 2026-12-18, v0.113.0

- **GitHub dans le contexte IA (§114).** Pour un projet relié à un dépôt, l’application
  desktop joint aux demandes du projet — gestes d’une note ou d’une tâche, assistant sur
  le projet affiché ou nommé, idées de tâches — la description, l’arborescence racine et
  le README du dépôt, lus par `gh` sur le poste (`GET .../github/overview`, cache court,
  échec jamais bloquant). L’assistant lit en plus les fichiers nommés dans la demande
  (`GET .../github/file?path=`, deux au plus). La PWA reste sans GitHub, comme avant.
- **Contexte au complet.** Le résumé saisi part en entier jusqu’à sa limite de stockage
  (12 000 caractères), README et fichiers nommés jusqu’à l’extrait serveur (16 000) :
  les coupes intermédiaires à 2 000–4 000 caractères ont disparu. L’activité récente et
  les sources documentaires restent des sélections bornées, par construction (§113).
- **Importer un .md** dans Gérer les projets → Contexte : lecture locale du fichier,
  refus explicite s’il dépasse 12 000 caractères ou n’est pas un `.md`, rien n’est
  tronqué en silence.
- `./scripts/check.sh` vert avec **2 545 tests** dont un échec attendu (415 API ·
  1 786 front · 52 desktop · 61 scripts · 45 Worker · 11 relais · 153 navigateur ·
  22 Electron). Tests : `github-links` et `github-routes` (aperçu, fichier, chemins
  refusés, ordre des routes), `ai-context` et `ai-chat` (aperçu joint, fichier nommé,
  échec non bloquant), `App.tasks` (import .md valide, trop long et mauvais format).

## Activité récente toujours jointe au contexte IA — 2026-12-18, v0.112.1

- Le résumé manuel n’est plus la condition de l’activité : les demandes IA du projet
  (assistant sur le projet affiché ou nommé, gestes d’une note ou d’une tâche, idées de
  tâches) reçoivent l’activité récente recalculée à chaque envoi, même sans texte saisi.
  Créer une tâche ou une note la fait entrer dans le contexte de la demande suivante.
  Les gestes limités à des sources précises (mise en page, fusions, planification,
  suivis automatiques) gardent le texte manuel seul (§113 révisé).
- Durcissement : le tri de l’activité tolère une date absente, trouvé par le corpus de
  mesure des prompts (`scripts/measure-ai-prompts`, trois tests scripts rouges avant le fix).
- `./scripts/check.sh` vert avec **2 537 tests** dont un échec attendu (410 API ·
  1 783 front · 52 desktop · 61 scripts · 45 Worker · 11 relais · 153 navigateur ·
  22 Electron). Tests : `ai-context` et `ai-chat` (activité sans résumé, note créée
  ensuite), assertions d’`App.ai`/`App.writing` resserrées sur sources/planning/
  vocabulaire, `e2e/ai-chat.spec.ts` (extrait de note récent dans les idées de tâches).

## Résumé du contexte des projets — 2026-12-18, v0.112.0

- **Gérer les projets → Contexte** (bouton « Contexte » par projet) : un texte Markdown
  de 12 000 caractères maximum, type `AGENTS.md`/`CLAUDE.md` à coller ou à écrire, chiffre
  avec le projet dans la sauvegarde, la synchro Drive et la PWA (IndexedDB) ; vide → NULL,
  et un ancien client qui ignore le champ ne l’efface pas lors d’une fusion. Les
  consignes locales de Paramètres restent sur l’appareil et complètent ce résumé.
- **Activité récente** calculée localement, jamais persistée ni envoyée telle quelle :
  cinq tâches ouvertes, deux terminées, cinq notes/procédures au plus (une note de tâche
  ne compte qu’une fois, hors Google et archives), phrases de décision privilégiées.
  **Copier le tout** donne le résumé et l’activité à un agent externe.
- **IA.** Le résumé (passage pertinent retrouvé dans un long texte) et les extraits
  d’activité accompagnent l’assistant (projet affiché ou nommé), « Proposer des tâches »,
  Compléter, les suggestions, les procédures, la recherche de doc, les fusions, la
  priorisation, les conseils, la replanification, le bilan du jour et les suivis
  automatiques — avec les décochages habituels dans « Contexte utilisé par l’IA ». Les
  périmètres ciblés restent ciblés : note seule, mise en page, fusions et planification
  ne reçoivent que le texte manuel, jamais l’activité élargie (§113).
- `./scripts/check.sh` passe avec **2 535 tests** dont un échec attendu (410 API ·
  1 781 front · 52 desktop · 61 scripts · 45 Worker · 11 relais · 153 navigateur ·
  22 Electron). Tests : `projects`, `backup`, `migration`, `outbox`, `sync-merge`,
  `ai-context`, `ai-chat`, `ai-overview`, `App.tasks`, `App.writing`, `App.ai`,
  `App.shared`, `localApi`, `follow-up-controller`, `OverviewAiActions`,
  `e2e/project-strip.spec.ts` (Contexte : enregistrement, activité, réouverture).

## Assistant plus simple, flèches draw.io réglables — 2026-12-15, v0.111.0

- **Assistant (§111).** Les réponses partent en texte simple et court par défaut :
  paragraphes courts, ni titres ni tableaux ni gras systématique, listes seulement pour
  énumérer ou ordonner, et le prochain geste en une phrase au lieu d’un plan déroulé. Le
  feedback devient une narration d’agent à la première personne (« Je lis… », « Je cherche
  « … »… », « J’analyse… », « Je prépare ta réponse… » avant chaque appel) ; l’aperçu du
  texte en cours reste celui du flux quand le fournisseur le diffuse.
- **Gemini (§110).** Fini le « Modèle IA surchargé » pour un simple délai dépassé : il
  s’affiche « Le modèle IA n’a pas répondu à temps… ». La chaîne de secours gagne
  `gemini-3.1-flash-lite` avant `gemini-flash-latest` (absent pour une clé → sauté) et le
  dernier essai honore le `Retry-After` d’un 503 (plafond 5 s). Le service gratuit WorkLogs
  ne produisait pas ce message : il dit « momentanément indisponible ».
- **Draw.io (§112).** La couleur d’une flèche se règle dans son panneau (« Couleur de la
  flèche ») ; les nouvelles flèches partent d’un gris neutre au lieu du bleu (§108), le
  bleu épais restant le surlignage de sélection. Depuis une flèche existante, « Ajouter la
  branche » crée une flèche depuis son départ **ou son arrivée** (le carrefour d’une
  division existante) vers la forme choisie, ancres réparties incluses ; les jonctions
  minuscules ou invisibles ont un point visible et une zone de clic élargie en édition.
- `./scripts/check.sh` passe avec **2 509 tests** dont un échec attendu. Tests :
  `ai-suggest.test.ts`, `ai-chat.test.ts`, `drawio-edit.test.ts`,
  `DrawioFileEditor.test.tsx`, `e2e/ai-chat.spec.ts`, `e2e/drawio.spec.ts`.

## Flèches draw.io réglables : sens, pointes, trajet — 2026-12-15, v0.110.0

- Une liaison sélectionnée se **retourne** (Inverser le sens), ses pointes de départ et
  d’arrivée se règlent séparément — la double flèche est deux réglages — et son trajet se
  plie par **Ajouter un point** : les cercles se glissent sur le schéma, se retirent un à
  un, et **Trajet automatique** revient au calcul.
- Sans point imposé, le trajet orthogonal contourne les autres formes quand il le peut
  (plusieurs coudes candidats départagés par longueur et traversées). Les liaisons
  parallèles entre les mêmes formes se décalent, celles d’une même forme se répartissent
  le long de sa face ; à la création, la voie décalée et l’ancre répartie sont écrites
  dans le fichier.
- `./scripts/check.sh` passe avec **2 507 tests** dont un échec attendu. Tests :
  `drawio-path.test.ts`, `drawio-edit.test.ts`, `DrawioFileEditor.test.tsx`,
  `e2e/drawio.spec.ts`. Voir §109 des décisions.

## Modifier un schéma draw.io dans WorkLogs — 2026-12-15, v0.109.0

- Cliquer sur un `.drawio` ou `.drawio.xml` joint ou partagé ouvre désormais un éditeur
  simple dans le même dialogue : glisser les formes (flèches du clavier aussi), texte,
  position, taille, forme usuelle et couleurs dans le panneau de sélection, ajouter une
  forme ou une liaison, supprimer, **Annuler**/**Rétablir**. Le zoom et le glisser du fond
  restent ceux du lecteur.
- Pièce jointe : **Enregistrer une copie modifiée** (`Ctrl+S` aussi) crée « nom - modifié »,
  l’original reste téléchargeable intact. Dossier partagé : brouillon sur cet ordinateur
  puis **Enregistrer sur le partage** ; en conflit, pas de fusion automatique (choix de
  version, comme Word).
- Le fichier est réécrit depuis son propre XML : une page non touchée garde ses octets,
  compressée comprise ; une page compressée modifiée repart en XML. Aucun service en ligne,
  aucune dépendance ajoutée. Voir §108 des décisions.
- `./scripts/check.sh` passe avec **2 498 tests** dont un échec attendu (port e2e 8414 sur
  ce poste, le 8412 étant occupé). Tests : `drawio-edit.test.ts`,
  `DrawioFileEditor.test.tsx`, `e2e/drawio.spec.ts` (copie modifiée et envoi sur le partage).

## Lecture des diagrammes draw.io — 2026-12-14, v0.108.0

- Cliquer sur le nom d’un fichier `.drawio` ou `.drawio.xml` ouvre un aperçu local dans
  les notes, les procédures, les fichiers de projet et le dossier partagé. Le lecteur
  permet de changer de page, de zoomer, de se déplacer et de recadrer le schéma.
- La lecture est simplifiée et conserve le fichier d’origine. Des formes personnalisées
  et certains tracés peuvent différer. Les images externes restent désactivées.
- `./scripts/check.sh` passe avec **2 485 tests** dont un échec attendu. Voir §107 des
  décisions et `e2e/drawio.spec.ts`. Des essais complémentaires ont vérifié la lecture
  d’une page XML puis d’une page compressée dans Electron et dans la PWA rechargée
  hors ligne.

## Compléter lit le contexte et les images de la note — 2026-12-10, v0.107.0

- **✨ IA › Compléter** (toute note, décision §106 révisant §42) envoie désormais, en plus
  du titre et du texte déjà écrit, les documents de contexte fournis — documents liés à la
  tâche en tête, décochables dans « Contexte utilisé par l’IA » — comme sources de faits :
  la note ouverte prime en cas de contradiction. Le profil et les repères du projet restent
  du seul vocabulaire ; les tâches voisines restent exclues.
- Jusqu’à **deux images jointes** de l’entrée sont transmises et lues (préparées comme
  celles de l’assistant, §105) quand le modèle choisi lit le binaire (`aiSupportsMedia`) ;
  avec un modèle texte seul, seuls les noms des pièces partent, comme avant. Sur la note
  d’une tâche, la tâche et son statut sont nommés dans la demande.
- Quand la note prépare un travail, la proposition ajoute le résultat attendu, les étapes
  exactes en cases « - [ ] » (sans répéter une étape déjà présente) et une vérification ;
  pour une modification de logiciel ou d’écran, un bloc « ## Prompt pour agent de code »
  autonome et copiable. Une note qui raconte un fait passé reste un récit. Rien n’est
  écrit avant **Appliquer la note**.
- `./scripts/check.sh` passe avec **2 471 tests**, dont un échec attendu (405 API ·
  1 726 front · 52 desktop · 61 scripts · 45 Worker · 11 relais · 149 navigateur ·
  22 Electron). Tests : consigne et transmission/filtrage des images dans
  `ai-suggest.test.ts`, note de tâche avec capture et document lié dans
  `App.writing.test.tsx`.

## Marches à suivre et prompts pour agent — 2026-12-10, v0.106.0

- L’assistant déduit le résultat recherché à partir de la demande, des échanges et des
  éléments visibles sur les captures jointes. Pour une modification logicielle, **Prompt
  pour ton agent** donne des instructions autonomes à copier et à préciser dans le même fil.
- Les tâches suggérées conservent leurs étapes en cases à cocher après validation. Les
  conseils sur les tâches, les bilans, les suivis et les procédures indiquent dans quel
  ordre avancer et comment vérifier le résultat quand le contexte le permet.
- **Annuler** et **Rétablir** rendent immédiatement le focus à l’éditeur riche. Le champ
  **Remplacer par** garde le focus quand l’utilisateur l’atteint juste après l’annulation.
- `./scripts/check.sh` passe avec **2 468 tests**, dont un échec attendu. La recette couvre
  le passage d’une capture de la page Devis au prompt copié et la conservation des étapes
  dans la note de tâche.

## Images sources des tâches et notes de l’assistant — 2026-12-09, v0.105.0

- WorkLogs ou Gemini lisent jusqu’à deux images par message. Les brouillons affichent les
  images sources. **Appliquer** joint les originaux à la note créée ou à la note principale
  de la tâche. Un nouvel essai reprend l’envoi sur la même entrée.
- L’assistant relance une fois sans aperçu après une coupure du flux, puis présente les
  propositions à valider. Si la relance échoue, il affiche les résultats locaux.
- `./scripts/check.sh` passe avec **2 463 tests**, dont un échec attendu, et couvre
  la copie des images après confirmation et la reprise d’une réponse interrompue.

## Réordonner les listes dans Écriture — 2026-12-04, v0.104.0

- Une poignée apparaît au survol ou au focus en **Lire**. Elle se trouve dans la marge du champ
  Markdown en **Écrire**. Le dépôt se fait dans la même liste et emporte les sous-listes avec
  leur parent. L’état des cases est conservé et l’ordre est enregistré avec le brouillon.
- Tests du déplacement au clavier, du glisser-déposer dans les deux modes et du Markdown
  enregistré. `./scripts/check.sh` passe avec **2 454 tests**, dont un échec attendu.

## Mise à jour in-app : relancer sans NoNewPrivs — 2026-12-03, v0.101.1

- `app.relaunch()` d'Electron démarre l’instance suivante avec `NoNewPrivs=1` (mesuré sur Electron
  45.5.0) : au clic suivant sur « Mettre à jour maintenant », `pkexec` échoue avec « pkexec must be
  setuid root » (code 127), jusqu’au prochain lancement depuis le bureau.
- `desktop/relaunch.mjs` attend la fin du processus puis réexécute le même binaire via un shell
  détaché ; l’enfant garde `NoNewPrivs=0` et prend le verrou d’instance unique. Hors Linux,
  `app.relaunch()` reste utilisé.
- Tests : `desktop/test/relaunch.test.mjs` (commande, shell détaché, repli hors Linux).
- Validation : `./scripts/check.sh` vert le 2026-12-03 avec **2 439 tests**, dont un échec attendu
  (395 API · 1 710 front · 52 desktop · 60 scripts · 45 Worker · 11 relais · 144 navigateur ·
  22 Electron).

## Assistant : références, liens et revue du journal

- Les références groupées (« Tâches 1 et 2 ») sont résolues en titres exacts, avec accès aux fiches existantes. L’action de liaison utilise l’association tâche–document existante, après confirmation, sans recréation.
- Une demande de revue compare les contenus lus : doublon, remplacement, validation partielle ou élément possiblement obsolète. Chaque carte ouvre ses deux sources et affiche les extraits vérifiés, le constat proposé et la suite à vérifier. Les constats non étayés sont écartés. La revue n’écrit rien dans le journal.
- La comparaison porte sur les éléments retrouvés et lus, pas sur une revue exhaustive de tout le journal. Les documents Google ne sont pas lus par ce parcours.

## Vue d’ensemble : valider une tâche retire son suivi IA — 2026-12-03, v0.100.2

- Le bouton **✓ Valider** d’une carte de suivi termine la tâche, archive ses documents liés et
  désactive son suivi IA comme le bouton **Désactiver** : `enabled: false`, bilan effacé,
  `cleared_at` daté. La carte quitte « Suivis IA » ; rouvrir la tâche ne le réactive pas.
- `toggle` du contrôleur de suivi résout quand l’écriture est finie ; la vue d’ensemble l’attend
  avant d’annoncer « Suivi IA désactivé ».
- Tests : `App.tasks.test.tsx` (validation depuis la vue : statut, archives, suivi effacé, carte
  retirée, réouverture depuis le tableau) et `e2e/overview-actions.spec.ts` (la carte disparaît,
  message « Suivi IA désactivé », statut terminé et note archivée côté API).
- Validation : `./scripts/check.sh` vert le 2026-12-03 avec **2 428 tests**, dont un échec attendu
  (395 API · 1 703 front · 49 desktop · 60 scripts · 45 Worker · 11 relais · 143 navigateur ·
  22 Electron).

## Assistant : une tâche créée n’ouvre plus sa note — 2026-12-03, v0.100.1

- Après application d’une proposition **Créer la tâche**, le résultat ne propose plus que
  **Ouvrir la tâche**. La note liée reste accessible depuis la carte de la tâche ; **Ouvrir la
  note** reste proposé pour les notes, procédures, corrections d’entrée et ajouts de note à une
  tâche existante. Décision : garder l’action demandée seule, sans doublon note/tâche.
- Tests : `AiChat.test.tsx` (tâche créée : bouton note absent ; note créée : bouton note présent),
  `e2e/ai-chat.spec.ts` (le parcours de création de tâche ne clique plus « Ouvrir la note »).
- Validation : `./scripts/check.sh` vert le 2026-12-03 avec **2 428 tests**, dont un échec
  attendu (395 API · 1 703 front · 49 desktop · 60 scripts · 45 Worker · 11 relais · 143 navigateur ·
  22 Electron).

## Actions GitHub, archivage immédiat et assistant — 2026-12-02, v0.100.0

- **GitHub.** Commentaires Markdown sur les PR et issues. Fusion classique ou squash selon
  le dépôt, avec confirmation et vérification du commit de tête. Les écritures passent
  par le compte GitHub CLI local. Voir `05-DECISIONS.md` §101.
- **Journal et tâches.** Une note en archivage quitte la liste active et l’éditeur dès le
  geste. Sa saisie revient en cas de refus. Les archives restent accessibles et restaurables.
- **Assistant.** **Proposer des tâches** génère des brouillons liés aux projets à partir des
  titres du journal. Le texte en cours s’affiche en Markdown. Le Worker bascule sur un modèle
  de secours si le flux échoue avant son premier contenu. Voir `05-DECISIONS.md` §105.
- **Worker en production.** Déploiement ciblé de `10cd134` via le
  [workflow Cloudflare](https://github.com/timotheegrollier/work-logs/actions/runs/46929067419).
  Une requête synthétique courte a reçu `OK` en SSE avec GPT-OSS 20B en 0,49 s.
  `/ai/status` indique les deux fournisseurs configurés et `/token` répond.
- **Validation.** Les trois volets de `./scripts/check.sh` sont verts sur la v0.100.0, avec
  2 427 tests dont un échec attendu (395 API, 1 702 front, 49 desktop, 60 scripts, 45 Worker,
  11 relais, 143 navigateur, 22 Electron).

## Épingler une note ou une tâche, en tête des listes — 2026-12-02, v0.99.0

- **Notes.** Nouvelle colonne `entries.pinned` (migration additive, défaut 0). Le ★ d'une ligne
  du journal, ou le bouton de la barre de l'entrée, épingle la note : elle quitte les groupes de
  dates et apparaît dans une section **Épinglées** en haut de la colonne, avec le liseré ambré.
  `PUT /api/entries/:id` accepte `pinned` ; `GET /api/state` trie `pinned DESC` puis par date.
  Le champ suit l'export, la restauration, la synchro Drive et la PWA (IndexedDB).
- **Tâches.** L'ordre de « Tout » met désormais les épinglées **avant** les tâches en cours,
  les retards et la priorité ; dans les colonnes d'un projet, elles remontent aussi en tête
  sans changer leur position de glisser-déposer. Décision : `05-DECISIONS.md` §105.
- Tests : `entries.test.js`, `backup.test.js`, `backup-format.test.js`, `localApi.test.ts`,
  `lib.test.ts`, `App.writing.test.tsx`. Recette ciblée verte le 2026-12-02 (API et front) ;
  `./scripts/check.sh` reste à passer en entier.

## Assistant IA : streaming SSE, JSON réparé, pièces jointes allégées — 2026-12-01, v0.98.1

- **Streaming.** L’assistant demande `stream: true` et affiche le texte au fil de l’eau. Les
  fournisseurs à clé (Groq, Gemini, OpenRouter) sont lus en SSE par `web/src/ai-stream.ts` ; le
  Worker recopie le flux Groq/Gemini, et Gemma répond en un seul événement suivi de `[DONE]`.
  Si le fournisseur ignore `stream`, la réponse JSON complète reste lue normalement. S’il le
  refuse (400/422), la demande repart **une fois** sans flux, et ce fournisseur ne le redemande
  plus (`streamRefused`, comme `reasoning_effort`). Un flux
  interrompu après le premier morceau s’arrête avec un message : aucun autre modèle ne
  recommence par-dessus l’aperçu. Un `[DONE]` reçu arrête la lecture (app et Worker) ; une
  connexion fermée sans `finish_reason` devient une erreur SSE, et le budget Worker (38 s)
  reste sous les 45 s de l’app. L’aperçu (`ChatTurn.live`) ne montre que le champ `reply`,
  jamais la structure JSON ; il est effacé dès la réponse complète, à l’arrêt ou en erreur,
  n’est jamais enregistré dans l’historique et n’est réécrit qu’une fois par 100 ms.
- **JSON par fournisseur.** `providerJsonSuffix()` ajoute une consigne courte adaptée (Qwen :
  pas de réflexion ; Gemini : pas de bloc de code ; Groq, OpenRouter : pas de texte autour).
  Gemini natif reçoit aussi `responseMimeType: application/json`. Un objet commencé mais
  illisible déclenche **un seul** appel de réparation ; un objet JSON valide sans clé du
  protocole reste de la prose, et une réponse en prose n’est jamais reformatée.
- **Pièces jointes.** Les images sont réduites sur l’appareil à 1 024 px de côté et réencodées
  en WebP qualité 0,8 quand elles dépassent 400 Kio (`web/src/image-compress.ts`) ; sans canvas
  ou décodeur, l’original repart. Un message transmet au plus **2 images** et **1 PDF** ; les
  pièces au-delà restent visibles, marquées « non lu », avec une note. Le PDF sans clé reste
  converti en extrait texte par le Worker, comme avant. Aucune dépendance ajoutée, aucun
  nouveau destinataire de données.
- **Tests** : `ai-stream.test.ts`, `ai-suggest.test.ts` (SSE, repli JSON, refus du flux, suffixes),
  `ai-chat.test.ts` (aperçu, réparation, plafonds), `AiChat.test.tsx` (bulle live remplacée par
  la réponse), `image-compress.test.ts`, `chat-conversations.test.ts` (aperçu jamais enregistré),
  `oauth-proxy/worker.test.mjs` (flux Groq, flux tronqué, repli Gemma, `stream` invalide).
  `./scripts/check.sh` vert le 2026-12-01 avec **2 397 tests**, dont un échec attendu :
  390 API · 1 682 front (+1 attendu) · 49 desktop · 60 scripts · 41 Worker · 11 relais ·
  141 navigateur · 22 Electron.

## Assistant ciblé et choix du service IA (WorkLogs, Groq, Gemini, navigateur) — 2026-12-01, v0.98.1

- **Réponses ciblées.** Un résumé de la note ouverte, ou d’une note désignée par son titre exact
  entre guillemets, lit son texte sur l’appareil dès le premier appel ; une question sur les tâches
  en retard ou en cours reçoit une sélection et le nombre total. Prompt plus court, 1 536 jetons
  de sortie au plus, suites propres au sujet, et pas de nouvel appel quand une recherche
  n’apporte rien de neuf (`web/src/ai-chat.ts`). Décision : `05-DECISIONS.md` §104.
- **Choix du service.** Paramètres → Assistance IA présente une liste **Service IA** : WorkLogs
  gratuit (défaut, quotas partagés du Worker), Groq avec une clé personnelle gratuite (GPT-OSS
  120B et 20B), Gemini avec une clé personnelle gratuite (Flash-Lite, ou Gemini Flash pour la
  conversation), et **modèle du navigateur** sur l’appareil. Le bouton **Réglages IA** de
  l’assistant ouvre ce choix (`App.tsx` distingue `'general'` et `'ai'` et place le focus sur
  `#worklogs-ai-service`). Changer de service efface la clé active pour ne pas l’envoyer au
  mauvais fournisseur ; les anciens réglages par défaut migrent comme avant. Plafonds locaux :
  1 000 requêtes par jour avec une clé personnelle Groq ou Gemini (paliers gratuits), 50 avec un
  autre service externe, aucun avec le navigateur, 150 avec le service gratuit WorkLogs.
- **Ollama écarté.** Timo ne l’installera pas ; WorkLogs n’embarque aucun serveur d’inférence
  local et n’appelle pas `127.0.0.1:11434`. Un endpoint local compatible OpenAI reste
  configurable à la main dans les réglages avancés.
- **Worker.** Qwen 3.8 27B passe après les deux GPT-OSS et seul accepte jusqu’à trois images
  (`engineChain(env, state, imageCount)`). Une tentative est bornée à 8 s (2 ms par jeton de
  sortie au-delà) dans un budget total de 20 s, pour laisser Gemma répondre. Les limites Groq
  lues dans les en-têtes `x-ratelimit-*` sont consignées avec l’usage (`limits`).
- **Docs et confidentialité** : `03-UTILISATION.md` (les quatre services, PDF et images selon le
  service), `04-RECETTES.md` (navigateur, Groq personnel), `05-DECISIONS.md` §104,
  `web/public/confidentialite.html` (traitement local, clés personnelles).
- **Tests** : `ai-chat.test.ts`, `ai-suggest.test.ts` (plafond Gemini, Gemini Flash),
  `AiSettings.test.tsx`, `AiChat.test.tsx`, `App.ai.test.tsx` (« le raccourci de l’assistant
  ouvre les réglages sur le choix du service »), `oauth-proxy/worker.test.mjs`,
  `e2e/ai-chat.spec.ts` (résumé ciblé, une seule requête et suite cliquable).
  `./scripts/check.sh` vert le 2026-12-01 avec **2 372 tests**, dont un échec attendu :
  390 API · 1 662 front (+1 attendu) · 49 desktop · 60 scripts · 36 Worker · 11 relais ·
  141 navigateur · 22 Electron.

## Aperçu 3MF des slicers (extension Production) — 2026-12-01, v0.98.1

- Les 3MF de **Creality Print** (et Bambu Studio, Orca…) affichaient une zone 3D vide et « Fichier
  3MF sans triangle exploitable » : leur `3D/3dmodel.model` ne contient que des renvois
  `<component p:path="/3D/Objects/object_N.model">`, les maillages étant dans ces autres parties.
  `parse-3mf.ts` les charge maintenant à la demande, avec des identifiants d'objets propres à chaque
  partie (« partie#id »). Vérifié sur deux vrais fichiers K1 Max : 22 002 et 18 292 triangles, les
  sept pièces du plateau visibles. En erreur, la zone 3D vide est masquée (`ThreeDView`).
- Le test e2e `threed.spec.ts` ne prouve pas qu'un pixel est dessiné (`toDataURL` d'un canvas WebGL
  vierge est non vide) : le test qui compte est `parse-3mf.test.ts` (extension Production).

## Assistant IA : suggestions locales, fil animé, Groq réparé — 2026-11-30, v0.98.0

- **Suggestions d’accueil tirées sur l’appareil (§103).** Le renouvellement par l’IA de la v0.97.0
  retombait en silence sur les quatre mêmes exemples (quota de fond, délai de 8 s, cooldown) et
  laissait « Actualisation des suggestions… » sans animation. `chatStarters` (`web/src/ai-chat.ts`)
  tire désormais quatre demandes à chaque fil vide : jusqu’à deux sur la note ouverte, le projet
  affiché ou une vraie tâche ouverte (en retard, en cours, prioritaire), puis des génériques ; le
  tirage précédent n’est repris qu’en dernier recours. « Autres idées » en tire d’autres. Aucun
  appel au modèle : une requête et ~250 jetons de quota de fond économisés par fil.
- **Fil animé.** Cartes et suites entrent l’une après l’autre ; la dernière réponse apparaît bloc
  par bloc ; trois points et un reflet sur l’étape en cours pendant la réflexion ; champ qui
  grandit avec le message ; bouton d’envoi rond. « Régénérer » rejoue la dernière demande, sauf si
  une de ses actions a été appliquée. `prefers-reduced-motion` coupe tout.
- **Groq réparé (Worker).** `llama-3.3-70b-versatile`, retiré par Groq le 2026-08-16, répondait 404 :
  `openai/gpt-oss-20b` le remplace (son propre lot de 1 000 requêtes et 200 000 jetons par jour).
  GPT-OSS refusait l’effort « minimal » (400) : les suggestions de titre, la recherche de
  documentation partaient donc chez Gemini ; le Worker l’envoie en « low » à Groq. Déployé au
  prochain push sur master qui touche `oauth-proxy/`.
- **NVIDIA essayé puis retiré le jour même (§103)** : son compte exige un numéro de téléphone.
  La chaîne reste Groq (GPT-OSS 120B puis 20B), Gemini, Gemma 4. Prochain essai : un fournisseur
  gratuit sans carte ni téléphone.
- Rebasé sur l’aperçu des pièces jointes (section suivante), puis
  `WORKLOGS_E2E_PORT=8432 ./scripts/check.sh` : CHECK OK, 2 352 tests dont un échec attendu.

## Aperçu des pièces jointes sans clic + visionneuse 3D (3MF/STL/OBJ) — 2026-11-30, v0.98.0

- **Aperçu intégré automatique** (`web/src/components/InlineAttachmentPreview.tsx`) sous chaque pièce
  jointe d’une note (section *Fichiers joints* de `EntryEditor`) : image, PDF, extrait de texte,
  modèle 3D — **sans clic**. Le bouton « 👁 Aperçu » / la fenêtre `FileViewer` reste pour le détail ;
  les tableurs gardent leur ouverture dans l’écriture.
- **Impression 3D** : nouveau type d’aperçu `3d` (`file-preview.ts`, extensions `.3mf`, `.stl`, `.obj`
  + MIME `model/*`, `application/vnd.ms-pki.stl`). `ThreeDView.tsx` rend un canvas WebGL maison
  (`web/src/three-d/renderer.ts`, **aucune nouvelle dépendance**) : glisser pour orbiter, molette
  pour zoomer, « Recentrer », nombre de triangles. Si WebGL est indisponible, message clair.
  - Parsing sans dépendance (`web/src/three-d/`) : **3MF** (conteneur ZIP — lecteur ZIP `zip.ts`
    stocké + Deflate via `DecompressionStream` — + XML `3D/3dmodel.model`, `<component>`/`<item>`
    avec transformation 3×4 `p' = p × M`, `mat4.ts`), **STL** (binaire + ASCII), **OBJ**
    (éventail, indices relatifs). `loadMesh` recentre + met à l’échelle (`fitMesh`), normales
    plates recalculées, deux faces visibles. Octets lus par `readAttachmentBlob` (Drive rapatrié).
- **Styles** uniquement dans `styles.css` (`.entry-file-inline`, `.threed-*`, `.entry-file` en
  `flex-wrap`). `FileIcon` : famille `3d`.
- **Tests** : `web/src/three-d/*.test.ts` (maillage, mat4, ZIP, STL/OBJ/3MF), `file-preview`,
  `ThreeDView`, `InlineAttachmentPreview`, `App.test.tsx` (3MF joint → 3D sans clic),
  `e2e/threed.spec.ts` (WebGL réel en Chromium, `canvas.toDataURL()` non vide). Aucun endpoint API
  ni schéma touché. `./scripts/check.sh` vert.

## Refonte de l’assistant IA et suggestions d’accueil — 2026-11-30, v0.97.0

> Remplacé le jour même : les suggestions ne passent plus par l’IA (voir ci-dessus, §103).

- Le fil affiche les réponses en Markdown assaini et permet de les copier. Les résultats et les
  actions à confirmer ont leurs propres cartes. Le défilement conserve la position de lecture.
- À l’ouverture d’un fil vide, l’IA renouvelle jusqu’à quatre suggestions. Les exemples locaux
  restent utilisables pendant l’actualisation. Cette demande utilise le quota de fond et transmet
  seulement deux repères (projet sélectionné, note ouverte) et les suggestions précédentes.
- Recette locale verte avec 2 305 tests, dont un échec attendu. Le renouvellement a aussi été
  vérifié avec le service WorkLogs sur des données fictives.

## Assistant IA : réponses pertinentes, titres exacts, étapes claires — 2026-11-27, v0.96.0

- **Jamais « tâche1 » / « tâche2 »** : la consigne système (`web/src/ai-chat.ts`) impose de désigner
  toujours chaque tâche/note/procédure/document par son **titre exact entre « »**, jamais par le numéro
  interne du protocole (`n`, `tâche1`, `T1`, `D1`, `P1`, `C1`, `numéro N`…) ; ces numéros ne servent
  que dans les champs JSON. En garde-fou, `sanitizeReply` réécrit en titre exact toute référence
  « tâche N » / « document N » qui fuiterait dans `reply`, `question` (texte + choix) et `suggestions`.
- **Prompt clarifié** : numéros explicitement marqués « internes », statuts/priorités en français,
  règle qualité (réponse précise, appuyée sur les données, sans invention, dit quand il ne trouve pas).
- **Étapes de l’assistant** (`activity` + `onProgress`) : contexte lu, termes recherchés, nombre de
  résultats, lectures nommées, correction, puis `N action(s) proposée(s)` avec libellés.
- Tests : `ai-chat.test.ts`, `e2e/ai-chat.spec.ts`. `./scripts/check.sh` vert.

## Colonne GitHub : plus de seconde barre de défilement — 2026-11-27, v0.95.1 (§101)

- Les libellés masqués des cartes (`.github-sr-only`, position absolue) se plaçaient sur le document,
  faute d'ancêtre positionné, et l'allongeaient : une seconde barre faisait défiler toute l'application.
  `.github-panel` porte désormais `position: relative`. Parcours navigateur : 30 PR, document sans
  débordement, molette sur la seule colonne.
- `./scripts/check.sh` vert, avec 2 269 tests dont un échec attendu.

## Activité et détail des PR dans la colonne GitHub — 2026-11-27, v0.95.0 (§101)

- Cartes adaptées aux deux thèmes et à la largeur de la colonne. Recherche dans les cinq rubriques,
  filtre d’état, copie des liens et accès aux listes complètes sur GitHub.
- Les PR montrent état, branches, CI et décision de revue selon les données disponibles. Le détail
  charge à la demande la description, les vérifications, les revues et les fichiers modifiés.
- Recette locale complète verte, avec 2 268 tests dont un échec attendu. Lecture réelle via GitHub CLI
  vérifiée sur le dépôt public `cli/cli`.

## Compte GitHub depuis l'application, colonne GitHub redimensionnable — 2026-11-26, v0.94.0 (§101)

- **Compte GitHub sans terminal** : le bouton « Compte » de la colonne GitHub (et tout refus 404,
  403 ou 401) ouvre le panneau « Compte GitHub ». On y choisit un compte de GitHub CLI pour
  WorkLogs (réglage de la machine `github.account`, jeton passé en `GH_TOKEN`, compte actif de gh
  inchangé) ou on en connecte un nouveau : `gh auth login --web`, code d'appareil affiché, lien
  github.com ouvert dans le navigateur système, puis retour au compte actif d'avant.
  `api/src/github-account.js`, routes `localOnly` sous `/api/github/accounts|account|login`.
- **Corrigé** : un échec de `gh` (code de sortie numérique) faisait planter le tri des erreurs ;
  toute lecture refusée s'affichait « impossible de lire ce contenu ». Le message précis revient.
- **Colonne GitHub redimensionnable** par son bord gauche, comme Procédures
  (`worklogs-col-github`, 120 à 600 px, champ « GitHub » de Paramètres › Affichage).
- Tests : `github-account.test.js` (nouveau), `github-links`/`github-routes` (code de sortie réel),
  `ProjectGithub.test.tsx`, `App.test.tsx`, `e2e/sidebar-widths.spec.ts`.

## Journal et Tâches dans une colonne, GitHub en colonne — 2026-11-26, v0.93.0 (§101 révisé, §102)

- **Une seule colonne à gauche, « Journal »**, avec la bascule « Notes | Tâches N » (retenue).
  Plus de colonne Tâches à droite, ni de poignée, de largeur ou d'interrupteur à elle : l'écriture
  prend la place. Largeur 320 px par défaut, et reprise une fois de l'ancienne largeur des tâches
  si elle était plus grande. Les gestes vers une tâche (vue d'ensemble, compteurs de l'en-tête,
  assistant, colonne GitHub) montrent la liste Tâches. Téléphone : trois destinations.
- **Plus de doublon** : la note d'une tâche ouverte n'est plus dans les Notes, seulement sur sa
  carte, surlignée quand elle est ouverte ; terminée, elle reste dans les Archives (§84).
  « ✨ Fusionner dans « titre » » remplace le chemin des cases pour fondre des notes dans une
  note de tâche.
- **Document Google** : plus de bouton « Afficher les tâches » ni de mise en page `with-tasks`.
- **GitHub devient une colonne** : interrupteur « GitHub » des panneaux latéraux (desktop, masqué
  par défaut), entre l'écriture et Procédures, qui suit le projet du filtre. La fenêtre modale et
  le bouton de la barre des projets disparaissent. « ＋ Tâche » sur une PR ou une issue ouverte
  crée la tâche « #N titre » avec le lien dans sa note ; « Ouvrir la tâche » si elle existe déjà.
  Lectures annulées au changement de rubrique ou à la fermeture.
- Corrigé au passage : les styles GitHub de §101 lisaient `--foreground` et `--border`, absents
  de la feuille (séparateurs invisibles).
- Tests : `ProjectGithub.test.tsx` réécrit, `ProjectBar.test.tsx` supprimé, `App*.test.tsx`
  adaptés et complétés, specs e2e et `desktop/e2e/desktop.spec.ts` adaptés.

## Dépôt GitHub par projet — 2026-11-24, v0.92.0 (§101)

- Un projet se relie à un dépôt (`projects.github_repo`). Le bouton « GitHub » de la barre des
  projets ouvre les pull requests, actions, tickets, commits et versions, lus par `gh` sur le poste.
  Absent de la PWA (`GITHUB_UNAVAILABLE`).
- Tests ajoutés : `github-repo`, `github-routes`, `projects`, `outbox`, `backup` ; `ProjectGithub`, `ProjectBar`.

## Gemini Flash par le Worker, modèles et quotas affichés — 2026-11-24, v0.91.1 (§98, §100)

- **Groq avant Gemini (§100)**, avec `GROQ_API_KEY` en secret du Worker (procédure :
  `07-RELEASES.md` §9) ; sans clé, sauté et nommé dans **Modèles et quotas**. Mistral, essayé
  puis retiré en v0.91.1 : sa clé gratuite refusait tout (`rate_limited 1300`) et Timo ne veut
  pas payer.
- Paquets en parallèle (§99) : un job `build` par cible (AppImage, deb, rpm), puis `merge` refait
  `linux-packages` avec un seul `latest-linux.yml` (`scripts/merge-update-info.mjs`, vérifié).
  Les tests aussi : `check.sh unit|browser|desktop`, une partie par job ; sans argument, tout.
- Tests plus rapides (§99) : `App.test.tsx` découpé en cinq `App*.test.tsx` sur un socle commun
  (`web/src/test/app-harness.ts`), 3 s de keep-alive en moins par test ; vitest 258 s → 112 s.
- v0.90.2 : clé Google personnelle, secours `gemini-flash-latest` au lieu de `gemini-2.5-flash-lite`,
  fermé aux nouvelles clés ; son 404 masquait la vraie panne du modèle choisi (§95).
- v0.90.1 : Flash-Lite passe devant Flash dans le Worker. Les clés Google au nouveau format
  `AQ.` (AI Studio) étaient jetées sans message, d'où « Aucune IA intégrée » avec une clé valide.
- Le Worker essaie Gemini Flash-Lite, Flash, puis Gemma 4, avec la clé gratuite gardée en
  secret `GEMINI_API_KEY` : rien à saisir dans l'app. **Tant que ce secret n'est pas posé,
  Gemma 4 répond seul** (procédure : `07-RELEASES.md` §9).
- Compteur partagé (objet durable `AiUsage`) et `GET /ai/status` ; **Paramètres → Assistance
  IA → Modèles et quotas** l'affiche et le relit chaque minute et après chaque réponse.
- OVHcloud retiré (client et CSP desktop).
- `./scripts/check.sh` vert avec **2 221 tests**, dont un échec attendu (367 API · 1 544 front +1 ·
  49 desktop · 60 scripts · 34 Worker · 11 relais · 133 navigateur · 22 Electron).
- Assistant plus agent : consigne d'initiative sur les messages vagues, réflexion `medium` pour Gemini.
- **Par où commencer** envoie la demande au clic ; après une réponse, jusqu'à 3 suites (`suggestions`
  du JSON du modèle) s'envoient aussi d'un clic, sous la dernière réponse seulement.
## PWA sur GitHub Pages seulement — 2026-11-24, v0.88.1 (§97)

- Le Worker Cloudflare ne sert plus la PWA : `https://timotheegrollier.github.io/work-logs/` est
  la seule adresse. Le Worker garde le relais de jetons Google (`/token`) et l'IA (`/ai/*`), et
  renvoie toute autre adresse (301) vers la même page de Pages.
- `pwa-cloudflare.yml` → `worker-cloudflare.yml` : déploie le Worker seul, sur `oauth-proxy/**`.
- Le lien de politique de l'app et des README pointe vers la page de Pages.
- `./scripts/check.sh` vert avec **2 178 tests** (+1 Worker : redirections), dont un échec attendu.

## IA gratuite disponible sans configuration — 2026-11-24, v0.88.0

- L’assistant et les actions IA utilisent Gemma 4 26B sur le Worker WorkLogs pour le
  texte et les images, avec l’accès anonyme OVHcloud en secours. Les demandes manuelles
  de texte préfèrent le modèle intégré quand il est prêt. Les anciennes configurations
  par défaut migrent sans réutiliser leur clé.
- Workers Free fournit un quota partagé de 10 000 neurones par jour, remis à zéro à
  minuit UTC. Le plafond WorkLogs reste réglable, à 150 requêtes par jour par défaut
  pour le service gratuit intégré.
  Garder le compte sur Workers Free.
- Le Worker doit être déployé pour servir l’inférence et convertir les PDF à texte
  sélectionnable. Seul l’extrait est transmis au modèle. Voir `07-RELEASES.md` §9.
- Voir `05-DECISIONS.md` §96 et `04-RECETTES.md` §14.
- **Correctif du 2026-11-24 (Worker seul, sans nouvelle version desktop).** La v0.88.0 du
  Worker refusait l’origine de la fenêtre desktop, `worklogs://app` (`desktop/main.mjs:34`),
  remplacée à tort par celle du serveur interne. Toutes les demandes desktop partaient en
  403, puis sur OVHcloud saturé : l’écran disait « quota atteint ». Le test du Worker lit
  désormais l’origine dans `main.mjs`. Les origines locales de dev restent admises.
- `./scripts/check.sh` vert le 2026-11-24 avec **2 177 tests**, dont un échec attendu :
  365 API · 1 519 front (+1 attendu) · 49 desktop · 56 scripts · 21 Worker · 11 relais ·
  133 navigateur · 22 Electron. L’inférence réelle reste à vérifier après déploiement du
  Worker (la CI le déploie au push sur master ; `wrangler` n’est pas connecté sur le poste).

## Gemini Flash-Lite facultatif (lot DeepAI Code, intégré) — 2026-11-24

- L’IA intégrée de Chrome/PWA reste la voie sans clé et sur appareil ; ailleurs, le Worker
  WorkLogs répond (section ci-dessus), puis la recherche locale. Le téléchargement du modèle intégré ne
  part que sur clic. L’assistant propose des exemples et permet de relancer une demande échouée.
- Gemini facultatif, en un clic : **Réglages avancés → Utiliser Gemini avec ma clé gratuite**
  (jamais avec la clé d’un autre service). `gemini-3.5-flash-lite` par défaut, choix entre trois modèles Flash-Lite,
  lien Google AI Studio et consentement explicite précédé d’un avertissement confidentialité
  et sécurité. Pas de données sensibles ; le palier gratuit peut être examiné, les quotas varient,
  n’active pas la facturation pour rester sans coût. La clé dans le navigateur est visible côté
  client ; elle n’est ni demandée dans la conversation ni committée. Aucune dépendance ajoutée.
- Les anciennes clés OpenRouter ne sont jamais transmises à Google et le secours ne choisit pas
  de modèle payant. Voir `05-DECISIONS.md` §95, `03-UTILISATION.md` et la recette fictive de
  `04-RECETTES.md` §14.

## Refonte visuelle, replis au conteneur et assistant plus guidé — 2026-11-23

- **Design.** Une même échelle de couleurs, rayons, ombres et anneau de focus dans
  `styles.css` ; en-tête opaque et séparé, recherche plus large, surfaces teintées par
  thème. Les cartes de tâches respirent (ombre douce, 2 px d'épingle) et le titre de
  l'écriture suit la largeur de sa colonne (`clamp()` en `cqi`).
- **Responsive.** Les cartes et la saisie du panneau Tâches se resserrent en requête de
  conteneur, pas sur la fenêtre. Sur téléphone, **Nouvelle entrée** et **Nouveau document**
  tiennent côte à côte, nom compris ; la barre du bas reste fixe (l'en-tête a perdu son
  `backdrop-filter`, qui en faisait le bloc conteneur et la remontait). Rien ne flotte
  au-dessus du journal : la création reste dans le fil, comme les cartes de tâches.
- Une conversation vide propose quatre demandes de départ (un clic l’envoie, depuis la v0.90.0). Une
  demande qui a échoué se repose avec le même texte et ses pièces jointes. L'étape en cours
  s'affiche pendant la réponse et reste consultable sous la demande terminée.

## Conservation stricte du format des listes — 2026-11-20, v0.87.2

- Une proposition de l’assistant qui casse la forme d’une entrée est écartée à la validation :
  un ajout après une liste doit garder sa famille (une checklist reçoit des cases, pas des puces
  ordinaires) ou ouvrir une rubrique « ## » ; un paragraphe isolé est refusé. Une correction
  ciblée ne peut ni retirer ni changer le marqueur de la ligne touchée.
  Cocher une case ou corriger un libellé reste permis. **Reformuler**, **Compléter**, le
  **bilan du jour** et le **suivi IA** suivent la même consigne (`05-DECISIONS.md` §91).
- Quand toutes les actions d’une réponse sont écartées, l’assistant rejoue une fois sa demande
  avec le motif du refus ; si le second passage échoue encore sur la forme, il pose une question
  pour garder la forme existante ou ouvrir une rubrique, au lieu de laisser l’utilisateur sans suite.
- Les pièces jointes `.xlsx`, `.ods`, `.csv` et `.tsv` s’ouvrent directement dans la colonne
  **Écriture** en cliquant leur nom. Elles réutilisent leurs grilles dédiées et s’enregistrent
  en copie dans l’entrée ; l’original reste intact. Ce n’est pas une parité Excel complète :
  `.xls` reste confié au logiciel système, `.xlsm` est en lecture seule et les classeurs ne
  prennent pas en charge les outils avancés de mise en forme ou de structure (`05-DECISIONS.md` §92 bis).
- Tests : 4 scénarios concernés dans `ai-chat.test.ts` et 4 parcours navigateur dans
  `e2e/ai-chat.spec.ts`. La recette v0.87.2 passe avec **2 121 tests**, dont un échec attendu.

## Format des listes préservé, assistant qui réessaie — 2026-11-20, v0.87.1

- Une proposition de l’assistant qui casse la forme d’une entrée est écartée à la validation :
  un ajout après une liste reste une ligne de liste (case, puce ou numéro, quelle que soit la
  famille) ou ouvre une rubrique « ## », un paragraphe isolé est refusé ; une correction ciblée
  ne peut ni retirer ni changer le marqueur de la ligne touchée.
  Cocher une case ou corriger un libellé reste permis. **Reformuler**, **Compléter**, le
  **bilan du jour** et le **suivi IA** suivent la même consigne (`05-DECISIONS.md` §91).
- Quand toutes les actions d’une réponse sont écartées, l’assistant rejoue une fois sa demande
  avec le motif du refus ; si le second passage échoue encore sur la forme, il pose une question
  avec des choix (cases, puces, rubrique) au lieu de laisser l’utilisateur sans suite.
- Tests : 4 dans `ai-chat.test.ts` (ajout hors liste et autre famille acceptée, correction ciblée
  sur un marqueur, réessai, question après second refus) et 4 parcours navigateur
  (`e2e/ai-chat.spec.ts`, ajout dans une liste à puces, puces ajoutées à une note en cases,
  question après un second refus puis choix appliqué, correction ciblée refusée).
- `./scripts/check.sh` (étapes lancées séparément, navigateur sur `WORKLOGS_E2E_PORT=8414`)
  passe avec **2 115 tests**, dont un échec attendu. 365 API · 1 472 front · 49 desktop
  unitaires · 56 scripts · 8 Worker · 11 relais · 132 navigateurs · 22 Electron.

## Ajouts de texte et dossiers reliés — 2026-11-20, v0.86.0

- Pour un ajout ou une correction ciblée, WorkLogs relit le texte de l’entrée sur cet appareil
  avant de préparer la proposition. Une réécriture complète ou un changement de cases utilise
  une lecture présentée au modèle. L’écriture vérifie toujours l’état relu lors de l’application.
- La colonne **Procédures** peut relier plusieurs dossiers d’un même partage à un projet.
  Chaque dossier peut être ouvert ou délié séparément. Les transferts de pièces jointes proposent
  le dossier source ou destination. Les liens suivent les projets dans les sauvegardes et Drive.
- `./scripts/check.sh` passe avec **2 107 tests**, dont un échec attendu. 365 API · 1 468 front ·
  49 desktop unitaires · 56 scripts · 8 Worker · 11 relais · 128 navigateurs · 22 Electron.

## Classeur en grande fenêtre, assistant plus patient — 2026-11-19, v0.85.0

- Un `.xlsx`/`.xlsm` joint s’ouvre dans une fenêtre d’édition qui prend la page (presque tout
  l’écran, grille sans marge, plein écran sur téléphone). Les feuilles se choisissent par des
  **onglets en bas**, comme dans Excel ; une feuille masquée ou modifiée le dit sur son onglet.
  `Ctrl+S` et **Enregistrer une copie modifiée** créent la copie dans l’entrée, l’original
  n’est jamais réécrit. Le dossier partagé garde sa liste « Feuille » (`05-DECISIONS.md` §27).
- L’assistant disposait de 30 s par demande (20 s par essai) : une note entière à réécrire était
  coupée avant la fin, puis tout finissait en « Modèle IA surchargé » et en recherche locale.
  Il reçoit désormais 45 s par demande (30 s par essai). Et quand toute la chaîne de modèles a
  répondu 5xx, un **seul** nouvel essai du modèle choisi part une seconde plus tard avant le
  message d’échec. Un 429, un délai dépassé ou un suivi automatique ne sont pas réessayés.
  Une vraie panne prolongée du fournisseur rend toujours le repli local avec son motif.
- Tests : 1 dans `ai-suggest.test.ts` (reprise après une pointe 5xx ; le compte d’essais de la
  saturation totale est ajusté), onglets de feuilles vérifiés dans `App.test.tsx` (feuille
  masquée signalée, changement de feuille).
- `./scripts/check.sh` vert sur ce lot : **2 087 tests**, échec attendu compris. 361 API ·
  1 454 front (dont un échec attendu) · 49 desktop · 56 scripts · 8 Worker · 11 relais ·
  126 navigateur · 22 desktop e2e.

## Entrées modifiables par l’assistant, classeurs et transferts — 2026-11-19, v0.84.0 (§90)

- L’assistant complète ou corrige une note ou une procédure existante : `append_content`,
  `text_edits` (les styles autour du passage restent) et `content` pour un document riche sans
  image ni bloc Google. Quand le passage n’est cité que dans le Markdown relu, la correction
  s’applique avec un avertissement de mise à plat.
- Un classeur `.xlsx` joint s’ouvre dans la grille Excel intégrée. Les modifications
  peuvent être enregistrées en copie dans la même entrée ou procédure.
- Le dossier partagé reçoit les fichiers du PC et propose un téléchargement dans l’arbre
  et les résultats de recherche. Une procédure peut copier ses pièces jointes vers le
  dossier lié à son projet et y choisir un fichier à joindre.
- Les sondages de l’assistant se répondent au bouton ou librement dans le panneau, qui se
  redimensionne au pointeur ou au clavier et mémorise sa largeur.
- `./scripts/check.sh` vert sur ce lot : **2 086 tests**, échec attendu compris. 361 API ·
  1 453 front (dont un échec attendu) · 49 desktop · 56 scripts · 8 Worker · 11 relais ·
  126 navigateur · 22 desktop e2e.

## Pipeline plus court, mêmes validations — 2026-11-19, v0.83.1

- `ci.yml` sépare la construction des paquets (`build`, « Paquets desktop ») des tests
  (`validate`, « Types et tests »). Les deux jobs partent ensemble ; `packages` attend `build`.
  Le build desktop (environ 3 min) chevauche les tests (environ 7 min) au lieu de les suivre.
- `release.yml` réutilise la CI de branche : `precheck` accepte un run de push vert sur le SHA
  tagué s'il appartient à master (`identical` ou `ahead`), et non plus seulement un run de master.
  Le tag part dès la CI de branche verte ; la seconde CI de master n'est plus attendue (14 min de
  médiane en moins). Un run de PR ne compte pas : il teste le commit de fusion.
- Les checkouts `fetch-depth: 0` de `release` et `repos` ajoutent `filter: blob:none` : tags et
  historique des commits conservés, blobs de `gh-pages` non téléchargés (D8 corrigé).
- Tests : 7 cas de plus dans `scripts/workflows.test.mjs` (structure des jobs, garde master, run
  de push, checkouts partiels).
- `./scripts/check.sh` vert sur ce lot : **2 069 tests**, échec attendu compris. 361 API ·
  1 441 front (dont un échec attendu) · 49 desktop · 56 scripts · 8 Worker · 11 relais ·
  122 navigateur · 21 desktop e2e. Le gain du nouveau chemin est mesuré par la publication de la
  v0.83.1 elle-même.

## Avancement par checklist et assistant — 2026-11-19, v0.83.0 (§87 à §89)

- Les notes Markdown et leurs cartes affichent le pourcentage de cases cochées uniquement
  quand elles ont une checklist. Cocher toutes les cases affiche 100 %. L’action **Terminer**
  archive la tâche.
- L’assistant prépare les sous-tâches des nouvelles tâches et les actions des nouvelles notes
  en cases à cocher. L’assistant, le bilan du jour et le suivi IA peuvent proposer des changements
  de cases à relire et appliquer. L’écriture vérifie le texte relu et actualise l’avancement.
- L’assistant affiche une seule conversation à la fois sur ordinateur et téléphone. Les demandes
  des autres conversations continuent pendant la navigation et la création d’un nouvel échange (§88).
- Les liens GitHub joints peuvent utiliser la connexion GitHub locale de cet ordinateur pour
  lire un dépôt privé. L’IA reçoit l’extrait récupéré. Les identifiants restent dans GitHub CLI (§89).
- `./scripts/check.sh` vert avant et après le lot, avec 2 062 tests, échec attendu compris,
  dont 122 parcours Chromium et 21 parcours Electron. Lecture réelle du dépôt GitHub privé
  vérifiée depuis ce poste. Les réponses du fournisseur IA sont simulées dans les tests.

## Fichiers illisibles conservés dans la conversation — 2026-11-17, v0.81.0 (§86)

- **Fichiers** accepte tout fichier jusqu’à 10 Mio. Un format inconnu, un document Word ou
  Excel illisible, un PDF invalide ou une image hors limites reste joint au brouillon et à la
  conversation, marqué **Non lu**. Seuls un fichier vide ou de plus de 10 Mio est refusé.
- Le contenu d’une pièce non lue ne quitte pas l’appareil : le modèle reçoit son nom, son type
  et `unread`, et le prompt lui interdit d’en prétendre le contenu. Les pièces lisibles suivent
  le circuit existant (Word et Excel extraits, images et PDF natifs, liens Gemini).
- `./scripts/check.sh` vert sur le lot : 346 API, 1 424 front et un échec attendu, 49 desktop
  unitaires, 49 scripts, 8 Worker, 11 relais, 120 navigateur et 21 Electron, soit 2 029 tests.

## Questions, sondages et pièces jointes dans l’assistant — 2026-11-17, v0.80.0 (§86)

- L’assistant peut préciser l’objectif avec une question ouverte ou un sondage. Une réponse
  libre ou un choix poursuit la conversation. L’objectif initial est repris dans les échanges longs.
- **Fichiers** et **Lien** ajoutent des pièces au brouillon. Le collage et le dépôt fonctionnent
  aussi. Word, Excel, PDF, images, texte et code peuvent servir de sources. Les autres formats
  restent dans la conversation, marqués **Non lu** : seul leur nom part au fournisseur. Les
  brouillons et échanges conservent leurs pièces dans le profil local.
- Gemini peut consulter les liens publics joints. WorkLogs garde l’extrait associé aux
  lectures confirmées pour les échanges suivants. Les parcours automatisés simulent le fournisseur.
- `./scripts/check.sh` vert sur la base et après le lot. Le lot compte 2 026 tests,
  échec attendu compris, dont 120 parcours Chromium et 21 parcours Electron.

## Bilan qui replanifie, conversations de l’assistant conservées — 2026-11-16, v0.79.0 (§85)

- **Bilan du jour** : les échéances et priorités de toutes les tâches ouvertes sont enregistrées
  avant la synthèse. Une replanification incomplète ou un changement concurrent arrête le bilan ;
  **Replanifier** reste disponible pour relire les propositions avant de les appliquer.
- **Assistant** : titres, réponses et brouillons des conversations enregistrés dans une base
  IndexedDB propre au profil (`web/src/store/chat-conversations.ts`). Le titre est demandé dans
  la réponse du modèle et se fixe dès que le sujet est identifiable ; **Effacer** supprime la
  conversation de l’historique local.
- `./scripts/check.sh` vert sur le lot rebasé après la v0.78.0 : 346 API, 1 397 front et un échec
  attendu, 49 desktop unitaires, 49 scripts, 8 Worker, 11 relais, 118 navigateur et 21 Electron,
  soit 1 999 tests.

## Terminer archive la note ; l’avancement suit la note — 2026-11-13 (§84)

- Cocher une tâche archive sa note et ses références (API, PWA, annonce de l’assistant). La
  rouvrir fait revenir sa note. Les notes d’autres tâches restent visibles.
- La barre d’avancement suit les cases cochées de la note, sans IA. Sans case, l’IA estime
  l’avancement en appel de fond, une fois par texte, jamais au-delà de 99 %.

## Deux défauts corrigés : reclassement écrasé, cadre Google démonté — 2026-11-13

- **Reclassement écrasé** (06, D14). Une frappe arrivée avant les effets de l’éditeur laissait
  l’état à « enregistré » alors qu’une révision attendait. Un reclassement distant était alors
  réécrit par l’ancien projet et l’ancienne catégorie. `autosave.onState` est branché par un
  `useLayoutEffect`. Test déterministe dans `App.test.tsx`, rouge avant ; la sonde
  `CLASSEMENT_PROBE` est retirée.
- **Cadre Google démonté.** Une mesure prévue juste avant le démontage lisait la ref déjà remise
  à `null` : erreur non gérée, et suite front en code 1 alors que tous les tests passaient.
  L’effet garde l’élément qu’il mesure. Test dans `GoogleDrive.test.tsx`, rouge avant.

## Une tâche se rédige dans sa note — 2026-11-13, v0.77.0 (§83)

- **Suivre comme tâche** conserve l’entrée ouverte. **Nouvelle tâche** crée et ouvre la note
  correspondante. Le tableau, la vue d’ensemble et l’assistant ouvrent cette même note.
- La note et le tableau affichent le statut et l’avancement. La note reste visible à 100 %.
  Retirer le suivi garde la note, son texte et ses fichiers.
- La migration rattache les tâches existantes à une note principale et conserve les références.
  SQLite, la PWA et les sauvegardes conservent l’avancement et les liens.
- `./scripts/check.sh` vert sur le lot : 346 API, 1 375 front et un échec attendu,
  49 desktop unitaires, 49 scripts, 8 Worker, 11 relais, 117 navigateur et 20 Electron.

## Aperçus de proposition IA sans image tierce — 2026-11-13, v0.76.0 (§82)

Cette version réunit aussi l’assistant en colonnes (§80) et le clavier Electron (§81).

Les trois aperçus d’une proposition IA (entrée, fichier du partage, procédure rédigée) ne chargent
plus qu’une adresse déjà présente, entière, dans le texte d’origine ; sinon, son texte alternatif.
Le HTML écrit par le modèle est couvert aussi (`srcset`, vidéo, `url()` en style, SVG…). Seul
l’aperçu est protégé : après « Appliquer », la note s’affiche normalement. Pourquoi et limites :
§82 de `05-DECISIONS.md`.
- `./scripts/check.sh` vert sur ce lot rebasé après `f608a06` : 329 API, 1 370 front et un échec
  attendu, 49 desktop unitaires, 49 scripts, 8 Worker, 11 relais, 117 navigateur et 20 Electron,
  soit 1 953.
- **Recovery.** Ce correctif dormait en `claude/modest-meninsky-f396a8`, seul commit non mergé
  du dépôt ; il a été rebasé sur `f608a06` (`8fe30ca`). Les douze autres copies de travail
  (Copilot, Claude, Freebuff) ne portaient que du travail déjà dans `master` : rejoué en 3-way
  sur `master`, leur patch ne changeait rien. Branches et copies supprimées le 2026-11-13.
  Le stash `temp` du 10/11 était lui aussi déjà intégré.

## Postes activés avant le 2026-11-10 : relancer l’activation du dépôt — 2026-11-12

Depuis `5ae1a21` (2026-11-10), les dépôts apt et dnf sont lus sur `raw.githubusercontent.com`.
L’ancienne adresse GitHub Pages, `https://timotheegrollier.github.io/work-logs/deb/`, répond 404.
Un poste activé avant le 2026-11-10 garde cette adresse et ne reçoit plus de mise à jour.
Aucune release ne peut le corriger seule : il faut relancer une fois la commande d’activation
du dépôt, donnée dans `docs/07-RELEASES.md`. Le 2026-11-12, le poste de Timo restait ainsi en
0.73.0 ; après la commande, apt a installé la 0.74.0.

## Assistant : un partage non monté se dit tel quel — 2026-11-13

Après un redémarrage, le montage GVFS du partage disparaît. L’assistant répondait alors
« Partage hors ligne », sans remède, alors que le serveur répondait. Il dit maintenant que
le partage n’est pas monté sur cet ordinateur et renvoie à « Se reconnecter » dans le dossier
partagé. Derrière le relais de la PWA, le message reste « hors ligne » : ce bouton n’y existe
pas. Test : `web/src/ai-chat-shared.test.ts`.

## Doc de publication et tests existants — 2026-11-12, après la v0.75.0 (sans version)

- `docs/07-RELEASES.md` est le guide du geste de publier : pas à pas 0 à 10 avec les commandes
  et les temps mesurés, vérifications par canal, tableau des pannes, intégration du travail
  d’un autre agent. `docs/06-DESKTOP-CICD.md` est la référence du pipeline, avec seize défauts
  connus (D1 à D16), décrits et non corrigés.
- Chaque affirmation a été confrontée deux fois aux workflows, aux scripts et aux runs réels,
  par des relecteurs chargés de la contredire.
- Tests existants stabilisés sous charge, sans toucher au code de production : verrous du
  partage, recherche riche, Google Drive, nettoyage entre tests. Ajoutés : deux cas dnf de
  `verify-repo`, l’exécution réelle de `check-release`. `workflows.test.mjs` échoue désormais
  sans js-yaml au lieu de sauter ses contrôles.
- Deux défauts de production trouvés, à corriger dans un lot à part : la course d’`EntryEditor`
  derrière le test instable D14 (`06-DESKTOP-CICD.md` §8), et le rappel `requestAnimationFrame`
  de `GoogleDocsEditor.tsx`, qui peut faire sortir la suite front en code 1 alors que tous les
  tests passent (`07-RELEASES.md` §10).
- `./scripts/check.sh` vert sur ce lot rebasé après `65d3394` : 327 API, 1 334 front et un échec
  attendu, 49 desktop unitaires, 49 scripts, 8 Worker, 11 relais, 116 navigateur et 19 Electron,
  soit 1 914. Rebasé ensuite après `fe50500` : 1 925, avec les tests de ces deux commits.


## Assistant en colonnes et résultats applicables — 2026-11-13

- L’assistant affiche une liste et des colonnes indépendantes sur ordinateur, une conversation
  à la fois sur téléphone. Un indicateur animé signale l’activité de chaque conversation.
- Les propositions appliquées ouvrent leurs résultats directement. Une tâche créée par le chat
  enregistre son brouillon Markdown dans l’entrée liée dès la création. Les notes et procédures
  reçoivent aussi une structure si le modèle rend un texte vide.
- `./scripts/check.sh` vert sur le lot complet : 329 tests API, 1 341 front et un échec attendu,
  49 desktop unitaires, 46 scripts, 8 Worker, 11 relais, 117 navigateur et 20 Electron.
  Build PWA vérifié.

## Clavier Electron après un Google Docs masqué — 2026-11-13

- Annuler la fermeture d’un Google Docs masqué pouvait rendre le clavier à la vue native
  invisible. Le test Electron vérifie le focus natif et une frappe dans la note WorkLogs.
- Même passage complet vert : 329 tests API, 1 341 front et un échec attendu, 49 desktop
  unitaires, 46 scripts, 8 Worker, 11 relais, 117 navigateur et 20 Electron.

## Correctif après v0.75.0 — rédaction du contenu d’une tâche dans le chat

Après la création d’une tâche, le chat conserve son identifiant dans la conversation et
indique au modèle quelle entrée lui est liée. « Rédige le contenu de cette tâche » propose
le texte dans cette même entrée, y compris si elle est vide. Pour une ancienne tâche sans
entrée, le chat crée une note liée après validation et vérifie que les liens n’ont pas changé
depuis la proposition. Le parcours navigateur vérifie aussi qu’une note homonyme indépendante
garde son contenu.
`./scripts/check.sh` vert avec 327 tests API, 1 334 front et un échec attendu, 49 desktop
unitaires, 46 scripts, 8 Worker, 11 relais, 116 navigateur et 19 Electron. Build PWA vérifié.

## Assistant WorkLogs et entrée des tâches — 2026-11-12, v0.75.0 (§78, §79)

- Plusieurs conversations dans le même panneau, avec brouillons, historiques et arrêts
  indépendants. Les requêtes continuent quand on ferme le panneau. Le quota tient compte
  des appels simultanés.
- L’assistant peut planifier et classer les tâches, créer ou modifier les entrées et leurs
  statuts, créer des procédures locales, rechercher sur le partage et y préparer un Word.
  Les écritures restent validées au clic. Le statut des entrées est stocké sur desktop et
  dans la PWA, et conservé dans les sauvegardes et la synchro.
- Toute nouvelle tâche reçoit aussi une entrée Markdown liée, prête à être complétée dans le
  journal. Les tâches existantes sans entrée ne sont pas modifiées (§79).
- Le partage réutilise le relais et le montage existants. La lecture d’extraits se règle
  par conversation. Le vrai relais a été testé avec un dossier temporaire et les appels
  au fournisseur IA sont simulés.
- `./scripts/check.sh` vert sur la base v0.74.0 et après le lot. Après le lot, 325 tests API,
  1 329 front et un échec attendu, 49 desktop unitaires, 46 scripts, 8 Worker, 11 relais,
  114 navigateur et 19 Electron. Build PWA vérifié.
- Pour la publication, un parcours navigateur supplémentaire vérifie le parcours complet
  depuis l’autorisation d’extraits jusqu’au Word sur le disque du partage. Il contrôle
  l’absence du fichier avant validation et ouvre la source depuis le résultat du chat.

## Lot IA du 2026-11-10 (v0.74.0) — plafond quotidien, assistant, suivi plus sobre (§77)

Les fonctions IA sont retravaillées, sans dépendance ni route nouvelle. Décisions, écartés et
limites : **§77** de `05-DECISIONS.md`.

- **Plafond** (`ai-budget.ts`) : 150 requêtes par jour et par appareil, réglable, un tiers au plus
  pour le suivi automatique. La chaîne de modèles s’arrête au plafond, et une réponse comptée mais
  inutilisable n’a droit qu’à un seul autre modèle.
- **Assistant** (`ai-chat.ts`, `AiChat.tsx`) : il répond sur les tâches et les notes et propose des
  écritures, appliquées au clic seulement ; sans clé, au plafond ou en panne, recherche locale.
- **Suivi IA** : les déclencheurs de l’entrée ci-dessous ne changent pas (rien au chargement, huit
  secondes de pause, une minute entre deux actualisations). En plus : une fenêtre masquée ne génère
  pas, deux échecs de suite vident la file, un « Actualiser » passe devant, et une synthèse à
  l’écran retient l’actualisation d’un bilan existant.
- **Sécurité** : le rendu des cases à cocher ne peut plus fabriquer d’attributs, et une note
  proposée par l’assistant ne peut contenir ni image ni HTML.

**Non vérifié** (marche à suivre : `04-RECETTES.md` §14) : aucun vrai fournisseur n’a été appelé,
tout est simulé ; `reasoning_effort` n’a jamais atteint un vrai modèle ; l’ordre des modèles est à
remesurer **avant le 2026-12-01**.

`./scripts/check.sh` vert sur ce lot, posé sur `acb62c3` : **320 API, 1 300 front** (plus l’échec
attendu), **49 desktop unitaires, 46 scripts, 8 Worker, 11 relais, 111 navigateur et 19 desktop e2e**.

## Correctifs du 2026-11-10 — nouveau document Google visible et relais GitHub Pages

- **Documents Google** : la liste complète le résultat de `files.list` avec les documents
  déjà liés dans WorkLogs mais absents de l’index Drive (un document tout juste créé peut y
  manquer un instant), puis trie par date de modification. Le sélecteur **Autoriser d’autres
  documents** recharge aussi la liste tout seul au retour, sans cliquer **Actualiser**.
  Côté desktop (`api/src/google-routes.js`) et PWA (`web/src/store/localApi.ts`).
- **Relais du dossier partagé** : les deux origines de la PWA WorkLogs — Worker Cloudflare et
  GitHub Pages — sont acceptées d’office ; `WORKLOGS_RELAY_ORIGINS` ajoute des origines au lieu
  de remplacer la liste. La PWA ouverte sur `timotheegrollier.github.io` ne reçoit donc plus
  `Failed to fetch` en joignant le relais. Pourquoi : `05-DECISIONS.md` §76 ; dépannage :
  `09-RELAIS.md`.
- **Attente de test** : le retour de la copie locale Google est une vraie attente asynchrone ;
  elle accepte jusqu’à 10 s sous charge (`02-DEV.md`), sans changer l’assertion.
- Aucune dépendance, migration ni changement de schéma. `./scripts/check.sh` vert : **319 API,
  855 front** (dont l’échec attendu), **49 desktop unitaires, 46 scripts, 8 Worker, 11 relais,
  105 navigateur et 19 desktop e2e**. Les nouveaux tests échouent sans les correctifs.

## Ajustement du 2026-11-10 — actualisation du suivi IA plus calme (§64)

Après une saisie, le bilan IA repartait deux secondes après l’enregistrement : l’IA se
relançait au milieu d’une note et le panneau « Suivi IA » sautait à chaque pause. Le
regroupement attend désormais huit secondes de vraie pause d’écriture. Une actualisation
automatique reste en arrière-plan : le bilan précédent demeure lisible, seule une mention
discrète « Actualisation en cours… » remplace « À actualiser », sans déplacer les listes ni
les boutons. « Actualiser » garde l’attente visible sous le bilan. Première demande d’un
suivi activé : immédiate, sans attendre la pause. Un bilan déjà périmé au chargement ou
après une synchro n’est plus recalculé tout seul : seules les modifications de la session
ouverte, l’activation et « Actualiser » déclenchent un appel. Deux actualisations
automatiques d’un même élément sont espacées d’une minute. Tests : rendu du panneau pour
les deux chemins, parcours navigateur pour le délai et la mise à jour après la pause,
tests du contrôleur pour l’absence d’appel au chargement et le délai entre deux appels.

**Pages et campagne.** `gh-pages` ne garde plus que la dernière version des dépôts
RPM/DEB (`KEEP: 1`). Surtout, la PWA est désormais publiée comme **artefact GitHub
Actions** : le déploiement Pages ne synchronise plus les 179 Mo de paquets ; ils restent
sur `gh-pages`, servis en brut par `raw.githubusercontent.com`. Le 2026-11-10, la
synchronisation de branche expirait encore à 10 min malgré la purge, d'où ce changement.
Les tests front tournent avec quatre workers (`maxWorkers: 4`) et un test qui
expire une fois est rejoué une fois (`retry: 1`) : les attentes DOM ne
disparaissent plus sous la charge.

`./scripts/check.sh` vert : **318 API, 858 front** (plus l’échec attendu), **49 desktop
unitaires, 46 scripts, 8 Worker, 11 relais, 105 navigateur et 19 desktop e2e**.

## Ajustement du 2026-11-09 — vue d’ensemble allégée (§75)

La vue ne montre plus que ce que l’IA a rédigé et la frise d’avancement. Liste des tâches,
journal repliable, ajout de tâche et compteurs sont retirés ; Valider, Statut et Archiver
restent seulement sur les cartes de suivi (`FollowUpPanel`, prop `actions`), qui montrent
aussi prochaines actions et blocages sans déplier. À partir de 1 080 px de centre : textes à
gauche, frise à droite.

## Ajout du 2026-11-09 — fusion de tâches (§73)

Une case à droite de chaque carte (au survol), **✨ Fusionner** dès deux tâches : l’IA
propose une tâche et sa note, on relit, **Valider la fusion** remplace les tâches choisies
et leurs notes. Route `POST /api/tasks/merge`, contrat dans `api/src/entry-merge.js` partagé
avec la PWA, panneau commun avec la fusion d’entrées dans `EntryMerge.tsx`.

## Ajustement du 2026-11-09 — plus de bouton « Activer le suivi IA » dans une entrée (§74)

Une entrée sans suivi n’affiche plus rien : l’activation d’une entrée passe uniquement
par **+ Ajouter au suivi IA** dans la vue d’ensemble. Le bloc **Suivi IA** reste visible
dès qu’elle est suivie ; le bouton des tâches est conservé. Tests fronts et parcours
`e2e/follow-up.spec.ts` alignés.

## Ajustement du 2026-11-06 — page d’accueil publique pour Google (§72)

Google refusait la publication : page d’accueil et politique sur `workers.dev`, domaine
invérifiable dans Search Console. Elles passent sur GitHub Pages :
**`https://timotheegrollier.github.io/work-logs/accueil.html`** (nouvelle page statique,
`web/public/accueil.html`) et `…/work-logs/confidentialite.html`. Le domaine
`timotheegrollier.github.io` est vérifié (2026-11-06) par le fichier `google2a9d69a06d7f0ab3.html`, dans `public/` du
dépôt portfolio. Connexion et relais inchangés sur Cloudflare. Étapes Google Cloud :
`docs/08-GOOGLE-DOCS.md`, prérequis 6.

## Réparation du 2026-11-06 — master restauré, fusion d’entrées terminée

Codex a été coupé par son quota en plein travail (optimisation des jetons IA, fusion
d’entrées) ; la reprise suivante a poussé `5bb3a13` incomplet (CI rouge), puis `99bbcba`,
qui **supprimait tout `web/`**, et `f34e4b4`, un `web/package.json` factice qui
neutralisait le typecheck. Réparé sans réécrire l’historique de master :

- `web/` restauré tel qu’en 0.71.0, puis fusion de la branche `privacy-policy`
  (`5bb3a13` + page de confidentialité ci-dessous) ;
- `web/src/ai-suggest.ts` reconstruit en rejouant les quatre patchs que Codex avait
  appliqués mais jamais commités (complétion de note sans les tâches voisines, prompts
  allégés) — ils n’existaient plus que dans ses journaux de session ;
- fusion d’entrées terminée et testée (API, PWA, geste complet) : §70 ;
- optimisation des jetons de Codex terminée (3 tests qu’il avait écrits sans le code) et
  7 anciens tests alignés sur sa règle « seulement ce qui concerne le geste » : §71.

Pour la suite : `web/node_modules` de la copie principale a été effacé avec `web/` —
`npm --prefix web ci` avant de relancer quoi que ce soit depuis `/home/timo/WorkLogs`.

## Ajustement du 2026-11-06 — politique de confidentialité publique

La page `web/public/confidentialite.html` est publiée avec la PWA et sert d’URL de
politique de confidentialité à Google Cloud : **`https://worklogs-google.cocodexcocoder.workers.dev/confidentialite.html`**
(miroir GitHub Pages : `https://timotheegrollier.github.io/work-logs/confidentialite.html`).
Elle couvre le journal local, les scopes Google (`drive.file`, `openid email profile`), le
relais de jetons, l’IA facultative, le partage en réseau local, la conservation et les
droits. Un lien **Politique de confidentialité** a été ajouté au pied du dialogue
Paramètres (ouvert dans le navigateur système en desktop), avec un test front. Aucun
changement d’API, de schéma ou de dépendance. `./scripts/check.sh` vert sur la base
**v0.71.0** : **306 API, 816 front** (plus l’échec attendu), **49 desktop unitaires,
42 scripts, 8 Worker, 11 relais, 106 navigateur et 17 desktop e2e**. Le commit est rebasé
sur master, mais master ne compile pas encore (commit 5bb3a13 « fusion d entrées IA » :
App.tsx, EntryList.tsx, EntryMerge.tsx, ai-suggest) : la page sera publiée au prochain
déploiement vert.

## Correctifs du 2026-11-05 — replanification bloquée et contexte de complétion

Travail repris sur la base **0.71.0**, sans bump ni publication.

- **Replanification** : les réponses de mise à jour des tâches n’incluent pas les
  documents liés (liste vide dans la PWA). Le remplacement du contexte complet par ces
  réponses provoquait une exception sur `documents.length` pendant la sortie : spinner
  bloqué dans la 0.70.0 installée, et relecture sautée après un refus partiel dans la
  base 0.71.0. La réponse est fusionnée en gardant les documents du contexte ; le type du
  client reflète les champs réellement renvoyés. Tests API/PWA sur une tâche liée,
  reprise des seules écritures restantes et rafraîchissement en attente ; Electron avec
  les vrais retours API. Pourquoi : §67.
- **Compléter une entrée** : les autres tâches du projet et le vocabulaire tiré de leurs
  titres pouvaient introduire une personne étrangère à la note. La complétion écarte ces
  éléments ; les références et repères aident à comprendre les
  termes et les contraintes de rédaction, tandis que seuls le titre et le texte de
  l’entrée fournissent les faits.
  Le contexte affiché et l’affinement suivent le même périmètre. Test de consigne et geste
  complet avec une tâche sans lien du même projet. Pourquoi : §42.

Aucune dépendance, migration ou route API ajoutée. `./scripts/check.sh` vert avant et
après : **306 API, 818 front** (plus 1 échec attendu), **49 desktop unitaires,
41 scripts, 8 Worker, 11 relais, 106 navigateur et 19 desktop e2e** après correction.
Les nouveaux tests échouent sans les correctifs ; appels IA simulés.

## Ajustement du 2026-11-05 — lisibilité de la vue d’ensemble

La vue d’ensemble ouvre sur une synthèse en pastilles (projets, tâches ouvertes, terminées,
retards) tout en gardant une phrase complète pour les lecteurs d’écran. La carte Assistant
regroupe les deux actions IA, replie les données envoyées et accueille le sélecteur de suivi ;
les propositions de replanification deviennent des cartes **Actuel / Proposé**, avec badge
**À modifier / Inchangée**, compteur de changements, priorité et date éditables, et barre
d’application en pied de panneau. Les suivis IA regroupent titre, date et actions dans leur
en-tête ; la liste des tâches dispose d’un panneau dédié, d’un formulaire sous le titre, d’un
marqueur d’état et du compteur de documents liés. Adaptations sous 550 px, vérifiées sans
débordement de 320 à 1 440 px.

Aucun changement d’API, de schéma ou de dépendance. Version **0.71.0**. Suite front verte
(51 fichiers, 815 tests, 1 échec attendu), build et parcours navigateur ciblés verts ; la CI
Linux validera l’ensemble.

## Ajustement du 2026-11-05 — actions directes, journal et refonte de la vue (§69)

La vue d’ensemble traite maintenant les tâches et les notes sur place. Chaque ligne de tâche
porte un sélecteur **Statut** (à faire, en cours, terminée) et **✓ Valider** ou **Rouvrir** ;
les cartes de suivi IA offrent les mêmes gestes. Valider termine la tâche et archive ses
documents liés ; rouvrir ne les désarchive pas. Le journal est un panneau replié avec
recherche et filtre **Actives / Archivées / Toutes**, et chaque entrée s’archive ou se
désarchive, y compris une entrée suivie. Un refus garde la vue, la valeur et un point de
focus accessible ; une réponse perdue relit l’état sans rejouer la mutation.

La mise en page a été resserrée : 1 320 px au plus, titres fluides, hiérarchie et espacements
revus, cibles de 44 px, actions empilées sous 550 px de conteneur, journal et filtres pleine
largeur sur téléphone. Vérifié sans débordement de 320 à 1 440 px et en paysage 800 × 390,
en clair et en sombre. Aucun changement d’API, de schéma ou de dépendance. Pourquoi : §69 ;
gestes : `03-UTILISATION.md`. Le test préexistant de liaison de dossier partagé, sensible à
la charge, attend désormais cinq secondes au lieu d’une ; aucun comportement applicatif changé.
`./scripts/check.sh` vert : **306 API, 812 front** (dont l’échec attendu), **49 desktop
unitaires, 32 scripts, 8 Worker, 11 relais, 106 navigateur et 17 desktop e2e**.

## Ajustement du 2026-11-05 — une tâche de la vue ouvre son entrée liée (§68)

Depuis la liste, un nœud, un suivi ou un conseil IA, ouvrir une tâche ferme la vue d’ensemble
et affiche au centre son entrée liée la plus récente (ordre des documents API/PWA existant).
Sans entrée liée, la carte de la tâche reste le repli. La garde de sortie et la navigation
Écriture du téléphone sont conservées. Aucun changement d’API, de schéma ou de dépendance.
Tests front et navigateur couvrent plusieurs liens, la tâche terminée et le repli sans lien.
`./scripts/check.sh` vert : **306 API, 809 front** (et un échec attendu), **49 desktop
unitaires, 32 scripts, 8 Worker, 11 relais, 100 navigateur et 17 desktop e2e**.

## Lot du 2026-11-05 — bilan du jour, replanification et accès aux suivis (§67)

En tête de la vue d’ensemble : **Bilan du jour** synthétise les bilans des suivis enregistrés,
**Replanifier avec l’IA** propose dates et priorités pour toutes les tâches ouvertes, avec
relecture, cases à cocher et dates modifiables avant application. Les suivis sont visibles
avant les tâches ; une sélection commune ajoute tâches et entrées au suivi, avec recherche
et repérage des notes déjà incluses dans une tâche. Cliquer un titre ou un nœud ferme la vue
et ouvre l’élément, tâches terminées comprises ; les brouillons de cartes sont conservés.

Les dates IA restent des estimations ; un bilan ancien ne devient pas du travail accompli
aujourd’hui. Sources manquantes/périmées et limites explicites (60 éléments). Les écritures
de replanification vérifient les champs attendus côté API et PWA pour ne pas écraser une
modification concurrente. Aucun ajout de dépendance ni migration. Pourquoi : §67 ; gestes :
`03-UTILISATION.md`. `./scripts/check.sh` vert : **306 API, 808 front** (et un échec
attendu), **49 desktop unitaires, 32 scripts, 8 Worker, 11 relais, 99 navigateur et
17 desktop e2e**. Captures clair/sombre et téléphone relues ; IA simulée dans les tests.

## Lot du 2026-11-04 — vue d’ensemble simplifiée (§66)

La vue d’ensemble tient sur une colonne : composer une tâche sur une ligne, lire et traiter la
liste, puis les bilans IA seulement s’il y en a. Le bloc vide « Bilans et suivis IA » ne prend
plus la moitié de l’écran ; les bilans apparaissent sous les tâches en cartes. Chaque ligne
n’affiche plus « Activer le suivi IA » : l’activation reste dans l’entrée ou la carte de la
tâche, et une pastille « ✦ Suivi IA » signale seulement celles qui sont suivies. Après ajout,
changement de projet ou passage en cours, une zone de statut annonce le résultat ; une erreur
garde le titre saisi. Désactiver le dernier suivi ramène le focus au titre de la vue.

Aucune dépendance, route API ou migration. `docs/05-DECISIONS.md` §66 pour le pourquoi et les
pistes écartées. Tests front et navigateur mis à jour ; `./scripts/check.sh` vert le
2026-11-04 : **301 API, 774 front** (plus l’échec attendu), **49 desktop unitaires, 32 scripts,
8 Worker, 11 relais, 94 navigateur et 17 desktop e2e**.

## v0.68.0 — 2026-11-03 — vue d’ensemble pleine largeur, Désactiver le suivi IA (§65)

La vue d’ensemble recouvre Journal, Tâches et Procédures hors téléphone, sur 1 480 px au plus :
tâches à gauche et bilans IA à droite dès 1 080 px de centre, cartes de bilans en dessous
sinon ; sur tablette elle passe seule en tête. Les boutons de l’en-tête rouvrent un panneau à
côté d’elle (un nœud rouvre Tâches), Écriture la referme. Le panneau Tâches perd son bouton
« Vue d’ensemble ». **Désactiver** retire automatisme et bilan d’un clic (entrée, carte, vue
d’ensemble) ; la fusion ne ressuscite pas un bilan retiré. Sans suivi, l’entrée n’a plus
qu’une ligne « ✨ Activer le suivi IA ». « Trouver la doc » : un nom de fichier du partage
compte comme un texte, les notes et procédures passent devant à mots égaux.

« Désactiver » date le retrait (`cleared_at`, facultatif) : la fusion écarte tout bilan
antérieur, dans les deux sens, et une simple pause n’en écrit pas. La v0.67.0 ignore ce champ
(un suivi désactivé y paraît en pause sans bilan). `./scripts/check.sh` vert le 2026-11-03 :
**301 API, 775 front** (dont l’échec attendu), **49 desktop, 32 scripts, 8 Worker, 11 relais,
94 navigateur et 17 desktop e2e** ; revue adversariale (4 angles, 8 constats corrigés).
Fusionné par la PR #43 (`fd3b008`, arbre identique à la branche), CI de la PR verte.

## v0.67.0 — 2026-11-03 — bilans et suivi IA des entrées et tâches (§64)

**Suivi IA**, séparé du texte : état proposé, bilan, avancées, prochaines actions et blocages.
Activation par entrée ou tâche, premier bilan immédiat, puis actualisation après sauvegarde
et pause de deux secondes ; actualisation automatique ou manuelle, Actualiser, Arrêter. Rien ne
modifie le texte, le statut réel ou les archives. Le même bilan de tâche est accessible sur
sa carte et dans ses entrées liées ; la vue d’ensemble rassemble tous les suivis chargés,
tâches terminées comprises. Desktop, téléphone et PWA, sans onglet ni dépendance ajoutée.

Sources enregistrées uniquement, note/procédure identifiée, document riche faisant autorité ;
huit documents et 24 000 caractères de texte, début et fin conservés, limites annoncées.
Les copies locales Google sont signalées ; pièces jointes et fichiers du partage non lus.
L’empreinte des sources rend l’ancien bilan « À actualiser » et le contrôle serveur/PWA
refuse une réponse dépassée. Erreur ou arrêt : dernier bilan conservé, sans boucle de relance.

Migration additive `entries/tasks.follow_up`, sauvegardes, restauration, synchro et ancienne
boîte mobile alignées. Les horloges `enabled_at` et `report.generated_at` fusionnent séparément
de `updated_at` des sources : un bilan automatique n’écrase pas une saisie distante plus
récente et ne réactive pas le suivi coupé ailleurs. Les anciennes sauvegardes restent valides.
Usage : `03-UTILISATION.md` « Suivre les avancées avec l’IA » ; contrat : `01-ARCHITECTURE.md`.

`./scripts/check.sh` vert le 2026-11-03 : **300 API, 770 front** (et un échec attendu),
**49 desktop unitaires, 32 scripts, 8 Worker, 11 relais, 94 navigateur et 17 desktop e2e**.
Tests IA simulés ; captures clair/sombre à 1 440 et 375 px vérifiées. Fonctionnalité poussée
sur master dans `eb63619` ; CI Linux `41602128465` verte, installations Mint 22/Fedora 43/44
comprises, PWA et Cloudflare déployées. Version 0.67.0 préparée à la demande de Timo,
manifeste et lockfile alignés ; tag et publication via le processus de `07-RELEASES.md`.
Les régions de suivi portent le titre de leur source : les parcours Playwright ciblent
désormais les noms exacts des panneaux, pour ne pas confondre « Entrée » ou « Journal » avec
un bilan dont le titre contient ces mots. Les 26 parcours des trois fichiers en échec passent.
Dans Electron, les clics sur un titre de document partent explicitement du journal : le
bouton d’activation du suivi reprend lui aussi ce titre. Le parcours Google intégré passe.

## v0.66.0 — 2026-10-30 — vue d’ensemble des tâches et conseils IA (§63)

Un bouton en haut de l’écran ouvre la vue d’ensemble sans déplier Tâches ni Procédures.
Elle attend l’état global et le succès des sauvegardes ; recherche/catégorie la ferment.
La liste montre d’abord À faire, avec filtres, création à la volée, affectation à un projet
et passage en cours ou retour à faire. Le graphe d’avancement reste en dessous.

« Ordre et conseils IA » prépare les extraits des documents locaux explicitement liés,
à consulter et exclure avant l’envoi ; projet ou sous-ensemble sélectionnable, 60 tâches,
40 sources, trois par tâche, 600 caractères par extrait. Les documents Google et pièces
jointes ne sont pas lus ; omissions et réponses incomplètes sont signalées. L’IA ne modifie
rien. Si les 500 tâches de `/api/state` masquent des tâches ouvertes, la vue le signale et
bloque l’analyse. Aucun nouveau service, schéma ou dépendance.

## Recette DOCX avant la v0.65.0 — 2026-10-30

La CI du bump a inséré le texte au point du clic dans le test du document Word partagé.
Le test déplaçait ensuite la sélection DOM et frappait avant sa prise en compte possible par
ProseMirror : une sonde locale a mesuré sa position encore à 32 pour une cible à 42. Le parcours
attend désormais cette synchronisation et vérifie le texte à l’écran avant Ctrl+S, en gardant
les assertions XML et de mise en forme, sans délai arbitraire ni retry. Cette mesure ne prouve
pas à elle seule l’ordre exact des événements sur la CI. Aucun code produit modifié.

## Lot du 2026-10-30 — « Tout » en liste rangée, priorités IA, vue d'ensemble des projets (§60), prévu pour v0.65.0

Demande : « la vue tâches avec tous les projets est illisible ; une liste que l'IA range et
priorise ; marquer une tâche en cours ; un nouveau panneau d'ensemble schématique, façon git ».
Aucune dépendance, aucune route API, aucune migration : tout vient de `GET /api/state` et des
champs `status`, `priority`, `position` existants ; le miroir PWA est inchangé.
- **« Tout » avec plusieurs projets** : une seule liste « À faire · En cours » rangée (en cours,
  retards, épinglées, priorité, échéance, puis l'ordre des colonnes — `overviewOrder`,
  `lib.ts`), projet et « En cours » sur chaque carte, Terminé repliée ; pas de glisser-déposer
  dans cette liste. Un projet choisi, ou un seul projet : les colonnes, comme avant.
- **▶ Mettre en cours / Remettre à faire** sur chaque carte ouverte, visible au repos ; la
  carte va au bas de sa nouvelle colonne (`moveTask`, comme le select Statut).
- **✨ IA › Prioriser les tâches** (menu du panneau) : `prioritizeTasks` (`ai-suggest.ts`)
  envoie les champs enregistrés des tâches ouvertes, numérotées, et les repères des projets —
  jamais un contenu, soixante tâches au plus — et rend une priorité et une raison par tâche ;
  relecture sur les cartes (« Haute proposée », raison), **Appliquer** écrit les seules
  priorités changées, **Ignorer**, **Arrêter**. L'IA ne touche ni statut, ni échéance, ni ordre.
- **Vue d'ensemble** au centre (`components/ProjectOverview.tsx`, `projectProgress`) : une voie
  par projet, pastille des terminées, un nœud par tâche ouverte (12 au plus, « +N »), tête de
  branche pleine pour celle en cours, retard en rouge, épingle en ambre, « En cours : … »,
  barre et « 4/10 · 40 % », dernière note ; un nom filtre le projet, un nœud mène à sa carte,
  Fermer ou toute ouverture au centre la referme. Sur téléphone : vue Écriture.
- Conception par un panel (trois propositions, trois juges) : les juges préféraient garder les
  colonnes sous « Tout » (§2, §33) ; la liste rangée est le choix explicite de Timo, consigné
  au §60 avec ce qui a été greffé des autres propositions.

Tests : `lib.test.ts` (tri, avancement), `ai-suggest.test.ts` (consigne numérotée, validation,
plafond), `App.test.tsx` (▶ et pastille projet ; liste rangée et proposition IA appliquée ou
ignorée ; vue d'ensemble : voies, nœud → carte, nom → projet, Fermer, fermeture par une entrée ;
téléphone), `e2e/overview.spec.ts` (largeur desktop et téléphone, nœud → carte), parcours de
glisser-déposer réécrits sur un projet filtré. Captures 1 440 px clair et sombre et 375 px
vérifiées sur un jeu de 6 projets / 45 tâches. `./scripts/check.sh` vert après réunion des trois lots : 285 API, 731 front réussis
(dont 1 échec attendu en plus), 49 desktop unitaires, 32 scripts, 8 Worker, 11 relais,
85 navigateur et 17 desktop e2e.

## Correctif du 2026-10-30 — un refus du dossier partagé reste affiché

Écrit le 2026-10-08 dans une copie de travail (`lucid-sutherland`) et jamais commité ; retrouvé
au ménage de la v0.64.0 et repris tel quel, le défaut étant toujours là. Le refus « … existe déjà
dans ce dossier » (et tout refus de geste : nouveau fichier ou dossier, supprimer, relier,
envoyer une procédure) disparaissait dès que l'arbre se relisait — sondage de 30 s, retour du
focus, premier chargement encore en route — souvent avant d'avoir été lu.
- **Cause** : `loadDir` (`SharedFolder.tsx`) vidait `error` à chaque liste réussie, reste du
  lot 1 où l'échec d'une liste s'y écrivait. Ces échecs vivent depuis sous leur dossier
  (`listings`) ; seule la recherche passait encore par `error`.
- **Correctif** : `loadDir` ne touche plus `error`, qui ne garde que les refus de gestes et ne
  s'efface qu'au geste suivant (nouvel essai, Annuler). Une recherche échouée le dit dans ses
  résultats (`searchError`), effacé par la recherche suivante. Décision §25.
- **Tests** (`App.test.tsx`, +2, rouges sans le correctif, vérifié sur master) : un refus, puis
  `focus` relu jusqu'au bout — le refus reste, « Annuler » l'efface ; une recherche échouée dite
  dans ses résultats, effacée par la suivante.

## Lot du 2026-10-30 — un pictogramme par type de fichier dans la colonne Procédures (§61), prévu pour v0.65.0

Demande : intégrer proprement les dossiers et fichiers du TSE avec les procédures locales, une
icône par type, l'emplacement local/distant toujours visible, navigation et ouverture intactes.
Aucune dépendance, route ni migration ; pourquoi et ce qui a été écarté : §61.
- `FileIcon` (`web/src/components/FileIcon.tsx`) : page teintée au coin plié + sigle du format,
  ou dossier à onglet (ouvert/fermé), en CSS seul, teintes du thème par `color-mix`. Rendu dans
  l'arbre et la recherche du partage, les pièces jointes des procédures (colonne et centre), le
  titre de l'aperçu et celui du fichier partagé. Décoratif : aucun `aria-label` ne change.
- `fileFamily` (`file-preview.ts`) classe sur l'extension : word, excel (CSV compris),
  powerpoint, pdf, image, text, archive, other.
- Le résumé « Dossier partagé » prend le style du titre « Procédures » ; les lignes de pièces
  jointes locales passent à 13 px comme l'arbre ; les noms de dossiers s'abrègent (infobulle).
- Correctif au passage : le chemin d'un résultat de recherche s'affichait retourné
  (« PROCEDURE .00 ») à cause de `direction: rtl` ; isolé dans `<bdi dir="ltr">`.

Tests : `file-preview.test.ts` (famille), trois gestes étendus dans `App.test.tsx` (pictogramme
dans l'arbre, dossier ouvert, chemin isolé, pièce jointe locale avec sa pastille). Captures
clair/sombre/recherche/centre/aperçu/412 px comparées avant et après.

## Lot du 2026-10-30 — présentation des documents Google (§62), prévu pour v0.65.0

La vue Google intégrée et la copie locale partagent la même présentation du titre et de
la barre d'état ; la copie reprend le cadre et la barre de mise en forme des documents
riches WorkLogs. La navigation d'onglets est resserrée et les pièces jointes suivent la
largeur disponible. Les commandes Google, les éléments conservés et le repli des tâches
restent accessibles. Aucune dépendance ajoutée. Pourquoi : `05-DECISIONS.md` §62.
Validation finale intégrée : `./scripts/check.sh` vert, navigateur et Electron compris.

## Publication v0.64.0 — 2026-10-30

PR #31 (Picker Google), #28 (relais sans code) et #29 (champs, IA, recherche) fusionnées, CI
verte sur chacune, puis **v0.64.0** publiée ; elle emporte aussi #26, #27 et #30. Toutes trois
partaient de la même base : décisions de #29 renumérotées §56 à §59 (le §55 est celui de #28) ;
#29 et #30 avaient chacune leur lecture du « tableau JSON », seule celle de #30
(`parseJsonArray`, qui accepte aussi un objet enveloppant) est gardée et le test de #29 suit ;
un renvoi §54 de `styles.css` que #28 avait passé en §55 est revenu à §54.
`./scripts/check.sh` vert sur l'arbre fusionné : 285 API, 707 front (dont 1 échec attendu),
49 desktop unitaires, 32 scripts, 8 Worker, 11 relais, 83 navigateur et 17 desktop e2e — 1192
tests. PWA Cloudflare en 0.64.0 (`sw.js`), `/token` configuré. **Pas vérifié** : la version du
relais de la VM (Tailscale arrêté sur le poste de publication). `/etc/worklogs-relais/code`
reste sur la VM jusqu'à la v0.65.0 : un retour arrière vers la v0.63.0 en a encore besoin (§55).

## Lot du 2026-10-29 — recherche sans accents (§58) et IA qu'on voit travailler (§59), publié en v0.64.0

- **Recherche sans accents ni capitales** (« procedure » trouve « Procédure », recherche de
  l'en-tête comme « ✨ Trouver la doc ») : table de la machine `entry_search` (titre + texte
  repliés), invalidée par deux déclencheurs SQL sans fonction maison, repliée à la demande par
  `refreshSearch` (`api/src/db.js`) ; titres de tâches par la fonction SQL `fold`. PWA alignée
  (cache par note). Jamais sauvegardée ni synchronisée. 3 000 notes de 4 Ko : 8–11 ms par
  recherche, premier repli 410 ms une seule fois.
- **Génération IA visible** : ✨ qui pulse et reflet sur le bouton en attente, secondes passé 3 s,
  infobulle passé 15 s ; cadre « L'IA rédige… » (`AiPending`, `role="status"`) à la place de la
  proposition ; proposition rafraîchie estompée (`aria-busy`) ; `prefers-reduced-motion` respecté.
  Sur téléphone, « Arrêter » reste à l'écran quand le compteur élargit le bouton (parcours rouge
  sans ce recalage : 70 % visible).

Tests : API (recherche repliée, modifications directes en base, suppression), PWA, compteur
(`AiMenu.test.tsx`, horloge simulée), gestes IA étendus, parcours téléphone. Captures clair,
sombre et 412 px vérifiées. `./scripts/check.sh` vert après rebase sur `master` (#26, #27) : 285 API,
705 front (dont l'échec attendu), 48 desktop unitaires, 32 scripts, 11 Worker, 11 relais,
83 navigateur et 17 desktop e2e — 1 192 tests.

## Lot du 2026-10-29 — IA : « Arrêter » une demande, réponses JSON tolérées (§57), publié en v0.64.0

Demande : « Améliore encore les fonctionnalités d'IA ». Aucune dépendance, route ni migration.
- **Arrêter** une demande IA en cours : à côté du bouton en attente des trois menus ✨ IA (note
  ou procédure, fichier du partage, carte), et dans « ＋ Entrée liée » et la procédure proposée
  d'une carte, où le pied de carte et son menu sont masqués. Coupe l'appel en vol et la chaîne
  de secours (`AiSettings.signal`, `AiCancelled`), sans message ; quitter la note, le fichier
  ou la carte coupe aussi. Sur téléphone, la rangée d'actions défile pour le montrer.
- « Suggérer des tâches » et « Trouver la doc » lisent le tableau JSON même entouré d'une phrase
  ou d'une clôture de code. À la fusion, la lecture de la PR #30 (`parseJsonArray`, §43) a
  remplacé celle de ce lot : elle accepte en plus un objet qui enveloppe le tableau.
- Écartée d'abord après mesure (150 à 265 ms par recherche sur 3 000 notes), la recherche sans
  accents a été faite ensuite avec une table repliée (§58).
- La réponse coupée par le budget de jetons est corrigée à part (PR #26, révision du §17). Les
  quatre lots de cette série ont été rebasés ensemble sur `master` après les PR #26 et #27 ;
  leurs décisions, d'abord numérotées 54 à 57, sont devenues 56 à 59 (le §54 est celui de #27,
  le §55 celui de #28).

Tests : 3 unitaires (`ai-suggest.test.ts`), 2 gestes (`App.test.tsx` : note ; carte avec
sous-tâches, recherche et procédure rafraîchie), 1 parcours téléphone (`ai-assistance.spec.ts`,
rouge sans le défilement de la rangée : « Arrêter » à 0 % dans l'écran). Captures desktop,
carte et 412 px vérifiées.
`./scripts/check.sh` vert : 284 API, 701 front (dont l'échec attendu), 48 desktop unitaires,
32 scripts, 11 Worker, 11 relais, 83 navigateur et 17 desktop e2e — 1 187 tests.

## Lot du 2026-10-29 — champs de texte à la hauteur de leur texte et à la largeur de leur colonne (§56), publié en v0.64.0

Demande : la zone d'écriture ne grandissait pas avec le texte, et tous les champs doivent suivre un
panneau ou une fenêtre redimensionnés. CSS seul (`styles.css`), aucune dépendance. Pourquoi et ce
qui a été écarté : §56 ; usage : `03-UTILISATION.md` « Écrire une entrée ».
- `textarea { field-sizing: content }` : Markdown, sous-tâches d'une entrée liée, fichier texte du
  partage et champs IA des Paramètres grandissent avec leur texte et se recalculent à la poignée
  comme à la fenêtre, sans ascenseur dans le champ ; hauteurs au repos identiques (540, 98, 68 px).
- `.center` devient conteneur : colonne ≤ 540 px, Markdown seul (comme une fenêtre ≤ 1 180 px) ;
  ≤ 640 px, tâche liée et tâches suggérées en une colonne, onglets Google au-dessus de la page.
- Panneau Tâches étroit : « Ajouter » passe sous « Nouvelle tâche » (22 px avant) ; la recherche
  « Lier des documents » reste dans sa carte.

Tests : `e2e/field-sizing.spec.ts` (4 parcours) et les onglets empilés dans
`google-documents.spec.ts`, rouges sur l'ancien CSS ; chacun des 11 correctifs retiré seul fait
tomber un test. Audit Playwright de tous les champs visibles (entrée, tâche liée, entrée liée,
édition et liaison de tâche, partage, CSV, Paramètres, éditeur riche, IA, projets, catégories) à
1 800, 1 440, 1 100, 800 et 412 px, panneaux par défaut, au maximum et au minimum : plus aucun
ascenseur dans un champ, plus aucun champ hors de son panneau. Reste, panneau à 120 px (minimum de
la poignée) : titres de cartes et boutons trop larges, sans rapport avec les champs, non touchés.
`./scripts/check.sh` vert : 284 API, 696 front (dont l'échec attendu), 48 desktop unitaires,
32 scripts, 11 Worker, 11 relais, 82 navigateur et 17 desktop e2e — 1 181 tests.

Trouvé en passant, **non corrigé** (préexistant, même résultat sur l'ancien CSS) : imprimer en
mode **Écrire** sur A4 ne sort que le titre et un intitulé « Écriture » — les `@media` ≤ 1 180 et
≤ 900 px s'appliquent aussi à la page imprimée (masquent `.sheet.is-split .prose`, ajoutent
`.center::before`). **Lire** imprime bien. Le parcours « à l'impression » ne le voit pas : il
émule l'impression à 1 280 px de large.

## Correctif du 2026-10-29 — autoriser un document Google (partagé ou non), publié en v0.64.0

Aucun nouveau document ne pouvait être autorisé depuis le 22/09 : **Autoriser d'autres
documents** (fenêtre Documents Google) relançait la connexion sans Picker (`pick` oublié), et
**Choisir des documents dans Drive** demandait le Picker avec `openid email profile` en plus de
`drive.file`, combinaison que Google exclut. Le Picker part maintenant en `drive.file` seul,
`prompt=consent`, `login_hint` du compte connecté, et choisit **plusieurs documents à la fois**
(`allow_multiple`, demandé par Timo) ; le compte affiché est relu par Drive (`about.get`).
Pourquoi : `05-DECISIONS.md` §19. Tests : le bouton demande le Picker
(`GoogleDocuments.test.tsx`), paramètres du Picker, sélection multiple et compte relu par Drive
(`desktop/test/google.test.mjs`) — rouges tous les deux sans le correctif. **Pas encore vérifié
avec le vrai Picker Google** : il faut un compte et un navigateur.
`WORKLOGS_E2E_PORT=8432 ./scripts/check.sh` vert : 284 API, 699 front (dont 1 échec attendu),
49 desktop unitaires, 32 scripts, 11 Worker, 11 relais, 78 navigateur et 17 desktop e2e —
1181 tests. Deux passages étaient tombés chacun sur un test de catégories différent d'`App.test.tsx`
(« un reclassement distant… », « crée une catégorie et sa sous-catégorie… ») pendant la
vérification d'une autre copie de travail (charge 5 à 7) ; seuls, 3 fois sur 3 chacun.

## Lot du 2026-10-29 — relais sans code, adresse gardée dans le compte Google (§55), publié en v0.64.0

La PWA du téléphone ne joignait plus le relais du dossier partagé. Constaté : relais en v0.63.0,
`tailscale serve`, partage monté, Worker et PWA déployés répondaient ; Helium et Brave (PC)
avaient la bonne adresse et le bon code ; mais le relais n'avait plus servi une seule liste de
dossier depuis le **2026-10-12** (`shared_dirs.listed_at`). Le téléphone n'a pas pu être examiné.
À la demande de Timo, **plus de code d'accès** : le réseau Tailscale suffit. Le relais refuse
l'appel d'un navigateur venu d'une autre page que la PWA (`Origin` ou `Sec-Fetch-Site`, 403
`RELAY_FOREIGN_ORIGIN`) : un site ouvert sur un appareil du réseau ne peut ni écrire dans le
partage ni le lire. L'adresse est gardée **en clair** dans `WorkLogs/WorkLogs relais.json`
(Drive du compte) et revient seule à la connexion Google, client personnel compris ;
`/relay-key` est retiré du Worker ; l'ancienne copie chiffrée (§39) est remplacée par la
première PWA qui a l'adresse. Paramètres › Dossier partagé du TSE ne demande plus que
l'adresse. Aucune dépendance ajoutée. Pourquoi et limites : §55 ; installation et dépannage :
`09-RELAIS.md`.
À faire sur la VM **après la release suivante** : supprimer `/etc/worklogs-relais/code` et la
ligne `WORKLOGS_RELAY_TOKEN_FILE` de `/etc/worklogs-relais/env` (un retour arrière automatique
vers la v0.63.0 en a encore besoin).
`./scripts/check.sh` vert : 284 API, 696 front (dont 1 échec attendu), 48 desktop unitaires,
32 scripts, 8 Worker (les 3 de `/relay-key` retirés), 11 relais, 78 navigateur et 17 desktop
e2e — 1174 tests.

## Lot du 2026-10-29 — téléphone : choisir un projet dans la liste (§54), publié en v0.64.0

Sur téléphone, la rangée de pastilles (une et demie visible à 412 px) laisse place à un bouton
qui nomme le projet courant dans sa couleur ; il ouvre, depuis le bas, la liste de tous les
projets : toucher choisit et referme, **Retrouver un projet** filtre (Entrée prend le premier),
**Gérer les projets** en pied de liste montre la gestion connue. Avant, le seul endroit où tous
les projets se voyaient (« Gérer ») ouvrait le renommage au toucher. Desktop et tablette
inchangés ; aucune dépendance. Captures 412 et 844 × 390, sombre et clair (`.design/shots/s1-*`).
Tests : geste App (téléphone simulé), parcours `project-strip` mobile réécrit, `mobile-header`
et catégories mobiles choisissent par la liste. `./scripts/check.sh` vert : 284 API, 697 front
(dont 1 échec attendu), 48 desktop unitaires, 32 scripts, 11 Worker, 11 relais, 78 navigateur et
17 desktop e2e — 1178 tests ; 698 front une fois rebasé sur le correctif IA (#26).

## Correctif du 2026-10-29 — procédure tirée d'une entrée coupée en route

La réponse de l'IA s'arrêtait au milieu d'une étape : le modèle par défaut décompte sa
réflexion des 1 500 jetons accordés. Mise en page, procédures et notes ont maintenant
8 000 jetons (`DOCUMENT_MAX_TOKENS`), et une réponse coupée par la limite est refusée avec
un message au lieu d'être proposée comme complète. Pourquoi : `05-DECISIONS.md` §17.
Tests : budgets et réponse `finish_reason: "length"` dans `ai-suggest.test.ts`. Pas
encore vérifié sur un appel réel.

## Lot du 2026-10-29 — téléphone : une vue à la fois (§53), publié en v0.63.0

Sur téléphone (≤ 600 px, ou ≤ 900 × 500 px en paysage), la **barre du bas navigue** : Journal,
Écriture, Tâches ou Procédures, une seule vue à l'écran, de bord à bord. Avant, elle repliait
des cartes d'une page de 4 000 px (toucher « Tâches » faisait disparaître les tâches). Ouvrir
une entrée, une procédure, un document de tâche ou un fichier du partage passe à Écriture ;
chaque vue retrouve sa position ; le **retour d'Android** ramène au journal (une marche
d'historique, rien d'autre). En-tête sur une rangée, barre à icônes, réglages de l'entrée
repliés derrière leur résumé, vues rapides des tâches sur une rangée, et **Statut** dans le
formulaire d'une tâche (avancer sans glisser-déposer, au doigt comme au clavier). Desktop et
tablette inchangés. Aucune dépendance ajoutée. Pourquoi et ce qui a été écarté : §53 ;
usage : `03-UTILISATION.md` « Sur téléphone : une vue à la fois ». Captures 412, 360 et
844 × 390, sombre et clair, dans `.design/shots/` de la copie de travail.
PR #25 fusionnée (CI verte), puis **v0.63.0** publiée : elle emporte aussi les tâches IA priorisées
et la colonne Terminé repliée (§52). Une relecture indépendante a trouvé deux défauts, corrigés
avec un test rouge puis vert : la question d'un brouillon du partage restait cachée dans Écriture
quand une autre vue était à l'écran (elle passe dans `body`), et « Enregistrer » remettait l'ancien
statut d'une tâche déplacée ailleurs pendant l'édition (`status_base`).
`./scripts/check.sh` vert : 284 API (dont 1 ignoré), 696 front (dont 1 échec attendu), 48 desktop
unitaires, 32 scripts, 11 Worker, 11 relais, 78 navigateur et 17 desktop e2e (dont 1 ignoré sans
gestionnaire de fenêtres) — 1177 tests. Parcours mobiles réécrits vue par vue (`mobile-header`,
`pwa`, `scroll-overlap`, `procedure-layout`, catégories, IA, Google, largeur des champs) ; les
captures de `categories.spec.ts` vont dans le dossier du test au lieu de `/tmp`.

## Lot du 2026-10-29 — priorité des tâches IA et tâches terminées repliées

Lors de la création de plusieurs tâches suggérées, la tâche sélectionnée la plus urgente
est placée en « En cours » : priorité haute avant normale puis basse, échéance la plus
proche à priorité égale ; les autres restent « À faire ». Le choix se fait après relecture,
sur les tâches effectivement cochées et pas encore créées. Dans la barre latérale, les tâches
terminées sont repliées par défaut et se déplient/se replient avec un bouton accessible.
Route API et miroir PWA compatibles avec le statut par défaut existant. Tests : endpoint,
PWA, sélection IA et panneau Tâches.

## Lot du 2026-10-29 — contexte IA, priorités et échéances proposées

Le contexte IA utilise aussi le brouillon courant pour classer localement les sources et
tâches pertinentes du même projet ; les sources exclues ne contribuent plus au vocabulaire.
Les actions extraites et les tâches suggérées sont présentées par priorité, modifiable avant
création. La suggestion peut proposer une échéance estimée à relire, en tenant compte des
dates du jour et de la note ; jusqu'à cinq tâches ouvertes pertinentes du même projet avec
priorité et échéance sont transmises et visibles, sans supposer la disponibilité. L'extraction
conserve sa règle de date littérale. L'API et la
PWA créent la tâche liée avec la priorité choisie et gardent le défaut « normale » pour les
anciens clients. Détails : `05-DECISIONS.md` §50 ; usage et recette : `03-UTILISATION.md` et
`04-RECETTES.md` §14. Aucune dépendance ni migration. Recettes initiale isolée et finale
`./scripts/check.sh` vertes : 283 API, 687 front (et 1 échec attendu), 48 desktop unitaires,
32 scripts, 11 Worker, 11 relais, 78 navigateur et 17 desktop e2e. Le parcours mobile
couvre le classement, la correction et la création des tâches, ainsi que la largeur à 412 px.

## Lot du 2026-10-29 — suggestions de tâches depuis une note

Depuis **✨ IA › Suggérer des tâches avec l’IA** dans une note locale en cours d'édition,
l'IA propose des actions explicites ou raisonnablement déduites, chacune accompagnée d'un
extrait exact de la note. Sélection et correction avant création de tâches liées ; cette
action unique remplace l'ancien bouton distinct d'extraction. Contexte, échéances et invalidation des propositions :
`05-DECISIONS.md` §49 ; usage et recette réelle : `03-UTILISATION.md` et `04-RECETTES.md`
§14. Aucune dépendance ni migration ajoutée. Recettes initiale (HEAD isolé) et finale
`./scripts/check.sh` vertes : 282 API, 675 front (et 1 échec attendu), 48 desktop unitaires,
32 scripts, 11 Worker, 11 relais, 77 navigateur et 17 desktop e2e. Une première recette
finale, concurrente aux tests desktop de référence, a vu deux attentes front expirer
(Google et catégories) ; les deux tests ciblés puis la recette séquentielle sont verts.

## Lot du 2026-10-28 — largeur des champs d'entrée liée (v0.60.1 préparée)

Dans une carte de tâche, le formulaire « Entrée liée » suit la largeur réelle de la
colonne : titre et sous-tâches occupent l'espace disponible, les actions passent à la
ligne et la grille des cartes peut rétrécir. Le parcours navigateur mesure les champs
après redimensionnement et repli des panneaux, ainsi que sur mobile, en conservant le
texte saisi, y compris après une suggestion IA. `./scripts/check.sh` vert : 282 API,
669 front (dont un échec attendu), 48 desktop unitaires, 32 scripts, 11 Worker,
11 relais, 77 navigateur et 17 desktop e2e. Aucune dépendance ajoutée.

## Lot du 2026-10-27 — catégories en une fenêtre, saisie retrouvée, héritage des tâches

**PR #21 fusionnée** sur `master` (`b6bb9e4`, arbre identique à la branche, CI verte) avant ce
lot, qui part en **v0.60.0** avec elle : la 0.60.0 préparée par la PR n'avait jamais été taguée.
Repris d'un lot codex non commité (héritage, `pointerdown`, premier bandeau compact), puis
terminé. Pourquoi : décision **§48**. Aucune dépendance ajoutée.

- **Champs qui ne répondent plus (desktop)** : un champ gardait le focus DOM pendant que la
  vue Google tenait le clavier ; recliquer ce champ ne produisait aucun `focusin`. Cause
  reproduite sous Electron/Xvfb (`webContents.isFocused()` reste `false`, test rouge sans le
  correctif) ; `keyboard-claim.ts` réclame aussi le clavier sur `pointerdown`. Un seul
  parcours Electron couvre l'ouverture par bouton (focus par programme) et le reclic.
- **Catégories : un bouton, une fenêtre.** Plus de rangée sous les projets : le bouton
  **Catégories** vit dans le bandeau, entre les pastilles et « Gérer », et ouvre la fenêtre
  des projets (§35) — filtre, regroupement et rangement réunis, formulaire en tête, Entrée /
  Échap, focus rendu. Le bouton montre la catégorie filtrée dans sa couleur ; icône seule sur
  téléphone tant qu'aucun filtre n'est posé. `CategoryBar.tsx` réécrit (`ProjectBar` reçoit
  le bouton en `children`) ; l'ancien CSS `.category-bar`/`.category-manager` est supprimé.
- **Héritage** : lier une entrée classée, ou classer une entrée déjà liée, remplit les tâches
  libres du même projet quand leurs documents n'ont qu'une catégorie (SQLite et PWA,
  rattrapage unique de l'existant). **Corrigé en plus** : pendant l'édition d'une tâche, lier
  un document laissait le sélecteur sur « Sans catégorie » et « Enregistrer » effaçait
  l'héritage ; le formulaire suit maintenant le classement reçu tant qu'on n'y a pas touché.
- **Interface allégée** : pied de carte et ✕ des documents au survol (place réservée),
  compteur 📎 en double retiré, documents liés sur une ligne ; Imprimer / Archiver /
  Supprimer groupés, sélecteurs de l'entrée à la largeur de leur choix ; pastilles du bandeau
  à 40 px sur tablette tactile ; fenêtres projets/catégories pleine hauteur en paysage.
- **Bandeau mobile** : la rangée des pastilles, plus étroite, a révélé un conflit latent —
  l'aimantation du défilement (`scroll-snap`) laissait le projet choisi à moitié hors champ
  (parcours mobile rouge en CI). Aimantation retirée, parcours vert.
- **Tests** : 2 gestes App neufs (héritage pendant l'édition, choix manuel prioritaire), tests
  catégories réécrits pour la fenêtre, 5 parcours navigateur (dont héritage sur la carte et
  tablette tactile), parcours Electron fusionné. Captures inspectées clair/sombre à 1440,
  1100, 844 × 390, 800, 412 et 360 px. Attentes serveur du parcours de rangement portées à
  5 s : une seconde ne suffisait pas sous la charge de la recette complète.

**Publié en [v0.60.0](https://github.com/timotheegrollier/work-logs/releases/tag/v0.60.0)**
le 27/10/2026 : [PR #23](https://github.com/timotheegrollier/work-logs/pull/23) fusionnée
(`1b02dc7`, arbre identique à la tête testée `0daaa7c`), tag sur `1b02dc7`.
[CI Linux de master](https://github.com/timotheegrollier/work-logs/actions/runs/40491254063) et
[Release Linux](https://github.com/timotheegrollier/work-logs/actions/runs/40492828026) (chemin
rapide) vertes, installations Mint 22 / Fedora 43 / 44 comprises. Six fichiers publiés (DEB, RPM,
AppImage, blockmap, latest-linux.yml, SHA256SUMS) ; les cinq sommes du manifeste correspondent aux
empreintes GitHub, mise à jour intégrée en 0.60.0. [Dépôts apt/dnf](https://github.com/timotheegrollier/work-logs/actions/runs/40493101162)
puis Pages verts : index publics APT et RPM en 0.60.0, sommes identiques à la release. PWA
Cloudflare : `sw.js` en 0.60.0 et `/token` configuré, vérifiés en direct. Relais VM : installation
automatique attendue, non vérifiable ici (nom Tailscale non résolu).

Recette locale `./scripts/check.sh` verte sur `0daaa7c` : 282 API, 669 front (dont l'échec attendu
préexistant), 48 desktop unitaires, 32 scripts, 11 Worker, 11 relais, 75 navigateur et 17 desktop
e2e — **1 145 tests**. Deux passages précédents étaient rouges, corrigés avant fusion : trois tests
de cartes qui lisaient le texte retiré, puis le premier parcours catégories trop lent sous charge
(helpers `getByRole` sur toute l'application → requêtes DOM, budget de 15 s). La CI de la PR a
révélé le conflit d'aimantation du bandeau mobile décrit plus haut.

## Reprise de la PR #21 — 2026-10-27

Branche rebasée sur `master` v0.59.0, arbre de l'intégration conservé et ancien bump
0.59.0 remplacé par 0.60.0. La CI rouge révélait une course réelle : une sauvegarde de
texte renvoyait le couple projet/catégorie inchangé après un reclassement distant.
`EntryEditor` n'envoie désormais ce couple que pour un changement local de classement.
Un test bloque l'envoi, reclasse l'entrée puis libère la sauvegarde : rouge avant,
vert après, sans retry ni délai arbitraire. Les 9 gestes catégories passent.
Le parcours de création d'une procédure vérifie sa saisie intermédiaire, attend le
chargement effectif de l'éditeur riche et utilise la colonne Procédures déjà ouverte.
La première recette locale a échoué sur ce parcours (titre dupliqué après clear/type) ;
les observations ont ensuite localisé la perte dès l'effacement, en CI. Reproduction
déterministe : une saisie native dans le layout du parent précède les effets passifs de
montage ; l'effet qui recopiait le titre suggéré écrasait cette saisie. `ProcedureDraft`
associe désormais la correction à sa proposition, sans copie différée. Test rouge avant,
vert après ; une nouvelle proposition réinitialise bien le titre, même si son titre
suggéré est identique. Deux tests de composant et trois parcours App ciblés verts.

Le parcours navigateur des retraits a révélé une autre course de recette : `End`, puis
`Enter` en moins d'un frame, avant le vrai `selectionchange` lu par ProseMirror, remplaçait
la citation sélectionnée. Sonde DOM/ProseMirror à l'appui, sans callback de focus différé.
La recette s'abonne maintenant avant `End`, attend cet événement et vérifie les deux
paragraphes avant de tester les retraits ; parcours ciblé vert sans délai ni retry.
L'éditeur n'a pas été modifié pour cette course de sélection. Les 656 tests front (dont
un échec attendu préexistant) sont verts ; la CI du précédent arbre a également validé
la recette complète et les paquets Mint/Fedora. Derniers contrôles à terminer avant fusion.

## Intégration de la PR #21 — 2026-10-26 — version 0.60.0 préparée

La refonte `ui/design-refresh` est reprise sur le `master` publié en v0.59.0 : catégories,
sous-catégories, filtres, regroupements et correctifs de rafraîchissement sont conservés avec
la mise en page flex, les colonnes mémoïsées et les éditeurs chargés à la demande.
La décision de design devient **§47** ; le **§46** reste celui des catégories déjà publiées.
Le service worker précache les morceaux JavaScript/CSS du build tout en gardant IndexedDB
version 2, le magasin `categories` et les aperçus de pièces jointes. Le test d'installation
vérifie que les éditeurs chargés à la demande sont bien dans le précache.

La version 0.59.0 proposée à l'origine par cette PR est déjà publiée : l'intégration prépare
**0.60.0**, sans nouvelle dépendance. Le formulaire de catégorie est borné à la largeur
disponible, même avec un chemin long ; le parcours mobile contrôle aussi la position du
sélecteur, au-delà du seul débordement de page.
Validation de l’arbre fusionné : `VITEST_MAX_WORKERS=1 ./scripts/check.sh` en local et
[contrôles de la PR #21](https://github.com/timotheegrollier/work-logs/pull/21/checks).
Typecheck, 10 tests App ciblés et 32 tests scripts validés ; les comptages du 23/10
ci-dessous décrivent la branche avant cette intégration.

## Lot du 2026-10-26 — catégories et sous-catégories par projet

**Publié en [v0.59.0](https://github.com/timotheegrollier/work-logs/releases/tag/v0.59.0)**
le 26/10/2026 : [PR #22](https://github.com/timotheegrollier/work-logs/pull/22) fusionnée,
tag sur `c8fba9d`. [CI Linux](https://github.com/timotheegrollier/work-logs/actions/runs/40339337880)
et [Release Linux](https://github.com/timotheegrollier/work-logs/actions/runs/40341509396) vertes,
installations Mint 22 / Fedora 43 / 44 comprises. Six fichiers publiés (DEB, RPM, AppImage,
blockmap, latest-linux.yml et SHA256SUMS) ; les cinq sommes du manifeste correspondent aux
digests GitHub, version de mise à jour 0.59.0, attestation générée. PWA Cloudflare et Pages
publiées ; `sw.js` en 0.59.0 et `/token` configuré, vérifiés en direct.
Dépôts apt/dnf : [actualisation validée](https://github.com/timotheegrollier/work-logs/actions/runs/40341876534),
[publication Pages verte](https://github.com/timotheegrollier/work-logs/actions/runs/40342992708).
Index publics APT et RPM en 0.59.0 vérifiés, sommes SHA256 des paquets identiques à la release.
Relais VM : installation automatique attendue, non vérifiable ici (nom DNS Tailscale non résolu).

**Correction avant publication :** la première CI de `master` (`7a10b70`,
run `40294643157`) a révélé un rafraîchissement perdu : la migration d'un ancien lien de
partage débutait sous « Tout », finissait après le choix d'un projet, puis son callback
`reload` obsolète était ignoré. Le projet gardait `shared_dir=NULL` à l'écran bien que la
migration soit terminée. `latestReload` réadresse ce callback vers les filtres courants ;
les réponses d'anciennes lectures restent ignorées. Le test du dossier absent bloque la
migration, attend la lecture du nouveau filtre, puis la libère : échec reproduit avant
correction, sans retry ni attente arbitraire. Le test du reclassement d’un onglet Google
attend maintenant `flushPendingSaves()` avant de vérifier l’onglet suivant : sa fenêtre
de lecture de 1 s ne doit pas englober le debounce de sauvegarde. Les trois parcours
ciblés (migration, reclassement Google, callback de catégorie tardif) passent.
Recette après correction `./scripts/check.sh` entièrement verte, **1 120 tests**
(dont l’échec attendu préexistant) ; même commit validé par la CI avant le tag.

Demande : mieux ranger les tâches/objectifs et entrées, voir leur classement dans chaque
projet, filtrer et regrouper les listes.
- Arbres de catégories visibles sous les projets, couleurs et compteurs, création directe
  de sous-catégories ; renommer, recolorer et ranger dans un autre parent du même projet.
- Filtre commun journal/tâches/procédures, descendants compris, « Sans catégorie », recherche
  cumulable ; badges de chemin sur les cartes, sélecteurs dans l'entrée et l'édition tâche.
  Les créations sous filtre et les créations liées héritent du classement. Regroupement des
  listes par chemin, statuts et glisser-déposer des tâches conservés.
- Suppression confirmée sans perte : contenu direct et enfants remontent dans le parent,
  sinon sans catégorie. Sauvegarde de l'entrée attendue avant suppression ; brouillons
  de tâches gardés même si un changement de groupe remonte la carte.
- Migration SQLite additive, IndexedDB v2 et service worker alignés ; sauvegardes v2,
  boîte mobile et Drive conservent catégories et affectations. Cycles concurrents réparés,
  application PWA sérialisée avec les mutations relationnelles. Les retours Google gardent
  le classement courant après une suppression/reclassification locale. Anciens exports acceptés.
- Revue : réponses d'anciens filtres ignorées, notifications de mutation reprises sous le filtre
  courant, dernière navigation retenue pendant un
  enregistrement, couple projet/catégorie distant réconcilié sans toucher au texte saisi,
  onglet Google reclassé hors filtre remplacé par un onglet visible. Glisser-déposer ciblé
  par position globale même avec des voisins cachés par les filtres.

**Code** : `api/src/categories.js`, migrations/routes, backup/fusion ;
`web/src/categories.ts`, `CategoryBar.tsx`, `CategoryPicker.tsx`, listes/éditeur et store PWA.
**Tests** : API catégories + sauvegarde/fusion/import + Google ; tests purs/PWA ; 8 gestes
App et 2 parcours navigateur desktop/mobile (412 px), captures inspectées.
Aucune dépendance ajoutée. Pourquoi : décision §46 ; usage :
`03-UTILISATION.md`.

**Intégration :** reprise sur `master` v0.58.0 (menus IA et procédures/archives conservés).
Version **0.59.0**, manifeste et lockfile alignés, fusionnée sur `master` et publiée.
Recette complète après intégration et bump **verte** : 277 API, 655 front (dont 1 échec
attendu préexistant), 48 desktop unitaires, 30 scripts, 11 Worker, 11 relais,
72 navigateur et 16 desktop e2e — **1 120 tests**.

**Compatibilité Drive :** mettre à jour les appareils synchronisés ensemble. Un ancien
client qui réécrit une entrée/tâche ne conserve pas son `category_id` (même limite que
`shared_dir`).

**Validation :** recette complète de départ verte sur copie isolée de HEAD : 257 API,
632 front (dont 1 échec attendu), 48 desktop unitaires, 29 scripts, 11 Worker, 11 relais,
70 navigateur et 16 desktop e2e. **Recette finale `./scripts/check.sh` verte : 277 API,
652 front (dont 1 échec attendu préexistant), 48 desktop unitaires, 30 scripts, 11 Worker,
11 relais, 72 navigateur et 16 desktop e2e — 1 117 tests.**
Un test existant « nouveau dossier »
a dépassé son attente UI d'1 s sous campagnes parallèles ; il utilise maintenant le délai
borné `partage` déjà prévu pour les opérations du partage, sans retry.

## Lot du 2026-10-23 — refonte visuelle, colonnes en flex, paquet découpé

Branche `ui/design-refresh` (copie de travail `.claude/worktrees/design-refresh`, partie de
`origin/master` à v0.58.0). Demande : « améliorer grandement le design, l'UI, le layout, l'UX
et le responsive ; refactor et performances, code propre ». Pourquoi et quoi : `05-DECISIONS.md`
§47. Aucune dépendance, route ou migration ajoutée ; aucun nom accessible ni mot de
l'interface changé.
- **Design** (`web/src/styles.css`, réécrit, 5 300 lignes contre 3 400 — tout est aéré et
  commenté) : jetons `--paper`, `--mark`, `--line-soft`, `--faint`, `--font-ui`, `--font-mono` ;
  page au centre, outils sur les côtés ; fil du journal à nœud ambré ; pastilles et badges sans
  cadre ; « Supprimer » en texte ; ★ et ✕ des cartes au survol ; procédures en lignes ;
  en-tête allégé (SVG en ligne dans `App.tsx` et `AccountMenu.tsx`), statistiques dès 1 300 px ;
  tâches sur trois colonnes de 640 à 900 px. Captures avant/après dans `.design/shots/`
  (hors git), données de démonstration par `.design/seed.mjs`, script `.design/run.sh`.
- **Layout** : `.columns` en flex (une dizaine de règles au lieu de quarante) ; débordement
  d'un bloc de code à longue ligne corrigé (`minmax(0, 1fr)`, `.prose { min-width: 0 }`).
- **Performances** : `React.lazy` pour `RichEditor`, `SharedFileEditor`, `GoogleDrive`,
  `GoogleDocuments`, `FileViewer` (premier chargement 1 110 → 471 Ko) ; le service worker
  précache les morceaux (`scripts/pwa-sw.mjs`, `renderSw(template, version, assets)`,
  `scripts/emit-sw.mjs`, `web/src/sw-template.js`) ; `EntryList`, `TaskBoard`, `ProcedureList`
  mémoïsés, gestes stables dans `App.tsx`, `QuickAdd` à part, contexte IA d'une carte calculé
  au clic, `usePersisted` pour les réglages retenus.
- **Tests** : aucun ajouté ni modifié côté front (les 634 passent tels quels, lazy compris),
  `scripts/pwa-sw.test.mjs` +1 (liste des fichiers précachés). Les parcours Playwright de
  mise en page (`sidebar-widths`, `procedure-layout`, `mobile-header`, `scroll-overlap`,
  `project-strip`, `pwa`, `google-documents`) valident la nouvelle feuille.
- **Validation historique de la branche du 23/10** : `./scripts/check.sh` vert, sandbox désactivé et `env -u DISPLAY` pour
  qu'Electron tourne dans Xvfb : **256 API** (+1 ignoré), **634 front** (+1 échec attendu),
  48 desktop unitaires, 30 scripts, 11 Worker, 11 relais, **70 navigateur**, **15 desktop**
  (+1 ignoré, « fenêtre maximisée », pas de gestionnaire de fenêtres) — **1 075 tests**.
  Le port 8443 était pris par un autre processus de la machine : les parcours navigateur et
  Electron ont été rejoués sur un port libre (`WORKLOGS_E2E_PORT`), mêmes résultats.

### À vérifier par Timo

1. Dans l'application desktop, en sombre puis en clair : le centre se lit-il bien comme une
   page, les côtés comme des outils ? Le nœud ambré d'aujourd'hui et le liseré des tâches
   épinglées sont-ils assez visibles sans crier ?
2. Sur une carte de tâche : ★ et ✕ apparaissent au survol ; est-ce naturel ou préférer les
   garder toujours visibles (§47, « Rouvrir si ») ?
3. Sur le téléphone (PWA) : la première ouverture d'une procédure après la mise à jour
   affiche brièvement « Chargement… » ; puis hors ligne, tout s'ouvre encore ?


## Lot du 2026-10-22 — un changement de projet n'ouvre jamais une archive

Changer de projet (ou lancer l'app, ou supprimer l'entrée ouverte) rouvrait la première
entrée du projet, archivée comprise. `reload` (`App.tsx`) ne choisit plus que parmi les
entrées non archivées : journal d'abord, puis procédure, sinon rien. Une archive ouverte
exprès depuis les Archives porte le bandeau « Document archivé » (`EntryEditor.tsx`, classe
`.notice` existante). Test : `App.test.tsx` « changer de projet n'ouvre jamais une archive ».
Pourquoi : `05-DECISIONS.md` §40 (dernier choix).

Même lot : une **procédure** affichée au centre déplie la colonne Procédures, où elle est
surlignée (un `useEffect` dans `App.tsx`, une fois par procédure ; refermée à la main, la
colonne le reste). Test : « une procédure ouverte au centre déplie la colonne Procédures ».
Pourquoi : §45.

## Lot du 2026-10-22 — les actions IA sous « ✨ IA »

Les actions IA prenaient une pastille chacune ; elles sont rangées dans un menu **✨ IA** au bout
de leur rangée : note ou procédure (Compléter, Mettre en page, Suggérer des sous-tâches,
Extraire les actions, Créer une procédure), fichier du partage (Compléter, Mettre en page),
pied de carte de tâche (Créer une procédure, Trouver la doc). Pendant la demande, le bouton
affiche l'attente. **✨ Suggérer** du formulaire « ＋ Entrée liée » reste en place (seule
action du formulaire). Aucune dépendance, route ou migration ajoutée.
- **Code** : `web/src/components/AiMenu.tsx` (clavier repris du menu du compte), utilisé par
  `EntryEditor.tsx`, `SharedFileEditor.tsx` et `TaskBoard.tsx` ; styles partagés avec
  `.account-popover` dans `styles.css`. Pourquoi : `05-DECISIONS.md` §44 ; usage :
  `03-UTILISATION.md` (« Assistance IA »).
- **Tests** : un geste dédié dans `App.test.tsx` ; les tests IA ouvrent le menu par
  `aiAction(nom, zone?, menu?)` ; `e2e/procedures`, `shared-folder` et `ai-assistance` aussi.


## Lot du 2026-10-21 — « ✨ Trouver la doc »

Sur une carte de tâche, « ✨ Trouver la doc » retrouve la note, la procédure ou le fichier du
dossier partagé qui aide à la faire. L'IA ne reçoit que des titres (tâche, projet, documents
liés) et propose au plus six mots ; WorkLogs les cherche dans toutes ses notes et procédures
(titres et textes, tous projets, archives comprises) et dans les noms de fichiers du partage
(par le relais sur la PWA). La carte liste au plus huit documents classés : **Ouvrir** (le
filtre suit le projet du document), **Lier** (route de « ＋ Documents »). Partage absent ou en
panne : WorkLogs seul, et la liste le dit. Aucune dépendance, route ou migration ajoutée.
- **Code** : `web/src/doc-finder.ts` (recherche et classement), `suggestSearchTerms` dans
  `ai-suggest.ts`, la carte dans `TaskBoard.tsx` ; `openDocument` (`App.tsx`) accepte le
  projet connu d'un document absent de l'état filtré.
- **Tests** : `ai-suggest.test.ts` (consigne, nettoyage, sans clé), `doc-finder.test.ts`
  (classement, pannes du partage), 3 parcours dans `App.test.tsx` (partage relié, partage
  absent, réponse illisible). Pourquoi : `05-DECISIONS.md` §43 ; usage : `03-UTILISATION.md`.
- **Validation** : typecheck et tests ciblés verts ; `./scripts/check.sh` non relancé sur
  cette branche (machine partagée) : à passer avant la fusion.

## Lot du 2026-10-21 — « ✨ Compléter »

Demande : que l'IA termine l'entrée, la tâche ou la procédure en cours d'écriture, à
partir du titre et de quelques points importants.
- **« ✨ Compléter »** dans une note locale, Markdown ou riche : l'IA rédige la note
  complète (`completeNote`, `ai-suggest.ts`) avec le contexte du projet, les tâches liées
  et les noms des pièces jointes. Tout ce qui est écrit est gardé ; « à préciser » plutôt
  qu'inventer. Région « Note proposée » : rien n'est écrit avant « Appliquer la note ».
- **Procédures** (journal et partage) : « ✨ Suggérer une procédure » devient
  « ✨ Compléter », même consigne ; attente affichée « Rédaction… ». Une tâche n'a pas de
  texte : « ＋ Entrée liée », « Créer et ouvrir », puis « ✨ Compléter » dans l'entrée.
- Documents Google exclus (§17/§23). Une note riche perd surlignage, couleurs et
  alignements à l'application, et une case proposée y devient une puce.

Aucune dépendance, route ou migration ajoutée. Pourquoi : décision §42 ; usage :
`03-UTILISATION.md` (« Assistance IA ») ; qualité réelle : `04-RECETTES.md` §14.
- **Tests** : 4 tests purs (`ai-suggest.test.ts`), 4 gestes dans `App.test.tsx` (note
  Markdown liée à une tâche, note riche, « Plus court », note Google) ; libellé suivi dans
  les tests et parcours existants (`App.test.tsx`, `e2e/procedures.spec.ts`,
  `e2e/shared-folder.spec.ts`).
- **Validation** : typecheck, fichiers de tests IA et tests `App.test.tsx` ciblés verts.
  `./scripts/check.sh` et Playwright **pas lancés** sur ce lot (machine partagée) : à
  passer avant fusion.

## Lot du 2026-10-21 — assistance IA : contexte, affinement, actions

Premier lot demandé pour rendre l'IA plus utile dans l'écran existant :
- Contexte commun aux gestes des notes, tâches et fichiers du partage : fiche locale
  par projet, vocabulaire du même projet, documents liés ou pertinents (3 extraits
  de 2 000 caractères). Sources visibles et excluables pour les prochains appels.
- « Ajuster la proposition », « Plus court » et « Pour un collègue » conservent la
  source et la proposition précédente. Relecture avant application/création.
- « ✨ Extraire les actions » dans une note : extraits justificatifs, titres/dates
  modifiables, sélection puis création transactionnelle de tâches liées à la note.
  Dates littérales validées, tâches déjà liées et cases terminées écartées.
- Réponses obsolètes ignorées après changement de projet/sources ; frappes gardées
  pendant les suggestions. Les créations sont réconciliées avec les liens existants
  avant reprise, même si une réponse réseau s'est perdue après création serveur.

Aucune dépendance, route ou migration ajoutée. Documents Google et contenu des pièces
jointes exclus. Fiches projet sur cet appareil seulement. Pourquoi : décision §41 ;
usage : `03-UTILISATION.md`, recette qualité réelle : `04-RECETTES.md` §14.
Les tests IA utilisent un fournisseur simulé ; aucune qualité de modèle réel annoncée.
**Validation** : `./scripts/check.sh` vert sur l'arbre des deux lots : **258 API,
601 front (dont 1 échec attendu), 48 desktop unitaires, 29 scripts, 8 Worker,
11 relais, 70 navigateur et 16 desktop e2e — 1 041 tests**. Les trois nouveaux
parcours navigateur couvrent tâche, mobile et fichier du partage. L'affichage
des actions a aussi été contrôlé visuellement à 412 px.

## Lot du 2026-10-21 — le centre suit le projet

Changer de projet ne laisse plus au centre le document du projet quitté. L'entrée
ouverte est retirée **tout de suite** (plus d'attente pendant que la nouvelle
entrée se charge), le fichier du dossier partagé se referme, et le centre repart
sur la première entrée du projet choisi. « Tout » garde l'entrée et le fichier,
qui y restent visibles. Un brouillon de fichier non envoyé pose sa question
d'abord ; « Annuler » laisse le projet en place. Ouvrir un document depuis
« Documents Google » suit désormais son projet, comme une carte de tâche.
Aucune dépendance ajoutée.
- **Tests** : 5 parcours dans `App.test.tsx` — entrée quittée sans attendre la
  nouvelle, fichier du projet précédent refermé, « Annuler » qui garde projet et
  fichier, « Annuler » lors de l'ouverture d'un document d'un autre projet qui ne
  change pas le filtre, et document ouvert depuis « Documents Google » qui bascule
  vers son projet. Pourquoi en `05-DECISIONS.md` §40.
- **Validation** : `./scripts/check.sh` vert : **258 API, 601 front (dont 1 échec
  attendu), 48 desktop unitaires, 29 scripts, 8 Worker, 11 relais, 70 navigateur,
  16 desktop e2e — 1 041 tests**.

## Lot du 2026-10-15 — thème et navigation en paysage

Sur les écrans bas (≤900 × 500 px), l'en-tête reste lisible et la barre fixe des
panneaux passe en rangée horizontale avec des cibles de 44 px. Palette sombre et
claire rafraîchie ; thème système des contrôles natifs, meta viewport et couleurs
PWA / fenêtre desktop harmonisés. Aucune dépendance ajoutée.
- **Tests** : parcours dédié du header en paysage, PWA et parcours du dossier
  partagé avec placement déterministe du curseur.
- **Validation** : `./scripts/check.sh` vert : 256 API, 549 front (1 échec attendu),
  48 desktop, 29 scripts, 8 relais, 67 navigateur, 16 desktop — **973**.

> **Mise à jour :** 2026-10-08 · Version : **v0.54.0** (publiée à 17:20 ; la 0.53.0 a été bumpée
> sur `master` mais jamais taguée : son lot, les projets sur une rangée, est dedans). Elle publie :
> - **procédure locale → TSE** — « ＋ Depuis une procédure… » dans la section Dossier
>   partagé : une procédure hors partage part sur le serveur distant en `.docx` (ou `.md`,
>   `.txt` au choix) dans le dossier sélectionné, copie par défaut, déplacement sur case à
>   cocher. Détail : « Lot du 2026-10-08 (8) » ci-dessous ; décision §36.
> - **le relais de la VM se met à jour tout seul** à chaque release publiée — minuteur de
>   5 min sur la VM, retour arrière automatique si la nouvelle version ne répond pas.
>   Installé sur la VM, et le retour arrière y a déjà servi (la v0.52.0, refusée). Détail :
>   « Lot du 2026-10-08 (9) » ci-dessous ; décision §37 ; mode d'emploi `09-RELAIS.md`.
>
> **Bumpé en 0.53.0, publié dans la v0.54.0** — **projets sur une rangée, gestion
> par-dessus, mobile en une page** (branche `feat/mobile-ui-projets`, rebasée sur la v0.52.0).
> Le bandeau projets tient sur **une rangée** quel que soit le nombre de projets (molette,
> fondus, couleur du projet actif) ; **Gérer les projets** ouvre une fenêtre sous le bouton
> (desktop) ou une feuille du bas (mobile) au lieu de déplier une liste qui poussait les
> colonnes ; sur mobile la page entière défile, bandeau projets collé en haut, cartes
> resserrées, ouvrir une entrée amène à l'Écriture. **Puis :** plus rien ne passe devant une
> liste qui défile — saisie « Nouvelle tâche » et vues rapides en en-tête fixe du panneau,
> intitulés de colonne et jours du journal non collants, barres d'outils des documents dans
> le flux sur mobile. Détail : « Lot du 2026-10-08 (7) » ci-dessous ; décision §35.
> `check.sh` sur la v0.52.0 : 256 API, 543 front, 48 desktop, 29 scripts, 8 relais,
> 66 navigateur, 16 desktop — **966** (desktop e2e lancés hors bac à sable : Electron y refuse son socket ;
> « fenêtre maximisée » sauté faute de metacity ici).
>
> **v0.52.0** publie les lots ci-dessous, restés jusque-là non commités dans leurs copies de
> travail. Détail de la fusion : « Intégration de la v0.52.0 » ci-dessous.
> - **Un PDF du dossier partagé se lit sur place** (desktop) — « Lot du 2026-10-07 — PDF du
>   dossier partagé » ; décision §34. Sur la PWA, le PDF garde son téléchargement.
> - **Les dossiers reliés aux projets suivent les projets, par Drive** (`projects.shared_dir`,
>   adresse complète traduite par chaque appareil) — « Lot du 2026-10-07 (2) » ; décision §29.
>   **Après la mise à jour : tous les appareils** (une version plus ancienne qui réécrirait le
>   fichier Drive perdrait le champ), et **redéployer le relais depuis `master`** (`09-RELAIS.md`) —
>   fait tout seul par la VM à partir de la v0.54.0 (§37).
> - **Tests front stables sous charge** : un test fautif n'entraîne plus les suivants (« Correctif
>   du 2026-10-08 (6) ») ; les tests lents (relais, création d'entrée, multi-onglets, panneaux
>   Drive et Google Docs, dossier partagé) ont des délais à la mesure de leur backend (`02-DEV.md`).
>
> **Lots de la v0.51.0 :** **dossiers du partage** — créer, renommer, supprimer (« Lot du
> 2026-10-08 (5) », §25) ; **vues rapides des tâches** (« Lot du 2026-10-08 (4) », §33) ;
> **titre vidé** qui ne bloque plus la fermeture du desktop (correctif du 2026-10-08 (3), §32).
>
> **Lots de la v0.50.0 :**
> - **IA dans les procédures du dossier partagé** (« ✨ Suggérer une procédure », « ✨ Mettre
>   en page » sur les `.docx`, `.md`, `.txt`) et procédures suggérées **concises**, partout.
>   Détail : « Lot du 2026-10-08 — IA dans les procédures du partage » ci-dessous ; décision §30.
> - **Procédure tirée d'une entrée ou d'une tâche par l'IA** — « ✨ Créer une procédure »
>   dans une note, « ✨ Procédure » sur une carte ; relue sur place, puis créée à part, jamais
>   liée à sa source. Détail : « Lot du 2026-10-08 (2) » ci-dessous ; décision §31.
> - **Relais** : nom affiché de la racine (`WORKLOGS_RELAY_LABEL`), installation réelle sur la
>   VM consignée dans `09-RELAIS.md` (commit `3ce24b3`, resté hors de la 0.49.x).
>
> **Recette de l'intégration** (branche `integration/v0.50.0` : les trois lots fusionnés sur
> v0.49.1) : 230 API, 504 front, 48 desktop, 29 scripts, 8 relais, 57 navigateur, 15 desktop —
> **891**, étape par étape. `check.sh` d'un seul tenant est resté rouge deux fois sur **un** test,
> « par le relais du bureau » (`App.local.test.tsx`) : délai de 5 s dépassé sous une charge de
> 15 à 20 (autres copies de travail en campagne). Vert seul, et toute la suite front à deux
> workers (504/504) ; déjà vu sur la base avant les lots ; une session travaille à le stabiliser.
> CI GitHub de chaque lot : verte, 4 jobs sur 4.
>
> **Correctif du 2026-10-08 (v0.49.1) :** « Nouvelle entrée » et « Nouveau document » réaffichent
> la colonne Écriture si elle était repliée, comme ouvrir une entrée depuis le journal ou
> une tâche (`createEntry` dans `App.tsx`). `check.sh` vert : 230 API, 477 front,
> 48 desktop, 29 scripts, 8 relais, 55 navigateur, 15 desktop — **862**.
>
> **Lot précédent (v0.49.0) :** supprimer un fichier du dossier partagé, depuis l'arbre (✕) ou
> l'éditeur (« Supprimer du partage ») — suppression gardée sur la dernière version
> vue, avec confirmation. Détail : « Lot du 2026-10-07 — supprimer les fichiers du
> partage » ci-dessous ; décision §25.
>
> **Lot précédent :** procédures en **Lire / Écrire** comme les entrées, et **blocs de code**
> d'un geste — branche `feat/procedures-lecture-blocs-de-code`. Détail : « Lot du
> 2026-10-06 (3) — procédures en lecture, blocs de code » ci-dessous ; décision §29.
>
> **Lots précédents (v0.46.0, v0.47.0) :** dossier partagé — fusionner, chercher, arbre
> hors ligne, puis créer des fichiers : sections « Lot du 2026-10-06 » et « (2) » ci-dessous.
>
> **Lot précédent :** clavier rendu aux champs WorkLogs avec la vue Google masquée
> (le renderer déclare qu'un champ demande le clavier via `focusin` → IPC
> `focus-field`) **+ réintégration du workflow `pwa-cloudflare.yml`** qui met à
> jour la PWA Cloudflare automatiquement à chaque push master.
> **Validation :** `./scripts/check.sh` vert (merge sur master à 0.45.1 : 15 desktop
> e2e dont 2 clavier, 41 navigateur, 0 échec).
> **PWA Cloudflare :** le workflow est vert en build mais **échoue au deploy** tant que
> les secrets GitHub `CLOUDFLARE_API_TOKEN` et `CLOUDFLARE_ACCOUNT_ID` ne sont pas
> créées (config hors git, voir `docs/08-GOOGLE-DOCS.md` « Relais de jetons »).
>
> **Lot précédent :** sidebar Procédures séparée des entrées (4e zone repliable
> à droite, persistée, desktop comme PWA) avec envoi direct de fichiers par
> procédure ; les procédures restent des entrées (`kind`), la grille couvre
> toutes les combinaisons de panneaux.
> **Validation :** `./scripts/check.sh` vert : **141 tests API, 226 front,
> 33 desktop unitaires, 25 scripts, 34 navigateur et 10 desktop e2e**.
>
> **Lot précédent (candidat v0.24.0) :** en-tête mobile aéré (Pixel 9a, 412 px),
> rebasé sur v0.23.0 : marque, recherche, panneaux en trois lignes, cibles 44 px,
> sans JS ni dépendance.
>
> **Lot précédent :** panneaux latéraux repliables (Journal/Tâches, desktop comme
> PWA, état retenu) pour n'afficher que ce qui sert.
> **Validation :** `./scripts/check.sh` vert (lots PWA + aperçu fusionnés) :
> 128 tests API, 173 front, 33 desktop unitaires, 24 scripts, 28 navigateur
> et 10 desktop e2e.
>
> **Lot précédent :** **aperçu des pièces jointes dans l'app** — `GET /api/files/:stored/preview`
> sert les mêmes octets en `inline` avec le type enregistré (le téléchargement `attachment`
> reste inchangé) ; le dialogue `FileViewer` affiche images, PDF et texte dans l'entrée,
> annonce franchement les tableurs (`.xlsx`, `.ods`) faute de bibliothèque, et laisse
> toujours **Télécharger**. Le service worker PWA sert le binaire IndexedDB avec la bonne
> disposition. Aucune dépendance ajoutée ; les types dangereux (`text/html`, `image/svg+xml`)
> sont renvoyés en `text/plain` + `nosniff`.
>
> **Lot précédent :** correctif multipart Drive CRLF publié en v0.15.1 (travail conservé tel quel).
> **Deux courses e2e restent non élucidées : point 0 de « Ce qui reste à faire ».**
> **Reprise prioritaire : [08-GOOGLE-DOCS.md](08-GOOGLE-DOCS.md)** pour le diagnostic
> réel, les capacités de l’éditeur et les limites Google.

## Lot du 2026-10-08 (9) — le relais de la VM se met à jour tout seul — v0.54.0

Demande de Timo : « fais en sorte que le relais sur ma VM .203 soit mis à jour automatiquement
à chaque update ». Le jour même, la PWA 0.51.0 butait sur un relais d'avant la 0.49.0. Décision : §37.
- `relay/mise-a-jour.mjs` (Node seul, aucune dépendance), lancé par `worklogs-relais-maj.timer`
  toutes les 5 minutes : dernière release publiée sur GitHub ; si elle est plus récente que
  `api/VERSION`, archive du tag, `npm ci`, chargement du module **à côté**, puis bascule (relais
  arrêté, base sauvegardée, `api` → `api.precedent`) et preuve sur `/health` **avec la nouvelle
  version** ; sinon retour arrière (code et base) et version écartée jusqu'à la suivante.
- `api/src/relay.js` : `/health` dit la version déployée (`relayVersion()`, `api/VERSION`, ignoré
  par git). Sans ce fichier (sources, tests) : rien ne change.
- **Publié en v0.54.0**, première release que la VM installe d'elle-même. Une release dont le
  relais ne dit pas sa version sur `/health` est refusée (retour arrière, sans dégât) : c'est
  arrivé à la **v0.52.0**, publiée pendant ce lot — installée à 16:33, refusée au bout de 30 s,
  « v0.51.0 répond de nouveau », pas retentée au passage de 16:38. Le relais reste donc sur le
  mélange v0.51.0 + `worklogs-file-coedition` jusqu'à la v0.54.0.
- **La v0.54.0 s'est installée d'elle-même** : publiée à 17:20:30, installée par la VM à
  17:23:41 (`npm ci` en 0,6 s) ; `/health` → `"version":"0.54.0"` en local et par Tailscale,
  partage joignable (statut `ok`, 19 éléments à la racine), 401 sans code, script de la VM
  remplacé par celui de la release, `DEPLOIEMENT.txt` réécrit.
- **VM** : script et unités installés, `api/VERSION` = `0.51.0` pour le mélange déployé ce jour
  (v0.51.0 + travail de `worklogs-file-coedition`), minuteur actif, premier passage « À jour :
  v0.51.0. ». La prochaine release remplace ce mélange. Essais réels sur une copie du relais
  (installation, retour arrière, version écartée) : `09-RELAIS.md`, « Installation réelle ».
- **Tests** : `relay/mise-a-jour.test.mjs` (11 : à jour, simulation, installation complète,
  retour arrière avec base migrée restaurée, `/health` d'une autre version, échec de préparation,
  archive incomplète, relais déjà arrêté, vrai chargement du module, unités systemd), +1 API
  (`/health` et sa version). Nouvelle étape de `check.sh` : « tests mise à jour du relais ».

## Lot du 2026-10-08 (8) — procédure locale vers le partage (TSE) — v0.54.0

Demande de Timo : « déplacer les procédures créées en dehors des dossiers, en docx (ou au
choix) sur le TSE, dans le dossier partagé sélectionné ». Décision : §36.
- **Front seul, aucune route, aucune dépendance** : « ＋ Depuis une procédure… » dans la
  section Dossier partagé (à côté de « ＋ Nouveau fichier… ») — procédure, format
  (Word `.docx` par défaut, `.md`, `.txt`), nom prérempli, « Dans » le dossier choisi
  (racine ou dossier déplié, comme un fichier neuf), case « Supprimer la procédure locale
  après l'envoi » (copie par défaut). `procedureFileBytes` (`new-files.ts`, même modèle que
  les fichiers neufs) puis `POST /api/shared/create` (création exclusive : nom pris refusé,
  rien d'écrasé) ; le fichier s'ouvre au centre. Seul le texte part, les pièces jointes
  restent sur l'origine. PWA : même chemin par le relais.
- **Tests** : `new-files.test.ts` (+4 : md sans doublon, txt BOM, docx bien formé et relu,
  caractères échappés), `App.test.tsx` (+3 gestes : docx dans le dossier choisi, md nom pris
  refusé, déplacer supprime l'originale). « md nom pris refusé » tombait sous charge (2 fois
  sur 3 sur deux cœurs) : la première lecture du dossier, encore en route, effaçait le refus
  juste affiché (`loadDir` vide l'erreur à chaque lecture réussie) ; le test attend l'arbre
  d'abord, 3 sur 3 ensuite. Le défaut du produit (un refus effacé par le rafraîchissement de
  30 s) reste, hors lot : il touche aussi « ＋ Nouveau fichier… ».
- **Docs** : `03-UTILISATION.md` (geste), `05-DECISIONS.md` §36, `01-ARCHITECTURE.md`
  (formats).

### À vérifier par Timo

1. Sur le TSE : envoyer une procédure locale en `.docx` dans `00. PROCEDURE` — les collègues
   la voient-ils dans l'Explorateur ? S'ouvre-t-elle dans Word sans réparation ?
2. Même envoi en `.md` / `.txt` : accents lisibles dans le Bloc-notes ?
3. « Supprimer la procédure locale après l'envoi » : l'originale quitte-t-elle bien la
   colonne, sans laisser de brouillon ?
4. Un nom déjà pris sur le partage : refusé, l'existant intact ?

## Lot du 2026-10-08 (7) — projets sur une rangée, gestion par-dessus, mobile en une page — v0.54.0 (bumpé en 0.53.0, jamais tagué)

- Demande : « améliorer grandement le design et l'UI/UX mobile […] ; la liste des projets et
  Gérer les projets (aussi sur desktop) prennent trop de place quand il y a trop de projets ».
  Pourquoi chaque choix : `05-DECISIONS.md` §35.
- `ProjectBar.tsx` : rangée unique (`.chips` en base nulle, molette → défilement horizontal,
  classes `fade-start`/`fade-end` mesurées au défilement et au `ResizeObserver`, filtre actif
  ramené en vue) ; bouton `manage-btn` (`aria-haspopup="dialog"`, `aria-expanded`) ;
  `ProjectManager` en `<dialog>` modal via portail : création en tête, « Retrouver un projet »
  dès 8, liste seule à défiler, Échap annule un renommage avant de fermer, fermer valide le
  renommage en cours, focus rendu au bouton après démontage (la page est inerte avant).
- `styles.css` : section « projets » réécrite (pastille teintée par `--project`, fenêtre
  `.project-sheet` ancrée par `--anchor-top`/`--anchor-right`) ; nouvelle section finale
  « mobile : une seule page » (≤ 600 px) : `.app` défile, `.project-strip` collant,
  `--strip-h` (hauteur du bandeau, marge de défilement de l'Écriture) ; cartes
  resserrées, réglages de l'entrée en grille, actions tâche/IA en rangée défilante,
  Paramètres et Documents Google en feuilles du bas.
- `App.tsx` : `revealEditor()` — à ≤ 900 px, ouvrir/créer une entrée, une procédure, un
  document de tâche ou un fichier partagé fait défiler jusqu'à la carte Écriture.
- Tests : front (+7 : gestion en dialogue, Échap, fermeture qui valide, recherche ≥ 8,
  couleur de pastille, `revealEditor` empilé/côte à côte) ; navigateur (+4 :
  `project-strip.spec.ts` mobile et desktop avec 14 projets, `mobile-header.spec.ts` page
  qui défile, ouverture vers l'Écriture, écriture compacte). `pwa.spec.ts` : `.app` défile,
  plus `.columns`. Aucune dépendance ajoutée.
- Suite, même jour — **rien ne passe devant le contenu qui défile** : `TaskBoard` enveloppe
  les colonnes dans `.board-lists` ; au-dessus de 900 px, `.right` ne défile plus, la saisie
  est son en-tête fixe (filet dessous) et seule `.board-lists` défile. `.quick`,
  `.column h2` et `.day` ne sont plus `sticky` ; à ≤ 600 px, `.google-editor .rich-toolbar`
  et `.docx-toolbar` passent en `static`. Tests : front (+1, la saisie hors de la liste),
  navigateur (+4, `e2e/scroll-overlap.spec.ts` : ce qui est peint sur la bande de saisie
  après défilement, jours du journal, tâches et Word sur mobile) ; `mobile-header.spec.ts`
  ajusté (jours et barre de mise en forme non collants).
- Constaté en passant : le test front « par le relais du bureau » (`App.local.test.tsx`)
  frôle sa limite de 5 s sous charge et échoue parfois **aussi sur master** ; vert dans la
  campagne complète.

## Intégration de la v0.52.0 — 2026-10-08

Demande de Timo : récupérer tout le travail des copies de travail qui n'était pas en
production, le fusionner sur `master` et publier. Branche `integration/v0.52.0`, partie de
`eb40553` (v0.51.0 + note du relais).
- **Trouvé** (`git worktree list`, puis `git status` de chacune) : sept copies avec du travail
  **jamais commité**, leurs sessions arrêtées. Chacun a été commité sur sa propre branche,
  puis fusionné : `trusting-mendeleev` (correctif (6) ci-dessous), `gifted-bell` (relais du
  bureau), `lucid-sanderson` (création d'entrée, panneau Drive), `kind-euclid` (multi-onglets,
  Google Docs), `jovial-saha` (dossier partagé d'`App.test`), `pdf-visualization` (lot PDF,
  `CHECK OK` à 846 dans sa session), `worklogs-file-coedition` (liens projet ↔ dossier, sa
  session arrêtée en pleine rédaction de la doc, avant sa recette).
- **Laissé de côté** : `~/worktrees/WorkLogs/silky-bay` (hors des sessions Claude, partie de
  la v0.51.0 : `App.tsx`, `SharedFolder.tsx`, `new-files.ts`), **modifiée une minute avant la
  collecte**, deux processus actifs dedans — un travail en cours, pas un travail oublié.
  `pearl-breeze` : rien à prendre.
- **Conflits tranchés** :
  - lot PDF parti de la v0.47.0 : sa décision §30 devient **§34** (§30 à §33 pris entre-temps) ;
    les appels du partage avaient été factorisés dans `sharedClient()`. La PWA a reçu le partage
    par le relais depuis : une `<iframe>` n'envoie pas son en-tête `Authorization`. Tel quel, le
    lot faisait **planter** l'éditeur d'un PDF sur la PWA (`fail()` au rendu). `sharedPreviewUrl`
    répond `null` sur la PWA, qui garde l'explication et le téléchargement ; test ajouté,
    rouge si un aperçu y est proposé ;
  - test « par le relais du bureau » : gardé dans sa version stabilisée (`gifted-bell`) ; le
    nouveau test du relais (lot des liens) prend les mêmes délais (10 s, test 30 s) ;
  - `02-DEV.md` : les trois puces sur les tests sous charge et les `afterEach` sont gardées.
- **Corrigé à l'intégration** : le renommage et la suppression de dossiers de la v0.51.0
  mettaient à jour la table de la machine `shared_project_folders`, alors que le lien vit
  désormais sur le projet. **Renommer un dossier relié cassait le lien ; le supprimer laissait
  un lien mort.** `followDir` (`shared-links.ts`) et `SharedFolder` font suivre les projets —
  côté front, car sur la PWA les projets ne sont pas dans la base du relais. Tests :
  `shared-links.test.ts` (+2), `App.test.tsx` (+1, rouge avant le correctif).
- **Recette** : `./scripts/check.sh` vert sur la branche d'intégration (`CHECK OK`) : types,
  **256 API**, **535 front** (dont le « expected fail » voulu de `setup.test.tsx`), 48 desktop,
  29 scripts, 8 relais, build, **58 navigateur**, **16 desktop** — **950**.

### À vérifier par Timo

1. Desktop installé en 0.52.0 : ouvrir un PDF du dossier partagé — s'affiche-t-il au centre ?
2. Mettre à jour **tous** les appareils, puis ouvrir la section du partage sur le PC : les
   liens de la table de la machine passent-ils sur les projets, et arrivent-ils sur le
   téléphone par Drive ?
3. **Relais** : il fait tourner le lot des liens **non commité, fusionné à la main** le
   2026-10-08 (`09-RELAIS.md`) — le redéployer depuis `master` (v0.52.0).
4. Renommer sur le TSE, depuis WorkLogs, un dossier relié à un projet : le projet suit-il, sur
   le PC puis sur le téléphone ?

## Correctif du 2026-10-08 (6) — un test fautif n'entraîne plus les suivants

Constat de Timo, sous charge : quand « créer une entrée… » (`App.local.test.tsx`) expire, le
`afterEach` du fichier lève (`flushPendingSaves` : « Le titre de l'entrée est requis. ») et
tous les tests suivants tombent avec des messages trompeurs — 8 échecs pour 1 cause.
- **Mécanisme, lu dans vitest 5.0.2** (`callSuiteHook`) : les `afterEach` d'un niveau sont
  joués en boucle sans `try` ; le premier qui lève saute les autres, et ceux des niveaux
  parents. En ordre « stack », le `afterEach(cleanup)` de `setup.ts`, déclaré avant ceux du
  fichier, passe en dernier : sauté, l'App reste montée (« Found multiple elements… Journal »).
  Seconde cause, indépendante : le brouillon en échec reste dans la file d'`autosave.ts`, et
  chaque `afterEach` suivant le rejoue sur la base du test en cours (« entrée introuvable »).
- **Correctif** : `setup.ts` démonte par `onTestFinished` (joué après les `afterEach`, même
  quand l'un lève) ; les `afterEach` d'`App.test.tsx` et `App.local.test.tsx` mettent
  `discardPendingSaves()` (nouveau, `autosave.ts`), `vi.restoreAllMocks()` et `api.close()`
  dans un `finally`. L'erreur n'est pas avalée : le test fautif reste rouge avec ses messages.
- **Preuve** (harnais temporaires, non commités : un test fautif inséré après « créer une
  entrée… », ces deux tests-là n'étant pas touchés) :
  - titre vidé puis expiration, avec le refus du titre vide d'avant le correctif (3) remis
    pour l'occasion — avant : **8 rouges sur 10**, signature du constat ; après : **1**, le
    fautif, avec « Test timed out in 5000ms. » et « Le titre de l'entrée est requis. » ;
  - sur le code actuel, base remplacée sous un brouillon : avant 8 rouges, après 1 ;
  - même harnais dans `App.test.tsx` : avant, les 136 tests lancés à partir du fautif tombent
    tous (55 s chacun en fin de course, campagne arrêtée) ; après, **1 rouge, 154 verts** ;
  - ablations : sans `discardPendingSaves`, 8 rouges (« entrée introuvable ») ; avec l'ancien
    `setup.ts`, 2 (le suivant hérite de l'écran) — les deux pièces servent ;
  - le constat tel quel (vrai test, cœur 7 et 10 boucles, charge système 10 à 14), en
    alternance : la cascade est apparue 1 fois sur 3 avant (9/9 rouges) ; après, le même
    déclencheur 1 fois sur 3 n'a fait tomber que son test. Les autres échecs de ces passages,
    avant comme après, sont des délais de 5 s dépassés, chacun pour son compte.
- **Tests** : `src/test/setup.test.tsx` (+2 : un `afterEach` qui lève, l'écran suivant est
  vide — rouge avec l'ancien `setup.ts`), `autosave.test.ts` (+1).
- Le déclencheur d'origine (titre vide refusé) a disparu avec le correctif (3), pas le
  mécanisme : tout échec de `flushPendingSaves` faisait tomber le reste du fichier.
- **Recette** : `./scripts/check.sh` vert avant (898) et après (`CHECK OK`) : 230 API,
  **514 front** (dont 1 « expected fail », le `test.fails` voulu de `setup.test.tsx`),
  48 desktop, 29 scripts, 8 relais, 57 navigateur, 15 desktop — **901**. Aucune dépendance.

## Lot du 2026-10-08 (5) — dossiers du partage : créer, renommer, supprimer

Demande de Timo : « pouvoir créer/renommer/supprimer un dossier sur le serveur distant dans
les procédures ». Décision : §25 (« Dossiers : créer, renommer, supprimer »).
- **Serveur** (`shared-service.js`, `shared-io.js`, `shared-routes.js`) :
  `POST /api/shared/dir` (création exclusive) ; `POST /api/shared/dir/rename` (même endroit,
  sans rien remplacer, casse seule par un nom provisoire, les lignes locales suivent) ;
  `GET /api/shared/dir` (bilan : fichiers, sous-dossiers, taille, empreinte — ou le refus
  motivé) ; `DELETE /api/shared/dir?expect=` (suppression de ce contenu-là, chaque fichier
  gardé ici avant de partir, arrêt au premier imprévu). Refusé si un fichier du dossier a un
  brouillon, un envoi en attente ou un conflit ici, ou s'il est ouvert par un collègue.
  Suppression bornée : 300 fichiers, 100 dossiers, 200 Mo, 100 Mo par fichier ; un lien ou un
  dossier caché dedans → depuis Windows.
- **Relais (PWA)** : mêmes routes, rien à régler — mais **recopier `api/` sur la VM** et
  redémarrer `worklogs-relais` pour les avoir sur le téléphone (`09-RELAIS.md`).
- **Front** : « ＋ Nouveau dossier… » à côté de « ＋ Nouveau fichier… » (le dossier créé
  s'ouvre, le fichier suivant y va) ; bouton **⋯** par dossier → **Renommer** (dans la ligne,
  nom sélectionné, Entrée / Échap) et **Supprimer…** (bilan, puis confirmation chiffrée) ; un
  refus s'affiche sous le dossier. Le fichier ouvert au centre suit un renommage et se referme
  si son dossier est supprimé (`App.tsx`). Pas ✎ : c'est déjà la pastille « brouillon ».
- **Corrigé en route** : un dossier nommé comme un temporaire de Word (`20241231`, huit
  chiffres) restait caché de l'arbre et de la recherche (`isTechnicalDirName`).
- **Trouvé en route** : Playwright compare les noms accessibles par sous-chaîne, sans casse —
  « Actions du dossier 00. PROCEDURE » répondait aussi à `Dossier 00. PROCEDURE` et cassait le
  parcours « nouveau classeur Excel ». Libellés retenus : « Renommer ou supprimer X »,
  « Renommer X », « Supprimer X du partage » (comme pour un fichier).
- **Tests** : `api/test/shared-dirs.test.js` (18 : créer, renommer, bilan, suppression,
  imprévus en route par un worker instrumenté, refus, bornes), `relay.test.js` (+1),
  `new-files.test.ts` (+1), `App.test.tsx` (+5 gestes), `e2e/shared-folder.spec.ts` (+1 :
  créer, y créer un fichier, renommer l'éditeur ouvert, supprimer). Par mutation : 12
  garde-fous du serveur et 3 comportements du front retirés un à un → leur test échoue.
- **Vu dans un vrai navigateur** (Chromium, 1440 et 412 px) : arbre avec ⋯, actions ouvertes,
  renommage sur deux lignes dans la colonne étroite, formulaire « Nouveau dossier » ; aucun
  débordement.
- **Recette** : avant le lot, `master` (v0.49.0) à `CHECK OK` (860). Après fusion de `master`
  (v0.50.0, vues rapides des tâches, correctif de fermeture) : types, **249 API**, **516/517
  front**, 48 desktop, 29 scripts, 8 relais, build, **58 navigateur**, 15 parcours desktop —
  **924**. Seul rouge : « par le relais du bureau » (`App.local.test.tsx`, délai de 5 s), déjà
  instable sur `master` (recette de la v0.50.0) ; vert seul. **CI GitHub de la branche verte,
  4 jobs sur 4** (run 37776724308 : tests et paquets, installation Mint 22, Fedora 43 et 44).
  Pendant la mise au point, deux ou trois autres sessions en campagne (charge 14 à 20 sur
  8 cœurs) faisaient dépasser leurs délais à 3 à 16 tests lourds, tous verts seuls ; à charge
  égale, les tests du dossier partagé prennent 74 s sur `master` (32) et 79 s sur la branche
  (37) : rien de ralenti.

### À vérifier par Timo

1. Sur le TSE : créer un dossier depuis WorkLogs, le renommer, le supprimer — les collègues
   le voient-ils dans l'Explorateur ? Le dossier créé hérite-t-il des droits NTFS du parent ?
2. Renommer (ou supprimer) un dossier dont un fichier est ouvert dans Word chez un collègue :
   WorkLogs le dit-il avec son nom ? Windows refuse-t-il bien de son côté ?
3. Changer seulement la casse d'un dossier (`procedure` → `Procedure`) par GVFS : le nom
   change-t-il côté Windows ?
4. Supprimer par le VPN un dossier de quelques fichiers : durée acceptable ?
5. Relais : **mis à jour le 2026-10-08** (v0.51.0 + travail en cours de `worklogs-file-coedition`,
   détail dans `09-RELAIS.md`) — essayer depuis le téléphone.

## Lot du 2026-10-08 (4) — vues rapides des tâches

Demande de Timo : « visualiser et accéder rapidement aux tâches marquées comme en cours /
en retard, etc. » Décision : §33.
- **Constaté avant de coder** : la colonne empile À faire, En cours, Terminé — les tâches en
  cours sont sous toute la liste À faire, les retards dispersés dans deux colonnes, et le
  compteur « en retard » de l'en-tête (masqué sous 1 560 px) ne menait nulle part.
- **Colonne Tâches** (`TaskBoard.tsx`) : sous « Nouvelle tâche… », une rangée de pastilles
  « Filtrer les tâches » — Toutes, En retard, Aujourd'hui, En cours, Épinglées, ▲ Haute, avec
  leur compteur ; à zéro, une pastille ne s'affiche pas (sauf la vue active). Un clic filtre
  les colonnes (statut et ordre gardés, colonnes vides de la vue masquées), recliquer ou
  « Toutes » le lève, ajouter une tâche aussi. Glisser-déposer dans une vue : la position est
  celle de la colonne entière. Définition des vues : `TASK_VIEWS` (`lib.ts`).
- **En-tête** (`App.tsx`) : « N en cours » (nouveau) et « N en retard » deviennent des
  boutons ; ils ouvrent le panneau Tâches (et les tâches à côté d'un document Google) sur la
  vue, et lèvent projet et recherche s'ils cachent une partie du compte annoncé.
- La vue vit dans `App` (`taskView`), **non retenue** au redémarrage. Aucune route, aucune
  dépendance, rien côté API ni PWA (le filtre est calculé sur l'état déjà chargé).
- **Tests** : `App.test.tsx` +6 (« vues rapides » : compteurs et filtres des cinq vues,
  pas de rangée sans rien à surveiller, vue vidée, ajout qui lève la vue, position au dépôt,
  compteurs de l'en-tête avec et sans levée du projet). Trois mutations vérifiées : position
  du dépôt, levée du projet, levée de la vue à l'ajout — chacune fait échouer son test.
  Un test existant ajusté : « change la priorité… » cherche « Haute » **sur la carte**
  (`.card .priority`), la pastille ▲ Haute portant le même mot.
- **Test instable trouvé en route, hors lot, non corrigé** : le parcours PWA « par le relais
  du bureau » (`App.local.test.tsx`) a échoué dans la recette *de référence*, avant tout
  changement (délai de 5 s dépassé), alors que deux autres copies de travail lançaient leurs
  propres tests (charge 9 à 12 sur 8 cœurs). Seul, code d'origine : 4,1 à 7,9 s sur cinq
  passages, même plage avec ce lot. Porter le délai à 20 s le fait échouer un cran plus loin
  (`findByRole('button', { name: 'Dossier 2. TSE' })`, 1 s par défaut) : à traiter à part.
- **Recette** (machine partagée avec deux autres sessions qui testaient en boucle) :
  référence sur 0.49.0 — 230 API, 474/475 front (le relais), 48 desktop, 29 scripts,
  8 relais, 55 navigateur, 15 desktop. Avec le lot — types, 230 API, 48 desktop,
  29 scripts, 8 relais, build, **55 navigateur, 15 desktop** verts ; front **480/481**,
  le seul échec étant ce même parcours du relais (délai de 5 s). Les 142 tests de
  `App.test.tsx`, dont les 6 nouveaux, passent dans chaque campagne complète.
  Pas de `CHECK OK` local d'un seul tenant (charge jusqu'à 15) ; la preuve est la **CI
  GitHub**, verte sur la branche fusionnée avec la v0.50.0 (`2612df0` : 4 jobs sur 4,
  `CHECK OK`, 510 front, 57 navigateur), puis sur la resynchronisation finale avec `master`.
- **Vu dans un vrai navigateur** (copie jetable servie par `api/src/server.js`, 13 tâches) :
  à 1 600 px, six pastilles sur deux rangées dans la colonne de 282 px (trois rangées avant
  resserrage), vue En retard = 2 À faire + 1 En cours ; Tâches replié + projet Atelier, clic
  « 4 en cours » → panneau rouvert, « Tout », 4 tâches. À 412 px : deux rangées, pas de
  débordement horizontal.

### À vérifier par Timo

1. Les cinq vues sont-elles les bonnes ? « Cette semaine » (échéance sous 7 jours) a été
   écartée faute de demande — une ligne dans `TASK_VIEWS` si besoin.
2. Le clic sur un compteur de l'en-tête qui **lève le filtre projet** quand il cache des
   tâches : est-ce le bon réflexe, ou préfères-tu garder le projet et ne voir que les siennes ?

## Lot du 2026-10-08 (2) — procédure tirée d'une entrée ou d'une tâche, par l'IA

Demande de Timo : « créer avec l'IA (Gemini) une procédure à partir d'une entrée/tâches ».
Décision : §31.
- **Note** (Markdown ou document riche du journal) : **✨ Créer une procédure** dans la rangée
  d'actions (`EntryEditor.tsx`). Absent d'une procédure (elle a « Suggérer une procédure ») et
  d'un document Google (§23 : son contenu ne part pas à l'IA).
- **Carte de tâche** : **✨ Procédure** au pied (`TaskBoard.tsx`, nom accessible « Créer une
  procédure avec l'IA »). Lit les 5 documents liés les plus récents (`api.entry`) ; un
  document Google n'y donne que son titre, sans même être relu.
- **IA** (`ai-suggest.ts`) : `buildDraftProcedurePrompt`, `parseDraftedProcedure`,
  `draftProcedure` — même transport et même chaîne de secours Gemini que le reste, consigne
  concise commune à toutes les procédures (§30, 10 étapes d'une ligne au plus). Le `# …` de
  tête devient le titre proposé ; plafond commun de 12 000 caractères, coupe signalée.
- **Relecture** (`ProcedureDraft.tsx`, formulaire « Procédure rédigée ») : titre modifiable,
  aperçu, **Créer la procédure** / **Rafraîchir** / **Ignorer** (grisés pendant une rédaction,
  sinon la réponse en vol rouvrait le panneau). Création par `api.createEntry`
  (`kind: 'procedure'`, `markdownToRich`) : ni route ni dépendance, desktop comme PWA.
- **Ouverture** (`openCreatedProcedure`, `App.tsx`) : au centre, en lecture. Une recherche en
  cours est effacée et l'état relu **une seule fois** : relire aussi avec l'ancienne recherche
  pouvait répondre d'abord et refermer la procédure (test dédié, vérifié par mutation).
- **Jamais liée à sa source** : terminer une tâche archive ses documents liés, la procédure
  aurait quitté sa colonne au moment même où on l'écrit (test : tâche terminée → procédure
  `archived = 0`, aucun `task_entries`).
- **Styles** : `.procedure-draft`. Vu en capture : dans une carte, `.column ul` (la liste des
  cartes) ôtait puces et marges aux listes de l'aperçu — rétablies pour l'aperçu seul.
- **Tests** : `ai-suggest.test.ts` (+6 : consigne entrée et tâche, Google non transmis, coupe
  qui garde les lignes, titre, appel, garde-fous sans appel réseau), `App.test.tsx` (+5 : note →
  procédure relue, titre corrigé, ouverte en lecture ; tâche terminée → ni liée ni archivée ;
  document riche, Rafraîchir, Ignorer ; recherche effacée ; ni procédure ni document Google,
  sans clé rien ne part), `e2e/procedures.spec.ts` (+1 : note écrite, procédure relue, créée,
  rouverte après rechargement, note intacte). Sept garde-fous retirés un à un : chacun fait
  échouer un test.
- **Vu dans un vrai navigateur** (Chromium, 1440 et 412 px) : panneau dans l'éditeur et dans
  une carte, actions qui passent à la ligne, aucun débordement horizontal.
- **Recette** : `./scripts/check.sh` vert (`CHECK OK`) : 230 API, **488 front**, 48 desktop,
  29 scripts, 8 relais, **56 navigateur**, 15 desktop — **874**. Un premier passage, sous forte
  charge (≈ 20 sur 8 cœurs : d'autres copies de travail en campagne), avait vu 8 tests front du
  partage et de la PWA dépasser leur délai ; relancés seuls, verts, puis tout vert au second
  passage. Même effet sur `master` avant le lot (2 dépassements, verts relancés seuls).

### À vérifier par Timo

1. Avec ta clé Gemini, sur une vraie note de travail : la procédure proposée est-elle utile
   (titre, étapes, « à préciser ») ? Les tests simulent la réponse du modèle.
2. Sur une tâche terminée et ses notes : idem, et la procédure reste-t-elle dans la colonne
   Procédures ensuite ?
3. Faut-il une ligne « Tirée de … » dans la procédure (sans lien) ? Pas fait, non demandé.
4. Constaté, non traité (antérieur au lot) : l'en-tête collant « À faire » de la colonne des
   tâches n'a pas de fond ; une carte haute (créateur d'entrée liée, procédure rédigée) passe
   dessous en défilant et les textes se chevauchent.
5. Même réserve que le lot du partage ci-dessous (point 3) : avec la clé **gratuite**, ce qui
   part à Gemini peut servir à Google — les notes du journal et des tâches sont concernées aussi.

## Lot du 2026-10-08 — IA dans les procédures du partage, procédures concises

Demande de Timo : « pouvoir utiliser les fonctions de mise en page et de suggestions dans les
procédures, afin qu'il suggère automatiquement des procédures concises et basées sur le titre et
le contenu de ce qui a déjà été écrit ». Décision : §30.
- **Constaté avant de coder** (base desktop lue en lecture seule, structure seulement, aucun
  texte affiché) : les procédures travaillées ces jours-ci sont des **`.docx` du partage**
  (9 suivis, 20 dans l'arbre, contre 5 `.md` et 3 `.txt`), souvent avec captures, tableaux et
  sommaire ; les 6 procédures du journal datent du 5/10. Les boutons IA n'existaient que pour
  ces dernières (§23) ; §25 laissait l'IA du partage « à redemander ».
- **Consigne concise** (`buildProcedurePrompt`, `ai-suggest.ts`, aussi pour les procédures du
  journal) : objectif en une phrase, prérequis et vérification seulement s'ils sont réels,
  étapes d'une ligne commençant par un verbe, **10 au plus** (15 avant), rien de générique,
  existant gardé (commandes et valeurs à l'identique), « à préciser » plutôt qu'inventer.
  Variantes par format (`AiTextFormat` : Markdown, texte brut, Word) et dossier en contexte.
- **Partage** (`SharedFileEditor.tsx`) : rangée « ✨ Suggérer une procédure · ✨ Mettre en page »
  pour `.docx`, `.md`, `.txt` ; proposition relue (« Procédure proposée » / « Mise en page
  proposée »), **Appliquer** = une frappe (brouillon local, verrou), jamais un envoi ; refusée
  si le fichier a changé ou a été rechargé pendant l'appel ; inactive en lecture seule. Contrat
  `FileEditorHandle.ai` (`file-formats.ts`) tenu par `TextFileEditor` (titre `# …` d'un `.md`
  gardé en tête) et `DocxFileEditor` (application par `setContent` : ↶ l'annule).
- **Word ⇄ Markdown** (`docx-markdown.ts`, nouveau) : objets en marqueurs `[[objet N : …]]`,
  réponse qui en perd un refusée ; texte gardé → paragraphe d'origine ; paragraphes neufs aux
  styles du document, modèle `basedOn` ; numérotation écrite ou gras quand le document n'a pas
  la liste ou le titre voulu. Écrivain (`docx.ts`) : `numPr` posé/retiré quand un paragraphe
  entre dans une liste, en sort ou en change ; `basedOn` respecté (`docx-extensions.ts`).
- **Trouvé en route** : sur téléphone (412 px), le cadre de relecture IA débordait de l'écran —
  « Appliquer la procédure · Rafraîchir · Ignorer » ne passait pas à la ligne et élargissait la
  grille (mesuré : 382 px dans une colonne de 326). Corrigé dans `styles.css`, pour le partage
  comme pour les procédures du journal (même cadre).
- **Tests** : `docx-markdown.test.ts` (10, nouveau : Markdown envoyé, titre gardé, texte
  inchangé = XML d'origine à l'octet près, styles et listes du document, marqueurs en gras ou
  échappés, numérotation continuée après une image, objet perdu refusé, liens et commandes,
  modèle « Nouveau fichier » sans liste, aperçu), `docx.test.ts` (+1 : `numPr`, `basedOn`),
  `ai-suggest.test.ts` (consigne concise réécrite, +1 : formats et dossier), `App.test.tsx`
  (+4 : `.md` suggéré puis envoyé, `.docx` mis en page — objet perdu refusé, puis seuls les
  paragraphes changés réécrits —, verrou/tableur/texte brut/frappe pendant la relecture, sans
  clé), `e2e/shared-folder.spec.ts` (+1 : `.docx` suggéré depuis son titre, Ctrl+S, relu :
  étapes 2 et 3 numérotées par-dessus l'image). Chaque garde-fou retiré fait échouer un test
  (mutation : comparaison avant application, lecture seule, objet perdu, `basedOn`, `numPr`,
  titre du `.md`, paragraphe gardé à l'identique).
- **Vu dans un vrai navigateur** (Chromium, 1440 et 412 px) : boutons, proposition, document
  appliqué en brouillon ; aucun débordement horizontal.
- **Recette** (machine partagée avec deux autres sessions, charge 9 à 22) : **230 API, 491 front,
  48 desktop, 29 scripts, 8 relais, build, 56 navigateur, 15 parcours desktop : 877**, tous verts —
  mais pas d'un seul `check.sh` : la campagne complète s'arrête aux tests front sur un délai
  dépassé (5 s) de « par le relais du bureau » (`App.local.test.tsx`), déjà en échec dans la
  recette de référence **avant** ce lot (avec « choisir une entrée referme le fichier partagé »).
  Verts : isolément, et toute la suite front à deux workers (491/491) ; les étapes suivantes de
  `check.sh` lancées à la main (desktop, scripts, relais, build, Playwright, Electron sous Xvfb +
  metacity). Rebasé sur v0.49.1 (correctif « Nouvelle entrée ») : typage, **493 front** (deux
  workers) et **56 navigateur** verts — **879** avec le reste. **À relancer machine calme** pour le
  `CHECK OK` d'un seul tenant.

### À vérifier par Timo

1. Sur un vrai `.docx` du TSE (une copie d'abord) : « ✨ Mettre en page », Appliquer, Enregistrer
   sur le partage, puis **ouvrir dans Word** — aucune réparation proposée ? images, sommaire,
   tableaux à leur place ? numérotation des étapes correcte ?
2. « ✨ Suggérer une procédure » sur un document neuf (« ＋ Nouveau fichier… » › Word, titré de
   son nom) : la proposition est-elle assez courte ? Les étapes y sont écrites « 1. », « 2. »
   (le modèle WorkLogs n'a pas de liste Word) : faut-il de vraies listes numérotées (§30,
   « Rouvrir si ») ?
3. Ces procédures sont celles de l'entreprise : pour l'offre **gratuite** de l'API Gemini, les
   conditions de Google prévoient qu'il puisse se servir des textes envoyés pour améliorer ses
   produits (relecture humaine comprise) — à relire dans leurs conditions actuelles. À trancher :
   clé payante, autre fournisseur, ou s'en tenir aux documents sans données sensibles.

## Lot du 2026-10-07 — supprimer les fichiers du partage

Demande de Timo : « pouvoir supprimer les fichiers procédures du serveur distant ».
Décision : §25 (« Supprimer un fichier du partage »).
- **Serveur** : `DELETE /api/shared/file?path=` (`shared-routes.js`, réservé à cet
  ordinateur comme les autres routes du partage) + `remove()` dans
  `shared-service.js` + `deleteGuarded` dans le worker (`shared-io.js`). La suppression
  est gardée sur la dernière version vue : fichier changé depuis → `409 SHARED_STALE`
  sans rien supprimer (la version du collègue est gardée, rouvrir puis supprimer
  marche) ; brouillon, envoi en attente ou conflit → `409` avec le message qui dit
  quoi régler d'abord ; fichier ouvert ailleurs → `409` avec son nom ; dossiers
  refusés (`400`). La ligne locale est oubliée, l'historique reste.
- **Front** : `api.deleteShared` (`lib.ts`, repli PWA explicite dans `localApi.ts`) ;
  ✕ `Supprimer <nom> du partage` dans l'arbre (`SharedFolder.tsx`, rechargé après)
  et « Supprimer du partage » dans l'éditeur (`SharedFileEditor.tsx`, referme le
  fichier), tous deux avec `confirm`. Styles : `.shared-file-row`, `.shared-file-delete`.
- **Tests** : `api/test/shared-delete.test.js` (7 : suppression ouverte ou non,
  introuvable, chemin/dossier, brouillon, verrou, version changée), `App.test.tsx`
  (+4 gestes : éditeur, arbre, annulation, brouillon refusé), `e2e/shared-folder.spec.ts`
  (+1 : suppression depuis l'arbre, fichier parti, arbre à jour).
- **Docs** : `01-ARCHITECTURE.md` (route), `03-UTILISATION.md` (geste + garanties),
  `05-DECISIONS.md` §25.
- **Validation** : `./scripts/check.sh` vert (`CHECK OK`) : 226 API, **473 front**,
  54 navigateur (dont la suppression), 15 parcours desktop.

### À vérifier par Timo

1. Dans l'application desktop, dossier partagé : ✕ sur un fichier de procédure —
   confirmation, fichier parti du TSE pour les collègues, arbre à jour ?
2. Même chose depuis l'éditeur ouvert (« Supprimer du partage ») : l'éditeur se
   referme-t-il, sans laisser de brouillon derrière ?
3. Un fichier modifié par un collègue juste avant : la suppression est-elle refusée
   (« a changé sur le partage »), et rouvrir puis supprimer marche-t-il ?
## Lot du 2026-10-07 — PDF du dossier partagé

Demande de Timo : « visualiser les PDF directement dans WorkLogs dans l'app desktop, comme
dans la PWA sur mobile ». Décision : §34.
- **Constaté avant de coder** : un PDF **joint à une entrée** s'affiche déjà en desktop
  (bouton « 👁 Aperçu », visionneuse d'Electron), dans le paquet 0.47.0 installé comme en dev.
  Le seul endroit où un PDF ne se lisait pas dans WorkLogs : le **dossier partagé** (« WorkLogs
  ne modifie pas les fichiers .pdf », « Ouvrir avec… » seulement).
- **Maintenant** : un PDF du partage s'ouvre au centre, dans la visionneuse intégrée, en
  lecture seule ; « Ouvrir avec… » reste. Route `GET /api/shared/preview?hash=&name=` (PDF
  seulement, vérifié sur les octets, `415` sinon), aucune CSP assouplie, aucune dépendance.
- Tests : API (`shared.test.js`, en-têtes, nom, refus du non-PDF), front (`App.test.tsx`,
  PDF au centre, faux PDF, autre format inchangé ; `file-preview.test.ts`), desktop e2e
  (la visionneuse de Chromium prend le relais, aucun téléchargement).

## Lot du 2026-10-06 (3) — procédures en lecture, blocs de code

Demande de Timo : « pouvoir ajouter des blocs de code dans mes entrées/procédures ; les
procédures doivent aussi avoir le mode édition et lecture comme les entrées normales ».
Décision : §29.
- **Constaté avant de coder** (copie jetable de l'app, Chromium) : trois commandes collées
  dans une procédure puis `{ }` donnaient **trois blocs** (le collage fait un paragraphe par
  ligne) ; une entrée Markdown n'avait aucun bouton ; une procédure riche restait toujours
  en saisie, et « Modifier » dans la colonne n'y changeait rien de visible.
- **Procédures riches locales : Lire / Écrire.** Titre cliqué → Lire (même éditeur Tiptap
  non modifiable : ni barre, ni compteur, `aria-readonly`, liens cliquables) ; « Modifier »
  ou procédure neuve → Écrire. Documents Google et documents riches du journal inchangés
  (`hasModes`, `EntryEditor.tsx` ; `readOnly`, `RichEditor.tsx`).
- **`{ }` riche sur plusieurs lignes → un seul bloc** (`rich-code.ts`), une annulation.
- **`{ }` en mode Écrire d'une entrée Markdown** (`insertCodeFence`, `markdown.ts`) :
  clôtures autour des lignes entières, plus longues qu'un ```` ``` ```` déjà présent, curseur
  rendu au textarea. Le symbole seul : en toutes lettres, « Supprimer » passait à la ligne.
- **Tests** : `markdown.test.ts` (+4), `rich-code.test.ts` (3, nouveau), `App.test.tsx` (+2 :
  bouton Markdown ; procédure en lecture, Écrire, Modifier, document riche sans modes ;
  assertions ajoutées à « crée une procédure riche » et « procédure liée à Google »),
  `e2e/procedures.spec.ts` (+1 : lignes collées en un bloc, Lire, réouverture, Modifier).
  Un test adapté : « procédure riche modifiée avant d'appliquer » passe en Écrire avant la
  barre d'outils (la procédure s'ouvre désormais en lecture). Les nouveaux tests échouent
  si l'on retire la fonctionnalité (vérifié par mutation).
- **Vu dans un vrai navigateur** (Chromium, 1440 et 412 px) : bloc unique, mode Lire sans
  cadre de saisie, lien ouvert d'un clic en Lire et pas en Écrire, page sans débordement.
- **Recette** : `./scripts/check.sh` vert (`CHECK OK`), en conditions CI (Xvfb, sans
  `DISPLAY`/`XDG_CURRENT_DESKTOP`/`DESKTOP_SESSION`/`GDMSESSION`) : 213 API, **450 front**,
  47 desktop unitaires, 28 scripts, 8 relais, **50 navigateur**, 14 parcours desktop
  (+1 ignoré : « fenêtre maximisée », pas de gestionnaire de fenêtres sous Xvfb).
  Même recette sur `master` avant le lot : 441 front, 49 navigateur, le reste identique.
  **Après fusion de `master` (v0.47.0)** : `CHECK OK`, 219 API, **469 front**, 48 desktop,
  29 scripts, 8 relais, **53 navigateur**, 15 parcours desktop (Xvfb + metacity) : **841**.

### À vérifier par Timo

1. Dans l'application desktop : ouvrir une procédure depuis la colonne (lecture), puis
   **Modifier** ; coller un script, le sélectionner, `{ }` ; Lire, et copier une commande.
2. Les documents riches du journal (« Nouveau document ») doivent-ils aussi s'ouvrir en
   lecture ? Pas fait, faute de demande (§29, « Rouvrir si »).
3. Un bouton « Copier » sur les blocs de code en lecture serait-il utile ? Écarté pour
   l'instant (non demandé).

## Lot du 2026-10-07 (2) — les liens projet ↔ dossier du TSE suivent par Drive — v0.52.0

Demande de Timo (le relais marche sur le téléphone) : retrouver partout les liens entre ses
projets et les dossiers du TSE. Ils deviennent un champ du projet, `projects.shared_dir`,
synchronisé par Drive ; ils portent l'adresse complète du dossier, traduite par chaque
appareil sous sa racine (`web/src/shared-links.ts`, `api/src/shared-address.js`). Décision : §29,
paragraphe « publié en v0.52.0 ». Code écrit le 07/10, déjà déployé sur la VM du relais le 08/10.
- **Vérifié avec ses vraies valeurs** : les 4 liens de son PC (OVH/DNS/VPN → `11. VPS OVH`,
  Infra et Téléphonie → `1. TELEPHONIE`, Supervision → `14. SUPERVISION`, Chat → `15. CHAT`)
  retombent sur les bons dossiers sous la racine du relais ; le relais déduit son adresse du
  montage CIFS réel (`\\172.16.1.20\D\Global\…\00. PROCEDURE`). Ils seront repris sur les projets
  au premier affichage de la section après la mise à jour du desktop, puis partiront par Drive.
- **Trouvé en route** : le relais réécrivait à chaque démarrage le nom des verrous changé depuis
  le téléphone ; corrigé (déployé sur la VM).
- **Tests** : `api/test/shared-links.test.js` (6), `web/src/shared-links.test.ts` (4),
  `App.test.tsx` (+3), `App.local.test.tsx` (+1, relier depuis le téléphone) ; `relay.test.js`
  (nom des verrous après redémarrage) et `shared.test.js` (la sauvegarde n'emporte que
  `shared_dir`) complétés. Recette : celle de l'intégration de la v0.52.0.

## Lot du 2026-10-07 — le dossier partagé sur la PWA, par un relais — v0.48.0

Demande de Timo : les procédures du TSE sur la PWA du téléphone (lire, modifier, créer). Choix
de Timo (§29) : un relais sur **sa VM 172.16.1.203**, joint par **Tailscale** (le téléphone
`pixel-9a` y est déjà ; la VM pas encore), montage CIFS du seul dossier `00. PROCEDURE` avec
son compte `SRVMURGAT\TimothéeG`.
- `api/src/relay.js` : mêmes routes et même `shared-service` que le desktop ; code d'accès
  (`Bearer`, temps constant), CORS limité à la PWA, préliminaire « réseau privé » ; écoute en
  local, exposé par `tailscale serve`. Fichiers de déploiement : `relay/` ; mode d'emploi :
  `docs/09-RELAIS.md`.
- PWA : `sharedClient(base, auth)` (`web/src/lib.ts`), le desktop en est le cas `base = ''` ;
  Paramètres › « Dossier partagé du TSE » (adresse + code, vérifiés à l'enregistrement) ;
  relais injoignable → la section le dit.
- **Vu dans un vrai navigateur** (Chromium, Pixel 7) : PWA construite (`VITE_PWA=1`) servie
  d'une adresse, relais d'une autre (CORS appliqué) : réglage, ouverture, modification, envoi —
  aucun blocage CORS, fichier écrit. Titre d'un fichier qui se coupait en trois sur téléphone :
  corrigé (l'en-tête passe à la ligne).
- **Tests** : 223 API (+4 relais), 471 front (+2 dans `App.local.test.tsx` : la PWA par un vrai relais, l'adresse du relais), 48 desktop,
  29 scripts, 8 relais Google, 53 navigateur, 15 desktop : **847**. Sous une charge système de 13
  (autre session en parallèle), 5 tests front ont dépassé leurs délais ; tous verts isolément puis
  en campagne complète une fois la machine calme.
- **Installé sur la VM le 2026-10-07** (clé SSH de ce poste sur le compte root ; mot de passe du
  partage saisi par Timo ; VM ajoutée à Tailscale par Timo) : relais
  `https://worklogs-relais.tail614cd0.ts.net:8443`, vérifié depuis le réseau Tailscale (détail :
  `docs/09-RELAIS.md` « Installation réelle »). Reste : régler le téléphone et l'essayer.

## Lot du 2026-10-06 (2) — créer des fichiers dans le partage — v0.47.0

Demande de Timo : pas de conventions à contrôler, mais **créer des fichiers** (docx, xlsx, md…)
dans le dossier. « ＋ Nouveau fichier… » dans la section : type, nom, dossier (racine ou dossier
déplié). Modèles `web/src/new-files.ts` (zip neuf `createZip`), route `POST /api/shared/create`
(création exclusive, noms Windows vérifiés). Décision : §25, « Lot 5 ».
- **Trouvé en route** : plusieurs lignes neuves dans une feuille vide (`<sheetData/>`) →
  XML invalide, bloqué par le garde-fou ; corrigé (un seul bloc), test de régression.
- **Vérifié** : modèles relus et réécrits par nos éditeurs ; LibreOffice ouvre le `.docx`
  (titre en `h1`) et le `.xlsx` (valeurs, formule calculée) ; parcours Playwright : nouveau
  classeur dans un dossier, rempli au clavier, Ctrl+S. **À vérifier sur le TSE** : ouvrir dans
  Word et Excel un fichier créé par WorkLogs — aucune réparation proposée ?
- **Tests** : 219 API (+1 : création), **460 front** (+7 : `new-files.test.ts`, feuille vide
  dans `xlsx.test.ts`, 2 gestes dans `App.test.tsx`), 48 desktop, 29 scripts, 8 relais,
  **52 navigateur** (+1 : nouveau classeur, Ctrl+S), 15 desktop : **831**. Le test « démarrage
  d'un worker » fait trois essais à 30 ms (l'ancien code échoue aux trois) : un seul essai à
  20 ms a échoué une fois sous forte charge (charge système 10, autre session en parallèle).

## Lot du 2026-10-06 — dossier partagé, lot 5 : fusionner, chercher, l'arbre hors ligne — v0.46.0

Décision : §25, « Lot 5 ». Front : `shared-merge.ts` (fusion à trois voies : à la ligne pour le
texte et les CSV, à la cellule pour Excel), bouton « Fusionner » dans le bandeau de conflit,
champ « Chercher dans le partage », arbre hors ligne. API : `POST /api/shared/merge`,
`GET /api/shared/search`, table de la machine `shared_dirs` (dernières listes vues).
- **Trouvé en route** :
  - `shared-io` comptait le **démarrage d'un worker** dans le délai d'un appel : sous charge,
    une sonde pouvait déclarer le partage « Injoignable » à tort (test du disjoncteur rouge
    deux fois sur une machine chargée). Le délai part maintenant quand le worker tourne
    (démarrage borné à part, 10 s). Test : délai de 20 ms sur un worker neuf → réussi
    (l'ancien code répondait `SHARED_OFFLINE`).
  - Parcours desktop sur l'écran réel : une touche de Timo est arrivée dans le champ testé
    (« Timoe »). `check.sh` lance désormais Electron dans Xvfb avec metacity quand ils sont là.
  - Un parcours web réutilisait `consignes.md`, où un parcours précédent garde exprès un
    brouillon : la fusion refusait, à raison. Nom propre au parcours.
- **Tests** : 217 API (+4 : fusion, recherche, arbre hors ligne, démarrage d'un worker), **449
  front** (+11 : `shared-merge.test.ts`, 4 gestes dans `App.test.tsx`), 47 desktop, 25 scripts,
  8 relais, **51 navigateur** (+2 : « Fusionner », chercher puis ouvrir), 14 desktop : **811**.
- **Vu dans un vrai navigateur** : résultats de recherche (nom, puis chemin coupé par le
  début), bandeau de conflit avec « Fusionner » et ce qui sera réuni.

- **Correctif avant publication** (signalé par Timo) : « Fichier introuvable » en sélectionnant
  le projet work-logs, relié à `Global` sous l'ancienne racine `D` alors que la racine est
  devenue `00. PROCEDURE`. Les liens suivent désormais la racine (ou tombent), le message dit
  le dossier en cause ; l'adresse et le compte sont déduits d'un dossier GVFS choisi au
  dialogue et préremplis. Sur son poste, le lien `Global` reste à délier une fois (« Délier
  work-logs de son dossier ») : il date d'avant le correctif.

### À vérifier par Timo (lot 5)

1. Chercher `procedure` dans le partage : le dossier « 00. PROCEDURE » sort-il, et vite ?
2. Un CSV ou un classeur modifié en même temps par un collègue sur d'autres lignes/cellules :
   « Fusionner » propose-t-il de réunir, et le fichier réuni s'ouvre-t-il bien dans Excel ?
3. VPN coupé : l'arbre reste-t-il parcourable (« Hors ligne — liste vue … ») ?
4. **Procédures ↔ partage** (fin du lot 5 prévu) : quelles conventions contrôler avant envoi
   (nom du fichier, sections obligatoires…) ? Une procédure WorkLogs doit-elle devenir un
   `.docx` dans `00. PROCEDURE` ?

## Lot du 2026-10-05 (5) — dossier partagé, lot 4 : classeurs Excel (.xlsx) — v0.45.0

Décision : §27. Éditeur `XlsxFileEditor.tsx` (une feuille à la fois, liste « Feuille ») sur la
grille des CSV (`SheetGrid` : barre de saisie distincte de l'affichage, cellules en lecture
seule motivées, nombres à droite). Cœur `xlsx.ts` (lecture, écriture cellule par cellule,
formules à recalculer), `xlsx-format.ts` (formats d'Excel à la française, saisie),
`xlsx-formula.ts` (grammaire, traduction français ↔ anglais, dépendances). `ooxml.ts` reprend
de `docx.ts` ce que Word et Excel partagent ; `zip.ts` sait retirer une entrée
(`calcChain.xml`). Fixture Excel construite pour les tests : `web/src/test/xlsx-fixture.ts`.
- **Trouvé en route** : LibreOffice 24.2 **ne recalcule pas** un `.xlsx` à l'ouverture (réglage
  par défaut) et ignore `fullCalcOnLoad` : après une modification, il montrait l'ancien total.
  D'où le retrait de la valeur des seules formules qui lisent une cellule modifiée (même
  feuille, autres feuilles, noms définis, formules recopiées) : vérifié par conversion
  LibreOffice, tous les totaux justes, y compris `Résumé!A1 = SUM(Suivi!B2:B3)*(1+Taux)`.
- **Tests** : 212 API, **437 front** (+31 : `xlsx.test.ts`, `xlsx-format.test.ts`,
  `xlsx-formula.test.ts`, suppression d'entrée dans `zip.test.ts`, cellule protégée dans
  `SheetGrid.test.tsx`, 2 gestes dans `App.test.tsx`), 44 desktop, 25 scripts, 8 relais,
  **49 navigateur** (+1 : nombre et formule au clavier puis Ctrl+S), 13 desktop : 788 en tout ;
  avec le correctif de connexion ci-dessous, 45 desktop unitaires et 14 parcours desktop : **790**.
  Pendant `./scripts/check.sh`, le parcours desktop « masquer le document rend le clavier »
  (Google, sans rapport avec ce lot) a échoué une fois sur l'écran réel — focus de fenêtre ;
  relancé : 3/3 seul, puis 13/13 pour toute la suite desktop.
- **Vu dans un vrai navigateur** (Chromium, 1440 et 412 px) : classeur de test ouvert, montants
  `1 234,50 €`, dates, pourcentages, booléens et erreurs à la française, en-tête de tableau et
  formule recopiée grisés, raison affichée sur une cellule fusionnée, formule fautive listée
  sous la grille ; parcours Playwright : `87,5` puis `=SOMME(B2:B3;10)` au clavier, Ctrl+S,
  fichier écrit cellule par cellule. Excel : sur le TSE.

**v0.45.1 — le compte du partage.** `\\SRVMURGAT\Global\MURGAT INGENIERIE\13. SI\00. PROCEDURE`
refusé : les montages GVFS de Timo voient ce que voit l'invité (`D` lisible, `Global` refusé),
le trousseau rejouant `TimotheeG`/`WORKGROUP`. Champ « Compte » (dans l'adresse GVFS, jamais
de mot de passe), refus d'accès dit comme tel (connexion et arbre). §25. **À faire par Timo** :
« Changer de dossier… », adresse ci-dessus, Compte = son identifiant du TSE avec le domaine
`SRVMURGAT` (orthographe exacte), mot de passe dans la fenêtre.
Tests : 1 API, 2 desktop unitaires, 1 front, parcours desktop étendu (compte + reconnexion) :
**794**. `WORKLOGS_E2E_PORT` : une autre session occupait le port 8412 des parcours web.

**Correctif du même lot — se connecter au partage (v0.45.0).** « Connexion à
\\172.16.1.20\D… » restait sans fenêtre puis échouait : `xdg-open` (via `gio open`) refuse
une adresse SMB non montée sans rien afficher. WorkLogs lance maintenant Nemo directement
sur l'adresse : sa fenêtre « Authentification requise » s'ouvre (vue sur la machine de Timo,
avec le vrai code de WorkLogs). Tests : 1 unitaire (`shared-mount.test.mjs`), 1 parcours
desktop (mot de passe à saisir : faux `gio` qui échoue, faux Nemo qui monte). Le serveur
expose les partages `D`, `Global`, `Pisciculture`… (liste anonyme `smbclient -L`).

### À vérifier par Timo (classeurs Excel)

1. Ouvrir un vrai classeur `.xlsx` de l'équipe : valeurs, dates et montants s'affichent-ils
   comme dans Excel ? Quelles cellules sont en lecture seule, et la raison est-elle juste ?
2. Modifier un nombre, un texte, une date, une formule (`=SOMME(…)`) ; envoyer ; ouvrir
   **dans Excel sur le TSE** : aucune réparation proposée ? Totaux recalculés ? Graphiques,
   mises en forme conditionnelles, validations, tableaux intacts ?
3. Même fichier ouvert par « Ouvrir avec… » dans LibreOffice : totaux justes ?
4. Le faire modifier et réenregistrer par un collègue dans Excel, puis le rouvrir dans WorkLogs.
5. M'envoyer (sans données de l'entreprise) un `.xlsx` qui pose problème, s'il y en a.

## Lot du 2026-10-05 (4) — dossier partagé, lot 3 : documents Word (.docx) — v0.44.0

Décision : §26. Éditeur `DocxFileEditor.tsx` ; cœur `docx.ts` (lecture → document Tiptap +
tranches d'origine ; écriture au plus juste), `docx-extensions.ts` (schéma dédié, numéros de
liste, refus de coller un objet conservé), `zip.ts` (extrait de `docx-preview.ts`, qui s'en
sert désormais, + écrivain), `xml-scan.ts`. Fixture Word construite pour les tests :
`web/src/test/docx-fixture.ts` ; la fixture LibreOffice réelle (`procedure.docx`) fait
l'aller-retour à l'identique.
- **Trouvé en route** : `setEditable()` de Tiptap émettait une modification ; l'éditeur
  recréait un brouillon juste après chaque envoi (parcours Playwright instable, 1 fois sur 2).
- **Tests** : `./scripts/check.sh` vert — 212 API, **406 front** (+22 : `docx.test.ts`,
  `zip.test.ts`, 2 gestes dans `App.test.tsx`), 44 desktop, 25 scripts, 8 relais,
  **48 navigateur** (+1 : taper dans un `.docx` puis Ctrl+S), 13 desktop : 756 en tout.
- **Vu dans le navigateur intégré** : document de test type Word ouvert (titre, italique et gras
  d'origine, lien, liste 1./a), image et table des matières conservées, tableau), phrase
  ajoutée + nouveau paragraphe, Ctrl+S ; le fichier écrit garde `w14:paraId`, espacements et
  `rPr` d'origine, et **LibreOffice l'ouvre** (conversion texte : tout y est). Word : sur le TSE.

### À vérifier par Timo (documents Word)

1. Ouvrir une vraie procédure `.docx` de l'équipe : le texte, les titres, les listes et les
   tableaux s'affichent-ils correctement ? Quels objets apparaissent « conservés » ?
2. Modifier une phrase, un titre, une cellule ; envoyer ; ouvrir le fichier **dans Word sur le
   TSE** : aucune réparation proposée ? Mise en forme, numérotation, en-tête, images intacts ?
3. Le faire modifier et réenregistrer par un collègue dans Word, puis le rouvrir dans WorkLogs.
4. M'envoyer (sans données de l'entreprise) un `.docx` qui pose problème, s'il y en a.

## Lot du 2026-10-05 (3) — se connecter au partage par son adresse, lecture GVFS — v0.43.1

Retour de Timo : « je n'arrive pas à ouvrir le dossier partagé par le TSE dans l'app desktop
(Linux Mint) ». Constaté sur sa machine : **aucun partage monté** (ni GVFS, ni CIFS), aucun
dossier enregistré dans WorkLogs — le sélecteur ne choisit qu'un dossier déjà monté.
- **Se connecter** par `\\serveur\partage` (GVFS, comme Nemo ; mot de passe dans la
  fenêtre de Nemo, jamais dans WorkLogs), **Se reconnecter** après redémarrage. Décision : §25.
- **Bug trouvé en route** : sur un montage GVFS, la lecture positionnée échoue (`ESPIPE`) —
  WorkLogs n'aurait lu aucun fichier d'un partage ouvert par Nemo. Lecture et écriture
  séquentielles, repli automatique ; prouvé sur une archive montée par GVFS (le test échoue
  avec l'ancien worker).
- Tests : `desktop/test/shared-mount.test.mjs` (3), `api/test/shared-gvfs.test.js` (1), parcours
  desktop « se connecter par l'adresse, puis se reconnecter ».

**À faire par Timo** : dans WorkLogs (colonne Procédures → Dossier partagé), taper l'adresse
du partage telle qu'utilisée sous Windows, Se connecter, saisir le mot de passe dans la
fenêtre qui s'ouvre si elle s'ouvre. Me dire si le montage réussit et si l'**envoi** d'un
fichier fonctionne (l'écriture par GVFS sur un vrai SMB n'a pas pu être essayée ici).

## Lot du 2026-10-05 (2) — dossier partagé TSE, lot 2 : verrou, projets, historique — v0.43.0

Demandé par Timo : « vas-y pour le lot 2, commit, pousse et bump : je teste sur la prod ».
Décision : §25 (paragraphe « Lot 2 »).

- **Verrou WorkLogs** (`acquireLock`/`releaseLock`/`expireLocks` dans `shared-service.js`,
  opérations `renewLock`/`unlinkIfMarked` du worker) : pris à la première frappe, renouvelé
  chaque minute, rendu à la fermeture, après 10 min sans frappe, par le bail serveur (3 min),
  au démarrage et à l'arrêt. Verrou WorkLogs d'un autre poste « oublié » après 3 min
  d'observation sans renouvellement → « Prendre la main ». LibreOffice ouvert sur cet
  ordinateur bloque aussi ; `describeLock` montre le verrou d'un autre avant le nôtre.
- **Question de sortie** (`web/src/shared-leave.ts`) : Envoyer · Garder le brouillon ici ·
  Annuler, posée par Fermer, une entrée, un autre fichier, une création.
- **« Ouvrir avec… »** sur le vrai fichier (IPC `worklogs:shared-open-with`, `openTarget`),
  `REFUSED` exporté de `open-file.mjs`.
- **Sous-dossier par projet** (routes `/api/shared/projects/:id/folder`), **historique** et
  restauration en brouillon (`/api/shared/versions/:id/restore`), **nom affiché** dans
  Paramètres › Dossier partagé (`SharedSettings.tsx`).
- Fusion de `master` (Dependabot : Electron 44.4.5, vitest 5.0.2, multer 2.4.0…) avant le lot.
- **Tests** : `./scripts/check.sh` vert — **211 API** (+11), **384 front** (+9), 41 desktop
  unitaires, 25 scripts, 8 relais, **47 navigateur** (+2), **12 desktop e2e** (+1) : 728 en tout.
  Deux parcours Google du desktop (« outils dans le canevas… dimensions », « masquer le document
  rend le clavier ») ont chacun échoué une fois dans `check.sh` lancé sur la vraie session (focus
  et tailles du bureau Cinnamon pendant que la machine sert) ; seuls, ensemble ou dans la suite
  desktop complète, ils passent à chaque fois (3 × 12/12). À surveiller avec les deux courses du
  point 0.

### À vérifier par Timo (en plus de la liste du lot 1)

1. Taper dans un fichier : un `.~lock.<nom>#` apparaît-il sur le TSE ? Un collègue qui ouvre
   ce fichier dans **LibreOffice** voit-il « en cours d'utilisation par `<ton nom>` » ?
2. Le même fichier ouvert dans **Word** par un collègue : WorkLogs refuse-t-il la main avec
   son nom ? (Word, lui, ne verra pas ton verrou : c'est attendu.)
3. « Ouvrir avec… » sur un `.docx` du partage : LibreOffice l'ouvre-t-il **en écriture** sur le
   partage, et WorkLogs affiche-t-il ensuite « Ouvert par … dans LibreOffice » ?
4. Fermer WorkLogs pendant qu'on a la main : le `.~lock` disparaît-il du TSE ?

## Lot du 2026-10-05 — dossier partagé TSE, lot 1 : socle + texte (branche `claude/worklogs-file-coedition-bcae02`)

Plan validé par Timo : le dossier du TSE (monté en SMB) devient la référence ; les fichiers
se modifient **des deux côtés, chacun son tour, sans perte**, dans WorkLogs. Décision : §25.

- **Serveur** : `api/src/shared-io.js` (worker borné, disjoncteur), `shared-locks.js` (`~$` de
  Word/Excel, `.~lock#` de LibreOffice/WorkLogs), `shared-service.js` (chemins sûrs, magasin de
  versions, brouillons, envoi gardé sur place, conflits, réessais, rétention),
  `shared-routes.js` (`/api/shared/*`, garde `localOnly`). Tables locales sans clé étrangère.
- **Desktop** : IPC `worklogs:shared-choose-root` / `forget-root` (dialogue natif ; parcours de
  test : `WORKLOGS_CHOOSE_FOLDER`). Web/dev et e2e : `WORKLOGS_SHARED_ROOT`.
- **Front** : section « Dossier partagé » sous les procédures (`SharedFolder.tsx`, ne lit le
  partage que colonne affichée), `SharedFileEditor.tsx` au centre (brouillon local, « Enregistrer
  sur le partage »/`Ctrl+S`, bandeaux lecture seule/attente/hors ligne/conflit et trois choix),
  `TextFileEditor.tsx` (.txt/.md), `CsvFileEditor.tsx` + `SheetGrid.tsx` (.csv/.tsv),
  `text-codec.ts`, `text-file.ts`, `csv-file.ts`, `shared-session.ts`.
- **Trouvés en route** : un worker `unref()` avant ses écouteurs retient le processus ; un worker
  `eval` hérite de `--input-type=module` (d'où `execArgv: []`) ; `fetch` de Node ignore l'en-tête
  `Host` et ne sait pas lire le `Blob` de jsdom (envoi des octets en `Uint8Array`) ; la grille
  doit donner le focus à sa barre **tout de suite**, sinon une frappe rapide perd des caractères
  (vu seulement dans Chromium) ; une requête de plus au démarrage rendait instable
  « supprimer un projet garde ses entrées » (le test clique avant le chargement) — la section
  ne lit plus rien tant que la colonne Procédures est masquée.
- **Vu dans le navigateur intégré** (faux partage, CSV Windows-1252) : saisie, `Ctrl+S`, lecture
  seule, conflit et « garder les deux » conformes ; fichier relu sur disque (Windows-1252, CRLF,
  une seule ligne changée). Corrigés : une **touche morte** (« ^ » puis « e » sur un clavier
  français) ou une méthode de saisie n'ouvrait pas la barre et le caractère se perdait ; un nom
  de fichier long élargissait la colonne et poussait les pastilles hors champ.
- **Tests** : `./scripts/check.sh` vert — **200 tests API** (+36), **375 front** (+35),
  **41 desktop unitaires** (+1), 25 scripts, 8 relais, **45 navigateur** (+3) et **11 desktop
  e2e** (+1) : 705 en tout. Corrigé au passage : une course préexistante de
  `GoogleDrive.test.tsx` (« un conflit Drive… », ~1 échec sur 7, mesuré aussi sur la version
  d'origine) attend maintenant l'état final au lieu de le lire à l'instant de l'erreur.

### À vérifier par Timo sur le vrai TSE (rien de cela ne se voit depuis un conteneur)

1. Monter le partage (Fichiers → Autres emplacements, ou CIFS) ; noter le chemin et si c'est
   GVFS (`/run/user/…/gvfs/…`) ou CIFS. Choisir ce dossier dans WorkLogs (Procédures →
   Dossier partagé → Choisir le dossier…).
2. Un collègue ouvre un `.csv` dans Excel : WorkLogs affiche-t-il son nom ? L'envoi passe-t-il
   en attente, puis part-il quand Excel est fermé ? Noter le message exact.
3. Même chose avec un `.docx` ouvert dans Word (seul l'affichage du nom compte en lot 1).
4. Un collègue enregistre un `.md` ou `.csv` pendant ton brouillon : conflit, puis essayer les
   trois choix.
5. Après un envoi, onglet Sécurité du fichier sur le TSE : droits inchangés ?
6. Couper le VPN : l'interface reste-t-elle réactive ? Combien de temps avant « Injoignable » ?
   L'envoi part-il au retour ?
7. Ouvrir dans Excel français un CSV modifié par WorkLogs : accents et colonnes corrects ?
8. Envoyer à Timo (sans données de l'entreprise) des fichiers `~$` réels de Word et d'Excel,
   et les fixtures du lot 0 (`word-tse.docx`, `excel-tse.xlsx`…) pour les lots .docx/.xlsx.

### Lots suivants (plan validé)

2. Verrou WorkLogs (pris à la première frappe, rendu après 10 min), dialogue de sortie avec
   brouillon, « Ouvrir avec… » sur le vrai fichier, sous-dossier du partage par projet, versions
   et restauration.
3. `.docx` par patch ciblé (zip, analyseur XML à positions, schéma Tiptap dédié).
4. `.xlsx` cellule par cellule.
5. À reconfirmer : fusion `.csv/.md`, recherche, arbre hors ligne, procédures ↔ partage.

## Lot du 2026-09-24 (4) — échec de connexion Google visible, URI de redirection affichée

- Reste du lot « secret exigé » (2026-09-22, rendu caduc par le relais : le relais détient
  le secret, la PWA n'en a plus besoin) : l'échec du retour Google restait invisible quand
  on partait du menu du compte (l'erreur de synchro ne s'affichait que connecté).
- `AccountMenu` affiche désormais l'erreur de synchro aussi déconnecté ; le formulaire
  client personnel montre l'URI de redirection exacte à autoriser (`webRedirectUri()`).
  Aucune dépendance ajoutée.
- Tests : front (2 — erreur visible déconnecté, URI exacte).

## Lot du 2026-09-26 (2) — lier une entrée à une tâche existante

- L'éditeur ne savait que *créer* une tâche liée ; le sens inverse existait côté carte
  (« Lier des documents »). Nouveau geste miroir dans l'entrée : **Lier une tâche
  existante** (recherche + sélection multiple, mêmes classes `document-linker`), via
  `POST /api/tasks/:id/documents/:entryId` (déjà idempotent) et `localApi`
  existant — aucune route ajoutée. `linkedTasks` porte désormais l'`id` pour exclure
  les déjà-liées. Aucune dépendance ajoutée.
- Tests : front (1, `App.test.tsx` — lie sans créer, la liée sort du lieur).

## Lot du 2026-09-26 — bandeau projets mobile : pastilles toute largeur

- Sur 412 px (Pixel 9a), le choix du projet partageait sa rangée avec « Gérer les
  projets » et devenait trop étroit dès 2-3 projets. Les pastilles occupent désormais
  toute leur rangée (`.project-strip .chips { flex: 1 1 100% }`, le conteneur
  enveloppait déjà), la gestion passe dessous, pastilles à 44 px de haut.
  Desktop inchangé. Aucune dépendance ajoutée.
- Tests : e2e (1, `e2e/project-strip.spec.ts` — largeur ≥ 90 % du bandeau, gestion
  dessous, 44 px, création + filtre + pas de défilement horizontal).

## Lot du 2026-09-24 — en-tête allégé, journal en fil, ergonomie desktop et mobile

- Demande : retirer **Exporter** de l'en-tête une fois connecté à Google (la synchro auto suffit)
  et améliorer nettement l'interface, desktop comme mobile. Pourquoi : `05-DECISIONS.md` §24.
- En-tête : Exporter masqué si session Google active et non expirée ; largeurs au pixel près
  déplacées dans **Paramètres → Affichage** ; panneaux en contrôle segmenté ; recherche à loupe.
- Mobile (≤ 600 px) : en-tête sur deux lignes, interrupteurs de panneaux dans une barre fixée en
  bas (toujours `aria-pressed`), pastilles projets sans retour à la ligne, fondu de défilement.
- Éditeur : titre d'abord, actions (tâche liée, IA) en pastilles dessous ; plus de « Details »
  parasite sur les entrées locales. Tâches : priorité affichée seulement si ≠ normale, pied de
  carte « ＋ Documents / ＋ Entrée liée » (noms accessibles inchangés).
- Journal en fil (ligne + nœud par jour, plein pour aujourd'hui) ; libellés en casse de phrase ;
  `--accent-solid` pour les aplats blancs ; pile de polices humanistes. Aucune dépendance.
- Tests : App (3 nouveaux : largeurs dans Paramètres, Exporter masqué connecté, gardé si expiré ;
  largeurs et priorité adaptés), e2e `mobile-header` (barre du bas) et `sidebar-widths` (champs
  dans Paramètres) réécrits. `check.sh` : 161 API, 318 front, 38 desktop unitaires, 25 scripts,
  7 relais, 38 navigateur, 9 desktop e2e (+1 ignoré sans gestionnaire de fenêtres).

## Lot du 2026-09-23 (2) — IA dans l'éditeur de procédures

- Demande : « Mise en page / correction » et « Suggérer une procédure » sur les procédures.
  Les boutons IA n'existaient que pour les entrées Markdown ; une procédure est riche.
- **✨ Suggérer une procédure** (à la place de « Suggérer des sous-tâches » sur une procédure) :
  titre, projet, noms des pièces jointes et contenu partent au service IA des Paramètres ; la
  proposition (objectif, prérequis, étapes numérotées, vérifications ; « à préciser » plutôt
  qu'une valeur inventée) se relit dans « Procédure proposée » avant « Appliquer la procédure ».
- **✨ Mettre en page** sur une procédure riche : même relecture que pour le Markdown, consigne
  adaptée (étapes en liste numérotée).
- Pont Markdown ⇄ document riche (`web/src/rich-markdown.ts`) : schéma partagé avec l'éditeur
  (`rich-extensions.ts`), `validateDocument` du serveur avant application, liens et images hors
  règles retirés. Surlignage, couleurs et alignements remis à plat (dit dans la proposition).
  Documents Google exclus. Aucune dépendance. Décision §23.
- Tests : conversion (6, `rich-markdown.test.ts`), IA (5, `ai-suggest.test.ts`), gestes (4,
  `App.test.tsx` : suggérer puis appliquer, mise en page riche, contenu modifié pendant l'appel,
  procédure Google sans IA), navigateur (1, `e2e/procedures.spec.ts` : suggestion appliquée,
  relue après rechargement, dans Chromium avec service IA simulé). Chaque garde-fou retiré fait
  échouer au moins un test (mutation). `check.sh` : 161 API, 309 front, 38 desktop unitaires,
  25 scripts, 7 relais, 38 navigateur, 9 desktop e2e (+1 ignoré sans gestionnaire de fenêtres).
- Non vérifié avec un vrai modèle : la qualité des procédures proposées dépend du service IA
  des Paramètres (Gemini par défaut) ; les tests simulent sa réponse.
- **Piège jsdom** : un bouton de la barre de l'éditeur riche (`focus()` puis défilement) lève
  `getClientRects is not a function` hors du test (erreur non gérée, run rouge) ; pour modifier
  un document riche dans un test, passer par « Rechercher et remplacer », qui ne défile pas.

## Lot du 2026-09-23 — connexion Google de la PWA réparée (relais de jetons)

- **Bug** : « Se connecter avec Google » échouait sur la PWA depuis la v0.35.0 (`0030b79`),
  sans message : au retour de Google, « Non connecté », ou « Reprendre la session Google »
  à chaque essai.
- **Mesure** (PWA en ligne v0.36.1, client intégré) : l'autorisation passe ; l'échange du
  code sans secret répond `400 invalid_request — client_secret is missing` (faux secret :
  `401 invalid_client`). Google exige le secret d'un client « Web », même avec PKCE ; déjà vu
  le 17/09 (`22f4cd4`), §19 affirmait l'inverse.
- **Diagnostic du lot (5) corrigé** : la course « code échangé deux fois » ne se produit pas
  au retour de Google (le panneau Drive n'est monté qu'avec les Paramètres ouverts). Le verrou
  `consumeRedirectCallback` reste utile (double effet du mode strict en dev) ; commentaire rectifié.
- **Correctif** :
  - `oauth-proxy/` : relais Cloudflare Worker (secret chez Cloudflare, deux échanges, origine et
    retour de la PWA seuls). Vérifié dans `workerd` local : relais → Google → réponse avec CORS.
  - PWA : client intégré → relais (`VITE_GOOGLE_TOKEN_PROXY` ← variable `GOOGLE_TOKEN_PROXY_URL`,
    `pwa.yml`) ; sans relais ni secret → flux « jeton » d'une heure ; client personnel inchangé ;
    relais injoignable → « Google injoignable ».
  - L'échec du retour Google s'affiche dans la bannière d'erreur (`startWebSync(…, onLoginError)`,
    état à part pour survivre au `reload`).
- **Tests** : relais (7, `oauth-proxy/worker.test.mjs`, ajoutés à `check.sh`), PWA (4 dans
  `store/google-web.test.ts`, 1 refait dans `GoogleDriveWeb.test.tsx`), app PWA (1,
  `App.local.test.tsx`). Chaque retour arrière du correctif fait échouer au moins un test
  (vérifié par mutation). `check.sh` : 161 API, 294 front, 38 desktop unitaires, 25 scripts,
  7 relais, 37 navigateur, 9 desktop e2e (+1 ignoré sans gestionnaire de fenêtres).
- **Piège de recette** : lancer `check.sh` sous Xvfb depuis une session graphique en gardant
  `XDG_CURRENT_DESKTOP` fait échouer « démarre en fenêtre maximisée » (aucun WM sous Xvfb,
  mais le test croit en avoir un). Même échec sur `master` ; retirer aussi `XDG_CURRENT_DESKTOP`,
  `DESKTOP_SESSION` et `GDMSESSION` pour reproduire la CI.
- **À faire par Timo** (sinon la PWA reste en flux « jeton », fonctionnel mais d'une heure) :
  compte Cloudflare, `npx wrangler deploy` puis `secret put` dans `oauth-proxy/`, variable
  `GOOGLE_TOKEN_PROXY_URL`, relancer le workflow PWA. Détail : `08-GOOGLE-DOCS.md`
  « Relais de jetons ». Décision §22.
- **Non vérifié en réel** tant que le relais n'est pas déployé avec le vrai secret : la
  connexion complète sur le téléphone reste à constater.
- **Connu, non traité** : dans `GoogleDriveWeb.test.tsx`, le verrou `consumeRedirectCallback`
  (module importé statiquement, `resetModules` sans effet) rend le 2e test de retour OAuth
  dépendant du 1er : il ne refait pas l'échange.

## Lot du 2026-09-22 (5) — reprise de session Google en vol unique (PWA)

- **Bug** : « Reprendre la session Google » échouait à chaque fois sur la PWA mobile.
  Le retour Google (`?code=…`, code + `pending` à usage unique) était consommé en
  parallèle par `startWebSync` (`sync-web.ts`) et le panneau Drive (`GoogleDriveWeb.tsx`) :
  le second échangeait un code déjà brûlé (`invalid_grant`), et cet échec effaçait
  (`writeTokens(null)`) la session que le premier venait d'enregistrer.
- Correctif : `consumeRedirectCallback()` (`store/google-web.ts`) — un seul échange par
  chargement, même promesse partagée aux deux appelants. `handleRedirectCallback` gardé
  pour les tests. Aucune dépendance ajoutée.
- Tests : front (1, `store/google-web.test.ts` — deux appels parallèles, un seul `/token`,
  session connectée et non expirée).
- **Parcours réduit** : la reprise avec compte connu (`login_hint`) demande `prompt=consent`
  seul, sans repasser par le sélecteur — un seul « Continuer », et Google réémet un
  `refresh_token` qui rend la session à nouveau silencieuse. Première connexion (compte
  inconnu) et changement de compte inchangés.

## Correctif du 2026-09-24 (4) — IA des procédures toujours « surchargée »

- Chaîne de secours Gemini (`GEMINI_FALLBACK_MODELS`, `ai-suggest.ts`) au lieu d'un
  secours unique lui aussi saturé ; mémoire de 10 min du secours qui a répondu ;
  sous-tâches à 1 024 jetons. Mesures et règles : `05-DECISIONS.md` §17.
- Défaut `gemini-3-flash-preview` (le plus fiable en gratuit), `2.5-flash` ajouté au select ;
  l'ancien défaut exact enregistré est relu comme le nouveau.
- Tests : chaîne (saturé/lent/404/429/vide), budget borné, arrêt net, mémoire, migration.

## Lot du 2026-09-24 (3) — aperçu des .docx, « Ouvrir avec… » réparé

- Aperçu Word natif (`docx-preview.ts` + `DocxView.tsx`, kind `docx`), sans dépendance :
  détail et limites dans `05-DECISIONS.md` §15. Fixture réelle produite par LibreOffice :
  `web/src/__fixtures__/procedure.docx`.
- Desktop : « Ouvrir avec… » ne répondait plus (« reply was never sent ») — `xdg-open`
  lancé détaché (`desktop/open-file.mjs` › `launchDetached`). Les parcours desktop
  remplacent `xdg-open` par `WORKLOGS_OPEN_COMMAND` (un script qui reste ouvert 3 s).
- Tests : lecteur (3), classement (1), interface (1), navigateur (1), lancement (2 + desktop).
- Travail fait dans un worktree (`../work-logs-docx`) : d'autres sessions tournent sur le
  même dépôt.

## Lot du 2026-09-24 (2) — colonne Procédures redimensionnable

- Poignée sur le bord gauche des Procédures (`ColumnResizer` généralisé : `area`, `label`,
  `min`/`max`), posée dans la même case de grille que la colonne : aucune des dix variantes
  de `grid-template-areas` n'a changé, seule leur largeur passe à `var(--col-procedures)`.
- 260–600 px (en dessous, les boutons d'une procédure ne tiennent plus), défaut 320,
  `localStorage worklogs-col-procedures`, champ « Procédures » dans Paramètres › Affichage,
  remis à 320 par « Largeurs par défaut ». Masquée sur mobile et quand la colonne est seule.
- Test : `e2e/sidebar-widths.spec.ts` (glisser, clavier, limites, Paramètres, rechargement).

## Correctif du 2026-09-24 — « document riche invalide » en tapant « 0. »

- Taper `0. ` (ou un numéro > 10 000) en début de ligne : Tiptap crée une liste numérotée
  `start: 0` ; `validateDocument` n'acceptait que 1–10 000 → **tout** le document refusé,
  plus rien ne s'enregistrait. `start` accepte désormais tout entier sûr ≥ 0 ; l'éditeur
  ramène à 1 un début hors des entiers sûrs (`normalizeDocument`, `RichEditor` → onUpdate).
- Export Google : `start || 1` traitait 0 comme 1 (liste exportée à 1 en silence) ; 0 est
  maintenant signalé « nécessite Google Docs » comme tout départ ≠ 1.
- Sonde navigateur : 48 saisies (Markdown, listes, Tab/Entrée, liens, émoji, contrôles)
  dans une note et une procédure ; seuls `0.`/`00.`/`10001.` échouaient.
- Tests : API (3), navigateur (1, `e2e/rich-document.spec.ts`).

## Lot du 2026-09-22 (4) — supprimer les pièces jointes partout

- ✕ dans la colonne Procédures (`ProcedureList.tsx`) ; l'éditeur l'avait déjà, mais la
  barre de fichiers était masquée pour un document Google ouvert en natif : elle s'affiche
  désormais dès qu'il y a une pièce jointe. Erreur de suppression affichée (avant : rejet muet).
- `DELETE /api/attachments/:id` (et `localApi.deleteAttachment`) met l'exemplaire Drive à la
  corbeille, best-effort, sauf s'il est partagé par une autre fiche (copie locale d'entrée).
  Réponse : `{ ok, driveTrashed }`. La pierre tombale propage la suppression aux appareils.
- Tests : API (4, `api/test/attachment-delete.test.js`), PWA (1), éditeur (3), Procédures (1).

## Lot du 2026-09-22 (3) — pièces jointes des procédures retéléchargeables, rangées sur Drive

- **Bug** : « Fichier non disponible sur le site » en cliquant un fichier de procédure (PWA).
  Un lien `<a download>` part au gestionnaire de téléchargements du navigateur, qui
  **contourne le service worker** : la requête tombait sur GitHub Pages (404). Même défaut
  sur « Télécharger » de l'aperçu. Correctif : `web/src/attachment-download.ts` —
  `fetch` (service worker / protocole desktop) puis enregistrement d'un blob ; binaire
  absent mais sur Drive → rapatrié d'abord (`fetchDriveAttachment`) ; sinon message clair.
  Utilisé par la colonne Procédures, l'aperçu et les fichiers de l'éditeur.
- **Rangement Drive** : binaires dans `WorkLogs/Pièces jointes` (dossiers retrouvés par
  `appProperties.worklogs_type`, créés au besoin, racine en repli), desktop comme PWA.
  La synchro envoie tout binaire local sans `driveFileId` (plus seulement la boîte d'envoi,
  vidée à chaque passage). Hors connexion : le fichier reste local, badge « local seul ».
- Tests : téléchargement (3), dossier desktop (1), dossier PWA (1).

## Lot du 2026-09-22 (2) — menu du compte, Documents Google, synchro automatique

- **Menu du compte** (`AccountMenu.tsx`) à la place du bouton ⚙ Paramètres : avatar Google
  (`picture` de userinfo, repli initiale), état de synchro, Documents Google, Synchroniser
  maintenant, Paramètres, Changer de compte (`prompt=select_account`), Se déconnecter.
  Statut Google tenu par `App` (PWA : `localApi.googleStatus` renvoie désormais l'état réel).
- **Documents Google** (`GoogleDocuments.tsx`), sortis du dialogue Drive : ouvrir, projet
  (`POST /api/google/documents/:id/project`, toutes les copies-onglets), corbeille Drive
  (`POST /api/google/documents/:id/trash`), créer. Même API côté PWA.
- **Synchro auto par fusion** (décision §20) : `api/src/sync-merge.js` (partagé),
  `api/src/google-sync.js` (desktop, `autoSync` seulement dans l'app), `web/src/store/sync-web.ts`
  (PWA). Pierres tombales : table `sync_tombstones` / `localStorage worklogs-sync-deleted`.
  Projets : colonne `updated_at` (migration additive). « Sauvegarder » = synchroniser.
  La connexion PWA est traitée au démarrage (plus besoin d'ouvrir le panneau Drive).
- Tests : fusion (11), moteur desktop (3), moteur PWA (4), menu (8), documents (5 + API).
- **Incident poste** : disque plein à répétition pendant le lot (hors WorkLogs : journaux
  Symfony `dev.log` d'autres projets en écriture). Deux fichiers vidés par l'échec d'écriture,
  reconstruits depuis git + le travail en cours ; aucune perte.

## Lot du 2026-09-22 — « Se connecter avec Google » en un clic (facultatif)

- Desktop : client OAuth intégré (`readDefaultClient`, `google-default.json` écrit par
  `stage-desktop.mjs` depuis les secrets CI), client personnel prioritaire, route
  `POST /api/google/use-builtin` pour y revenir. Scopes `+ openid email profile`,
  compte (`userinfo`) stocké chiffré et exposé dans `status().account`.
- PWA : `VITE_GOOGLE_CLIENT_ID`, flux code + PKCE sans secret, `refresh_token` conservé
  pour le renouvellement silencieux ; les anciens retours « jeton » restent acceptés,
  mais une session sans renouvellement tombe sur `GOOGLE_REAUTH` → « Reprendre la session Google ».
- UI : bouton principal « Se connecter avec Google », « Connecté : Nom · e-mail »,
  repli « Utiliser mon propre client OAuth », « Se déconnecter de Google ».
- **À faire hors code** (sinon rien ne change pour l'utilisateur) : scopes + passage en
  production dans Google Cloud, secrets/variable GitHub — détail
  `docs/08-GOOGLE-DOCS.md` « Connexion en un clic ». Décision §19.
- Non vérifié en réel : aucun vrai client OAuth dans cette session (réponses simulées).

## Lot du 2026-09-21 (2) — Procédures hors du journal, sidebar dépliée

- Demande : les procédures ne doivent pas être dans la sidebar des entrées.
  Le journal (`EntryList`) ne reçoit plus que les notes ; une procédure
  archivée reste dans ses archives pour être restaurable (la sidebar
  Procédures n'affiche que les actives).
- La sidebar Procédures n'est plus un `<details>` replié à déplier : panneau
  toujours ouvert (`section` « Procédures du projet », titre + compteur +
  projet), masquable par son bouton d'en-tête comme Journal/Tâches.
- Tests : journal sans procédure (front + e2e). Contenu désormais monté même
  masqué → sélecteurs `Joindre un fichier` passés en `exact` (e2e web et
  desktop). `check.sh` vert.
- **Piège trouvé par la CI de la 0.31.0** : au premier chargement, l'app ouvrait
  `entries[0]`, procédures comprises. Après `procedures.spec`, c'était la
  procédure riche « Envoi direct » : son « Contenu du document » satisfaisait
  le `beforeEach` de `rich-document.spec`, qui tapait alors dans la procédure
  (échecs aléatoires, reproduits en trace). L'ouverture par défaut prend
  désormais la première entrée non-procédure (test front dédié).

## Lot du 2026-09-21 — « ✨ Mettre en page » : correction IA d'une entrée Markdown

- Bouton à côté de « ✨ Suggérer des sous-tâches » (entrées Markdown seules,
  documents riches exclus). Un clic = un appel au service IA des Paramètres,
  avec profil, titre et texte entier (plafond `MAX_PROOFREAD_CHARS` = 12 000).
- **Jamais d'écrasement aveugle** : la version corrigée s'affiche dans
  « Mise en page proposée » ; « Appliquer » remplace le texte, « Ignorer » le
  laisse. Si le texte a changé pendant l'appel, Appliquer refuse et demande
  de relancer (sinon les frappes seraient perdues).
- `ai-suggest.ts` : transport commun `postChatCompletions` (suggestions et
  mise en page), messages d'erreur inchangés. Tests unitaires + deux parcours
  dans `App.test.tsx`. Aucune dépendance. `check.sh` vert (233 tests front).

## Lot du 2026-09-19 (7) — Suggérer remplace, fini le bouton Régénérer

- Correctif UX post-0.29.0 (qui embarquait un « ↻ Régénérer » séparé) :
  **« ✨ Suggérer » remplace toujours** — le contenu de la zone dans le
  créateur, le bloc suivi dans l'éditeur. « Effacer » (créateur) et « Retirer »
  (éditeur) gardent la suppression, qui fonctionnait bien.
- Suppressions : bouton Régénérer des deux écrans, paramètre `replace`
  devenu inutile. Titres des boutons Suggérer précisant le remplacement.
- Tests adaptés (remplacement constaté aux deux endroits, suppression
  inchangée). Aucune dépendance.

## Lot du 2026-09-19 (6) — projets sortis de la sidebar : bandeau global

- Demande : la gestion des projets vivait en haut du journal et disparaissait
  avec lui. `ProjectBar` déménage dans un bandeau `.project-strip` sous
  l'en-tête : filtre + « Gérer les projets » accessibles même panneaux
  repliés, sur mobile comme sur desktop. Ni onglet ni menu : le même
  composant, juste replacé (§1 des décisions).
- Mise en page : pastilles en défilement horizontal (plus de wrap qui pousse),
  résumé « Gérer » à droite ; dépliant ouvert = rangée pleine largeur
  suivante. Mobile : bandeau compact, pastilles tactiles conservées.
  `no-print` comme l'en-tête. Texte d'amorçage corrigé (« filtre à gauche »
  → bandeau), côté API et PWA locale.
- Tests : front (bandeau hors `#workspace-journal`, filtre utilisable journal
  replié), e2e 412 px (bandeau sous l'en-tête, sans débordement, filtre
  utilisable journal replié). Captures desktop + mobile contrôlées.
  Aucune dépendance ajoutée.

## Lot du 2026-09-19 (5) — régénérer ou retirer une suggestion IA

- Problème réel : une suggestion générée ne pouvait ni être rechargée
  (Suggérer empilait des doublons) ni supprimée (édition manuelle seule).
- Créateur : « ✨ Suggérer » ajoute toujours, « ↻ Régénérer » remplace tout le
  contenu par une proposition fraîche, « Effacer » vide la zone. Les deux
  n'apparaissent que quand la zone est remplie (noms `Régénérer/Effacer la
  suggestion`, distincts du « Effacer » du lieur de documents).
- Éditeur : le bloc inséré est suivi tel quel (`suggestedBlock`) — « ↻
  Régénérer » le remplace en place, « Retirer » le supprime sans toucher au
  reste ; si l'utilisateur l'a modifié entre-temps, la régénération ajoute
  plutôt qu'écraser. Les boutons disparaissent avec le bloc.
- Tests : régénération/remplacement + effacement dans le créateur (1),
  remplacement en place + retrait propre dans l'éditeur (1). Aucune dépendance.

## Lot du 2026-09-19 (4) — l'IA lit l'entrée : texte, cases, pièces jointes, liens

- Demande : suggestions aveugles au contenu déjà présent. Le prompt reçoit
  désormais l'entrée elle-même : extrait du texte (plafonné 1500 car),
  sous-tâches existantes avec statut (`parseChecklist`, consigne « ne les
  repropose jamais »), noms des pièces jointes, tâches déjà liées ; côté
  créateur, documents déjà liés à la tâche.
- Câblage : `EntryEditor` reçoit `linkedTasks` d'App (tâches non terminées,
  prop optionnelle), lit ses `attachments` et son brouillon ; `TaskBoard`
  ajoute les documents liés ; plafonds via `compactTitles`, texte via
  `truncate`. Mentions vie privée alignées (Paramètres + titres des boutons).
- Tests : `parseChecklist`/`truncate`/sections (3), éditeur prouvant texte +
  case + PJ + tâche liée dans la requête (étendu). Leçon outillage (ter) :
  bannir les `oldString` finissant par `});`.
- Limite assumée : seuls les NOMS des pièces jointes partent, jamais leur
  contenu (lire un PDF/une image coûterait un envoi lourd et flou).

## Lot du 2026-09-19 (3) — l'IA connaît le métier : profil + vocabulaire auto-appris

- Demande : suggestions génériques, l'IA ignorait l'app et le travail (dev solo
  en pisciculture). Deux mémoires, aucune inscription, aucun serveur à nous :
  un **profil** écrit une fois en Paramètres (« Mon contexte de travail »,
  joint à chaque appel) et un **vocabulaire auto-appris** des titres existants
  (fréquence puis alpha, mots vides et courts écartés, plafond 8).
- `recurringVocabulary()` pur et testé ; `taskSuggestContext()` ajoute le
  vocabulaire calculé sur tous les projets (les voisines/notes restent
  cadrées projet) ; consigne système : WorkLogs, anti-doublons, vocabulaire
  métier. Créateur : contexte complet ; éditeur : nom du projet + profil.
- Mentions vie privée alignées (Paramètres + titres des boutons) : titre,
  profil et contexte au clic seul. `suggestSubtasks(settings, title, options)`.
- Avenant lot précédent : `.env.local` polluait `npm test` — `VITE_DEFAULT_*`
  ignorés quand `MODE === 'test'`.
- Tests : vocabulaire (2), prompt profil/vocabulaire (1), fusion du profil dans
  l'appel (1), `taskSuggestContext` étendus (2), créateur prouvant profil +
  vocabulaire dans la requête (étendu), champ profil persistant (étendu).
- Leçon outillage (bis) : bannir les `oldString` qui se terminent par `});` —
  deux réparations dans ce lot ; ancrer sur des noms, relire après chaque edit.

## Lot du 2026-09-19 (2) — prompt IA conscient de l'app et du travail en cours

- Demande : l'IA répondait générique. Le prompt connaît désormais WorkLogs
  (journal dev local, notes Markdown + tâches) et reçoit le contexte :
  nom du projet, tâches voisines en cours (hors terminées et hors elle-même),
  notes récentes du projet — avec consigne anti-doublons et vocabulaire dev.
- `taskSuggestContext()` pur et testé (filtrage, sans-projet, déduplication et
  plafond via `compactTitles`, titres rognés à 80 car). Créateur carte :
  contexte complet ; éditeur : nom du projet (seule donnée sous la main).
- Mentions vie privée alignées (Paramètres + titres des boutons) : titre ET
  contexte envoyés, toujours au clic seul. `suggestSubtasks` prend
  `{ context, timeoutMs }` en options.
- Avenant au lot précédent, découvert en baseline : `web/.env.local` (clé de
  test) polluait `npm test` via Vite — `readAiSettings` ignore désormais les
  `VITE_DEFAULT_*` quand `MODE === 'test'`. Tests déterministes avec ou sans
  fichier local.
- Tests : prompt contextuel (2), `taskSuggestContext` (2), envoi du contexte
  dans le corps (1), créateur prouvant projet + voisine + note dans la requête
  (étendu). Leçon outillage : ancrer les edits sur des noms de tests, jamais
  sur des `});` — deux structures cassées puis réparées dans ce lot.

## Lot du 2026-09-19 — suggestions de sous-tâches par IA (clé AI Studio gratuite)

- Demande : depuis une tâche, obtenir des sous-tâches « concises mais précises
  et pertinentes ». Test réel concluant avant implémentation : clé AI Studio
  gratuite + `gemini-3.5-flash-lite` via l'endpoint OpenAI-compatible de Google,
  4 lignes FR pour 81 tokens.
- Un seul client générique (`web/src/ai-suggest.ts`, `fetch` natif, sans
  dépendance) : `POST {endpoint}/chat/completions` en Bearer, timeout 30 s,
  erreurs en français (clé refusée, limite 429, hors-ligne, réponse illisible),
  jamais d'envoi automatique — un clic = un envoi du titre seul.
- ⚙ Paramètres, section « IA » : endpoint (défaut l'URL OpenAI de Google),
  modèle en select (3 options testées en direct le 2026-09-24 avec la clé du
  demandeur, « OK » reçu : `gemini-3.5-flash-lite` (défaut), `gemini-3.5-flash`,
  `gemini-3.1-flash-lite`, ce dernier servant aussi de secours automatique sur
  5xx/délai ; `gemini-2.5-flash-lite` — défaut et secours de la 0.37.1 — exclu
  car Google le refuse en 404 aux nouvelles clés « no longer available » —
  clé essayée puis écartée du dépôt) + « Personnalisé… », bouton « Tester le
  modèle » gardé en diagnostic (budget 300 jetons : `gemini-3.5-flash` y
  consomme sa réflexion avant de répondre), motif du fournisseur affiché en
  cas d'échec (une 404 vient du modèle/endpoint, pas de la clé), clé en champ
  password sur l'appareil, bouton « Valeurs Gemini gratuites ». Sans clé, les
  boutons Suggérer expliquent au lieu d'appeler. Réglages par appareil : PWA
  et desktop ont chacun leur localStorage, à régler des deux côtés.
- Boutons « ✨ Suggérer » : créateur d'entrée liée (remplit la zone, modifiable
  avant création) et éditeur Markdown (ajoute le bloc en fin de contenu) ;
  documents riches exclus en v1 (pas de cases). Le parse réutilise `subtasksMd`,
  étendu aux numéros `1.`/`1)`.
- **Clé de test du demandeur essayée en direct puis écartée du dépôt**
  (public : quota pillé + révocation). Par défaut locale non versionnée
  (`VITE_DEFAULT_AI_KEY` via `web/.env.local`, `.gitignore` complété) ; en prod,
  collage unique dans Paramètres.
- Tests : `ai-suggest.test.ts` (9, fetch mocké), `subtasksMd` numérotée (1),
  flux front (4 : créateur, sans-clé sans appel réseau, éditeur, réglages).
  Pièges notés : `user.type` avale `[x]` (déjà connu) et `findByDisplayValue`
  trop juste en timing — `waitFor` + `toHaveValue` comme le reste du fichier ;
  `getByRole(name: 'Tâches')` matche désormais aussi « ✨ Suggérer des
  sous-tâches » — toggles verrouillés en `exact: true` dans les e2e.
- Pourquoi BYOK + endpoint unique : `05-DECISIONS.md` §17.

## Lot du 2026-09-18 (4) — créer une entrée liée depuis une tâche, avec sous-tâches

- Miroir de « Créer une tâche liée » : `POST /api/tasks/:id/entry` crée une
  entrée (titre repris, projet repris, datée du jour) et la lie atomiquement à
  la tâche ; tâche terminée → document archivé comme à la liaison manuelle.
  Mêmes erreurs en français (`tâche introuvable`, `titre requis`).
- La carte gagne « ＋ Créer une entrée liée » : titre prérempli + zone
  « Sous-tâches, une par ligne », chaque ligne devenant `- [ ]` (un `- [x]`
  collé garde son statut, lignes vides ignorées, `subtasksMd` pur et testé).
  « Créer et ouvrir » recharge et ouvre l'entrée aussitôt. Mêmes classes
  `.task-creator` que l'autre sens, aucun style ad hoc.
- Miroir PWA (`localApi.createEntryFromTask`, contrat `Api` imposé par le
  typecheck). Piège noté : `user.type` avale les séquences `[x]` (syntaxe
  clavier user-event) — le test du statut coché passe par `fireEvent.change`.
- Tests : API (2), `subtasksMd` (4), PWA locale (1), flux complet front (1).
  Aucune dépendance ajoutée.

## Lot du 2026-09-18 (3) — version en Paramètres mobile et blocs en cartes

- La pastille de version de l'en-tête étant masquée sur mobile, le dialogue
  ⚙ Paramètres affiche désormais `WorkLogs x.y.z` en pied (visible en mobile
  seul, redondant en desktop où la pastille reste).
- L'empilement mobile (≤ 900 px) passe en trois cartes distinctes au lieu d'un
  long continu à filets : fond, bordure, rayon 14 px, marges, et intitulés
  JOURNAL / ÉCRITURE / TÂCHES qui répondent aux boutons de l'en-tête. Aucun JSX
  de navigation ajouté, que du CSS (+ une ligne dans le dialogue).
- Tests : version présente dans le dialogue (`App.test.tsx`), visible à 412 px
  et masquée en desktop, cartes à 14 px avec intitulés (`mobile-header.spec.ts`,
  `rich-document.spec.ts`). Capture de contrôle : deux cartes identifiées,
  header à quatre icônes. Aucune dépendance ajoutée.

## Lot du 2026-09-18 (2) — en-tête mobile aéré (rebasé sur v0.23.0)

- Parti de v0.19.0, rebasé sans conflit sur v0.23.0 qui ajoutait entre-temps un
  troisième panneau (Écriture repliable) et un bouton ⚙ Paramètres : la grille
  mobile passe à quatre colonnes en première ligne et trois boutons de panneaux.
- Sur ~412 px (Pixel 9a), l'en-tête entassait logo, pastille version, recherche,
  thème, panneaux, Exporter et Paramètres sur deux lignes serrées. Il passe en
  grille de trois lignes : marque + thème + export (icône ⤓) + paramètres (icône ⚙)
  / recherche pleine largeur 44 px / Journal, Écriture et Tâches en trois grands
  boutons côte à côte.
- Pastille version masquée en mobile (elle ne sert qu'en desktop) ; Exporter et
  Paramètres deviennent des icônes à `aria-label` stable (noms exacts conservés :
  `Exporter`, `⚙ Paramètres`) ; recherche en 16 px (pas de zoom auto au focus) ;
  `safe-area` haut/bas pour la PWA ; chips, saisie rapide et lignes du journal en
  cibles tactiles. Desktop inchangé à l'exception de deux icônes masquées.
- Tests : noms accessibles de la bannière (`App.test.tsx`, Écriture et Paramètres
  inclus), disposition à 412×860 sans débordement, trois panneaux à parts égales,
  cibles ≥ 40 px, repli du journal (`mobile-header.spec.ts`). Capture de contrôle :
  trois lignes aérées, contenu intact.
- Pourquoi pas de menu hamburger pour l'en-tête : `05-DECISIONS.md` §16.

## Lot du 2026-09-18 — aperçu des pièces jointes dans l'app

- `GET /api/files/:stored/preview` : mêmes octets que le téléchargement, mais
  `Content-Disposition: inline` et le type MIME enregistré à l'envoi. La route
  `/api/files/:stored` n'a pas bougé — le nom RFC 6266 et le téléchargement desktop
  continuent de fonctionner. La recherche de la pièce jointe est partagée
  (`findAttachment`) ; `path.basename` empêche toujours toute traversée de répertoire.
- `web/src/file-preview.ts` classe la pièce jointe sur l'extension **et** le type MIME :
  `image`, `pdf`, `text`, `sheet`, `other`. `FileViewer.tsx` rend images, PDF (`<iframe>`)
  et texte (récupéré puis affiché dans un `<pre>`) ; les tableurs sont annoncés comme non
  affichables — décoder `.xlsx`/`.ods` demanderait une dépendance (accord explicite requis)
  et un rendu qu'on ne peut garantir fidèle. Le `.csv` reste du texte et s'affiche tel quel.
- `EntryEditor.tsx` gagne un bouton **👁 Aperçu** par pièce jointe ; le lien de
  téléchargement et la suppression restent en place. Dialogue au premier plan
  (`showModal`), comme « Gérer Google Drive ».
- Service worker PWA : `serveLocalFile` distingue `/preview` (disposition `inline`) du
  téléchargement ; au passage, la lecture du nom `stored` ne prend plus `preview` pour le
  nom du fichier.
- Aucune dépendance ajoutée. Tests : API (4 nouveaux dans `api/test/files.test.js`), front
  (`file-preview.test.ts`, 2 dans `App.test.tsx`, `previewUrl` dans `localApi.test.ts`),
  scripts (`pwa-sw.test.mjs`), e2e (1 dans `worklogs.spec.ts`). Le helper `upload` de
  `web/src/test/server.ts` construit son multipart à la main : en jsdom, `FormData` du DOM
  n'est pas encodable par le `fetch` de Node, multer ne voyait alors aucun fichier.
- Pourquoi cette route additive, et pourquoi « annoncer plutôt que rendre » :
  `05-DECISIONS.md` §15.

## Lot du 2026-09-17 — plusieurs documents par tâche et cartes repensées

- **＋ Lier des documents** remplace le sélecteur unique : cases à cocher avec pastille
  `local`/`Google`, recherche instantanée, `Tout sélectionner`/`Effacer`, compteur de
  sélection et **Relier la sélection (n)** en un seul rechargement. Aucun nouvel endpoint
  (les `POST /api/tasks/:id/documents/:entryId` existants sont groupés), aucune dépendance.
- Chaque document lié affiche son origine **et** sa date (`local · aujourd'hui`), son icône
  (📄/G) et un accès direct au centre ; la carte porte un compteur `📎 n` et une méta
  d'échéance en pastille (📅, rouge si en retard). Mise en page verticale : entête
  (case 19 px + titre + actions 28 px), méta, documents en tuiles.
- Rebasé sans conflit sur la v0.15.1 distante (fix multipart Drive CRLF conservé) après
  `check.sh` vert ; fonctionnalité mergée sur master avant le bump.
- Version **0.16.0** : bump manifeste/lockfile synchronisé et publiée via `CI Linux`
  (`35205133501`), `Release Linux` (`35205842162`), `Dépôts` (`35205936323`) et GitHub Pages
  (`35206234611`). Assets : DEB/RPM/AppImage, SHA256 et attestation.

## Lot du 2026-09-17 — tâches liées et sauvegarde JSON Google Drive

- L’éditeur d’une entrée locale ou d’un onglet Google propose **Créer une tâche liée** : titre
  prérempli, échéance facultative, tâche `todo` dans le projet de l’entrée et association créée
  atomiquement. La carte affiche immédiatement le document de contexte et son origine.
- Le dialogue Google est rendu dans le `body` et ouvert dans le top layer natif : il ne passe plus
  sous la grille. Il contient une section **Sauvegardes WorkLogs** séparée de la gestion des documents.
- `/api/google/backup/*` stocke un vrai fichier JSON Drive versionné avec `appProperties`, liste les
  sauvegardes et restaure projets, entrées riches, tâches, `task_entries` et liens `google_documents`
  dans une transaction après validation. L’export conserve les métadonnées de pièces jointes, pas
  les octets des fichiers locaux ; `scripts/backup.sh` reste requis pour une migration complète.
- Le client desktop autorise uniquement `/upload/drive/v3/` en plus des API existantes et gère les
  réponses texte pour les téléchargements. Aucun faux `userAgent`, aucune dépendance ajoutée.
- Version **0.15.0** : bump manifeste/lockfile synchronisé et publiée via `CI Linux`
  (`35196706807`), `Release Linux` (`35197256929`), `Dépôts` (`35197381827`) et GitHub Pages
  (`35197714781`). Assets : DEB/RPM/AppImage, SHA256 et attestation.

## Lot du 2026-09-16 — associations, projet courant et Google Drive séparé

- `task_entries` relie plusieurs tâches à plusieurs entrées, qu'elles soient locales ou des onglets Google.
  `/api/state` renvoie les résumés des documents associés ; les associations sont exportées et nettoyées
  par cascade lors de la suppression d'une tâche ou d'une entrée.
- Chaque carte de tâche affiche ses documents de contexte, leur origine, un accès direct au centre,
  le retrait et un sélecteur **Relier un document**.
- Le projet actif est mémorisé dans `localStorage`. Un projet supprimé ou inconnu revient à **Tout**.
- Google Drive n'occupe plus la liste du journal : **Gérer Google Drive** ouvre un dialogue dédié
  pour OAuth, sélection, création, liste et déconnexion. Les entrées Google restent des documents
  normaux du journal et leur suppression locale ne contacte jamais Google.
- Aucune dépendance ajoutée. Tests API, front, navigateur, desktop et build verts.
- Version **0.14.0** : manifeste et lockfile synchronisés ; publication via les workflows
  `CI Linux`, `Release Linux` et `Dépôts` décrits dans `07-RELEASES.md`.

## Lot du 2026-09-16 — largeurs des barres latérales au glissement

- Poignées entre le journal, le document et les tâches : ajustement en direct,
  capture du pointeur jusqu’au relâchement, arrêt sur annulation du geste.
- Largeurs mémorisées dans les mêmes préférences que les champs existants ;
  réglage au clavier et bouton « Par défaut » conservés.
- La grille utilise aussi ces largeurs pour Google Docs et les fenêtres moyennes,
  tout en réservant 320 px au centre. Les poignées disparaissent lorsque les
  panneaux sont masqués ou empilés, ainsi qu’à l’impression.
- `ColumnResizer.tsx`, styles et tests navigateur/desktop ; aucune dépendance ajoutée.
- Validation : `./scripts/check.sh` vert avant et après le lot (**270 tests** après),
  dont glissement des deux côtés, annulation, mémorisation, clavier, petits écrans
  et position de la vue Google native pendant le redimensionnement.
- Fusion avec la correction du focus clavier Google : **272 tests**, `CHECK OK`.
  Version **0.13.0**, manifeste et lockfile synchronisés ; publication via les
  workflows `CI Linux`, `Release Linux` et `Dépôts` décrits dans `07-RELEASES.md`.
- La CI du merge (`35106209108`) a révélé de nouveau la course du plan de l’éditeur
  riche. Focus rendu immédiatement après la sélection du titre ; test déterministe
  de non-régression ajouté et réessais de cette recette retirés. Détail au point 0.
  Validation complète après correction : **273 tests**, `CHECK OK`.

## Lot du 2026-09-15 (2) — éditeur Google Docs natif dans WorkLogs

Branche `codex/google-docs-integrated-editor`, sur les sources **0.10.0**, sans bump ni
release. Bilan complet en tête de [08-GOOGLE-DOCS.md](08-GOOGLE-DOCS.md) ; le pourquoi
est en [05-DECISIONS.md §14](05-DECISIONS.md).

- La vraie page Google Docs s’affiche dans la colonne centrale (`WebContentsView` dans
  une session isolée, sans preload ni Node), positionnée au pixel par le rendu React.
  Menus déroulants, images et suggestions deviennent modifiables — par Google.
- « Copie locale » quitte Google, réimporte le document et actualise les onglets intacts.
  Un brouillon en attente est envoyé avant d’ouvrir l’éditeur complet, ou rien ne s’ouvre.
- `api/src/google-merge.js` : fusion à trois versions. Corrections indépendantes
  réconciliées, même passage modifié des deux côtés = conflit 409, brouillon conservé.
- `Ctrl+P` et *Imprimer* passent la main à Google quand son éditeur est affiché ; fermer
  la fenêtre respecte son avertissement « modifications en cours ».
- Navigation bornée à quatre hôtes Google en HTTPS ; `/o/oauth2…` reste au navigateur
  système (politique Google). Permissions refusées par défaut.
- Une seule vue Google vivante : ouvrir le document suivant libère le précédent,
  sauf s’il enregistre encore — sans dialogue, puisqu’on n’a pas demandé sa fermeture.
- `./scripts/check.sh` : **270 tests**, `CHECK OK`, desktop compris.

**Connexion Google dans la vue intégrée : vérifiée par Timo le 15/09** sur sa session —
c’était le risque qui pouvait condamner le lot. L’`userAgent` d’Electron n’est pas déguisé
et ne doit pas l’être : si Google referme ce chemin un jour, consigner le refus plutôt que
contourner sa détection. Les cinq points restants (widgets, réconciliation, fermeture
pendant un enregistrement, enchaînement de documents, hors ligne) sont dans
`08-GOOGLE-DOCS.md`.

## Lot du 2026-09-15 — navigation et synchronisation Google

Branche `codex/google-docs-layout-sync`, sur les sources **0.9.1**, sans bump ni release.
Le bilan en tête de [08-GOOGLE-DOCS.md](08-GOOGLE-DOCS.md) remplace les limites historiques.

- Ouverture directe de tous les onglets, navigation verticale/recherche/clavier,
  sous-onglets indentés et journal regroupé même si les dates diffèrent.
- Document agrandi, tâches repliables, états local/Google distincts, petits écrans.
- `google-preserve.js` : patches ciblés du texte/styles, cellules éditables,
  objets/widgets/suggestions conservés. Les commentaires ne bloquent plus l’import.
- Révisions partagées : une écriture ne crée plus de faux conflit sur l’onglet suivant.
- Anciens imports aplatis : récupération des imports intacts à la réouverture Drive ;
  copie/rechargement explicite lorsque le brouillon a changé.
- Vraie API : texte/emoji, titre, retrait, cellules, ajout de paragraphe et commentaire
  conservés sur un document temporaire, ensuite mis à la corbeille.
- Document existant vérifié en lecture seule : **11 onglets importés, 54 éléments
  conservés, aucune écriture produite pour les imports inchangés**.
- `./scripts/check.sh` : 244 tests, desktop compris. Une recette de surlignage/rechargement
  peut nécessiter sa relance prévue, comme observé avant ce lot.

Les menus déroulants, images, suggestions et changements de structure des tableaux
passent encore par Google Docs. Ne pas annoncer une parité complète.

## État vérifié au 2026-09-14 (v0.7.x)

L’autre agent a publié v0.7.0 à v0.7.4 : documents riches/Drive, dépôt apt Mint,
corrections des lockfiles, de l’amorçage des tests, des projets vides, de PackageKit
(interaction polkit) et du focus après les dialogues natifs. Les workflows CI Linux,
Release Linux et Dépôts de v0.7.4 ont réussi. Ces changements sont conservés.
DEB/RPM/AppImage, SHA256 et attestations restent distribués par la pipeline existante.

Ce lot du 2026-09-14 a ajouté :

- Recherche/remplacement littéral avec casse, navigation, surbrillance et annulation ;
  titres 1–6, plan cliquable, couleurs, effacement du format, citations, code, séparateurs,
  retraits de listes, tableaux complets et description/dimensions des images.
- **Créer un Google Docs** directement dans le panneau Drive, puis éditer dans WorkLogs.
- Diagnostics Google précis et lien d’activation de l’API concernée ; sélection Drive
  conservée après redémarrage, récupération des fichiers sélectionnés hors index.
- Choix d’un onglet Google (y compris imbriqué), avec un brouillon distinct par onglet.
  Toutes les écritures ciblent cet onglet ; les contenus incompatibles sont signalés.
- Migration transactionnelle de `google_documents` : ajout `tab_id`, unicité
  `(document_id, tab_id)`, conservation des associations, révisions et brouillons v0.7.x.
- Aucune nouvelle dépendance.

**Incident réel résolu :** OAuth fonctionnait mais les API Drive **et** Docs étaient
 désactivées dans le projet Google Cloud. L’utilisateur les a activées ; liste et lecture
réelles répondent maintenant 200. Un onglet compatible du fichier existant a été ouvert
avec succès dans une base de test isolée, sans modifier l’original.

**Aller-retour Google réel validé le 14/09 :** création d’un document temporaire, édition
locale, envoi, relecture texte/gras/titre, conflit après modification distante et
rechargement. Le document de recette a été placé dans la corbeille. Aucun jeton ni
contenu privé n’a été ajouté au dépôt. La connexion desktop existante a été conservée.

**Validation :** voir le bilan à jour dans `08-GOOGLE-DOCS.md` et lancer
`./scripts/check.sh` avant tout nouveau lot.

## PWA Cloudflare — mise à jour automatique

La PWA (avec le relais de jetons) vit sur un Cloudflare Worker (`worklogs-google`, option
B) ; GitHub Pages en sert une copie, publiée en artefact par `pwa.yml`. Le flux de mise à
jour du Worker est le suivant, et ne dépend d’aucune action manuelle de Timo après la
première configuration :

1. Pousser un commit sur `master` (`web/**`, `scripts/emit-sw.mjs`, `oauth-proxy/**`,
   `package.json`, `package-lock.json`, `.github/workflows/pwa-cloudflare.yml`).
2. `.github/workflows/pwa-cloudflare.yml` se déclenche : il reconstruit la PWA
   (`npm --prefix web run build` avec `VITE_PWA=1` et `VITE_GOOGLE_TOKEN_PROXY`,
   `VITE_GOOGLE_CLIENT_ID`) et redéploie le Worker (`npx wrangler deploy`) avec le
   nouveau `web/dist/` en assets.
3. `https://worklogs-google.cocodexcocoder.workers.dev/` est instantanément à jour
   (cache de Cloudflare sur `sw.js` et `index.html`, cf. `web/src/sw-template.js` — la PWA
   vérifie elle-même la disponibilité d’une version fraîche au chargement).

Configuration requise (à faire une fois, hors git) :

- Cloudflare : `npx wrangler login`, déploiement initial manuel décrit dans
  `docs/08-GOOGLE-DOCS.md « Relais de jetons »`.
- GitHub → Settings → Secrets and variables → Actions → **secrets** :
  `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`.
- GitHub → Settings → Secrets and variables → Actions → **variables** :
  `GOOGLE_TOKEN_PROXY_URL` = `https://worklogs-google.cocodexcocoder.workers.dev`
  (optionnel si déjà défini dans le Worker).

La variable de dépôt `GOOGLE_WEB_CLIENT_ID` (ou son équivalent secret) est lue par le
build pour injecter l’ID du client « Web » dans la PWA (public par nature).

**État au 2026-11-12.** Le workflow est vert sur `master`, déploiement compris ; les deux
secrets Cloudflare ci-dessus existent. « PWA Cloudflare » (concurrency `pwa-cloudflare`) et
« PWA » (artefact Pages, concurrency `pages`) ne s’annulent pas.

## Ce qui reste à faire

0. **Une course encore ouverte dans la recette desktop.** Dans le test « document riche… »
   de `desktop/e2e/desktop.spec.ts`, le titre relu valait `"Sans titrere"` au lieu de
   `"Sans titre"` sous contention CPU le 15/09.

   **Recherche et remplacement corrigés le 10/12.** Après **Annuler**, le focus différé de
   Tiptap reprenait la main sur le champ **Remplacer par** pendant la saisie de « Salut ».
   Le texte arrivait dans l’éditeur et le clic suivant appliquait l’ancienne valeur du champ.
   La recette capture et rejoue ce frame. **Annuler** et **Rétablir** rendent le focus
   immédiatement avec `editor.view.focus()`, puis défilent vers la sélection restaurée.
   [Trace du parcours navigateur](https://github.com/timotheegrollier/work-logs/actions/runs/48574514257)

   **Course du plan corrigée le 16/09.** Le run `35106209108` conservait déjà les deux
   textes fusionnés avant le rechargement. Tiptap `focus()` programme un callback dans
   `requestAnimationFrame` : il pouvait remettre la sélection ProseMirror au début
   après `End`, avant l’événement natif `selectionchange`. Une sonde déterministe
   rejoue cet ordre : offset DOM **17 → 0** avant correction, **17 → 17** après.
   Le clic du plan sélectionne maintenant le titre puis rend le focus immédiatement
   via `editor.view.focus()`. Test dédié sans délai ni retry ; les deux réessais
   de la recette titres 4–6 ont été retirés. Les anciennes sondes ci-dessous
   mesuraient la bonne position **avant** son écrasement différé.

   Mesures déjà faites, à ne pas refaire : 36 répétitions bridées à 1 cœur après le lot
   contre 18 avant — **aucune différence significative**, le signal « 2 contre 0 » initial
   était du bruit. Deux hypothèses de mécanisme ont été **infirmées par sonde** : le focus
   est bien dans l'éditeur immédiatement après le clic du plan, et la sélection DOM est
   bien posée (offset 0 → 17 après `End`, 3/3). La recette `titres 4–6` était déjà flaky
   sur master avant le lot (run `34968387999`, commit `4c9f506`, rattrapée au retry #1).

   Les trois symptômes avaient été observés avec un enchaînement **sous le frame** — remplir un champ et cliquer dans
   la même milliseconde, presser `End` dans le frame du clic — que Playwright produit et
   qu'un humain ne produit pas. C'est pourquoi la v0.12.0 a été publiée malgré elles.
   **Ce n'est pas une preuve qu'elles sont inatteignables à la main.**

   Pour le symptôme du titre, instrumenter chaque `update({title})` et son horodatage dans
   une build de recette sous contention. Les traces des runs CI en échec restent disponibles
   14 jours (`gh run download <id> -n test-reports`).

1. Étendre la conversion Google pour les tableaux, images, retraits personnalisés,
   commentaires et suggestions, avec tests de conservation. Ne jamais retirer les
   refus pour faire passer un import : plusieurs onglets du document réel contiennent
   des éléments encore incompatibles. La parité complète avec Google Docs n’est pas faite.
2. Publication de ce lot : faite depuis (version courante dans `package.json`).
3. Recette manuelle sur une vraie session graphique : icône, dialogues système (« Enregistrer
   sous »), impression et persistance après fermeture ; mise à jour intégrée sur Fedora, non
   vérifiée. Sur Mint, la commande de la mise à jour intégrée (`pkexec` + `apt-get`) a installé
   la 0.72.0 le 2026-11-06, la 0.73.0 le 2026-11-09 et la 0.75.0 le 2026-11-12
   (`/var/log/apt/history.log`). Les corrections de focus/polkit viennent de v0.7.3–v0.7.4.
4. Licence UNLICENSED et signature des dépôts restent ouverts.
5. Express reste en 4 : la migration en 5 casse les téléchargements ; lot distinct.

## 1. C'est quoi ?
Un journal de travail local. On y **écrit** ce qu'on a fait (Markdown, belle mise en page,
impression PDF propre) et on y **suit** ses tâches. Tout tient sur un écran : journal à
gauche (notes et tâches, une bascule, §102), écriture au centre. Ni onglet ni routeur ; aucun compte requis en local. Google Drive est facultatif.

## 2. Reprise en 3 commandes
```bash
cd /home/timo/WorkLogs
npm run install:all     # une seule fois
npm run dev             # API :8410 + web :8411 → http://localhost:8411
./scripts/check.sh      # recette complète, doit finir par « CHECK OK »
```

## 3. Où est le code
```
WorkLogs/
├── api/
│   ├── src/db.js        schéma V2, migration V1→V2, données d'amorçage
│   ├── src/app.js       createApp({db, uploadDir, staticDir}) — toutes les routes
│   ├── src/server.js    ouvre la base, écoute, sert web/dist en prod
│   └── test/            tests node:test : API, migrations et Drive
├── web/src/
│   ├── App.tsx          l'écran : en-tête + 3 colonnes
│   ├── lib.ts           types, client API, helpers purs
│   ├── markdown.ts      marked + DOMPurify
│   ├── autosave.ts      cadence d'enregistrement automatique
│   ├── components/      EntryList · EntryEditor · RichEditor · GoogleDocsEditor · GoogleDrive ·
│   │                    DocumentTabs · TaskBoard · ProjectBar · UpdateBar · Logo
│   ├── styles.css       thèmes clair/sombre, typographie du document, feuille d'impression
│   └── *.test.ts(x)     tests vitest : gestes, sauvegarde, recherche riche et Drive
├── desktop/
│   ├── main.mjs         fenêtre Electron, protocole worklogs://, téléchargements, impression
│   ├── server.mjs       API + SQLite sur port éphémère local, protégés par jeton
│   ├── update.mjs       format installé, pré-vol PackageKit, installation pkexec, electron-updater
│   ├── google.mjs       OAuth desktop, trousseau, appels Google
│   ├── google-view.mjs  vue Google Docs isolée dans le canevas : adresses, navigation, fermeture
│   ├── preload.cjs      bridge minimal : fermeture après sauvegarde, vue Google, fichiers, partage, mises à jour
│   ├── test/            tests node:test (serveur + mises à jour + OAuth + vue Google)
│   └── e2e/            19 parcours Playwright (sources ou paquet via WORKLOGS_EXECUTABLE)
├── e2e/                 115 parcours Playwright (web)
├── oauth-proxy/         Worker Cloudflare : relais de jetons Google + PWA (8 tests)
├── relay/               relais du dossier partagé sur la VM : unités, mise à jour (11 tests)
├── scripts/             check.sh · backup.sh · stop.sh · stage-desktop · verify-package ·
│                        check-release · release-notes · blockmap · dépôts · PWA  (+ 46 tests)
├── .github/workflows/   ci.yml · release.yml · repos.yml · pwa.yml · pwa-cloudflare.yml
└── docs/                cette doc
```

## 4. Ce qui a changé depuis la V1 (2026-09-11)
| V1 | V2 |
|---|---|
| 7 onglets (Dashboard, Kanban, Todos, Agenda, Docs, Fichiers, Projets) | **1 écran** |
| 5 tables, tâches à 13 colonnes façon Jira | 4 tables, tâches à 9 colonnes |
| 4 statuts, 4 priorités, 5 types de tâche | 3 statuts, épingle oui/non |
| Markdown maison en 10 lignes de regex | marked + DOMPurify (tableaux, code, cases à cocher) |
| Enregistrement par bouton | enregistrement automatique + `Ctrl+S` |
| Aucun test | recette complète `./scripts/check.sh`, dont Google/éditeur riche |
| Agenda séparé | supprimé — un événement est une entrée datée |

La migration est automatique et **sans perte** : les docs, les événements et les descriptions
de tâches V1 deviennent des entrées de journal. Elle tourne à la première ouverture de la base.

## 5. Données
- `api/data/worklogs.db` (+ `-wal`, `-shm`) — non versionnée.
- `api/data/uploads/` — non versionné (sauf `.gitkeep`).
- Amorçage : 2 projets, 1 entrée « Comment ça marche », 3 tâches — seulement si la base est vide.
- Sauvegarde : `./scripts/backup.sh`. Export JSON : bouton « Exporter » ou `GET /api/export`.

## 6. Check-list de prise en main (15 min)
1. `./scripts/check.sh` → doit finir par `CHECK OK`. Si ce n'est pas le cas, s'arrêter là et
   régler ça d'abord : c'est le filet de tout le reste.
2. Ouvrir <http://localhost:8411>, créer une entrée, taper du Markdown, `Ctrl+P`. Dix minutes
   d'usage réel valent mieux que toute la doc.
3. Lire `AGENTS.md` (les règles) puis `05-DECISIONS.md` (**pourquoi** c'est comme ça).
4. Ouvrir `04-RECETTES.md` à la recette qui correspond à la tâche à faire.
5. Travailler par petits diffs : le test d'abord, `check.sh` vert à la fin.

### La doc, dans l'ordre
| Fichier | À lire quand |
|---|---|
| `00-HANDOVER.md` | en arrivant (ce fichier) |
| `AGENTS.md` · `CLAUDE.md` | avant la première modification |
| `05-DECISIONS.md` | avant de proposer quoi que ce soit de nouveau |
| `04-RECETTES.md` | au moment de faire |
| `01-ARCHITECTURE.md` | pour le schéma de base, l'API, la carte du front |
| `02-DEV.md` | pour les tests, les conventions, les pièges |
| `03-UTILISATION.md` | pour comprendre l'usage attendu côté utilisateur |
| `07-RELEASES.md` | **avant toute publication** : pas à pas, vérifications, remèdes, pièges vécus |
| `06-DESKTOP-CICD.md` | référence du pipeline CI/CD (workflows, durées, secrets, défauts D1 à D16) et dossier technique du desktop : Electron, packaging, bugs résolus |
| `08-GOOGLE-DOCS.md` | documents riches/Drive : fonctionnement, configuration, limites et recette réelle validée |
| `09-RELAIS.md` | relais du dossier partagé pour la PWA : installation, mise à jour automatique, dépannage |

## 7. Pistes suivantes (non engagées)
Recherche plein texte FTS5 · import du JSON exporté sur le desktop (la PWA l'a déjà) · modèles d'entrée (compte rendu, décision) ·
export PDF sans passer par l'impression · rappels sur échéance.

## 8. Machine
Linux Mint 22.3 · Node v24.20.0 (comme `.nvmrc`) · npm 11.19.0.
L'application ne tourne dans aucun conteneur ; Docker/Podman ne sert qu'à **essayer les paquets**
dans des images jetables (`scripts/test-linux-package.sh`, et la matrice de `ci.yml`).
Services web lancés en `screen` (`wl-api`, `wl-web`) — ils ne survivent pas au redémarrage.
