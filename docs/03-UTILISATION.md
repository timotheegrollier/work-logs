# 📖 WorkLogs — guide d'utilisation

> Ce guide décrit l'application, web et desktop. Le desktop Linux est publié depuis la v0.2.0 :
> [dossier technique](06-DESKTOP-CICD.md). En développement, il se lance avec `npm run desktop`.
> Il utilise un dossier de données distinct.

## Les onglets Google Docs (2026-09-15)

Dans **Documents Google** (menu du compte), ouvrir un document ouvre tous ses onglets. La liste verticale
à côté de la page conserve les sous-onglets indentés ; la recherche apparaît à partir
de six onglets. Les flèches haut/bas déplacent le focus, Entrée ouvre l’onglet. Le dernier
onglet est retenu au redémarrage. **Afficher les tâches** rouvre le panneau latéral.

Le texte et les cellules se modifient dans WorkLogs. **Enregistrer sur Drive** envoie
les changements ; la sauvegarde sur cet appareil reste automatique. **Actualiser**
recharge l’onglet Google après confirmation. Le menu **•••** garde une copie locale.
Ces commandes et l'ouverture dans Google Docs sont regroupées près de l'état de
synchronisation. Dans l'éditeur Google intégré au desktop, la même zone contient
**Recharger l’éditeur** et **Copie locale** ; depuis cette copie, **Modifier dans
WorkLogs** rouvre l'éditeur complet après envoi du brouillon si nécessaire.
Titre local, projet, date, impression et suppression sont dans **Détails du document**.

Les éléments natifs signalés restent conservés. **Ouvrir dans Google Docs** accède au
bon onglet pour modifier un menu déroulant, une image, une suggestion ou la structure
d’un tableau. Ces fonctions ne sont pas encore toutes éditables dans WorkLogs.

Pour un ancien import simplifié, réouvrir le fichier depuis Drive récupère les onglets
intacts. Si tu as modifié un de ces brouillons, garde une copie locale puis actualise-le.
Ses modifications ne sont pas écrasées automatiquement.

## Ouvrir

<http://localhost:8411>

Si la page affiche « API injoignable » :
```bash
cd /home/timo/WorkLogs && npm run dev
```

## L'écran

Une seule page, trois zones, jamais de navigation.

| Zone | Ce qu'on y fait |
|---|---|
| **Gauche — Journal** | créer une entrée, retrouver les précédentes (groupées par jour), déplier les archives |
| **Centre — Écriture** | écrire l'entrée ouverte, la relire, l'imprimer, y joindre des fichiers ; ou lire la **vue d'ensemble** des projets |
| **Droite — Tâches** | ajouter, avancer, terminer, relier les documents de contexte |

En haut : la recherche (sans accents ni capitales : « procedure » trouve « Procédure »), le résumé de la semaine, les interrupteurs de panneaux, le thème
clair/sombre, l'export (masqué une fois connecté à Google : la synchro automatique garde
déjà une copie sur Drive) et le menu du compte.

