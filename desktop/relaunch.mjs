import { spawn } from 'node:child_process';

/**
 * Commande de relance après une mise à jour système.
 *
 * `app.relaunch()` d'Electron marque le processus relancé `NoNewPrivs=1`
 * (vérifié sur Electron 45.5.0). Or `pkexec` refuse alors de s'exécuter
 * (« pkexec must be setuid root ») : la mise à jour suivante échoue jusqu'au
 * prochain lancement depuis le bureau. On passe donc par un shell détaché qui
 * attend la mort de ce processus puis exécute le même binaire avec les mêmes
 * arguments : l'enfant hérite du `NoNewPrivs` du lancement normal (0).
 */
export function relaunchCommand({ pid, execPath, args }) {
  return {
    file: '/bin/sh',
    args: [
      '-c',
      'while kill -0 "$1" 2>/dev/null; do sleep 0.2; done; shift; exec "$@"',
      'sh',
      String(pid),
      execPath,
      ...args,
    ],
  };
}

/** Relance l'application sans `app.relaunch()` sous Linux (chemin système). */
export function relaunchApp({
  app,
  platform = process.platform,
  pid = process.pid,
  execPath = process.execPath,
  argv = process.argv,
  spawnImpl = spawn,
  env = process.env,
}) {
  // Hors Linux, la mise à jour système n'existe pas : garder le relancement Electron.
  if (platform !== 'linux') {
    app.relaunch();
    return;
  }
  const { file, args } = relaunchCommand({ pid, execPath, args: argv.slice(1) });
  const child = spawnImpl(file, args, { detached: true, stdio: 'ignore', env });
  child.unref();
}
