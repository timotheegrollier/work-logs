import { app, BrowserWindow, dialog, ipcMain, Menu, protocol, safeStorage, session, shell } from 'electron';
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startDesktopServer } from './server.mjs';
import { createGoogleClient, readDefaultClient } from './google.mjs';
import { installGoogleView } from './google-view.mjs';
import { launchDetached, prepareOpenCopy, REFUSED } from './open-file.mjs';
import { relaunchApp } from './relaunch.mjs';
import { addressFromPath, connectShare, findFileManager } from './shared-mount.mjs';
import { checkForUpdate, hasPackageKit, hasPkexec, installedVersionCommand, installKind, installedMatches, isAuthorizationFailure, isNewer, logUpdateEvent, packageManager, parseManagerProgress, pkconProbeOutcome, pkconRefreshArgs, pkconUpdatesArgs, privilegedInstallCommand, releaseAgeMinutes, repoHint, shouldOfferUpdate, startPoll } from './update.mjs';
// electron-updater est CommonJS : contournement ESM documenté
// (electron-builder#7976) — destructurer après import par défaut.
import electronUpdater from 'electron-updater';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/**
 * Tout dialogue natif passe par ici. Après un `showMessageBoxSync`, la fenêtre
 * reste à `webContents.isFocused() === false` et **rien ne le rétablit** : les
 * frappes de l'utilisateur, qui passent par le serveur graphique, tombent alors
 * dans le vide. Cliquer ailleurs n'y change rien, seul un redémarrage débloque.
 * Mesuré sur Mint le 2026-09-14. Les tests automatisés ne le voyaient pas :
 * Playwright injecte les événements clavier et court-circuite cette couche.
 */
function ask(window, options) {
  const choice = dialog.showMessageBoxSync(window, options);
  if (window && !window.isDestroyed()) {
    window.focus();
    window.webContents.focus();
  }
  return choice;
}
const origin = 'worklogs://app';
app.setName('worklogs');
const profileDir = process.env.WORKLOGS_PROFILE_DIR || path.join(app.getPath('appData'), 'worklogs');
fs.mkdirSync(profileDir, { recursive: true });
app.setPath('userData', profileDir);
const dataDir = process.env.WORKLOGS_DATA_DIR || path.join(
  process.env.XDG_DATA_HOME || path.join(app.getPath('home'), '.local', 'share'), 'worklogs',
);

// Une origine stable conserve notamment le thème entre deux lancements.
protocol.registerSchemesAsPrivileged([{
  scheme: 'worklogs', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true },
}]);

let window;
let backend;
let google;
let googleView;
let stopping = false;
let closePending = false;
let closeTimer;
// Version refusée via « Plus tard » : on ne la repropose qu'à la suivante.
// Mise à jour système en cours : le polling ne doit pas doubler la proposition.
let dismissedVersion = null;
let systemUpdating = false;
let pollStop = null;

function external(url) {
  if (/^https?:\/\//i.test(url)) void shell.openExternal(url);
}

/** Journal des vérifications : sans lui, un échec silencieux est indiagnosticable. */
function logUpdate(message) {
  logUpdateEvent(dataDir, message);
}

/** Pousse l'avancement vers la barre de progression de l'interface. */
function sendProgress(payload) {
  if (window && !window.isDestroyed()) window.webContents.send('worklogs:update-progress', payload);
}

/**
 * Electron ne décode pas filename/filename* (RFC 6266) pour les téléchargements
 * servis par un protocole personnalisé : le nom suggéré retombe sur « download ».
 * L’en-tête est pourtant correct (cf. attachmentHeader côté API) ; on le relit
 * nous-mêmes pour corriger le nom proposé dans le dialogue d’enregistrement.
 */
function suggestedFilename(item) {
  const header = item.getContentDisposition();
  const star = /filename\*\s*=\s*UTF-8''([^;]+)/i.exec(header || '');
  if (star) {
    try { return decodeURIComponent(star[1]); } catch { /* nom mal encodé : on garde le repli */ }
  }
  const plain = /filename\s*=\s*"([^"]*)"/i.exec(header || '');
  return plain ? plain[1] : item.getFilename();
}