Les boutons **Journal** et **Tâches** de l'en-tête replient les panneaux latéraux
pour ne garder que ce qui sert (l'écriture en grand, par exemple) ; l'état est
retenu au redémarrage.

### Sur téléphone : une vue à la fois

Sur téléphone (et en paysage), WorkLogs se comporte comme une application : la **barre du
bas** mène à **Journal**, **Écriture**, **Tâches** ou **Procédures**, et une seule vue occupe
l'écran. Le journal est l'accueil.

- **Ouvrir, c'est y aller** : une entrée du journal, une procédure, un document de tâche ou
  un fichier du dossier partagé s'ouvre dans **Écriture**, par le haut. Créer une entrée aussi.
- **Retour** (geste ou bouton d'Android) : ramène au journal au lieu de fermer l'application.
- Chaque vue **retrouve l'endroit où on l'avait laissée** : revenir au journal après avoir
  lu une entrée ancienne remet la liste là où elle était.
- L'en-tête tient sur une rangée (logo, recherche, thème, compte) et s'efface en descendant ;
  la rangée des projets reste collée en haut.
- Dans **Écriture**, la date, le projet, la catégorie, Imprimer, Archiver et Supprimer sont
  repliés derrière une ligne qui les résume (« aujourd'hui · Chantier ») : la toucher les
  déplie. Écrire / Lire, le suivi de tâche et ✨ IA restent sous le titre.
- Dans **Tâches**, les vues rapides (En retard, Aujourd'hui…) tiennent sur une rangée qui
  défile au doigt. Le titre ouvre la note de tâche, où tu peux changer le statut et
  l’avancement.

La vue n'est pas retenue au redémarrage. Les choix de panneaux faits sur ordinateur ne
changent pas.

Entre 640 et 900 px (tablette), les trois colonnes de tâches sont côte à côte dans la
carte Tâches ; en dessous, elles s'empilent.

Pour régler les barres latérales, **cliquer-glisser la poignée entre le journal et
le document, ou entre le document et les tâches**. La largeur change immédiatement
et reste mémorisée après redémarrage. Les champs de largeur au pixel près et **Largeurs par défaut**
sont dans **Paramètres → Affichage**. Au clavier, sélectionner une poignée avec Tab puis utiliser
les flèches gauche/droite (10 px, ou 50 px avec Maj) ; Début/Fin donnent les limites.
Sur une petite fenêtre, les colonnes se resserrent pour conserver la place du document.
Les poignées disparaissent lorsque les panneaux sont empilés ou masqués.

### Catégories et sous-catégories

Au bout des pastilles de projets, le bouton **Catégories** (l'étiquette) ouvre une fenêtre
par-dessus le contenu — sous le bouton sur ordinateur, depuis le bas sur téléphone — qui
réunit tout le classement, sans rangée de plus à l'écran :

- **filtrer** : **Toutes les catégories**, **Sans catégorie**, ou une catégorie de l'arbre ;
  le choix referme la fenêtre et le bouton du bandeau affiche la catégorie filtrée, dans sa
  couleur ;
- **Regrouper par catégorie** ;
- **ranger** : **＋ Catégorie** crée un classement, **＋** ajoute une sous-catégorie, **✎**
  renomme, recolore ou change de parent dans le même projet, **✕** supprime. À la souris, ces
  boutons apparaissent au survol d'une ligne (ou au clavier). Chaque ligne compte ses entrées
  et ses tâches ouvertes, sous-catégories comprises. Dans **Tout**, les arbres sont présentés
  par projet et le formulaire demande le projet.

Le formulaire reste en tête, même quand l'arbre est long. **Entrée** enregistre ; **Échap**
annule le formulaire, puis ferme la fenêtre au second appui, et le focus revient au bouton
d'où l'on venait.

Choisir une catégorie filtre ensemble le journal, les tâches et les procédures,
**sous-catégories comprises**. La recherche et les vues rapides des tâches restent
cumulables. **Toutes les catégories** enlève ce filtre ; **Sans catégorie** retrouve ce qui
reste à ranger. Changer de projet lève le filtre de catégorie.

Le sélecteur **Catégorie de l’entrée** et celui de l'édition d'une tâche permettent de
classer les éléments existants. Leur chemin apparaît sur les cartes. Une nouvelle entrée,
procédure ou tâche reprend la catégorie filtrée ; une création liée reprend celle de sa
source. **Regrouper par catégorie** rassemble les listes par chemin de catégorie ; les
tâches gardent leurs colonnes À faire / En cours / Terminé et leur glisser-déposer.

Lier une entrée déjà classée à une tâche sans catégorie remplit aussi la catégorie de la
tâche, si elle appartient au même projet. Classer une entrée déjà liée fait de même.
Une tâche déjà classée garde son choix ; plusieurs catégories différentes parmi ses
entrées liées laissent une tâche libre sans catégorie. Pendant l'édition d'une tâche, le
sélecteur **Catégorie de la tâche** se met à jour dès que le document est lié ; un choix fait
à la main dans ce sélecteur reste prioritaire. Au premier démarrage de cette version, les
anciennes associations non ambiguës sont également rattrapées une seule fois.

Supprimer une catégorie demande confirmation : son contenu et ses sous-catégories remontent
dans son parent, ou deviennent sans catégorie à la racine. Les notes et tâches sont conservées.
Les catégories sont disponibles sur mobile hors ligne et suivent les sauvegardes et la
synchronisation Drive. Les anciennes sauvegardes reviennent sans catégorie.

## Écrire une entrée

1. **+ Nouvelle entrée** — elle est créée à la date du jour, le curseur est dans le titre.
2. Taper le titre, puis basculer sur **Écrire** : le texte à gauche, l'aperçu à droite (colonne
   étroite : le texte seul, **Lire** montre l'aperçu). La zone grandit avec le texte.
3. **Rien à enregistrer** : ça part tout seul après 0,6 s d'arrêt. L'indicateur en haut
   à droite passe de « Modifications en cours… » à « Enregistré ». `Ctrl+S` force l'envoi.
4. **Lire** repasse en pleine largeur pour relire sans le code Markdown.

**Réordonner une liste**. En **Lire**, survole une puce ou une case à cocher pour afficher sa
poignée à gauche. En **Écrire**, la poignée est dans la marge du champ Markdown, même quand
l’aperçu est masqué. Glisse-la avant ou après un autre élément de la liste. Un trait indique
le point de dépôt. Avec le focus sur la poignée, les flèches `↑` et `↓` déplacent aussi l’élément.

**Un bloc de code** (commande, script, extrait de configuration) : en mode **Écrire**, sélectionner
les lignes puis cliquer **`{ }`** à côté de Écrire/Lire — elles sont entourées de ` ``` `. Sans
sélection, le bouton insère un bloc vide au curseur : il n'y a plus qu'à coller ou taper le code.

Une entrée porte une **date** (modifiable : utile pour rattraper un compte rendu de la veille)
et un **projet** (facultatif).

**Épingler** (★ sur la ligne du journal ou dans la barre de l'entrée) garde une note en tête
de la colonne, dans une section « Épinglées » qui reste au-dessus des jours. L'épingle ambrée
suit la note ; recliquer la relâche. Les tâches épinglées remontent de la même façon en tête
de leur liste et gardent le liseré ambré de leur carte.

**Archiver**, dans la barre de l’entrée, retire aussitôt la note de la liste active et
referme son éditeur. Les associations et le contenu sont conservés. Si l’archivage échoue,
l’entrée réapparaît avec le texte saisi.

Déplie **Archives** en bas de la liste **Notes** pour rouvrir le document, puis clique sur
**Désarchiver** pour le remettre à sa place. Le même geste s’applique à une copie locale
de Google Docs et conserve le fichier distant. Pour un document Google, **Supprimer** retire
la copie locale de WorkLogs.

### Aide-mémoire Markdown

| On tape | On obtient |
|---|---|
| `## Section` | un titre de section |
| `### Sous-section` | un sous-titre |
| `**gras**` · `*italique*` | **gras** · *italique* |
| `- point` | une liste à puces |
| `1. point` | une liste numérotée |
| `- [ ] à faire` · `- [x] fait` | une case à cocher |
| `> texte` | une citation, pour isoler une décision |
| `` `commande` `` | du code dans la phrase |
| ` ```bash ` … ` ``` ` | un bloc de code (ou le bouton `{ }` en mode Écrire) |
| `[texte](https://…)` | un lien |
| `![légende](https://…)` | une image |
| `---` | un trait de séparation |

Les tableaux, avec alignement :
```
| Poste       | Montant  | Statut     |
| ---         | ---:     | ---        |
| Toiture     | 12 400 € | validé     |
| Menuiseries |  5 100 € | en attente |
```
`---:` aligne la colonne à droite (pratique pour les montants), `:---:` la centre.

### Imprimer, ou faire un PDF

Bouton **Imprimer** (ou `Ctrl+P`). Tout l'habillage disparaît : il ne reste que le titre et le
texte mis en page, marges propres, tableaux et blocs de code lisibles en noir sur blanc, et pas
de titre orphelin en bas de page. Dans la fenêtre d'impression, choisir « Enregistrer au format
PDF » pour obtenir un document à envoyer.

### Joindre des fichiers

**📎 Joindre un fichier** attache un ou plusieurs documents à l'entrée ouverte (devis, photo,
plan…). Clic sur le nom pour le récupérer, ✕ pour le retirer. Supprimer l'entrée supprime aussi
ses fichiers.

**👁 Aperçu** affiche le fichier dans WorkLogs, sans ouvrir un autre programme : les images,
les PDF et les textes (`.txt`, `.md`, `.csv`, code…) s'y lisent directement, et le bouton
**Télécharger** du dialogue reste disponible. Un classeur `.xlsx`/`.xlsm` s'ouvre dans une
fenêtre qui prend la page : onglets de feuilles en bas, barre de formule en haut, grille au
centre, comme dans Excel. **Enregistrer une copie modifiée** (ou `Ctrl+S`) crée la copie dans
la même entrée sans toucher au fichier d'origine. Les autres tableurs (`.ods`, `.xls`) ne sont
pas décodés — l'aperçu le dit franchement et renvoie au téléchargement. Un schéma `.drawio`
s'ouvre dans le même dialogue, en édition simple (§107 et §108 des décisions) : glisser les
formes ou les déplacer aux flèches du clavier, texte, position, taille, forme et couleurs dans
le panneau de la forme sélectionnée, ajout d'une forme ou d'une liaison, **Annuler** /
**Rétablir**. Une liaison se retourne (**Inverser le sens**), ses pointes de départ et
d'arrivée se règlent séparément (aucune, flèche, bloc, ouverte, losange, ovale — la double
flèche est donc deux réglages), et son trajet se plie par **Ajouter un point** : les cercles
sur le schéma se glissent, **Retirer le point** les ôte un à un et **Trajet automatique**
revient au calcul. Sans point imposé, le trajet orthogonal contourne les autres formes
quand il le peut ; plusieurs liaisons entre les mêmes formes se décalent, et les départs
d'une même forme se répartissent le long de sa face. Une pièce jointe s'enregistre en **copie modifiée** ; dans le dossier partagé, le
brouillon reste sur cet ordinateur et **Enregistrer sur le partage** envoie la nouvelle version,
comme les autres fichiers éditables. Les formes très spéciales (images intégrées, couloirs)
gardent un aperçu simplifié et une édition réduite au déplacement et au texte.

## Suivre ses tâches

- **Ajouter** : taper dans « Nouvelle tâche… » puis `Entrée` pour créer et ouvrir la note de
  tâche. Elle reprend le projet et la catégorie affichés. Le titre de la carte rouvre la note.
- **Suivre comme tâche** active le suivi sur la note ouverte et conserve son contenu, ses
  fichiers et son classement. **Retirer le suivi de tâche** conserve la note dans le journal.
- **Terminer** retire aussitôt la carte des tâches ouvertes et ferme l’éditeur si une de ses
  notes vient d’être archivée. La tâche rejoint **Terminé**. Sa note et ses références
  rejoignent **Archives**, à l’exception des notes qui portent une autre tâche. **Rouvrir**
  rétablit la carte et sa note principale. **Archiver** depuis la note d’une tâche ouverte
  masque aussi sa carte et conserve son statut. **Désarchiver** la fait revenir.
- **Avancer** : choisir le **Statut de la tâche** dans la note, ou saisir un **Avancement (%)**
  puis cliquer **Appliquer**. 0 % remet à faire, 1 à 99 % passe en cours et 100 % termine.
  L’avancement suit aussi la note : avec des cases à cocher (`- [ ]`), il vaut la part des
  cases cochées ; sans case, l’IA l’estime d’après le texte quand la note a changé et
  qu’aucune frappe n’a eu lieu depuis 15 s. Ce réglage automatique ne dépasse jamais 99 % :
  terminer reste un geste, qui archive la note. Un pourcentage saisi à la main tient jusqu’à
  la prochaine modification de la note.
  Le tableau reprend le statut et le pourcentage. Tu peux aussi déplacer la carte entre les
  colonnes ou utiliser son bouton **Planifier**.
- **▶ Mettre en cours** : le bouton avant ★ met la tâche en cours d'un clic (elle va au bas
  de la colonne En cours) ; allumé, il dit qu'elle y est, et recliquer la remet à faire — au
  bas de À faire, pas à sa place d'avant. Une tâche terminée n'a pas de ▶ : la case la rouvre.
- **Épingler** : le ★ d'une carte (visible au survol, ou toujours quand elle est épinglée) la
  remonte en tête de sa liste et de sa colonne ; le liseré ambré la distingue au premier coup
  d'œil. Recliquer le ★ la relâche.
- **« Tout » avec plusieurs projets** : le panneau ne montre plus trois colonnes mêlées mais
  **une seule liste rangée** « À faire · En cours » — épinglées d'abord, puis en cours, les
  retards, la priorité, l'échéance la plus proche, enfin l'ordre des colonnes. Chaque carte
  dit son projet dans sa couleur et « En cours » quand c'est le cas ; Terminé reste repliée
  dessous. Pas de glisser-déposer dans cette liste : pour ranger à la main, filtrer le projet
  (ses colonnes reviennent).
- **✨ IA › Prioriser les tâches** (menu en tête du panneau) envoie au service IA réglé dans
  ⚙ Paramètres les tâches ouvertes du filtre — titre, projet, statut, priorité, échéance,
  épingle, nombre de documents liés, date de création — et les repères IA des projets, jamais
  un contenu, soixante tâches au plus. Il propose une priorité et une raison par tâche : la
  liste se range selon les priorités proposées, chaque carte concernée porte « ✨ Haute
  proposée » en pointillés et sa raison. **Appliquer** enregistre les seules priorités qui
  changent ; **Ignorer**, changer de projet ou de catégorie n'écrit rien ; **Arrêter** coupe
  la demande. L'IA ne touche ni statut, ni échéance, ni épingle, ni ordre à la main.
- **Vue d’ensemble des tâches** : le bouton en haut de l’écran (le seul : le panneau Tâches
  n’en a plus) ouvre la vue sur toute la largeur, par-dessus Journal, Tâches et Procédures,
  même si ces panneaux sont repliés. Leurs boutons de l’en-tête les rouvrent à côté d’elle ;
  **Écriture** la referme et rend l’entrée. La page ne montre que ce que l’IA a rédigé et
  la frise d’avancement : côte à côte sur grand écran, l’un après l’autre ailleurs ; sur
  tablette la vue passe seule en tête de page, sur téléphone elle occupe la vue Écriture.
  Sur la carte d’un élément suivi, le sélecteur de statut passe la tâche à faire, en cours ou
  terminée ; **✓ Valider** la termine et archive ses documents liés, **Rouvrir** la remet à
  faire sans désarchiver ces documents ; **Archiver** range une entrée sans couper son suivi.
  Les tâches et les notes sans suivi se traitent dans les panneaux Tâches et Journal.
  Cliquer un titre de suivi ou un nœud de la frise ferme la vue et ouvre sa note au centre,
  même pour une tâche terminée.
- **Bilan du jour**, en tête de la vue d’ensemble, recalcule et enregistre les échéances et les
  priorités de toutes les tâches ouvertes avant de lancer la synthèse. Si la replanification
  échoue ou rend une réponse incomplète, le bilan s’arrête à cette étape. La synthèse utilise le
  planning enregistré, les bilans de suivi et les titres des tâches terminées et des notes du
  jour pour présenter les avancées attestées, les blocages et les prochaines actions.
  Les suivis sans bilan, anciens ou à actualiser sont signalés dans les limites.
  Une date de génération ne prouve pas qu’un travail a été fait aujourd’hui :
  faute de date de clôture, une tâche terminée et modifiée aujourd’hui y figure seulement comme
  « terminée ou retouchée aujourd’hui », et une note du jour prouve seulement qu’elle a été
  écrite. La synthèse reste affichée jusqu’à sa fermeture ou à une modification
  des suivis ; elle se régénère à la demande. Tant que des bilans de suivi se préparent,
  **Bilan du jour** et **Replanifier** attendent leur fin.
- **Replanifier avec l’IA** propose une date et une priorité pour toutes les tâches ouvertes
  chargées, d’après leurs champs, les repères des projets et leurs bilans de suivi. Ce sont
  des estimations à relire : modifier les dates et priorités, décocher les tâches à garder
  telles quelles, puis **Appliquer**. **Ignorer** n’écrit rien, **Arrêter** annule l’analyse.
  Une tâche modifiée entre-temps bloque l’ancienne proposition. Le texte et le statut ne
  changent pas. Bilan et replanification acceptent chacun 60 éléments au maximum ; les
  limites de chargement sont annoncées, et une liste de tâches ouvertes incomplète bloque
  la replanification.
- **✨ Ordre et conseils IA**, dans la vue d’ensemble : choisir tous les projets ou un projet,
  puis **Préparer les conseils**. WorkLogs lit localement les documents liés et montre leurs
  extraits ; décocher ceux à exclure, puis **Demander les conseils à l’IA**. Le service reçoit
  les champs des tâches sélectionnées, les blocages notés dans leurs bilans de suivi, le profil
  et les repères des projets et les extraits cochés, début et fin du texte, jusqu’à trois
  documents par tâche, 40 documents et 600 caractères par extrait.
  Les pièces jointes et documents Google ne sont pas lus ; les omissions sont annoncées.
  La réponse donne un résumé « En bref » (quoi faire, dans quel ordre, les conseils clés)
  à côté de l’ordre détaillé. Les premières tâches pertinentes peuvent inclure une marche à suivre
  avec leur point de départ et une vérification concrète. On peut cocher ou modifier les tâches
  en la suivant. Elle reste affichée et barre les tâches terminées. Elle disparaît si un document lié, les
  repères ou le projet analysé changent.
  L’ordre et les conseils sont à relire : aucune tâche n’est modifiée. Au-delà de 60 tâches,
  sélectionner celles à analyser. Si la réponse est partielle, elle le dit. Sur desktop,
  l’API fournit au plus 500 tâches : la vue signale les éléments manquants et refuse de
  présenter une analyse incomplète comme globale. Le filtre de projet de l’analyse permet
  de travailler sur un seul projet sans fermer la vue.
- **Terminer** : cocher la case. Le titre se barre, la carte rejoint Terminé, et la note de la
  tâche part aux archives avec ses références. Décocher la rouvre et fait revenir sa note.
- **Modifier** : cliquer sur le titre ouvre le nom, l'échéance et la priorité. `Entrée` valide, `Échap` annule.
- **Priorité** : chaque carte affiche sa pastille — Basse, Normale ou Haute (▲ rouge). Elle ne réordonne pas la colonne : l'ordre reste celui du glisser-déposer.
- **★** met la tâche en avant (liseré ambré à gauche), indépendamment de sa priorité. Sur
  un écran avec souris, ★ et ✕, le pied de carte (**＋ Documents**, **＋ Entrée liée**,
  **✨ IA**) et le ✕ qui retire un document lié n'apparaissent qu'au survol de la carte (ou au
  clavier) ; leur place reste réservée, rien ne bouge. L'épingle posée reste toujours visible.
  Au doigt, tout reste affiché.
- Les documents liés tiennent sur une ligne chacun ; leur origine (locale ou Google) et leur
  date sont dans l'infobulle.
- Une échéance dépassée s'affiche en rouge, et le compteur « en retard » apparaît en haut.
- **Vues rapides** : sous « Nouvelle tâche… », des pastilles comptent ce qui réclame
  l'attention — **En retard**, **Aujourd'hui** (échéance du jour), **En cours**, **Épinglées**,
  **▲ Haute** (priorité haute). Une tâche terminée n'entre dans aucune vue. Un clic n'affiche
  que ces tâches, dans leurs colonnes ; recliquer ou **Toutes** rend la colonne entière.
  Une pastille à zéro ne s'affiche pas. La vue se combine avec le projet et la recherche ;
  ajouter une tâche la lève, pour voir la nouvelle arriver. Elle n'est pas retenue au
  redémarrage.
- Sur grand écran, « N en cours » et « N en retard » de l'en-tête sont cliquables : ils
  ouvrent le panneau Tâches sur la vue correspondante. Ces compteurs portent sur toute la
  base ; si le projet filtré ou la recherche en cachent une partie, ils sont levés.
- **✨ IA › Suggérer des tâches avec l’IA** propose des actions à partir du brouillon. Chaque action validée crée sa note de tâche, avec la note d’origine comme référence.
- Dans le panneau **Tâches**, la colonne des tâches terminées est repliée au départ. **Afficher les tâches terminées** la déplie ; **Masquer les tâches terminées** la replie sans les supprimer.
- **Relier un document** ouvre la liste des entrées disponibles. Choisir une entrée locale ou un onglet Google puis cliquer sur **Relier** ; chaque document lié reste visible sur la carte avec son origine.
- Cliquer sur le titre d'un document lié l'ouvre au centre. Le bouton ✕ retire seulement l'association, sans supprimer le document. Une même entrée peut fournir le contexte de plusieurs tâches.
- **✨ IA › Créer une procédure** (pied de carte) fait rédiger par l'IA une procédure à partir de la tâche et de ses documents liés, à relire avant de la créer — voir « Procédures ».
- **✨ IA › Trouver la doc** (pied de carte) retrouve la note, la procédure ou le fichier du dossier partagé qui aide à faire la tâche. L'IA réglée dans ⚙ Paramètres reçoit le titre et le statut de la tâche, son projet (nom, contexte IA du projet, vocabulaire) et les **titres** de ses documents liés — jamais un contenu — et propose au plus six mots. WorkLogs les cherche dans les titres et le texte de **toutes** les notes et procédures (tous projets, archives comprises) et dans les **noms** des fichiers du dossier partagé (sur le téléphone, par le relais du bureau). « Documents trouvés » liste, dans la carte, au plus huit documents : leur type (Procédure, Note, Partage), leur projet s'il n'est pas celui de la tâche ou leur dossier, et les mots qui les ont trouvés ; les documents déjà liés n'y reviennent pas. Un nom de fichier du partage compte comme un mot trouvé dans un texte, pas dans un titre : à mots égaux, la note ou la procédure de WorkLogs passe devant le fichier. **Ouvrir** affiche le document au centre (le filtre passe à son projet) ; **Lier** l'associe à la tâche, comme « ＋ Documents ». Sans dossier partagé (non réglé, relais injoignable), la recherche se fait dans WorkLogs seulement et la liste le dit ; si le partage tarde, sa lecture s’arrête après dix secondes et la liste annonce une recherche partielle.

## Suivre les avancées avec l’IA

Une entrée sans suivi n’affiche rien : l’activation se fait dans **Vue d’ensemble**,
avec **+ Ajouter au suivi IA** (voir plus bas). Une fois suivie, l’entrée affiche le
bloc **Suivi IA**, séparé du texte,
présente un bilan, un **état proposé**, les avancées, prochaines actions et blocages. Le bouton
**✨ Suivi IA** sur une carte de tâche analyse ses champs et ses documents explicitement liés. Le
suivi d’une tâche est aussi visible dans ses entrées liées.

L’activation produit le premier bilan tout de suite puis coche **Actualiser automatiquement après
enregistrement** : après une modification sauvegardée et une pause de huit secondes,
WorkLogs actualise le suivi pendant que l’application est ouverte, visible et les éléments chargés.
Le bilan en place reste affiché avec la mention **Actualisation en cours…**, ou **En attente…**
s’il est en file derrière un autre.
Un bilan déjà périmé au chargement ou après une synchro n’est pas recalculé tout seul : il
reste marqué **À actualiser** jusqu’à un clic. Deux actualisations automatiques d’un même
élément sont espacées d’au moins une minute ; une version inchangée n’est pas réanalysée.
Changer le statut ou l’échéance d’une tâche ne relance pas de bilan : ils sont pris en compte
au suivant.
Décocher conserve le dernier bilan et permet de continuer avec **Actualiser**, qui passe devant
les actualisations automatiques en attente. **Arrêter**
coupe la demande en cours ; une prochaine modification pourra relancer le suivi automatique.
Une erreur conserve le bilan précédent. Un échec automatique isolé laisse passer les éléments
suivants ; au deuxième échec de suite, les actualisations automatiques en attente sont écartées
jusqu’à la prochaine modification de chaque élément. **À actualiser** signale que les sources ont
changé. Le suivi automatique prend au plus un tiers du plafond quotidien (voir « Plafond quotidien
et gratuité ») : au-delà, il se suspend, **Actualiser** reste disponible, et il reprend seul le
lendemain ou dès que le plafond est relevé. Tant qu’une proposition de **Bilan du jour**, de
**Replanifier** ou des conseils est en préparation ou à l’écran, l’actualisation automatique d’un
bilan existant attend : elle l’effacerait.

**Désactiver**, à droite d’Actualiser, coupe le suivi d’une entrée (ou d’une tâche) qui n’en
a pas besoin : l’automatisme et le bilan partent, le texte ne change pas, et pour une entrée
le bloc disparaît. Le bouton existe aussi sur chaque bilan de la vue d’ensemble, pour faire
le tri d’un clic. Une entrée se relance avec **+ Ajouter au suivi IA** dans la vue d’ensemble,
une tâche avec **✨ Suivi IA** sur sa carte.

Ouvrir **Vue d’ensemble** pour retrouver les suivis des entrées et des tâches chargées, y
compris les tâches terminées : **Suivis IA** apparaît dès qu’un suivi existe, avec ses
prochaines actions et ses blocages. Cliquer un titre ferme la vue et affiche l’entrée ;
pour une tâche, c’est sa note.
Les détails restent dépliables sur les cartes compactes.
**+ Ajouter au suivi IA** ouvre une sélection commune : rechercher une tâche, une entrée ou
un projet, cocher les éléments puis **Suivre la sélection**. Les bilans se préparent
automatiquement. Une note déjà incluse dans une tâche suivie est signalée pour éviter un
suivi redondant. Aucun bouton d’activation n’encombre chaque ligne de la liste ; une tâche
suivie porte seulement une pastille « ✦ Suivi IA ».

L’IA gratuite de l’appareil, ou le service configuré s’il y en a un, prépare le bilan. Le
texte enregistré lui est envoyé après activation. L’analyse lit au plus huit documents et 24 000 caractères de texte,
avec début et fin conservés pour les longs documents ; les coupes sont annoncées. Les
documents Google utilisent leur copie locale enregistrée, qui peut être en retard sur Google.
Les pièces jointes et fichiers du dossier partagé ne sont pas lus. L’état proposé ne change
pas le statut réel de la tâche et n’archive rien. Les bilans suivent les sauvegardes et la
synchronisation habituelles.

## Assistance IA

**Aucune clé, aucun compte, aucun abonnement n’est nécessaire.** Ouvre l’assistant ou
une action ✨ IA pour utiliser le réglage par défaut. Quand le modèle du navigateur est déjà
prêt, WorkLogs le préfère pour les demandes manuelles de texte. Sinon, le service en ligne
essaie GPT-OSS 120B, GPT-OSS 20B et Qwen 3.8 27B chez Groq, puis Gemini Flash-Lite et Flash,
puis Gemma 4 chez Cloudflare. Le suivant prend le relais quand un quota est atteint ou qu’un
modèle ne répond pas. Le pied de l’assistant indique le modèle qui a produit sa dernière réponse.

**Paramètres → Assistance IA → Service IA** permet de choisir le service.

- **WorkLogs gratuit (sans clé)** utilise les quotas partagés du Worker WorkLogs.
  **Modèles et quotas** affiche les requêtes et jetons du jour pour chaque modèle, les limites
  connues, les dates de remise à zéro et les indisponibilités. La liste se relit chaque
  minute et après chaque réponse du Worker.
- **Groq (clé personnelle)** utilise les quotas de ton compte. Crée une clé gratuite
  dans la console Groq avec un compte au palier Free, colle-la dans WorkLogs et teste la
  connexion. GPT-OSS 120B et 20B répondent aux demandes de texte. Le palier gratuit publie
  200 000 jetons et 1 000 requêtes par jour et par modèle, avec une limite de 8 000 jetons par minute.
  [Limites de Groq](https://console.groq.com/docs/rate-limits).
- **Gemini (clé personnelle)** présélectionne Gemini Flash-Lite. Crée ta clé dans
  Google AI Studio, colle-la dans l’application et accepte l’envoi à Google avant le test.
  Au palier gratuit, Google peut utiliser demandes et réponses pour améliorer ses
  produits et les faire examiner. Évite les données sensibles et garde la facturation
  désactivée pour rester au palier gratuit. **Modèle IA** propose aussi Gemini Flash,
  plus à l’aise en conversation, avec le quota gratuit plus resserré de Google.
- **Modèle du navigateur (sur cet appareil)** est proposé quand le navigateur sait
  exécuter son modèle texte intégré. Clique sur **Préparer l’IA gratuite** si le modèle
  reste à télécharger, puis teste la connexion. L’inférence se fait sur l’appareil.

**Tester la connexion** envoie un court message de diagnostic au service sélectionné.
Une clé personnelle est enregistrée dans le stockage de cet appareil. Sur la version web,
elle reste accessible dans le navigateur, qui l’envoie directement au fournisseur. Les
**Réglages avancés** permettent de choisir un service personnalisé et d’ajuster le plafond
quotidien de WorkLogs pour les services en ligne. Le fournisseur applique aussi ses propres
limites. Les anciens réglages par défaut Gemini, OpenRouter et OVHcloud passent au Worker WorkLogs.

Tu peux aussi renseigner **Mon contexte de travail** et le **Contexte IA du projet** pour
indiquer l’objectif, les contraintes et le vocabulaire utile. Chaque fiche reste sur cet
appareil. Ces consignes complètent le **Résumé du contexte** enregistré avec le projet
dans **Gérer les projets → Contexte**.

Un clic d'assistance lit aussi des documents locaux du même projet : documents liés
d'abord, puis notes et procédures dont le titre, l'extrait ou le texte entier correspond au
sujet et au texte en cours. Les tâches voisines pertinentes sont privilégiées. Cette recherche
est locale ; au plus trois extraits de 2 000 caractères accompagnent la demande, sauf pour
**Mise en page**, qui n’en reçoit que le vocabulaire. Le contenu des
documents Google et des pièces jointes n'est pas transmis. Pour tirer une procédure
d'une tâche, ses cinq documents liés restent les sources principales, même d'un autre projet.
Dans le partage, le contexte local accompagne le fichier seulement si un projet est
sélectionné ; **Tout** n'ajoute aucun document local au fichier.

Les actions IA sont rangées sous un seul bouton, **✨ IA**, au bout de la rangée d'actions
d'une note, d'une procédure ou d'un fichier du partage, et au pied de chaque carte de tâche.
Il n'apparaît que si une action est possible (jamais sur un document Google). Le menu
s'ouvre au clic ou au clavier (flèches, Entrée, Échap) ; pendant la demande, le bouton
affiche l'attente (« ✨ Rédaction… », animé, avec les secondes passé trois), une place « L'IA
rédige… » montre où la proposition va venir (une proposition rafraîchie s'estompe), et **Arrêter**, juste à côté, la coupe
aussitôt : rien n'est appliqué, aucun autre modèle n'est essayé, et l'on peut relancer. Dans
une carte de tâche, le formulaire « ＋ Entrée liée » et la procédure proposée portent leur
propre **Arrêter**. Quitter la note ou le fichier coupe aussi la demande en cours. Le survol
d'une action dit ce qui part au service IA. **✨ Suggérer** du formulaire « ＋ Entrée liée »
reste à côté de sa zone de sous-tâches, qu'il remplit. Dans une note, la suggestion de
tâches est rangée dans ce même menu **✨ IA**.

**Contexte utilisé par l'IA** apparaît après la première demande : déplier pour lire
le résumé, consulter les extraits et décocher une source ou une ligne d’activité pour les demandes suivantes. Une modification de
sélection retire les propositions en attente issues de l'ancienne sélection. Une source
décochée ne contribue plus non plus au vocabulaire calculé depuis son titre. Après **Mise en
page**, le panneau signale que seul le vocabulaire des documents part, et ne liste plus les
tâches voisines.

**✨ IA › Compléter** rédige le document ouvert à partir de son titre et de ce qui est déjà
écrit : quelques points clés suffisent, l'IA en fait la note complète (phrases courtes ;
intertitres et cases « à faire » seulement si la note en a besoin). Tout ce qui est écrit
est gardé — commandes et valeurs à l'identique, cases cochées ou non — rien de prévu ne
devient « fait », et l'IA écrit « à préciser » plutôt que d'inventer un fait, une valeur,
une date ou un nom. Avec un titre seul, sans document fourni ni image jointe, elle propose
le plan de la note. Partent aussi le contexte du projet, les titres des tâches liées et les
noms des pièces jointes. Les documents de contexte fournis peuvent désormais nourrir la
note — en cas de contradiction, la note ouverte prime — et, quand le modèle choisi lit les
images, jusqu'à deux captures jointes sont transmises et lues (libellés visibles compris) ;
avec un modèle texte seul, seuls les noms des pièces partent. Quand la note prépare un
travail, la proposition ajoute le résultat attendu, les étapes exactes en cases à cocher
et une vérification ; pour une modification de logiciel ou d'écran, elle ajoute un bloc
« Prompt pour agent de code » prêt à copier. Une note qui raconte un fait passé reste un
récit, sans ces sections. La proposition se relit : rien n'est écrit avant
**Appliquer la note** (**Rafraîchir** redemande, **Ignorer** abandonne). La même action
complète une procédure et un fichier du dossier partagé (voir « Procédures »). Pas de menu
IA sur une note Google : son contenu n'est jamais envoyé. Une note riche passe par le
Markdown : appliquer remet à plat surlignage, couleurs et alignements, et une case
proposée y devient une puce.

Pour compléter une **tâche**, ouvre sa note depuis le tableau et choisis **✨ IA › Compléter** :
la tâche, ses documents liés et ses captures jointes entrent alors dans la demande.
**✨ IA › Suggérer des sous-tâches** propose des cases à insérer dans cette même note.

**Ajuster la proposition** précise ce qui est attendu : par exemple « Garde les commandes
exactement et détaille les vérifications ». **Affiner**, **Plus court** et **Pour un collègue**
demandent une nouvelle version, avec le texte d'origine et le brouillon précédent.
Corrections, notes et procédures restent à relire avant application ; dans le partage,
appliquer ne crée qu'un brouillon local, à envoyer avec **Enregistrer sur le partage**.

**✨ IA › Suggérer des tâches avec l’IA**, dans une note locale Markdown ou riche, propose
les actions écrites dans la note et peut aussi déduire une suite raisonnable. Le titre,
le brouillon et le contexte du projet partent au service IA configuré ; chaque proposition
est accompagnée d'un extrait exact de la note. Les étapes proposées se relisent avant de
créer les tâches, puis deviennent des cases à cocher dans chaque note de tâche. Les déductions
sont des pistes à vérifier avant de sélectionner et de créer les tâches
liées. Chaque tâche reprend le projet et reste liée à la note, qui est conservée. L'IA propose
une priorité haute, normale ou basse :
les propositions sont présentées dans cet ordre et restent modifiables. Elle peut aussi
suggérer une échéance, même estimée, avec une courte explication ; la date actuelle locale et
la date de la note l'aident à interpréter le contexte. Pour cette suggestion, jusqu'à cinq
tâches ouvertes pertinentes du même projet accompagnent aussi la demande avec leur priorité
et leur échéance enregistrées ; elles sont visibles dans **Contexte utilisé par l'IA**. Elles
n'indiquent pas la disponibilité de l'utilisateur. Vérifier et corriger les dates, ou les
effacer : une estimation n'est pas un engagement. Sans priorité reconnue, « normale » est
retenue. Une échéance peut être explicite ou estimée ; vérifier, corriger ou effacer toute
date estimée avant création. Une création partiellement réussie garde les tâches déjà créées
pour permettre de réessayer les autres. Modifier le titre, le contenu ou la date de la note,
son projet ou les sources choisies demande de relancer la proposition. La suggestion requiert
une note non vide et ne lit pas les documents Google ni le contenu des pièces jointes.
À la création, parmi les tâches sélectionnées qui restent à créer, la plus prioritaire passe
en **En cours** ; en cas d'égalité, l'échéance la plus proche départage. Les autres sont
créées en **À faire**.

### L’assistant

**Assistant**, dans l’en-tête (sur téléphone, dans le bandeau du projet), ouvre le chat.
Le bouton **Réglages IA** du panneau ouvre directement le choix du service.
**Nouvelle conversation** garde la précédente. La liste permet de changer de conversation.
Sur téléphone, ouvre-la avec **Conversations**. Un indicateur animé signale les demandes
en cours. L’assistant affiche les étapes qu’il effectue, comme la recherche dans le journal,
la lecture d’une note et la préparation de la réponse. Tu peux revoir ces étapes dans
l’activité du message une fois la réponse reçue.
**Entrée** envoie, **Maj+Entrée** va à la ligne et **Arrêter** coupe la demande de la conversation
affichée. Dans une conversation vide, **Par où commencer ?** propose quatre demandes : un clic
l’envoie. Après une réponse, l’assistant peut proposer jusqu’à trois suites utiles, envoyées elles
aussi d’un clic ; elles disparaissent dès qu’une nouvelle demande part. Les demandes continuent quand le panneau est fermé.
WorkLogs nomme chaque conversation d’après son sujet et le projet concerné. L’historique et
les brouillons se retrouvent après redémarrage sur le même profil. **Effacer** supprime la
conversation.

Si l’objectif ou une contrainte importante reste à préciser, l’assistant peut poser une
question avant de préparer sa proposition. Réponds dans le champ de message ou choisis
une option dans le sondage. Dans un sondage à plusieurs réponses, coche les options puis
clique sur **Répondre avec ces choix**. Chaque réponse prolonge la même conversation.

**Fichiers** ajoute des pièces au brouillon. Tu peux aussi déposer des fichiers dans la
conversation ou coller une capture depuis le presse-papiers. WorkLogs accepte les PDF,
les documents Word (.docx), les classeurs Excel (.xlsx), les images PNG, JPEG ou WebP et
les fichiers texte, Markdown, CSV et code. Tu peux coller directement du code dans le
message, avec ses sauts de ligne et son indentation. Les autres formats, comme les
présentations ou les archives, restent joints à la conversation : l’assistant reçoit
seulement leur nom, sans leur contenu, et la pièce est marquée **Non lu**. **Lien**
ajoute une adresse web publique comme référence. Pour que l’assistant lise son contenu,
colle le passage utile ou joins-le comme fichier.

Un lien `https://github.com/…` vers un dépôt, un dossier, un fichier, une PR, un commit
ou une comparaison de branches est d’abord lu
par cet ordinateur avec la connexion GitHub CLI déjà configurée (`gh auth login`).
L’assistant reçoit le contenu lu, y compris depuis un dépôt privé auquel ce
compte a accès. Sur la PWA, cette lecture locale n’existe pas : seul le serveur local
avec l’application desktop peut lire un dépôt privé.

Chaque message peut contenir jusqu’à cinq pièces et 10 Mio au total. Les pièces
s’affichent dans le brouillon, avec un bouton pour les retirer. **Envoyer** accepte aussi
un message composé uniquement de pièces jointes.

Dans une nouvelle conversation, **Proposer des tâches** demande à l’IA jusqu’à quatre
actions concrètes pour le projet affiché, ou pour les projets récents si le filtre est sur
« Tout ». La demande utilise les noms des projets, leurs consignes, quelques titres de tâches
et de notes et les statuts des tâches. Si tu as renseigné un résumé, il accompagne la
demande avec des extraits de l’activité récente. **Autres propositions de tâches** relance la génération en
écartant les titres déjà proposés. Chaque tâche est un brouillon à relire et à appliquer.

- « Mets la tâche de contrôle en cours, donne-lui une échéance vendredi et classe-la dans Infra. »
  L’assistant peut créer, renommer, planifier et classer les tâches, changer leur priorité ou
  leur statut et les épingler. La proposition indique si les documents de référence seront
  archivés.
- À la création d’une tâche, d’une note ou d’une procédure, l’assistant prépare un brouillon
  avec une structure et les informations disponibles. Les détails inconnus sont à préciser.
  Le brouillon d’une tâche est enregistré dans sa note. Dans la même conversation,
  « Complète le contenu de cette tâche » propose de modifier cette note.
- « Lis cette capture et propose une note de synthèse et les tâches qui en découlent. »
  L’assistant relève les détails visibles et s’appuie dessus pour rédiger les brouillons.
  Tu peux aussi envoyer une image seule pour obtenir sa lecture et d’éventuelles propositions.
  Par défaut, le brouillon affiche le nom des images lues dans le message. Pour reprendre une
  image envoyée plus tôt et encore disponible dans le contexte, indique son nom dans ta demande.
  Au clic sur **Appliquer**, WorkLogs ajoute les fichiers d’origine aux pièces jointes de la note
  créée ou de la note principale de la tâche.
- Joins une capture et indique le résultat recherché, par exemple « Modifier la page Devis,
  séparer les devis et alléger le volet repliable ». L’assistant s’appuie sur les détails visibles
  et propose un premier geste, les étapes suivantes et les vérifications à faire. Pour une modification
  logicielle, **Prompt pour ton agent** prépare les instructions à transmettre avec **Copier le prompt**.
  Tu peux ensuite demander de raccourcir ou de préciser ce prompt dans la même conversation.
- « Classe cette note dans Contrôles et marque-la terminée. » L’assistant peut créer et classer
  les notes et les procédures locales, changer leur date, leur statut ou leur archivage.
  Une entrée terminée reste dans le journal jusqu’à son archivage. Il peut aussi proposer de
  réécrire une entrée Markdown après en avoir lu le texte complet.
- « Retrouve la procédure de sauvegarde sur le serveur et rédige un Word dans le dossier Infra. »
  L’assistant cherche par nom dans les dossiers reliés au projet ou dans le partage entier
  si le projet n’a aucun dossier lié. Les résultats ouvrent les fichiers dans WorkLogs. Il peut créer un nouveau
  fichier Word dans un dossier trouvé. Pour qu’il puisse utiliser le texte d’un fichier Word,
  Markdown ou texte comme source, ouvre **Données envoyées au service IA** et coche
  **Autoriser l’envoi d’extraits des fichiers partagés dans cette conversation** avant d’envoyer
  le message.

Les propositions affichent les changements, le texte rédigé et, pour un Word, son chemin
de destination. **Appliquer** valide une proposition, **Tout appliquer** lance le lot et
**Ignorer** écarte une proposition. Une tâche ou une entrée modifiée entre-temps peut nécessiter
une nouvelle proposition. Le partage refuse la création si le nom du fichier est déjà pris.
Une proposition appliquée affiche un bouton pour ouvrir le résultat dans WorkLogs. Une tâche
créée donne accès à sa carte et à son brouillon lié.

Le service externe reçoit la demande, les derniers échanges de la conversation, le profil, le
projet et ses repères, le résumé des projets concernés, les catégories et des résumés des tâches,
des entrées et de leurs liens.
Quand une demande en a besoin, l’assistant peut consulter le texte d’entrées locales et les noms du partage.
Pour les documents Google associés, le fournisseur reçoit les titres et les dates.
WorkLogs extrait sur l’appareil le texte des fichiers Word, Excel et texte. **WorkLogs gratuit**
et **Gemini avec une clé personnelle** peuvent lire jusqu’à deux images PNG, JPEG ou WebP par
message. Le service WorkLogs essaie Qwen 3.8 27B chez Groq pour les images, puis les modèles
compatibles en secours. Au clic sur **Envoyer**, le Worker WorkLogs chez Cloudflare extrait le
texte des PDF avant de le transmettre au modèle.
Un PDF sans texte extractible reste joint, marqué **Non lu**. Avec une clé Groq
personnelle ou le modèle du navigateur, joins un extrait texte pour faire lire un PDF ou une image.
La mention **Extrait** indique un contenu abrégé. Les autres pièces
restent dans la conversation : le fournisseur reçoit leur nom et leur type, jamais leurs
octets. Les pièces récentes peuvent aussi servir aux réponses suivantes de la conversation.

Pour résumer la note ouverte ou une note désignée par son titre exact entre guillemets,
WorkLogs lit son texte sur l’appareil avant le premier appel au modèle. Une demande ciblée
peut ainsi tenir en un seul appel. Un message
comporte jusqu’à quatre étapes IA selon les lectures nécessaires. La phase en cours
s’affiche pendant la demande et le Markdown prend forme au fil des réponses reçues.
Déplie **Étapes de l’assistant** pour retrouver les recherches, les lectures et les
vérifications. Le plafond quotidien s’applique aux conversations en parallèle.
Si le service est indisponible ou que le plafond est atteint, l’assistant affiche les
résultats locaux et **Réessayer la demande** relance le même message.

### Gratuité et plafond quotidien

Groq passe avant Gemini, gratuitement et sans carte. **Modèles et quotas** affiche les limites
que Groq indique dans les en-têtes de ses réponses réussies ou dans ses refus de quota.
Tu peux aussi consulter les limites dans la console Groq.

Gemini Flash et Flash-Lite utilisent le **palier gratuit** de l’API Gemini, avec une clé
créée sans carte bancaire dans Google AI Studio. Ses quotas sont propres au projet Google,
repartent à **minuit heure du Pacifique** et ne sont publiés que dans AI Studio. Avec ce
palier, Google peut utiliser les demandes et réponses pour améliorer ses produits : n’y
mets pas de données sensibles.
[Limites de l’API Gemini](https://aistudio.google.com/docs/rate-limits).

Quand Google refuse, Gemma 4 prend le relais sur le compte Cloudflare qui héberge le Worker :
**10 000 neurones par jour** avec Workers Free, repartant à **minuit UTC**, refusés au-delà
sans facturation. Environ 200 appels si chaque demande utilise 4 000 jetons en entrée et 500
en sortie. [Quota de Cloudflare Workers AI](https://developers.cloudflare.com/workers-ai/platform/pricing/).
Quand tous les quotas sont atteints, l’assistant donne l’heure de retour et affiche les
résultats locaux.

Le mode **Modèle du navigateur** fonctionne sans plafond quotidien de requêtes.
Les services personnalisés choisis dans les réglages avancés ont leurs propres conditions.

Le compteur de WorkLogs apparaît dans les Paramètres et au pied de l’assistant. Le plafond
par défaut est de **150 requêtes par jour** et de 1 500 000 jetons avec le service gratuit
WorkLogs. Le plafond de WorkLogs est de **1 000 requêtes par jour** avec une clé personnelle
Groq ou Gemini, et de 50 avec un autre service externe. Un plafond déjà choisi reste en place. Tu peux régler
le nombre de requêtes de 10 à 5 000 sous **Réglages avancés**. Le plafond de jetons suit à raison
de 10 000 jetons par requête.
Le compteur local repart à minuit heure du Pacifique.

Le service externe peut atteindre sa limite avant le plafond affiché par WorkLogs.

## Projets

Les pastilles en haut à gauche filtrent **le journal et les tâches en même temps** : un clic sur
« Chantier » et l'écran entier ne parle plus que de ce chantier. Recliquer enlève le filtre ; le dernier
projet sélectionné est retenu au prochain démarrage. Si le projet a été supprimé, WorkLogs revient à
« Tout ».

Changer de projet referme l'entrée et le fichier du partage ouverts au centre : les listes et le
document affiché parlent ainsi du même projet. « Tout » les garde, puisqu'ils y restent visibles.
Un fichier du partage avec un brouillon non envoyé pose d'abord sa question (Envoyer · Garder le
brouillon ici · Annuler) ; « Annuler » laisse le projet où il était.

Les documents associés restent le contexte d'une tâche même s'ils appartiennent à un autre projet.
Supprimer une entrée Google dans WorkLogs ne supprime jamais le fichier Google distant ; cela retire
seulement sa copie locale, y compris si le fichier est déjà absent ou dans la corbeille Drive.

Les pastilles tiennent sur **une seule rangée**, quel que soit le nombre de projets : elle
défile au pavé tactile ou à la molette, et la pastille du projet filtré prend sa couleur.

**Sur téléphone**, la rangée laisse place à un seul bouton qui nomme le projet courant dans sa
couleur (« Tous les projets » sans filtre). Le toucher ouvre, depuis le bas, la **liste de tous
les projets** avec leurs tâches ouvertes : toucher un nom le choisit et referme la liste.
**Retrouver un projet** (dès huit projets) filtre au fil des lettres ; Entrée prend le premier
trouvé. **Gérer les projets**, au pied de la liste, passe à la gestion décrite ci-dessous.

**Gérer les projets** (au bout de la rangée ; au pied de la liste sur téléphone) ouvre une fenêtre
par-dessus l'écran — sous le bouton sur ordinateur, depuis le bas sur téléphone — pour en
créer, les renommer (Entrée valide, Échap annule), changer leur couleur, les supprimer. Au-delà
de sept projets, **Retrouver un projet** filtre la liste. Supprimer un projet efface son résumé
manuel. Ses entrées et ses tâches restent accessibles sans projet.

### Résumé du contexte

Dans **Gérer les projets**, clique sur **Contexte** sur la ligne du projet. Colle les passages
utiles de ton `AGENTS.md` ou `CLAUDE.md`, **importe un fichier .md** en entier avec le
bouton **Importer un .md** (lecture sur ton appareil, sans limite de taille), ou écris
tes propres consignes.
Indique l’objectif, les outils, les décisions durables et les règles à respecter. Tu peux
conserver les titres et les listes Markdown. Évite les secrets et les clés d’accès.
Clique sur **Enregistrer**.

**Activité récente** se recalcule localement à partir des tâches, notes et procédures du projet.
Les tâches importantes et les notes épinglées gardent une place aux côtés des dernières
modifications. WorkLogs privilégie les phrases qui signalent une décision, un objectif ou un
blocage dans le début des notes. Il ne modifie jamais tes consignes. **Copier le tout** permet
de partager le texte et l’activité avec un agent externe de ton choix.

Le texte manuel, sans limite de taille, fait partie des sauvegardes et de la
synchronisation Drive si tu l’utilises. L’activité récente est recalculée à chaque
demande IA du projet — créer une tâche ou une note suffit — et elle les accompagne même
sans texte manuel ; un résumé renseigné ajoute tes consignes durables au même envoi.
Pour cibler un projet depuis **Tout**, écris par exemple « Prépare un prompt pour la
page devis du projet MM » : l’assistant reçoit alors le contexte du projet nommé.
La mise en page, les fusions, le suivi automatique et les actions de planification
conservent leur sélection de sources et ne reçoivent que les repères manuels en
complément. Vider le champ et enregistrer retire le résumé manuel ; l’activité, elle,
reste consultable dans le projet et continue d’alimenter les demandes du projet.

### Consulter et agir sur GitHub

Dans **Panneaux latéraux**, active **GitHub**, puis sélectionne un projet. Si besoin, relie le
dépôt avec son nom `propriétaire/dépôt` ou son adresse GitHub. Le bouton **Compte GitHub**
permet de choisir ou de connecter un compte GitHub CLI.

Sur ordinateur, les demandes IA du projet incluent la description du dépôt, les noms
à la racine, les branches distantes et le README. L’assistant lit les fichiers et les
dossiers que tu nommes. Il peut aussi parcourir toutes les pages des rubriques
demandées (PR, tickets, commits, GitHub Actions et versions publiées).

- « Lis `package.json`, `web/src/lib.ts` et `api/src/app.js`. Que contient `web/src/` ? »
- « Liste les PR ouvertes et les 15 derniers commits. »
- « Analyse le diff de la PR #42. » Tu peux aussi joindre son lien.
- « Relis le commit `7fb412c` » ou « Analyse le diff du dernier commit ».
- « Compare `main...feat/essai` » pour examiner les changements de la branche.

L’assistant n’écrit rien sur GitHub. Avec ton compte GitHub CLI, les contenus demandés
peuvent venir de dépôts privés. Ils sont transmis au service IA choisi. Pour les gros
volumes, l’assistant peut solliciter le service WorkLogs en plusieurs fois puis faire
une synthèse. Chaque appel distant compte dans ton quota. Les contraintes de taille et
de disponibilité de GitHub et du modèle restent applicables. La PWA n’a pas accès à
GitHub CLI.

Les cinq rubriques affichent les pull requests, les Actions, les issues, les commits et les
versions. La recherche porte sur les éléments chargés dans la rubrique. Elle retrouve notamment
un titre, un numéro, un auteur, une branche ou une étiquette. Le filtre **Tous les états** permet
par exemple de ne voir que les PR fusionnées ou les Actions échouées.

Une carte de PR montre ses branches, son état, l'état de la CI et la décision de revue quand
GitHub les fournit. **Détails** affiche la description, les vérifications, les revues et les fichiers
modifiés. Le titre ouvre l'élément sur GitHub. Le bouton de copie place son adresse dans le
presse-papiers. **Tâche** suit une PR ou une issue ouverte dans le journal de travail.

Sur une PR ou une issue, **Commenter** ouvre un champ Markdown. **Publier le commentaire**
envoie le texte avec le compte GitHub sélectionné. WorkLogs affiche un lien vers le commentaire
une fois publié et conserve le brouillon si l’envoi échoue.

Dans **Détails** d’une PR ouverte, choisis **Fusionner** ou **Fusionner et compacter** selon les
méthodes permises par le dépôt, puis vérifie la branche cible et confirme. La seconde méthode
regroupe les commits de la PR en un seul. Si la PR a changé entre-temps, actualise-la avant de
confirmer à nouveau. GitHub applique les permissions et les règles de protection de la branche.

## Procédures

Le bouton **Procédures** de l'en-tête affiche une sidebar dédiée, à droite des
tâches : elle rassemble les modes d'emploi du projet sélectionné avec leurs
pièces jointes. Une procédure est un document comme un autre (même éditeur,
mêmes fichiers, mêmes sauvegardes), simplement aiguillé ici par son type.
**Nouvelle procédure** en crée une déjà rattachée au projet filtré ; chaque ligne
a son **＋ Fichier** pour joindre sans ouvrir l'éditeur ; cliquer son titre
l'ouvre au centre **en lecture**, **Modifier** l'ouvre **en écriture** ; cliquer un
fichier ouvre son aperçu, où **Télécharger** reste disponible. Chaque fichier porte le
pictogramme de son type (W, X, PDF, IMG…) et une pastille qui dit où il est (`local seul`,
`☁ Drive`). Sans filtre, toutes les
procédures s'y retrouvent, pastille projet à l'appui. Les procédures ne
figurent **pas** dans le journal (seulement dans ses archives une fois archivées,
pour pouvoir les restaurer). Comme les autres panneaux, la sidebar est toujours
dépliée quand elle est affichée, se masque par son bouton et l'état est retenu.
Changer de projet laisse le panneau **Procédures** dans l’état choisi, même quand
la première entrée affichée au centre est une procédure. Ouvrir une procédure depuis une
tâche, « Trouver la doc » ou la recherche déplie le panneau et la surligne. Tu peux
ensuite le refermer. Une procédure archivée ne déplie pas le panneau.

Comme une entrée, une procédure a ses modes **Écrire** / **Lire**. Lire montre le
document seul, sans barre d'outils ni risque de le modifier en le suivant (les liens
s'ouvrent d'un clic) ; Écrire rend la barre de mise en forme. Une procédure neuve
s'ouvre en écriture ; une procédure liée à Google Docs garde son éditeur Google.

**Bloc de code** dans une procédure : cliquer **`{ }`** dans la barre puis coller ou
taper la commande, ou taper ` ``` ` puis Entrée en début de ligne. Des lignes déjà
collées : les sélectionner puis **`{ }`** — elles forment un seul bloc.

**✨ IA › Compléter** (clé IA collée dans Paramètres) propose une procédure
**concise** à partir du titre et de ce qui est déjà écrit : une phrase d'objectif, des
étapes d'une ligne (10 au plus), prérequis et vérification seulement s'il y en a. Ce que
tu as écrit est gardé — commandes et valeurs à l'identique — et l'IA écrit « à préciser »
plutôt que d'inventer une valeur. **✨ IA › Mettre en page** corrige les fautes et range les
étapes en liste numérotée. Dans les deux cas, la proposition se relit d'abord :
**Appliquer**, **Rafraîchir** (nouvelle proposition) ou **Ignorer**. Rien ne part sans
clic. Les mêmes actions existent pour les fichiers du dossier partagé (ci-dessous).

**Tirer une procédure de son travail, avec l'IA.** Dans une entrée du journal,
**✨ IA › Créer une procédure**, et de même au pied d'une carte de tâche. L'IA (le service
réglé dans ⚙ Paramètres, gratuit et sans clé par défaut) lit l’entrée ou la tâche et ses documents
liés — et rédige un mode opératoire concis, comme ci-dessus : un titre, l'objectif, des
étapes d'une ligne (10 au plus), prérequis et vérification seulement s'il y en a ;
« à préciser » là où la source ne dit rien. La proposition se relit sur place : corriger
le titre si besoin, puis **Créer la procédure** (ou **Rafraîchir**, ou **Ignorer**). Rien
n'est créé avant. La procédure rejoint le projet de sa source et s'ouvre en lecture ;
l'entrée et la tâche ne changent pas, et la procédure ne leur est pas liée — terminer la
tâche ne l'archive donc pas. Un document Google n'est jamais envoyé à l'IA : pas de bouton
sur lui, et depuis une tâche, seul son titre part.

## Dossier partagé (le dossier du TSE)

Sous les procédures, la section **Dossier partagé** montre le dossier de l'équipe, celui du
TSE, en arbre : dossiers à onglet, fichiers avec le même pictogramme de type que les pièces
jointes ; un fichier que WorkLogs n'ouvre pas lui-même reste grisé. Sur le desktop, tape son **adresse comme sous Windows** — `\\serveur\partage` (ou
`smb://serveur/partage`, éventuellement suivie d'un sous-dossier) — puis **Se connecter** :
WorkLogs le monte comme le gestionnaire de fichiers (Nemo). S'il faut un mot de passe, c'est
la fenêtre « Authentification requise » de Nemo qui le demande (choisis « Se souvenir pour
toujours ») ; elle peut s'ouvrir derrière WorkLogs. WorkLogs ne voit jamais tes
identifiants. Si un dossier affiche **« Accès refusé »**, le partage est monté avec un compte
qui n'y a pas droit (souvent l'accès invité) : renseigne **Compte** avec celui du TSE
(`SRVMURGAT\TonNom`, même orthographe, accents compris) et reconnecte-toi ; l'adresse peut
viser directement un sous-dossier (`\\SRVMURGAT\Global\MURGAT INGENIERIE\13. SI\00. PROCEDURE`) :
la section l'ouvre alors comme racine, sans descendre dans l'arborescence. L'adresse et le
compte restent remplis pour la fois suivante (« Changer de dossier… », « Se reconnecter »),
même quand le dossier a été choisi par « ou choisir un dossier déjà monté… ». Après un redémarrage, le partage n'est plus monté : **Se reconnecter** le
remonte d'un clic. Un dossier déjà monté se choisit aussi par « ou choisir un dossier déjà
monté… ». Le choix est retenu sur cet ordinateur seulement ; la section ne lit le partage que
lorsque la colonne Procédures est affichée.

- Cliquer un fichier l'ouvre **au centre**, comme une entrée. `.txt`, `.md`, `.csv`,
  `.tsv`, **`.docx`** et **`.xlsx`** se modifient directement (grille pour les CSV et les
  classeurs : flèches, Entrée, Tab, F2, copier-coller depuis un tableur ; ＋/− ligne et
  colonne pour les CSV).
- **Documents Word** : texte, gras/italique/souligné/barré, style de paragraphe (Normal,
  Titre 1, Titre 2…), alignement, niveau de liste (Tab / Maj+Tab), texte des liens et des
  cellules de tableau. Images, champs, table des matières, zones de texte… s'affichent en
  « objet conservé » (les images se voient) : ils repartent tels quels, modifiables dans Word
  (« Ouvrir avec… »). **Image** (ou coller une capture d'écran) insère une image PNG, JPEG ou
  GIF à la place du curseur, réduite à la largeur de la page.
- Une **image** du partage (PNG, JPEG, GIF, WebP…) se voit sur place, en lecture seule.
  Seuls les paragraphes que tu as touchés sont réécrits ; le reste du fichier (styles,
  en-têtes, numérotation, images) ne change pas d'un octet. Un document en suivi des
  modifications s'ouvre en lecture seule.
- **✨ IA › Compléter** et **Mettre en page** marchent aussi sur un document Word,
  une note `.md` ou un texte `.txt` du partage, comme pour les procédures du journal : le
  titre du document (sinon le nom du fichier) et son contenu partent au service IA des
  Paramètres, la proposition se relit, puis **Appliquer** en fait ton **brouillon** — rien
  ne part sur le partage avant **Enregistrer sur le partage**. Dans un document Word, les
  images, tableaux et sommaires restent ceux du fichier (une proposition qui en perdrait un
  est refusée), un paragraphe que l'IA n'a pas changé reste tel quel, et un paragraphe neuf
  prend les styles du document (Titre 2, liste numérotée…). ↶ annule l'application.
  Inactifs quand le fichier est ouvert par un collègue.
- **Classeurs Excel** : une feuille à la fois, choisie dans la liste **Feuille** (les
  feuilles masquées y sont signalées). Les valeurs s'affichent comme dans Excel
  (`1 234,50 €`, `05/10/2026`, `12,5 %`) ; la barre « Contenu de la cellule » montre la
  valeur brute ou la formule. Tape comme dans Excel en français : `12,5`, `12,5 %`, une date
  dans une cellule de date, `'0123` pour garder un texte, `=SOMME(B2:B10)` ou
  `=SI(A1>0;"oui";"non")` pour une formule. Une formule mal écrite est signalée sous la
  grille et l'envoi attend qu'elle soit corrigée. Pour ajouter une ligne ou une colonne,
  tape dans la ligne ou la colonne libre en bas ou à droite.
  Seules les cellules que tu as tapées sont réécrites ; graphiques, mises en forme,
  validations et tableaux ne changent pas. WorkLogs ne calcule pas : les formules qui
  dépendent de tes cellules affichent leur formule jusqu'à l'ouverture dans Excel ou
  LibreOffice, qui les recalculent. Restent en lecture seule, avec leur raison quand tu
  cliques dessus : cellules fusionnées, en-têtes et totaux de tableaux, tableaux croisés,
  cellules verrouillées d'une feuille protégée, formules recopiées sur plusieurs cellules ;
  et tout un classeur à macros (`.xlsm`) ou protégé par un mot de passe de modification.
- Tes modifications s'enregistrent **seules sur cet ordinateur** (« Brouillon sur cet
  ordinateur »). Elles ne partent sur le partage qu'avec **Enregistrer sur le partage**
  ou `Ctrl+S`. Le fichier garde son encodage (Windows-1252 pour un CSV d'Excel), son
  séparateur et ses fins de ligne ; une ligne que tu n'as pas touchée ne change pas d'un
  octet.
- **Chacun son tour.** Un fichier ouvert dans Word, Excel ou LibreOffice par un collègue
  s'affiche « Lecture seule — Ouvert par Jean Dupont dans Word depuis 10h42 ». Tu peux
  quand même préparer un brouillon ; l'envoi attend que le fichier soit libre et part tout
  seul ensuite (ou **Réessayer maintenant**).
- **Rien n'est écrasé.** Si quelqu'un a enregistré le fichier pendant que tu le modifiais,
  WorkLogs ne l'écrase pas et te demande : **Garder ma version**, **Prendre la leur** ou
  **Garder les deux** (ta version est alors enregistrée à côté, sous
  « Nom (copie Ton Nom date heure) »). Les versions écartées restent sur cet ordinateur.
- **Hors ligne** (VPN coupé), les fichiers déjà ouverts restent modifiables ; l'envoi part
  au retour du partage. Un partage démonté est signalé « Non monté » : WorkLogs n'écrit
  jamais dans le dossier vide qui reste à sa place.
- Sans modification de ta part, la version d'un collègue s'affiche d'elle-même (toutes les
  5 secondes, et quand tu reviens sur la fenêtre).
- Pastilles de l'arbre : 🔒 ouvert par quelqu'un, ✎ brouillon ici, ⇡ envoi en attente,
  ⚠ conflit à régler, ↻ modifié sur le partage depuis ta dernière lecture.
- **Tu as la main** dès ta première frappe : WorkLogs pose un verrou à ton nom (réglable
  dans Paramètres › Dossier partagé) que LibreOffice et les autres WorkLogs voient. Il est
  rendu quand tu fermes le fichier, ou après 10 minutes sans frappe. Un verrou resté d'un
  collègue sans signe de vie depuis plusieurs minutes est signalé « probablement oublié » :
  **Prendre la main** le reprend (avec confirmation).
- Quitter un fichier dont le brouillon n'est pas envoyé (Fermer, une entrée, un autre
  fichier) demande : **Envoyer sur le partage**, **Garder le brouillon ici** ou **Annuler**.
- **Ouvrir avec…** (application desktop) ouvre le vrai fichier du partage dans LibreOffice
  ou l'application du système — pour ce que WorkLogs ne modifie pas (en-têtes Word, mise en
  forme Excel, autres formats). Envoie ou abandonne d'abord ton brouillon.
