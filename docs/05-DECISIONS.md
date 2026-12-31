# 🧭 WorkLogs — décisions

> Desktop **publié** depuis la 0.2.0, version courante dans `package.json` :
> [dossier technique](06-DESKTOP-CICD.md), [process de release](07-RELEASES.md).

## Extension desktop, demandée le 2026-09-11

L’utilisateur demande Mint, Fedora, AppImage et une pipeline de tests/releases. Il a
explicitement approuvé **Electron 44.3.0 + electron-builder 26.15.3**. Ce choix réutilise
React, Express et `node:sqlite` en embarquant Chromium/Node. Le coût est un paquet plus
volumineux ; l’utilisateur final n’a pas de runtime Node à installer.

Les données desktop restent dans un dossier utilisateur, hors paquets. Une origine stable
`worklogs://app` conserve le thème malgré le port privé variable. Le jeton reste dans le
main ; le bridge IPC se limite à la fermeture après sauvegarde.

Docker sert **uniquement à essayer les installations**, jamais à lancer l'application : la
décision historique « pas de Docker » portait sur l'exécution, elle tient toujours. Les
décisions sur les trois étages de tests décrivent le socle web ; le desktop en ajoute deux
(tests serveur `node:test` et parcours Electron).

Le lot a été mené en trois temps : interrompu une première fois pour sauvegarde sur GitHub,
repris par un second agent qui a débloqué `check.sh` et validé les paquets sur les trois
cibles CI, puis mené jusqu'à la publication continue (19 releases, `v0.2.0` → `v0.6.12`).
Détail dans [06-DESKTOP-CICD.md](06-DESKTOP-CICD.md). Trois décisions techniques en ont
découlé, valables tant qu'Electron et Ubuntu se comportent ainsi :

- **Observer `will-download` sur `session.defaultSession`, pas `page.waitForEvent('download')`,
  dans les tests desktop.** Pour un téléchargement servi par un protocole personnalisé
  (`protocol.handle`), l'API haut niveau de Playwright ne voit jamais l'événement, alors que
  le téléchargement fonctionne réellement côté Electron. Ne pas revenir à `page.waitForEvent`
  en pensant « corriger » le test.
- **Construire nous-mêmes l'en-tête `Content-Disposition` (`attachmentHeader` dans `app.js`)
  plutôt que `res.download()`.** La bibliothèque sous-jacente n'émet `filename*=UTF-8''…`
  que si le nom n'est pas représentable en Latin-1 — jamais le cas des accents français —
  et Electron ne décode correctement ni l'un ni l'autre format pour un téléchargement via
  protocole personnalisé. `desktop/main.mjs` relit cet en-tête lui-même pour corriger le nom
  proposé dans la boîte de dialogue de sauvegarde.
- **Dépendance Debian `'libasound2t64 | libasound2'`, pas `libasound2` seul.** Sur Ubuntu
  24.04/Mint 22.x, `libasound2` (virtuel) peut être satisfait par `liboss4-salsa-asound2`, une
  couche de compatibilité OSS incomplète qui empêche l'application de démarrer
  (`undefined symbol`). Un bug Ubuntu connu, pas une erreur de configuration locale.

Ces trois points, et le détail complet des investigations, sont dans `06-DESKTOP-CICD.md`.

## Onglets Google : modifications ciblées et objets natifs conservés

**Décision (2026-09-15).** Ouvrir un fichier Drive charge tous ses onglets sous une
seule ligne du journal. Ils se parcourent dans une liste verticale à côté du texte.
Les tâches se replient pour laisser de la place et restent accessibles.

La synchronisation compare les paragraphes/cellules avec la révision Google et envoie
seulement les insertions, suppressions et styles modifiés. Les indices viennent de
la réponse Google courante. Les écritures partent de la fin vers le début. Commentaires,
objets et styles non représentés restent dans Google. Un élément natif ne bloque plus
tout l’onglet : son repère reste conservé pendant l’édition du texte autour.

**Pourquoi.** L’ancien import en texte simple perdait la structure des tableaux et
rendait la synchronisation impossible. Enlever simplement les refus aurait effacé
le contenu du vrai document. Les patches évitent cette réécriture globale.

**Limites.** Menus déroulants, images, suggestions et changements de structure des
tableaux passent encore par Google Docs, via le lien vers l’onglet exact. Une opération
incompatible conserve le brouillon et explique quoi faire ; elle n’est jamais annoncée
enregistrée sur Google. Les anciennes copies aplaties modifiées nécessitent une copie
locale puis un rechargement, sans conversion automatique destructive.

**Validation.** Tests d’indices UTF-16, objets, tableaux, suggestions, révisions et
brouillons ; aller-retour Google réel détaillé dans `08-GOOGLE-DOCS.md`.

## Sauvegarde JSON Drive : fichier applicatif, remplacement explicite

**Décision (2026-09-17).** WorkLogs enregistre l’export JSON comme un vrai fichier `.json`
dans Drive, avec `appProperties` dédiées, puis permet de le restaurer sur une autre installation
connectée au même compte. La restauration remplace la base locale dans une transaction après
confirmation ; elle n’est jamais une synchronisation destructive automatique.

**Pourquoi.** Un Google Docs peut réécrire ou transformer le contenu et ne garantit pas un aller-retour
exact. `drive.file` suffit pour les fichiers créés par WorkLogs et conserve le contrôle par le fournisseur.
Le JSON conserve projets, entrées riches, tâches, associations et liens vers les onglets Google.

**Ce que ça coûte.** Les octets des pièces jointes locales ne sont pas dans cet export : le fichier
Drive conserve leurs métadonnées, mais la copie complète `scripts/backup.sh` reste nécessaire pour
migrer aussi les fichiers. Une restauration demande une confirmation claire et valide tout le document
avant d’écrire.

---

Pourquoi c'est comme ça. À lire avant de proposer une « amélioration » : la plupart des choses
qui manquent manquent **exprès**.

Format : la décision, la raison, ce qu'elle coûte, et à quelle condition la rouvrir.

---

## 1. Un seul écran, pas de navigation

**Décision.** Journal à gauche, écriture au centre, tâches à droite. Ni onglet, ni menu, ni
routeur.

**Pourquoi.** La V1 avait sept onglets (Dashboard, Kanban, Todos, Agenda, Docs, Fichiers,
Projets) dont trois affichaient la même liste de tâches sous trois formes. Documenter son
travail demandait de savoir *où* aller ; noter une tâche pendant qu'on écrit demandait de
quitter ce qu'on écrivait. Sur un seul écran, écrire et organiser se font sans se déplacer.

**Ce que ça coûte.** Au-delà d'une cinquantaine d'entrées, la colonne de gauche devient longue.
La recherche et le filtre projet compensent ; c'est le prix accepté.

**Quand la rouvrir.** Si la colonne de gauche devient inutilisable en usage réel. La réponse
serait alors un regroupement par mois repliable — **pas** un onglet.

**Rouverte sur téléphone (2026-10-29, §53).** Les trois zones empilées faisaient une page de
4 000 px : sur téléphone seulement, la barre du bas montre une zone à la fois. Le desktop et
la tablette gardent l'écran unique.

**Révisée le 2026-11-26 (§102).** Journal et tâches partagent la colonne de gauche, avec une
bascule « Notes | Tâches » ; l'écriture prend la place de l'ancienne colonne de droite.

---

## 2. Ce qui a été retiré en V2, et pourquoi

| Retiré | Raison | Ce qui le remplace |
|---|---|---|
| Onglet **Agenda** (table `events`) | un événement noté nulle part ailleurs, jamais relu | une **entrée datée** — c'est le même geste |
| **Types Jira** (task/bug/story/epic/subtask) | cinq catégories pour un usage mono-personne | rien : le titre suffit |
| **4 priorités** (basse/moyenne/haute/urgente) | personne ne distingue « basse » de « moyenne » | l'**épingle** ★, binaire |
| **4 statuts** (todo/in_progress/review/done) | « revue » n'a de sens qu'à plusieurs | 3 colonnes : à faire / en cours / terminé |
| **Estimation en heures** | jamais remplie | rien |
| **`parent_id`** (sous-tâches) | exposé nulle part dans l'interface | rien ; des cases à cocher dans une entrée font le travail |
| Onglet **Fichiers** | fichiers flottants, rattachables à trois choses | pièces jointes **d'une entrée**, à côté du texte qu'elles illustrent |
| Onglet **Dashboard** | recopiait les autres onglets | le résumé de la semaine dans l'en-tête |

**Rien n'a été perdu** : la migration convertit les docs, les événements et les descriptions de
tâches en entrées de journal (`api/test/migration.test.js` le vérifie ligne à ligne).

**Quand rouvrir.** Sur un manque constaté à l'usage, pas sur une intuition. Une priorité
supplémentaire coûte un champ, un contrôle, un tri, un test et une ligne de doc — pour un gain
réel à démontrer.

**Réouverte le 2026-09-18** (demande d'usage : distinguer l'important dans la colonne).
Trois niveaux seulement (`low`/`normal`/`high`, défaut `normal`) — pas quatre : la leçon
« basse vs moyenne » tient toujours. Pas de tri automatique : l'ordre reste celui du
glisser-déposer, l'épingle reste la mise en avant. Migration additive, anciens exports
sans priorité restaurés en « normale ».

---

## 3. Le code n'a pas rétréci — et c'est normal

| | V1 | V2 |
|---|---|---|
| Code applicatif (lignes non vides) | 1 084 | 1 403 |
| Tests | 0 | 1 298 |
| Écrans | 7 onglets | 1 |
| Tables | 5 | 4 |
| Colonnes de `tasks` | 13 | 10 (priorité réintroduite le 2026-09-18, §2) |

La V2 est plus simple **à utiliser** et plus verbeuse **à lire**. Ce qui a grossi :

- la **migration V1→V2** (74 lignes) — code jetable, supprimable dès qu'aucune base V1 ne
  traîne, ainsi que le test qui va avec ;
- l'**amorçage** (45 lignes) — le mode d'emploi affiché à la première ouverture ;
- la **validation serveur** systématique, qui n'existait pas ;
- l'**enregistrement automatique**, les **pièces jointes**, les **deux thèmes**, la **feuille
  d'impression**.

Réduire le nombre de lignes n'était pas l'objectif ; réduire le nombre de décisions à prendre
pour écrire une note, si.

---

## 4. `/api/state` : un seul appel de lecture

**Décision.** Une requête renvoie projets + entrées (titre et extrait seulement) + tâches +
compteurs. Le front la rejoue après chaque mutation.

**Pourquoi.** Le front n'a aucun cache à tenir cohérent, aucune invalidation à raisonner :
il affiche ce que le serveur vient de dire. C'est ce qui permet à `App.tsx` de tenir en
159 lignes sans bibliothèque d'état.

**Ce que ça coûte.** Chaque mutation entraîne un aller-retour complet. Sur une base locale de
quelques centaines de lignes, c'est de l'ordre de la milliseconde.

**Quand la rouvrir.** Si `/api/state` dépasse quelques dizaines de millisecondes. La réponse
serait la pagination des entrées, pas un cache côté client.

---

## 5. Enregistrement automatique, pas de bouton

**Décision.** Six cents millisecondes après la dernière frappe, l'entrée part. `Ctrl+S` force.

**Pourquoi.** Un bouton « Enregistrer » est une occasion de perdre son texte. L'indicateur
« Enregistré / Enregistrement… / Échec » garde l'information visible sans réclamer un geste.

**Ce que ça coûte.** Pas d'annulation : ce qui est effacé est enregistré effacé. `./scripts/backup.sh`
est le filet.

**Le piège qu'il a fallu traiter.** `EntryEditor` est monté avec `key={entry.id}` : changer
d'entrée **remonte** le composant, donc un brouillon non enregistré ne peut pas atterrir sur
l'entrée suivante. Sans cela, cliquer vite d'une entrée à l'autre écrasait la mauvaise. Un test
dédié le verrouille (`ne remonte pas le brouillon d'une entrée sur une autre`).

---

## 6. `marked` + `DOMPurify` plutôt que du fait-maison

**Décision.** Deux dépendances (~35 Ko) pour le rendu Markdown.

**Pourquoi.** La V1 rendait le Markdown avec dix lignes d'expressions régulières : pas de
tableaux, pas de blocs de code, pas de liens, pas de cases à cocher. Or « documenter avec une
belle mise en page » est la raison d'être de l'application — c'était le mauvais endroit où
économiser une dépendance.

**Pourquoi DOMPurify en plus.** Le HTML produit part dans `dangerouslySetInnerHTML`. Rien
n'empêche de coller du HTML dans une entrée. Trois tests couvrent l'assainissement
(`<script>`, attributs `onerror`, liens `javascript:`).

**Ce que ça coûte.** Deux dépendances à suivre. C'est le seul endroit où on a accepté d'en
ajouter au socle web.

---

## 7. Les tests du front tapent sur la vraie API

**Décision.** `web/src/test/server.ts` démarre `createApp()` sur une base jetable et détourne
`fetch`. Aucun faux serveur, aucune réponse simulée.

**Pourquoi.** Un faux serveur dérive du vrai sans prévenir : les tests restent verts pendant que
l'application casse. Ici, changer le contrat de l'API fait échouer les tests du front
immédiatement.

**Ce que ça coûte.** `npm test` prend une vingtaine de secondes au lieu de trois, et le front
dépend du code de l'API **en test seulement** (`vite.config.ts` la marque externe pour que Node
la charge telle quelle).

---

## 8. Trois étages de tests, chacun pour ce qu'il sait faire

| Étage | Ce qu'on y met | Ce qu'on n'y met pas |
|---|---|---|
| `api/test/` (node:test) | règles métier, validations, intégrité de la base, migration | rien qui concerne l'affichage |
| `web/src/*.test.tsx` (vitest + jsdom) | parcours complets, état, rendu Markdown | ce qui dépend d'une vraie mise en page |
| `e2e/` (Playwright) | glisser-déposer, envoi et téléchargement de fichier, impression, persistance après rechargement, styles calculés | ce qui se teste plus vite en dessous |

jsdom ne calcule pas de mise en page : tout ce qui touche à `getComputedStyle`, au glisser-déposer
natif ou à l'impression **doit** monter en e2e.

---

## 9. SQLite via `node:sqlite`, sans compilation

**Décision.** Le module natif de Node (≥ 22.5), synchrone.

**Pourquoi.** Zéro compilation, zéro service à lancer : `npm install` puis `npm run dev`. Le
fichier `worklogs.db` se copie, se sauvegarde, se lit avec Python.

**Ce que ça coûte.** Une API synchrone, donc bloquante : parfait pour un poste unique, à ne
jamais exposer à du trafic. Un avertissement « ExperimentalWarning » au démarrage — normal.

---

## 10. Pas d'authentification

**Décision.** Aucun compte, aucune session. CORS ouvert.

**Pourquoi.** L'application n'écoute que sur `localhost`, pour une personne.

**Quand la rouvrir.** Le jour où elle serait exposée au réseau. Ce jour-là, l'authentification
n'est pas une option mais un prérequis, et CORS doit être refermé dans le même mouvement.

---

## 11. Express 4 conservé, pour l'instant

**Décision.** Ne pas passer à Express 5 dans le lot V2.

**Pourquoi.** Express 4 entraîne `qs` avec deux avis de sécurité modérés. Sans effet ici :
localhost, mono-utilisateur, aucune entrée non fiable. Changer de version majeure au milieu
d'une refonte, c'est mélanger deux sources de panne.

**Quand la rouvrir.** Dans un lot dédié, avec `./scripts/check.sh` comme filet. Points à
vérifier : les motifs de route (`app.get(/.*/)`), `req.query` devenu non modifiable, le
middleware d'erreur.


## 12. Documents riches intégrés et Drive facultatif — 2026-09-14

**Demande explicite.** Ouvrir/éditer des documents Google dans WorkLogs. L’utilisateur
retient l’éditeur intégré et approuve Tiptap 3.31.3 avec les extensions d’`AGENTS.md`.
Le principe « sans cloud » devient « local par défaut, Drive facultatif ».

**Décision.** Nouveau document riche dans le journal existant, sans onglet ni routeur.
Les anciennes entrées restent en Markdown. Sauvegarde locale via la même file
`Autosave`, JSON validé côté serveur, copie locale incluant les fichiers.

**Google.** OAuth desktop avec PKCE, navigateur système et trousseau Linux, scope
`drive.file`. API disponibles seulement dans le serveur desktop protégé. Synchronisation
manuelle explicite, révision requise et refus des contenus incompatibles avant écriture.
Pas de conversion globale Markdown ni de promesse de parité avec l’éditeur Google.

**Recette réelle validée le 14/09.** OAuth était déjà configuré, mais Drive API et Docs API
étaient désactivées. Les réponses `SERVICE_DISABLED` doivent proposer l’activation de
l’API concernée, jamais être présentées comme un défaut de permission du document.
Après activation par l’utilisateur : liste, lecture, création, envoi, conflit et rechargement
réels réussis sur un document temporaire ensuite mis à la corbeille.

**Onglets Google.** Un document peut en contenir plusieurs, imbriqués. Un choix dans le
panneau Drive ouvre une entrée distincte pour chaque onglet, sans ajouter de navigation
à l’application. La clé de l’association devient `(document_id, tab_id)` ; la révision
reste celle du document et chaque opération transmet le `tabId`. Les autres onglets ne
sont pas réécrits. Un changement distant conserve la règle de conflit explicite.

**Éditeur.** Recherche/remplacement avec les primitives ProseMirror déjà installées,
recherche littérale entre marques, positions UTF-16, une transaction d’annulation,
limite de 2 000 décorations avec remplacement global désactivé au-delà. Les liens
s’éditent dans un formulaire intégré. Les commandes de tableau restent contextuelles.
Aucune dépendance supplémentaire. Configuration et limites : `08-GOOGLE-DOCS.md`.

## 13. La mise à jour in-app installe via `pkexec`, pas via `pkcon` — 2026-09-15

**Ce qu'on a essayé, et pourquoi ça ne pouvait pas marcher.** Trois versions de suite ont
tenté d'installer par une transaction PackageKit (`pkcon update worklogs`) : la 0.7.3 en
retirant `--noninteractive`, la 0.7.5 en réécrivant « y » sur l'entrée standard toutes les
500 ms. Les deux formes sont sans issue depuis une application graphique, reproduit sur
Linux Mint 22 dans une session Cinnamon dont l'agent polkit est bien enregistré :

```
printf 'y\n' | pkcon --cache-age 1 update worklogs
  → Erreur fatale: user declined simulation            (code 7, en 0,5 s)
pkcon --noninteractive --cache-age 1 update worklogs
  → État: Attente de l'authentification
    Erreur fatale: Failed to obtain authentication      (code 7)
```

Sans le drapeau, pkcon veut un **vrai terminal** pour sa confirmation et renonce seul.
Avec, il interdit à polkit d'afficher le moindre dialogue. Il n'existe pas de troisième
forme — c'est pourquoi ce chemin est fermé pour de bon, et documenté comme tel dans
`07-RELEASES.md` §8.

**Ce qui est en place.** `pkcon` garde ce qu'il fait bien : lire les mises à jour sans
demander d'autorisation (`refresh force` puis `get-updates`, action polkit
`system-sources-refresh` en `implicit active: yes`). L'installation passe à `pkexec` + le
gestionnaire natif — `apt-get install -y --only-upgrade worklogs`, `dnf upgrade -y
worklogs` —, l'outil précisément conçu pour demander l'autorisation à l'agent polkit de la
session puis exécuter en root. Chemins absolus obligatoires : `pkexec` nettoie
l'environnement. `Dpkg::Use-Pty=0` évite que dpkg noie la sortie sous des retours chariot.

**Pourquoi ça n'avait été vu par personne.** Les conteneurs de recette tournent en root,
sans polkit : ils ne peuvent révéler aucun de ces défauts, et rendaient les trois
tentatives « vertes ». La seule preuve qui compte ici est une vraie session graphique —
0.8.0 → 0.9.0 → 0.8.0 → 0.9.0, pré-vol et installation compris, sur la machine de
production.

**Le message d'erreur comptait autant que le mécanisme.** L'expression qui qualifiait
l'échec attrapait `declined`, donc « user declined simulation » était annoncé comme
« autorisation administrateur non accordée » — à quelqu'un à qui aucune fenêtre n'avait
rien demandé. Un diagnostic faux coûte plus cher qu'un message vague.
`isAuthorizationFailure` sépare les deux cas et un test l'ancre.

## 14. L'éditeur Google Docs est la vraie page Google, dans le canevas — 2026-09-15

**Le problème.** Le convertisseur maison est arrivé au bout de ce qu'il pouvait rendre.
Menus déroulants, images, suggestions actives, structure des tableaux : l'API Docs ne
fournit pas d'opération pour les modifier (§12 et `08-GOOGLE-DOCS.md`). Continuer à
élargir le sous-ensemble revenait à réécrire Google Docs. Le lien « Ouvrir dans Google
Docs ↗ » renvoyait l'utilisateur dans un navigateur — donc hors du seul écran.

**Décision.** Afficher la page Google elle-même dans la colonne centrale, comme une
`WebContentsView` de premier niveau que le rendu React positionne au pixel. Ce n'est
ni une `iframe` (Google les refuse), ni une `webview` (dépréciée, `will-attach-webview`
la bloque), ni une seconde fenêtre (l'application tient sur un écran). L'éditeur Tiptap
reste : « Copie locale » quitte Google, réimporte et redonne la main à WorkLogs.

**Ce qui est isolé.** Session `persist:google-docs` séparée, aucun preload, `sandbox`,
`contextIsolation`, `webSecurity`, pas de Node. La vue n'atteint jamais `worklogsDesktop`.
Navigation limitée à quatre hôtes Google en HTTPS, sans port ni identifiants dans l'URL ;
`/o/oauth2…` en est **exclu** pour que l'autorisation des API garde le navigateur système,
comme l'exige la politique OAuth de Google. Permissions refusées par défaut.

**La limite qu'on ne contourne pas.** Google refuse ses pages de connexion dans un
navigateur embarqué. WorkLogs ne déguise pas son `userAgent` pour y échapper : ce serait
contourner un contrôle de sécurité du fournisseur, et ça casserait au premier changement
de leur détection. Tant que la connexion d'un compte réel dans la vue n'a pas été faite,
ce chemin reste **non prouvé** — et c'est écrit tel quel dans `08-GOOGLE-DOCS.md`.

**Fusion plutôt que refus.** Jusqu'ici, toute modification distante bloquait l'envoi. Une
page Google éditée en direct rend ce refus permanent. `google-merge.js` fait une fusion à
trois versions sur le JSON normalisé : une correction locale et une correction distante
qui ne se touchent pas sont réconciliées, le même passage modifié des deux côtés reste un
conflit 409 avec le brouillon conservé. Conservateur exprès — une fusion silencieuse qui
se trompe coûte plus cher qu'un conflit à trancher.

**Une seule vue vivante.** Une page Google Docs affichée n'est pas un onglet inerte :
c'est une application qui continue de tourner, sans throttling puisqu'elle doit pouvoir
finir ses enregistrements. En garder une par document ouvert revenait à empiler des
sessions jusqu'à la fermeture de l'application. Ouvrir le document suivant libère donc
le précédent — mais par un `close({ waitForBeforeUnload: true })` : si Google signale un
enregistrement en cours, la vue survit et termine son envoi. Cette éviction ne pose
aucune question, parce que l'utilisateur n'a pas demandé la fermeture de ce document-là ;
seule une fermeture explicite (copie locale, fenêtre) affiche l'avertissement.

**Testable hors Electron.** `google-view.mjs` importe `electron` par défaut au lieu de ses
exports nommés : le module reste chargeable par `node --test`, donc ses contrôles
(adresse, navigation, dimensions, focus) ont de vrais tests unitaires et ne dépendent pas
d'un parcours graphique pour être vérifiés.

**Le clavier appartient à qui l'avait.** Une `WebContentsView` garde le focus même
masquée, réduite à zéro ou détruite : les frappes continuent d'y partir et les champs
WorkLogs — recherche, nouveau projet, nouvelle tâche — restent muets. Rien ne le rétablit,
sauf minimiser puis rouvrir la fenêtre, ce qui refait le choix de la cible et déguisait
donc le défaut en remède. `focusTarget()` tranche désormais en un seul endroit, testable :
la vue rend le clavier dès qu'elle cesse d'être visible, et au retour de la fenêtre elle ne
le reprend que si elle l'avait et qu'elle est encore affichée — jamais au détriment d'un
clic, qui a tranché avant nous. C'est la **deuxième** fois que ce piège mord ici : `ask()`
dans `main.mjs` le corrige déjà pour les dialogues natifs. Les tests automatisés ne le
voient pas tout seuls, Playwright injectant les frappes sans traverser cette couche : le
parcours de non-régression mesure donc `webContents.isFocused()` côté Electron.

## 15. L'aperçu des pièces jointes sert les mêmes octets en `inline` — 2026-09-18

**Le besoin.** Une pièce jointe ne pouvait qu'être téléchargée : `GET /api/files/:stored`
force `Content-Disposition: attachment`, donc cliquer sur le nom faisait sortir le fichier de
WorkLogs. Pour relire un PDF, une photo ou un compte rendu, il fallait ouvrir un autre
programme — l'application qui sert à relire son travail ne le montrait pas.

**Une seconde route, pas un changement de la première.** `GET /api/files/:stored/preview`
sert exactement les mêmes octets avec `Content-Disposition: inline` et le type MIME enregistré
à l'envoi. Modifier la route existante aurait été un piège : le nom RFC 6266 et le
téléchargement fonctionnent aujourd'hui, y compris en desktop, et tout casser pour un confort
d'affichage aurait été un mauvais échange. La route d'aperçu est additive ; le téléchargement
garde son comportement, et l'aperçu offre toujours un bouton **Télécharger**.

**Ce qu'on affiche, et ce qu'on annonce.** `web/src/file-preview.ts` classe la pièce jointe
sur l'extension **et** le type MIME : image, PDF et texte sont rendus par le navigateur, sans
dépendance ; les tableurs (`.xlsx`, `.ods`…) sont **annoncés** comme non affichables, avec le
téléchargement en solution. Décoder ces formats demanderait une bibliothèque (accord explicite
requis) et un rendu qu'on ne peut pas garantir fidèle : afficher du charabia serait pire que
de dire la vérité. Le `.csv`, lui, reste du texte et s'affiche très bien tel quel.

**Complété le 2026-09-22 : « Ouvrir avec… » et « Ouvrir dans Drive »** (sans dépendance).
Desktop : une **copie en lecture seule** sous le vrai nom, dans le dossier temporaire, est
confiée à `shell.openPath` (`desktop/open-file.mjs`). Jamais le fichier d'`uploads` lui-même :
une modification enregistrée dessus divergerait en silence de la copie Drive. Les types que
`xdg-open` exécuterait ou installerait (`.desktop`, `.sh`, `.AppImage`, `.deb`…) sont refusés.
PWA : feuille de partage (`navigator.share` avec le fichier), repli sur le téléchargement.
Fichier déjà sur Drive : lien `drive.google.com/file/d/<id>/view`, ouvert dans le navigateur.
L'aperçu intégré des tableurs (SheetJS) reste écarté : rendu non fidèle, dépendance ~1 Mo.

**Complété le 2026-09-24 : aperçu des `.docx`, toujours sans dépendance.** Un `.docx` est
un zip de XML : `DecompressionStream('deflate-raw')` et `DOMParser` suffisent
(`web/src/docx-preview.ts`, ~250 lignes). Rendu : titres (nom de style anglais canonique,
qui survit à « Titre1 »), paragraphes et alignement, gras/italique/souligné/barré, listes
imbriquées d'un seul tenant (numérotation continue), tableaux, liens http(s)/mailto,
images PNG/JPEG/GIF/BMP/WebP en `data:` (les CSP n'autorisent pas `blob:`). Écarté :
mise en page fine, en-têtes/pieds, zones de texte, EMF/WMF — l'aperçu le dit et renvoie
à « Ouvrir avec… ». Sécurité : éléments React seulement, jamais de HTML brut ; lien
`javascript:` ignoré ; bornes contre les archives piégées (5 000 entrées, 40 Mo par
entrée **vérifiés pendant la décompression**, 20 000 blocs). L'ancien `.doc` (binaire)
reste sans aperçu.

**Corrigé le même jour : « Ouvrir avec… » sans réponse sur le desktop.** `shell.openPath`
attend la fin de `xdg-open`, qui selon le bureau ne rend la main qu'à la fermeture de
l'application ouverte : « Error invoking remote method 'worklogs:open-attachment': reply
was never sent ». `xdg-open` part maintenant détaché (`launchDetached`) ; on répond après
1,5 s ou dès un échec immédiat (code de sortie), sans attendre la fermeture.

**Types dangereux neutralisés.** Un `text/html` ou un `image/svg+xml` servi en `inline` dans
notre origine deviendrait du code actif. La route d'aperçu les renvoie en
`text/plain; charset=utf-8` avec `X-Content-Type-Options: nosniff`.

**Deux backends, un seul chemin.** Le service worker PWA intercepte `/api/files/` et sert le
binaire IndexedDB : il distingue maintenant `/preview` pour poser `inline` plutôt
qu'`attachment`. `path.basename` continue d'empêcher toute traversée de répertoire côté
serveur, et un `/preview` sur un nom inconnu répond 404 comme le téléchargement.

## 17. Suggestions IA : clé personnelle, endpoint unique, jamais d'auto-envoi — 2026-09-19

**Le besoin.** Découper une tâche en sous-tâches pertinentes sans les taper :
clé gratuite AI Studio + `gemini-3.5-flash-lite`, validé en direct (81 tokens).

**Décision.** BYOK plutôt que keyless (Pollinations) : pas de tiers imposé par
défaut, pas de limite anonyme subie (1 appel/15 s), qualité maîtrisée — au prix
d'un collage unique dans Paramètres. Un seul client OpenAI-compatible (pas de
SDK) : l'endpoint Gemini parle ce protocole avec une clé AI Studio, et
OpenRouter/autres restent utilisables en changeant l'URL. Un clic = un envoi du
titre seul ; sans clé, les boutons expliquent au lieu d'appeler. Chrome Prompt
API écartée : Gemini Nano absent d'Android et d'Electron.

**La clé ne vit jamais dans le dépôt** (public : vol de quota, révocation).
Défaut local non versionné (`.env.local` ignoré) pour les essais, collage en
Paramètres en prod. Les documents riches n'ont pas le bouton en v1 : leurs
cases demanderaient une transaction ProseMirror dédiée, pas un pis-aller.

**La CSP desktop doit laisser passer l'hôte IA.** Le renderer appelle l'endpoint
en direct, mais le document est servi par le serveur local (`desktop/server.mjs`,
relayed tel quel par le protocole `worklogs://`) : `connect-src 'self'` coupait
l'appel et Suggérer échouait en « IA injoignable ». L'allowlist reste limitée à
`https://generativelanguage.googleapis.com` (verrouillé par test) : un endpoint
personnalisé reste inutilisable côté desktop — c'est le prix assumé pour ne pas
ouvrir `connect-src` en grand et garder la garde anti-exfiltration.

**Révisé le 2026-09-23 : modèle par défaut `gemini-2.5-flash-lite`, un seul secours.**
Suggestions et mise en page « ne fonctionnaient plus » : aucun bug, `gemini-3.5-flash-lite`
(comme les autres 3.x flash) était saturé chez Google — 503 « high demand » ou 45–50 s par
réponse, au-delà des 30 s de WorkLogs ; `gemini-2.5-flash-lite` répondait en 1,5 s. Donc :
nouveau défaut ; l'ancien défaut enregistré dans les réglages est relu comme le nouveau ;
sur l'endpoint Gemini seulement, si le modèle choisi répond 500/502/503/504 ou ne répond
pas à mi-délai, **un** essai avec `gemini-2.5-flash-lite` (borné, jamais de boucle) ; et
un délai dépassé s'annonce « modèle surchargé » au lieu de « hors ligne », qui accusait à
tort la connexion. Vérifié en réel : mise en page avec le 3.5 saturé = 15,8 s au lieu d'un
échec.

**Re-révisé le 2026-09-24 : retour à `gemini-3.5-flash-lite`, secours `gemini-3.1-flash-lite`.**
Testé en direct avec une clé neuve : `gemini-3.5-flash-lite` répond « OK » en 0,7 s,
`gemini-3.1-flash-lite` en 3,2 s, `gemini-3.5-flash` aussi (avec un budget ≥ 200 jetons,
sa réflexion consommant le reste) — mais `gemini-2.5-flash-lite` est refusé en 404
« no longer available to new users ». Le défaut et le secours de la 0.37.1 ne marchent
donc que pour les anciennes clés ; pour les nouvelles, tout échouait. La migration
silencieuse est abandonnée avec : un modèle enregistré est gardé tel quel (il peut
marcher pour une ancienne clé), et le select des Paramètres ne propose que les trois
modèles validés en réel, avec bouton de diagnostic.

**Révisé le 2026-09-24 (soir) : une chaîne de secours plutôt qu'un secours unique.**
« Modèle surchargé » à chaque fonction IA d'une procédure. Mesures réelles (clé gratuite,
trois passages) : les trois modèles du select (`3.5-flash-lite`, `3.5-flash`,
`3.1-flash-lite`) répondaient 503 « high demand » en ~0,5 s ou traînaient 20–60 s ;
`3-flash-preview` et `2.5-flash` répondaient 3/3 en ~3 s. Google sert les clés gratuites
en dernier : aucun modèle n'est sûr seul. Donc, sur l'endpoint Gemini : le modèle choisi,
puis `GEMINI_FALLBACK_MODELS` (du plus fiable au moins fiable), **chaque modèle une fois**,
tranche de ⅔ du délai par modèle, budget total 1,5 × le délai ; on passe au suivant sur
5xx, délai, 404 (modèle absent pour la clé), 429 (quota compté par modèle) ou réponse
vide ; on s'arrête net sur clé refusée ou hors ligne. Le secours qui a répondu passe en
tête 10 minutes (mémoire vive), pour que seul le premier appel paie un modèle qui traîne.
Budget des sous-tâches : 300 → 1 024 jetons (les modèles à raisonnement décomptent leur
réflexion ; à 300, la réponse revenait tronquée). Vérifié en réel : 18/18 réponses avec
`3.5-flash-lite` saturé, 4–7 s d'ordinaire. **Défaut → `gemini-3-flash-preview`** (demande
explicite, 0.41.1), en tête du select avec `2.5-flash` ; libellés honnêtes pour les autres.
L'ancien défaut **exact** (`3.5-flash-lite`), enregistré avec la clé par les Paramètres, est
relu comme le nouveau : sans ça, le changement ne toucherait personne. Tout autre choix
enregistré reste intact (pas de migration silencieuse d'un choix réel).

**Révisé le 2026-10-29 : 8 000 jetons pour les textes, et une réponse coupée est refusée.**
Une procédure tirée d'une entrée s'arrêtait au milieu d'une étape (« Accéder à ») : mise
en page, procédures et notes partaient avec 1 200–1 500 jetons pour un texte court, et la
réflexion de `gemini-3-flash-preview` s'y décompte. Le budget devient un plafond fixe,
`DOCUMENT_MAX_TOKENS` = 8 000, la valeur déjà envoyée pour les longs textes : aucun
fournisseur n'est exclu de plus. Et `finish_reason: "length"` rend « Réponse IA coupée
avant la fin » au lieu d'un texte tronqué présenté comme complet. Pas de modèle suivant
dans ce cas : il aurait le même budget (une réponse **vide** passe toujours au suivant).

**Révisé le 2026-11-19 : un classeur demande plus que 30 s, et un 5xx mérite un second essai.**
Une note entière à réécrire (jusqu'à 4 096 jetons) était coupée à 20 s par essai — les deux
premiers modèles expiraient, le budget total de 45 s était épuisé et l'assistant répondait
« surchargé » puis se repliait sur la recherche locale. L'assistant reçoit désormais
`CHAT_TIMEOUT_MS` = 45 s (⅔ = 30 s par essai, 67 s en tout). Et quand **toute** la chaîne a
répondu 5xx, un seul nouvel essai du modèle choisi part une seconde plus tard, avant le
message d'échec : une pointe de charge dure souvent quelques secondes. Jamais pour un suivi
automatique, jamais après un délai dépassé ou un 429 (rien ne changerait), et le nombre
d'essais reste borné (une chaîne, puis un). Tests : `ai-suggest.test.ts` (nouvel essai et
reprise), `ai-chat.test.ts` (le repli garde son motif).

**Révisé le 2026-11-09 : chaîne et dépense, voir §77.** `gemini-3.5-flash`, routé vers
`gemini-3.6-flash`, quitte la chaîne et `gemini-3.8-flash` y entre ; les modèles déjà mesurés
gardent leur ordre. **Tester la connexion** n’interroge plus que le modèle affiché, un suivi
automatique essaie deux modèles au plus, et un plafond quotidien par appareil refuse tout appel
au-delà. « Jamais d’auto-envoi » reste vrai, hors suivi activé (§64).

## 16. L'en-tête mobile se réorganise, sans hamburger — 2026-09-18

**Le besoin.** Sur un Pixel 9a (412 px), la barre entassait logo, version, recherche,
thème, panneaux, Exporter et Paramètres : tout se marchait dessus, cibles minuscules.
(Le lot a été rebasé sur v0.23.0, qui ajoutait le troisième panneau Écriture et le
bouton ⚙ Paramètres : quatre icônes en première ligne, trois boutons de panneaux.)

**Décision.** Réorganisation CSS seule, zéro JS : trois lignes (marque + icônes,
recherche pleine largeur, panneaux en trois grands boutons), cibles 44 px, version
masquée en mobile, Exporter et Paramètres en icônes à `aria-label` stable (noms exacts
inchangés). Pas de menu hamburger **pour l'en-tête** : les réglages ont déjà leur
dialogue ⚙ Paramètres, et les contrôles restants sont des interrupteurs de vue
instantanés — les enterrer dans un tiroir ajouterait état, focus et tests pour sept
contrôles qui tiennent en trois lignes une fois compactés.

**Ce que ça coûte.** Une ligne verticale de plus (~50 px) ; le contenu défilant
l'absorbe. Chaque icône mobile demande son `aria-label`, verrouillé par test.
Rouvrir si l'en-tête accueille un neuvième contrôle : ce sera le signe qu'il faut
sortir une action de la barre, pas d'y ajouter un tiroir.

## 18. Les procédures sont des entrées, pas une table — 2026-09-21

**Le besoin.** Rassembler par projet les modes d'emploi, documents et pièces jointes,
sans multiplier les concepts : une procédure s'écrit, s'imprime, se sauvegarde et se
synchronise exactement comme une entrée — parce que c'en est une (`entries.kind`,
`'note'` par défaut).

**Pas de nouvelle table.** Une table `procedures` aurait dupliqué le texte riche, les
pièces jointes, Google, la corbeille, le backup, l'outbox et la PWA. Le coût aurait été
une deuxième entrée sous un autre nom ; le gain, aucun. La colonne `kind` (migration
additive, défaut `'note'`) et le panneau `ProcedureList` (section repliable comme les
Archives, mêmes classes) suffisent : création, ouverture, suppression et archivage
passent par les chemins existants, et `/api/state` porte déjà tout l'écran — il expose
en plus `procedure_attachments`, les pièces jointes des procédures du filtre.

**Ce que ça coûte.** Un champ, une validation, un test par étage. Rouvrir si une
procédure doit un jour porter des données propres (étapes cochables persistées,
versionnage) : ce jour-là, une table fille liée à l'entrée vaudra mieux qu'un champ.

## 19. Connexion Google en un clic : client intégré, PWA sans secret — 2026-09-22

**Le besoin.** Brancher Drive exigeait de créer un client OAuth et de l'importer (desktop)
ou de coller ID + secret (PWA). Demande : « Se connecter avec Google », **facultatif**.
Ce n'est **pas** un verrou d'app : le §10 tient (desktop protégé par son jeton local,
PWA sur l'appareil) ; la connexion ne sert qu'à Drive et à afficher le compte.

**Client intégré, hors dépôt.** Le client « Application de bureau » vient des secrets CI
(`stage-desktop.mjs` écrit `google-default.json` dans le paquet). Google considère ce
secret comme non confidentiel pour une app installée, mais il reste hors de git (scanners,
rotation). L'ID du client Web est public par nature : variable de dépôt.

> **Corrigé le 2026-09-23 (§22)** : Google **refuse** d'échanger le code d'un client « Web »
> sans son secret, PKCE ou pas (`400 invalid_request — client_secret is missing`, mesuré
> contre la PWA en ligne). Le paragraphe suivant a cassé la connexion en un clic de la
> v0.35.0 à la v0.36.1 ; il reste pour l'historique.

**PWA sans secret.** Un client « Web » est confidentiel et la PWA est un site public :
publier son secret est interdit. Le flux utilise donc le code + PKCE (`response_type=code`)
et `access_type=offline`, sans secret dans le bundle ni dans l'échange du code. Quand Google
émet un `refresh_token`, il est conservé localement et renouvelle silencieusement le jeton
d'accès ; l'utilisateur ne reprend pas la session à chaque heure. Un ancien retour du flux
« jeton » (`response_type=token`) reste accepté pour ne pas casser les sessions déjà ouvertes,
mais ce flux ne peut pas être renouvelé. Un client personnel avec secret garde le même flux
code + PKCE, avec le secret envoyé uniquement à Google si le client l'exige.

**Identité minimale.** `openid email profile` en plus de `drive.file`, lus une fois via
`userinfo` pour l'affichage ; un échec n'empêche jamais Drive. **Avatar ajouté le 2026-09-22**
(demande explicite) : la CSP desktop autorisait déjà `img-src https:` ; seules les URL
`…googleusercontent.com` sont retenues, chargées en `referrerPolicy="no-referrer"`, avec
l'initiale sur une pastille si l'image échoue.

**Sauf pour le Picker (corrigé le 2026-10-29).** Le Picker desktop n'accepte que `drive.file`,
« qui ne peut être combiné avec aucun autre scope », et `prompt=consent`
([guide Google](https://developers.google.com/workspace/drive/picker/guides/overview-desktop)).
Depuis le 22/09, « Choisir des documents dans Drive » le demandait avec `openid email profile`,
et « Autoriser d'autres documents » (fenêtre Documents Google) n'ouvrait plus de Picker du tout
(`pick` oublié). Constat du 29/10 : aucun document autorisé dans le profil de Timo depuis le
16/09, et un document partagé avec son compte impossible à ajouter. Le Picker demande maintenant
`drive.file` seul, avec `login_hint` du compte connecté (choisir un fichier ne doit pas faire
passer la synchro sur un autre compte en douce) ; `userinfo` refusant ce jeton, le compte
affiché est relu par Drive (`about.get`, accepté avec `drive.file`). **Ne pas** remettre
`openid email profile` sur le Picker.

**Rouvrir si** Google refuse durablement les jetons de renouvellement pour les clients Web
publics, ou si un serveur WorkLogs hébergé apparaît (il pourrait gérer le renouvellement
côté serveur).

## 20. Synchro automatique par fusion, un seul fichier Drive — 2026-09-22

**Le besoin.** Connecté au même compte sur le PC et le téléphone, tout doit suivre sans
geste : à la première connexion d'un appareil, la sauvegarde du compte est chargée ; ensuite
chaque modification repart, tant qu'on est connecté. Choix validés : **fusion par élément**
(pas « dernier qui écrit gagne »), **PC et mobile**.

**Un seul fichier.** Le même `WorkLogs backup.json` que la sauvegarde manuelle, enrichi de
`deleted` (pierres tombales). Pas de fichier par appareil ni de journal d'opérations : Drive
reste lisible, restaurable à la main, et « Sauvegarder » devient simplement « synchroniser
maintenant » (plus jamais d'écrasement de ce que l'autre appareil a écrit).

**La fusion** (`api/src/sync-merge.js`, JS pur partagé, testé seul) : `updated_at` le plus
récent gagne par entrée, tâche, projet (les projets ont gagné `updated_at`) ; une suppression
gagne sur toute version antérieure, une modification postérieure ressuscite ; liens et pièces
jointes : union moins suppressions ; l'amorçage jamais modifié ne gagne jamais (sinon le
téléphone installé après le PC écraserait le mode d'emploi édité) ; deux copies locales du
même onglet Google : la plus récente reste. Pierres tombales purgées après 60 jours.

**Les moteurs.** Desktop : `api/src/google-sync.js`, dans le serveur (un middleware relance un
passage après toute écriture réussie, regroupée 4 s ; plus une minute ; application
transactionnelle via `restoreBackup`). PWA : `web/src/store/sync-web.ts` (signal de
`localApi`, 3 s ; minute ; retour sur l'onglet ; application *différentielle* et gardée :
une ligne modifiée pendant le passage n'est jamais écrasée, elle repart au passage suivant,
trois passages au plus). Le fichier distant n'est retéléchargé que si son `modifiedTime` a
bougé. L'écran se recharge quand la `revision` de synchro avance.

**Limites assumées.** Deux écritures simultanées du fichier : la seconde gagne sur Drive, mais
chaque appareil garde ses données et les renvoie au passage suivant — tout converge. Une
entrée ouverte dans l'éditeur n'est pas rafraîchie sous les doigts : la version distante
s'affiche à la réouverture ; si l'on continue d'écrire, la saisie (plus récente) gagne.
Pas de synchro en mode web/dev (`autoSync` seulement dans l'app desktop).

**Rouvrir si** la base dépasse ~10 Mo (le fichier entier circule à chaque changement) : il
faudra alors un fichier par appareil ou des deltas.

## 21. Documents Google dans leur propre fenêtre, menu du compte à la place de ⚙ — 2026-09-22

Le dialogue Drive mélangeait connexion, sauvegardes et liste des documents. Les documents ont
leur fenêtre (`GoogleDocuments.tsx`) ouverte depuis le menu du compte : ouvrir, ranger dans
un projet (toutes les copies-onglets du document), corbeille Google Drive (récupérable 30
jours, copie locale retirée), créer. Le menu du compte **remplace** le bouton ⚙ Paramètres,
même place et même taille : l'en-tête garde huit contrôles (§16 respecté). Déconnecté, il
reste l'accès aux Paramètres ; connecté, il montre l'avatar, l'état de synchro, et « Changer
de compte » (sélecteur de compte Google, `prompt=select_account`).


## 22. Relais de jetons pour la PWA (Cloudflare Worker) — 2026-09-23

**Le constat.** De la v0.35.0 à la v0.36.1, « Se connecter avec Google » échouait sur la PWA,
sans message : Google accepte l'autorisation, puis refuse d'échanger le code sans
`client_secret` pour un client « Application Web » (`400 invalid_request — client_secret is
missing`, mesuré le 2026-09-23 contre le client intégré ; avec un faux secret :
`401 invalid_client`). §19 supposait l'inverse ; les tests simulaient Google et ne pouvaient
pas le voir. Sans secret, seul le flux « jeton » aboutit : une heure, sans `refresh_token`.

**Le choix.** Un relais minuscule détient le secret : `oauth-proxy/worker.mjs`, Cloudflare
Worker sans dépendance. Il n'accepte que `POST /token` venant de la PWA (et de
`localhost:8411` en dev), et deux échanges : `authorization_code` (avec `code_verifier` et un
retour de la PWA) et `refresh_token`. Il ajoute le secret, rend la réponse de Google telle
quelle, ne stocke ni ne journalise rien ; `GET /` dit seulement si le secret est en place.
La PWA ne l'appelle que pour le client intégré (`VITE_GOOGLE_TOKEN_PROXY` au build) ; un client
personnel parle toujours à Google avec son propre secret. Sans relais ni secret, la PWA
repasse au flux « jeton » : la connexion en un clic ne peut plus casser de cette façon.
`wrangler` sert au déploiement via `npx`, sans entrer dans les dépendances.

**Pourquoi Cloudflare.** Gratuit (100 000 requêtes par jour, 10 ms de CPU par requête,
l'attente de Google non comptée ; la PWA en fait une à la connexion puis une par heure
d'usage), secret chiffré côté Cloudflare, pas de mise en veille. Écartés : Google Cloud Run
(carte bancaire exigée), Render (veille, 30 à 50 s au réveil), Apps Script (toujours
HTTP 200, 1 à 3 s par appel, aucun filtre d'origine).

**Limite assumée.** Un `refresh_token` volé sur l'appareil suffit, via le relais, à obtenir
de nouveaux jetons : le niveau d'un client public, comme le client desktop dont Google tient
le secret pour non confidentiel. Le filtre d'origine arrête les autres sites, pas un script
hors navigateur. Le secret, lui, ne quitte jamais Cloudflare.

**Rouvrir si** Google accepte un jour le code + PKCE sans secret pour les clients Web, ou si
le quota gratuit ne suffit plus.

## 23. IA dans les procédures : le Markdown comme pont — 2026-09-23

**Le besoin.** « ✨ Mettre en page » n'existait que pour les entrées Markdown ; une procédure
est un document riche (JSON de l'éditeur), les boutons IA y étaient masqués. Demande :
mise en page et « suggérer une procédure » dans l'éditeur de procédures.

**Le choix.** Le document riche part vers l'IA en Markdown (`rich-markdown.ts`,
`richToMarkdown`) et la réponse revient par `renderMarkdown` puis `generateJSON` de Tiptap,
avec **exactement** les extensions de l'éditeur (`rich-extensions.ts`, partagé), et passe
`validateDocument` du serveur avant d'être appliquée : ce qui s'affiche dans la proposition
s'enregistre. Liens et images hors des règles du serveur sont retirés (le texte reste), un
style que le serveur refuserait donne une erreur explicite plutôt qu'un enregistrement en
échec. Même relecture obligatoire que la mise en page Markdown : rien n'est écrit avant
« Appliquer », et rien si le contenu a changé pendant l'appel. « Suggérer une procédure »
remplace « Suggérer des sous-tâches » sur une procédure : l'IA garde ce qui est écrit, le
complète en étapes numérotées et écrit « à préciser » plutôt que d'inventer une valeur.

**Ce que ça coûte.** Le Markdown ne porte ni surlignage, ni couleurs, ni soulignement, ni
alignements : appliquer une proposition les remet à plat (la proposition le dit). Aucune
dépendance : `generateJSON` vient de `@tiptap/core`, déjà là.

**Pas pour les documents Google.** Leur JSON ne transite pas vers l'IA et n'est pas réécrit
en bloc : la synchronisation Google envoie des modifications ciblées (§ onglets Google).

**Rouvrir si** la perte de mise en forme gêne en usage réel : il faudrait alors faire
travailler l'IA en HTML, avec une validation plus fine.

## 24. En-tête allégé, journal en fil, cartes de tâche resserrées — 2026-09-24

**Le besoin.** « Retirer Exporter quand on est connecté à Google, et améliorer nettement
l'interface et l'ergonomie, desktop comme mobile. » L'en-tête portait dix contrôles, dont
des champs de largeur en pixels redondants avec les poignées ; l'éditeur empilait trois
boutons pleine largeur au-dessus du titre ; chaque tâche affichait « Normale » et deux
gros boutons pointillés.

**Décisions.**
- **Exporter** disparaît de l'en-tête quand une session Google est active (`connected` et
  non `expired`) : la synchro automatique (§20) garde déjà le fichier Drive à jour. Session
  expirée (PWA) ou pas de compte : le bouton revient, la sauvegarde reste possible.
- Les **largeurs au pixel près** passent dans Paramètres → Affichage (mêmes libellés
  accessibles). Les poignées (§ lot du 16/09) font le geste courant.
- Les **panneaux** deviennent un contrôle segmenté (même langage que Écrire / Lire) ; sur
  mobile, une **barre fixée en bas** — ce sont toujours des interrupteurs `aria-pressed`,
  pas des onglets : §1 et §16 tiennent (pas de hamburger, pas de mode). L'en-tête mobile
  perd ainsi une ligne.
- **Éditeur** : titre d'abord, puis réglages, puis une rangée de pastilles (tâche liée, IA).
  L'entrée locale n'est plus dans un `<details>` sans `<summary>`, qui affichait « Details ».
- **Tâches** : la priorité ne s'affiche que si elle s'écarte de la normale (§2 : trois
  niveaux, mais le défaut n'apprend rien) ; « ＋ Documents » et « ＋ Entrée liée » en pied de
  carte (noms accessibles inchangés).
- **Identité** : le journal devient un fil — une ligne relie les jours, un nœud par jour,
  plein pour aujourd'hui. C'est la seule signature ; le reste est plus calme (libellés en
  casse de phrase au lieu de petites capitales espacées, `--accent-solid` pour les aplats
  qui portent du blanc, pile de polices humanistes avant DejaVu Sans).

**Pas de police embarquée** : ce serait une dépendance (règle « zéro nouvelle dépendance »).
Le rendu dépend donc des polices du système ; à rouvrir si l'on accepte un fichier de police.


## 25. Dossier partagé : chacun son tour, sans perte — 2026-10-05

**Le besoin.** Les procédures et documents de l'équipe vivent dans un dossier du **TSE**
(serveur Windows), modifiés par les collègues dans Word et Excel, parfois LibreOffice ou
WorkLogs. Timo veut les modifier **des deux côtés**, dans WorkLogs, **chacun son tour** :
voir qui a le fichier, ne jamais écraser une version qu'il n'a pas vue, choisir en cas de
conflit, continuer hors ligne. Le poste Linux **monte le partage en SMB** (bureau ou VPN).
Un premier plan (export `.md` par presse-papier, pas de co-édition) a été écarté.

**Le choix.**
- **Le fichier du partage est la référence**, pas une copie importée. WorkLogs le lit par le
  montage, garde sur cet ordinateur chaque version **lue, envoyée ou mise de côté**
  (`<données>/shared-blobs`, adressées par empreinte SHA-256).
- **Brouillon d'abord, envoi explicite.** Le brouillon (le modèle de l'éditeur, en JSON)
  s'enregistre seul toutes les 600 ms, **sur cet ordinateur seulement** (§5 tient pour le
  local). Il ne part sur le partage que sur « Enregistrer sur le partage » ou `Ctrl+S` :
  les collègues ne voient jamais une version à moitié écrite.
- **Écriture gardée, sur place.** Le serveur ouvre le fichier en lecture-écriture, le relit
  par le même descripteur, compare son empreinte à la base du brouillon : différente → pas
  d'écriture, **conflit**. Sinon il tronque, écrit, `fsync`, puis relit pour vérifier. Sur
  place plutôt que fichier temporaire + renommage : on garde ACL NTFS, propriétaire et
  identité du fichier ; un renommage hériterait des droits du dossier. Une écriture
  interrompue n'est reprise que si le partage contient un **début** de nos octets.
- **Conflit : trois choix**, jamais automatique : garder ma version (la leur reste dans
  l'historique), prendre la leur (la mienne reste dans l'historique), garder les deux
  (`Nom (copie T. Grollier 2026-10-05 10h47).ext`, création exclusive à côté).
- **Les verrous informent ; seul Windows bloque.** WorkLogs lit le fichier propriétaire
  `~$…` de Word/Excel (nom de l'utilisateur Office) et le `.~lock.<nom>#` de LibreOffice ;
  le fichier s'ouvre alors en lecture seule (« Ouvert par Jean Dupont dans Word depuis
  10h42 »), avec « Écrire un brouillon quand même ». **Word et Excel ignorent les verrous
  des autres** : leur seul verrou est un fichier ouvert côté Windows, que le client CIFS
  Linux ne sait pas poser. Rien n'est perdu pour autant : l'envoi échoue tant que Windows
  tient le fichier (« envoi en attente », réessayé toutes les 30 s), et toute version
  enregistrée entre-temps est détectée par l'empreinte. Une fenêtre de quelques
  millisecondes reste entre la relecture et l'écriture ; la relecture après écriture la
  voit le plus souvent. La sonde d'écriture n'a lieu **qu'à l'envoi** : ouvrir en écriture
  pendant le sondage pourrait faire croire à Word que le fichier est pris.
- **Sondage, pas `inotify`** : il ne voit pas les modifications faites depuis le TSE. Le
  fichier ouvert est relu toutes les 5 s (fenêtre visible) et au retour du focus ; sans
  brouillon, la version du collègue s'affiche seule ; avec brouillon, un bandeau prévient.
  Empreinte recalculée seulement si taille ou date changent.
- **E/S bornées.** Un montage SMB figé bloquerait un appel `fs` des minutes. Tous les accès
  au partage passent par un `worker_threads` (`api/src/shared-io.js`) qui fait des appels
  synchrones sous délai (4 s, plus 1 s par Mo). Dépassement ou erreur réseau → disjoncteur
  ouvert, tout échoue aussitôt ; seule une sonde (toutes les 10 s) le referme ; un worker
  resté bloqué est abandonné (deux au plus, puis état « bloqué »). Le worker est `unref`
  **après** l'ajout de ses écouteurs (sinon il retient le processus) et lancé avec
  `execArgv: []` (il n'hérite pas de `--input-type=module`, qui casserait son code).
- **Un point de montage vide n'est pas le partage** : le type `statfs` relevé au choix du
  dossier (CIFS, SMB2/3, FUSE pour GVFS) est comparé à chaque contrôle. Différent → « non
  monté », rien n'est écrit dans le dossier local vide.
- **Le chemin ne se règle jamais par HTTP** : seulement par le dialogue natif du desktop
  (IPC `worklogs:shared-choose-root`) ou `WORKLOGS_SHARED_ROOT` (dev, recettes). Un
  renderer compromis ne peut pas le pointer sur `/`. La racine et le dossier personnel sont
  refusés.
- **Routes réservées à cet ordinateur** (`localOnly` : adresse et `Host` de bouclage,
  refus de `Sec-Fetch-Site: cross-site`). `api/src/server.js` écoute sur toutes les
  interfaces en mode dev : §10 supposait l'inverse ; la garde ne dépend pas de l'écoute.
- **Données de cette machine, sans clé étrangère** : `local_settings`,
  `shared_project_folders`, `shared_files`, `shared_versions`. `restoreBackup` vide et
  réinsère projets et entrées à chaque synchro (§20) : une cascade effacerait les liens,
  une restriction ferait échouer la synchro. Nettoyage explicite à la suppression d'un
  projet ; jamais exportées ni synchronisées ; une écriture partagée ne déclenche pas la
  synchro Drive.
- **Rétention** : les 30 dernières versions par fichier, 90 jours au plus, 1 Go au total —
  jamais la base, un brouillon, une version de conflit ou mise de côté.
- **Les formats se traitent dans le front** (le serveur n'a pas de `DOMParser`) et **ne
  réécrivent que ce qui a changé**. Lot 1 : `.txt`/`.md` (encodage et fins de ligne
  d'origine) et `.csv`/`.tsv` (séparateur `;` d'Excel français, Windows-1252, CRLF,
  guillemets ; chaque ligne garde son texte brut, une ligne intacte ressort à l'identique).
  `.docx` puis `.xlsx` suivent, par patch ciblé du XML d'origine (§26, §27 à venir).

**Amendements.** §1 : une section repliable dans la colonne Procédures, pas un onglet ni un
mode ; un fichier s'ouvre au centre comme une entrée. §4 : le partage a sa route
(`/api/shared/list`, sondée), hors de `/api/state` qui reste la base. §5 : deux états
(brouillon local enregistré seul ; partage sur geste). §10 : inchangé (WorkLogs reste local,
le partage passe par SMB) ; garde `localOnly`. §15 : « Ouvrir avec… » ouvrira le **vrai**
fichier du partage (lot 2) — la règle de la copie en lecture seule vaut pour `uploads/`.
§18 : la section vit avec les procédures. §20 : ces données restent sur la machine.
La section ne lit le partage que **colonne Procédures affichée** : pas de requête ni de
sondage sinon (une requête de plus au démarrage avait suffi à rendre instable un test qui
cliquait avant le chargement des projets).

**Hors périmètre, assumé.** Temps réel ; collègues seulement dans un navigateur (il
faudrait exposer WorkLogs, donc une authentification — décision à part) ; la PWA (un
navigateur n'atteint pas un partage SMB).

**À vérifier sur le vrai TSE** (règle « preuve avant annonce ») : `errno` quand Word tient le
fichier (attendu `EBUSY` en CIFS ; GVFS ?), règle des noms `~$` et décalages 54/55 sur la
version d'Office du TSE, LibreOffice qui affiche le verrou WorkLogs (lot 2), droits NTFS
inchangés après envoi, durée de blocage d'un `stat` VPN coupé, type `statfs` réel, chemin
rendu par le sélecteur pour un partage GVFS, dialecte SMB. Liste complète :
`00-HANDOVER.md`.

**Lot 2 (2026-10-05) — notre verrou, les projets, l'historique.**
- **La première frappe prend la main** : un `.~lock.<nom>#` au format LibreOffice
  (`Timothée Grollier (WorkLogs),timo,pc-timo,05.10.2026 10:47,worklogs:<instance>:<nonce>;`),
  que LibreOffice et les autres WorkLogs respectent. Refusée (fichier ouvert ailleurs) :
  l'éditeur passe en lecture seule, ce qui a été tapé reste en brouillon. Renouvelé chaque
  minute tant qu'on écrit ; rendu à la fermeture du fichier, après **10 min sans frappe**,
  et par le serveur sans nouvelles depuis **3 min** (onglet tué, veille). Les restes d'une
  session précédente sont rendus au démarrage, et à l'arrêt du desktop (2 s au plus).
  On ne retire **jamais** un verrou qui ne porte plus notre marque ; le `~$` de Word n'est
  jamais touché, même en reprise.
- **Verrou oublié** : celui d'un autre WorkLogs est renouvelé chaque minute ; s'il ne bouge
  pas pendant **3 min d'observation** (notre horloge seule : un décalage avec le TSE ne
  fausse rien), il est signalé « probablement oublié » et se reprend sur un clic confirmé.
  LibreOffice : 24 h. **LibreOffice ouvert sur cet ordinateur bloque aussi** (« Ouvrir
  avec… » puis taper dans WorkLogs écraserait l'un ou l'autre) ; seul notre propre verrou
  WorkLogs laisse la main.
- **Quitter un brouillon non envoyé** (Fermer, une entrée, un autre fichier, une création)
  demande : Envoyer sur le partage · Garder le brouillon ici · Annuler. Envoi en conflit ou
  en échec : on reste sur le fichier. Fermer la fenêtre ne demande rien (§ plus haut).
- **« Ouvrir avec… »** (desktop) ouvre **le vrai fichier** du partage, par la même route
  détachée que les pièces jointes et la même liste de types refusés. Refusé tant qu'un
  brouillon n'est pas envoyé ; notre verrou est rendu d'abord, l'application pose le sien.
  C'est aussi la voie des `.docx`/`.xlsx` en attendant leurs éditeurs.
- **Un sous-dossier par projet** (`shared_project_folders`) : le filtre de projet n'affiche
  que lui ; « Délier » rend tout le partage.
- **Historique** : « Restaurer » fait d'une version gardée le **brouillon** (modèle vide,
  octets de la version) — rien ne part avant l'envoi, qui garde sa protection habituelle.
- Nom affiché dans les verrous : Paramètres › Dossier partagé.

**v0.43.1 (2026-10-05) — se connecter par l'adresse, et GVFS.** Timo n'arrivait pas à ouvrir
le partage : rien n'était monté sur son Mint, et le sélecteur de dossiers ne sait choisir
qu'un dossier **déjà monté**, pas une adresse `smb://`.
- **Se connecter par l'adresse** (`desktop/shared-mount.mjs`, IPC `worklogs:shared-connect`) :
  `\\serveur\partage`, `//…` ou `smb://…` (+ sous-dossier). Déjà monté par GVFS → utilisé ;
  sinon `gio mount` (réussit si le trousseau a le mot de passe) ; sinon la fenêtre de
  connexion du gestionnaire de fichiers (`xdg-open smb://…`) et WorkLogs attend le montage
  (2 min). **Aucun identifiant ne passe par WorkLogs.** L'adresse est retenue
  (`shared.address`) : « Se reconnecter » quand le partage n'est plus monté (redémarrage).
  GVFS plutôt que CIFS : pas de `sudo`, pas de `/etc/fstab`, mêmes identifiants que Nemo.
- **GVFS refuse les lectures positionnées** (`ESPIPE`, mesuré sur un montage GVFS/FUSE de
  la machine de Timo) : le worker lit désormais **séquentiellement** partout, écrit
  séquentiellement sur un descripteur neuf, et n'utilise l'écriture positionnée (même
  descripteur que la relecture) qu'avec un repli `O_TRUNC` séquentiel si le montage la
  refuse. Test `api/test/shared-gvfs.test.js` sur une archive montée par GVFS (ignoré là où
  GVFS ne tourne pas). L'écriture sur un vrai partage SMB par GVFS reste à vérifier.
- Un `ENOENT` relance aussitôt le contrôle de montage : un partage démonté s'affiche
  « Non monté » avec « Se reconnecter », sans attendre le cache de 15 s.
- **v0.45.0 (2026-10-06) — la fenêtre du mot de passe ne s'ouvrait pas.** Sur le Mint de
  Timo (`\\172.16.1.20\D`), « Connexion à … » restait 2 min sans rien afficher, puis
  échouait. Cause mesurée : `xdg-open` passe, sous Cinnamon et GNOME, par `gio open`, qui
  refuse une adresse non montée (« L’emplacement indiqué n’est pas monté », code 2) **sans
  ouvrir de fenêtre** ; et WorkLogs ignorait cet échec. On lance désormais le **gestionnaire
  de fichiers lui-même** sur l'adresse (`nemo smb://…` ; Nautilus, Caja, Thunar ailleurs —
  celui du bureau d'abord), ce qui affiche sa fenêtre « Authentification requise » (vérifié
  sur la machine). Fenêtre impossible à ouvrir → erreur **aussitôt**, avec le chemin manuel.
- **v0.45.1 (2026-10-06) — le compte du partage.** `\\SRVMURGAT\Global\…` restait fermé :
  mesuré, les montages GVFS de Timo voyaient **exactement** ce que voit l'accès invité
  (`smbclient -N` : `D` listable, `Global` refusé). Le trousseau rejouait `TimotheeG`
  domaine `WORKGROUP` (« Se souvenir pour toujours »), compte que le serveur ne reconnaît
  pas ou qui n'a pas de droits réseau sur `Global` : aucune fenêtre ne redemandait.
  - Champ **« Compte »** facultatif (`SRVMURGAT\TonNom`) : il entre dans l'adresse donnée à
    GVFS (`smb://SRVMURGAT;TonNom@serveur/partage`), qui ne demande alors **que le mot de
    passe de ce compte** et ne rejoue pas un autre compte retenu (vérifié avec `gio`). Retenu
    (`shared.account`) pour « Se reconnecter ». Toujours aucun mot de passe dans WorkLogs.
  - Seul un montage **de ce compte** convient (`user=` du nom de montage GVFS) : un montage
    invité du même partage n'est plus réutilisé.
  - Refus d'accès dit comme tel : « Accès refusé … pour le compte avec lequel le partage est
    monté » au lieu de « n'existe pas » à la connexion ; sous le dossier lui-même dans l'arbre
    (`SHARED_DENIED`), au lieu d'un « Lecture… » sans fin, avec « Se connecter avec mon compte… ».

**Lot 5 (2026-10-06) — fusionner, chercher, l'arbre hors ligne.**
- **Fusionner** (`web/src/shared-merge.ts`) : fusion à trois voies — départ, ma version, la
  leur — à la **ligne** pour le texte et les CSV (fins de ligne et encodage gardés), à la
  **cellule** pour les classeurs (mes saisies posées sur leur fichier par `writeXlsx`, si
  leurs cellules n'ont pas bougé). Proposée seulement quand rien ne se touche ; deux lignes
  voisines modifiées chacune de son côté ne se touchent pas (une ligne de CSV = un
  enregistrement), deux insertions au même endroit si (l'ordre serait arbitraire). Le calcul
  est fait **dans le front** (il connaît les formats) ; le serveur (`POST /merge`) range les
  octets réunis comme « Fusion » dans l'historique et les **envoie avec leur version pour
  base** : l'écriture reste gardée, une troisième version arrivée entre-temps serait détectée.
  Pas de fusion des `.docx` : la structure d'un document ne se fusionne pas proprement à la
  ligne, il faudrait un éditeur de différences — on garde les trois choix.
- **Chercher** (`GET /search`) : noms seulement (pas le contenu : il faudrait lire chaque
  fichier par le réseau), sans casse ni accents, tous les mots. Parcours **borné** (100
  résultats, 3 000 dossiers, profondeur 12, 8 s) avec une opération du worker qui ne lit que
  noms et types (`names`), sans `stat` par fichier : sur GVFS chaque `stat` est un aller-retour
  réseau. Dossiers fermés au compte du montage passés et comptés.
- **Arbre hors ligne** : chaque liste vue est gardée (`shared_dirs`, 2 000 dossiers au plus,
  table de la machine, jamais exportée, oubliée quand on change de partage). Hors ligne, un
  dossier affiche sa dernière liste ; un fichier sans copie locale y est grisé.
- **Changer de racine** (vécu le 2026-10-06 : racine passée de `\\172.16.1.20\D` à
  `…\13. SI\00. PROCEDURE`, le projet work-logs restait relié à `Global` → « Fichier
  introuvable ») : les dossiers reliés aux projets sont traduits vers la nouvelle racine quand
  ils sont dedans, sinon le lien tombe. Un dossier absent se dit « Dossier introuvable » ; un
  projet relié à un dossier absent le dit, avec « Délier ».
- **Un dossier choisi dans un montage GVFS garde son adresse et son compte** (déduits du nom
  du montage, `smb-share:domain=…,server=…,share=…,user=…`) : « Se reconnecter » et le
  formulaire « Changer de dossier… » les reprennent — l'adresse par défaut est la dernière
  utilisée, pas une adresse de l'entreprise écrite dans le code.
- **Créer un fichier dans le partage** (demandé par Timo le 2026-10-06, à la place de « ranger
  une procédure » ; **aucune convention à contrôler**) : « ＋ Nouveau fichier… » — Word,
  Excel, Markdown, texte, CSV — dans la racine ou un dossier déplié. Les modèles sont faits
  dans le front (`web/src/new-files.ts`, zip neuf `createZip`) : minimaux mais complets
  (types de contenu, relations, styles Normal / Titre 1-3 en identifiants français de Word,
  feuille « Feuil1 », chaînes partagées), le document est titré de son nom. Texte et CSV en
  UTF-8 **avec BOM** (Bloc-notes et Excel du TSE lisent les accents), Markdown sans.
  `POST /create` crée **exclusivement** (`O_EXCL`) : un nom déjà pris est refusé, rien n'est
  écrasé ; noms refusés par Windows (`< > : " / \ | ? *`, `CON`, point final…) refusés avant.
   Le fichier existe aussitôt sur le partage (vide), puis s'édite comme les autres. Vérifiés :
   relus et réécrits par nos éditeurs, ouverts par LibreOffice (titre en `h1`, formule calculée).
   **Trouvé en route** : écrire plusieurs lignes neuves dans une feuille vide (`<sheetData/>`,
   comme l'écrit Excel) produisait deux remplacements au même endroit — le garde-fou XML
   refusait l'envoi ; les lignes ajoutées en fin forment désormais un seul bloc.
- **Supprimer un fichier du partage** (demandé par Timo le 2026-10-07) : `DELETE
  /api/shared/file` + `deleteGuarded` dans le worker (même délai borné que les autres
  opérations). La suppression est **gardée sur la dernière version vue** : si le fichier
  a changé depuis, rien n'est supprimé (`409 SHARED_STALE`, la version du collègue est
  gardée et rouvrir puis supprimer marche) ; un brouillon, un envoi en attente ou un
  conflit se règle d'abord, un fichier ouvert ailleurs (Word, Excel, LibreOffice, un
  autre WorkLogs) ne se supprime pas. Seuls les fichiers (les dossiers : point suivant) ; la ligne
  locale est oubliée, **l'historique reste** (restaurable en brouillon, qui repartirait
  comme une recréation gardée). UI : ✕ dans l'arbre et « Supprimer du partage » dans
  l'éditeur, avec confirmation ; l'éditeur se referme, l'arbre se recharge.
- **Dossiers : créer, renommer, supprimer** (demandé par Timo le 2026-10-08 : « créer/renommer/
  supprimer un dossier sur le serveur distant dans les procédures »). `POST /dir`,
  `POST /dir/rename`, `GET` puis `DELETE /dir`. Dans l'arbre : « ＋ Nouveau dossier… » et un
  bouton **⋯** par dossier (Renommer, Supprimer…) — pas ✎, déjà la pastille « brouillon ».
  - **Créer** : `mkdir` exclusif, noms refusés par Windows refusés avant, dossiers cachés
    aussi. Le dossier s'ouvre aussitôt : « Nouveau fichier » y va par défaut.
  - **Renommer** au même endroit, **sans rien remplacer** : `rename(2)` remplacerait un
    dossier vide du même nom, le worker vérifie d'abord (fenêtre de quelques µs). La casse
    seule (`procedure` → `Procedure`) passe par un nom provisoire `.~worklogs-…` : Windows ne
    distingue pas les deux, Linux prendrait l'un pour l'autre (« déjà pris », ou rien de fait
    sur CIFS). Les lignes de cette machine suivent (fichiers, historique, listes gardées,
    projets reliés), et le fichier ouvert au centre aussi.
  - **Refusé, pour renommer comme pour supprimer**, si un fichier du dossier est en route ici
    (brouillon, envoi en attente, conflit : l'éditeur écrirait ensuite à l'ancien chemin) ou
    ouvert par un collègue (`~$`, `.~lock#` lus dans le dossier, parcours borné) ; notre propre
    main est rendue avant. Windows refuse de son côté de renommer un dossier dont un fichier
    est ouvert (message « droits, ou fichier ouvert »).
  - **Supprimer avec le contenu, en deux temps** : le **bilan** (fichiers, sous-dossiers,
    taille, empreinte de ce contenu) qu'annonce la confirmation, puis la suppression **de ce
    contenu-là** — empreinte différente : `SHARED_STALE`, rien ne part. Chaque fichier est lu
    puis supprimé s'il a gardé taille et date (`deleteSeen`) : ses octets restent dans le
    magasin local (historique, rétention habituelle). Vignettes et restes de verrous partent
    sans être gardés. Les dossiers se retirent vides, du plus profond au dossier lui-même :
    un fichier arrivé entre-temps les garde. Au premier imprévu on s'arrête et le message dit
    ce qui est parti (`SHARED_DIR_PARTIAL`) ; pas de retour en arrière (recréer serait une
    écriture de plus sur le partage, qu'aucun collègue n'a demandée).
  - **Bornes** : 300 fichiers, 100 dossiers, profondeur 12, 200 Mo en tout, 100 Mo par fichier
    (chaque fichier est lu pour être gardé). Au-delà, ou avec un lien, un dossier caché, un
    sous-dossier fermé au compte : à faire depuis Windows.
  - **Corrigé en route** : un dossier dont le nom ressemble à un temporaire de Word
    (`20241231`, huit chiffres) restait caché de l'arbre et de la recherche. La règle des
    fichiers techniques ne vaut plus que pour les fichiers ; un dossier n'est caché que s'il
    commence par un point ou est un dossier système (`isTechnicalDirName`).
  - Pas faits, faute de demande : renommer un fichier, déplacer (glisser-déposer).
- **Un refus reste affiché** (corrigé le 2026-10-08) : le message en haut de la section (nom
  déjà pris, suppression refusée, connexion…) ne s'efface qu'au geste suivant — nouvel essai,
  Annuler. Relire l'arbre (sondage de 30 s, retour du focus, premier chargement encore en
  route) l'effaçait avant qu'on ait pu le lire : `loadDir` le vidait encore, reste du lot 1 où
  l'échec d'une liste s'y écrivait. Rien de ce qui se relit n'y passe plus : un dossier
  illisible le dit sous sa ligne, une recherche échouée dans ses résultats.
- Restait de l'idée « procédures ↔ partage » l'IA par le pont Markdown §23 : faite le 2026-10-08 (§30).

**Rouvrir si** Word doit voir le verrou WorkLogs (il faudrait tenir un descripteur Windows :
`libsmbclient`, dépendance native), ou si l'équipe veut écrire à plusieurs en même temps
(suite bureautique en ligne : Google, Microsoft 365, OnlyOffice/Collabora).

## 26. Documents Word du partage : réécrire au plus juste — 2026-10-05

**Le besoin.** Modifier dans WorkLogs les `.docx` que les collègues ouvrent dans Word sur le
TSE, sans abîmer leur mise en forme. Un éditeur qui reconvertirait tout le document (Word →
éditeur → Word) perdrait en route styles fins, en-têtes, champs, images ancrées : chaque envoi
dégraderait le fichier de l'équipe.

**Le choix : on ne réécrit que ce qui a changé.**
- `web/src/xml-scan.ts` lit le XML **en gardant les positions** de chaque élément ;
  `web/src/zip.ts` lit l'archive et la réécrit en **recopiant telles quelles** les entrées non
  touchées. Aucune dépendance : `DecompressionStream`/`CompressionStream`, CRC maison.
- `web/src/docx.ts` : chaque paragraphe garde sa **tranche XML d'origine**. Inchangé → recopié
  octet pour octet. Modifié → reconstruit sur son `<w:pPr>` (seuls `pStyle`, `jc` et le niveau
  `ilvl` sont retouchés) et sur les `<w:rPr>` de ses runs ; gras/italique/souligné/barré
  insérés **dans l'ordre du schéma** (`rStyle, rFonts, b, bCs, i, iCs…` — Word répare un
  document dont l'ordre est faux). Signets autour du paragraphe gardés ; un paragraphe né d'un
  Entrée hérite des propriétés de son voisin, sans `w14:paraId` ni signet en double. Les
  marqueurs du correcteur (`proofErr`) tombent quand le paragraphe est réécrit.
- **Objets conservés** (nœud `docxAtom`, non éditable, recopié tel quel) : tout paragraphe qui
  contient autre chose que du texte et des liens (image, champ, commentaire, note, modification
  suivie, saut de page, contrôle de contenu, équation), la table des matières, les tableaux à
  fusion verticale. Supprimer un objet le retire ; le coller ailleurs est refusé (identités en
  double = document à réparer).
- **Tableaux** simples : texte des cellules modifiable, structure (lignes, colonnes, fusions)
  intouchable — un changement de structure est refusé à l'envoi avec une explication. Seules
  les cellules modifiées sont réécrites.
- **Liens existants** : leur texte se modifie, leur balise d'origine et leur cible restent.
  Pas de création de lien (il faudrait ajouter des relations) : à faire dans Word.
- Propriétés du document (`docProps/core.xml`) : seul le texte de `lastModifiedBy` (nom des
  verrous), `modified` et `revision` change. En cas de conflit, ce `lastModifiedBy` du fichier
  du collègue dit **qui** a enregistré entre-temps.
- **Lecture seule motivée** : suivi des modifications actif (WorkLogs écrirait des changements
  non suivis dans un document que l'équipe suit), document protégé, OOXML strict.
- Garde-fou final : le `document.xml` produit est relu par `DOMParser` ; invalide → rien ne part.
- Schéma Tiptap **dédié** (`docx-extensions.ts`) plutôt que celui des entrées : couleurs,
  polices ou fusions de l'éditeur riche ne se ramènent pas à Word. Les listes sont des
  attributs de paragraphe (`numId`/`ilvl`), numéros et puces recalculés pour l'affichage.
- `setEditable(…, false)` : basculer en lecture seule (pendant l'envoi) n'est pas une
  modification — sans ce `false`, Tiptap en émettait une, recréait un brouillon juste après
  l'envoi et effaçait « Enregistré sur le partage » (vu par un parcours Playwright instable).

**Limites assumées (v1).** En-têtes et pieds de page, texte des notes, zones de texte, images
(insertion), création de tableaux et de liens, modification de structure de tableau : dans
Word (« Ouvrir avec… »). Rendu simplifié (polices et couleurs du thème non affichées).

**À vérifier sur le TSE** : ouvrir dans Word un document modifié par WorkLogs — aucune
réparation proposée, mise en forme, numérotation, en-tête et images intacts ; puis le faire
réenregistrer par un collègue et le rouvrir dans WorkLogs.

## 27. Classeurs Excel du partage : cellule par cellule — 2026-10-05

**Le besoin.** Modifier dans WorkLogs les `.xlsx` que les collègues ouvrent dans Excel sur le
TSE, sans toucher à ce qu'Excel seul sait faire : formules, graphiques, mises en forme
conditionnelles, validations, tableaux, tableaux croisés.

**Le choix : seules les cellules tapées sont réécrites** (`web/src/xlsx.ts`, sur `zip.ts` et
`xml-scan.ts` du §26 ; `ooxml.ts` porte ce que Word et Excel partagent : relations, propriétés).
- Dans la feuille, la balise `<c>` d'une cellule modifiée est remplacée ; référence `r`, style
  `s` et attributs d'origine gardés. Une cellule nouvelle prend le style de sa ligne ou de sa
  colonne et se place dans l'ordre ; une ligne nouvelle aussi. `dimension` et `spans` élargis.
- **Texte** : ajouté à la **fin** de `sharedStrings.xml` (compteurs `count`/`uniqueCount` à
  jour) ; une chaîne existante n'est **jamais** modifiée — d'autres cellules la partagent ; une
  chaîne identique sans mise en forme est réutilisée. Sans chaînes partagées : texte en ligne.
- **Saisie lue comme Excel en français**, sans deviner contre l'utilisateur
  (`xlsx-format.ts`) : `1 234,5`, `12,5 %`, `12,50 €` sont des nombres ; `'` force le texte ;
  une cellule au format texte garde le texte ; zéros de tête (`0123`) et numéros de plus de
  15 chiffres restent du texte ; une date (`05/10/2026`, `5/10`) n'est reconnue que dans une
  cellule **déjà** au format date (on ne crée pas de style) ; `VRAI`/`FAUX`.
- **Affichage à la française** des formats courants : nombres, milliers, pourcentages,
  monnaie (`[$€-40C]`), sections négatives, dates et heures (système 1900 et son faux
  29 février 1900, système 1904), erreurs (`#NOM?`, `#VALEUR!`…). Format inconnu → Standard :
  l'affichage peut différer d'Excel, jamais la valeur.
- **Formules** (`xlsx-formula.ts`) : Excel les enregistre en anglais et les affiche en
  français. La barre les montre en français ; on accepte les deux écritures (`=SOMME(A1;A3)`
  ou `=SUM(A1,A3)`), traduites pour ~100 fonctions courantes, `_xlfn.` ajouté aux fonctions
  récentes (`RECHERCHEX`…). **La syntaxe est vérifiée avant l'écriture** (grammaire d'Excel :
  opérateurs, appels, plages, feuilles, constantes) : une formule mal formée dans le fichier
  ferait proposer une « réparation » à Excel. Fautive → listée sous la grille, envoi refusé.
- **Recalcul** : WorkLogs ne calcule rien. `fullCalcOnLoad="1"` dans `<calcPr>` fait tout
  recalculer à Excel à l'ouverture. Mais LibreOffice, par défaut, **ne recalcule pas** un
  `.xlsx` au chargement (vérifié, 24.2 : il gardait l'ancien total) : les formules qui lisent,
  de proche en proche, une cellule modifiée — même feuille, autres feuilles, noms définis,
  formules recopiées décalées — **perdent leur valeur d'avant** (`<v>` retiré) ; Excel et
  LibreOffice les calculent alors, et WorkLogs affiche la formule plutôt qu'un chiffre périmé.
  Prudent : ce qui ne se lit pas dans le texte (`INDIRECT`, `DECALER`, tableaux structurés)
  compte comme dépendant ; une formule liée à un **autre classeur** garde sa valeur (elle ne
  se recalcule pas sans lui).
- **Chaîne de calcul** (`calcChain.xml`) : retirée — avec sa relation et son type de contenu —
  dès qu'une formule est ajoutée, remplacée ou effacée. Excel la reconstruit ; la garder
  fausse lui fait proposer une réparation.
- **Lecture seule motivée**, cellule par cellule : cellules fusionnées (sauf la première),
  en-têtes et totaux de tableaux, tableaux croisés, formule recopiée « maîtresse » (les
  autres en dépendent), formules matricielles, valeurs riches (image dans la cellule), cellules
  verrouillées d'une feuille protégée. Classeur entier : macros (`.xlsm`), mot de passe de
  modification ; OOXML strict refusé à l'ouverture.
- Dossier partagé : une feuille à la fois, choisie dans une liste « Feuille » (masquées
  signalées) : **pas d'onglets** (règle du produit). Pas d'insertion de lignes ou colonnes au
  milieu : on ajoute en fin, en tapant dans la ligne ou la colonne libre.
- **Révisé le 2026-11-19 : la fenêtre d'édition d'une entrée prend la page.** Le classeur joint
  s'ouvre dans `FileViewer` avec `is-workbook` (presque tout l'écran, grille sans marge) et des
  **onglets de feuilles en bas** (`sheetTabs`), comme Excel. Le partage garde sa liste : c'est
  une copie qu'on enregistre dans l'entrée, pas le fichier d'équipe.
- Brouillon = les saisies, cellule par cellule (`{feuille: {B3: '250'}}`) ; revenir à la
  valeur d'origine efface la modification. Rien de modifié → les octets d'origine.
- Garde-fou final : chaque XML produit est relu par `DOMParser` ; invalide → rien ne part.

**Limites assumées (v1).** Insérer/supprimer des lignes ou colonnes au milieu, mettre en
forme, créer une feuille, un graphique, un tableau : dans Excel (« Ouvrir avec… »). Les
retours à la ligne dans une cellule (Alt+Entrée) ne se tapent pas dans la barre.

**À vérifier sur le TSE** : ouvrir dans Excel un classeur modifié par WorkLogs — aucune
réparation proposée, totaux recalculés, graphiques et mises en forme intacts ; le faire
réenregistrer par un collègue et le rouvrir dans WorkLogs.

## 28. PWA sur Cloudflare Worker, mise à jour automatique — 2026-10-06

> **Remplacée le 2026-11-24 par §97** : la PWA n'est plus que sur GitHub Pages ; le Worker
> garde le relais de jetons et l'IA.

**Le constat.** La PWA (relais de jetons + front) vit sur un Cloudflare Worker unique
(`worklogs-google`, option B) : elle n’est plus hébergée sur gh-pages. Le problème :
avec un Worker, une mise à jour de l’application (bump de version, correctif web) ne
remet pas à jour la PWA en ligne automatiquement — il faudrait relancer
`npx wrangler deploy` à la main, et le flux « jeton » d’une heure redeviendrait la règle.

**Le choix.** Un workflow dédié `.github/workflows/pwa-cloudflare.yml` reconstruit la
PWA et redéploie le Worker dès qu’un commit arrive sur `master` (`web/**`,
`scripts/emit-sw.mjs`, `oauth-proxy/**`, `package.json`). Il déploie le Worker avec les
assets `web/dist/` (`[assets]` dans `wrangler.toml`) : `/` sert la PWA, `/token` le
relais. La variable de dépôt `GOOGLE_TOKEN_PROXY_URL` indique à la PWA l’adresse du
Worker (déjà injectée au build).

**Configuration hors git (une fois).** Secrets GitHub `CLOUDFLARE_API_TOKEN` +
`CLOUDFLARE_ACCOUNT_ID` ; variable `GOOGLE_TOKEN_PROXY_URL` ; `GOOGLE_WEB_CLIENT_ID`.
Déploiement initial du Worker fait à la main (`npx wrangler login` + `deploy`) avec le
secret du client Web `GOOGLE_CLIENT_SECRET` (`npx wrangler secret put`), décrit dans
`docs/08-GOOGLE-DOCS.md « Relais de jetons »`. `wrangler` n’est pas une dépendance
(`npx`).

**Pourquoi Cloudflare Workers.** Gratuit (100 000 requêtes/jour), pas de mise en veille,
secret chiffré côté fournisseur. Le Worker sert tout — front et relais — sur une seule
URL, ce qui évite les problèmes CORS et simplifie la configuration OAuth (un seul
redirect_uri). Limites : le Worker est un singleton (pas de versionning multi-URL, mais
le flux de mise à jour automatique compense), et le cache Workers doit être invalidé
si `sw.js` ou `index.html` changent — la PWA vérifie elle-même la disponibilité d’une
version fraîche au chargement.

**Pourquoi pas gh-pages uniquement.** `pwa.yml` (déjà présent) publie bien la PWA à la
racine de gh-pages à chaque push master — mais l’option B (Worker) est préférée pour le
relais de jetons et l’URL unique. Les deux workflows coexistent (concurrency `gh-pages`)
et ne doivent jamais s’exécuter en parallèle ; le futur choix (A vs B) est à revisiter si
un des deux cesse de couvrir un besoin.

## 29. Procédures en lecture par défaut, blocs de code d'un geste — 2026-10-06

**La demande.** « Pouvoir ajouter des blocs de code dans mes entrées/procédures ; les
procédures doivent aussi avoir le mode édition et lecture comme les entrées normales. »
Demande explicite d'un **mode** : la règle « rien de nouveau sans accord » est satisfaite,
et ce n'en est pas un nouveau — ce sont les deux modes que les entrées ont déjà.

**Ce qui manquait vraiment.** Le bloc de code existait (```` ``` ```` en Markdown, `{ }` dans
la barre riche), mais : une entrée Markdown n'offrait aucun bouton (il fallait connaître la
syntaxe) ; dans une procédure, coller trois commandes puis cliquer `{ }` donnait **trois
blocs**, un par paragraphe — le collage fait un paragraphe par ligne et Tiptap convertit
chaque paragraphe séparément. Et une procédure riche restait toujours en saisie, barre
d'outils comprise : « Modifier » dans la colonne n'y changeait rien de visible.

**Les choix.**
- **Lire / Écrire pour les procédures riches locales**, avec les règles des entrées : ouverte
  par son titre → Lire ; « Modifier » ou procédure neuve → Écrire. Lire, c'est **le même
  éditeur Tiptap non modifiable** (`readOnly` : ni barre, ni compteur, `aria-readonly`), pas
  un second rendu HTML qui pourrait diverger de ce qu'on écrit (images dimensionnées,
  tableaux, éléments Google). Les liens s'y ouvrent d'un clic.
- **Pas pour les documents Google** : ils gardent leur parcours (éditeur Google intégré,
  synchronisation) ; ni pour les documents riches du journal, que personne n'a demandés
  (le parcours desktop « reprise d'un document » s'y appuie).
- **`{ }` sur plusieurs lignes → un seul bloc** (`rich-code.ts`), une ligne par paragraphe,
  sauts de ligne manuels gardés, en une seule annulation ; ailleurs (une ligne, déjà du
  code, listes, tableaux) la bascule de Tiptap, inchangée.
- **`{ }` en mode Écrire des entrées Markdown** (`insertCodeFence`) : clôtures sur leurs
  propres lignes autour des lignes entières touchées, plus longues que tout ```` ``` ```` déjà
  présent, curseur rendu au textarea. Le symbole plutôt que « Bloc de code » en toutes
  lettres : même face que dans la barre riche, et la ligne Écrire/Lire ne déborde pas.

**Écartés.** Coloration syntaxique (dépendance `lowlight`/`highlight.js`, à demander) ;
bouton « Copier » sur les blocs en lecture (non demandé — à proposer) ; Tab qui indente
dans un bloc (`enableTabIndentation` existe, mais Tab ne sortirait plus de l'éditeur).

**Rouvrir si** les documents riches du journal doivent aussi s'ouvrir en lecture : il
suffit d'élargir `hasModes` dans `EntryEditor.tsx` (et d'adapter le parcours desktop).

## 29. Dossier partagé sur la PWA : un relais sur la VM du bureau, joint par Tailscale — 2026-10-07

**Le besoin.** Timo veut les procédures du TSE (`\\SRVMURGAT\…\00. PROCEDURE`) sur la PWA du
téléphone : lire, modifier, créer, comme sur le desktop. Un navigateur ne parle pas SMB et le
serveur est sur le réseau du bureau : il faut un relais.

**Le choix (Timo, 2026-10-07).** Un petit serveur sur **sa VM `172.16.1.203`** (`api/src/relay.js`),
joint par **Tailscale** (le téléphone `pixel-9a` est déjà dans son réseau), compte
`SRVMURGAT\TimothéeG` pour le montage. Écartés : le PC Linux comme passerelle (doit rester
allumé), une copie dans Google Drive (fichiers de l'entreprise hors de l'entreprise), le Wi-Fi
du bureau seul (certificat de l'AC interne à installer sur le téléphone), un service sur le
serveur Windows (le plus lourd).
- **Même code** : le relais crée un `shared-service` (verrous, envoi gardé, conflits, versions,
  création exclusive) et enregistre les mêmes routes ; la PWA utilise les mêmes composants, via
  `sharedClient(base, auth)` (`web/src/lib.ts`), dont le desktop est le cas `base = ''`.
- **Porte d'entrée** : un code d'accès aléatoire (32 octets, `Authorization: Bearer`, comparé en
  temps constant) au lieu de `localOnly` ; CORS limité à l'origine de la PWA, préliminaire
  « réseau privé » (`Access-Control-Allow-Private-Network`) accepté. Le relais écoute en local ;
  seul `tailscale serve` l'expose, en HTTPS avec un certificat `*.ts.net` valide, et **seulement
  au réseau Tailscale** : rien sur Internet.
- **Montage du seul dossier des procédures** (CIFS, sous-chemin du partage `D`) : la VM ne voit
  rien d'autre du serveur. Mot de passe dans `/etc/worklogs-relais/smb.cred` (root, 0600), saisi
  par Timo sur la VM — il ne passe pas par WorkLogs.
- **Projets** : ils vivent sur le téléphone, pas dans la base du relais : un dossier s'y relie à
  n'importe quel identifiant de projet (`projectsKnown: false`).
- Relais injoignable (Tailscale éteint, VM arrêtée) : la section reste, « Injoignable », et dit
  quoi vérifier, au lieu de disparaître.
- Le code d'accès reste sur le téléphone (stockage de la PWA), jamais synchronisé **en clair**.
  Depuis le 2026-10-21, une copie **chiffrée** vit dans le compte Google (§39). Depuis le
  2026-10-29, **plus de code** : le réseau Tailscale suffit, l'adresse vit dans le compte (§55).

**Limites assumées.** Hors réseau, rien (pas de copie hors ligne sur le téléphone : les
brouillons vivent sur le relais) ; un seul compte Windows pour tout ce qui passe par le relais
(les verrous portent « Timothée Grollier (mobile) »). Installation et dépannage : `09-RELAIS.md`.

**2026-10-07, publié en v0.52.0 — les dossiers reliés aux projets suivent les projets, par Drive.**
Timo veut retrouver sur le téléphone les liens projet ↔ dossier du TSE faits sur le PC.
Jusqu'ici ils vivaient dans une table **de la machine** (`shared_project_folders`, §25),
une sur le PC, une autre sur le relais. Ils sont désormais **un champ du projet**
(`projects.shared_dir`), synchronisé par Drive avec lui (fusion : la version la plus
récente du projet gagne, délier compris).
- Le champ porte l'**adresse complète** du dossier (`\\172.16.1.20\d\Global\…\00. PROCEDURE\2. TSE`),
  pas un chemin relatif : le PC et le relais n'ont pas forcément la même racine (le PC a
  monté tout `D` avant `00. PROCEDURE`). Chaque appareil la traduit sous sa racine
  (`web/src/shared-links.ts`), en comparant partage et chemin **sans le serveur ni la
  casse** (`SRVMURGAT` = `172.16.1.20`, `d` = `D`). Hors de sa racine : « relié à … qui
  n'est pas dans ce partage », tout le partage affiché, « Délier » possible.
- L'adresse de la racine de chaque appareil : déduite du montage GVFS (desktop) ou du
  montage CIFS lu dans `/proc/self/mountinfo` (relais) — `api/src/shared-address.js`.
  Sans adresse (dossier local, tests) : chemin relatif, comme avant.
- Les anciens liens (table de la machine, du PC ou du relais) sont **repris une fois** sur le
  projet à l'affichage de la section, puis effacés de la table.
- Les sauvegardes d'avant n'ont pas le champ : acceptées, aucun dossier relié. Une version
  plus ancienne de WorkLogs qui réécrirait le fichier Drive perdrait le champ : mettre à jour
  tous les appareils (le desktop par apt/dnf, la PWA se met à jour seule).
- Trouvé en route : le relais réécrivait à chaque démarrage le nom des verrous changé depuis
  le téléphone (statut lu comme s'il était synchrone) ; corrigé, test qui redémarre le relais.

## 30. IA dans les fichiers du partage, procédures concises — 2026-10-08

**La demande.** « Pouvoir utiliser les fonctions de mise en page et de suggestions dans les
procédures, afin qu'il suggère des procédures concises, basées sur le titre et le contenu de ce
qui a déjà été écrit. » Les deux boutons existaient pour les procédures du journal (§23), pas
pour les fichiers du dossier partagé — là où vivent désormais les procédures de l'équipe
(`00. PROCEDURE` : surtout des `.docx`, souvent avec captures d'écran, tableaux et sommaire).
§25 l'avait laissé « à redemander ».

**Les choix.**
- **Mêmes boutons, même relecture** : « ✨ Suggérer une procédure » et « ✨ Mettre en page »
  dans l'éditeur d'un `.docx`, `.md` ou `.txt` du partage. La proposition se relit, puis
  s'applique **comme une frappe** : un brouillon sur cet ordinateur (verrou pris comme à la
  première frappe), qui ne part sur le partage qu'avec « Enregistrer sur le partage » — §25
  tient. Refusée si le fichier a changé pendant l'appel ou a été rechargé. Lecture seule
  (verrou d'un collègue, conflit, envoi) : boutons inactifs. Pas pour les tableurs.
- **Concise, pour toutes les procédures** (celles du journal comprises, même consigne) : une
  phrase d'objectif ; prérequis et vérification seulement s'ils sont réels ; des étapes d'une
  ligne qui commencent par un verbe, 10 au plus (15 avant) ; rien de générique. Tout ce qui
  est déjà écrit est gardé — commandes et valeurs à l'identique, le reste raccourci si besoin
  — et « à préciser » remplace une valeur inventée. Le titre est celui du document (premier
  titre de niveau 1, `# …` en tête d'un `.md`), qui reste en tête et que l'IA ne réécrit pas ;
  sinon le nom du fichier. Le dossier part en contexte (« Dossier : Réseau/Imprimantes »).
- **« Automatiquement », c'est d'un clic**, pas à l'ouverture d'un fichier : §17 tient (jamais
  d'envoi sans geste), d'autant que ces fichiers sont ceux de l'entreprise. Les Paramètres
  disent ce qui part (nom, dossier, contenu du fichier ouvert).
- **Word par le Markdown, sans rien perdre** (`docx-markdown.ts`) :
  - images, tableaux, champs, sommaires partent en marqueurs `[[objet N : …]]` (avec un extrait
    de leur texte) et reviennent tels quels ; une réponse qui en perd un est **refusée** ;
  - un paragraphe dont l'IA garde le texte **reste celui d'origine** (runs, polices, liens,
    signets), octet pour octet s'il garde aussi sa forme (titre, liste, corps) ;
  - un paragraphe neuf prend les **styles du document** (titre du niveau voulu, style du texte
    courant, paragraphe de liste, liste numérotée existante) et les propriétés d'un paragraphe
    du même genre, nommé par `basedOn` (nouvel attribut du schéma) : avant, un paragraphe neuf
    héritait du dernier paragraphe d'origine écrit avant lui, bordure ou saut de page compris.
    Du run modèle, il ne garde que police, taille et langue — ni couleur, ni surlignage ;
  - un lien ne survit que vers une cible déjà dans le document (en créer un demanderait une
    relation), avec le style de son run ; une commande entre accents graves passe en Consolas.
- **Rien n'est créé dans styles.xml ni numbering.xml** (§26 : les autres parties ne sont jamais
  réécrites). Un niveau de titre que le document n'a pas devient du gras ; une liste sans
  numérotation à reprendre devient une numérotation écrite (« 1. », « • »). Deux listes
  numérotées ne partagent jamais la même liste Word (Word continuerait la numérotation de la
  première dans la seconde) : la seconde est écrite. Une liste qui reprend au numéro suivant
  après une image (« 3. ») reste la même liste.
- **À l'écriture, `numPr` suit la liste** : entrer dans une liste, en sortir ou en changer pose
  ou retire `numPr` à sa place (avant, seul le niveau se réécrivait).

**Ce que ça coûte.** Le Markdown ne porte ni souligné ni couleurs : un paragraphe réécrit les
perd (la proposition le dit). Les paragraphes vides disparaissent. Au-delà de 12 000 caractères,
la relecture est refusée. Les documents ainsi réécrits sont vérifiés par les tests et dans
Chromium, **pas encore ouverts dans Word sur le TSE** (règle « preuve avant annonce »).

**Rouvrir si** les documents créés par WorkLogs doivent avoir de vraies listes numérotées (le
modèle de `new-files.ts` n'a pas de numbering.xml : en ajouter un ne coûterait qu'une partie de
plus), ou si la perte de mise en forme gêne (travailler en HTML, comme le prévoit §23).

## 31. Procédure tirée d'une entrée ou d'une tâche par l'IA : créée à part, jamais liée — 2026-10-08

**La demande.** « Créer avec l'IA (Gemini) une procédure à partir d'une entrée/tâches. » On
note sur le moment ce qu'on a fait (une entrée, une tâche et ses notes) ; la procédure est ce
qu'on suivra la prochaine fois. Jusqu'ici, l'IA ne savait que compléter une procédure déjà
ouverte, à partir de son titre (§23).

**Les choix.**
- **Deux points d'entrée, un seul geste** : **✨ Créer une procédure** dans la rangée d'actions
  d'une note (Markdown ou document riche du journal), **✨ Procédure** au pied d'une carte de
  tâche. Même service IA que le reste (Paramètres, Gemini par défaut, chaîne de secours §17),
  même consigne (`draftProcedure`, `ai-suggest.ts`), même panneau de relecture
  (`ProcedureDraft.tsx`). Ni onglet, ni mode, ni dépendance, ni route : la procédure se crée
  par `POST /api/entries` (`kind: 'procedure'`), desktop comme PWA.
- **Ce qui part à l'IA.** Depuis une note : titre, projet, contenu (un document riche passe par
  le pont Markdown §23), noms des pièces jointes, titres des tâches liées. Depuis une tâche :
  titre, statut, projet, et le contenu de ses **5 documents liés** les plus récents. Plafond
  commun de 12 000 caractères : au-delà, le début seul part, marqué « […] », et la relecture
  le dit. Le texte coupé garde ses lignes (listes et blocs de code lisibles).
- **Un document Google ne transite pas** (§23) : pas de bouton sur une note Google ; depuis une
  tâche, il ne donne que son titre (« contenu non transmis »), sans même être relu.
- **La consigne** est concise comme celle de toutes les procédures (§30) : un titre en `# …`
  (à l'infinitif), une phrase d'objectif, des étapes d'une ligne (10 au plus), prérequis et
  vérification seulement s'ils sont réels. Elle **généralise** en plus (pas de récit, pas de
  dates), garde tels quels commandes, chemins, valeurs et blocs de code, et écrit « à préciser »
  plutôt que d'inventer. Le `# …` devient le titre proposé, modifiable avant création.
- **Relue avant d'exister** : rien n'est créé avant « Créer la procédure » ; « Rafraîchir »
  redemande, « Ignorer » abandonne. Ce qui s'affiche s'enregistre : même conversion et même
  validation serveur qu'« Appliquer la procédure » (`markdownToRich`).
- **Créée à part, jamais liée à sa source.** Terminer une tâche archive ses documents liés
  (`archiveTaskDocuments`) : une procédure liée disparaîtrait de la colonne Procédures dès la
  tâche terminée — c'est-à-dire au moment même où l'on écrit sa procédure. Elle naît donc dans
  le projet de sa source, sans `task_entries`, et la source ne change pas.
- **Ouverte aussitôt, en lecture** (`openCreatedProcedure`, `App.tsx`), comme une procédure
  ouverte depuis sa colonne. Une recherche en cours qui la masquerait est effacée ; l'état est
  relu une seule fois, sans l'ancienne recherche (sinon cette relecture pouvait répondre
  d'abord et refermer la procédure).

**Écartés.** Remplacer la note par une procédure (`kind` changé) : on perdrait le journal du
jour. Plusieurs tâches cochées pour une seule procédure : un mode de sélection à ajouter, non
demandé. Ouvrir d'office la colonne Procédures : elle rétrécirait l'éditeur sans qu'on l'ait
demandé ; la procédure s'ouvre au centre, et la colonne la montre dès qu'on l'affiche.

**Rouvrir si** une procédure doit garder trace de sa source (une ligne « Tirée de … » suffirait,
sans lien) ; si les documents Google doivent servir de source (lecture seule : seul le §23
l'interdit, pas une limite technique) ; si 12 000 caractères ne suffisent pas en usage réel.

## 32. Un titre vidé garde l'ancien ; la fermeture a toujours une sortie — 2026-10-08

**Constat.** Fenêtre impossible à fermer : « l'entrée n'a pas pu être enregistrée », « le
titre de l'entrée est requis », sans entrée sans titre au journal. Le titre avait été vidé
puis l'entrée quittée : l'éditeur démonté laissait derrière lui un brouillon en échec, que
la fermeture rejouait à chaque fois, et que « Revenir à l'entrée » ne permettait plus de
corriger. L'entrée, elle, portait toujours son ancien titre. Tout ce qui avait été écrit
après avoir vidé le titre n'était pas enregistré non plus.

**Décision.**
- Un titre vide n'est **pas envoyé** : l'entrée garde le dernier titre enregistré, montré en
  filigrane du champ vidé, et le reste du brouillon s'enregistre normalement. Le serveur
  refuse toujours un titre vide (`titre requis`).
- Le dialogue d'échec à la fermeture propose **« Revenir à WorkLogs »** (par défaut) **et
  « Fermer sans enregistrer »**, comme celui de l'enregistrement qui ne répond pas. Un
  brouillon en échec peut appartenir à un éditeur déjà quitté (entrée supprimée, projet
  supprimé…) : rien ne doit pouvoir retenir la fenêtre.

## 33. Vues rapides des tâches : un filtre, pas un mode — 2026-10-08

**La demande.** « Je veux pouvoir visualiser et accéder rapidement aux tâches marquées comme
en cours / en retard, etc. » Constaté avant de coder : la colonne empilait À faire, En cours,
Terminé ; les tâches en cours étaient **sous** toute la liste À faire, les retards dispersés
dans deux colonnes (seule la date rouge les signalait), et le compteur « en retard » de
l'en-tête, invisible sous 1 560 px, ne menait nulle part.

**Les choix.**
- **Une rangée de pastilles** sous « Nouvelle tâche… », du même langage que le filtre projet :
  En retard, Aujourd'hui, En cours, Épinglées, ▲ Haute (la face de la pastille des cartes : la
  colonne de ~300 px n'a pas la place de « Priorité haute »), chacune avec son compteur (le
  retard en rouge). « Etc. » a été lu comme ce qu'une tâche peut **porter** : statut, échéance,
  épingle, priorité. Une tâche terminée n'entre dans aucune vue.
- Un clic **filtre** les colonnes : on garde le statut de chaque tâche visible et l'ordre du
  glisser-déposer (§2 : pas de tri automatique). Les colonnes vides de la vue disparaissent.
  Recliquer ou « Toutes » lève le filtre.
- **Une pastille à zéro ne s'affiche pas** (§24 : seul l'écart se signale), sauf la vue active,
  pour qu'on puisse toujours en sortir ; rien à surveiller → pas de rangée du tout.
- **Pas un mode** (§1) : rien n'est caché ailleurs, la vue n'est pas retenue au redémarrage, et
  ajouter une tâche la lève — sinon la tâche neuve, qui n'entre dans aucune vue, disparaîtrait.
- Glisser-déposer dans une vue : la position est calculée dans la **colonne entière**, pas
  parmi les seules cartes visibles (sinon une carte déposée passait devant des tâches cachées).
- **En-tête** : « N en cours » (nouveau) et « N en retard » deviennent des liens vers la vue,
  et ouvrent le panneau Tâches s'il est replié. Ces compteurs portent sur toute la base : si le
  projet filtré ou la recherche en cachent une partie, ils sont levés — le clic montre ce que
  le chiffre annonce, et garde le projet quand il contient déjà tout.

**Écartés.** Une liste à plat « à surveiller » triée par échéance (un second rendu des mêmes
cartes, et un tri que §2 refuse) ; un onglet ou un panneau dédié (§1) ; « Cette semaine » (pas
demandé, à ajouter dans `TASK_VIEWS` si l'usage le réclame) ; retenir la vue au redémarrage
(une colonne qui s'ouvre filtrée sans qu'on s'en souvienne ferait croire à des tâches perdues).

**Rouvrir si** les pastilles ne suffisent plus à l'usage — par exemple un besoin de voir les
retards de tous les projets sans lever le filtre projet.
## 34. Un PDF du dossier partagé se lit sur place — 2026-10-07

**La demande.** « Visualiser les PDF directement dans WorkLogs dans l'app desktop, comme dans
la PWA sur mobile. »

**Constaté avant de coder.** Les PDF **joints aux entrées** s'affichaient déjà en desktop
(§15 : `<iframe>` sur `/api/files/:stored/preview`, visionneuse PDF intégrée d'Electron),
vérifié dans le paquet 0.47.0 installé comme en dev. Le trou était le **dossier partagé**
(§25), qui n'existe qu'en desktop : un PDF y affichait « WorkLogs ne modifie pas les fichiers
.pdf » et ne proposait que « Ouvrir avec… » ou « Télécharger cette version ».

**Les choix.**
- **Lecture seule, dans la colonne centrale**, à la place de l'explication : la visionneuse
  de Chromium (pages, zoom, recherche, impression, téléchargement). « Ouvrir avec… » reste
  pour annoter ou signer dans une vraie application ; « Enregistrer sur le partage » reste
  grisé (rien à envoyer).
- **Une route serveur, pas une URL `blob:`.** Le front a déjà les octets, mais la CSP du
  desktop n'autorise pas `blob:` (déjà le cas pour l'aperçu `.docx`, §15). Plutôt que de
  l'assouplir, `GET /api/shared/preview?hash=&name=` sert la version du magasin local en
  `inline`, sous son nom (le téléchargement depuis la visionneuse le garde) : même origine
  que l'app, rien à changer à la CSP, et ça marche hors ligne comme le reste du partage.
- **PDF seulement, vérifié sur les octets** (`%PDF-` dans le premier Ko) côté serveur
  (`415 SHARED_NOT_PDF`) et côté front (`looksLikePdf`) : un fichier d'équipe servi depuis
  notre origine pourrait être du HTML actif, quelle que soit son extension. `nosniff` en plus.
  Un faux `.pdf` garde l'explication et le téléchargement.
- `attachmentHeader` et `inlineHeader` passent de `app.js` à `api/src/disposition.js`, sans
  changement, pour servir aux deux routes.
- Dans l'arbre, un PDF n'est plus grisé (`is-foreign` = « WorkLogs ne l'ouvre pas lui-même »).

**Écartés.** Images et texte du partage en lecture : personne ne les a demandés, et le texte
s'ouvre déjà dans son éditeur. Annoter un PDF : demanderait une bibliothèque (accord requis).

**À l'intégration (v0.52.0).** Entre-temps, la PWA a reçu le partage par le relais (§29) :
une `<iframe>` n'envoie pas l'en-tête `Authorization` qu'il exige. Sur la PWA,
`sharedPreviewUrl` répond `null` et un PDF garde l'explication et son téléchargement.

## 35. Projets sur une rangée, gestion par-dessus ; mobile en une seule page — 2026-10-08

**Le besoin.** « Améliore grandement le design et l'UI/UX mobile afin que tous les panneaux
s'affichent mieux […] ; la liste des projets et **Gérer les projets** (aussi sur desktop)
prennent trop de place et rendent le layout moche quand il y a trop de projets. » Mesuré avec
seize projets : bandeau sur **deux rangées** même sur desktop (`flex-wrap` place d'après la
largeur max-content des pastilles, « Gérer » passait donc toujours à la ligne) ; gestion
dépliée = une ligne pleine largeur par projet, qui poussait journal, écriture et tâches hors
de l'écran ; sur mobile, ~110 px de bandeau puis une liste sans fin.

**Décisions.**
- **Une rangée, toujours** (`ProjectBar`). Les pastilles défilent : molette verticale
  convertie en défilement horizontal, fondu seulement du côté où il en reste, filtre actif
  ramené en vue. « Gérer » reste au bout, séparé d'un filet. La pastille active prend la
  **couleur de son projet** (`--project`) : on sait d'un coup d'œil dans quel projet on est.
- **La gestion s'ouvre par-dessus**, dans un `<dialog>` modal : fenêtre posée sous son bouton
  sur desktop (≤ 400 × 580 px), **feuille qui monte du bas** sur mobile. Création en tête,
  **Retrouver un projet** dès huit projets, seule la liste défile ; rien ne bouge derrière.
  Échap annule d'abord un renommage commencé, puis ferme ; fermer (bouton, Échap, clic sur le
  voile) valide le renommage en cours ; le focus revient au bouton. Clavier physique : le champ
  de création prend le focus ; écran tactile : non, pour ne pas faire surgir un clavier qui
  masque la liste. Ce n'est ni un onglet ni un mode (§1) : même nature que Paramètres.
- **Mobile (≤ 600 px) : une seule page qui défile**, en-tête compris. La marque et la
  recherche s'effacent en descendant (~120 px rendus au contenu), le bandeau projets reste
  collé en haut, la barre des panneaux en bas (§24). De 601 à 900 px rien ne change :
  l'en-tête y porte encore les interrupteurs.
- **Rien ne passe devant le contenu qui défile** (demande du même jour : « l'input Nouvelle
  tâche et le header En cours passent devant la liste des tâches », desktop comme mobile).
  La saisie et les intitulés de colonne étaient collants : les cartes défilaient dessous,
  dépassaient au-dessus de la saisie (le collant s'arrêtait à la marge du panneau) et sous
  l'intitulé sans fond. Colonnes côte à côte, la saisie devient **l'en-tête fixe du panneau
  Tâches** et seule la liste défile (`.board-lists`), coupée net sous un filet ; cartes
  empilées, tout suit la page. Audit des autres éléments collants : les **jours du journal**
  masquaient l'entrée qui passait dessous → plus collants ; sur mobile, les **barres d'outils
  des documents Google et Word du partage** restaient à moitié sous le bandeau projets → dans
  le flux (≤ 600 px). Gardés, parce qu'opaques, à fleur de leur zone et sans rien qui dépasse :
  le bandeau projets mobile (barre d'application), les barres d'outils Google et Word sur
  desktop (collées au ras de la colonne, comme dans Docs ou Word), les en-têtes du tableur
  (ligne et colonne figées dans leur propre zone) et la liste des onglets Google (colonne à
  part).
- **Cartes resserrées** : un seul cadre par panneau (plus de marge d'éditeur dans la carte,
  plus de second cadre autour des colonnes de tâches) ; « Nouvelle entrée » et « Nouveau
  document » côte à côte ; réglages de l'entrée en grille (date + projet, Écrire/Lire pleine
  largeur, Imprimer/Archiver/Supprimer à parts égales) ; actions tâche/IA sur une rangée qui
  défile ; barre de mise en forme sur une rangée qui défile au doigt.
  Paramètres et Documents Google deviennent des feuilles du bas, comme les projets.
- **Ouvrir amène à l'écriture** quand les cartes sont empilées (≤ 900 px) : ouvrir une
  entrée, une procédure, un document de tâche, un fichier partagé, ou en créer une, fait
  défiler jusqu'à la carte Écriture (`revealEditor`), titre juste sous le bandeau.

Aucune dépendance ajoutée, aucun mot de l'interface renommé : « Gérer les projets », « Nom de
… », « Supprimer … », « Nom du nouveau projet » restent les noms accessibles (le bouton
n'affiche que « Gérer » sur mobile).

**Ce que ça coûte.** Sur mobile, la recherche n'est plus visible une fois descendu : il faut
remonter. Le bouton n'est plus un `<details>` : le panneau fermé n'existe plus dans la page
(les tests vérifient son absence, plus son masquage). `:has()` décide si les actions de
l'entrée défilent sur une rangée (seulement sans formulaire ni message ouvert).

**Rouvrir** si la recherche doit rester à portée sur mobile : la réponse serait une loupe dans
le bandeau collé, pas un tiroir ni un hamburger (§16).

## 36. Procédure locale vers le partage : copiée au format choisi, dans le dossier choisi — 2026-10-08

**La demande.** « Déplacer les procédures créées en dehors des dossiers, en docx (ou au choix),
sur le TSE, dans le dossier partagé sélectionné. » Les procédures de l'équipe vivent dans
`00. PROCEDURE`, mais on les écrit d'abord hors du partage (colonne Procédures) ; il fallait
les y mettre sans repasser par un copier-coller ni écraser un fichier du même nom.

**Les choix.**
- **« ＋ Depuis une procédure… » dans la section Dossier partagé**, à côté de « ＋ Nouveau
  fichier… » : procédure (liste des locales non archivées), **format au choix** — Word
  (`.docx`, défaut demandé), Markdown (`.md`), Texte (`.txt`) — nom (prérempli du titre) et
  **« Dans » le dossier choisi** (la racine ou un dossier déplié, comme pour un fichier neuf).
  Pas d'onglet ni de mode (§1) : le même formulaire que les fichiers neufs.
- **Aucune route** : le front fabrique les octets (`procedureFileBytes`, `new-files.ts`, même
  modèle que les fichiers neufs — Word sans réparation, Markdown sans BOM, texte avec BOM
  pour les accents du TSE) puis appelle `POST /api/shared/create`, **création exclusive** :
  un nom pris est refusé, rien n'est écrasé. Le fichier s'ouvre au centre comme un neuf.
- **Word à partir du Markdown** (riche via `richToMarkdown`) : titre en `Titre1` (un `# …`
  en tête ne fait pas doublon), `##`/`###` en `Titre2`/`Titre3`, puces en `•`, cases en
  `☐`/`☑`, numéros écrits (`1.` — le modèle n'a pas de `numbering.xml`, §30), clôtures de
  code et séparateurs de tableau sautés, balisage en ligne retiré (`**`, liens…). Relu par
  `readDocxDocument` en test, comme les fichiers neufs.
- **Copie par défaut ; « Supprimer la procédure locale après l'envoi » en fait un
  déplacement.** La case est explicite et décochée : rien ne disparaît sans geste. Les
  **pièces jointes restent** sur l'origine (le partage a son propre historique, §25) —
  le formulaire le dit.
- PWA : même chemin par le relais (`createShared` relayé), comme les fichiers neufs.

**Ce que ça coûte.** Le Word perd la mise en forme riche (gras, tableaux, images : texte
seul) — c'est un envoi, pas une synchronisation. Au-delà du texte (tableaux, images),
repasser par « Ouvrir avec… » puis le partage.

**Rouvrir si** les procédures doivent garder leurs pièces jointes à l'envoi (les téléverser
dans le dossier à côté, avec le même nom) ou si le Word doit porter de vraies listes
numérotées (ajouter un `numbering.xml` au modèle, §30).

## 37. Le relais de la VM suit les releases tout seul — 2026-10-08

**La demande.** « Fais en sorte que le relais sur ma VM .203 soit mis à jour automatiquement à
chaque update. » Constat du jour même : la PWA 0.51.0 répondait « Introuvable. » en créant un
dossier, parce que le relais datait d'avant la 0.49.0 — sa mise à jour était une copie à la
main, oubliée.

**Les choix.**
- **La VM tire, GitHub ne pousse pas** : un minuteur systemd (`worklogs-relais-maj.timer`, 5 min)
  interroge l'API GitHub ; le dépôt est public, aucune clé à garder. Écarté : un job de
  `release.yml` qui se connecterait à la VM — il faudrait confier à GitHub une clé Tailscale et
  un accès root à une machine du réseau du bureau.
- **Les releases publiées, pas `master`** : c'est ce que la CI a validé, ça porte le numéro de
  la PWA et du desktop, et ça se compare. Le relais peut avoir quelques minutes de retard sur une
  PWA déployée depuis `master` avant la release ; plus des semaines.
- **Préparer à côté, basculer ensuite** : archive du tag, `npm ci --ignore-scripts` et chargement
  du module avant d'arrêter le relais ; la coupure dure une seconde.
- **La preuve est `/health`** : le relais dit sa version (`api/VERSION`, écrit par la mise à jour,
  `relayVersion()`), et la bascule ne compte que si c'est **la nouvelle** qui répond — un relais
  lancé à la main qui garderait le port ne passe pas pour elle.
- **Retour arrière automatique, code et base** (une version neuve peut migrer la base en
  démarrant), puis la version est **écartée** jusqu'à la suivante : sinon le relais serait coupé
  30 s toutes les 5 minutes. Un échec avant la bascule (réseau, npm) ne l'écarte pas : retenté.
- **Rien n'est tenté si le relais ne répond pas déjà** (partage démonté, VM qui redémarre) : la
  nouvelle version serait accusée à tort.
- Le script se remplace par celui de la release après chaque succès ; les unités systemd non,
  elles portent des chemins propres à la VM.

**Écartés.** Suivre `master` (pas encore validé au moment du push, pas de numéro) ; un paquet
`.deb` du relais (un artefact de plus à construire et publier pour une seule machine) ; garder
plusieurs versions d'avance sur le disque (la VM est pleine à 94 %, les releases restent sur
GitHub).

**Rouvrir si** la PWA se met à dépendre de routes qui arrivent sur `master` longtemps avant la
release : suivre alors les commits de `master` à CI verte.

## 38. Images dans les documents Word du partage, et images du partage — 2026-10-21

**La demande.** « Voir les images et pouvoir en insérer dans un docx directement depuis
WorkLogs, même chargé depuis un dossier partagé. » L'aperçu des pièces jointes (§15) montrait
déjà les images d'un `.docx` ; l'éditeur du partage (§26) n'en affichait que le nom, « Image —
conservé », et les fichiers image du partage étaient grisés (§34, écartés faute de demande).

**Les choix.**
- **Les images d'origine restent des objets conservés** : affichées dans leur cadre, recopiées
  octet pour octet, jamais redimensionnées. Leurs octets passent par une option de l'extension
  (`docxImages` → `DocxAtom.configure({ images })`), **pas par les attributs** : le brouillon et
  les empreintes ne portent que le document, pas des mégaoctets d'images qu'on ne modifie pas.
- **Une image insérée est un nœud `docxImage`**, son propre paragraphe, écrite comme Word
  l'écrit (`wp:inline`) : un média `word/media/worklogsN.ext`, une relation `rIdWorkLogsN`, le
  type de contenu de l'extension s'il manque, `docPr` au-dessus du plus grand du document.
  Rien d'autre ne change hors du corps. Taille : celle de l'image à 96 ppp, réduite à la
  largeur utile de la page (`pgSz` − marges de la dernière section). Espaces de noms déclarés
  sur l'élément, comme python-docx : un document qui ne les déclare pas à la racine reste
  valide. Vérifié en ouvrant le fichier envoyé dans LibreOffice (`pdfimages`) : image à sa
  place, à la bonne taille, celles d'origine intactes.
- **PNG, JPEG, GIF seulement**, reconnus à leurs octets : ce que Word et LibreOffice lisent
  sans conversion. WebP, SVG, HEIC sont refusés avec un message plutôt que convertis.
- **Coller une capture d'écran insère l'image ; coller du texte reste du texte.** Word et Excel
  joignent une image de la sélection au texte copié : dès qu'il y a du texte, c'est lui qui gagne.
- **Le brouillon porte les images insérées** (en `data:`), sinon elles seraient perdues à la
  fermeture. Il est plafonné (`MAX_DRAFT`, 4,5 Mo) et un brouillon refusé bloque l'envoi : au-delà
  d'environ 3 Mo d'images en attente, l'insertion est refusée avec un message (« enregistre sur
  le partage avant d'en ajouter une autre »). Une fois envoyée, une image devient un objet
  conservé et ne pèse plus dans le brouillon.
- **Les fichiers image du partage se voient sur place**, en `data:` depuis les octets déjà
  chargés, reconnus à leurs octets (`imageMime`) : pas de route serveur à ajouter, et ça marche
  aussi sur la PWA, où l'`<iframe>` du PDF ne passe pas (§34). Un faux `.png` (du HTML) garde
  l'explication et le téléchargement.

**Écartés.** Réduire une photo trop lourde dans le navigateur (canvas) : une perte de qualité
silencieuse, et personne ne l'a demandée ; images flottantes ou habillées, redimensionnement
à la souris, légendes : « Ouvrir avec… ». Une route serveur pour l'aperçu des images (ébauchée
sur la copie principale) : inutile une fois les octets dans le navigateur.

**Rouvrir si** des photos de téléphone (4 Mo et plus) doivent entrer telles quelles : relever
alors `MAX_DRAFT` et la limite JSON (`app.js`, `relay.js`), ou réduire l'image à l'insertion.

## 39. L'accès au relais revient du compte Google, chiffré — 2026-10-21

**La demande.** « Sur la PWA de mon téléphone j'ai perdu l'accès au serveur distant et j'ai la
flemme de remettre l'URL et de regénérer un code » — puis, précisé : **pas en clair dans Google
Drive**, mais enregistré et rechargé automatiquement. Revient en partie sur §29 (« le code reste
sur le téléphone, jamais synchronisé »).

**Le choix.** Un hash ne convient pas : le téléphone doit présenter le code lui-même
(`Authorization: Bearer`). La PWA le **chiffre** (AES-GCM, IV aléatoire, donnée associée
`worklogs-relais-v1`) avec l'adresse et la date d'enregistrement, et garde le chiffré dans
`WorkLogs/WorkLogs relais.json` (étiquette `worklogs_type=relay`, autorisation `drive.file`
déjà accordée : rien de plus à accepter).
- **La clé n'est stockée nulle part.** Le Worker la recalcule (`POST /relay-key`) :
  HMAC-SHA256 du secret qu'il détient déjà (`GOOGLE_CLIENT_SECRET`) et de l'identifiant Google
  du compte (`sub`). Il ne la rend qu'à un jeton d'accès que Google confirme (`tokeninfo`)
  émis pour le client intégré (`GOOGLE_CLIENT_ID`, variable publique de `wrangler.toml`) et
  encore valide, et seulement à l'origine de la PWA. Un autre compte obtient une autre clé.
- **À part de `WorkLogs backup.json`** : le desktop réécrit la sauvegarde sans connaître le
  relais (le champ y serait perdu), et l'export téléchargé ne doit pas emporter le code.
- **Quand.** « Enregistrer » envoie la copie, « Oublier ce relais » la met à la corbeille (un
  oubli fait hors connexion est retenu, et la copie plus ancienne ne revient pas). Une fois par
  ouverture de la PWA et à chaque connexion Google, la synchro compare : rien ici → la copie
  revient et la colonne Procédures se relit ; sinon le plus récent (`saved_at`) gagne. Un
  échec (Worker, Drive) ne gêne jamais la synchro des données ; nouvel essai au passage suivant.
- Client Google personnel (sans le Worker) : rien ne part, l'accès reste sur le téléphone.

**Limites assumées.** Qui tient le compte Google tient l'accès : c'est le but (« reload
auto »), et il faut en plus être dans le réseau Tailscale pour joindre le relais. Le fichier
Drive seul (partagé par erreur, export Google, autre application) ne livre rien. Changer le
`GOOGLE_CLIENT_SECRET` du Worker change la clé : l'ancienne copie devient illisible, elle part
à la corbeille et la suivante la remplace (ressaisie une fois si le téléphone l'avait perdue
entre-temps).

**Rouvrir si** le Worker cesse d'être le passage obligé de la connexion Google, ou si le relais
sort du seul réseau Tailscale.

**Remplacé le 2026-10-29 (§55)** : plus de code, la copie ne garde que l'adresse, en clair ;
`/relay-key` est retiré du Worker.

## 40. Changer de projet referme ce qui appartient à l'ancien — 2026-10-21

**La demande.** « Quand on change de projet, les documents/fichiers ouverts ou édités dans le
projet précédent restent affichés alors que les procédures, entrées et tâches listées sont bien
celles du projet sélectionné ; cela crée des incohérences. »

**Constaté avant de coder.** Le journal, les tâches et les procédures relisent l'état filtré,
mais deux choses vivaient en dehors : `sharedPath` (le fichier du dossier partagé au centre)
n'était jamais refermé, et l'entrée ouverte restait affichée jusqu'au retour de la nouvelle
entrée. La fenêtre « Documents Google » ouvrait en plus un document sans suivre son projet,
contrairement à une carte de tâche.

**Les choix.**
- **Le centre suit le filtre projet.** Changer de projet referme le fichier du partage et
  l'entrée ouverte ; le rechargement rouvre ensuite la première entrée du projet choisi. Une
  lecture d'état déjà en vol est invalidée pour ne pas réafficher l'ancien filtre.
- **« Tout » ne ferme rien.** L'entrée et le fichier y restent dans les listes : les garder ne
  crée aucune contradiction. Recliquer sur la pastille active garde donc le travail en cours.
- **Le brouillon d'abord.** Un fichier du partage modifié mais pas envoyé passe par la garde
  existante (Envoyer · Garder le brouillon ici · Annuler), après un envoi des sauvegardes en
  attente. « Annuler » annule aussi le changement de projet, sinon le fichier serait resté
  ouvert sous les listes d'un autre projet.
- **Documents Google : le document mène au projet.** Ouvrir un document depuis la fenêtre
  « Documents Google » applique le même réflexe qu'une carte de tâche : le filtre passe au
  projet du document. Le journal ne montre donc pas un document qui n'appartient pas à la
  liste affichée.
- **Jamais une archive (2026-10-22).** Ce qui se rouvre tout seul est la plus récente entrée
  **non archivée** du journal, sinon une procédure non archivée, sinon rien : une archive
  ouverte sans l'avoir demandée passait pour un document en cours. Ouverte exprès depuis les
  Archives, elle porte le bandeau « Document archivé » (aussi quand une tâche terminée
  l'archive sous les yeux).

**Écartés.** Vider le centre sans rien rouvrir (un écran vide après chaque pastille, alors que
l'ouverture d'une entrée est le geste courant) ; fermer aussi le fichier en revenant à « Tout »
(il y est visible) ; demander le projet du fichier au serveur à chaque clic de pastille (un
aller-retour pour une règle qui ne dépend pas du contenu du fichier).

**Rouvrir si** plusieurs fichiers d'un même projet doivent rester ouverts côte à côte (il
faudrait alors une navigation par onglets, refusée en §1) ou si l'on veut conserver le fichier du
partage en passant d'un projet à l'autre (il faudrait alors vérifier sa présence dans le dossier
relié, adresse du partage à l'appui).

## 41. Assistance IA : contexte du projet, affinement et actions sourcées — 2026-10-21

**Le besoin.** Rendre les fonctions IA plus pertinentes et plus faciles à ajuster dans
l'écran existant. Les suggestions depuis une tâche ne connaissaient que les titres des
documents liés ; celles d'une note lisaient son début. Une régénération ne permettait
pas d'indiquer ce qui devait changer.

**Les choix.**
- `ai-context.ts` prépare le même contexte pour notes, tâches et fichiers du partage :
  fiche facultative par projet, tâches voisines et vocabulaire du même projet, puis
  documents liés ou pertinents par mots du titre et de l'extrait. Trois sources de
  2 000 caractères maximum ; les passages sont choisis dans le document, pas seulement
  au début. Projet et origine Google sont vérifiés avant et après lecture. Une lecture
  impossible interrompt la demande au lieu de faire croire à un contexte complet.
- Les fiches de projet sont dans `localStorage`, comme le profil métier : aucune
  migration ni nouvelle donnée synchronisée. Le libellé dit « sur cet appareil ».
  Pour le partage, seul un projet explicitement sélectionné apporte du contexte local.
- Les documents transmis sont visibles après le premier geste et excluables pour les
  suivants. Une sélection changée invalide les propositions et les réponses encore en
  vol qui s'appuyaient dessus. Les documents Google et le contenu des pièces jointes
  gardent l'exclusion des décisions §17/§23. Les cinq documents principaux d'une
  procédure tirée d'une tâche restent bornés à 12 000 caractères au total (§31) ; liés
  exprès, ils en restent les sources même s'ils appartiennent à un autre projet.
- Un affinement transmet la source originale, la proposition précédente et une
  instruction courte. Le brouillon précédent ne devient jamais une source de faits ;
  les règles de fidélité et les marqueurs Word restent applicables. Même composant
  `AiRefinement` dans les relectures, procédures et créateurs de sous-tâches.
- L'extraction ne produit que des propositions : JSON validé, huit actions au plus,
  extrait exact obligatoire, doublons et cases terminées écartés. Une date n'est gardée
  que si elle est calendairement valide et écrite littéralement dans le passage cité.
  L'utilisateur sélectionne et peut corriger avant création par la route transactionnelle
  existante `POST /api/entries/:id/task`. Les liens existants sont relus avant une
  nouvelle tentative ; les créations réussies ne sont pas rejouées.
  (2026-10-29) Le tableau se **lit** avec tolérance — prose ou bloc de code autour,
  enveloppe `{"actions": […]}` — mais chaque action reste validée comme ci-dessus. Même
  lecture pour « ✨ Trouver la doc ». Extraction et suggestion de tâches passent à
  `DOCUMENT_MAX_TOKENS` (8 000) : priorité, explication et extrait par tâche, plus la
  réflexion du modèle, pouvaient dépasser 3 072 jetons. Motif : refus « les actions
  doivent être un tableau JSON » sur une vraie suggestion, réponse non conservée.
- Les frappes pendant une suggestion sont conservées. Un changement de projet, de
  contenu source ou de sélection est vérifié avant application/création ; une réponse
  tardive ne rouvre pas le document quitté.

**Validation.** Tests purs des prompts, de la sélection de contexte et des réponses ;
gestes sur la vraie API de test ; parcours Chromium tâche, mobile et partage. Le service
IA est simulé dans ces tests : ils prouvent les garde-fous et le parcours, pas la qualité
d'un modèle réel. La recette §14 de `04-RECETTES.md` donne les cas à juger avec une clé réelle.
Aucune dépendance, route, migration, onglet ou mode ajouté.

**Rouvrir si** la recherche par mots manque régulièrement une procédure utile (mesurer
sur les cas réels avant d'ajouter un index sémantique), si les fiches doivent suivre Drive,
ou si l'on veut consulter des pièces jointes ou des documents Google avec l'IA.

## 42. L’IA complète le document en cours — 2026-10-21

**La demande.** « En plus de suggérer des sous-tâches je voudrais une feat qui permet de
terminer/compléter l'entrée, la tâche ou la procédure en cours d'édit (par rapport à ce qui a
déjà été saisi dedans) afin que l'IA assiste vraiment la personne qui rédige la doc, voire même
qu'il n'ait rien à rédiger à part le titre et certains points importants. »

**Les choix.**
- **Un bouton, « ✨ Compléter »**, dans la rangée IA de l'éditeur. Sur une note locale du
  journal, Markdown ou riche, il rédige la note complète (`completeNote`, `ai-suggest.ts`) ;
  sur une procédure, du journal ou du partage, c'est « ✨ Suggérer une procédure » renommé,
  consigne inchangée (§23, §30). Ni onglet, ni mode, ni route, ni dépendance, ni migration.
- **Ce qui part** : titre, contenu (une note riche passe par le pont Markdown, §23), repères
  du projet (§41), références sélectionnées, titres des tâches explicitement liées, noms des
  pièces jointes ; le texte déjà écrit en dernier. Depuis le correctif du 2026-11-05,
  les tâches voisines et le vocabulaire global des titres du projet sont
  exclus de cette complétion et du contexte affiché. Plafond de 12 000 caractères,
  comme la mise en page.
- **La consigne** développe chaque point en phrases courtes ; intertitres et cases « - [ ] »
  seulement si la note en a besoin ou les mentionne. Tout ce qui est écrit est gardé —
  commandes et valeurs à l'identique, cases cochées ou non — et le sens ne bouge pas : une
  action prévue reste à faire, rien ne devient « fait ». Le titre et le texte de la note
  sont les seules sources de faits : un résultat, une valeur, une date ou une personne
  absents de la note restent « à préciser ». Le contexte peut éclairer le vocabulaire et
  les contraintes de rédaction, sans ajouter de faits ni déplacer le sujet de l’entrée.
  Avec un titre seul : le plan de la note.
- **Relue avant d'être écrite**, comme toute proposition (§17) : « Note proposée », puis
  « Appliquer la note », « Rafraîchir » ou « Ignorer », et l'affinement de §41. Refusée si la
  note a changé pendant l'appel.
- **Une tâche n'a pas de texte**, donc pas de bouton sur sa carte : « ＋ Entrée liée »,
  « Créer et ouvrir », les points importants, puis « ✨ Compléter » ; la demande connaît la
  tâche liée.
- **Pas pour un document Google** (§17, §23) : pas de bouton, rien ne transite.

**Écartés.** Un champ de texte sur la carte de tâche (l'entrée liée porte déjà ce texte) ;
écrire sans relecture, ou compléter pendant la frappe (§17 : jamais d'envoi sans geste) ;
envoyer un document Google ; un bouton de plus sur les procédures (le geste est le même :
compléter à partir du titre et de l'existant).

**Ce que ça coûte.** Une note riche repasse par le Markdown : surlignage, couleurs et
alignements sont remis à plat, et une case proposée y devient une puce (l'éditeur riche n'a
pas de cases).

**Validation.** Tests purs de la consigne et des refus sans appel réseau ; gestes sur la vraie
API de test (note Markdown, note riche, « Plus court », note Google). Le service IA y est
simulé : la qualité d'un modèle réel se juge avec la recette §14 de `04-RECETTES.md`.

**Rouvrir si** la note complétée invente en usage réel (resserrer la consigne, ou ne compléter
que ce qui suit le dernier point) ; si la perte de mise en forme d'une note riche gêne (§23 :
faire travailler l'IA en HTML) ; si une tâche doit porter son propre texte.

## 43. Retrouver la doc d’une tâche, dans WorkLogs et sur le partage — 2026-10-21

**La demande.** « Je veux que par rapport à une tâche existante on puisse facilement à l'aide
d'un bouton sur la tâche et grâce à l'assistance de l'IA retrouver la doc ou procédure qui peut
permettre de la compléter si elle existe dans les procédures ou locales mais aussi sur le
serveur distant. »

**Les choix.**
- **Un bouton au pied de la carte**, « ✨ Trouver la doc », à côté de « ✨ Procédure » ; la liste
  « Documents trouvés » s'ouvre dans la carte, comme le lieur de documents. Ni onglet, ni mode,
  ni route, ni migration, ni dépendance.
- **L'IA choisit les mots, le code cherche.** Elle reçoit le titre et le statut de la tâche, son
  projet (nom, contexte IA du projet, vocabulaire des titres) et les titres des documents liés,
  et rend au plus six termes courts en tableau JSON (`suggestSearchTerms`). **Aucun contenu**
  ne part : des titres suffisent pour deviner les mots, et chercher dans tous les projets ne
  doit pas envoyer leurs textes à un tiers. Réponse illisible : erreur, rien n'est cherché.
- **Chaque mot est cherché tel quel, un à la fois** (`web/src/doc-finder.ts`) : dans WorkLogs
  par la recherche existante (`/api/state?q=`, titres et textes, tous projets, archives
  comprises ; le stockage de la PWA fait de même) et sur le partage par sa recherche de noms
  (`/api/shared/search`, bornée en temps §25 ; sur la PWA, par le relais §29). Seuls les
  fichiers comptent, pas les dossiers.
- **Un classement prévisible** : un mot pèse d'autant plus qu'il est haut dans la liste de l'IA,
  le double s'il est dans le titre — un nom de fichier compte comme un titre, c'est tout ce que
  lit la recherche du partage. À égalité : procédure (elle explique), note (elle raconte),
  fichier du partage (trouvé par son seul nom), puis le plus récent. Huit au plus ; les
  documents déjà liés ne reviennent pas.
- **Le partage ne bloque jamais WorkLogs.** Non réglé, relais injoignable ou en panne au premier
  mot : WorkLogs seul, et la liste le dit. Tombé en route : ce qui est trouvé reste (« recherche
  partielle ») et les mots suivants ne l'attendent plus. Hors ligne : les dernières listes vues.
- **Ouvrir suit le projet** (§40) : une entrée d'un autre projet fait basculer le filtre, même
  absente de l'état filtré (`openDocument` reçoit le projet que la recherche connaît) ; un
  fichier du partage s'ouvre au centre comme depuis l'arbre. **Lier** prend la route de
  « ＋ Documents » : sur une tâche terminée, le document passe donc aux archives (§31).

**Écartés.** Envoyer le contenu des documents candidats à l'IA pour qu'elle les classe (des
textes d'autres projets partiraient, pour un gain non mesuré) ; lire le contenu des fichiers du
partage (chaque fichier lu par le réseau SMB : trop lent, d'où une recherche bornée aux noms) ;
une recherche automatique à l'ouverture de la carte (un appel IA sans clic, contraire au §17) ;
une route de recherche « l'un des mots » sur le partage (six recherches bornées suffisent, sans
toucher au serveur ni au relais).

**Validation.** Tests purs de la consigne et du nettoyage des mots (sans clé, rien ne part), du
classement et des pannes du partage ; trois parcours sur la vraie API de test (partage relié,
partage absent, réponse illisible). Le service IA y est simulé : la pertinence des mots d'un
vrai modèle reste à juger en usage.

**Rouvrir si** les résultats sont trop bruyants (un passage IA de classement sur les seuls
**titres** trouvés), si six recherches sont trop lentes sur le vrai TSE (chercher d'abord dans
le dossier relié au projet), ou si les accents font manquer des documents : le `LIKE` de SQLite
ne plie ni les accents ni la casse hors ASCII (« procedure » ne trouve pas « procédure »).

## 44. Les actions IA derrière un seul « ✨ IA » — 2026-10-22

**Le besoin.** Chaque action IA était une pastille de plus : jusqu'à cinq dans la rangée d'une
note, à côté de « ＋ Créer une tâche liée » et « ＋ Lier une tâche existante », deux au pied de
**chaque** carte de tâche, deux dans un fichier du partage. Demande : les ranger dans un menu.

**Décision.**
- **Un bouton « ✨ IA », un menu par endroit** (`AiMenu.tsx`) : note ou procédure, fichier du
  partage, carte de tâche. Les actions dépendent de ce qui est ouvert : un menu global dans
  l'en-tête aurait dû deviner sa cible. Sans action possible (document Google), pas de bouton.
- **Au bout de sa rangée, ouvert vers la gauche** : le menu reste dans la colonne, même au pied
  d'une carte du panneau Tâches (dont le débord est coupé). Sur mobile, il se fait voir en
  entier au-dessus de la barre du bas (`scroll-margin-bottom`).
- **Le clavier du menu du compte** (flèches, Échap, Tab) plutôt qu'un `<details>` ou l'API
  `popover` : le geste existe déjà, il se teste dans jsdom, et le menu ne doit pas se coller
  ailleurs que sous son bouton (le positionnement CSS par ancre n'est pas garanti sur tous
  les navigateurs de la PWA).
- **L'attente s'affiche sur le bouton** (« Rédaction… », « Mise en page… », « Recherche… ») :
  le menu se referme au choix et rend le focus au bouton. Le résultat (proposition à relire,
  « Affiner », « Retirer ») reste où il était, sous la rangée.
- **Les actions perdent leur ✨**, porté une fois par le bouton ; leur infobulle dit toujours
  ce qui part au service IA.

**Écartés.** Mettre dans le menu le **✨ Suggérer** du formulaire « ＋ Entrée liée » : seule
action de ce formulaire, il remplit la zone juste au-dessus — un menu d'une ligne aurait
ajouté un clic sans rien ranger. Une ligne d'explication sous chaque action (l'infobulle le
fait, et le menu doublait de hauteur).

**Validation.** Un geste dans `App.test.tsx` (ordre des actions, flèches, Échap, clic
extérieur, attente sur le bouton, focus rendu) ; les tests et parcours IA existants passent
par le menu (`aiAction` dans `App.test.tsx`, trois specs Playwright).

**Rouvrir si** une action IA devient quotidienne au point de mériter sa pastille, ou si le menu
doit s'ouvrir vers le haut (bas d'écran sans place) : alors le positionner au calcul.

## 45. Une procédure ouverte déplie la colonne Procédures — 2026-10-22

**La demande.** « Si le document affiché dans le module Écriture est une procédure, il faut que
ça déplie l'onglet Procédures pour voir directement d'où provient le document. »

**Décision.** Un seul point, `App.tsx` : dès qu'une procédure non archivée s'affiche au centre,
la colonne Procédures s'affiche (`showProcedures`), où `ProcedureList` la surligne déjà. Le
réflexe vaut pour une tâche, « Trouver la doc », la recherche ou une procédure créée par l’IA.
**Exception du 29 décembre 2026.** Changer de projet conserve l’état choisi du panneau,
même si le filtre sélectionne automatiquement une procédure ou la révèle derrière un fichier partagé.
- **Une fois par procédure.** Masquer la colonne ensuite tient tant que la même procédure reste
  ouverte : l'outil ne reprend pas la main sur un choix qu'on vient de faire. Ouvrir une autre
  procédure (ou revenir à celle-ci après une note) redéplie.
- **Rien pour une archive** : elle n'est pas dans la colonne, la déplier ne montrerait rien ;
  le bandeau « Document archivé » dit déjà d'où elle vient (§40).

**Écarté.** Déplier aussi pour un fichier du dossier partagé (son arbre est dans la même
colonne) : la demande parle des procédures, et l'arbre ne déplie pas encore les dossiers
jusqu'au fichier ouvert. **Rouvrir si** c'est demandé : la même ligne, avec `sharedPath`.

---

## 46. Catégories imbriquées dans chaque projet — 2026-10-26

**Demande.** Ranger les tâches, objectifs et entrées dans des sous-catégories visibles,
filtrer leur contenu et regrouper les listes.

**Choix.** Une arborescence par projet, commune aux notes, tâches et procédures ; chaque
élément a au plus une catégorie. Elle complète le projet et les statuts existants sur le
même écran. Le bandeau montre les arbres, les couleurs et les compteurs ; les cartes
montrent le chemin. Le filtre inclut les descendants et se cumule à la recherche ;
« Sans catégorie » aide à ranger l'existant. Le regroupement est un choix d'affichage,
sans changer les dates, statuts ou positions de glisser-déposer.

**Intégrité.** Migration additive ; parent et contenu doivent rester dans le même projet,
cycles refusés. Reclasser une catégorie conserve ses enfants ; la supprimer remonte ses
enfants et son contenu dans son parent (ou à la racine sans catégorie), avec confirmation.
Changer le projet d'un élément libère le classement précédent ; les créations liées et
copies héritent de la source. Une suppression attend les sauvegardes de l'éditeur.

**Tous les appareils.** Même modèle dans SQLite et IndexedDB v2 (service worker aligné),
sauvegardes v2 rétrocompatibles, import mobile, fusion Drive par date de modification et
pierres tombales. Des reparentages concurrents peuvent former un cycle absent des deux
sources : la fusion le casse de façon déterministe avant validation/restauration.
Aucune dépendance, aucun onglet ajouté.

**Validation.** Tests API (CRUD, migration, validations et filtres), sauvegardes/fusion,
PWA et gestes intégrés ; parcours navigateur desktop/mobile. Bilan de la recette complète
dans `00-HANDOVER.md`.

---

## 47. Le carnet de bord : une page au centre, des outils sur les côtés — 2026-10-23

**La demande.** « Améliore grandement le design, l'UI, le layout et l'UX ainsi que le
responsive afin que tout reste beau, ergonomique et intuitif ; fais aussi une passe de refactor
et optimise les performances en gardant le code propre. » Constaté avant de coder (captures
à 1440, 1100, 800, 412 et 844 × 390 px, jeu de données réaliste dans `.design/`) : tout
portait un cadre de la même force — champs, pastilles, boutons, cartes, badges — l'œil n'avait
nulle part où se poser ; le centre ressemblait à un formulaire (titre dans un cadre, réglages
et « Supprimer » en rouge plein à chaque ouverture) ; chaque procédure affichait trois
boutons dont un « Supprimer » rouge ; à 1 100 px, un bloc de code à longue ligne **élargissait
la page hors de sa colonne** (piste de grille `1fr` dont le minimum est le contenu) ; les
statistiques de l'en-tête n'apparaissaient qu'à partir de 1 560 px, jamais dans la fenêtre
desktop par défaut (1 440) ; `.columns` cumulait une quarantaine de règles de grille, une
par combinaison de panneaux (journal, écriture, tâches, procédures, document Google avec ou
sans tâches).

**Décisions.**
- **Une identité, tirée du logo** : la page crème et le marque-page ambré. Le centre est
  une page (`--paper`, entre le fond et les panneaux ; un soupçon de crème en thème clair),
  les côtés sont des outils, plus denses. L'**ambre** (`--mark`) ne sert qu'à deux signaux :
  le nœud d'**aujourd'hui** sur le fil du journal et le liseré des tâches **épinglées**. Le
  fil du journal reste la seule signature (§24) ; il est juste plus affirmé (nœud ambré,
  liseré de la couleur du projet sur la ligne ouverte).
- **Les traits disent la structure, pas la décoration** : seuls les panneaux, les champs et
  les cartes gardent un filet (`--line`, `--line-soft`) ; pastilles, badges et étiquettes
  sont une teinte sans cadre. Trois familles de boutons seulement : l'aplat accent
  (`.task-primary`), le cadre discret (`.ghost`) et le symbole (`.icon`). **Supprimer** est
  du texte rouge dont le fond ne s'allume qu'au survol. Sur les cartes de tâche, ★ et ✕
  **apparaissent au survol ou au clavier** ; l'épingle posée reste visible (c'est un état) ;
  au doigt (`hover: none`), tout reste visible. Les actions d'une procédure (Modifier,
  Supprimer, ＋ Fichier) sont du texte discret, une procédure par ligne.
- **Une seule famille de caractères** (la pile système humaniste), un seul monospace
  (`--font-mono`, qui remplace huit piles écrites à la main) ; les chiffres sont
  tabulaires partout. Pas de police embarquée (§24 tient : zéro dépendance).
- **Les colonnes sont une rangée flexible** (`display: flex`) : chaque panneau a sa largeur
  (`flex-basis` = la poignée, `min-width` = la borne), le centre prend le reste, un panneau
  replié disparaît avec sa poignée. Les quarante règles de grille deviennent une dizaine, et
  toute combinaison future est gratuite. La poignée des procédures chevauche la bordure de
  la colonne (`margin: 0 -4px`), comme avant. Les pistes de la feuille Markdown passent en
  `minmax(0, 1fr)` et `.prose` en `min-width: 0` : le débordement d'un bloc de code est
  corrigé.
- **L'en-tête s'allège** (icônes SVG en ligne, boutons sans cadre, recherche en champ plein,
  version en texte) et les **statistiques reviennent dès 1 300 px**. Sur tablette
  (640–900 px), les trois colonnes de tâches sont **côte à côte** ; sur téléphone, les icônes
  de l'en-tête sont des cibles de 44 px sur fond léger. Le reste du mobile (§16, §35) ne bouge
  pas : mêmes points de rupture, mêmes barres, mêmes cibles.
- **Performances.** Le paquet est **découpé** : l'éditeur riche (Tiptap/ProseMirror, 444 Ko),
  les éditeurs du dossier partagé (Word, Excel, CSV, 126 Ko), Google Drive et ses documents,
  l'aperçu de fichier se chargent à la demande (`React.lazy`) ; le premier chargement passe
  de 1 110 à 471 Ko (350 → 148 Ko compressés). Le service worker **précache tous les
  morceaux du build** (`emit-sw.mjs` injecte la liste), la PWA les a donc hors ligne. Les
  trois colonnes latérales sont mémoïsées et leurs gestes stables : taper dans la recherche
  ne redessine plus le journal, les cartes ni les procédures ; la saisie « Nouvelle tâche »
  vit dans son propre composant ; le contexte IA d'une carte n'est calculé qu'au clic.
  `App.tsx` retient ses réglages par un seul `usePersisted` (mêmes clés, mêmes valeurs).

**Écartés.** Un empattement pour le document et un fond crème général (le lieu commun des
pages générées, et une police de plus à embarquer) ; déplacer les statistiques hors de
l'en-tête (§33 en a fait des liens vers les vues) ; un tiroir ou un hamburger (§16) ; un
mode « compact » (§1).

**Ce que ça coûte.** Sur desktop, ★ et ✕ d'une carte demandent un survol ou le clavier
(les noms accessibles ne changent pas ; Playwright clique un élément à `opacity: 0`). Sur la
PWA, la première ouverture d'un document riche après une mise à jour télécharge son morceau
(précaché dès l'installation du service worker suivant). `styles.css` est réécrit : son
historique git repart de ce lot.

**Rouvrir si** une action révélée au survol est manquée à l'usage (la rendre visible, pas
un menu) ; si la page centrale paraît trop proche des panneaux en thème sombre (`--paper`
est la seule valeur à bouger).

---

## 48. Ranger sans encombrer l'écran et garder la saisie — 2026-10-27

**Demande.** « J'ai encore des bugs de champs de texte qui ne fonctionnent plus et ne répondent
plus dans les catégories et je trouve l'interface un peu chargée : améliore grandement l'UI/UX
et le responsive. Je veux aussi que les tâches sélectionnent automatiquement leur catégorie
lorsque les entrées associées en possèdent déjà. »

**Saisie desktop (la cause, mesurée).** Un champ WorkLogs peut garder le focus DOM pendant
que la vue Google détient le clavier natif : on tape dans le nom de catégorie, on clique dans
le document Google, on revient cliquer le même champ — aucun `focusin` ne se produit, le
correctif du §14 ne réclamait donc rien et les frappes partaient dans Google. Reproduit sous
Electron/Xvfb : `webContents.isFocused()` reste à `false` après le clic (test rouge sans le
correctif). `keyboard-claim.ts` écoute maintenant aussi `pointerdown`, en capture, sur les
champs et contenus éditables ; hors desktop, aucun écouteur. Le même parcours vérifie le
chemin du bouton (« ＋ Catégorie », focus posé par programme) : celui-là marchait déjà par
`focusin`. Une frappe Playwright seule ne prouverait rien (elle court-circuite le clavier natif) :
le test lit `isFocused()` des deux `webContents` avant et après le vrai clic.

**Catégories : un bouton, une fenêtre.** Le bandeau des catégories (une rangée de plus sous
les projets, puis un sélecteur, une case et un panneau dépliable qui poussait le contenu) est
remplacé par **un seul bouton dans le bandeau des projets**, entre les pastilles et « Gérer ».
Il ouvre la même fenêtre que la gestion des projets (§35) : sous le bouton sur desktop,
feuille du bas sur téléphone, pleine hauteur en paysage. Elle réunit filtre (Toutes, Sans
catégorie, l'arbre avec couleurs et compteurs), regroupement et rangement ; choisir un filtre
la referme, et le bouton affiche alors la catégorie dans sa couleur (son nom accessible dit
le chemin complet). Formulaire en tête, liste seule qui défile, retrait par la profondeur au
lieu des « ↳ » ; Entrée enregistre, Échap ferme le formulaire puis la fenêtre, le focus
revient au bouton d'origine. Actions ＋ ✎ ✕ au survol à la souris, cibles de 44 px au doigt.
Sur téléphone, le bouton n'est qu'une icône tant qu'aucun filtre n'est posé : le bandeau collé
reste sur une rangée. Gain : une rangée sur desktop comme sur mobile, et plus rien ne bouge
sous la souris quand on range. **Coût mesuré** : la rangée des pastilles, plus étroite sur
téléphone, a révélé un conflit latent — l'aimantation du défilement (`scroll-snap`, §35)
ramenait la rangée sur un point d'accroche juste après le défilement qui montre le projet
choisi, laissé à moitié hors champ (bord droit à 279 px pour une rangée finissant à 249).
L'aimantation est retirée ; le parcours mobile du bandeau, rouge en CI, repasse au vert.

**Écarté.** Le premier lot de cette reprise gardait un sélecteur natif permanent, une case
« Regrouper » et un panneau « Gérer » déplié dans le flux : toujours une rangée, deux
« Gérer » empilés sur mobile, un contenu poussé vers le bas. Un menu dans le `<select>`
(« Gérer… » comme dernière option) : les flèches du clavier l'auraient déclenché.

**Cartes et éditeur allégés.** Le pied des cartes (＋ Documents, ＋ Entrée liée, ✨ IA) et le
✕ d'un document lié suivent la règle de ★ et ✕ (§47) : au survol ou au clavier, place
réservée, toujours visibles au doigt. Le compteur « 📎 N » des étiquettes et l'intitulé
« 📎 N documents » répétaient la liste qu'ils annonçaient : retirés ; chaque document tient
sur une ligne, origine et date dans l'infobulle. Dans l'éditeur, Imprimer, Archiver et
Supprimer sont groupés (un retour à la ligne ne les sépare plus) et, colonnes côte à côte,
les sélecteurs prennent la largeur de leur choix (`field-sizing: content`), pas celle du
plus long chemin de catégorie. Tablette tactile : pastilles du bandeau à 40 px.

**Classement automatique.** Au lien ou au classement d'une entrée associée, une tâche libre
reprend l'unique catégorie présente parmi ses entrées du même projet. Une tâche classée garde
son choix, même si un document lié ensuite porte une autre catégorie ; plusieurs catégories
distinctes restent ambiguës pour une tâche libre. Aucun projet n'est changé implicitement.
Le rattrapage initial ne joue qu'une fois : les choix « Sans catégorie » ultérieurs restent
intacts au redémarrage. Marqueur local, sans table ni version IndexedDB supplémentaire.
SQLite groupe mutation et héritage dans une transaction ; la PWA les sérialise et inscrit
chaque tâche persistée dans l'outbox avant notification ou reprise après erreur.
**Pendant l'édition d'une tâche**, le formulaire retient le classement reçu sur lequel repose
son choix (`category_base`) : lier un document qui apporte une catégorie met le sélecteur à
jour tant qu'on n'y a pas touché — sinon « Enregistrer » renvoyait « Sans catégorie » et
effaçait l'héritage (test rouge avant, vert après) ; un choix fait à la main l'emporte.

**Validation.** Cas nominaux, choix existants, ambiguïtés, autres projets et reprise de
migration testés dans les deux backends ; gestes App (dont les deux cas du formulaire),
parcours navigateur desktop/mobile/tablette tactile, parcours Electron du clavier, captures
clair/sombre à 1440, 1100, 844 × 390, 412 et 360 px. Aucune dépendance ajoutée. Comptages
validés dans `00-HANDOVER.md`.

**Rouvrir si** le filtre par catégorie sert plusieurs fois par minute : un sélecteur natif à
côté du bouton coûterait une largeur de pastille, pas une rangée.

---

## 49. Suggérer des tâches depuis le brouillon d'une note — 2026-10-29

**Demande.** Améliorer l'assistance IA et créer des tâches directement depuis une entrée
en cours d'édition, à partir de son contexte. L'extraction du §41 ne retient que des actions
explicitement écrites : elle ne répond pas au besoin de suggérer une suite à un problème
décrit sans action formulée.

**Choix.** Dans une note locale Markdown ou riche non vide, **✨ Suggérer des tâches avec
l’IA** est accessible près de la création de tâche liée. L'IA peut proposer des tâches
raisonnablement déduites de la note, en utilisant le contexte du projet pour la comprendre.
Chaque proposition doit citer un extrait exact du texte source ; le contexte complémentaire
ne suffit pas à justifier une tâche. Ces propositions sont des hypothèses à vérifier, pas
des faits ou engagements. L'extraction explicite reste distincte et conserve ses règles.

Le panneau commun permet de sélectionner, corriger titre et échéance, puis créer les tâches
liées à la note. Huit propositions au plus ; réponse structurée et extraits vérifiés,
doublons simples et cases terminées écartés. Une date n'est préremplie que si elle est
valide et écrite littéralement au format `YYYY-MM-DD` dans l'extrait cité. Les tâches déjà
liées sont relues avant création : un échec partiel ou une réponse perdue ne rejoue pas les
réussites. Une modification du titre, du contenu, du projet ou des sources sélectionnées
invalide la proposition ; ces conditions sont aussi contrôlées avant chaque création.
La note et les frappes en cours restent conservées. Le contenu des documents Google et des
pièces jointes n'est pas transmis, comme aux §17 et §23. Aucune dépendance ni migration.

**Limite.** Les contrôles vérifient l'ancrage textuel et les doublons simples ; ils ne
prouvent pas qu'une déduction du modèle est utile ou correcte. La relecture humaine reste
nécessaire et la pertinence se juge avec une clé réelle selon `04-RECETTES.md` §14.
Les priorités et estimations d'échéances ont évolué ensuite : voir §50.


---

## 50. Contexte IA et planification des tâches suggérées — 2026-10-29

**Demande.** Améliorer les fonctions IA et leur contexte, classer les tâches générées par
priorité et leur proposer des échéances.

**Contexte.** La sélection locale des documents et des tâches voisines utilise le titre et
le texte courant : les mots du titre gardent plus de poids, les documents liés restent
prioritaires, et les correspondances pertinentes du même projet remontent. La requête est
bornée, en conservant début et fin du brouillon. Les exclusions de sources retirent aussi
leur contribution au vocabulaire ; les données intermédiaires nécessaires au recalcul restent
locales. Les documents Google, pièces jointes, autres projets et sources exclues ne sont pas
transmis par cette recherche. Même sélection de sources et plafonds (§41), relecture avant
application, changement de projet et frappes conservées.

**Planification.** Pour la suggestion et l'extraction depuis une note, l'IA propose les
priorités déjà prises en charge (`high`, `normal`, `low`). La liste de relecture les trie
de haute à basse de façon stable ; une valeur absente ou inconnue devient normale. Le titre,
la priorité et la date restent modifiables ; seules les lignes sélectionnées sont créées et
liées. L'ordre manuel des tâches existantes n'est pas modifié. Une explication concise peut
accompagner la planification des suggestions ; elle n'est pas une preuve de sa justesse.

Pour « Suggérer des tâches », la date locale du jour et la date de la note sont envoyées afin
de proposer, si elle peut être justifiée, une date valide explicite ou estimée. Au plus cinq
tâches ouvertes pertinentes du même projet, leurs priorités et échéances enregistrées sont
également transmises et visibles dans le contexte ; aucune disponibilité ni charge n'en est
déduite. Les autres gestes IA ne reçoivent pas ces détails de planification. Les dates et
priorités sont des hypothèses révisables, jamais des engagements ; un champ vide reste possible.
La proposition unique depuis une note inclut les actions écrites et les tâches raisonnablement
déduites ; elle remplace l'ancien geste séparé d'extraction. Une réponse IA reste ancrée dans un
extrait exact de la note, et les doublons simples ainsi que les actions terminées sont écartés.
Les échéances explicites ou estimées sont à relire. La date de la note entre dans les
vérifications d'obsolescence, en plus du titre, du contenu, du projet et des sources. En cas de
création partielle, les réussites restent acquises et ne sont pas rejouées.

La route transactionnelle de création liée et son miroir PWA acceptent désormais la priorité,
avec validation serveur et défaut « normale » compatible avec les anciens clients. Aucune
nouvelle dépendance ni migration. Les tests automatiques simulent le service IA : ils vérifient
les garde-fous, pas la pertinence des estimations en situation réelle. La recette §14 reste à
juger avec une clé réelle.

**Validation.** Recettes initiale isolée et finale `./scripts/check.sh` vertes, avec parcours mobile de planification ; détails dans `00-HANDOVER.md`.

---

## 51. Une seule action IA pour créer des tâches depuis une note — 2026-10-29

Le bouton « Suggérer des tâches avec l’IA » rejoint le menu **✨ IA** ; l'ancien bouton
« Extraire les actions » est supprimé. La suggestion unique couvre les actions explicites
comme les suites déduites, et conserve la relecture, les extraits exacts, la sélection,
la validation avant création et la reprise après création partielle. Aucune migration ni
dépendance ; le comportement est testé dans l'interface et le parcours mobile.

---

## 52. Démarrer la tâche suggérée la plus urgente et replier les terminées — 2026-10-29

Lors de la création d'une sélection IA, WorkLogs place sa tâche de plus haute priorité en
« En cours » ; à priorité égale, l'échéance la plus proche départage, puis l'ordre de la
proposition. Les autres tâches restent « À faire ». Le calcul se base sur les champs relus
et modifiés par l'utilisateur, et ignore les tâches déjà liées lors d'une reprise partielle.
La colonne « Terminé » du panneau Tâches est repliée par défaut ; son bouton accessible
permet de l'afficher ou la masquer. La création liée accepte un statut facultatif, avec
« À faire » comme défaut pour les anciens clients. Aucun changement de schéma.

---

## 53. Téléphone : une vue à la fois, choisie par la barre du bas — 2026-10-29

**Demande.** « Améliore grandement le design et l'UI/UX de la PWA afin que tout soit bien
plus ergonomique et intuitif sur mobile […] quitte à s'éloigner du design desktop. »

**Constat (captures à 412 × 860, jeu de démonstration de `.design/`).** Le téléphone empilait
journal, écriture, tâches et procédures en **une page de 4 000 px**. La barre du bas
ressemblait à la navigation d'une application mais **repliait** des cartes : toucher
« Tâches » faisait disparaître les tâches ; toucher « Procédures » ajoutait une carte tout en
bas, hors de vue, sans que rien ne bouge à l'écran. Atteindre les tâches depuis une entrée
demandait de faire défiler tout le texte ; revenir au journal, de tout remonter, et le geste
retour d'Android fermait l'application. L'éditeur posait six rangées de réglages (~330 px)
avant la première ligne de texte. Sans glisser-déposer au doigt, une tâche ne pouvait pas
passer « En cours ».

**Décisions (téléphone seulement : ≤ 600 px, ou ≤ 900 × 500 px en paysage).**
- **Une vue à la fois.** La barre du bas choisit Journal, Écriture, Tâches ou Procédures ;
  un seul panneau est à l'écran, de bord à bord (plus de carte dans la carte ni d'intitulé :
  la barre dit où l'on est). Le journal est l'accueil. Mêmes boutons qu'en desktop, mêmes noms
  accessibles : `aria-pressed` dit la vue affichée. Les préférences de panneaux du desktop
  (`worklogs-show-*`) ne sont pas touchées, la vue n'est pas retenue au redémarrage.
- **Ouvrir, c'est y aller** : `revealEditor`, qui faisait défiler jusqu'à la carte Écriture,
  passe à la vue Écriture, par le haut. Chaque vue **retrouve sa position** de défilement.
- **Retour d'Android.** Quitter le journal laisse une seule marche dans l'historique
  (`history.pushState`, marquée `worklogsView`) : retour ramène au journal ; revenir au journal
  par la barre la consomme. Rechargée hors du journal, la marque est oubliée. Pas d'URL, pas de
  routeur (§1) : une marche, rien d'autre.
- **En-tête sur une rangée** (logo, recherche, thème, export, compte), qui s'efface en
  descendant ; la barre du bas prend des icônes (le fil du journal, un stylo, une case, un
  livre) au-dessus de leur nom, l'icône active sur une pastille. En paysage, la même barre en
  rangée de 46 px, et l'en-tête défile lui aussi (390 px de haut).
- **Écriture** : date, projet, catégorie, Imprimer, Archiver et Supprimer se replient derrière
  une ligne qui les résume (« aujourd'hui · Chantier », `EntryEditor` `compact`) ; Écrire / Lire,
  la tâche liée et ✨ IA restent visibles. Le texte commence ~200 px plus haut. L'état
  d'enregistrement passe sous le titre, qu'il coupait.
- **Tâches** : vues rapides sur une rangée qui défile d'un bord à l'autre ; le formulaire
  d'une tâche gagne **Statut** (À faire, En cours, Terminé ; la carte va au bas de sa colonne,
  comme un dépôt en fin de colonne). Il sert aussi au clavier sur desktop.
- **Page d'écriture** : sur téléphone, le fond de la page (`--paper`) va jusqu'à la barre,
  même pour un texte court (`.app:has(> .columns:not(.hide-center))`).

**Écartés.** Refaire l'identité (posée au §47, la demande porte sur l'ergonomie) ; des gestes
de balayage entre vues (ils se battraient avec les rangées qui défilent au doigt) ; un bouton
flottant de création (chaque vue commence par sa création) ; une marche d'historique par
changement de vue (le retour traverserait chaque onglet touché) ; changer la tablette en
portrait (601–900 px), qui garde ses cartes empilées.

**Ce que ça coûte.** Sur téléphone, on ne voit plus deux zones à la fois (une tâche et sa
note) : un geste de la barre. Les parcours mobiles qui supposaient la page empilée ont été
réécrits vue par vue. La recherche reste en tête de page, pas dans le bandeau collé (§35).

**Rouvrir si** une vue doit montrer une autre zone en même temps (la note d'une tâche, par
exemple) : la réponse serait une feuille du bas, pas le retour à la page empilée.

---


> **Révisé le 2026-11-26 (§102)** : trois destinations, Journal (notes et tâches, avec sa bascule),
> Écriture et Procédures.

## 54. Téléphone : choisir un projet dans la liste, plus dans une rangée — 2026-10-29

**Demande.** « Je trouve la navigation entre les différents projets encore un peu compliquée
sur mon Pixel : trouve une solution UI/UX mobile parfaitement adaptée. »

**Constat (412 × 860, quinze projets).** La rangée du bandeau (§35) ne montrait que « Tout » et
une pastille et demie : trouver un projet demandait de balayer de côté plusieurs écrans de
pastilles aux noms coupés. « Gérer », le seul endroit où tous les projets se voyaient, était un
piège : toucher un nom y ouvrait le **renommage** (et le clavier), pas le projet.

**Décisions (téléphone seulement, mêmes requêtes que §53).**
- **Un bouton nomme le projet courant**, en toutes lettres et dans sa couleur, à la place de la
  rangée (`ProjectBar` `compact`) ; « Tous les projets » sans filtre, avec un anneau au lieu
  d'une couleur. Les catégories gardent leur bouton à côté.
- Il ouvre **la liste de tous les projets** dans la feuille du bas existante (§35) : une ligne de
  52 px par projet, ses tâches ouvertes, le projet en cours coché et pris par le focus. Toucher
  **choisit et referme** ; **Retrouver un projet** dès huit projets, Entrée prend le premier
  trouvé.
- **Choisir et gérer sont deux gestes** : « Gérer les projets », en pied de liste, montre la
  gestion inchangée dans la même feuille. Le focus revient au bouton du bandeau.
- Desktop et tablette gardent la rangée : à la souris et sur grand écran, un clic suffit.

**Écartés.** Balayer le contenu pour passer au projet voisin (invisible, et en conflit avec les
rangées qui défilent au doigt) ; garder la rangée en plus du bouton (deux façons de faire la même
chose, et toujours une pastille et demie) ; des projets « récents » en tête (l'ordre alphabétique
se retient, la recherche fait le reste).

**Ce que ça coûte.** Deux touchers au lieu d'un pour un projet déjà visible dans l'ancienne
rangée (au plus le premier ou le deuxième). Les parcours mobiles choisissent par la liste.

**Rouvrir si** l'usage montre des allers-retours constants entre deux projets : un raccourci
« projet précédent » dans la liste, pas le retour de la rangée.

## 55. Le relais sans code : le réseau Tailscale suffit, l'adresse revient du compte Google — 2026-10-29

**La demande.** « Ma version PWA mobile n'est plus connectée au relais. Débrouille-toi pour que
je n'aie pas de code à rentrer, car je ne peux y accéder déjà que via Tailscale, ce qui est
suffisamment sécurisé, et fais en sorte que l'IP de connexion de Tailscale reste sauvegardée avec
les données dans le Drive : connecté à mon compte Google, je n'ai qu'à me connecter à Tailscale. »
Revient sur §29 (la porte d'entrée était un code) et remplace §39 (copie chiffrée du code).

**Constaté.** Le relais tournait (v0.63.0, `tailscale serve` réservé au réseau, partage monté) ; le
Worker et la PWA déployés répondaient ; Helium et Brave, sur le PC, avaient la bonne adresse et le
bon code. Mais le relais n'avait plus servi une seule liste de dossier depuis le **2026-10-12**
(`shared_dirs.listed_at` de sa base) : le téléphone ne passait plus, et la copie chiffrée du §39
ne l'avait pas réparé. Le téléphone lui-même n'a pas pu être examiné : la cause exacte reste
inconnue (réglage perdu, code faux, accès au réseau local refusé par Chrome…).

**Les choix.**
- **Plus de code d'accès.** Le relais n'est joignable que depuis le réseau Tailscale de Timo
  (`tailscale serve`, jamais `funnel`), qui ne compte que ses appareils. Rien à saisir, rien à
  perdre, plus de code recopié de travers (vécu dans Brave le 2026-10-08).
- **Mais un navigateur n'entre que depuis la PWA.** Sans code, n'importe quelle page ouverte sur
  un appareil du réseau pourrait écrire dans le partage : un formulaire ou un `fetch` « sans CORS »
  part sans préliminaire, et le relais prend tout corps comme des octets (`push`, `create`). Un
  navigateur envoie toujours son `Origin` sur une écriture venue d'une autre page (`null` compris),
  et `Sec-Fetch-Site` sur tout appel : une origine autre que celle de la PWA reçoit 403
  (`RELAY_FOREIGN_ORIGIN`), une lecture lancée par une autre page aussi (`<img>`, cadre). Sans ces
  en-têtes : pas un navigateur (curl depuis le réseau) ; l'adresse tapée dans la barre (`none`) passe.
- **L'adresse revient du compte Google, en clair.** Ce n'est pas un secret (elle est dans ce dépôt,
  et n'ouvre rien hors du réseau Tailscale) : `WorkLogs/WorkLogs relais.json` la garde telle
  quelle, avec sa date. Plus de clé à demander au Worker : `/relay-key` est retiré, et la copie
  suit aussi un client Google personnel. Toujours à part de `WorkLogs backup.json`, que le desktop
  réécrit sans connaître le relais. Même règle qu'au §39 : une fois par ouverture de la PWA et par
  connexion, le plus récent gagne ; « Oublier ce relais » met la copie à la corbeille.
- **Un ancien réglage ne laisse pas fuir son code** : `readRelay` ne rend que l'adresse et la
  date, la copie Drive ne peut pas l'emporter. L'ancienne copie chiffrée est illisible : la
  première PWA qui a l'adresse la remplace, une PWA qui n'a rien la met à la corbeille.
- **Transition.** Le relais accepte encore l'en-tête `Authorization` d'une PWA restée ouverte
  (ignoré). La PWA est déployée dès `master`, le relais à la release : entre les deux, la nouvelle
  PWA reçoit 401 de l'ancien relais. `/etc/worklogs-relais/code` n'est plus lu, mais un retour
  arrière automatique vers la v0.63.0 en aurait besoin : le garder jusqu'à la release suivante.

**Limites assumées.** Tout appareil du réseau Tailscale, et tout programme qui y tourne (`nas`,
`nuc`, `puppycam`, `raspberrypi`…), peut lire et modifier le dossier des procédures par le relais.
Les ACL Tailscale peuvent le réserver au téléphone et au PC. Si l'adresse change (VM ou réseau
renommés), elle se ressaisit une fois.

**Écartés.** Garder le code et réparer la copie chiffrée (cause introuvable sur le téléphone, et
Timo ne veut plus de code) ; l'adresse dans `WorkLogs backup.json` (le desktop la perdrait à chaque
synchro) ; une adresse écrite en dur dans la PWA (Drive était demandé, et une autre VM obligerait
à republier) ; rouvrir la visionneuse PDF de la PWA (§34), possible sans code mais pas demandée.

**Rouvrir si** le réseau Tailscale est partagé avec d'autres personnes, ou si le relais sort du
seul réseau Tailscale (`funnel`, port ouvert) : un code redevient nécessaire.

---

## 56. Les champs de texte suivent leur texte et la largeur de leur colonne — 2026-10-29

**Demande.** « Le resize auto de l'input textarea de la partie écriture ne fonctionne pas […]
tous les champs de texte doivent se resize quand on resize un panneau ou une fenêtre. »

**Constat (Playwright, avant correctif).** Aucun champ multiligne ne suivait son texte. La zone
Markdown n'était haute que lorsque l'aperçu voisin l'étirait ; aperçu masqué (≤ 1 180 px), elle
restait à 60 % de l'écran : 538 px affichés pour 9 380 px de texte, ascenseur dans le champ en
plus de celui de la colonne. Même chose pour les sous-tâches d'une entrée liée, le fichier texte
du partage et les champs IA des Paramètres. Et les replis « écran étroit » ne regardaient que la
fenêtre : journal et tâches élargis, l'Écriture tombait à 320 px avec la mise en page d'un grand
écran — Markdown et aperçu à ~120 px chacun, titre de la tâche liée à 31 px (la colonne défilait
en largeur), titre des tâches suggérées à 26 px, page d'un document Google à onglets à 50 px.
Panneau Tâches au minimum : « Nouvelle tâche » à 22 px, recherche « Lier des documents » hors de
la fenêtre.

**Décisions.**
- **`field-sizing: content` sur tout `textarea`** : une règle, aucun JS. Le navigateur recalcule
  la hauteur à la frappe et à chaque changement de largeur (poignée, Paramètres › Affichage,
  fenêtre) ; c'est la colonne qui défile et suit le curseur. `rows` ne compte plus : les hauteurs
  au repos sont écrites en lignes (`calc(4lh + 14px)` pour les sous-tâches, `3lh` pour l'IA),
  identiques au pixel (98 et 68 px). La zone Markdown garde son minimum de 60 % de l'écran.
- **`.center` est un conteneur** (`container-type: inline-size`) : les replis se décident aussi sur
  la largeur de la colonne. ≤ 540 px : Markdown seul, comme une fenêtre ≤ 1 180 px (l'aperçu reste
  dans Lire) ; ≤ 640 px : tâche liée et tâches suggérées en une colonne, onglets Google au-dessus
  de la page comme sur tablette. Aux largeurs par défaut rien ne bouge : 540 px est sous la colonne
  d'une fenêtre de 1 181 px, 640 px équivaut au repli ≤ 680 px de fenêtre déjà en place, et les
  `@media` restent. Vérifié : `container-type` ne fait pas de la colonne le bloc conteneur des
  éléments `fixed`/`absolute`, menus et fenêtres ne bougent pas.
- **Panneau Tâches étroit** : « Ajouter » passe sous « Nouvelle tâche » (`flex-wrap`, base 120 px) ;
  la grille « Lier des documents » prend `minmax(0, 1fr)` comme les autres formulaires de carte.

**Écartés.** Un redimensionnement en JS (`scrollHeight` + `ResizeObserver`) : plus de code, et
l'aller-retour `height: auto` fait sauter le défilement de la colonne. Des `@container` sur les
panneaux latéraux : leurs formulaires sont déjà en une colonne. Les titres de cartes et boutons
trop larges d'un panneau à 120 px (minimum de la poignée) : rien à voir avec les champs.

**Ce que ça coûte.** Un navigateur sans `field-sizing` (Firefox, ancien Safari) garde l'ancienne
hauteur fixe avec ascenseur, sans rien casser ; l'application desktop et la PWA (Chromium) l'ont.
Un champ agrandi à la main par sa poignée garde la hauteur choisie (comportement du navigateur).

**Rouvrir si** la PWA doit servir sous Firefox : un repli JS limité à ce cas.

---

## 57. Arrêter une demande IA, et lire le tableau JSON malgré son emballage — 2026-10-29

**Demande.** « Améliore encore les fonctionnalités d'IA. »

**Constat.**
- Une demande lancée ne s'arrêtait pas. Modèles gratuits saturés, la chaîne de secours (§17)
  peut tenir 45 s (1,5 × 30 s) ; pendant ce temps, toutes les actions IA de la note ou de la
  carte restent grisées, et le menu ✨ IA ouvert ne montre que des actions désactivées.
  Quitter la note laissait la demande user le quota pour une réponse jetée.
- « Suggérer des tâches » et « Trouver la doc » n'acceptaient que le tableau JSON seul, ou
  dans une clôture de code en tout début de réponse : « Voici les tâches : ```json […]``` »
  donnait « Réponse IA illisible ».
- La réponse coupée par le budget de jetons (`finish_reason: length`) est corrigée au même
  moment dans une autre copie de travail (`fix/ia-procedure-coupee`) : ce lot n'y touche pas.

**Décisions.**
- **« Arrêter »** à côté du bouton en attente (« Rédaction… ») des trois menus ✨ IA : note ou
  procédure, fichier du partage, carte. Dans une carte, le pied et son menu disparaissent sous
  un formulaire ou une proposition : « ＋ Entrée liée » et la procédure proposée portent donc
  leur propre « Arrêter ». Le focus revient au bouton ✨ IA ; sur téléphone, la rangée d'actions
  défile pour le montrer, jamais la page.
- **Le signal voyage avec les réglages** (`AiSettings.signal`, jamais enregistré) : aucune
  fonction de `ai-suggest.ts` ne change de signature. Arrêtée avant, pendant ou juste après un
  essai, la demande lève `AiCancelled` : ni modèle suivant, ni réponse rendue, et les écrans
  n'affichent rien, ni erreur ni proposition. Quitter la note, le fichier ou la carte la coupe
  aussi. Une carte coupe ensemble ses demandes en cours (procédure et recherche peuvent
  tourner à la fois).
- **Le tableau JSON est lu malgré son emballage** : phrase avant ou après, clôture de code
  n'importe où. Fusionné après la PR #30, qui faisait la même chose au même moment : sa lecture
  (`parseJsonArray`, §43 révisé le 2026-10-29) est seule gardée, et accepte en plus un objet
  qui enveloppe le tableau (`{"termes": […]}`).

**Écartés.**
- **La recherche sans accents** (« procedure » ne trouve pas « Procédure », §43 « Rouvrir si »),
  faite ensuite avec une table repliée, voir §58.
  Mesuré sur 3 000 notes de 4 Ko : une fonction SQL de repliement coûte ~265 ms par recherche
  (~150 ms optimisée, 67 ms même vide : tout le texte passe par JavaScript), un motif `GLOB`
  accentué ~220 ms quand rien ne correspond, contre 3 ms aujourd'hui. Bien le faire demande une
  colonne repliée ou un index plein texte, donc une migration : à décider à part.
- **Retoucher les consignes** sans clé réelle pour juger le résultat (`04-RECETTES.md` §14).
- **`response_format` JSON** du protocole OpenAI : non vérifié sur l'endpoint Gemini sans clé,
  et un refus du fournisseur casserait la fonction.

**Ce que ça coûte.** Un bouton de plus pendant l'attente. Une réponse arrivée à l'instant même
de l'arrêt est jetée.

**Rouvrir si** une demande doit survivre à un changement de note : sa réponse devrait alors
attendre ailleurs que dans l'écran quitté.

---

## 58. Recherche sans accents ni capitales : un texte replié par machine — 2026-10-29

**Demande.** « Tu peux modifier la structure de la base pour faire sans ce coût la recherche
sans accents » (§57 l'avait écartée : 150 à 265 ms par recherche sur 3 000 notes de 4 Ko).

**Décision.** Une table `entry_search(entry_id, text)` garde titre + texte repliés (`fold` :
NFD, marques retirées, minuscules), et `GET /api/state?q=` y cherche par `LIKE`. Deux
déclencheurs l'invalident : titre ou texte changé (`AFTER UPDATE OF title, content_md`), note
supprimée. Ils ne font que **supprimer** la ligne et n'appellent aucune fonction maison : toute
écriture (API, synchronisation Drive, restauration, `sqlite3` à la main) reste possible et juste.
`refreshSearch` replie, avant chaque recherche, les seules notes sans ligne. Les titres de
tâches, courts, passent par la fonction SQL `fold` déclarée à l'ouverture de la base. La PWA
replie de même, avec un cache par note.

**Pourquoi une table et pas une colonne.** `entries` part telle quelle dans les sauvegardes
(`SELECT *`) et la synchronisation : une colonne y fuirait. La table est de la machine, comme
celles du partage (§25), jamais exportée.

**Mesures (3 000 notes de 4 Ko).** 8 à 11 ms par recherche (3 ms avant, sans accents) ; une
note modifiée, 14 ms ; le tout premier repli, une seule fois, 410 ms.

**Rouvrir si** la recherche doit trouver des mots plutôt que des morceaux de mots, ou ranger
par pertinence : un index plein texte (FTS5, `remove_diacritics`) changerait alors le sens.

---

## 59. Voir l'IA travailler — 2026-10-29

**Demande.** « Améliore également l'animation/feedback lors de la génération IA. »

**Avant.** Seul le libellé du bouton changeait (« Rédaction… ») ; rien à la place de la
proposition, rien pour dire depuis combien de temps, alors qu'un modèle saturé peut mettre 45 s.

**Décisions.**
- Le bouton ✨ IA en attente : étincelle qui pulse, reflet qui le traverse, secondes passé trois
  (« ✨ Rédaction… 12 s »), infobulle « Arrêter coupe la demande » passé quinze. Son nom
  accessible reste le libellé : le compteur n'est pas lu à chaque seconde.
- À la place de la proposition attendue, un cadre « L'IA rédige la note… » aux lignes qui se
  dessinent (`AiPending`, `role="status"`, lu une fois). Une proposition qu'on rafraîchit
  s'estompe (`aria-busy`) ; les boutons en attente (Rafraîchir, ✨ Suggérer) ont le reflet.
- Sur téléphone, la rangée d'actions défile aussi quand le compteur élargit le bouton :
  « Arrêter » reste entièrement à l'écran.
- `prefers-reduced-motion` : tout est immobile, le texte reste.

**Écartés.** Une barre de progression (l'API ne dit pas où en est la réponse : ce serait un
leurre) ; la réponse affichée mot à mot (streaming : autre protocole, et la proposition doit de
toute façon être relue entière avant application).

---

## 60. « Tout » en liste rangée, priorités proposées par l'IA, vue d'ensemble des projets au centre — 2026-10-30

**Demande.** « Améliore la vue tâches lorsque tous les projets sont sélectionnés : elle est
encore illisible car trop chargée. Trouve une meilleure solution pour visualiser la vue
d'ensemble ; je veux une liste des tâches qui peut ranger/prioriser automatiquement les tâches
grâce à l'IA. On doit pouvoir marquer des tâches en cours et visualiser proprement l'avancement
des projets dans un nouveau panneau qui servira de vue d'ensemble schématique, un peu à la
manière d'un git. »

**Constat (jeu de 6 projets, 45 tâches, captures à 1 440 px).** Sous « Tout », le panneau
empilait « À faire 20 », « En cours 4 » puis Terminé : vingt cartes de six projets dans l'ordre
entrelacé des positions, sans nom de projet, les retards dispersés. Passer une tâche « en
cours » demandait un glisser-déposer ou le formulaire.

**Décisions.**
- **« Tout » avec plusieurs projets : une seule liste rangée** « À faire · En cours » — en cours
  d'abord, puis les retards, les épinglées, la priorité, l'échéance la plus proche, enfin
  l'ordre des colonnes (`overviewOrder`). Chaque carte dit son projet (pastille à sa couleur)
  et « En cours » quand c'est le cas ; Terminé reste repliée dessous. Pas de glisser-déposer
  dans cette liste : l'ordre y est calculé. Un projet choisi — ou un seul projet dans la
  base — garde ses trois colonnes et leur ordre à la main. §2 et §33 sont rouverts **pour
  cette liste seulement**, sur une demande d'usage explicite (« une liste qui range ») et dans
  le cas que §33 prévoyait (voir les retards de tous les projets).
- **▶ Mettre en cours** sur chaque carte ouverte, avant ★ : un clic met la tâche en cours (au
  bas de sa colonne, comme le select Statut), recliquer la remet à faire — elle perd donc sa
  place dans À faire. Visible au repos à 70 % (§47 : un geste quotidien ne se cherche pas au
  survol ; 0,7 tient le contraste de 3:1 d'une commande), plein au doigt et au survol,
  allumé à l'encre quand la tâche est en cours. Une tâche terminée n'a pas de ▶ : la case la
  rouvre d'abord.
- **✨ IA › Prioriser les tâches** (menu du panneau, §44) : les champs enregistrés des tâches
  ouvertes du filtre — titre, projet, statut, priorité, échéance, épingle, nombre de documents,
  date de création, numérotées — et les repères IA des projets partent au service réglé en
  Paramètres ; jamais un contenu. Le modèle rend une priorité et une raison par tâche
  (`prioritizeTasks`), soixante tâches au plus (refus au-delà, sans appel). La proposition se
  relit sur place : pastille en pointillés « Haute proposée » et raison sous la carte, liste
  rangée selon les priorités proposées (le rang de l'IA départage) ; **Appliquer** écrit les
  seules priorités qui changent (`PUT /api/tasks/:id`, miroir PWA tel quel), **Ignorer** ou tout
  changement de filtre n'écrit rien, **Arrêter** coupe la demande. L'IA ne touche ni statut, ni
  échéance, ni épingle, ni positions : l'ordre de la liste reste une règle lisible, et les
  colonnes d'un projet gardent leur ordre à la main.
- **Vue d'ensemble au centre**, à la place de l'entrée (comme un fichier du partage ; §47 : la
  page est la seule zone assez large), ouverte par « Vue d'ensemble » dans le panneau Tâches —
  qui lève projet, catégorie et recherche, comme les compteurs de l'en-tête — et refermée par
  Fermer, par le choix d'un projet ou par tout ce qui ouvre autre chose au centre. Une voie par
  projet dans l'ordre du bandeau (puis « Sans projet ») : le fil du journal couché, à la manière
  d'un git dont l'historique est replié — une pastille compte les terminées (teinte du projet,
  chiffre à l'encre : du blanc sur la couleur d'un projet ne tient pas 4,5:1), un nœud par tâche
  ouverte (dix au plus, puis « +N » ; la piste reste sur une ligne, les nœuds se resserrent
  jusqu'à 360 px), plein avec un halo pour celle en cours (la tête de la
  branche), creux pour À faire, bord rouge en retard, anneau ambré si épinglée ; sous le trait
  « En cours : titre · titre », à droite la barre d'avancement et « 4/10 · 40 % », sous le nom
  la dernière note (« note hier », ambre si aujourd'hui). Le nom d'un projet le filtre ; un nœud
  mène à sa carte dans le panneau Tâches (vue rapide levée, focus sur le titre), où ▶ fait le
  reste. Rien n'est retenu au redémarrage ; HTML et CSS seuls, jetons des deux thèmes,
  impression avec le centre. Sur téléphone, la page s'ouvre dans la vue Écriture et un nœud
  ramène aux Tâches.

**Écartés.** Un cinquième interrupteur de panneau ou une colonne de plus (le centre a déjà
320 px au minimum ; sur téléphone la barre a quatre destinations, §53) ; la vue d'ensemble dans
le panneau Tâches lui-même (320 px : des branches sans nœud, posées sur la liste jugée
chargée) ; un graphe vertical type `git log --graph` (un nœud par tâche terminée, des milliers
de pixels de haut, des croisements à calculer en SVG) et une frise par échéance (la plupart des
tâches n'en ont pas) ; faire écrire l'**ordre** par l'IA (`moveTask` par tâche : N appels qui
renumérotent une colonne globale, autant d'entrées d'outbox sur la PWA, et un sous-ensemble
filtré qui passerait en tête des colonnes des autres projets) ; un tri de l'IA dans les colonnes
d'un projet.

**Ce que ça coûte.** Sous « Tout », plus de rangement à la main : on filtre le projet.
« Remettre à faire » renvoie la carte au bas de À faire. Sous une vue rapide, ▶ peut faire
sortir la carte de la vue (« En cours » puis « Remettre à faire »). La vue d'ensemble compte
sur les 500 tâches au plus que sert `/api/state`. La dernière note de chaque projet est calculée
sur les 500 entrées au plus renvoyées par cette route ; un projet dont les notes sont toutes
plus anciennes peut donc apparaître sans activité.

**Rouvrir si** la liste de « Tout » réclame un ordre à la main (un rang par tâche, persistant,
serait le prix) ; si la vue d'ensemble doit s'ouvrir sans le panneau Tâches (un lien dans les
compteurs de l'en-tête) ; si ▶ visible au repos gêne.

Conception : trois propositions indépendantes notées par trois juges (fidélité aux décisions,
usage, risque). Les juges préféraient garder les colonnes sous « Tout » ; la liste rangée est
le choix du propriétaire. La page au centre vient de deux propositions, la pastille des
terminées, la ligne « En cours : … », la dernière note et le nœud qui mène à sa carte de la
troisième.

## 61. Un pictogramme par type de fichier, du partage comme des procédures locales — 2026-10-30

**La demande.** « Améliore l'affichage des procédures/dossiers récupérés depuis le serveur
distant afin de l'intégrer proprement avec les procédures locales, avec une jolie icône selon
le type de fichier et quand même l'emplacement local/distant ; la navigation dans les dossiers
et l'ouverture des différents types doivent être améliorées ou au moins rester intactes. »

**Avant.** Dans la colonne Procédures, les pièces jointes des procédures locales et l'arbre du
dossier partagé (§25) étaient deux listes de noms nus, de tailles différentes ; seul le nom
disait le type, et un fichier que WorkLogs n'ouvre pas lui-même était simplement grisé. Le
résumé « Dossier partagé » avait le style discret des « Archives » du journal, pas celui du
titre « Procédures » dont il est le pair. Dans les résultats de recherche, le chemin abrégé
par le début (`direction: rtl`) retournait les segments neutres : « PROCEDURE .00 ».

**Les choix.**
- **Un pictogramme, pas une bibliothèque d'icônes** : `FileIcon` dessine en CSS une page au
  coin plié portant le sigle du format (W, X, P, PDF, IMG, ZIP, CSV, MD, TXT… sinon l'extension
  en trois lettres), ou un dossier à onglet, ouvert ou fermé. Teintes dérivées du thème
  (`--accent`, `--ok`, `--danger`, `--mark`, `--muted`, mélangées par `color-mix`) : lisible
  en clair comme en sombre, aucune couleur en dur, aucune dépendance, aucune image.
- **Le même pictogramme partout où un fichier est nommé** : arbre et recherche du partage,
  pièces jointes des procédures (colonne) et de l'entrée (centre), titre de l'aperçu, titre du
  fichier partagé au centre. Décoratif (`aria-hidden`) : les `aria-label` des boutons — la
  prise des tests — ne changent pas, et un lecteur d'écran n'entend pas « PDF » deux fois.
- **Le classement se fait sur l'extension seule** (`fileFamily`, à côté de `previewKind`) : le
  nom est tout ce que la liste du partage connaît sans lire le fichier (§25, §43). Un CSV est
  rangé avec les tableaux, pas avec le texte, parce qu'il s'ouvre dans la grille.
- **L'emplacement reste dit** comme avant : pastille « local seul » / « ☁ Drive » sur une pièce
  jointe, section « Dossier partagé » (désormais titrée comme « Procédures », pastille d'état à
  droite), sur-titre « Dossier partagé · dossier » au centre, « Partage » dans les documents
  trouvés d'une tâche.
- **Les lignes locales rejoignent celles de l'arbre** (13 px, même rayon) ; les noms de dossiers
  s'abrègent d'une ellipse comme ceux des fichiers, le nom entier en infobulle.
- **Le chemin d'un résultat de recherche est isolé** (`<bdi dir="ltr">`) : l'ellipse reste au
  début, le texte se lit à l'endroit.
- **Navigation et ouverture inchangées** : déplier, révéler, ouvrir au centre (texte, CSV, Word,
  Excel, PDF, image, autre) et l'aperçu des pièces jointes gardent leur code ; les tests
  existants les couvrent toujours.

**Écartés.** Des emoji (rendu inégal entre Linux, Android et le thème sombre, et déjà pris
pour les pastilles d'état 🔒 ⚠ ✎) ; des icônes SVG par format (plus de code pour le même sens,
et une « marque » Word ou Excel que WorkLogs n'a pas à reproduire) ; une pastille « TSE » sur
chaque ligne de l'arbre (la section la dit déjà, ce serait du bruit) ; fondre les deux listes
en une seule (une procédure locale est une entrée, un fichier du partage un fichier d'équipe :
leurs actions diffèrent, §25) ; un fil d'Ariane ou une vue « dossier courant » (l'arbre déplié
suffit, personne ne l'a demandé).

**Validation.** Test pur de `fileFamily` ; trois gestes d'`App.test.tsx` étendus (pictogramme
dans l'arbre et sur une pièce jointe locale avec sa pastille d'emplacement, dossier ouvert,
chemin isolé dans la recherche) ; captures clair, sombre, recherche, centre, aperçu et 412 px
comparées avant/après.

**Rouvrir si** un format courant du TSE tombe trop souvent dans « autre » (ajouter son
extension à `FAMILY_EXT`, pas une icône), ou si le sigle à 7 px est illisible sur un écran
réel : passer la page à 20 × 24 px avant d'imaginer autre chose.

## 62. Présentation cohérente des documents Google — 2026-10-30

**Demande.** Uniformiser et améliorer la présentation des documents Google sans perdre
les fonctions de Google Drive.

**Décisions.** La vue intégrée et la copie locale partagent les mêmes marges, titre et
carte d'état. Les commandes d'envoi, d'actualisation, d'ouverture dans l'éditeur Google
et de copie sont regroupées dans la carte de synchronisation ; en natif, rechargement
et retour à la copie utilisent la même présentation. La copie locale reprend la taille,
le cadre et les boutons de l'éditeur riche WorkLogs. Les onglets et leur titre restent
visibles, mais moins espacés ; les pièces jointes suivent toute la largeur. La barre de
mise en forme de la copie reste collée sur grand écran et dans le flux sur téléphone.

Le titre Google reste distinct du titre local éditable dans « Détails du document » :
les deux ont des rôles différents. Le panneau Tâches reste automatiquement replié sur
un document Google, avec son bouton existant ; ses dimensions et le mode téléphone ne
changent pas. Les avertissements sur les éléments Google conservés et toutes les
commandes Drive restent présents. Rien n'est changé au pont natif ni au compte Google.


---


> **Révisé le 2026-11-26 (§102)** : les tâches sont dans la colonne Journal et ne prennent plus
> de largeur au document ; le bouton « Afficher les tâches » a disparu.

## 63. Une vue des tâches utilisable sans panneau, et un ordre conseillé avec contexte — 2026-10-30

La vue d’ensemble s’ouvre depuis l’en-tête, même si Tâches ou Procédures sont masqués ;
elle attend le retour de l’état global et la sauvegarde du document courant. Elle présente
par défaut les tâches à faire, avec filtres En cours et Toutes, création rapide avec projet,
affectation à un projet et passage en cours. Le schéma d’avancement reste accessible.

Une action IA distincte prépare d’abord localement le contexte des tâches ouvertes : champs,
repères du projet et extraits de documents locaux explicitement liés. Ces sources sont listées,
consultables et excluables avant l’envoi ; les pièces jointes et documents Google sont omis.
L’utilisateur choisit le périmètre et, au-delà de 60 tâches, un sous-ensemble explicite.
Les extraits sont bornés à trois documents par tâche, 40 documents et 600 caractères chacun.
La réponse classe les tâches et donne une justification et un conseil ; les réponses partielles
sont signalées. Aucun statut, ordre ni priorité n’est écrit automatiquement. Les propositions
sont invalidées lorsque les documents liés, les repères, le profil ou le périmètre changent.
La limite existante de 500 tâches de
`/api/state` est annoncée et l’analyse est bloquée si des tâches ouvertes ne sont pas chargées,
au lieu d’afficher un conseil incomplet comme global. Aucun nouveau service ni dépendance.

**Amendé le 2026-11-02.** Cocher, mettre en cours ou modifier une tâche n’invalide plus ni la
préparation, ni la demande en vol, ni la réponse : on suit l’ordre en avançant, et l’effacer à
chaque case cochée rendait les conseils inutilisables. La liste affiche l’état courant (titre
barré et « terminée ») ; ce qui part reste ce qui a été relu à la préparation. La même réponse
porte un résumé de quelques phrases — quoi faire, dans quel ordre, les conseils clés — affiché
à côté de l’ordre : un seul appel, pas de second envoi automatique.


## 64. Un bilan IA persistant à côté du texte et dans la vue d’ensemble — 2026-11-02

**Demande.** Les avancées s’accumulent dans la même entrée en texte/Markdown ; en tirer
automatiquement un bilan et un suivi d’état, accessibles depuis l’entrée et la vue d’ensemble.

**Choix.** Un bloc « Suivi IA », séparé du contenu, pour une entrée ou une tâche. Le bilan
distingue état proposé, résumé, avancées attestées, prochaines actions et blocages ; pas de
pourcentage inventé, pas d’historique reconstruit à partir d’un texte écrasé. Une procédure
décrit des étapes, elle ne prouve pas qu’elles ont été faites. Les informations explicitement
datées les plus récentes priment ; les contradictions restent à préciser. La carte et les
entrées liées montrent le même bilan de tâche ; la vue d’ensemble rassemble tous les suivis
chargés, y compris ceux des tâches terminées. Aucun onglet ni routeur.

**Automatisme choisi.** « Activer le suivi IA » active l’envoi au service déjà configuré pour
cet élément, produit le premier bilan et autorise l’actualisation après enregistrement. Cela
amende le principe historique « jamais d’appel automatique » du §17 pour ce seul geste,
à la demande explicite de Timo. Un délai de silence, précisé plus bas, regroupe les
sauvegardes ; un seul appel en vol pour l’écran, partagé entre les différents accès au bilan.
Aucun appel pour les éléments non activés. Décocher garde le bilan ; Actualiser et Arrêter
restent accessibles. L’application doit être ouverte et l’élément chargé ; il n’y a pas de
service permanent.

**Amendé le 2026-11-10.** Deux secondes relançaient l’IA au milieu d’une note et faisaient
sauter le panneau à chaque pause. Le regroupement attend désormais une vraie pause
d’écriture (huit secondes). Une actualisation automatique reste discrète : le bilan en place
demeure affiché, une simple mention « Actualisation en cours… » remplace « À actualiser »,
et les listes comme les boutons ne se déplacent plus. Une demande manuelle garde l’attente
visible sous le bilan.

**Amendé le 2026-11-10 (jetons).** L’ordonnanceur ne balaie plus tous les suivis au
chargement : un bilan déjà périmé (relecture hors ligne, synchro d’un autre appareil)
reste marqué « À actualiser » et n’est recalculé qu’à la demande. Seules les versions
modifiées pendant la session ouverte, l’activation explicite et « Actualiser »
déclenchent un appel. Deux actualisations automatiques d’un même élément sont espacées
d’au moins une minute ; le bilan en place reste affiché entre-temps. Le premier bilan
d’une sélection multiple est demandé par la sélection elle-même.

**Fidélité et courses.** L’entrée enregistrée est sa propre source ; une tâche lit ses seuls
documents explicitement liés et ses champs. Le document riche fait autorité. Huit documents,
24 000 caractères de texte au plus ; pour chacun, le début et la fin sont conservés afin de
prendre en compte les dernières avancées ajoutées en bas. Les coupes/omissions et l’absence
de lecture des pièces jointes sont annoncées. Google utilise uniquement la copie locale
enregistrée, avertissement compris. L’IA ne change ni texte, ni statut réel, ni archivage.
L’empreinte porte sur les sources complètes, jamais sur le rapport ou updated_at : elle rend
les bilans périmés visibles sans boucle de génération. Le serveur et la PWA refusent en 409
un résultat calculé sur une autre version. Les frappes pendantes sont sauvegardées avant
l’analyse et avant ce contrôle final. Une erreur ou un arrêt garde le dernier bilan et ne
retente pas la même version en boucle ; le clic Actualiser permet un nouvel essai.

**Persistance.** Une colonne JSON nullable additive sur entries/tasks, validation pure partagée
par API et PWA. Le rapport a sa propre date generated_at et l’activation sa propre date
enabled_at ; la sauvegarde, la restauration, l’ancienne boîte mobile et les protections de
synchronisation conservent ces champs. Les anciennes sauvegardes et nouvelles copies
commencent sans suivi. L’écriture d’un bilan ou d’un réglage ne touche jamais updated_at du
texte ou de la tâche. La fusion choisit le contenu selon sa date habituelle, l’activation
selon enabled_at et le rapport selon generated_at : un bilan calculé sur une ancienne copie
ne peut remplacer une saisie distante plus récente, ressusciter une entrée supprimée ou
réactiver l’automatisme coupé ailleurs. Les sources du rapport sont alors signalées périmées.
Aucune nouvelle dépendance, aucun fournisseur ni secret supplémentaire.

**Validation.** API et PWA : source/fingerprint, rapport invalide, réponse dépassée, migration,
sauvegarde/restauration et synchro (saisie distante concurrente, arrêt distant, suppression,
fusion convergente). Front : texte riche, limites début/fin, format de réponse,
annulation, parcours entrée/tâche/vue d’ensemble, réponse devenue obsolète et erreur conservant
l’ancien bilan. Navigateur : automatisme après sauvegarde, rechargement sans nouvel appel,
accès mobile et absence de débordement. Les fournisseurs IA sont simulés : ces tests vérifient
les contrats et les gestes, pas la justesse d’une réponse réelle.

**Amendé le 2026-11-10 (§77).** Le statut et l’échéance d’une tâche restent lus
mais sortent de l’empreinte, qui ne porte donc plus sur les sources complètes : les changer ne
relance plus de bilan. Une fenêtre masquée ne génère pas, deux échecs automatiques de suite vident
la file sans la rejouer, et l’automatique s’arrête au tiers du plafond quotidien, jusqu’au
lendemain ou à un plafond relevé.

## 65. La vue d’ensemble recouvre les panneaux ; désactiver un suivi IA d’un clic — 2026-11-03

**Demande.** « Le report IA sur la vue d’ensemble est mal dimensionné sur la largeur et il ne
recouvre pas les autres panneaux, de plus le layout n’est pas bien responsive ; enlève le
bouton vue d’ensemble de la liste des tâches (maintenant qu’il est en haut) ; je veux pouvoir
désactiver le suivi IA sur les entrées (qui n’ont pas de tâches) qui ne le nécessitent pas,
facilement, rapidement et avec ergonomie ; je veux que les entrées locales se classent mieux
parmi celles du dossier partagé. »

**Choix.**
- **La vue recouvre** Journal, Tâches et Procédures hors téléphone : elle prend la largeur
  (1 480 px au plus) au lieu d’être serrée entre deux colonnes. Pas de nouvel état retenu :
  les panneaux recouverts sont simplement masqués (`hide-left`, `hide-right`), leurs réglages
  restent tels quels et reviennent à la fermeture. Leurs boutons de l’en-tête les **rouvrent
  à côté** de la vue (liste `beside`, oubliée à chaque ouverture) ; **Écriture** la referme.
  Un nœud, une tâche de la vue ou un compteur de l’en-tête rouvre le panneau Tâches à côté au
  lieu de fermer la vue (des conseils IA déjà demandés ne sont pas perdus), sans réécrire son
  réglage retenu. Le focus revient au titre « Bilans et suivis IA » quand la carte retirée
  l’avait, au bouton « Activer » dans l’entrée. Le téléphone garde sa vue Écriture (§53).
- **Responsive par la largeur du centre** (`@container`, §56) : à partir de 1 080 px, les
  tâches à gauche et les bilans IA à droite ; en dessous, les bilans sous les tâches, en
  cartes côte à côte quand elles tiennent (360 px). Sur tablette, la vue passe seule en tête
  de page au lieu de venir sous le journal.
- **Un seul bouton Vue d’ensemble**, celui de l’en-tête (§63) ; celui du panneau Tâches part.
- **Désactiver** (`{ enabled: false, report: null }`) coupe l’automatisme et retire le bilan
  d’une entrée ou d’une tâche ; elle quitte la vue d’ensemble. Le bouton est sur chaque bilan,
  y compris dans la vue d’ensemble, à l’écart d’Actualiser. Pas de confirmation : un bilan se
  régénère, aucun texte n’est touché. Le mode manuel (case décochée, bilan gardé) reste.
  Sans suivi, l’entrée ne montre plus un encadré explicatif mais une ligne discrète
  « ✨ Activer le suivi IA » ; l’explication et l’envoi au service IA sont dans son infobulle.
- **Fusion** : un bilan retiré ne doit pas revenir d’une autre copie. Le retrait a sa propre
  date, `cleared_at` (facultative, écrite par « Désactiver » seul) : la fusion garde la plus
  récente des deux copies et écarte tout bilan calculé avant elle, dans les deux sens. Une
  simple pause (case décochée, même avant le premier bilan) n’en écrit pas : elle ne retire
  rien, et le suivi reste affiché en mode manuel. Un bilan calculé après le retrait gagne ; un
  suivi réactivé ailleurs repart sans l’ancien bilan. Est « suivi » ce qui a un bilan ou dont
  le dernier choix n’est pas un retrait (`cleared_at ≠ enabled_at`). Le contrat
  (`api/src/follow-up.js`) est partagé par l’API et la PWA ; une version antérieure ignore le
  champ (le retrait y apparaît comme une pause sans bilan).
- **« Trouver la doc »** (§43) : un nom de fichier du partage comptait comme un titre (double),
  si bien qu’une note trouvée par son texte passait derrière n’importe quel fichier. Il compte
  désormais comme un texte : à mots égaux, WorkLogs passe devant le partage (ordre §43).

**Écartés.** Une fenêtre modale par-dessus l’écran (le reste de l’application deviendrait
inaccessible) ; mémoriser les panneaux « à côté » d’une ouverture à l’autre (un mode de plus) ;
cacher le suivi des entrées sans tâche liée (automatisme deviné, l’utilisateur choisit) ;
réserver des places au partage ou à WorkLogs dans les huit résultats (le score suffit).

**Validation.** API et PWA : désactivation et sa date, pause sans date, refus de
`report: null` sans `enabled: false`, texte et `updated_at` intacts, fusion dans les deux sens
(retrait, bilan postérieur, réactivation ailleurs, pause avant le premier bilan). Front : vue qui recouvre, panneaux
rouverts à côté, Écriture qui referme, Désactiver depuis l’entrée et la vue d’ensemble, sans
nouvel appel IA, classement à mots égaux. Navigateur : recouvrement et deux colonnes à
1 440 px, Tâches rouvert sans débordement, tablette 800 px, téléphone ; ligne discrète et
Désactiver qui survit au rechargement.

## 66. Vue d’ensemble : une colonne, les gestes d’abord, un retour après chaque action — 2026-11-04

**Demande.** « L’affichage de la vue d’ensemble ne convient toujours pas : simplifie
l’interface et améliore le layout et le feedback ; enlève le bouton Activer le suivi IA sur
chaque entrée, ainsi que les autres doublons que tu trouves. »

**Choix.**
- **Une seule colonne.** Les tâches reprennent toute la largeur ; le bloc des bilans IA ne
  réserve plus une moitié d’écran vide quand personne ne suit rien. Il n’apparaît que s’il y a
  au moins un suivi, sous la liste des tâches, en cartes de 360 px au plus. Ce qui était le
  « doublon » le plus visible — un encadré vide à droite — disparaît.
- **Plus d’activation par ligne.** Une tâche de la vue d’ensemble n’affiche plus
  « ✨ Activer le suivi IA » sous son titre : l’activation reste dans l’entrée ou la carte de
  la tâche, là où l’on voit le texte et les documents envoyés. Une tâche déjà suivie garde une
  simple pastille « ✦ Suivi IA », qui informe sans ajouter de commande. Le titre « Suivi IA »
  répété dans chaque carte de bilan est masqué : le titre de section suffit.
- **Composer sans étiquettes.** Le formulaire d’ajout tient sur une ligne (champ, projet,
  Ajouter), avec les libellés d’accessibilité sur les contrôles. Les métadonnées de chaque
  tâche deviennent des pastilles (état, échéance, épingle), plus lisibles que la ligne de texte
  précédente.
- **Un retour après chaque geste.** Une zone `role="status"` près de la liste annonce
  « Enregistrement… », puis « Tâche ajoutée. », « Projet mis à jour. » ou
  « “titre” passée en cours. » ; elle ne prend aucune place quand elle est vide et reste dans
  l’arbre d’accessibilité. Une erreur garde son `role="alert"` et le titre saisi.
- **Focus stable.** Désactiver le dernier suivi retire le bloc : le focus revient au titre
  « Vue d’ensemble » ; s’il en reste, il revient au titre de la section. Aucune colonne vide
  n’est conservée juste pour recevoir le focus.
- **Écartés.** Une notification flottante (un deuxième système de retour, qui masque le bas de
  l’écran sur téléphone) ; supprimer la carte de la tâche suivie de la liste principale (on ne
  pourrait plus la démarrer) ; retirer les voies d’avancement (elles restent la lecture
  synthétique des projets) ; ajouter un onglet ou un mode.

*Une colonne : remplacé par §75, qui rend aussi l’ajout de tâche à la colonne Tâches.*

**Validation.** Front : plus de bouton d’activation ni de région de bilans vide dans la vue,
retour affiché après ajout, affectation et passage en cours, retrait du dernier suivi et focus
sur le titre. Navigateur : plus de bouton d’activation, liste à pleine largeur sans débordement
à 1 440, 800 et 375 px, retour visible au téléphone, bilans toujours accessibles sous les
tâches.

## 67. Bilan du jour en tête, suivis choisis ensemble et dates proposées avant application — 2026-11-05

**Demande.** Simplifier encore le haut de la vue d’ensemble ; rendre le bilan des suivis IA
plus accessible, générer rapidement un bilan quotidien, redater les tâches selon ce qui compte
réellement ; cliquer une source doit fermer la vue et l’afficher. Le §85 décrit le nouvel
enchaînement du bilan et de la replanification.

**Choix.**
- Deux actions directes en tête : **Bilan du jour** synthétise les rapports de suivi déjà
  enregistrés en un appel ; **Replanifier avec l’IA** prépare dates et priorités pour toutes
  les tâches ouvertes chargées. Les suivis passent avant la liste de tâches. Leur compteur
  mène au titre de la section ; les détails restent repliables dans les cartes.
- Le bilan ne relit pas de notes brutes et ne lance pas une analyse par élément. Il reçoit
  les rapports datés, avec leur état de fraîcheur et leurs limites. Les anciens rapports ne
  prouvent pas l’état actuel ; une génération du jour ne prouve pas des réalisations du jour.
  Le prompt exige une date explicite pour les avancées quotidiennes et déduplique les faits
  repris dans une tâche et ses entrées. Les listes sont bornées et les réponses validées.
- Une sélection commune **Ajouter au suivi IA** remplace la navigation répétée vers chaque
  carte : recherche par titre/projet, cases conservées pendant la recherche, activation
  groupée et retours explicites. Une entrée déjà comprise dans une tâche suivie est signalée,
  sans interdire un suivi séparé. Une réponse d’activation perdue est vérifiée avant tout
  nouvel essai, pour ne pas redater un choix déjà enregistré.
- La replanification reçoit les champs des tâches, les repères des projets et les extraits
  des bilans disponibles : impact, dépendances et blocages passent avant le simple retard.
  Les nouvelles dates sont des estimations à partir d’aujourd’hui, sans disponibilité ni
  durée inventée. La proposition affiche la justification, la date précédente, une priorité
  et une date modifiables, une case par tâche et **Appliquer**. Rien ne change avant ce clic ;
  aucun texte, statut ou ordre manuel ne change. Une réponse partielle le dit.
- Le contexte est figé pendant l’analyse et la relecture. Une tâche, un suivi, un repère ou
  une journée modifiés invalident le résultat. Avant application, l’état global est relu ;
  chaque écriture vérifie aussi ses champs attendus côté serveur/PWA pour refuser une
  modification concurrente. Après un refus partiel, seules les tâches restantes sont
  réessayées, les succès connus restent indiqués et l’état est relu même après erreur.
- Un titre de tâche ou de suivi, ou un nœud, **ferme la vue** et ouvre sa source. Les tâches
  terminées se déplient et le titre reçoit le focus. Les formulaires de tâche à enregistrement
  explicite gardent leurs brouillons pendant ces allers-retours, même entre deux cartes.
- 60 suivis ou tâches au maximum, sans troncature silencieuse. Les bilans ont un budget
  partagé de 24 000 caractères ; chaque suivi reste représenté. Les entrées et tâches hors
  de l’état chargé sont annoncées ; la replanification refuse une liste ouverte incomplète.
  La synthèse quotidienne reste temporaire dans la vue et se régénère à la demande.

**Écartés.** Un onglet ou un nouveau mode ; réintroduire un bouton d’activation sur chaque
ligne (§66) ; appliquer automatiquement les dates proposées ; traiter une date estimée comme
une obligation ; relancer tous les suivis pour chaque bilan quotidien.

**Validation.** Prompts et réponses IA simulés, dates réelles et limites, annulation,
contexte périmé, nouvelle journée, modifications concurrentes API/PWA, sélection groupée,
écriture partielle et réponse perdue, préservation des brouillons. Parcours navigateur pour
le bilan, les dates corrigées, la sélection et l’ouverture des sources, dont les terminées.
Captures clair/sombre et téléphone ; recette complète `./scripts/check.sh` en fin de lot.

**Correctif du 2026-11-05, sur la base 0.71.0.** Les réponses de `PUT /api/tasks/:id`
ne joignent pas les documents ; le miroir PWA renvoie une liste vide. Remplacer la tâche
complète par cette réponse rendait le recalcul du contexte invalide : exception sur
`documents.length` avant de libérer l’enregistrement dans la 0.70.0 installée, et relecture
interrompue après un refus partiel malgré le premier correctif de sortie. Les champs renvoyés
sont désormais fusionnés dans la tâche du contexte, en gardant ses documents. Le type du client
ne promet plus les documents dans une réponse de mutation. Tests API/PWA avec une tâche liée,
refus partiel et reprise sans réécrire les succès ; tests Electron avec de vrais retours API
et contrôle des erreurs JavaScript. Un rafraîchissement encore en attente ne garde pas le
spinner après confirmation des écritures. Aucun contrat serveur ni schéma modifié.

## 68. Une tâche de la vue d’ensemble ouvre d’abord une de ses entrées — 2026-11-05

**Demande.** Ouvrir une tâche depuis la vue d’ensemble doit afficher une de ses entrées
associées, plutôt que sa carte.

**Choix.** Le même geste depuis la liste, un nœud, un suivi ou un conseil IA ouvre au centre
la première entrée de `task.documents` : la plus récente par date d’entrée, puis de
modification, dans l’ordre commun API/PWA déjà utilisé pour les documents liés. L’ouverture
passe par la navigation habituelle des entrées : garde de sortie, fermeture de la vue et
passage à Écriture sur téléphone. Aucun choix supplémentaire ni nouvel état mémorisé.
Une tâche sans entrée liée conserve l’ouverture de sa carte, même terminée (§67).

**Validation.** Front : entrée la plus récente parmi deux liens et refus de la garde laissant
la vue ouverte. Navigateur : titre de liste, nœud et titre de suivi d’une tâche terminée aux
trois tailles ordinateur/tablette/téléphone ; les parcours de repli sans lien restent verts.

## 69. Actions directes et journal repliable dans la vue d’ensemble — 2026-11-05

**Demande.** Archiver, valider ou changer le statut des tâches et des entrées sans quitter la
vue d’ensemble, et améliorer nettement le design, le layout, le responsive et l’usage mobile.

**Choix.**
- Chaque ligne de tâche porte un sélecteur **Statut** (à faire, en cours, terminée) et un
  bouton principal **✓ Valider**, remplacé par **Rouvrir** une fois la tâche terminée. Les
  cartes de suivi IA portent les mêmes contrôles. Le sélecteur remplace les deux boutons de
  sens opposé : l’état courant se lit et se change au même endroit.
- Valider passe par la route de déplacement existante : la tâche est terminée et ses
  documents liés sont archivés, comme depuis sa carte. Rouvrir ne désarchive rien ;
  l’archivage reste un geste distinct, réversible depuis le journal ou la carte de suivi.
- Le journal de la vue est un `<details>` replié par défaut : titre, date, projet, état
  d’archive, recherche titre/projet et filtre **Actives / Archivées / Toutes**. Chaque entrée
  porte **Archiver** ou **Désarchiver**. Une entrée suivie garde ses actions dans **Suivis
  IA** et l’archivage ne désactive pas son suivi.
- Pendant une action, les contrôles concernés sont désactivés et la zone de statut annonce
  l’enregistrement puis le résultat. Un refus conserve la vue, l’élément et le focus le plus
  proche possible, et affiche l’erreur. Une réponse perdue après écriture relit l’état sans
  rejouer la mutation ; un élément qui quitte le filtre courant rend le focus au titre de la
  section.
- Mise en page : largeur maximale ramenée à 1 320 px, titres fluides, hiérarchie des cartes
  et espacements revus, cibles tactiles de 44 px, contrôles empilés sous 550 px de conteneur,
  journal et filtres pleine largeur sur téléphone, sans débordement horizontal de 320 à
  1 440 px ni en paysage 800 × 390.

**Pourquoi.** Les gestes quotidiens — valider une tâche, ranger une note — ne doivent exiger
ni l’ouverture de chaque carte ni un changement d’écran. Un sélecteur unique rend le statut
lisible et couvre le retour en arrière, absent des anciens boutons. Séparer validation et
désarchivage évite qu’une réouverture ressuscite silencieusement des documents rangés.

**Écartés.** Un bouton par transition de statut (redondant avec le sélecteur), désarchiver
automatiquement à la réouverture, un journal toujours déplié qui noierait la liste des
tâches, un nouvel endpoint ou une nouvelle dépendance.

*Gestes par ligne et journal repliable : retirés par §75, seules les cartes de suivi les gardent.*

**Validation.** Front : validation et archivage des documents liés, réouverture sans
désarchivage, archivage/désarchivage d’une entrée libre et d’une entrée suivie, refus
conservant valeur et focus, réponse perdue relue sans rejeu. Navigateur : cinq tailles de
320 px à 1 440 px et paysage, cibles de 44 px, absence de débordement, captures clair/sombre ;
recette complète `./scripts/check.sh`.

## 70. Fusionner des entrées : une note relue remplace ses sources — 2026-11-06

**Décision.** Une case par ligne du journal (discrète tant que rien n’est coché) ; dès deux
entrées choisies, **✨ Fusionner** ouvre au centre une proposition de l’IA — un seul appel,
avec les titres, dates et textes seulement (8 entrées et 24 000 caractères au plus). On
relit et corrige le titre et le texte ; **Valider la fusion** crée la note et supprime les
sources, en une transaction (`POST /api/entries/merge`, même contrat dans la PWA via
`api/src/entry-merge.js`). Les pièces jointes et les liens aux tâches passent sur la
nouvelle entrée ; projet et catégorie sont gardés s’ils sont communs, la date est celle du
jour. Chaque source porte la clé de l’état lu (`source_key`) : une entrée modifiée entre la
proposition et la validation refuse tout (409). L’identifiant de la nouvelle entrée dérive
de la demande : revalider après une réponse perdue rend la même entrée. Les documents
Google ne se fusionnent pas ici.

**Pourquoi.** Demandé explicitement, avec la consigne « le moins de jetons possible ». Rien
ne doit disparaître sans relecture : une pièce jointe supprimée avec sa source serait une
perte silencieuse.

**Écartés.** Garder les sources archivées (la demande est de les supprimer), un mode de
sélection séparé, envoyer identifiants ou clés au fournisseur IA, fusionner sans relecture.

**Validation.** API : fusion, pièces jointes et tâches déplacées, rejeu idempotent, source
modifiée refusée, demandes invalides. PWA : même contrat. Front : de la case cochée à la
note validée, prompt sans identifiants, rien d’écrit avant validation.

## 71. Moins de jetons IA : chaque geste n’envoie que ce qui le concerne — 2026-11-06

**Décision.** Travail de Codex interrompu par son quota, terminé à la réparation du
2026-11-06 :

- **Contexte d’une note ou d’une tâche** (`ai-context.ts`) : seules partent les tâches
  ouvertes liées au document ou ayant un mot commun avec lui ; le vocabulaire vient de ces
  tâches et des références retenues, plus de tous les titres du projet. Un intitulé
  générique (« compte rendu », « sans titre ») ne rapproche plus deux sujets. Les extraits
  gardent leur section (titre compris) et marquent les coupures « […] ».
- **Doublons supprimés** : une référence identique au texte principal n’est pas réexpédiée ;
  un titre déjà dans le planning des suggestions n’est pas répété ; un affinement identique
  à la source ne la recopie pas ; Prioriser nomme chaque projet une fois (`P1 · Nom ·
  repères`) puis le désigne par `P1` sur chaque ligne.
- **Gestes fidèles à la note** (relecture, mise en page, extraction des actions, complétion,
  §42) : ni tâches voisines, ni leur planning — seulement le lexique.
- Consignes système raccourcies, mêmes règles de fidélité.
- `scripts/measure-ai-prompts.mjs` mesure les entrées IA sur un corpus synthétique, sans
  appel fournisseur ; `docs/fixtures/ai-prompts-before.json` garde la mesure d’avant.

**Pourquoi.** Demandé : « optimiser grandement les jetons tout en améliorant la
pertinence ». Les titres sans rapport coûtaient des jetons et déplaçaient le sujet (le
« Gabin » de §42).

**Écartés.** Un résumé IA préalable du contexte (un appel de plus), un plafond global
unique qui couperait aussi le texte de l’utilisateur.

**Validation.** `ai-efficiency.test.ts` (doublons, extraction centrée, projets une fois),
`ai-context.test.ts` (sélection, sections, exclusion puis déduplication), tests front
alignés : une tâche ou une note sans mot commun n’est plus envoyée ni affichée dans le
contexte.

**Amendé le 2026-11-09 (§77).** **Mise en page** n’envoie plus les documents de référence : le
vocabulaire qu’ils apportent part déjà seul, et **Contexte utilisé par l’IA** le signale sans plus
lister les tâches voisines. Une référence peut être retenue sur son texte entier, et un seul mot
du brouillon trouvé dans un extrait ne suffit plus. Les conseils et le bilan du jour envoient
un peu plus (blocages, activité du jour) pour répondre mieux. Sur le corpus de
`scripts/measure-ai-prompts.mjs`, par rapport à l’état d’avant ce lot : −2,9 % de caractères au
total, −66 % sur une mise en page avec contexte, +13,4 % sur les conseils, +10,5 % sur le bilan.

## 72. Page d'accueil et politique sur GitHub Pages, connexion sur Cloudflare — 2026-11-06

**Décision.** Les URL publiques demandées par Google (Branding) pointent vers GitHub Pages :
`https://timotheegrollier.github.io/work-logs/accueil.html` (nouvelle page statique, sans
script) et `…/work-logs/confidentialite.html`. Le domaine `timotheegrollier.github.io` est
vérifié dans Search Console par un fichier HTML à la racine du portfolio. La PWA, ses
redirections OAuth et le relais de jetons restent sur `worklogs-google.cocodexcocoder.workers.dev`.

**Pourquoi.** Google refuse une page d'accueil ou une politique sur un domaine non vérifié.
`workers.dev` est un suffixe public : le domaine à prouver serait
`cocodexcocoder.workers.dev`, dont on ne contrôle ni le DNS ni la racine. `github.io` est
aussi un suffixe public, mais `timotheegrollier.github.io` est servi par le dépôt portfolio :
un fichier HTML y suffit. La coquille de la PWA ne convient pas comme page d'accueil : elle
n'explique rien sans JavaScript.

**Écartés.** Acheter un domaine (demandé : sans achat) ; déplacer la connexion de la PWA sur
GitHub Pages tant que Google accepte `cocodexcocoder.workers.dev` en domaine autorisé — repli
prêt si ce n'est plus le cas : l'origine et la redirection `timotheegrollier.github.io/work-logs/`
sont déjà enregistrées côté Google et acceptées par `oauth-proxy/worker.mjs`.

**Validation.** `scripts/pwa-sw.test.mjs` : la page d'accueil nomme WorkLogs et ses liens
relatifs (dont la politique) existent dans `web/public/`.

## 73. Fusionner des tâches : une tâche et une note relues remplacent les sources — 2026-11-09

**Décision.** Une case à droite de chaque carte (discrète tant que rien n’est coché) ; dès
deux tâches choisies, **✨ Fusionner** ouvre au centre le même panneau que la fusion
d’entrées (§70) : un seul appel IA, avec les titres des tâches et le texte de leurs notes
(8 tâches et 24 000 caractères au plus). On relit le titre et la note ; **Valider la
fusion** crée une tâche et sa note, et supprime les tâches choisies et leurs notes, en une
transaction (`POST /api/tasks/merge`, même contrat dans la PWA via `api/src/entry-merge.js`).
La tâche fusionnée a donc toujours une note qui en précise le contenu.

Ce qui passe sur la nouvelle tâche : les pièces jointes des notes ; les documents Google et
les procédures, ni réécrits ni supprimés, simplement reliés. Une tâche non choisie qui
partageait une note suit la nouvelle note, comme en §70. Statut, échéance, priorité et
épingle viennent des tâches ouvertes (de toutes si aucune ne l’est) : en cours l’emporte,
l’échéance la plus proche, la priorité la plus haute. Projet et catégorie sont gardés s’ils
sont communs. La clé de source couvre la tâche et tous ses documents : une tâche, une note
ou un lien modifiés depuis la proposition refusent tout (409). Les identifiants dérivent de
la demande : revalider après une réponse perdue rend la même note.

**Pourquoi.** Demandé explicitement : l’IA rédige une tâche qui mutualise celles qui sont
sélectionnées, et une tâche doit avoir une entrée pour en préciser le contenu. Les statut,
échéance et priorité sont calculés plutôt que proposés par l’IA : c’est une règle, pas une
rédaction, et elle ne coûte aucun jeton. Une tâche terminée ne décide pas tant qu’une autre
reste ouverte, sinon une vieille échéance mettrait la nouvelle tâche en retard.

**Écartés.** Garder les notes sources à côté de la nouvelle (doublons dans le journal),
réécrire les documents Google ou les procédures (ils ont leur vie propre), reprendre le
suivi IA des sources (il décrit des tâches qui n’existent plus, on le relance sur la
nouvelle).

**Validation.** API : remplacement, pièces jointes, Google et procédures, tombes de
synchronisation, rejeu, trois causes de péremption, tâche terminée, tout terminé, demande
invalide. PWA : même contrat. Front : de la case cochée à la tâche validée, prompt sans
identifiants, rien d’écrit avant validation.

## 74. Plus de bouton « Activer le suivi IA » dans une entrée — 2026-11-09

**Demande.** « Enlève le bouton activer le suivi IA sur chaque entrée. »

**Décision.** Une entrée sans suivi n’affiche plus rien (`FollowUpPanel` rend `null` pour
`kind === 'entry'` tant qu’elle n’est pas suivie). Le bloc **Suivi IA** reste visible dès
qu’elle est suivie, avec **Actualiser** et **Désactiver** ; l’activation d’une entrée passe
uniquement par **+ Ajouter au suivi IA** dans la vue d’ensemble. Le bouton des tâches
(« ✨ Suivi IA » sur la carte) est conservé : la demande ne visait que les entrées.

**Pourquoi.** Le bouton encombrait chaque entrée ouverte, même celles qui n’ont pas besoin
de suivi, et dupliquait la sélection commune de la vue d’ensemble qui remplace déjà la
navigation répétée pour activer (§67). Une entrée non suivie redevient un texte seul ;
une entrée suivie garde son bilan à côté du texte.

**Ce que ça coûte.** Après **Désactiver** dans une entrée, le panneau disparaît sans
point de focus restauré (il n’y a plus de bouton qui relance) ; la relance se fait depuis
la vue d’ensemble. Les infobulles de **Désactiver** distinguent les deux relances.

**Validation.** Tests fronts du suivi mis à jour (activation d’une entrée via la vue
d’ensemble, disparition du panneau après **Désactiver**, aucun bouton sur une entrée non
suivie) ; parcours `e2e/follow-up.spec.ts` alignés.

## 75. Vue d’ensemble : ce que l’IA a rédigé, et la frise — 2026-11-09

**Demande.** « Améliore le design et layout de la vue d’ensemble, elle ne doit pas afficher
trop d’infos, genre enlève la liste des tâches, entrées du journal ; on garde bien la frise
avancement des projets, mais le contenu textuel de cette page doit être simple et présenter
principalement des résumés/bilans/propositions rédigés par l’IA. » Ces textes doivent
permettre de **décider** quoi faire, d’**agir** (valider, archiver, replanifier) et d’**ouvrir**
l’élément concerné en un clic.

**Choix.**
- **Retirés de la vue :** la liste des tâches et ses filtres, le formulaire d’ajout, le journal
  repliable, les pastilles de compteurs, le sous-titre des suivis, « Voir les suivis » (les suivis
  sont juste dessous) et les textes de présentation du bloc IA. Ajouter ou traiter une tâche sans
  suivi se fait dans la colonne Tâches, ranger une note dans le journal.
- **Cela revient sur §69 :** Valider, Statut et Archiver ne sont plus proposés sur chaque ligne,
  mais seulement sur les cartes des éléments suivis par l’IA, choix explicite de Timo. Les règles
  de ces gestes ne changent pas (documents archivés à la validation, Rouvrir sans désarchiver).
- **Cela revient sur §66 :** les deux colonnes reviennent, car la gauche n’est plus jamais vide
  (les actions IA y sont toujours). À partir de 1 080 px de centre (§65), les textes de l’IA à
  gauche et la frise à droite sur 420 px ; en dessous, la frise après les textes. La frise est
  son propre conteneur : ses voies se replient d’elles-mêmes dans cette colonne.
- **Une carte de suivi se lit de haut en bas :** titre (ouvre l’élément), état proposé, résumé,
  **Prochaines actions** et **Blocages** dépliés car c’est ce qui sert à décider, puis une seule
  rangée de gestes. Les avancées, les limites et le mode d’actualisation restent dans « Détails
  du suivi ». Dans l’entrée, le panneau compact ne change pas.
- **Moins de cadres :** les actions IA tiennent sur une rangée sans encadré ; ni le bloc IA ni la
  section des suivis ne dessinent plus de boîte autour de leurs cartes.

**Écartés.** Générer le Bilan du jour à l’ouverture (§17, §67 : aucun appel sans geste ; c’est
aussi une dépense de jetons, §71) ; le garder d’une ouverture à l’autre (un état de plus, §67) ;
relier chaque ligne du Bilan du jour à un élément (il faudrait changer le contrat de réponse de
l’IA : les liens et les gestes sont sur les cartes de suivi et la replanification) ; un onglet ou
un mode pour retrouver les listes.

**Validation.** Front : plus de liste, de journal ni d’ajout, gestes présents sur les suivis
seulement, validation/réouverture, archivage, refus et réponse perdue depuis une carte, ouverture
par un nœud. Navigateur : mise en page côte à côte à 1 440 px et empilée à 800 et 412 px, suite
proposée visible et avancées repliées, cibles de 44 px et absence de débordement de 320 à 1 440 px
et en paysage. Captures clair/sombre sur base jetable. Les réponses IA sont simulées.

## 76. Un document Google tout neuf reste visible, et le relais accepte les deux PWA — 2026-11-10

**Demande.** « Après avoir ajouté un nouveau document google je suis obligé de réactualiser la
liste des documents google pour qu'il soit visible » ; et depuis la PWA GitHub Pages, le relais
du dossier partagé répond « Failed to fetch », alors que la même adresse fonctionne depuis le
Worker Cloudflare.

**Choix.**
- **Liste Google complétée par les copies locales.** `GET /api/google/documents` (desktop) et
  `localApi.googleDocuments` (PWA) ajoutent au résultat de `files.list` les documents déjà liés
  dans WorkLogs mais absents de l'index Drive, après lecture de leurs métadonnées une par une.
  Le tri place toujours la sélection OAuth en tête, puis la date de modification décroissante.
  **Autoriser d'autres documents** recharge la liste au retour du sélecteur.
- **Deux origines PWA reconnues par le relais.** Le Worker Cloudflare et
  `https://timotheegrollier.github.io` sont des origines intégrées, toujours acceptées ;
  `WORKLOGS_RELAY_ORIGINS` ne remplace plus la liste, il ajoute des origines (client personnel,
  autre déploiement). Le relais reste sans code, limité au réseau Tailscale.

**Pourquoi.** `files.list` peut retarder l'apparition d'un fichier tout juste créé, alors que sa
lecture directe répond déjà ; la liste le faisait disparaître jusqu'à **Actualiser**. Le relais
avait la même liste d'origines figée que le Worker OAuth avant l'ajout de GitHub Pages, d'où le
blocage CORS. Les deux adresses servent la même PWA WorkLogs : les accepter toutes deux ne
change pas la protection contre les autres pages.

**Écartés.** Attendre et réessayer la liste en boucle (délai arbitraire, appels en plus) ; faire
confiance au seul titre local sans relire Drive (un document mis à la corbeille resterait
affiché) ; ajouter un code d'accès au relais (retiré en §55).

**Validation.** API : un document créé dont `files.list` ne rend encore rien apparaît lié dans
la liste ; relais : les préliminaires CORS des deux origines passent, une origine étrangère
reste refusée, `WORKLOGS_RELAY_ORIGINS` ajoute une origine. PWA : la liste rend le document créé
absent de l'index local. Front : le sélecteur autorise puis recharge la liste sans **Actualiser**.

## 77. Un plafond quotidien pour l’IA, et un assistant qui propose avant d’écrire — 2026-11-09

**Demande.** Améliorer concrètement toutes les fonctions IA (pertinence, fiabilité, performances,
contexte), maîtriser la consommation pour garantir un usage gratuit, et ajouter un chat où l’IA
recherche et réalise des tâches dans l’application.

**Faits Google**, lus le 2026-11-09 sur des pages sans date de mise à jour :

- [Limites](https://aistudio.google.com/docs/rate-limits) : comptées par projet et non par clé,
  et selon le modèle ; requêtes du jour remises à zéro à minuit, heure du Pacifique ; le débit de
  jetons par minute ne compte que l’entrée ; limites plus strictes pour les modèles preview. Les
  chiffres gratuits ne sont pas publiés (AI Studio les montre pour le projet) ; des relevés tiers
  vont de 20 à 1 500 requêtes par jour et par modèle. **La ressource rare est la requête**, pas
  le jeton.
- [Tarifs](https://aistudio.google.com/docs/pricing) : les sept modèles de la chaîne ont un niveau
  gratuit ; à ce niveau, les contenus envoyés servent à améliorer les produits de Google.
- [Compatibilité OpenAI](https://aistudio.google.com/docs/openai) : `reasoning_effort` accepte
  `minimal`, `low`, `medium` et `high` ; sans lui, le modèle garde son niveau par défaut. `none`
  coupe la réflexion des modèles 2.5, pas celle de 2.5 Pro ni des modèles 3.
- [Retraits](https://aistudio.google.com/docs/deprecations) : `gemini-3.5-flash` est routé vers
  `gemini-3.6-flash` ; à partir du 2026-12-01, `gemini-2.5-flash` le sera vers
  `gemini-3.5-flash-lite`.

**Décision : un plafond** (`web/src/ai-budget.ts`).

- 150 requêtes par jour et par appareil par défaut, réglables de 10 à 5 000 sous **Réglages
  avancés**, et un plafond de jetons égal à requêtes × 10 000 (1 500 000). Ordre de grandeur :
  sept modèles gratuits à 20 requêtes, le plus bas relevé, font 140. Dans ce pire cas Google
  répond « quota atteint » avant le plafond, sans rien coûter.
- Le jour est celui de Los Angeles ; le refus donne l’heure locale du retour.
- Sont comptés : chaque réponse 200 (`usage.total_tokens`, sinon un jeton pour quatre caractères)
  et chaque abandon après envoi (délai dépassé ou **Arrêter** : le fournisseur a pu traiter, on
  estime l’entrée). Les refus immédiats (4xx, 5xx, réseau) ne le sont pas.
- Le suivi automatique s’arrête au tiers du plafond. Un geste explicite n’est refusé qu’au plafond.
- La consommation du jour se lit dans les Paramètres et au pied de l’assistant.

**Ce que la gratuité veut dire.** Elle vient de la clé, pas du plafond : une clé AI Studio d’un
projet sans facturation ne coûte rien, au pire Google répond « quota atteint ». WorkLogs ne peut
pas vérifier de quel projet vient une clé. Sur un projet facturé, les mêmes modèles sont payants
et le plafond borne la dépense sans l’annuler. Les Paramètres préviennent quand le modèle choisi
n’est pas dans la chaîne ou que l’endpoint n’est pas Gemini. Le compteur porte sur un appareil
alors que Google compte par projet (`shortcut:` dans `ai-budget.ts`) : deux appareils, c’est deux
plafonds pour un seul quota. Et gratuit ne veut pas dire confidentiel (voir les tarifs).

**Transport** (`web/src/ai-suggest.ts`).

- Chaîne : `gemini-3-flash-preview`, `2.5-flash`, `3.6-flash`, `2.5-flash-lite`, `3.5-flash-lite`,
  `3.1-flash-lite`, `3.8-flash`. `3.5-flash` en sort (routé vers `3.6-flash`, il essayait deux
  fois le même quota) et `3.8-flash` y ajoute un quota gratuit. `3.6-flash` le remplace dans le
  select, sans migrer un choix enregistré (§17). Les modèles déjà mesurés gardent leur ordre,
  faute de mesure neuve.
- **Tester la connexion** n’interroge que le modèle affiché : un secours pouvait faire réussir un
  modèle en panne. Un suivi automatique essaie deux modèles au plus.
- Une réponse comptée mais inutilisable (vide ou bloquée par le filtre) n’a droit qu’à un seul autre
  modèle ; les 429 et 5xx refusés n’entrent pas dans ce compte. La chaîne s’arrête dès que le
  plafond est atteint, ou le tiers pour le suivi automatique.
- `reasoning_effort`, sur l’endpoint Gemini seulement : `minimal` pour les sous-tâches, les mots
  de recherche et le test (`none` pour un modèle 2.5 Flash) ; `low` pour la relecture, la complétion,
  les procédures, la fusion et l’assistant ; rien pour les gestes de jugement (priorités,
  conseils, replanification, suivi, bilan, tâches suggérées). Un 400 sur un envoi qui le portait
  renvoie une fois sans lui, et ce modèle ne le reçoit plus jusqu’au prochain lancement.
- Un essai n’est lancé que s’il reste au moins une demi-tranche. Les délais suivent la réponse
  attendue : le plus grand de 30 s et de 4 ms par caractère pour la relecture, la complétion et
  la fusion, avec 300 caractères comptés par tâche pour Prioriser, Conseiller et Replanifier.
- Un 429 passe au modèle suivant ; en fin de chaîne, un échec de quota ou un blocage du filtre
  l’emporte sur un dernier 5xx ou 404, et le quota donne l’heure de retour du quota du jour. Un 400
  qui nomme la clé dit « clé refusée » ; un corps d’erreur en tableau est lu ; un filtre de contenu
  passe au modèle suivant avec son propre message, même sans aucun texte, au lieu d’une réponse
  coupée rendue pour complète.

**Suivi automatique, qui complète §64** (`follow-up-controller.tsx`, `api/src/follow-up.js`). Les
déclencheurs restent ceux de §64 : rien au chargement ni après une synchro, huit secondes de pause
après une modification de la session, au moins une minute entre deux actualisations automatiques
d’un même élément. Écarté : attendre cinq minutes de silence avant toute actualisation, plus
économe, mais le bilan du jour resterait en retard pendant qu’on écrit ; le tiers du plafond borne
déjà la dépense. L’actualisation automatique reste discrète : le bilan en place demeure affiché avec
« Actualisation en cours… », ou « En attente… » s’il est en file. Le statut et l’échéance d’une
tâche restent lus mais sortent de l’empreinte : clore ou replanifier une tâche ne paie plus de
bilan. L’empreinte d’une entrée ne change pas d’un octet ; **celle d’une tâche suivie change une
fois**, son bilan passe « À actualiser » et le reste jusqu’à un clic ou au prochain changement
de son empreinte pendant une session ouverte. Une
fenêtre masquée ne génère pas : un second appareil laissé ouvert ne consomme pas à la place du
premier. Un échec automatique isolé laisse passer les suivants, car il peut ne concerner que son
élément ; au deuxième échec de suite, la file automatique se vide et ses éléments attendent leur
prochaine version. Au plafond aussi elle se vide, mais ses éléments reprennent seuls le lendemain
ou après un plafond relevé : aucun état ne change alors, un relevé chaque minute le voit.
**Actualiser** passe en tête. Tant qu’un bilan se prépare, **Bilan du jour** et **Replanifier**
sont désactivés : son arrivée les invaliderait (§67). Pour la même raison, l’actualisation
automatique d’un bilan existant attend tant qu’une proposition de la vue d’ensemble ou des
conseils est en préparation ou à l’écran. Une version reçue par synchro porte sa marque
(`fromSync`, posée par `App`) : elle reste « À actualiser » sans appel, sauf sur le desktop si un
rechargement local tombe entre le tirage et le relevé suivant de la révision (5 s au plus) : cet
état sans marque compte alors comme une modification de la session et paie un bilan. En PWA, la révision est
annoncée dès le tirage écrit, avant l’envoi vers Drive, comme sur le desktop. Un filtre masque sans
supprimer : un bilan demandé par un geste va au bout, seul le 404 arrête un élément vraiment
parti. La minute entre deux actualisations automatiques tient aussi après un aller-retour de
filtre, un « Actualiser » ou un « Arrêter ».

**Pertinence et contexte** (`ai-suggest.ts`, `ai-context.ts`, `task-advice-context.ts`).

- Une référence peut être retenue sur son texte entier (recherche locale, quatre mots du titre au
  plus), plus seulement sur son titre et ses 240 premiers caractères. Un seul mot du brouillon
  trouvé dans un extrait ne suffit plus, liens et adresses ne comptent plus, et les documents des
  tâches liées à la note remontent. Les titres des notes récentes (`recentNotes`) ne partent plus :
  ils ne faisaient que répéter des titres déjà présents.
- Le profil part coupé à 2 000 caractères dans tous les prompts (300 dans l’assistant, plus compact),
  et la liste des cases déjà présentes d’une note à 4 000, début et fin gardés. Le champ s’arrête à
  2 000 ; un profil plus long déjà enregistré reste entier dans les réglages.
- **Prioriser** dit pourquoi sa demande ou sa proposition disparaît quand une tâche change, comme
  les conseils et la replanification.
- Les notes citées portent leur date, pas les procédures, dont la date n’est que la création. Le
  prompt prévient que les plus anciennes peuvent être dépassées.
- Les conseils lisent le début et la fin des extraits et les blocages attestés (2 × 160
  caractères), marqués à vérifier quand le bilan est périmé. Le bilan du jour reçoit le statut
  réel, la priorité et l’échéance des tâches et les titres de l’activité du jour, sans les
  documents Google. Faute de date de clôture, une tâche terminée et modifiée aujourd’hui n’y figure
  que comme « Tâche terminée ou retouchée aujourd’hui ».
- Moins de réponses valides perdues : l’ancrage d’une suggestion ne dépend plus de la typographie,
  un bilan un peu trop long est rogné, une tâche voisine ouverte n’est plus reproposée. Une note
  riche fusionnée passe en Markdown au lieu d’être aplatie.

**L’assistant** (`web/src/ai-chat.ts`, `components/AiChat.tsx`). Un dialogue, pas un onglet : un
bouton dans l’en-tête (le bandeau du projet sur téléphone), un panneau à droite sur ordinateur,
une feuille plein écran sur téléphone. La conversation vit en mémoire dans `App`, rien ne part
dans `localStorage` ; refermer la garde et coupe la demande en vol.

- **Un appel au modèle par message**, deux au plus s’il demande une recherche ; une recherche sans
  résultat nouveau ne coûte pas de second appel. L’historique garde les actions proposées et les
  titres affichés : « et la deuxième ? » a un référent. Chaque message y est coupé à 400 caractères,
  le dernier à 900 pour que ces lignes ne chassent pas la réponse. Avant l’appel, une lecture locale range ce qui est
  proche de la demande : 40 tâches ouvertes, 10 terminées, 6 documents, 30 projets, moins de 18 000
  caractères au pire, 21 000 avec une recherche, qui ajoute au plus 10 tâches et 6 documents.
- **Écritures proposées, jamais exécutées sans clic** : créer une tâche, modifier une tâche
  (titre, statut, priorité, échéance, projet, épingle), créer une note. Une création dans le projet
  affiché hérite de la catégorie filtrée, comme à la main. Chaque action est validée
  localement sur la numérotation du prompt ; une valeur douteuse l’écarte entière et l’écart est
  annoncé. Les libellés sont construits localement, pas par le modèle, et annoncent l’archivage
  des documents liés quand une tâche devient terminée. Une modification porte l’état attendu : une
  tâche changée entre-temps refuse (409). Un réessai ne recrée pas ce qui a abouti sans réponse.
- **Impossible, et dit en clair** : supprimer ou archiver, modifier le texte d’une note existante,
  lire un document Google ou une pièce jointe, agir hors de WorkLogs. Une note proposée ne peut
  contenir ni image ni HTML : choisis par le modèle, ils chargeraient une adresse tierce à
  l’ouverture de la note. Le filtre lit les jetons Markdown, pour laisser passer un `<VirtualHost>`
  dans un bloc de code.
- **Repli local** quand la clé manque, au plafond (aucun appel ne part) ou après une erreur du
  fournisseur : « Recherche locale : N résultats », avec la raison. Le repli cherche la seule demande :
  sans modèle pour relire l’échange, les titres déjà affichés évinceraient ce qu’elle nomme.
- Le contenu d’un document Google ne part jamais : son titre et sa date seulement. Les réponses
  restent en texte brut : le Markdown afficherait une image choisie par le modèle, que l’`img-src`
  de la CSP laisse charger.
- **Correction de sécurité** (`markdown.ts`), sur un défaut antérieur à ce lot que l’assistant
  rendait atteignable : le mode Lire retirait `disabled` des cases à cocher par une expression
  régulière sur le HTML assaini, qui pouvait couper un attribut et en fabriquer d’autres (script
  exécuté sur la PWA, sans CSP). Il agit désormais sur le DOM assaini.

**Écartés.**

- Le protocole `tools` : les signatures de pensée de Gemini 3 sont à faire circuler d’un tour à
  l’autre, et d’autres fournisseurs compatibles ne l’ont pas. Un JSON validé localement suffit.
- Un compteur par projet : WorkLogs ne sait pas lire la consommation du projet.
- Limiter les clics à trois essais ou arrêter la chaîne sur un 429 : les quotas sont par modèle,
  et les derniers modèles sont justement ce qui reste quand les premiers sont épuisés.
- Mémoriser les 429 modèle par modèle, ou distinguer la minute du jour : le corps d’un 429 sur cet
  endpoint n’a jamais été vu avec une vraie clé.
- Cinq minutes pour tous les suivis, qui retarderaient le premier bilan, et une attente persistée
  de 15 minutes, qui demanderait son propre minuteur.
- Réordonner la chaîne ou placer un modèle non preview en tête, et `low` sur les gestes de
  jugement : rien ne le justifie sans mesure réelle.
- Sortir les bilans des clés de la vue d’ensemble : cela reviendrait sur §67 ; désactiver les deux
  boutons et faire attendre l’actualisation automatique suffit.
- Écrire sans clic, supprimer ou archiver depuis l’assistant : une erreur du modèle se paierait
  en données. Garder la conversation d’une session à l’autre : un état de plus.

**Validation.** `ai-budget.test.ts` : jour Pacifique, plafonds, tiers automatique, stockage
indisponible, valeurs corrompues, bornes. `ai-suggest.test.ts` : chaîne, test de connexion,
`reasoning_effort` et renvoi sur 400, comptage, quota, filtre, délais. `ai-chat.test.ts` :
classement, prompt borné, absence d’extrait Google, un ou deux appels, validation champ par champ,
repli local, Arrêter, dates, réessai sans doublon, conflit 409. `follow-up-controller.test.tsx` et
`api/test/follow-up.test.js` : délais, fenêtre masquée, file, reprise, empreinte. `markdown.test.ts` :
attributs fabriqués au rendu des cases, HTML et images repérés sur les jetons. `AiChat.test.tsx`,
`App.test.tsx`, `App.local.test.tsx` : gestes, ouverture, application réelle en base, PWA.
`e2e/ai-chat.spec.ts` : ordinateur et téléphone à 412 px, débordement, cibles, proposition
vérifiée par `/api/state`, Échap, focus. Ces tests vérifient les contrats et les gestes, pas la
justesse d’une réponse réelle.

**Ce qui n’a pas été vérifié.** **Le fournisseur a été simulé partout : aucun appel réel n’a été
fait pour ce lot.** Restent à juger avec une vraie clé, selon `04-RECETTES.md` §14 :

- **`reasoning_effort`** : jamais envoyé à un vrai modèle. On ignore si chaque modèle de la chaîne
  l’accepte, ce qu’il fait gagner en temps, et ce que devient `none` envoyé à `2.5-flash` une fois
  routé vers un modèle 3.x, qui ne peut pas couper sa réflexion. Un refus coûte un renvoi.
- **L’ordre des modèles** : il vient des mesures du 2026-09-24, à refaire avant le 2026-12-01.
- **La qualité des réponses** : ni l’assistant (compréhension, dates relatives, respect du JSON),
  ni l’effet de `low` sur la relecture, la complétion et les procédures, ni les prompts retouchés
  n’ont été comparés à l’état précédent.
- **Le compteur face à Google** : 150 est une estimation ; la forme d’un 429 ou d’un blocage par
  le filtre sur cet endpoint, la présence de `usage.total_tokens` et le décompte par Google des
  requêtes en échec n’ont pas été observés.

**Confirmé par la revue, non corrigé.** Tiptap reste dans le bloc d’entrée, contrairement au
chargement à la demande du §47 : défaut antérieur, sans rapport avec l’IA. Les aperçus de
proposition IA hors chat (`aiProposalHtml` d’`EntryEditor.tsx`, `ProcedureDraft.tsx`) passent par
`renderMarkdown` sans le filtre de l’assistant et rendent encore les images. **Corrigé au §82.**

**Rouvrir si** une mesure réelle montre qu’un effort bas dégrade un geste ou qu’un modèle refuse
le paramètre ; si les 429 arrivent régulièrement avant le plafond (baisser le défaut) ou si le
plafond gêne un usage normal ; si Google publie ses chiffres gratuits ou si WorkLogs peut lire la
consommation du projet ; si une minute entre deux actualisations épuise trop vite le tiers automatique ; si
l’assistant doit écrire dans une note existante, à traiter à part à cause du brouillon de l’entrée
ouverte, que la frappe suivante réécrirait.

## 78. L’assistant prépare des changements sur le journal et le partage dans plusieurs conversations — 2026-11-12

Une conversation peut poursuivre ses lectures pendant qu’une autre travaille ou pendant que
le panneau est fermé. Chaque demande capture ses paramètres et le projet affiché à l’envoi.
L’état de chaque conversation est conservé sur l’appareil depuis le §85. Le quota réserve une
place aux appels en cours avant leur envoi et enregistre leur usage après la réponse.

Le protocole JSON conserve la compatibilité avec les fournisseurs existants. Le modèle peut
demander des lectures bornées et reçoit leurs résultats avant de préparer ses propositions.
Les catégories, entrées, fichiers et dossiers proposés sont résolus à partir des listes du tour.
Le texte d’un fichier partagé est lu depuis la version vue sur le serveur si l’option de la
conversation l’autorise. L’historique garde cette provenance pour écarter de futurs envois
les réponses qui utilisent ces extraits lorsque l’option est désactivée.

Un clic applique les écritures avec les routes existantes. Le statut d’une entrée est stocké
avec elle et distingue son avancement de son archivage. SQLite et IndexedDB comparent
l’état attendu avant de modifier une entrée ou une tâche. Terminer une tâche compare aussi
les documents actifs à archiver. Le texte d’une entrée existante s’édite en Markdown
après lecture de sa version complète. L’éditeur enregistre les champs saisis pour préserver
les changements faits par le chat sur les autres champs.

Une procédure est une entrée locale ou un nouveau Word créé dans le dossier partagé. Le client
réutilise l’export Word et la création exclusive du partage. Avant l’écriture, il vérifie
le relais ou le montage et le dossier de destination. Après une réponse perdue, il compare
les octets du fichier pour confirmer la création.

La recette couvre SQLite, la PWA, l’interface et un relais réel sur un dossier temporaire.
Les réponses du fournisseur sont simulées.

## 79. Une tâche créée a une entrée à compléter — 2026-11-12

**Constat.** La création rapide et l’assistant pouvaient créer une tâche sans entrée associée,
alors que le contenu d’une tâche se rédige dans une entrée.

**Choix.** Toute nouvelle tâche créée seule reçoit, dans la même opération, une entrée Markdown
locale vide portant son titre, son projet et sa catégorie. Elle apparaît dans le journal pour
être complétée (depuis §102 : sur sa carte, le journal ne répète plus les notes des tâches ouvertes). Une tâche créée depuis une entrée continue de lier cette entrée existante.
Les tâches déjà présentes sans lien restent lisibles ; aucune migration ne leur invente de
contenu.

## 80. L’assistant affiche ses conversations et ouvre les résultats — 2026-11-13

La liste des conversations permet de rejoindre une colonne sur ordinateur et de choisir la
conversation visible sur téléphone. Chaque colonne a son journal, son champ de saisie, son
indicateur d’activité et son arrêt. Le contrôleur reste monté si on ferme le dialogue.

Une création prépare le texte dans la même réponse que les autres champs. Si le modèle omet
le texte d’une tâche, d’une note ou d’une procédure, WorkLogs prépare une structure
Markdown avec le sujet et les points à préciser. Le texte fourni dans `content_md` de
`POST /api/tasks` remplit l’entrée liée à la création. SQLite et IndexedDB enregistrent
ensemble la tâche, l’entrée et le lien. Les résultats appliqués utilisent les identifiants
renvoyés par les écritures et ouvrent le document ou la carte dans l’application.

## 81. Le clavier revient aux champs WorkLogs après un Google Docs masqué — 2026-11-13

Dans Electron, annuler la fermeture d’un Google Docs masqué pouvait rendre les frappes à cette
vue native pendant la saisie d’une note. La restauration du focus choisit une vue visible aux
dimensions utilisables et reprend le clavier si une notification tardive refocalise une vue
masquée. Le test observe le focus des deux `WebContents` et vérifie la saisie.

## 82. Un aperçu de proposition IA ne charge que les images du texte d’origine — 2026-11-10

Trois aperçus affichent, avant tout clic, le Markdown écrit par le modèle : la proposition sur une
entrée (`EntryEditor`), celle sur un fichier du partage (`SharedFileEditor`) et la procédure rédigée
(`ProcedureDraft`). Le navigateur va chercher une image dès l’affichage, et la CSP desktop
(`img-src https: http:`) le laisse faire : le tiers désigné par le modèle apprend l’adresse IP et le
moment de la lecture. DOMPurify empêche un script de s’exécuter, pas une ressource de se charger.

**Décision.** Les trois aperçus passent par `renderAiProposal(proposition, origine)` (`markdown.ts`).
Une adresse ne se charge que si elle figure déjà, entière, dans le texte d’origine, comme image ou
comme lien. Sinon, son texte alternatif prend sa place, ou `[image non chargée]`.

- La comparaison se fait entre deux rendus du même moteur : une adresse accentuée, à parenthèses ou
  par référence reste reconnue, et les images de l’utilisateur ressortent à l’identique (testé).
- L’adresse doit être entière : son début peut désigner un autre site (`exemple.co` dans
  `exemple.com/a.png`).
- L’origine est le texte d’avant la demande : `source` pour une entrée, `FileAiProposal.original`
  pour un fichier, `DraftedProcedure.source` pour une procédure (la note, ou les documents liés à la
  tâche). Pour un fichier, c’est le fichier entier : le `# titre` d’un `.md` ne part pas à l’IA,
  mais l’aperçu le montre.

**`<img>` ne suffisait pas.** Le modèle peut écrire du HTML, et DOMPurify laisse passer `srcset`,
`<picture>`, `poster`, `<video>`, `<audio>`, `<input type="image">`, l’attribut `background`, `url()`
et `image-set()` en `style`, `<style>` et les images SVG. L’aperçu retire `<style>`, SVG et MathML
(plus de contenu étranger au nouveau passage par le parseur), ainsi que `srcset`, `poster` et
`background` ; tout `[src]` passe par la règle ci-dessus. Un attribut `style` ne saute que s’il
contient une parenthèse : sans fonction CSS il ne peut rien charger, et la taille d’une image reste.

Contrôle dans un vrai Chromium, sur le vrai `markdown.ts` : sur 49 vecteurs, y compris des
contournements connus de DOMPurify, 31 appellent le traceur sans le correctif, aucun avec. Le calcul
lui-même ne charge rien (document inerte).

**Écartés.**

- Refuser toute proposition avec une image (`hasHtmlOrImage`, comme l’assistant) : une mise en page
  doit garder les images de la note.
- Resserrer la CSP : elle vaut pour tout le document, donc aussi pour les images distantes des notes,
  et la PWA n’en a pas.
- Chercher l’adresse comme sous-chaîne du texte : un début d’adresse passerait, une adresse encodée non.

**Limites.**

- Seul l’aperçu est protégé. Après « Appliquer », le texte est celui de l’utilisateur et s’affiche
  normalement : une image d’une adresse inconnue s’y chargerait. L’aperçu ne montre que son texte
  alternatif, sans dire qu’une image a été écartée.
- Une adresse présente seulement dans un bloc de code n’est pas reconnue : l’image reste écartée.
- `srcset`, `poster` et `background` sont retirés même sur une adresse connue, dans l’aperçu seulement :
  l’image reste, par son `src`.
- Firefox et WebKit n’ont pas été essayés : les versions en cache ne démarrent pas avec ce Playwright.
  Electron, Helium et Brave sont des Chromium.

**Rouvrir si** une image doit aussi être écartée à l’application d’une proposition, ou si une mise à
jour de DOMPurify autorise un nouvel attribut qui charge une ressource.

## 83. Une tâche se rédige dans sa note — 2026-11-13

La note du journal devient une tâche au clic sur **Suivre comme tâche**, en gardant son
identifiant, son texte et ses pièces jointes. La création rapide ouvre la note créée avec
le suivi déjà actif. Une suggestion d’action tirée d’une autre note crée sa propre note de
tâche et garde la source comme référence.

Le tableau représente ces mêmes notes. La note fournit le titre, le texte et le classement.
La ligne `tasks` porte le suivi, avec une note principale unique dans `entry_id`, et les
autres associations servent de références. Statut et pourcentage se règlent dans la note
et se lisent sur la carte. Le passage à 100 % termine la tâche et conserve sa note dans le
journal. Les références gardent leur règle d’archivage, sauf si elles sont elles-mêmes des
notes de tâche. Retirer le suivi conserve la note. Supprimer la note retire son suivi.

La migration SQLite et IndexedDB réutilise une note locale liée de même titre et de
classement compatible, ou génère une note dédiée en conservant les autres liens. Les
anciens identifiants restent valides. Une tâche déjà terminée reçoit 100 %, les autres 0 %.
En synchronisation, le contenu et le classement suivent l’horloge de la note, le statut
et l’avancement celle de la tâche. Une modification du texte sur un appareil peut ainsi
être fusionnée avec un changement d’avancement sur un autre.

## 84. Terminer archive la note ; l’avancement suit la note — 2026-11-13

Demande de Timo : cocher une tâche doit archiver ses entrées associées. Le §83 gardait la note
de la tâche dans le journal à 100 % ; depuis la migration, chaque tâche a sa note principale,
et cocher laissait donc le journal encombré. Terminer archive maintenant la note de la tâche
avec ses références, sur desktop (`archiveTaskDocuments(…, { withNote })`) comme dans la PWA.
Les notes d’autres tâches restent exclues : elles suivent leur propre tâche. Rouvrir la tâche
désarchive sa seule note, pour qu’une tâche active ne se cache pas dans les archives ; ses
références restent archivées, comme avant. (Depuis §102, la note d'une tâche rouverte vit sur
sa carte, plus dans le journal ; terminée, elle reste dans ses Archives.) L’assistant annonce « sa note et ses documents liés ».

Demande de Timo : la barre d’avancement suit le contenu de la note, réactualisée par l’IA, en
restant juste et sobre en jetons (`web/src/task-progress.ts`).
- Les cases à cocher font foi, sans IA : part des cases cochées.
- Sans case, l’IA estime en appel de fond : deux modèles au plus, dans le tiers du plafond
  quotidien réservé au fond, avec la note tronquée à 2 000 caractères et une réponse JSON de
  quelques jetons. Elle répond `null` quand la note ne permet pas de juger : rien ne change.
- Une empreinte du titre et du texte, par tâche et par appareil, évite de payer deux fois le
  même texte. L’estimation attend 15 s sans frappe ; les cases, moins d’une seconde.
- Le réglage automatique ne dépasse jamais 99 % et ne touche pas une tâche terminée : terminer
  archive la note et reste un geste. Une tâche à faire qui avance passe « En cours ».
- Écartés : estimer à chaque frappe (coût), laisser l’IA terminer une tâche (archivage
  surprise), un réglage pour couper l’estimation (nouveau mode, non demandé ; l’IA non
  configurée suffit à l’éteindre).

## 85. Le bilan replanifie les tâches et l’assistant conserve ses conversations

Depuis la vue d’ensemble, **Bilan du jour** replanifie d’abord toutes les tâches ouvertes
de tous les projets. Quand le plan couvre les tâches et que leurs dates et priorités sont
enregistrées, le bilan utilise l’état relu. Une erreur de planification ou un changement
concurrent qui invalide le plan demande de relancer le bilan. **Replanifier** permet toujours
de relire et ajuster les propositions avant de les appliquer.

L’assistant enregistre les conversations, leurs titres et leurs brouillons dans IndexedDB,
dans le profil local de l’application ou du navigateur. **Effacer** supprime la conversation
de l’historique local. Le titre est demandé dans la réponse normale de l’assistant et se fixe
dès que le sujet est identifiable. Après réouverture, les réponses et les résultats des
propositions restent disponibles. Une demande interrompue s’affiche comme arrêtée.

## 86. L’assistant précise l’objectif et accepte les pièces jointes

L’assistant peut poser une question ouverte ou proposer un sondage à choix unique ou
multiples. Les choix et les réponses libres forment des messages de la conversation.
Le modèle reçoit la question avec ses options à la suite, ainsi que l’objectif initial
lorsqu’il sort des derniers échanges. Une demande de clarification suspend les propositions
d’écriture du tour. Les écritures du journal restent validées au clic.

Le brouillon et les messages conservent leurs pièces dans la même base IndexedDB.
Les pièces récentes peuvent être reprises dans la conversation, avec priorité au message
en cours. WorkLogs transmet jusqu’à cinq pièces et 10 Mio de données par tour. Pour Word,
Excel, le texte et le code, il envoie un extrait préparé sur l’appareil. Les images et les
PDF sont envoyés au service configuré. Sur Gemini, les PDF utilisent l’entrée native.
[Documentation Gemini sur les PDF](https://ai.google.dev/gemini-api/docs/generate-content/document-processing)
Les fournisseurs compatibles avec Chat Completions reçoivent les images et PDF comme
parties du message, selon les capacités du modèle.

Un fichier que WorkLogs ne sait pas lire n’est jamais refusé pour ce seul motif : il reste
joint au brouillon et à la conversation, dans la limite des cinq pièces et 10 Mio. Son nom
et son type sont annoncés au modèle avec `unread`, mais ses octets ne quittent pas
l’appareil. Un document Word ou Excel illisible, un PDF invalide ou une image hors limites
suit le même chemin. Seuls un fichier vide ou dépassant 10 Mio est refusé.

Gemini peut consulter un lien ajouté explicitement. Cet appel reçoit les adresses jointes
seules et utilise le quota du chat. WorkLogs transmet au tour principal les extraits des
pages dont le fournisseur confirme la lecture et les conserve pour la conversation.
Un lien privé ou inaccessible peut être fourni sous forme de fichier texte ou PDF.
[Documentation Gemini sur URL Context](https://ai.google.dev/gemini-api/docs/generate-content/url-context)

## 87. Les cases à cocher déterminent l’avancement

Une barre s’affiche dans une note Markdown ou sur sa carte de tâche quand la note
contient une checklist. Elle montre la part des cases cochées dans le brouillon de la
note, puis dans les autres vues après enregistrement. SQLite et IndexedDB recalculent
l’avancement de la tâche lors de l’écriture de sa note principale. Le statut **Terminé**
archive sa note et ses références sur action explicite.

L’assistant décompose le travail à la création d’une tâche et structure en cases les
actions des notes qu’il rédige. Les mises à jour ciblées du chat modifient les marqueurs
du Markdown relu. Le bilan du jour et les suivis peuvent proposer des changements à
partir d’un passage qui atteste l’état d’une action. L’utilisateur relit la proposition
et la valide avant l’écriture. Une modification du texte depuis sa lecture déclenche
la vérification de concurrence habituelle lors de l’application.

## 88. Une conversation visible et des demandes indépendantes — 2026-11-19

L’assistant affiche la conversation sélectionnée à côté de sa liste sur ordinateur.
Sur téléphone, la liste et la conversation se succèdent. Une nouvelle conversation
devient la conversation sélectionnée.

Les requêtes et leurs résultats appartiennent au contrôleur de l’assistant.
Changer de conversation ou en créer une autre laisse les demandes en cours continuer.
La liste indique l’activité des conversations et permet de retrouver leur réponse.

## 89. Les liens GitHub utilisent la connexion locale — 2026-11-19

La consultation d’une page par Gemini ne dispose pas de la connexion GitHub de
l’utilisateur. Un lien GitHub joint au chat est donc lu depuis le serveur local avec
la commande GitHub CLI déjà configurée sur ce poste. Le fournisseur IA reçoit
l’extrait récupéré et les limites de lecture. Le jeton reste géré par GitHub CLI.

Le lecteur accepte les dépôts et les pages de fichiers ou de dossiers GitHub.
Les appels GitHub et la taille du contenu sont bornés. Une absence de connexion ou
de droit d’accès produit un message précis. La PWA indique que cet accès privé
nécessite le serveur local. Gemini garde la consultation des pages publiques
qui ne peuvent pas être lues localement.

## 90. Éditer un classeur joint et transférer les fichiers d’une procédure

Les pièces jointes `.xlsx` réutilisent la grille et l’écriture ciblée des cellules
du dossier partagé (§27). **Enregistrer une copie modifiée** joint le classeur
modifié à la même entrée. Les pièces jointes gardent ainsi leur historique et
leur cycle de synchronisation Drive. Sur le partage, le bouton **Enregistrer sur
le partage** met à jour le fichier avec les contrôles de concurrence existants.

Dans **Procédures**, **Importer depuis le PC** copie les fichiers choisis vers le
dossier affiché ou un sous-dossier déplié. Une procédure liée propose aussi de
copier une pièce jointe dans le dossier de son projet et d’y choisir un fichier à
joindre. Les transferts réutilisent la création exclusive du partage et la lecture
des octets par empreinte. Les téléchargements depuis l’arbre ou les résultats de
recherche utilisent le nom du fichier du partage.

## 91. L’assistant suit le format en place et corrige sa proposition — 2026-11-20

Une proposition d’écriture respecte la forme de l’entrée. Avant un ajout, la validation
regarde le Markdown relu : si sa dernière ligne est une case, une puce ou un numéro, l’ajout
commence par une ligne de liste, quelle que soit sa famille — une puce après des cases
continue la liste sans la casser — et une rubrique « ## » reste autorisée pour ouvrir une
section. Un paragraphe isolé est écarté au lieu d’aplatir la forme en place. Une correction ciblée (`text_edits`)
ne change pas non plus le marqueur de la ligne qu’elle touche : retirer « - [ ] » ou remplacer
une case par une puce est refusé, tandis que cocher une case ou corriger son libellé reste
permis. Reformuler et Compléter reçoivent la même consigne pour leurs listes. Le bilan du
jour et le suivi IA ne proposent qu’un changement d’état de case : le marqueur et l’ordre de
la liste restent ceux du texte, et leurs consignes interdisent de reformater la liste.

**Pourquoi côté validation.** Le modèle peut ignorer une consigne de forme, et l’utilisateur
ne relit pas toujours la structure avant d’appliquer. Le garde-fou couvre les ajouts et les
corrections ciblées ; une réécriture complète (`content`) reste sous la responsabilité du
modèle et de la relecture. Dans un document riche, une correction ciblée ne peut pas changer
un marqueur, qui est un nœud et non du texte.

Quand toutes les actions d’une réponse sont écartées, l’assistant rejoue une fois sa demande
avec le motif du refus et le même contexte. Une correction valide remplace le message
d’échec ; sinon le motif reste affiché avec l’absence de proposition. Un seul réessai a lieu,
jamais en boucle. Si le second passage échoue encore sur la forme, l’assistant ne laisse pas
l’utilisateur sans suite : il pose une question avec des choix (cases à cocher, puces,
rubrique « ## »), et la consigne du réessai l’autorise à demander lui-même la forme voulue.

## 92. Un routeur gratuit pour toute l’IA et l’activité réelle dans l’assistant — 2026-11-23

OpenRouter remplace Gemini par défaut dans le client d’IA commun. `openrouter/free`
choisit parmi les modèles gratuits disponibles selon les besoins de chaque demande.
Une clé OpenRouter suffit sans achat de crédits. Le fournisseur annonce 50 requêtes par
jour et 20 par minute pour les variantes gratuites sur un compte sans crédits.
[Routeur](https://openrouter.ai/docs/guides/routing/routers/free-router) ·
[Limites](https://openrouter.ai/collections/free-models).

- Les anciens réglages Gemini enregistrés sont relus avec le nouveau défaut et une clé
  vide. Le contexte reste enregistré. Une clé Google ne part pas vers OpenRouter. La
  CSP desktop autorise les deux hôtes précis pour le nouveau défaut et le transport
  Google historique utilisé par une configuration explicite.
- Le routage gratuit exige un prix d’inférence nul et exclut les fournisseurs qui
  collectent les données. WorkLogs désactive la recherche web OpenRouter et demande le
  moteur gratuit Cloudflare pour convertir les PDF, sans OCR payant. Une URL publique
  est transmise comme référence. La lecture GitHub locale conserve son fonctionnement.
  [Routage](https://openrouter.ai/docs/guides/routing/provider-selection) ·
  [PDF](https://openrouter.ai/docs/guides/overview/multimodal/pdfs).
- Le chat, le suivi, les conseils et le bilan demandent un objet JSON à OpenRouter.
  Les champs des réponses restent validés par WorkLogs. Les autres gestes gardent
  leur format de sortie, dont les tableaux JSON et le Markdown.
- Un 5xx HTTP immédiat peut rejouer une fois la même requête gratuite dans son délai
  initial. Le diagnostic, le suivi automatique et les refus de quota ne sont pas rejoués.
  Le compteur par appareil part de 50 requêtes par défaut, soit 500 000 jetons, avec
  un tiers réservé au maximum au suivi automatique. Les plafonds enregistrés gardent
  leur valeur. Le compteur local se remet à zéro à minuit à Los Angeles et ne représente
  pas le quota restant du compte OpenRouter.
- Dans l’assistant, chaque message peut montrer les recherches, les lectures et la
  validation effectuées par WorkLogs. Les étapes sont séparées par conversation.
  Les changements proposés restent soumis au clic **Appliquer**.

Kilo répond anonymement aux appels serveur de recette, mais ses en-têtes ne
permettent pas les appels directs depuis la PWA. OpenRouter permet ces appels avec
la clé personnelle, via le même transport que dans l’application desktop. Les
tests automatisés simulent l’inférence. La recette avec une clé figure au §14 de
`04-RECETTES.md`.

## 92 bis. Les tableurs joints s’ouvrent dans Écriture — 2026-11-20

Cliquer le nom d’une pièce jointe `.xlsx`, `.ods`, `.csv` ou `.tsv` ouvre sa grille
dans la colonne **Écriture**, sans dialogue qui recouvre l’application. Les onglets
de feuille restent en bas pour les classeurs. **Enregistrer une copie modifiée**
ajoute une nouvelle pièce jointe dans la même entrée ; l’original reste intact.
Les classeurs du dossier partagé utilisent aussi l’éditeur ODS.

Il ne s’agit pas d’une reproduction complète d’Excel : la grille modifie les cellules
et conserve le reste du classeur, sans édition des graphiques, des formats ou de la
structure avancée. ODS conserve la mise en forme existante et invalide les résultats
en cache des formules à recalculer au prochain chargement dans un tableur ; les
formules saisies acceptent les références simples à la feuille active. `.xls` et
`.numbers` restent confiés à l’application système ; `.xlsm` reste en lecture seule.
Aucune dépendance de tableur n’est ajoutée.

## 93. Une même échelle de formes, et le panneau qui décide de sa largeur — 2026-11-23

Refonte visuelle et responsive sans nouvelle dépendance : les couleurs, rayons, ombres et
l'anneau de focus passent par des jetons dans `styles.css`. Le nom du panneau garde la
main sur les replis qui le concernent : les cartes de tâches se resserrent en requête de
conteneur (`container: tasks`), le titre de l'écriture suit la largeur de la colonne
(`clamp()` en `cqi`), pas celle de la fenêtre.

- L'en-tête reste opaque : un `backdrop-filter` y créait un bloc conteneur, et la barre
  du bas du téléphone (position fixe, enfant de l'en-tête) remontait avec lui.
- La création du journal (Nouvelle entrée, Nouveau document) reste dans le fil : rien ne
  flotte au-dessus des entrées qui défilent, comme pour les cartes de tâches. Les deux
  boutons tiennent côte à côte sur téléphone ; le nom du document n'y est plus tronqué.
- Une conversation vide propose quatre demandes de départ : un clic remplit le champ,
  rien n'est envoyé. Une demande qui a échoué (réseau, panne) se repose à l'identique avec
  ses pièces jointes, sans repasser par le brouillon ; l'échange en échec est remplacé.
  Les suggestions et la relance ne modifient ni le plafond ni le circuit d'écriture :
  les propositions restent soumises à **Appliquer**.

## 94. L’IA gratuite d’abord : sur l’appareil, sans clé ni compte — 2026-11-23

Condition posée : aucune clé, aucun abonnement, aucun compte. La seule IA qui remplisse
cette condition sans dépendance ni service tiers est celle **intégrée au navigateur**
(Prompt API de Chrome, exécution sur l’appareil). Elle passe donc avant tout le reste.

- `web/src/ai-device.ts` lit `LanguageModel.availability()` (ou l’ancien
  `ai.languageModel.capabilities()`), crée une session avec la consigne système et rend le
  texte. Le JSON est extrait des clôtures Markdown du petit modèle. Un média ou une URL à
  lire n’est pas de son ressort : ces gestes gardent leur circuit.
- Aucun téléchargement implicite : un modèle seulement `downloadable` n’est pas créé tout
  seul. **Préparer l’IA gratuite** dans les Paramètres déclenche le téléchargement unique
  du navigateur, sur un clic. Le statut est affiché (prête, téléchargeable, absente).
- Sans clé ni IA intégrée, `postChatCompletions` lance `aiUnavailableMessage()` et les
  écrans retombent sur la recherche et les propositions locales. La clé redevient ce
  qu’elle aurait dû rester : une option pour un service externe. Un endpoint local
  (`127.0.0.1`, `localhost`) est accepté sans clé, sans en-tête `Authorization`.
- Le plafond quotidien ne compte que les appels distants ; l’IA de l’appareil ne consomme
  rien. Les services externes restent une option, mais ne sont pas présentés comme nécessaires.

## 95. Gemini Flash-Lite facultatif : choix du modèle et consentement explicite — 2026-11-24

Gemini redevient le fournisseur externe par défaut, avec `gemini-3.5-flash-lite` ; le menu
propose aussi `gemini-3.1-flash-lite` et `gemini-2.5-flash-lite`. WorkLogs ne tente en secours
que `gemini-2.5-flash-lite` et aucun autre modèle gratuit ou payant. Les anciennes configurations
OpenRouter/free migrent vers Gemini, en supprimant leur clé OpenRouter ; les autres endpoints
explicitement choisis restent intacts. Une ancienne clé Google est gardée uniquement si elle
ressemble à une clé Google (`AIza`, ou `AQ.` : le format que AI Studio délivre désormais).

> **2026-11-24, soir** : les clés `AQ.` étaient jetées à la lecture des réglages, sans message ;
> l'assistant affichait alors « Aucune IA intégrée sur cet appareil ». Les deux formats sont acceptés.
>
> **v0.90.2** : Google ferme `gemini-2.5-flash-lite` aux nouvelles clés (404 « no longer available
> to new users »). Il quitte le menu et le secours, remplacé par l'alias `gemini-flash-latest`
> (gratuit, suit les versions de Google). Un secours absent (404) ne remplace plus l'erreur du
> modèle choisi ni son dernier essai : avant, une panne passagère de 3.5 Flash-Lite s'affichait
> comme ce 404.

- Le sélecteur de modèle est directement visible dans **Paramètres → Assistance IA** ; le lien
  de création de clé pointe vers Google AI Studio.
- Avant tout appel Google avec une clé, un consentement local est exigé. L’écran avertit que les
  prompts et réponses du palier gratuit peuvent servir à l’amélioration Google et à l’examen humain,
  qu’il ne faut pas transmettre de données sensibles, que quota et prix peuvent changer,
  et que la clé est visible côté navigateur. La facturation n’est jamais activée par WorkLogs.
- La clé est enregistrée uniquement dans le stockage de l’appareil, pas dans le dépôt. Les appels
  directs depuis un navigateur restent un compromis pour un usage personnel, pas une méthode
  recommandée pour une application publique ; restreindre la clé dans Google Cloud lorsque c’est
  possible. Aucun relais serveur ni dépendance n’est ajouté.
- Les tests simulent l’inférence et vérifient le blocage avant le réseau si le consentement manque.
  La vraie clé, si recette souhaitée, est créée et saisie par l’utilisateur ; elle ne doit jamais
  être demandée dans le chat ni ajoutée à Git.

## 96. Premier appel IA sans compte ni clé — 2026-11-24

> **Moteur remplacé le 2026-11-24 par §98** : Gemini Flash avec la clé du Worker, Gemma 4 en
> secours, OVHcloud retiré. Le PDF, les origines et la limite par IP restent ceux d'ici.

WorkLogs tente le modèle intégré s’il est prêt pour une demande manuelle de texte.
Le Worker Cloudflare de WorkLogs traite le texte et les images avec Gemma 4 26B sur
desktop et PWA. Les profils utilisant les anciens défauts Gemini, OpenRouter ou OVHcloud
passent au Worker. Les choix avancés explicites restent disponibles.

- Le client peut joindre le Worker à `/ai/chat/completions` sans authentification, sans
  cookie et sans suivre de redirection. Le Worker utilise le modèle
  `@cf/google/gemma-4-26b-a4b-it` via le binding Workers AI. Les routes d’inférence et
  de conversion nécessitent le déploiement du Worker WorkLogs.
  Origines admises : celles de la PWA, `worklogs://app` (la fenêtre desktop,
  `desktop/main.mjs`) et `http://127.0.0.1:<port>` / `http://localhost:<port>` pour les
  serveurs de dev. Le test du Worker lit l’origine desktop dans `main.mjs` : en v0.88.0,
  elle avait été remplacée à tort par celle du serveur interne (`desktop/server.mjs`), et le
  Worker refusait toutes les demandes desktop (403, masqué par le 429 du secours OVHcloud).
  L’origine n’est qu’un filtre de navigateur : la limite par adresse IP reste la vraie
  protection du quota partagé.
  [Modèle Gemma 4 26B](https://developers.cloudflare.com/workers-ai/models/gemma-4-26b-a4b-it/).
- Le compte d’hébergement reste sur Workers Free. L’allocation de 10 000 neurones par
  jour est partagée et se renouvelle à minuit UTC. Au-delà, Cloudflare refuse les appels.
  Le plafond WorkLogs s’applique sur l’appareil. Sa valeur par défaut est de 150 requêtes
  par jour pour le service gratuit intégré et de 50 pour les services personnalisés.
  [Quota de Cloudflare Workers AI](https://developers.cloudflare.com/workers-ai/platform/pricing/).
- Les demandes manuelles peuvent essayer les modèles gratuits compatibles du catalogue
  OVHcloud en cas de panne ou de saturation. Un refus de débit écarte temporairement
  le modèle, selon `Retry-After` si accessible. Le suivi automatique se limite à un essai.
  L’accès anonyme est limité à deux appels par minute, par modèle et par adresse IP.
  [Catalogue](https://www.ovhcloud.com/en/public-cloud/ai-endpoints/catalog/) ·
  [Limites](https://docs.ovhcloud.com/en/guides/public-cloud/ai-machine-learning/ai-endpoints-capabilities).
- Le PDF joint est converti au clic **Envoyer**, par la route `/ai/pdf` du Worker
  WorkLogs. Cette route accepte uniquement un PDF de 10 Mio au plus et extrait du
  texte sans passer par un modèle d’inférence payant. Le modèle reçoit l’extrait,
  plafonné à 16 000 caractères. Une conversion refusée ou sans texte laisse la
  pièce jointe non lue. [Conversion PDF](https://developers.cloudflare.com/workers-ai/features/markdown-conversion/how-it-works/#pdfs).

## 97. La PWA sur GitHub Pages seulement ; le Worker garde le relais et l'IA — 2026-11-24

**Décision.** Le Worker `worklogs-google` ne sert plus de front (`[assets]` retiré de
`oauth-proxy/wrangler.toml`). La PWA est à `https://timotheegrollier.github.io/work-logs/`,
publiée par `pwa.yml`. Le workflow `pwa-cloudflare.yml` devient `worker-cloudflare.yml`, sans
build web : il ne part que sur `oauth-proxy/**`. Toute adresse du Worker hors `/token` et
`/ai/*` renvoie (301) vers la même page de Pages : favoris, PWA installée depuis Cloudflare, et
lien de politique de l'application desktop 0.88.0.

**Pourquoi.** Timo n'utilise plus que l'adresse github.io. Les pages publiques demandées par
Google y sont déjà (§72), et l'origine `timotheegrollier.github.io` comme le retour
`…/work-logs/` sont enregistrés chez Google et acceptés par le relais. Deux PWA publiées pour
un seul usage doublaient les déploiements et la documentation.

**Ce qui reste sur Cloudflare, et pourquoi.** Le relais de jetons (`/token`) : Google exige le
secret du client Web à l'échange du code et au renouvellement, et une page de Pages ne peut pas
le garder (§22). Sans lui, la PWA retombe sur le flux « jeton » d'une heure. L'IA gratuite
(`/ai/*`, §96) : sans clé ni compte, Workers Free refuse au lieu de facturer.

**Gardé exprès.** L'origine et le retour `worklogs-google.cocodexcocoder.workers.dev` restent
dans `ORIGINS`/`REDIRECTS` du relais et dans le relais de la VM : une PWA déjà installée depuis
Cloudflare continue de tourner sur son cache. Les retirer quand plus aucune ne tourne, avec la
redirection.

**Validation.** `oauth-proxy/worker.test.mjs` (redirections et routes conservées),
`scripts/workflows.test.mjs` (ni build web ni assets).

## 98. Gemini Flash par le Worker, quotas comptés et affichés — 2026-11-24

**La demande.** Les réponses de Gemma 4 étaient jugées faibles, son quota trop court, et
l'assistant peu efficace. Timo choisit Gemini Flash, « proprement », avec les modèles et les
quotas affichés, détaillés et actualisés automatiquement.

**Décision.**
- La clé gratuite de l'API Gemini (créée par Timo dans AI Studio, sans facturation) est un
  secret du Worker, `GEMINI_API_KEY` : l'application n'en demande aucune et la clé ne sort
  jamais du Worker. Sans ce secret, Gemma 4 répond seul.
- Ordre d'essai dans le Worker (`oauth-proxy/ai-engines.mjs`) : Gemini Flash-Lite, Gemini
  Flash, puis Gemma 4 26B sur Workers AI. Flash-Lite passe en tête le soir même, à la demande de
  Timo : c'est lui qui répondait, vite ; Flash ne fait plus attendre chaque demande.
  `CATALOG_VERSION` passe à 3 pour que la liste gardée suive le nouvel ordre. Les modèles Gemini viennent de la liste de
  Google (`GET /v1beta/models`, relue au plus toutes les 6 h) : la version stable la plus haute,
  que Google conseille en production, l'alias `gemini-flash-latest` faute de mieux ; de même pour
  Flash-Lite. Sans liste lue : les deux alias. Premier essai réel, le 2026-11-24 : l'alias de
  Flash ne répondait pas en 25 s quand Flash-Lite répondait en moins d'une seconde ; une heure plus
  tard, 3.8 Flash renvoyait `503 UNAVAILABLE` ou dépassait 25 s, Flash-Lite une fois sur deux.
- Un refus de Google écarte le modèle : quota du jour jusqu'à minuit heure du Pacifique, limite
  par minute selon le délai conseillé, clé refusée 1 h, modèle introuvable 6 h. Panne (« 503
  UNAVAILABLE », affiché avec son code) : 1 min, trop lent : 5 min, doublés à chaque échec
  d'affilée jusqu'à 1 h et remis à zéro au premier succès : un modèle en panne toute la journée
  ne coûte qu'une demande lente par heure. Un refus propre
  à une demande (400) n'écarte rien et reste noté comme dernière erreur.
- `temperature` n'est pas transmise à Gemini (ignorée depuis 3.6, bientôt refusée) ;
  `reasoning_effort: low` limite la réflexion, qu'on ne peut plus couper sur Gemini 3.
- OVHcloud est retiré du client et de la CSP : saturé, il masquait la vraie erreur du Worker
  derrière son « quota atteint ». Le client fait un seul appel et affiche le motif du Worker
  (« Quotas gratuits atteints. L'IA revient vers HH:MM. »).

**Quotas.** Google ne publie ses limites gratuites que dans AI Studio et n'expose ni limite ni
usage par API (vérifié le 2026-11-24). Le Worker compte donc lui-même, dans un objet durable
SQLite (`AiUsage`, offert sur Workers Free, un seul pour le compte) : requêtes et jetons du jour
par modèle, requêtes de la dernière minute, limites citées par Google dans ses refus 429,
blocages en cours. `GET /ai/status` rend cette vue ; Gemma y ajoute ses neurones estimés au
barème Cloudflare (10 000 par jour, minuit UTC). **Paramètres → Assistance IA → Modèles et
quotas** la relit toutes les minutes et après chaque réponse ; le pied de l'assistant nomme le
modèle de la dernière réponse (champ `model` de la réponse du Worker).

**Un assistant qui prend l'initiative.** À « Alors ? », Gemma répondait « Je suis prêt… Que
souhaites-tu faire ? ». La consigne de l'assistant dit désormais qu'un message court ou vague
porte sur le contexte affiché : faire le point sur la note ouverte et les tâches en cours, puis
proposer l'action suivante. L'assistant demande à Gemini une réflexion `medium` (les gestes sur
un document restent en `low`) ; le client transmet l'effort au Worker, qui le borne
(`minimal` à `high`) et ne le passe jamais à Gemma.

**Gagner du temps au clic.** Les quatre demandes de **Par où commencer** s'envoient au clic
(elles remplissaient le champ). Le modèle peut ajouter `suggestions` : 0 à 3 suites courtes,
écrites comme l'utilisateur les taperait ; WorkLogs garde du texte lisible de 80 caractères au
plus, sans doublon, et n'en montre aucune à côté d'une question (ses choix en tiennent lieu).
Elles s'affichent sous la dernière réponse seulement, et s'envoient d'un clic comme un message.

**Pourquoi pas OpenCode ou Kilo dans le Worker.** Ce sont des agents de code : ils pilotent un
modèle avec un système de fichiers, un shell et un processus qui dure. Un Worker gratuit n'a ni
fichiers, ni processus, et 10 ms de calcul par requête ; les conteneurs Cloudflare exigent
Workers Paid. Et leur raisonnement vient du modèle qu'ils appellent : brancher Gemini Flash dans
la boucle existante de l'assistant (outils WorkLogs : recherche, lecture, propositions) donne
le même gain, sans changer d'architecture. Leurs offres gratuites sont réservées à leur client.

**Limites assumées.** Une limite Google reste « non publiée » tant que Google ne l'a pas citée
en refusant. La lecture du refus suit le format observé (`QuotaFailure`, sinon le texte
« limit: N » / « retry in Ns ») : un changement de format laisserait la limite inconnue, sans
autre effet. L'usage compté ne voit que les appels passés par ce Worker. Avec le palier gratuit,
Google peut utiliser les demandes pour améliorer ses produits : averti dans les réglages et la
politique de confidentialité.

**Validation.** `oauth-proxy/worker.test.mjs` (chaîne, refus, compteur, `/ai/status`, jours de
quota), `web/src/components/AiQuotas.test.tsx`, `AiChat.test.tsx`, `ai-suggest.test.ts`, et le
parcours des réglages de `e2e/ai-assistance.spec.ts` (affichage sur téléphone).

## 99. Tests et CI plus rapides — 2026-11-24

Timo demande d'accélérer les tests et la CI. Mesures avant : `check.sh` ~9 min en local, CI ~8,4 min.

- **Le fichier `App.test.tsx` (312 tests, 4 min 30 s) tournait seul sur un worker** pendant que
  les trois autres s'arrêtaient au bout de 15 s. Il est découpé par sujet : `App.test.tsx`
  (écran, réglages, panneaux), `App.tasks` (catégories, tâches, projets, vue d'ensemble),
  `App.shared` (dossier partagé, ~80 s : le plancher), `App.writing` (écriture, assistant),
  `App.ai` (IA des notes, suivi). Socle commun : `web/src/test/app-harness.ts` (`useAppHarness()`,
  `api` et `reopenApi()` pour relancer l'API, aides de requête). Un nouveau geste va dans le
  fichier de son sujet.
- **`useRealApi().close()` attendait 3 s par test** : une requête encore en vol gardait sa
  connexion keep-alive jusqu'à ce que le client la lâche (5 s annoncées par le serveur, moins 2 s
  de marge). `closeAllConnections()` la coupe. Un test d'App simple passe de 3,3 s à 0,4 s.
- Vitest : 258 s → 112 s. Même nombre de tests, les mêmes assertions.
- CI : le `.deb` est compressé en xz par `tar -J`, sur un seul cœur avec le xz d'Ubuntu 22.04 ;
  `XZ_DEFAULTS=-T0` utilise les quatre (mesuré 4× plus vite en local). Le xz reste obligatoire :
  en gzip le paquet dépasse 100 Mo, refusés par GitHub (commentaire de `electron-builder.yml`).
- **Paquets en parallèle** : le job `build` faisait les trois cibles à la suite (AppImage 14 s, deb
  20 s, rpm 86 s, ~198 s en tout). Une cible par job, puis un job `merge` qui produit le même
  artefact `linux-packages` qu'avant : la release ne change pas. Le piège est `latest-linux.yml`,
  que lit electron-updater sur les postes AppImage : construite seule, chaque cible n'y écrit que
  son fichier. `scripts/merge-update-info.mjs` refait ce que fait electron-builder pour une
  construction commune (l'entrée de l'AppImage d'abord, `path` et `sha512` de tête à elle, puis
  deb et rpm, avec son sérialiseur) et vérifie la taille et le sha512 de chaque fichier. Sur les
  vrais AppImage et deb de la 0.90.2, la structure est celle du `latest-linux.yml` publié.
- **Tests en trois jobs** : avec les paquets en parallèle, leur chemin tombe à 257–302 s et le job
  `validate` (320–418 s) devient seul le chemin critique. `check.sh` accepte une partie (`unit`,
  `browser`, `desktop`) ; la CI joue chacune dans son job, la recette locale reste `check.sh` entier.
  `rpm` et `xvfb` quittent les tests unitaires : ils servaient quand `validate` construisait les
  paquets.
- Mesuré sur la branche (run 45439968623) : CI 395 s → **302 s**. Unitaires 158 s, navigateur
  237 s, Electron 97 s ; paquets finis à 144 s (rpm), installations à 302 s, désormais le chemin
  critique. Paquets en parallèle seuls : 409 et 418 s, le job `validate` gardant tout.
- Écarté : Playwright à plusieurs workers (les specs partagent la base du serveur) ; `check.sh`
  en parallèle sur le poste (sous charge, les attentes DOM expirent).

## 100. Mistral puis Groq avant Gemini — 2026-11-24

Le palier gratuit de Gemini a refusé la moitié des demandes du jour (503, plus de 25 s), et
Google a fermé deux modèles aux nouvelles clés. Timo veut un fournisseur gratuit plus fiable ;
il choisit Mistral puis Groq, Gemini et Gemma restant en secours.

- Comparé le 2026-11-24 (sources tierces ; les chiffres exacts sont dans chaque console) :
  Mistral « Experiment » (sans carte, numéro de téléphone ; ~1 requête/s, 500 000 jetons/min,
  1 milliard/mois, par modèle ; peut entraîner sur les demandes). Groq (sans carte ; par modèle
  30 requêtes/min, 1 000/jour, 8 000 jetons/min, 200 000/jour : environ une demande de
  l'assistant par minute). Cerebras écarté : plus de palier gratuit depuis juillet 2026.
- Ordre (`oauth-proxy/ai-engines.mjs`, `FIXED_ENGINES`) : `mistral-medium-latest`,
  `mistral-small-latest`, `openai/gpt-oss-120b` et `llama-3.3-70b-versatile` chez Groq, puis la
  chaîne Gemini. Clés en secrets du Worker (`MISTRAL_API_KEY`, `GROQ_API_KEY`) ; un fournisseur
  sans clé est sauté et nommé dans `/ai/status` (`missing_providers`).
- `reasoning_effort` ne part qu'aux modèles qui raisonnent (Gemini, GPT-OSS) : Mistral et Llama
  le refuseraient.
- Refus de Mistral et Groq : délai de `Retry-After` ou du message (« try again in 7m30s »), limite
  citée par Groq (« (TPD): Limit 200000 ») retenue et affichée. Le type et le code du fournisseur suivent le
  motif (« service_tier_capacity_exceeded 3505 ») : chez Mistral, un palier gratuit saturé répond
  429 comme un quota atteint. Premier essai réel, le 2026-11-24 : Groq répond en moins d'une
  seconde, Mistral refuse chaque demande en 429. 413 de Groq (demande plus grosse
  que sa limite par minute) : sautée, le modèle reste disponible.
- Budget de 20 s pour toute la chaîne à clé, chaque essai au plus ce qui reste : l'app abandonne
  à 30 s et Gemma doit encore pouvoir répondre. Un modèle trop lent est écarté 5 min (§98).
- Données : comme Gemini, le palier gratuit de Mistral peut entraîner sur les demandes. La
  politique de confidentialité nomme Mistral AI et Groq. Point ouvert : les titres de documents
  Google envoyés au modèle restent des données d'API Google, dont la politique interdit l'usage
  pour entraîner un modèle ; désactiver l'entraînement dans l'administration Mistral si elle le
  permet.

> **v0.91.1, le soir même : Mistral retiré.** Sa clé, sur le palier « Experiment » activé, refusait
> chaque demande dès la première (`429 rate_limited 1300`, aucune demande servie), et Timo ne veut
> pas payer. Chaîne : GPT-OSS 120B et Llama 3.3 70B chez Groq, puis Gemini, puis Gemma 4. Le
> secret `MISTRAL_API_KEY` n'est plus lu ; le supprimer du Worker.
## 101. Un dépôt GitHub par projet, accessible depuis le poste — 2026-11-24

**Décision.** Chaque projet peut être relié à un dépôt GitHub (`projects.github_repo`, forme
`propriétaire/dépôt`). La colonne « GitHub » (desktop seulement) affiche ses pull requests,
actions, tickets, commits et versions. Chaque rubrique lit les 30 derniers éléments via `gh api`
(`GET /api/projects/:id/github/:section`). WorkLogs ne stocke aucun jeton. Les éléments s'ouvrent sur github.com.

**Révisé le 2026-11-26 : une colonne, plus une fenêtre.** Demande de Timo : « intègre mieux la
feat GitHub ». La fenêtre modale ouverte par un bouton de la barre des projets devient un
interrupteur « GitHub » des panneaux latéraux, masqué par défaut et retenu
(`worklogs-show-github`). La colonne se range entre l'écriture et Procédures et suit le projet du
filtre (ou celui de la catégorie choisie) : invitation à choisir un projet sur « Tout »,
formulaire de liaison pour un projet non relié, rubriques sinon. Elle reste à côté d'un document
Google, que la fenêtre cachait ; la vue native suit sa zone. Changer de rubrique ou fermer la
colonne annule la lecture (`AbortSignal`), ce qui arrête `gh` sur le serveur. Une pull request
ou une issue **ouverte** se suit comme tâche (« ＋ Tâche ») : une tâche « #N titre » du projet,
dont la note porte le lien, ouverte au centre ; une tâche de même titre déjà suivie donne
« Ouvrir la tâche » à la place (rapprochement par titre, `shortcut:` dans `ProjectGithub.tsx`).
Ni téléphone (la barre du bas garde ses zones), ni PWA. Le même jour, à la demande de Timo, la
colonne devient redimensionnable par son bord gauche, comme Procédures (`worklogs-col-github`,
120 à 600 px, base 320 px, champ « GitHub » de Paramètres › Affichage).

**Compte GitHub, depuis l'application (2026-11-26).** Demande de Timo : pouvoir se connecter à
GitHub sans terminal. Le bouton « Compte » de la colonne ouvre le panneau « Compte GitHub », qui
s'ouvre aussi tout seul sur un refus lié au compte (404, 403, 401). Ce panneau offre deux choix :
- **Choisir un compte** parmi ceux de GitHub CLI (`gh auth status --json hosts`). Le choix est
  un réglage de la machine (`local_settings`, clé `github.account`), jamais synchronisé. Les
  lectures prennent alors le jeton de ce compte (`gh auth token --user`, passé en `GH_TOKEN` à
  `gh api`, relu à chaque appel, jamais stocké ni renvoyé au front). Le compte actif de gh ne
  change pas : d'autres outils et sessions en dépendent. Sans choix, WorkLogs suit le compte actif.
  Un compte choisi puis retiré de gh donne un refus explicite, pas un repli silencieux.
- **Connecter un compte GitHub.** WorkLogs lance `gh auth login --web` sans terminal. Il affiche
  le code d'appareil et le lien github.com/login/device, ouvert dans le navigateur système. Il
  interroge l'état toutes les 2 s. À la fin, `gh` a rendu actif le nouveau compte : WorkLogs le
  retient, puis rend la main au compte actif d'avant (`gh auth switch`). Ce retour est tenté même
  si la relecture des comptes échoue, et s'il échoue lui-même, le message le dit.

Pas de `--git-protocol` : ce réglage vaut pour tout l'hôte, gh le garde tel quel. Une seule
connexion à la fois. Annuler, fermer WorkLogs ou laisser le code expirer (15 min) arrête `gh`,
et rien n'est retenu. Routes `localOnly` : `GET /api/github/accounts`, `PUT /api/github/account`,
`POST|GET|DELETE /api/github/login` (`api/src/github-account.js`).

**Activité du dépôt, le 2026-11-27.** Les cartes utilisent les couleurs et les icônes d'état
de GitHub et s'adaptent à la largeur de la colonne. La recherche et le filtre d'état travaillent
sur la liste chargée. Les PR affichent leurs branches, étiquettes, vérifications, décision de
revue et volumes de changements quand ces informations sont disponibles. Le détail d'une PR
est lu à l'ouverture de sa carte et annulé quand elle se replie ou disparaît. Les cartes
proposent une copie du lien, et chaque rubrique garde un accès à sa page complète sur GitHub.

**Actions sur les issues et les PR, le 2026-12-02.** Les cartes acceptent un commentaire Markdown,
y compris sur une issue fermée ou une PR fusionnée. L’envoi conserve le brouillon en cas d’erreur.
Le détail d’une PR ouverte propose la fusion ou la fusion avec compactage selon les réglages
connus du dépôt. La confirmation désigne la PR et la branche cible. WorkLogs envoie à GitHub
le SHA du dernier commit consulté. Si la branche source a avancé, GitHub refuse la fusion et
WorkLogs demande une actualisation suivie d’une nouvelle confirmation. Les écritures passent
par le même compte GitHub CLI et vérifient que le projet est toujours relié au dépôt affiché.

**Pourquoi.** Le lecteur de liens (§89) passe déjà par GitHub CLI sur ce poste ; le dépôt reste
ainsi privé sans nouvelle identification. Le lien se range sur le projet, comme les dossiers
partagés. Le normaliseur `api/src/github-repo.js` est un module pur, partagé avec la PWA.

**Limites.** Sans compte choisi, `gh` lit avec le compte **actif** de GitHub CLI. Un compte sans
accès au dépôt reçoit un 404 de GitHub, affiché « inaccessible au compte connecté dans GitHub CLI » ;
le panneau « Compte GitHub » s'ouvre alors. Jusqu'au 2026-11-26, le code de sortie numérique de `gh` faisait planter ce tri : seul
le message générique « impossible de lire ce contenu » apparaissait. Les lectures restent bornées
à 30 éléments par rubrique, avec sortie et délai limités. Pas de
GitHub dans la PWA : `localApi.githubList` renvoie `GITHUB_UNAVAILABLE`, ni interrupteur ni colonne.
Toutes les colonnes ouvertes ensemble (Journal, écriture, GitHub, Procédures) tiennent dès
1024 px, au prix d'une colonne Journal étroite ; c'est pourquoi GitHub reste masqué par défaut.
Le dépôt relié voyage avec les exports, la boîte mobile et la synchro Drive ; un ancien export ou
un ancien client ne l'efface pas.

**Validation.** `api/test/github-repo.test.js`, `github-links.test.js`, `github-routes.test.js`, `github-account.test.js`,
`projects.test.js`, `outbox.test.js`, `backup.test.js` ; `web/src/components/ProjectGithub.test.tsx`
(colonne sans fenêtre, annulation, ＋ Tâche, Ouvrir la tâche) ; `App.test.tsx` (interrupteur,
suivi du projet, tâche créée depuis une PR) ; `App.local.test.tsx` (rien dans la PWA) ;
`e2e/procedure-layout.spec.ts` (cinq colonnes à 1440 et 1024 px) ; `desktop/e2e/desktop.spec.ts`
(vue Google native à côté de la colonne). `ProjectBar.test.tsx`, qui ne testait que le bouton
retiré, est supprimé.

## 102. Journal et Tâches dans une seule colonne, une bascule « Notes | Tâches » — 2026-11-26

**Demande de Timo.** « Le panneau journal et tâches fait doublon […] mutualise la colonne
(panneau) tâches et journal (juste journal) pour gagner de l'espace. » Choix proposé entre
listes empilées et bascule : **bascule**, retenue par Timo. Depuis §79 et §83, chaque tâche
a sa note principale : toute tâche ouverte apparaissait deux fois, en ligne du journal et en
carte du tableau, et la colonne Tâches prenait sa propre largeur.

**Décision.**
- **Une colonne à gauche, « Journal »**, avec en tête une bascule « Notes | Tâches N » (N : tâches
  ouvertes du filtre), retenue (`worklogs-side-view`). Les deux listes restent montées, la
  classe `shows-tasks` choisit la visible ; le tableau garde son id `workspace-tasks`. La
  colonne de droite, sa poignée, sa largeur (Paramètres › Affichage) et l'interrupteur
  « Tâches » de l'en-tête disparaissent : l'écriture récupère la place.
- **Largeur.** La colonne passe à 320 px par défaut. Au premier lancement, elle reprend la plus
  large des deux anciennes colonnes (`worklogs-col-right`, oubliée ensuite) : à 290 px, les
  cartes de tâche se serrent trop.
- **La liste suit la note ouverte** : ouvrir une note de tâche, d'où que ce soit (carte, vue
  d'ensemble, assistant, colonne GitHub), met la colonne sur Tâches, où sa carte est surlignée.
  Les compteurs « en cours » / « en retard » de l'en-tête, une carte révélée (tâche sans note),
  une tâche créée par l'assistant et « ＋ Tâche » de la colonne GitHub montrent aussi la liste
  Tâches ; les compteurs, la carte révélée et « ＋ Tâche » rouvrent la colonne si elle était repliée.
- **Plus de doublon.** La liste Notes ne montre plus les notes des tâches ouvertes
  (`entries[].task`, non archivées) : leur place est leur carte, surlignée quand la note est
  ouverte au centre (`is-selected`, `aria-current`). Terminée, la note est archivée (§84) et
  reste dans les Archives des notes. « Suivre comme tâche » fait passer la note sur le tableau ;
  « Retirer le suivi de tâche » la rend aux notes. `/api/state` ne change pas : seul
  `journalEntries` filtre (`App.tsx`).
- **Fusion.** Fondre des notes libres dans une note de tâche passait par les cases du journal ;
  note de tâche ouverte et notes cochées, la barre propose « ✨ Fusionner dans « titre » », qui
  garde le suivi. Une note cochée puis suivie comme tâche quitte la sélection.
- **Document Google (§62 révisé).** Les tâches ne prennent plus de largeur au document : le
  bouton « Afficher les tâches » et la mise en page `with-tasks` disparaissent.
- **Téléphone (§53 révisé).** La barre du bas passe à trois destinations : Journal (avec sa
  bascule), Écriture, Procédures.

**Pourquoi la bascule.** Timo l'a choisie contre les listes empilées : chaque liste garde toute
la hauteur. C'est un onglet, ce que §1 écartait ; la demande de Timo vaut accord pour celui-ci
seulement. Écartés : un badge « tâche » sur la ligne du journal (le doublon restait), les notes
de tâche seulement dans le journal (on perdait les commandes des cartes).

**Ce que ça coûte.** Notes et tâches ne se voient plus en même temps. Une recherche ne montre
une note de tâche ouverte que par sa carte. Le compteur « entrée(s) cette semaine » de l'en-tête
compte encore les notes de tâche. Sans entrée choisie (premier lancement, entrée supprimée),
l'ouverture automatique prend la note libre la plus récente ; une note de tâche ne vient qu'à
défaut, et la colonne passe alors sur Tâches.
Une mise en page « Écriture + Tâches » enregistrée avant (journal replié) revient sans tâches :
rouvrir le Journal suffit. Sur tablette, en mode document, la carte du journal est bornée à 320 px
et sa liste défile dedans.

**Quand la rouvrir.** Si Timo bascule sans cesse entre les deux listes : la réponse serait alors
les listes empilées, la deuxième option proposée.

**Validation.** `App.test.tsx` (bascule retenue, colonne unique, reprise de largeur, téléphone à
trois zones, document Google), `App.tasks.test.tsx` (compteurs, vue d'ensemble, création rapide),
`App.writing.test.tsx` (suivre puis retirer le suivi), `App.ai.test.tsx` (« Fusionner dans »),
`App.local.test.tsx` (même règle hors ligne) ; specs e2e adaptées ; `desktop/e2e/desktop.spec.ts`
(vue Google native quand le Journal se replie).

## 103. Suggestions d’accueil tirées sur l’appareil, GPT-OSS 20B à la place de Llama — 2026-11-30

La v0.97.0 demandait à l’IA quatre suggestions à chaque fil vide. Timo : « ça n’actualise jamais,
les questions sont toujours les mêmes », et le texte « Actualisation des suggestions… » sans
animation est laid. Le réseau répondait (1 s, Gemini Flash-Lite), mais chaque échec (tiers de fond
épuisé par le suivi, délai de 8 s, cooldown du Worker) retombait en silence sur les quatre exemples
codés en dur. Et le modèle ne recevait que deux booléens : il ne pouvait rien dire qu’une liste
locale ne dise, et inventait parfois des sujets (« la réunion de cadrage »).

- **Choix.** `chatStarters` tire les demandes sur l’appareil : jusqu’à deux sur la note ouverte,
  le projet affiché ou une tâche ouverte réelle (en retard, en cours, prioritaire), complétées par
  douze génériques ; le tirage précédent passe en dernier. Bouton « Autres idées ». Zéro requête,
  zéro jeton, rien envoyé ; le quota de fond reste au suivi automatique.
- **Écarté.** Garder l’IA avec un lot mis en cache (encore une requête, toujours sans données
  utiles) ; envoyer les titres des tâches au modèle (plus de jetons, plus de données sorties).
- **Worker.** Groq a retiré `llama-3.3-70b-versatile` le 2026-08-16 (404 en continu) : remplacé par
  `openai/gpt-oss-20b`, quota distinct de GPT-OSS 120B. GPT-OSS refuse `reasoning_effort: minimal`
  (400 constaté le 2026-11-30) : le Worker le traduit en `low` pour Groq, Gemini le garde.
- **NVIDIA branché, avec l’accord de Timo (« oui branche NVIDIA »).** Cerebras et Mistral direct
  restent écartés (§100) ; GitHub Models a un statut incertain (retrait annoncé par une source).
  NVIDIA (`integrate.api.nvidia.com`, compatible OpenAI) donne une clé gratuite sans carte, ~40
  requêtes/min, sans plafond quotidien publié : il passe après les deux GPT-OSS de Groq et avant
  Gemini, pour prendre le relais quand Groq a épuisé ses 200 000 jetons du jour. Modèle :
  `mistralai/mistral-large-4-1t-a52b`, pris dans la liste publique `/v1/models` du 2026-11-30
  (aucun GPT-OSS chez NVIDIA ce jour-là), natif en français ; sans `reasoning_effort`, comme
  Mistral ailleurs. Le mode JSON (`json_object`) est documenté pour NIM, pas vérifié sur l’offre
  hébergée : un refus 400 se lirait « demande refusée par NVIDIA » dans **Modèles et quotas**.
- **Données.** Les conditions d’essai de NVIDIA réservent les demandes à la fourniture du service,
  mais leur §3.3 permet de collecter des données pour améliorer ses produits ; la politique de
  confidentialité le dit, comme pour Gemini. Usage prévu pour l’évaluation : si NVIDIA ferme
  l’offre, le Worker saute le modèle (404 ou clé refusée) sans rien casser.
- **À faire par Timo.** Créer le compte sur build.nvidia.com et poser `NVIDIA_API_KEY`
  (`07-RELEASES.md`). Sans cette clé, rien ne change.

> **Le jour même : NVIDIA retiré.** Le compte NVIDIA exige un numéro de téléphone, et Timo n’en
> veut pas. Code, politique de confidentialité, réglages, README et guides reviennent à la chaîne
> Groq (GPT-OSS 120B puis 20B), Gemini, Gemma 4. Pour un prochain essai : chercher un fournisseur
> gratuit **sans carte ni téléphone** (Groq et Google AI Studio n’en demandent pas).

**Validation.** `ai-chat.test.ts` (tirage local, contexte réel, pas de répétition),
`AiChat.test.tsx` (clic, « Autres idées », nouveau fil, « Régénérer »), `e2e/ai-chat.spec.ts`
(aucune requête avant le clic), `oauth-proxy/worker.test.mjs` (GPT-OSS 20B en relais, « minimal »
→ « low » pour Groq).

## 104. Réponses de l’assistant et choix du service IA — 2026-12-01

Un résumé de la note ouverte ou d’un document cité par son titre exact peut lire le texte
local dès le premier appel. Les questions directes sur les tâches en retard ou en cours
reçoivent une sélection issue du journal et le nombre total. Ces consultations ont un prompt
plus court et un maximum de 1 536 jetons en sortie. Le fil s’appuie sur les derniers échanges
et l’objectif initial. Les suites proposées sont propres au sujet. Les changements de données
passent toujours par la confirmation et les mêmes validations. Une recherche supplémentaire
sans résultat nouveau ne déclenche pas d’appel au modèle.

Les demandes de mise en œuvre, même sous la forme d’un intitulé, donnent lieu à un résultat
visé, une première action, des étapes et des vérifications. Les consignes communes s’appliquent
aux brouillons, aux notes à compléter, aux procédures et aux conseils sur les tâches selon
leur format. Les étapes d’une tâche suggérée sont relues puis conservées dans sa note en cases
à cocher. Pour une demande logicielle, l’assistant prépare en plus un prompt autonome, qu’il
peut ancrer dans les libellés lisibles d’une capture. WorkLogs affiche ce texte à part pour
la copie et transmet un extrait borné du dernier prompt dans l’historique de la relance.

Le choix du service est visible dans Assistance IA, accessible depuis l’assistant par
« Réglages IA ». Le Worker WorkLogs reste sélectionné par défaut et conserve les quotas
partagés. Une clé personnelle Groq appelle directement le fournisseur sur son propre quota
Free. La clé Gemini personnelle conserve le consentement avant envoi. Le changement de
service efface la clé active pour éviter de l’envoyer au mauvais fournisseur.

L’utilisateur peut choisir explicitement le modèle texte intégré au navigateur. Il utilise
les ressources de l’appareil, sans quota WorkLogs en ligne ni relais cloud pour les pièces ;
le téléchargement reste déclenché par l’utilisateur. **Ollama est écarté** : Timo ne
l’installera pas, et WorkLogs ne demande aucun serveur d’inférence local. Un endpoint local
compatible OpenAI reste configurable à la main dans les réglages avancés.

Les clés personnelles gratuites gardent un plafond local de 1 000 requêtes par jour, aligné
sur les paliers gratuits de Groq et de Gemini, au lieu de 50 pour les autres services.
Gemini Flash reste proposé à côté des Flash-Lite : meilleur en conversation, avec le quota
gratuit plus resserré de Google.

Le Worker ajoute Qwen 3.8 27B après les deux GPT-OSS pour le texte. Les demandes avec
jusqu’à trois images l’essaient directement. Le passage au modèle suivant est borné même
si le premier a déjà envoyé ses en-têtes et tarde à finir. Les limites Groq connues sont lues
dans les réponses et les refus. [Quotas Groq](https://console.groq.com/docs/rate-limits).

## 105. Streaming SSE, JSON par fournisseur et pièces jointes allégées — 2026-12-01

**Le flux ne concerne que l’assistant.** Les gestes courts (suggestion, relecture, résumé)
gardent une réponse complète : leur résultat n’a pas besoin d’un aperçu, et un flux
compliquerait leur repli. L’assistant demande `stream: true` ; chaque fournisseur direct est lu
en SSE par `web/src/ai-stream.ts`, le Worker recopie le flux Groq/Gemini et Gemma répond en un
seul événement suivi de `[DONE]`. Si un fournisseur ignore `stream` et rend du JSON, le même
chemin le lit sans changer le contrat.

**Reprise après interruption du flux.** Une erreur avant les en-têtes laisse la chaîne
habituelle essayer le modèle suivant. Si le flux se coupe après le début de la réponse,
l’assistant compte cet appel, efface l’aperçu et relance une fois auprès du même service en
demandant une réponse complète. Le repli local prend le relais si la relance échoue. Les
propositions reçues attendent toujours le clic **Appliquer**.
Un `[DONE]` reçu arrête la lecture sans attendre la fermeture de la
connexion, dans l’app comme dans le Worker ; côté Worker, une connexion qui se ferme sans
`finish_reason` ni `[DONE]` devient une erreur SSE plutôt qu’un `[DONE]` ajouté, qui ferait
passer une coupure pour une réponse complète. Le budget du Worker (38 s) reste sous les 45 s
de l’app. L’aperçu ne rend que la valeur de `reply` extraite au fil de l’eau, jamais la
structure JSON ni les champs d’action ; il disparaît à la réponse complète, n’est jamais
enregistré dans l’historique, et l’écran n’est réécrit qu’une fois par 100 ms.

**Un `stream` refusé ne se redemande pas.** Un 400/422 sur le paramètre `stream` (hors clé
refusée, traitée avant) fait repartir la même demande une seule fois sans flux : le texte part
entier, sans aperçu, plutôt que pas du tout. Le fournisseur et le modèle refusants sont retenus
(`streamRefused`, effacé avec `resetAiFallbackMemory`), comme `reasoning_effort` : les appels
suivants ne paient plus une requête condamnée.

**Consignes JSON par fournisseur, réparation unique.** `providerJsonSuffix()` ajoute une ligne
courte au prompt JSON : Qwen ne doit pas montrer sa réflexion, Gemini éviter les blocs de code,
Groq et OpenRouter le texte autour. Gemini natif reçoit en plus `responseMimeType:
application/json`. Si un objet a commencé mais n’est pas du JSON valide, un seul appel de
réparation (sans flux, budget minimal) tente de le terminer ; s’il échoue, le message d’origine
reste. Un objet JSON valide sans clé du protocole reste une réponse en prose : le réparer
changerait son sens.

**Pièces jointes.** Les images sont réduites localement à 1 024 px de côté et réencodées en
WebP qualité 0,8 au-delà de 400 Kio ou de 1 024 px ; si le navigateur n’a ni décodeur ni canvas,
l’original part inchangé. Un message transmet au plus 2 images et 1 PDF binaire, les suivants
restant joints mais marqués « non lu » avec une note. Sans clé, le PDF continue d’être converti
en extrait texte par le Worker : c’est le chemin le moins coûteux. Aucune dépendance, aucun
nouveau destinataire : la compression est sur l’appareil, le flux va au même fournisseur.

L’assistant peut proposer des tâches et des notes à partir des informations visibles dans
les images. Les propositions reprennent par défaut les images lues dans le message en cours.
Le modèle peut citer une image précédente par son numéro de partie, que WorkLogs vérifie.
La conversation conserve le fichier d’origine et compresse une copie pour l’IA. **Appliquer**
copie le fichier source dans les pièces jointes de la note créée ou de la note principale de
la tâche. En cas d’échec de l’envoi, la proposition garde l’identifiant de l’entrée créée
pour terminer les pièces jointes au nouvel essai. Les images des anciens messages déjà
réduites restent disponibles dans leur format enregistré.

**Validation.** `ai-stream.test.ts` (découpage, erreurs, flux coupé), `ai-suggest.test.ts`
(requête `stream`, aperçu, repli JSON, refus du flux, suffixes), `ai-chat.test.ts` (aperçu, réparation unique,
plafonds), `AiChat.test.tsx` (bulle live remplacée), `image-compress.test.ts`,
`oauth-proxy/worker.test.mjs` (flux Groq, repli Gemma, validation de `stream`).

### Propositions de tâches et démarrage du flux — 2026-12-02

**Proposer des tâches** envoie, au clic, un catalogue borné de titres et de statuts au
service IA choisi. Le projet filtré suffit. Sur « Tout », la génération couvre jusqu’à
six projets récents. Le modèle propose jusqu’à quatre tâches. WorkLogs vérifie le projet
et les titres, y compris les propositions de la même conversation, puis présente les
brouillons à appliquer. Les demandes rapides issues du tirage local (§103) restent
disponibles à côté.

Le Worker choisit GPT-OSS 20B pour les réponses texte courtes à faible effort et GPT-OSS
120B pour le parcours complet. Avant d’accepter un flux, il attend du contenu exploitable.
Un échec de démarrage passe au modèle suivant dans un budget de 20 s sur les 38 s du
Worker. Les tentatives qui échouent sont consignées dans **Modèles et quotas**. Une
réponse commencée garde sa source. Un échec HTTP temporaire avant le flux peut être
rejoué une fois par l’assistant dans son délai initial, avec `Retry-After` lorsque le
délai annoncé permet de réessayer aussitôt. Le client garde le motif retourné par le
Worker et présente les résultats locaux avec **Réessayer la demande**.

La phase de rédaction reste visible pendant le flux. Le Markdown de l’aperçu suit la même
mise en forme que la réponse finale, et le défilement suit la rédaction si le lecteur est
resté en bas du fil.

## 105. Épingler les notes et remonter les épinglées — 2026-12-02

L'épingle existait pour les tâches ; les notes n'avaient aucun équivalent. Une note peut
désormais être épinglée depuis sa ligne du journal ou la barre de l'entrée. Les épinglées
quittent les groupes de dates et forment une section « Épinglées » en tête de la colonne,
avec le marque-page ambré déjà utilisé pour les tâches. Sur la PWA, le champ voyage dans
IndexedDB comme les autres colonnes, et les anciennes sauvegardes le restaurent à 0.

L'ordre de la liste de « Tout » change : les tâches épinglées passent devant les tâches en
cours, les retards et la priorité. Dans les colonnes d'un projet, l'épingle remonte aussi la
carte en tête de sa colonne sans changer sa position de glisser-déposer. La décision §75
est révisée sur ce seul point, à la demande d'usage : une épingle doit se voir et se
retrouver en haut, sinon elle ne sert à rien.

Validation : `entries.test.js` (état trié, champ conservé), `backup.test.js` et
`backup-format.test.js` (export, ancien export, valeur invalide), `localApi.test.ts` (miroir
PWA), `lib.test.ts` (ordre des tâches), `App.writing.test.tsx` (épingler, section, éditeur,
relâcher).

## 106. Compléter lit les documents fournis et les images jointes de la note — 2026-12-10

**La demande.** Une tâche déjà créée (« Modifier la page devis : séparer les devis et
alléger le collapse ») complétée depuis le menu IA ne changeait pas : la note ne reprenait
ni le contexte de la tâche, ni ses captures, et ne proposait ni les étapes à réaliser ni un
prompt transmissible à un agent de code. L'objectif est que l'IA lise le contexte de la
tâche et les données déjà transmises — documents liés, images jointes — pour proposer les
étapes exactes, voire un prompt prêt à copier.

**Révision de §42, sur ce seul point.** Jusqu'ici, le titre et le texte de la note étaient
les seules sources de faits de « Compléter » (§42) : les documents de contexte n'éclairaient
que le vocabulaire et les pièces jointes ne partaient que par leur nom. Désormais, pour
toute note complétée :

- les **documents fournis en contexte** (ceux que `loadAiContext` sélectionne pour le
  projet, documents liés à la tâche en tête, décochables dans « Contexte utilisé par
  l'IA ») sont des sources de faits comme les images transmises. La note ouverte reste la
  source principale et prime en cas de contradiction : l'écart est présenté comme un point
  à vérifier. Le profil et les repères du projet restent du seul vocabulaire ; les tâches
  voisines et le vocabulaire global restent exclus (`noteCompletionContext` inchangé), de
  sorte qu'une complétion de note n'importe toujours pas les autres travaux du projet ;
- jusqu'à **deux images jointes** de l'entrée sont transmises, préparées comme celles de
  l'assistant (§105 : reconnues par leurs octets, réduites à 1 024 px), seulement si le
  modèle choisi lit le binaire (`aiSupportsMedia` : gratuit intégré, clé fournisseur ou
  endpoint local ; ni navigateur ni Groq texte). Sinon, seuls les noms partent, comme
  avant, et la consigne ne promet aucune lecture d'image. Une pièce illisible est sautée
  sans arrêter la complétion ;
- quand la note **prépare un travail** — a fortiori la note principale d'une tâche, nommée
  avec son statut dans la demande — la proposition déduit le résultat attendu,
  donne les **étapes exactes** en cases « - [ ] » (dans la liste déjà écrite, sans jamais
  répéter une étape présente), une vérification observable si elle découle des éléments,
  et, pour une modification de logiciel ou d'écran, un bloc « ## Prompt pour agent de code »
  autonome de moins de 4 000 caractères : repères vérifiés (libellés des captures cités par
  leur nom), périmètre, marche, critères, demande de repérer le code dans le dépôt, sans
  inventer route, pile ni seuil. Une note qui raconte un fait passé reste un récit ;
- tout le reste de §42 tient : tout le texte déjà écrit est gardé, une action prévue reste
  à faire, « à préciser » plutôt qu'inventé, proposition relue avant application (§17),
  affinement inchangé, pas de bouton, mode, route, migration ni dépendance ajoutés. Le
  contenu d'un document Google ne transite toujours pas ; les autres pièces jointes que
  des images restent annoncées par leur nom.

**Validation.** `ai-suggest.test.ts` (consigne révisée, section de tâche et d'images,
transmission au modèle qui lit les images, simple nom chez Groq texte),
`App.writing.test.tsx` (note de tâche : capture jointe et document lié dans la demande,
étapes et prompt appliqués après relecture), `ai-efficiency.test.ts`. Le service IA est
simulé : la qualité réelle se juge avec la recette §14 de `04-RECETTES.md`.

## 107. Lire un diagramme draw.io dans WorkLogs — 2026-12-14

Le lecteur `DrawioView` reçoit les mêmes octets que le téléchargement. `FileViewer`
utilise `readAttachmentBlob` pour retrouver une pièce jointe locale ou la récupérer
depuis Drive. `SharedFileEditor` utilise la version chargée du partage sans prendre
de verrou d’écriture. Le nom du fichier ouvre l’aperçu à la demande. Le dialogue
reste accessible quand la fenêtre passe en disposition téléphone.

- Le [format draw.io](https://www.drawio.com/docs/reference/file-format/) permet des
  pages XML ou compressées. `drawio.ts` décompresse seulement la page demandée avec
  la lecture bornée de `zip.ts`. Un fichier de plus de 16 Mo, une page décompressée
  au-delà de 16 Mo, plus de 256 pages ou plus de 10 000 cellules par page dépassent
  les limites de l’aperçu.
- React dessine un SVG à partir des coordonnées, des formes usuelles et des
  liaisons. Chaque libellé est rendu en texte simple. Seules les images matricielles
  intégrées sont affichées. Les liens, les ressources externes et les scripts du
  fichier restent inactifs. La présentation de formes spécialisées et le routage
  des connecteurs sont approximatifs. L’original reste téléchargeable.
- Les tests couvrent les coordonnées relatives, les pages compressées, la lecture
  partielle d’un document abîmé, les styles et images externes, les limites de
  décompression, les gestes sur ordinateur et téléphone et l’intégrité du fichier.

## 108. Modifier un diagramme draw.io dans WorkLogs — 2026-12-15

Le lecteur de §107 devient un éditeur simple (`DrawioFileEditor`, même contrat
`FileEditorHandle` que les tableurs) : glisser une forme la déplace, les flèches du clavier
aussi (Maj pour un pas fin), et le panneau de la sélection règle texte, position, taille,
forme usuelle et couleurs, ajoute une liaison vers une autre forme ou supprime l’élément
(confirmation comprise, contenu et liaisons liés). **Annuler** / **Rétablir** gardent
cinquante états du document.

- L’édition travaille sur le XML d’origine (`drawio-edit.ts`), pas sur le modèle simplifié
  du lecteur : géométrie, `value` et jetons de style sont réécrits sur les cellules
  touchées, puis la page est relue par le lecteur de §107 — coordonnées relatives et
  groupes restent donc justes. Une page jamais touchée ressort octet pour octet,
  compressée comprise ; une page compressée modifiée repart en XML non compressé dans son
  `<diagram>`. Les cellules masquées ou hors dessin sont préservées, non éditables.
- Pièce jointe : **Enregistrer une copie modifiée** (ou `Ctrl+S`) joint « nom - modifié.drawio »
  à l’entrée, l’original intact, comme les classeurs. Dossier partagé : le brouillon garde le
  fichier entier édité sur cet ordinateur (plafond du brouillon partagé inchangé), l’envoi
  explicite écrit la nouvelle version ; pas de fusion automatique en conflit, comme pour Word.
  Les formes hors des choix proposés gardent la leur (« Forme d’origine ») tant qu’on ne
  choisit pas autre chose ; une image intégrée ne se déplace et ne se renomme que.
- Hors périmètre, à dessein : pas d’éditeur draw.io complet ni de service en ligne — aucune
  donnée ne quitte l’appareil, pas de dépendance nouvelle, pas de mode ni d’onglet ajoutés.
  Le routage des nouvelles liaisons est orthogonal simple ; les points de passage d’une
  liaison existante sont conservés.
- Tests : `drawio-edit.test.ts` (aller-retour, pages compressées intactes ou réécrites,
  enfant relatif, libellé d’enfant de liaison, ajout/suppression), `DrawioFileEditor.test.tsx`
  (sélection, texte et couleurs, clavier, glisser, ajout et liaison, annuler/rétablir,
  suppression, lecture seule), `e2e/drawio.spec.ts` (copie modifiée d’une pièce jointe avec
  original téléchargé intact, modification et envoi sur le partage).

## 109. Flèches draw.io réglables : sens, pointes, trajet — 2026-12-15

Retour d’usage de §108 : « je n’arrive pas à flécher correctement mon schéma ». Le panneau
d’une liaison gagne trois réglages, tous écrits dans les jetons et la géométrie du fichier
(`drawio-edit.ts`), donc relus tels quels par draw.io :

- **Inverser le sens** échange `source`/`target`, les ancres `exit*`/`entry*` (Dx, Dy
  compris), les points `sourcePoint`/`targetPoint` et l’ordre des points de passage. Les
  jetons `startArrow`/`endArrow` restent en place : la pointe qui était en fin vise alors
  l’autre forme.
- **Pointe au départ / à l’arrivée** écrivent `startArrow`/`endArrow` séparément
  (`none`, `classic`, `block`, `open`, `diamond`, `oval`, valeur d’origine inconnue
  conservée en lecture seule). La double flèche est deux réglages ; le défaut du lecteur
  (départ `none`, arrivée `classic`) reste celui d’une liaison sans jeton.
- **Points de passage** : « Ajouter un point » insère le milieu du plus long segment du
  trajet affiché (réglages de répartition compris), les cercles se glissent comme les
  formes, « Retirer le point » ôte le cercle sélectionné, « Trajet automatique » vide le
  tableau de points.

Le routage automatique sans point imposé (`drawio-path.ts`) essaie plusieurs coudes —
historique d’abord, fractions, puis pourtours — et retient le moins long qui ne traverse
aucune autre forme (pénalité par traversée, extrémités sur le contour ou sur les ancres
imposées). Les **liaisons parallèles** entre les mêmes formes sont décalées (perpendiculairement
en aperçu ; voie écrite en point de passage quand l’éditeur les crée), et les liaisons d’une
même forme vers le même côté se **répartissent le long de la face** en aperçu, avec ancre
écrite à la création quand la forme a déjà des liaisons. Les points imposés du fichier et les
liaisons sans extrémité gardent leur trajet d’origine.

- Tests : `drawio-path.test.ts` (contournement d’une forme médiane, décalages parallèles,
  répartition en éventail, cas historiques inchangés), `drawio-edit.test.ts` (inversion,
  pointes, points écrits/retirés, voie parallèle et ancre d’éventail à la création),
  `DrawioFileEditor.test.tsx` (retournement et pointes au panneau, ajout/glisser/retrait de
  point), `e2e/drawio.spec.ts` (mêmes gestes sur le fichier enregistré en copie).

## 110. « Modèle IA surchargé » à tort sur les délais — 2026-12-15

Retour d’usage : l’assistant affiche « Modèle IA surchargé chez le fournisseur » alors qu’un
réessai manuel passe (service Gemini personnel, `gemini-3.5-flash-lite`). Diagnostic : le
service gratuit WorkLogs ne produit jamais ce texte (son chemin dit « momentanément
indisponible ») ; côté Gemini, deux causes se confondaient sous le même message — une vraie
pointe 503 de Google, et un délai dépassé (notre tranche d’essai interrompait une génération
qui traînait, ou un 503 du modèle choisi suivi d’un 404 du seul secours `gemini-flash-latest`,
absent pour certaines clés).

- Un délai dépassé se nomme désormais « Le modèle IA n’a pas répondu à temps… », sans être
  compté « saturé » dans la chaîne : s’il est le dernier échec, c’est lui qui s’affiche. Les
  vrais 5xx gardent « surchargé ». Le chemin anonyme gardait déjà son texte propre.
- La chaîne de secours Gemini gagne `gemini-3.1-flash-lite` (déjà proposé au choix dans les
  réglages) avant l’alias `gemini-flash-latest` : absent pour une clé, il est sauté comme
  les autres 404 sans masquer la panne du modèle choisi ; en suivi automatique elle reste
  limitée à deux modèles.
- Le dernier essai d’une chaîne saturée honore le `Retry-After` d’un 503, plafonné à 5 s,
  au lieu de retenter après une seconde fixe au milieu de la pointe.
- Tests : `ai-suggest.test.ts` (chaîne à trois modèles et comptes d’appels associés, délai
  dépassé nommé sans « surchargé », attente `Retry-After` mesurée sur le dernier essai).

## 111. Assistant : texte simple par défaut, narration d’agent — 2026-12-15

Retour d’usage : les réponses sont trop longues et mises en forme (étapes numérotées, plans,
vérifications) même pour une question simple, et le retour pendant le calcul ressemble à un
libellé d’outil plutôt qu’à un agent. La consigne de réponse (`REPLY_PROMPT`) change sans
toucher au protocole ni aux actions, toujours proposées une à une :

- Réponse en texte simple par défaut : paragraphes courts, sans titres Markdown ni tableaux,
  sans gras systématique ; la longueur suit la demande (une question simple, une réponse
  simple) ; une liste sert à énumérer ou à ordonner des étapes successives seulement.
- La démarche n’est plus déroulée d’office (l’ancienne consigne commune poussait « par quoi
  commencer, ordonner, vérifier » partout dans le chat) : quand une suite compte, le prochain
  geste concret et sa vérification, en une phrase chacun. Les empêchements d’une création
  (cases, formats de liste) restent dans la consigne d’action, inchangés.
- Le feedback devient une narration à la première personne calée sur les vrais sous-étapes :
  « Je lis… », « Je cherche « … »… », « J’analyse… », « Je lie/Je lis le fichier partagé… »,
  et « Je prépare ta réponse… » avant chaque appel au modèle (ainsi que « Je corrige la forme
  de la réponse… » lors de la réparation JSON). L’aperçu du texte en cours, quand le
  fournisseur diffuse le flux, reste le retour principal pendant la génération.
- Tests : `ai-chat.test.ts` (consigne simplifiée, séquence d’activité renommée et complétée),
  `e2e/ai-chat.spec.ts` (séquence affichée dans « Étapes de l’assistant »).

## 112. Flèche draw.io : couleur réglable et branche depuis le carrefour — 2026-12-15

Retours d’usage : une flèche créée est bleue sans moyen de la recolorer (§108 écrivait
`#6C8EBF`), et ajouter une branche à une flèche qui se divise déjà en deux est impossible
ou compliqué.

- La couleur du trait d’une liaison se règle dans son panneau (« Couleur de la flèche »,
  jeton `strokeColor`) comme le fond et la bordure des formes. Les nouvelles liaisons
  partent d’un gris neutre (`#4B5563`) ; le liseré bleu épais reste le surlignage de
  sélection, pas la couleur du trait.
- Depuis le panneau d’une flèche existante, « Origine de la branche » (Départ ou Arrivée —
  le carrefour quand la flèche y arrive puis se divise) et « Forme de branchement » créent
  une flèche de ce point vers la forme choisie, avec les mêmes ancres réparties et voies
  parallèles que « Relier à » (§109) : pas besoin de retrouver le carrefour au milieu du
  schéma. La forme de départ garde son panneau « Relier à » pour le même geste.
- Un carrefour minuscule ou sans forme rendue (ellipse de quelques pixels, forme `text`)
  reçoit en édition un point visible et une zone de clic élargie ; il reste sélectionnable
  et déplaçable comme toute forme.
- Tests : `drawio-edit.test.ts` (couleur écrite dans le fichier), `DrawioFileEditor.test.tsx`
  (couleur au panneau, branche depuis l’arrivée, jonction minuscule sélectionnable),
  `e2e/drawio.spec.ts` (branche enregistrée dans la copie, défaut neutre des nouvelles
  flèches).

## 113. Résumé du contexte par projet

Le texte fourni par l’utilisateur ou ses agents appartient au projet. La colonne
`projects.context_summary` et la même propriété en PWA acceptent le texte sans limite
de taille (un long `AGENTS.md` importé en entier, révisé le 2026-12-18 après un refus
à 56 106 caractères),
avec effacement explicite par `null`. Un ancien client qui omet ce champ lors d’une
fusion conserve la valeur connue. Les consignes IA enregistrées sur l’appareil restent
locales. Aucune migration implicite de ces données privées vers Drive.

L’activité est recalculée à la lecture à partir de l’état du projet, dans les limites
du journal chargé. Elle retient cinq tâches ouvertes, deux terminées et cinq notes ou
procédures au plus. Une note de tâche ne compte qu’une fois. Les extraits se limitent
aux premières lignes disponibles dans le journal, hors documents Google et archives.
Cette projection évite une nouvelle écriture à chaque modification, un conflit de
synchronisation ou une génération IA payante. Les choix durables restent à consigner
dans le texte manuel.

Les demandes qui passent par le contexte du projet — assistant sur le projet affiché
ou nommé, gestes IA d’une note ou d’une tâche, idées de tâches — reçoivent l’activité
recalculée à chaque envoi, qu’un texte manuel soit renseigné ou non : créer une tâche
ou une note suffit à la faire entrer dans le contexte de la demande suivante. Le texte
manuel, lui, ne part que lorsqu’il existe ; ses passages utiles sont retrouvés dans les
longs fichiers. Les identifiants de sources servent à filtrer les exclusions avant
l’envoi. Une action limitée à des sources précises — mise en page, fusions,
planification, suivis automatiques — conserve ce périmètre et ne reçoit que le texte
manuel du projet, jamais l’activité élargie. Le résumé ne constitue jamais une preuve
d’exécution. Il ne fait pas partie de la clé de fraîcheur des suivis individuels, pour
éviter de les relancer tous à chaque saisie.

## 114. Dépôt GitHub relié dans le contexte IA

Le dépôt relié au projet (`projects.github_repo`, §101) sert aussi le contexte IA,
sans nouveau destinataire ni nouvelle dépendance : les lectures passent par `gh` sur
l’ordinateur de l’utilisateur, comme les rubriques GitHub, et restent réservées au
poste local (`localOnly`). La PWA continue d’afficher « GitHub non disponible »
(`GITHUB_UNAVAILABLE`) ; ses demandes IA partent simplement sans ces éléments.

**Révision du 29 décembre 2026.** L’aperçu rassemble description, noms à la racine,
branches distantes et README. Il accompagne les gestes IA du projet et les idées de tâches.
L’application garde cinq minutes les aperçus complets, par projet et dépôt. Les lectures
incomplètes restent signalées à l’assistant. Le résumé du projet et son import Markdown
local restent sans coupe (§113).

Pour les projets visés, hors consultation ciblée d’une note ou d’un état de tâches,
l’assistant lit les fichiers et dossiers nommés sur la branche par défaut et parcourt les
pages des rubriques demandées. « Les 20 derniers commits » arrête la lecture au nombre
demandé. La colonne GitHub garde son affichage habituel. Les chemins de fichier et les
références d’une comparaison sont retirés avant la détection des rubriques.

Un diff de PR, de commit ou de comparaison de branches se lit sur demande via le
format unifié de GitHub. Les liens joints passent par le même lecteur local. Le texte
GitHub est une source de données, jamais une consigne. Aucune action GitHub n’est
exposée au modèle. Une erreur de lecture est signalée et l’arrêt de la demande interrompt
les appels.

Les plafonds d’extrait et de nombre d’éléments sont retirés. Chaque commande `gh` garde
une protection de 16 Mio et un délai de 10 secondes. Le service IA WorkLogs accepte
128 000 caractères par requête. Si la demande de l’assistant dépasse cette capacité,
il analyse les données GitHub en plusieurs parties avant la synthèse, sans envoyer
le journal dans les appels intermédiaires. Le quota habituel s’applique à chaque appel.
Au-delà de 20 parties, il refuse avant le premier appel : la synthèse ne tiendrait plus dans
une demande et un diff de 16 Mio épuiserait seul le quota du jour.
Les autres fournisseurs gardent leurs propres capacités.

## 115. gh-pages sans historique — 2026-12-31

`gh-pages` sert les dépôts dnf et apt. Chaque version y remplaçait ses deux paquets, mais Git
gardait les anciens : 113 `.deb` et 113 `.rpm`, 19,6 Go dans un clone complet, contre 39 Mo
pour tout le reste. GitHub annonçait 22,5 Go.

« Dépôts » publie donc un commit unique, sans parent, poussé en force avec `--force-with-lease`.
Les adresses apt et dnf ne changent pas : elles désignent la branche, pas un commit. Les
anciennes versions restent dans les releases GitHub, qui portent chacune leur `.deb` et leur `.rpm`.

**Ce qu’on perd.** Plus de `git revert` sur `gh-pages` pour revenir à la version précédente :
corriger, c’est publier une nouvelle version. GitHub libère l’espace à son rythme.

**Clones existants.** `gh-pages` n’a rien d’utile en local. Pour ne plus la télécharger :
`git config --add remote.origin.fetch '^refs/heads/gh-pages'`, puis
`git update-ref -d refs/remotes/origin/gh-pages`. L’espace revient au `git gc` suivant, qui
efface aussi les commits orphelins (stashs abandonnés) : les sauvegarder avant si besoin.