/**
 * Vérifie les mises à jour à l'ouverture, puis en tâche de fond toutes les
 * POLL_INTERVAL_MS : une nouveauté est proposée dès qu'elle est vue, pas
 * seulement au lancement. Silencieux si à jour, hors ligne, ou version déjà
 * refusée — le démarrage et l'usage n'attendent jamais.
 */
async function notifyUpdateIfAvailable({ force = false } = {}) {
  // Coupe-circuit pour les tests e2e : pas de réseau pendant la recette.
  // Hors paquet (dev) : rien à mettre à jour.
  if (process.env.WORKLOGS_SKIP_UPDATE_CHECK === '1' || !app.isPackaged) return;
  logUpdate(`check (${force ? 'manuel' : 'auto'}) : version ${app.getVersion()}`);
  if (installKind() === 'appimage') {
    await updateAppImage(force);
    return;
  }
  await offerSystemOrManualUpdate(force);
}

/**
 * AppImage : vraie mise à jour sur place via electron-updater (téléchargement
 * différentiel grâce au blockmap publié avec la release). Consentement explicite
 * avant le téléchargement, redémarrage proposé une fois prête. En cas d'échec,
 * repli sur le dialogue de téléchargement manuel.
 */
async function updateAppImage(force = false) {
  const { autoUpdater } = electronUpdater;
  try {
    autoUpdater.autoDownload = false;
    const found = await autoUpdater.checkForUpdates();
    const next = found?.updateInfo?.version;
    logUpdate(next ? `trouvé : ${next}` : 'à jour (electron-updater)');
    if (!next || !shouldOfferUpdate(next, app.getVersion(), force ? null : dismissedVersion)) return;
    const download = ask(window, {
      type: 'info', title: 'WorkLogs', buttons: ['Mettre à jour', 'Plus tard'],
      defaultId: 0, cancelId: 1,
      message: `WorkLogs ${next} est disponible (tu as la ${app.getVersion()}).`,
      detail: 'Seuls les blocs modifiés sont téléchargés, puis l’application redémarre sur la nouvelle version.',
    });
    if (download !== 0) {
      dismissedVersion = next;
      sendProgress({ phase: 'idle' });
      return;
    }
    const onProgress = (info) => sendProgress({
      phase: 'download',
      percent: Math.max(0, Math.min(100, Math.round(info.percent))),
      label: `Mise à jour ${next} — téléchargement`,
    });
    autoUpdater.on('download-progress', onProgress);
    try {
      await autoUpdater.downloadUpdate();
    } finally {
      autoUpdater.removeListener('download-progress', onProgress);
    }
    sendProgress({ phase: 'done' });
    const restart = ask(window, {
      type: 'info', title: 'WorkLogs', buttons: ['Redémarrer', 'Plus tard'],
      defaultId: 0, cancelId: 1,
      message: `WorkLogs ${next} est prête.`,
      detail: 'Redémarre pour basculer sur la nouvelle version.',
    });
    if (restart === 0) autoUpdater.quitAndInstall(false, true);
    else dismissedVersion = next;
  } catch (error) {
    logUpdate(`erreur electron-updater : ${String(error?.message || error).slice(0, 200)}`);
    await offerSystemOrManualUpdate(force);
  }
}

/**
 * Paquet système (deb/rpm) : si PackageKit est là, un clic suffit — polkit
 * demande le mot de passe, le gestionnaire installe, on propose de relancer.
 * Sinon, consigne dnf/apt + page de release (comportement historique).
 */