- Avec un projet filtré, **Relier … à un dossier…** associe le projet à un sous-dossier du
  partage. **Relier un autre dossier…** ajoute un dossier à la liste. Clique sur le dossier
  à parcourir. **Délier** retire le raccourci choisi et le dernier retrait réaffiche le partage.
  Les liens sont enregistrés sur le projet et se synchronisent par Drive. Depuis une procédure,
  choisis le dossier source ou destination lorsque le projet en a plusieurs.
- **Historique sur cet ordinateur** (sous l'éditeur) liste les versions lues, envoyées ou
  mises de côté ; **Restaurer** en fait ton brouillon, à envoyer comme d'habitude.
- **Fusionner.** Si un collègue a enregistré pendant que tu modifiais un fichier texte, un
  CSV ou un classeur Excel, et que vos modifications ne se touchent pas (des lignes, ou des
  cellules, différentes), le conflit propose **Fusionner** : les deux sont gardées et la
  version réunie part sur le partage. Sinon WorkLogs dit ce que vous avez modifié tous les
  deux (« la ligne 12 », « la cellule Suivi!B3 ») et les trois choix habituels restent.
  Pas de fusion automatique pour un document Word.
- **Chercher** : le champ « Chercher dans le partage » trouve un fichier ou un dossier par
  son nom, au fond de l'arborescence (sans casse ni accents : `procedure` trouve
  « 00. PROCEDURE »). Un fichier s'ouvre ; un dossier se déplie dans l'arbre. Les dossiers
  fermés à ton compte sont passés (et comptés).
