import { test } from 'node:test';
import assert from 'node:assert/strict';
import { relaunchApp, relaunchCommand } from '../relaunch.mjs';

test('relaunchCommand attend la fin du processus puis réexécute le même binaire', () => {
  const { file, args } = relaunchCommand({ pid: 42, execPath: '/opt/WorkLogs/worklogs', args: ['--lang=fr'] });
  assert.equal(file, '/bin/sh');
  assert.equal(args[0], '-c');
  assert.match(args[1], /kill -0 "\$1"/);
  assert.match(args[1], /exec "\$@"/);
  assert.deepEqual(args.slice(2), ['sh', '42', '/opt/WorkLogs/worklogs', '--lang=fr']);
});

test('relaunchApp lance un shell détaché sous Linux, sans app.relaunch', () => {
  let spawned = null;
  let unrefed = false;
  let relaunched = false;
  relaunchApp({
    app: { relaunch: () => { relaunched = true; } },
    platform: 'linux',
    pid: 42,
    execPath: '/opt/WorkLogs/worklogs',
    argv: ['/opt/WorkLogs/worklogs', '--lang=fr'],
    spawnImpl: (file, args, options) => {
      spawned = { file, args, options };
      return { unref: () => { unrefed = true; } };
    },
    env: { WORKLOGS_TEST: '1' },
  });
  assert.equal(spawned.file, '/bin/sh');
  assert.deepEqual(spawned.args.slice(2), ['sh', '42', '/opt/WorkLogs/worklogs', '--lang=fr']);
  assert.deepEqual(spawned.options, { detached: true, stdio: 'ignore', env: { WORKLOGS_TEST: '1' } });
  assert.equal(unrefed, true);
  assert.equal(relaunched, false);
});

test('relaunchApp garde app.relaunch hors Linux', () => {
  let relaunched = false;
  let spawned = false;
  relaunchApp({
    app: { relaunch: () => { relaunched = true; } },
    platform: 'darwin',
    spawnImpl: () => { spawned = true; return { unref() {} }; },
  });
  assert.equal(relaunched, true);
  assert.equal(spawned, false);
});