async function offerSystemOrManualUpdate(force = false) {
  const found = await checkForUpdate({
    currentVersion: app.getVersion(),
    onError: (message) => logUpdate(`échec : ${message}`),
  });
  if (!found) {
    logUpdate('à jour ou injoignable (GitHub)');
    if (force && window && !window.isDestroyed()) {
      ask(window, {
        type: 'info', title: 'WorkLogs', buttons: ['Fermer'],
        message: `WorkLogs ${app.getVersion()} est à jour.`,
        detail: 'Vérifié à l’instant. Détail des vérifications : ~/.local/share/worklogs/update.log.',
      });
    }
    return;
  }
  logUpdate(`trouvé : ${found.version}`);
  if (!force && dismissedVersion === found.version) return;
  if (!window || window.isDestroyed()) return;
  if (installKind() === 'system' && hasPackageKit() && hasPkexec() && !systemUpdating) {
    await offerSystemUpdate(found);
    return;
  }
  await fallbackNotify(found);
}

async function offerSystemUpdate(found) {
  const next = found.version;
  const choice = ask(window, {
    type: 'info', title: 'WorkLogs', buttons: ['Mettre à jour maintenant', 'Plus tard'],
    defaultId: 0, cancelId: 1,
    message: `WorkLogs ${next} est disponible (tu as la ${app.getVersion()}).`,
    detail: 'Installation par le gestionnaire de paquets : ton mot de passe sera demandé une fois, puis tu redémarres l’application.',
  });
  if (choice !== 0) {
    dismissedVersion = next;
    return;
  }
  systemUpdating = true;
  sendProgress({ phase: 'download', label: `Mise à jour ${next} — préparation` });
  // Pré-vol en deux temps, prouvé en conteneur Fedora : `refresh force`
  // recharge vraiment les métadonnées (`get-updates`, même avec `--cache-age 1`,
  // relit sinon un cache périmé), puis `get-updates` dit CE qui serait installé.
  // Si le candidat n'est pas la version attendue, on s'arrête AVANT de toucher
  // au système — jamais d'install aveugle.
  const refreshed = await runCommand('pkcon', pkconRefreshArgs());
  if (refreshed.code !== 0) logUpdate(`refresh PackageKit : ${refreshed.output.trim().split('\n').slice(-1)[0]?.slice(0, 200)}`);
  const probe = await runCommand('pkcon', pkconUpdatesArgs());
  const outcome = pkconProbeOutcome({ code: probe.code, output: probe.output, expected: next });
  const hint = repoHint(packageManager());
  logUpdate(`pré-vol PackageKit : ${outcome.candidate ?? (outcome.probeFailed ? 'aucune mise à jour listée (code ' + probe.code + ')' : 'aucune mise à jour listée')}`);
  if (outcome.decision !== 'ready') {
    systemUpdating = false;
    sendProgress({ phase: 'idle' });
    // Sans candidat, on ne tente **jamais** l'installation : elle échouerait.
    // C'est ce qui cassait Mint, où `get-updates` sort en 5 faute de dépôt apt.
    if (outcome.decision === 'none') {
      await fallbackNotify({ version: next, url: found.url, publishedAt: found.publishedAt });
      return;
    }
    // Candidat différent : dépôt en retard. Fréquent dans les minutes qui
    // suivent une release, le temps que le workflow et Pages passent.
    const age = releaseAgeMinutes(found.publishedAt);
    const fresh = age !== null && age < 20
      ? ` La ${next} est sortie il y a ${age} min : le dépôt la reçoit dans quelques minutes, réessaie ou clique la pastille de version.`
      : '';
    ask(window, {
      type: 'warning', title: 'WorkLogs', buttons: ['Compris'],
      message: `Le gestionnaire propose la ${outcome.candidate} au lieu de la ${next}.`,
      detail: `Ses métadonnées sont périmées malgré le rechargement.${fresh} Sinon, mets à jour à la main : ${hint.update}.`,
    });
    return;
  }
  const failure = await runSystemUpdate(next);
  // Le cache du gestionnaire peut mentir : on ne propose le redémarrage que si la
  // version sur disque est vraiment celle attendue. Sinon, erreur explicite
  // au lieu d'un faux succès suivi d'un « downgrade » apparent.
  const installed = installedSystemVersion();
  systemUpdating = false;
  if (failure || !installedMatches(installed ?? '', next)) {
    // Refus d'autorisation : cas distinct d'un dépôt en retard, et le seul que
    // l'utilisateur peut corriger lui-même. Le nommer évite de le laisser
    // chercher du côté du dépôt — mais seulement quand c'en est vraiment un.
    const denied = failure?.denied === true;
    ask(window, {
      type: 'error', title: 'WorkLogs', buttons: ['Compris'],
      message: denied
        ? 'Mise à jour refusée : autorisation administrateur non accordée.'
        : failure?.reason ?? `La version installée (${installed ?? 'illisible'}) n’est pas la ${next}.`,
      detail: denied
        ? `Installer une mise à jour système demande ton mot de passe. Réessaie et saisis-le dans la fenêtre d’authentification, ou mets à jour en console : ${hint.update}.`
        : `Le gestionnaire a servi une version périmée. Relance la vérification ou mets à jour à la main : ${hint.update}.`,
    });
    return;
  }
  const restart = ask(window, {
    type: 'info', title: 'WorkLogs', buttons: ['Redémarrer', 'Plus tard'],
    defaultId: 0, cancelId: 1,
    message: `WorkLogs ${next} est installée.`,
    detail: 'Redémarre pour basculer sur la nouvelle version.',
  });
  if (restart === 0) {
    relaunchApp({ app });
    app.quit();
  }
}