- **＋ Nouveau fichier…** crée un document Word, un classeur Excel, une note Markdown, un
  texte ou un CSV dans le dossier choisi (la racine, ou un dossier que tu as déplié). Il est
  créé tout de suite sur le partage et s'ouvre au centre ; un nom déjà pris est refusé, rien
  n'est écrasé. Le document Word commence par son nom en Titre 1, le classeur a une feuille
  « Feuil1 ».
- **＋ Depuis une procédure…** envoie une procédure locale (celle hors du partage, de la
  colonne Procédures) vers le TSE, dans le dossier choisi (la racine, ou un dossier déplié —
  le même « Dans » que ci-dessus). **Format au choix** : Document Word (`.docx`, par défaut),
  Note Markdown (`.md`) ou Texte (`.txt`) ; le Word reprend le titre en Titre 1, les sections,
  les puces et les numéros écrits, lisible dans Word comme dans l'éditeur WorkLogs. Créé tout
  de suite sur le partage, ouvert au centre ; un nom déjà pris est refusé, rien n'est écrasé.
  Copie par défaut ; cocher **« Supprimer la procédure locale après l'envoi »** en fait un
  déplacement. Seul le texte part — les pièces jointes restent sur la procédure d'origine.
- **Supprimer** : la ✕ de l'arbre, ou **Supprimer du partage** dans l'éditeur, retire le
  fichier du partage aussitôt, pour toute l'équipe (avec confirmation). Rien n'est
  supprimé sans avoir été vu : si un collègue a enregistré le fichier depuis ta dernière
  lecture, WorkLogs refuse et te fait rouvrir le fichier ; avec un brouillon non envoyé,
  un envoi en attente, un conflit ou un fichier ouvert par un collègue, il le dit et ne
  supprime rien. L'historique gardé sur cet ordinateur reste.
- **Dossiers** : **＋ Nouveau dossier…** crée un dossier dans la racine ou un dossier
  déplié ; il s'ouvre aussitôt, et **＋ Nouveau fichier…** y crée le fichier suivant. Le
  bouton **⋯** d'un dossier propose :
  - **Renommer** : le nom se change dans la ligne (Entrée valide, Échap annule). Rien n'est
    remplacé : un nom déjà pris est refusé. Ce que WorkLogs garde du dossier le suit
    (historique, projet relié, fichier ouvert au centre). Refusé tant qu'un fichier du
    dossier a un brouillon non envoyé, un envoi en attente ou un conflit, ou qu'un collègue
    l'a ouvert (Word, Excel, LibreOffice, un autre WorkLogs) — WorkLogs dit lequel.
  - **Supprimer…** : WorkLogs fait d'abord le bilan, puis demande « Supprimer le dossier
    « Archives » et tout son contenu (12 fichiers et 2 sous-dossiers) ? ». Seul ce
    contenu-là part : si quelque chose a changé ou est arrivé entre-temps, rien n'est
    supprimé (ou la suppression s'arrête et dit ce qui est déjà parti). Chaque fichier
    supprimé reste gardé sur cet ordinateur. Mêmes refus que pour renommer ; un dossier
    qui contient un lien, un dossier caché, plus de 300 fichiers ou 100 dossiers, ou plus
    de 200 Mo, se supprime depuis Windows.
- **Hors ligne**, l'arbre reste celui que tu as vu en dernier (« Hors ligne — liste vue à
  10h42 ») : les fichiers gardés sur cet ordinateur s'ouvrent, les autres sont grisés. La
  recherche cherche alors dans ces listes.