/** Version du paquet système installé, ou null si illisible. */
function installedSystemVersion() {
  // rpm sur Fedora, dpkg-query sur Debian/Mint : sans ce second cas, la
  // vérification d'après installation échouait toujours hors RPM.
  const { file, args } = installedVersionCommand(packageManager());
  try {
    return execFileSync(file, args, { encoding: 'utf8' }).trim() || null;
  } catch {
    return null;
  }
}

/**
 * Installe la mise à jour : `pkexec` demande l'autorisation à l'agent polkit de
 * la session, puis apt/dnf installe en root. Pousse la phase vers l'interface au
 * fil de la sortie. Résout vers null si OK, sinon `{ reason, denied }`.
 */
async function runSystemUpdate(next) {
  const manager = packageManager();
  const { file, args } = privilegedInstallCommand(manager);
  const { code, output } = await runCommand(file, args, (cumulative) => {
    const progress = parseManagerProgress(cumulative);
    if (!progress) return;
    sendProgress({
      phase: progress.phase,
      label: `Mise à jour ${next} — ${progress.phase === 'download' ? 'téléchargement' : 'installation'}`,
    });
  });
  if (code === 0) {
    sendProgress({ phase: 'done' });
    logUpdate(`installation ${manager} : succès (${next})`);
    return null;
  }
  sendProgress({ phase: 'error' });
  const denied = isAuthorizationFailure({ code, output });
  const reason = output.trim().split('\n').slice(-3).join(' ').slice(0, 300) || `code ${code}`;
  // Sans cette ligne, le journal s'arrêtait au pré-vol : impossible de savoir si
  // l'installation avait réussi, échoué, ou attendait une autorisation.
  logUpdate(`installation ${manager} : échec (code ${code})${denied ? ' — autorisation refusée' : ''} — ${reason}`);
  return { reason, denied };
}

/** Lance une commande, cumule sa sortie, résout `{ code, output }` sans jamais rejeter. */
function runCommand(file, args, onChunk = null) {
  return new Promise((resolve) => {
    // Entrée standard fermée : ni pkcon ni apt ne doivent croire qu'un terminal
    // les écoute. L'ancienne version tenait stdin ouverte pour répondre « y » à
    // la confirmation de pkcon — elle n'a jamais pu fonctionner, pkcon exige un
    // vrai terminal (voir privilegedInstallCommand).
    const child = spawn(file, args, { stdio: ['ignore', 'pipe', 'pipe'] });
    let output = '';
    const collect = (chunk) => {
      output += chunk;
      if (onChunk) {
        try {
          onChunk(output);
        } catch { /* la progression ne doit jamais casser la transaction */ }
      }
    };
    child.stdout.on('data', collect);
    child.stderr.on('data', collect);
    child.on('error', (error) => {
      resolve({ code: -1, output: String(error.message || error).slice(0, 300) });
    });
    child.on('close', (code) => {
      resolve({ code: code ?? -1, output });
    });
  });
}