Limite à connaître : Word et Excel **ne voient pas** que tu modifies un fichier dans
WorkLogs (ils ignorent les verrous des autres applications). Rien n'est perdu pour autant :
si un collègue enregistre avant toi, ton envoi te demande quoi faire.

**Sur le téléphone (PWA)**, le dossier des procédures passe par le **relais du bureau** (la VM,
jointe par Tailscale) : Paramètres › Dossier partagé du TSE, l'adresse du relais, sans code
(installation : `docs/09-RELAIS.md`). Ensuite tout est pareil : lire, modifier, créer,
envoyer, conflits. Tailscale doit être allumé sur le téléphone. L'adresse est gardée dans le
compte Google : connecté, un téléphone qui l'a perdue la retrouve tout seul.

## Retrouver

La recherche en haut cherche dans les **titres et le corps** des entrées, et dans les titres des
tâches. Elle se combine avec le filtre projet.

## Installer sur mobile (PWA)

Sur Android, ouvre l'URL de la PWA dans Chrome puis « Ajouter à l'écran d'accueil » :
l'application s'ouvre en plein écran, fonctionne hors-ligne (coquille en cache) et se met
à jour toute seule au rechargement suivant. Aucun compte requis : sans connexion Google,
les données restent sur l'appareil ; connecté à Google, tout suit par Drive (voir « Gérer Google Drive »).