async function fallbackNotify(found) {
  const kind = installKind();
  // Paquet système (deb/rpm) : la mise à jour passe par le gestionnaire de
  // paquets, pas par un téléchargement manuel — root oblige.
  const manager = packageManager();
  const hint = repoHint(manager);
  const detail = kind === 'system'
    ? (manager
      ? `Si le dépôt WorkLogs est activé : « ${hint.update} ». Sinon, active-le une fois — ${hint.enable} — ou télécharge le paquet.`
      : 'Mets à jour via ton gestionnaire de paquets, ou télécharge le paquet.')
    : 'Le téléchargement s’ouvre dans ton navigateur : installe le paquet, puis relance l’application.';
  const choice = ask(window, {
    type: 'info', title: 'WorkLogs', buttons: ['Télécharger la mise à jour', 'Plus tard'],
    defaultId: 0, cancelId: 1,
    message: `WorkLogs ${found.version} est disponible (tu as la ${app.getVersion()}).`,
    detail,
  });
  if (choice === 0) external(found.url);
  else dismissedVersion = found.version;
}

async function finishClose(error) {
  clearTimeout(closeTimer);
  if (error && window && !window.isDestroyed()) {
    // Toujours une sortie : le brouillon fautif peut appartenir à un éditeur déjà
    // quitté, qu'aucun retour à l'écran ne permet de corriger.
    const choice = ask(window, {
      type: 'error', title: 'WorkLogs', buttons: ['Revenir à WorkLogs', 'Fermer sans enregistrer'],
      defaultId: 0, cancelId: 0,
      message: 'Une modification n’a pas pu être enregistrée.',
      detail: `${String(error).slice(0, 1000)}\n\nFermer sans enregistrer abandonne cette modification.`,
    });
    if (choice !== 1) { closePending = false; return; }
  }
  // Une vue Google en défaut ne doit pas retenir la fenêtre : on ferme quand même.
  if (googleView && !await googleView.close().catch(() => true)) { closePending = false; return; }
  if (window && !window.isDestroyed()) window.destroy();
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (window?.isMinimized()) window.restore();
    window?.focus();
  });
  app.on('window-all-closed', () => app.quit());
  app.on('will-quit', (event) => {
    google?.close();
    if (!backend || stopping) return;
    event.preventDefault();
    stopping = true;
    backend.close().then(() => app.quit()).catch((error) => {
      console.error(error);
      app.exit(1);
    });
  });

  // Ne pas attendre ready au niveau supérieur d’un module ESM : Electron
  // attend lui-même la fin du module avant d’émettre cet événement.
  void app.whenReady().then(async () => {
    try {
      google = createGoogleClient({ profileDir, secureStorage: safeStorage, openExternal: (url) => shell.openExternal(url),
        defaultClient: readDefaultClient({ file: path.join(root, 'desktop', 'google-default.json') }) });
      backend = await startDesktopServer({ dataDir, staticDir: path.join(root, 'web', 'dist'), google });
      const browserSession = session.defaultSession;
      browserSession.setPermissionRequestHandler((_contents, _permission, callback) => callback(false));
      browserSession.setPermissionCheckHandler(() => false);
      browserSession.on('will-download', (_event, item) => {
        item.setSaveDialogOptions({ defaultPath: path.join(app.getPath('downloads'), suggestedFilename(item)) });
      });
      browserSession.protocol.handle('worklogs', async (request) => {
        const url = new URL(request.url);
        if (url.host !== 'app') return new Response('Adresse inconnue', { status: 404 });
        const headers = new Headers();
        if (request.headers.has('content-type')) headers.set('content-type', request.headers.get('content-type'));
        headers.set('x-worklogs-token', backend.token);
        return fetch(backend.origin + url.pathname + url.search, {
          method: request.method, headers,
          ...(request.method !== 'GET' && request.method !== 'HEAD' ? { body: await request.arrayBuffer() } : {}),
        });
      });
      Menu.setApplicationMenu(null);
      window = new BrowserWindow({
        title: 'WorkLogs', width: 1440, height: 950, minWidth: 900, minHeight: 620,
        show: false, backgroundColor: '#0c1017', icon: path.join(root, 'desktop', 'icon.png'),
        webPreferences: {
          preload: path.join(root, 'desktop', 'preload.cjs'),
          nodeIntegration: false, contextIsolation: true, sandbox: true,
        },
      });
      googleView = installGoogleView(window);
      window.once('ready-to-show', () => {
        window.maximize();
        window.show();
        void notifyUpdateIfAvailable();
        // Puis en tâche de fond : une release publiée pendant l'usage est
        // proposée sans attendre la prochaine ouverture.
        pollStop ??= startPoll({ tick: () => notifyUpdateIfAvailable() });
      });
      window.webContents.setWindowOpenHandler(({ url }) => {
        external(url);
        return { action: 'deny' };
      });
      window.webContents.on('will-navigate', (event, url) => {
        if (new URL(url).origin !== new URL(origin).origin || !url.startsWith(origin + '/')) {
          event.preventDefault();
          external(url);
        }
      });
      window.webContents.on('will-attach-webview', (event) => event.preventDefault());
      window.webContents.on('before-input-event', (event, input) => {
        if (input.type === 'keyDown' && input.control && input.key.toLowerCase() === 'p') {
          event.preventDefault();
          if (!googleView.print()) window.webContents.print({ printBackground: true });
        }
      });
      // Le gestionnaire de fenêtres rend le focus à la fenêtre, mais pas forcément
      // au contenu web : sans ça, la fenêtre paraît active et rien ne réagit. Le choix
      // de la cible appartient à la vue Google, qui seule sait si elle tient le clavier.
      window.on('focus', () => {
        if (!window.isDestroyed()) googleView.restoreFocus();
      });
      window.on('close', (event) => {
        event.preventDefault();
        if (closePending) return;
        closePending = true;
        window.webContents.send('worklogs:prepare-close');
        closeTimer = setTimeout(() => {
          closePending = false;
          const choice = ask(window, {
            type: 'warning', title: 'WorkLogs', buttons: ['Attendre', 'Fermer sans enregistrer'],
            defaultId: 0, cancelId: 0,
            message: 'L’enregistrement ne répond pas. Attendre ou fermer la fenêtre ?',
          });
          if (choice === 1) window.destroy();
        }, 15_000);
      });
      ipcMain.on('worklogs:close-ready', (event, error) => {
        if (event.sender === window.webContents && event.senderFrame === window.webContents.mainFrame && closePending)
          void finishClose(error);
      });
      // Clic sur la pastille de version : revérifie tout de suite, même si la
      // version a déjà été refusée (force ignore dismissedVersion).
      // « Ouvrir avec… » : copie en lecture seule confiée à l'application du système.
      ipcMain.handle('worklogs:open-attachment', async (event, request) => {
        if (event.sender !== window.webContents) return 'Demande refusée.';
        try {
          const target = prepareOpenCopy({
            uploadDir: path.join(dataDir, 'uploads'), tmpDir: app.getPath('temp'),
            stored: request?.stored, filename: request?.filename,
          });
          // WORKLOGS_OPEN_COMMAND : les parcours de test enregistrent le fichier au lieu de l'ouvrir.
          const failure = await launchDetached(target, {
            command: process.env.WORKLOGS_OPEN_COMMAND || 'xdg-open',
            fallback: (file) => shell.openPath(file),
          });
          return failure ? `Aucune application ne sait ouvrir ce fichier (${failure}).` : '';
        } catch (error) {
          return error.message;
        }
      });
      // Dossier partagé : seul ce dialogue natif peut en fixer le chemin (§25).
      ipcMain.handle('worklogs:shared-choose-root', async (event) => {
        if (event.sender !== window.webContents) return { error: 'Demande refusée.' };
        // WORKLOGS_CHOOSE_FOLDER : les parcours de test répondent à la place du dialogue.
        let folder = process.env.WORKLOGS_CHOOSE_FOLDER || '';
        if (!folder) {
          const choice = await dialog.showOpenDialog(window, {
            title: 'Choisir le dossier partagé', properties: ['openDirectory'],
            buttonLabel: 'Choisir ce dossier',
          });
          if (!window.isDestroyed()) {
            window.focus();
            window.webContents.focus();
          }
          if (choice.canceled || !choice.filePaths[0]) return { canceled: true };
          folder = choice.filePaths[0];
        }
        try {
          // Un dossier d'un montage GVFS garde son adresse (et son compte) : « Se reconnecter ».
          return { status: await backend.shared.configure(folder, addressFromPath(folder) ?? {}) };
        } catch (error) {
          return { error: error.message };
        }
      });
      // « Ouvrir avec… » d'un fichier du partage : le vrai fichier (c'est la référence),
      // jamais une copie. Mêmes types refusés que pour les pièces jointes.
      ipcMain.handle('worklogs:shared-open-with', async (event, request) => {
        if (event.sender !== window.webContents) return 'Demande refusée.';
        try {
          const target = await backend.shared.openTarget(String(request?.path ?? ''));
          const extension = path.extname(target).slice(1).toLowerCase();
          if (REFUSED.has(extension)) {
            return `Par sécurité, WorkLogs n’ouvre pas les fichiers .${extension} : ouvre-le depuis le gestionnaire de fichiers si tu es sûr de lui.`;
          }
          const failure = await launchDetached(target, {
            command: process.env.WORKLOGS_OPEN_COMMAND || 'xdg-open',
            fallback: (file) => shell.openPath(file),
          });
          return failure ? `Aucune application ne sait ouvrir ce fichier (${failure}).` : '';
        } catch (error) {
          return error.message;
        }
      });
      // Se connecter au partage par son adresse (\\serveur\partage) : monté par GVFS,
      // comme dans Nemo. Le mot de passe, s'il en faut un, se saisit dans la fenêtre
      // du gestionnaire de fichiers — jamais dans WorkLogs.
      ipcMain.handle('worklogs:shared-connect', async (event, request) => {
        if (event.sender !== window.webContents) return { error: 'Demande refusée.' };
        try {
          const share = await connectShare(String(request?.address ?? ''), {
            account: request?.account ? String(request.account) : null,
            // Le gestionnaire de fichiers lui-même (Nemo…), qui affiche sa fenêtre
            // « Authentification requise » ; `xdg-open` échoue en silence (voir shared-mount.mjs).
            openLocation: async (uri) => {
              const manager = process.env.WORKLOGS_FILE_MANAGER || findFileManager();
              if (!manager) return 'aucun gestionnaire de fichiers Nemo, Fichiers, Caja ou Thunar';
              return launchDetached(uri, { command: manager });
            },
          });
          return { status: await backend.shared.configure(share.path, { address: share.label, account: share.account?.label ?? null }) };
        } catch (error) {
          return { error: error.message };
        }
      });
      ipcMain.handle('worklogs:shared-forget-root', async (event) => {
        if (event.sender !== window.webContents) return { error: 'Demande refusée.' };
        try {
          return { status: await backend.shared.forget() };
        } catch (error) {
          return { error: error.message };
        }
      });
      ipcMain.handle('worklogs:check-updates-now', async (event) => {
        if (event.sender !== window.webContents) return null;
        await notifyUpdateIfAvailable({ force: true });
        return app.getVersion();
      });
      await window.loadURL(origin + '/');
    } catch (error) {
      console.error(error);
      dialog.showErrorBox('WorkLogs — démarrage impossible', String(error.message));
      await backend?.close();
      app.exit(1);
    }
  });
}