## Gérer Google Drive

Le bouton **⚙ Paramètres** (en-tête) mène à **Gérer Google Drive**, qui ouvre un dialogue dédié :
configuration OAuth, connexion, choix des fichiers autorisés, sauvegardes, pièces jointes, boîte mobile
et déconnexion. Création, recherche et ouverture des documents sont dans **Documents Google**.
Le dialogue est au premier plan ; fermer le dialogue ne ferme pas le document actuellement
ouvert au centre.

**Le menu du compte** (en haut à droite, à la place de ⚙) : déconnecté, il ouvre les
**Paramètres** et propose **Se connecter avec Google** ; connecté, il montre ta photo, ton
e-mail et l'état de synchro, et donne accès à **Documents Google**, **Synchroniser
maintenant**, **Paramètres**, **Changer de compte** et **Se déconnecter**.

**Synchronisation automatique.** Connecté au même compte sur le PC et le téléphone, tout suit
tout seul : à la première connexion d'un appareil, la sauvegarde du compte est chargée ;
ensuite chaque modification part quelques secondes après, et ce que l'autre appareil a
changé arrive dans la minute (ou au retour sur l'onglet). Rien n'est écrasé : chaque note,
tâche ou projet garde sa version la plus récente, et une suppression se propage.

**Documents Google** (menu du compte) : la liste des documents autorisés pour WorkLogs,
avec pour chacun **Ouvrir**, un choix de **projet**, et 🗑 (**corbeille Google Drive**,
récupérable 30 jours ; la copie dans WorkLogs est retirée). On y crée aussi un Google Docs.
Un document qui n'y est pas encore — partagé avec toi, ou créé hors de WorkLogs : **Autoriser
d'autres documents** ouvre le sélecteur Google dans le navigateur ; choisis-en un ou plusieurs,
la liste se met à jour toute seule au retour. Un document créé dans WorkLogs reste visible même
si Google Drive met quelques instants à l'indexer.
**Ouvrir** bascule le filtre sur le projet du document, comme une carte de tâche ; le journal
et le document affiché parlent alors du même projet.

**Pièces jointes et Drive.** Connecté, chaque fichier joint (procédures comprises) part dans
le dossier `WorkLogs/Pièces jointes` de ton Drive quelques secondes après l'ajout, et reste
aussi sur l'appareil ; badge **☁ Drive**. Sans connexion, il reste sur l'appareil (**local
seul**). Cliquer un fichier le télécharge ; s'il n'est pas encore sur cet appareil mais sur
Drive, il est rapatrié automatiquement.

**Tableurs et autres formats** (`.ods`, `.xlsx`, `.docx`…) : dans l'aperçu, **Ouvrir avec…**
les confie à ton application (LibreOffice sur le PC, en lecture seule — « Enregistrer sous »
puis rejoins la version modifiée ; sur le téléphone, choix de l'application), et **Ouvrir
dans Drive** les affiche dans Google Drive quand ils y sont déjà.

**Supprimer une pièce jointe** : ✕ à côté du fichier, dans la colonne Procédures comme dans
n'importe quelle entrée (y compris un document Google ouvert dans l'éditeur intégré). Après
confirmation, le fichier disparaît de WorkLogs et de tes autres appareils ; son exemplaire
Google Drive part à la corbeille (récupérable 30 jours), sauf si une copie locale d'entrée
utilise encore le même fichier.

**Se connecter avec Google** suffit (desktop comme mobile) : rien à configurer, la connexion
reste facultative et le compte connecté s'affiche en haut du dialogue. Sur mobile, WorkLogs
renouvelle normalement la session en arrière-plan : il n'est pas nécessaire de se reconnecter
à chaque heure. Si Google ne fournit pas de jeton de renouvellement pour une ancienne
autorisation, **Reprendre la session Google** reste proposé, sans ressaisir le compte.
**Utiliser mon propre client OAuth** reste possible pour qui a son projet Google Cloud.

Dans **Sauvegardes WorkLogs**, **Sauvegarder dans Google Drive** maintient un seul fichier JSON
canonique (`WorkLogs backup.json`) : une nouvelle sauvegarde remplace la précédente et les anciennes
copies sont placées à la corbeille. Le fichier est lisible par une autre installation WorkLogs
connectée au même compte. **Restaurer** demande confirmation puis remplace les projets, entrées,
tâches, associations et liens Google locaux de manière transactionnelle. Le JSON contient les
métadonnées des pièces jointes, mais pas leurs octets : les fichiers locaux devront être récupérés
avec `./scripts/backup.sh` si on veut les déplacer aussi. Les boîtes mobiles restent séparées, car
elles attendent une fusion explicite sur le PC.

## Sauvegarder

| Quoi | Comment | Quand |
|---|---|---|
| Copie complète (base + fichiers joints) | `./scripts/backup.sh` | avant toute manipulation risquée, et chaque vendredi |
| Export lisible (JSON) | bouton **Exporter** (hors connexion Google) | pour archiver ou relire ailleurs |
| Sauvegarde JSON Drive | **Gérer Google Drive → Sauvegardes WorkLogs** | pour restaurer sur un autre PC du même compte |

La sauvegarde atterrit dans `~/WorkLogs-backups/worklogs-AAAAMMJJ-HHMMSS/`.

## Ce que l'app ne fait pas — et c'est voulu

Pas de compte WorkLogs (Google reste facultatif), pas d'écriture à plusieurs en même temps (le dossier partagé, c'est chacun son
tour), pas de synchronisation avec un agenda externe, pas d'application mobile native (la PWA en tient lieu), pas de rappel
sonore, pas de recherche plein texte avancée. Chaque ajout de ce genre
ramènerait un onglet ; le raisonnement est dans `05-DECISIONS.md`.
