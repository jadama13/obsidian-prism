#!/usr/bin/env node
// Prism Pet & Motion 一键安装 / 状态自检 / 干净卸载工具（macOS / Linux / Windows 通用，0 外部依赖）
// 默认安装目录：~/.gemini/config/plugins/agy-powertools-mods-prism-motion（遵循 agy-powertools 伴生规范）
'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { spawnBreakawayNodeProcess, isPidAlive } = require('../src/platform/process-probe.cjs');

const ROOT_DIR = path.resolve(__dirname, '..');
const cdp = require(path.join(ROOT_DIR, 'cdp.js'));
const im = require(path.join(ROOT_DIR, 'src', 'platform', 'install-manifest.cjs'));

const PLUGIN_ID = 'agy-powertools-mods-prism-motion';
const LAUNCH_AGENT_LABEL = 'com.prism.pet-motion.daemon';

function isAutomatedTestRuntime() {
  if (process.env.NODE_ENV === 'test' || process.env.NODE_TEST_CONTEXT) return true;
  return Array.isArray(process.execArgv) && process.execArgv.some((a) => a === '--test' || a.startsWith('--test-'));
}

function getDefaultPluginTargetDir(homeDir = os.homedir()) {
  return path.join(homeDir, '.gemini', 'config', 'plugins', PLUGIN_ID);
}

function resolveHostConfigDir(targetDir, explicitHostDir = null) {
  if (explicitHostDir) return path.resolve(explicitHostDir);
  if (process.env.AG_PRISM_GEMINI_CONFIG_DIR) return path.resolve(process.env.AG_PRISM_GEMINI_CONFIG_DIR);
  const parent = path.dirname(path.resolve(targetDir));
  if (path.basename(parent).toLowerCase() === 'plugins') return path.dirname(parent);
  return path.join(os.homedir(), '.gemini', 'config');
}

function isPowertoolsPresent(hostConfigDir) {
  try {
    return fs.existsSync(path.join(hostConfigDir, 'plugins', 'agy-powertools'));
  } catch {
    return false;
  }
}

function readHostConfigJson(hostConfigDir) {
  const cfgPath = path.join(hostConfigDir, 'config.json');
  try {
    if (!fs.existsSync(cfgPath)) return {};
    const raw = fs.readFileSync(cfgPath, 'utf8').replace(/^\uFEFF/, '');
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

function updateHostPluginRegistration(hostConfigDir, enabled) {
  const cfgPath = path.join(hostConfigDir, 'config.json');
  const data = readHostConfigJson(hostConfigDir);
  if (!data.plugins || typeof data.plugins !== 'object' || Array.isArray(data.plugins)) {
    data.plugins = {};
  }
  if (enabled) {
    data.plugins[PLUGIN_ID] = { ...(data.plugins[PLUGIN_ID] || {}), enabled: true };
  } else {
    delete data.plugins[PLUGIN_ID];
  }
  fs.mkdirSync(hostConfigDir, { recursive: true });
  cdp.writeFileAtomicNoSymlinkSync(cfgPath, JSON.stringify(data, null, 2) + '\n', {
    mkdir: true,
    mode: 0o600,
    checkExistingRegular: false,
  });
}

function getLaunchAgentPath(homeDir = os.homedir()) {
  return path.join(homeDir, 'Library', 'LaunchAgents', `${LAUNCH_AGENT_LABEL}.plist`);
}

function xmlEscape(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function buildMacLaunchAgentPlist({ nodePath, daemonScript, targetDir }) {
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">',
    '<plist version="1.0">',
    '<dict>',
    `  <key>Label</key><string>${xmlEscape(LAUNCH_AGENT_LABEL)}</string>`,
    '  <key>ProgramArguments</key>',
    '  <array>',
    `    <string>${xmlEscape(nodePath)}</string>`,
    `    <string>${xmlEscape(daemonScript)}</string>`,
    '    <string>--root</string>',
    `    <string>${xmlEscape(targetDir)}</string>`,
    '  </array>',
    `  <key>WorkingDirectory</key><string>${xmlEscape(targetDir)}</string>`,
    '  <key>RunAtLoad</key><true/>',
    '  <key>KeepAlive</key><dict><key>SuccessfulExit</key><false/></dict>',
    `  <key>StandardOutPath</key><string>${xmlEscape(path.join(targetDir, 'daemon.out.log'))}</string>`,
    `  <key>StandardErrorPath</key><string>${xmlEscape(path.join(targetDir, 'daemon.err.log'))}</string>`,
    '</dict>',
    '</plist>',
    '',
  ].join('\n');
}

function installMacLaunchAgent({ targetDir, homeDir = os.homedir(), skipLoad = false }) {
  if (process.platform !== 'darwin') return { supported: false, installed: false };
  const plistPath = getLaunchAgentPath(homeDir);
  const daemonScript = path.join(targetDir, 'sidecars', 'daemon', 'main.mjs');
  const plist = buildMacLaunchAgentPlist({
    nodePath: process.execPath,
    daemonScript,
    targetDir,
  });
  fs.mkdirSync(path.dirname(plistPath), { recursive: true });
  cdp.writeFileAtomicNoSymlinkSync(plistPath, plist, { mkdir: true, mode: 0o644, checkExistingRegular: false });
  if (!skipLoad && !isAutomatedTestRuntime()) {
    const uid = typeof process.getuid === 'function' ? process.getuid() : null;
    if (uid !== null) {
      try { execFileSync('launchctl', ['bootout', `gui/${uid}`, plistPath], { stdio: 'ignore' }); } catch {}
    }
    try { execFileSync('launchctl', ['unload', plistPath], { stdio: 'ignore' }); } catch {}
    let bootstrapped = false;
    if (uid !== null) {
      try {
        execFileSync('launchctl', ['bootstrap', `gui/${uid}`, plistPath], { stdio: 'ignore' });
        bootstrapped = true;
      } catch {}
    }
    if (!bootstrapped) {
      try { execFileSync('launchctl', ['load', '-w', plistPath], { stdio: 'ignore' }); } catch {}
    }
  }
  return { supported: true, installed: true, plistPath };
}

function removeMacLaunchAgent({ homeDir = os.homedir(), skipLoad = false } = {}) {
  if (process.platform !== 'darwin') return { supported: false, removed: false };
  const plistPath = getLaunchAgentPath(homeDir);
  if (!fs.existsSync(plistPath)) return { supported: true, removed: false };
  if (!skipLoad && !isAutomatedTestRuntime()) {
    const uid = typeof process.getuid === 'function' ? process.getuid() : null;
    if (uid !== null) {
      try { execFileSync('launchctl', ['bootout', `gui/${uid}`, plistPath], { stdio: 'ignore' }); } catch {}
    }
    try { execFileSync('launchctl', ['unload', plistPath], { stdio: 'ignore' }); } catch {}
  }
  try { fs.unlinkSync(plistPath); } catch {}
  return { supported: true, removed: true, plistPath };
}

function stopInstalledDaemon(targetDir) {
  const pidFile = path.join(targetDir, '.daemon.pid');
  try {
    const pid = cdp.readPidFromLockFile(pidFile);
    if (pid && pid !== process.pid && isPidAlive(pid) && cdp.isExpectedDaemonProcess(pid)) {
      try { process.kill(pid, 'SIGTERM'); } catch {}
    }
    if (fs.existsSync(pidFile) && !fs.lstatSync(pidFile).isSymbolicLink()) {
      fs.unlinkSync(pidFile);
    }
    return { stopped: Boolean(pid), pid: pid || null };
  } catch {
    return { stopped: false, pid: null };
  }
}

function syncFilesToTarget(sourceDir, targetDir, opts = {}) {
  fs.mkdirSync(targetDir, { recursive: true });
  const cfgPath = path.join(targetDir, 'config.json');
  const cfgShaBefore = fs.existsSync(cfgPath) ? im.computeFileSha256(cfgPath) : null;

  const filesToCopy = [];
  const seen = new Set();
  const addRel = (rel) => {
    const norm = String(rel || '').replace(/\\/g, '/');
    if (!norm || seen.has(norm)) return;
    if (im.isProtectedUserPath(norm)) return;
    const abs = path.join(sourceDir, ...norm.split('/'));
    if (!fs.existsSync(abs) || fs.lstatSync(abs).isSymbolicLink() || !fs.statSync(abs).isFile()) return;
    seen.add(norm);
    filesToCopy.push({ rel: norm, abs });
  };

  for (const rel of cdp.buildSyncRootFiles(sourceDir)) addRel(rel);
  for (const sub of cdp.SYNC_SUBDIRS) {
    for (const rel of im.collectManagedSubdirFiles(sourceDir, sub, {
      allowedExts: ['.cjs', '.mjs', '.js', '.json', '.svg', '.css'],
    })) {
      addRel(rel);
    }
  }

  const stagedFiles = filesToCopy.map((item) => ({
    path: item.rel,
    data: fs.readFileSync(item.abs),
  }));
  const manifest = im.buildInstallManifest({
    version: cdp.PLUGIN_VERSION,
    entries: stagedFiles,
  });
  im.applyManifestAtomicUpgrade({
    targetDir,
    stagedFiles,
    manifest,
    protectedUserPaths: im.PROTECTED_USER_PATHS,
    _testHooks: opts._atomicTestHooks || null,
  });

  // Ensure config.json exists without ever overwriting an existing user config.json
  if (!fs.existsSync(cfgPath)) {
    const fresh = cdp.createFreshInstallConfig();
    cdp.writeFileAtomicNoSymlinkSync(cfgPath, JSON.stringify(fresh, null, 2) + '\n', {
      mkdir: true,
      mode: 0o600,
      checkExistingRegular: false,
    });
  } else if (cfgShaBefore) {
    const cfgShaAfter = im.computeFileSha256(cfgPath);
    if (cfgShaBefore !== cfgShaAfter) {
      throw new Error('config.json integrity violation during sync');
    }
  }

  return { syncedCount: filesToCopy.length, configPreserved: Boolean(cfgShaBefore) };
}

function installPlugin(opts = {}) {
  const sourceDir = path.resolve(opts.sourceDir || ROOT_DIR);
  const homeDir = opts.homeDir ? path.resolve(opts.homeDir) : os.homedir();
  const targetDir = path.resolve(opts.targetDir || getDefaultPluginTargetDir(homeDir));
  const hostConfigDir = resolveHostConfigDir(targetDir, opts.hostConfigDir);
  const startDaemon = opts.startDaemon !== false && !isAutomatedTestRuntime();
  const installAgent = opts.installLaunchAgent !== false;

  stopInstalledDaemon(targetDir);
  const syncRes = syncFilesToTarget(sourceDir, targetDir, opts);
  updateHostPluginRegistration(hostConfigDir, true);

  const powertoolsDetected = isPowertoolsPresent(hostConfigDir);
  let launchAgent = { supported: false, installed: false };
  if (installAgent && process.platform === 'darwin') {
    launchAgent = installMacLaunchAgent({
      targetDir,
      homeDir,
      skipLoad: Boolean(opts.skipLaunchctl),
    });
  }

  let daemonSpawned = false;
  if (startDaemon) {
    const existingPid = cdp.readPidFromLockFile(path.join(targetDir, '.daemon.pid'));
    if (existingPid && isPidAlive(existingPid)) {
      daemonSpawned = true;
    } else {
      const daemonScript = path.join(targetDir, 'sidecars', 'daemon', 'main.mjs');
      const spawnRes = spawnBreakawayNodeProcess(process.execPath, [daemonScript, '--root', targetDir], {
        cwd: targetDir,
      });
      daemonSpawned = Boolean(spawnRes && spawnRes.ok !== false);
    }
  }

  return {
    ok: true,
    pluginId: PLUGIN_ID,
    version: cdp.PLUGIN_VERSION,
    targetDir,
    hostConfigDir,
    syncedFiles: syncRes.syncedCount,
    configPreserved: syncRes.configPreserved,
    powertoolsDetected,
    passiveCdpMode: powertoolsDetected,
    launchAgent,
    daemonSpawned,
  };
}

function getStatus(opts = {}) {
  const homeDir = opts.homeDir ? path.resolve(opts.homeDir) : os.homedir();
  const targetDir = path.resolve(opts.targetDir || getDefaultPluginTargetDir(homeDir));
  const hostConfigDir = resolveHostConfigDir(targetDir, opts.hostConfigDir);
  const installed = fs.existsSync(path.join(targetDir, 'plugin.json')) && fs.existsSync(path.join(targetDir, 'cdp.js'));
  const pid = cdp.readPidFromLockFile(path.join(targetDir, '.daemon.pid'));
  const daemonAlive = Boolean(pid && isPidAlive(pid));
  const powertoolsDetected = isPowertoolsPresent(hostConfigDir);
  const cfgPath = path.join(targetDir, 'config.json');
  return {
    ok: installed,
    pluginId: PLUGIN_ID,
    version: cdp.PLUGIN_VERSION,
    installed,
    targetDir,
    configPath: cfgPath,
    hasConfig: fs.existsSync(cfgPath),
    daemonAlive,
    daemonPid: daemonAlive ? pid : null,
    powertoolsDetected,
    passiveCdpMode: powertoolsDetected,
    channels: cdp.CHANNEL_REGISTRY.map((c) => c.id),
  };
}

function uninstallPlugin(opts = {}) {
  const homeDir = opts.homeDir ? path.resolve(opts.homeDir) : os.homedir();
  const targetDir = path.resolve(opts.targetDir || getDefaultPluginTargetDir(homeDir));
  const hostConfigDir = resolveHostConfigDir(targetDir, opts.hostConfigDir);

  const launchAgent = removeMacLaunchAgent({ homeDir, skipLoad: Boolean(opts.skipLaunchctl) });
  const daemonStopped = stopInstalledDaemon(targetDir);

  let windowsCleaned = false;
  if (opts.cleanOpenWindows !== false && !isAutomatedTestRuntime()) {
    const removeJs = fs.existsSync(path.join(targetDir, 'remove.js'))
      ? path.join(targetDir, 'remove.js')
      : path.join(ROOT_DIR, 'remove.js');
    if (fs.existsSync(removeJs)) {
      try {
        execFileSync(process.execPath, [removeJs], {
          cwd: fs.existsSync(targetDir) ? targetDir : ROOT_DIR,
          timeout: 6000,
          stdio: 'ignore',
        });
        windowsCleaned = true;
      } catch {}
    }
  }

  try { updateHostPluginRegistration(hostConfigDir, false); } catch {}

  let removedDir = false;
  if (fs.existsSync(targetDir)) {
    const resolved = path.resolve(targetDir);
    if (path.basename(resolved) === PLUGIN_ID || opts.allowCustomTargetDelete) {
      fs.rmSync(resolved, { recursive: true, force: true });
      removedDir = true;
    }
  }
  return {
    ok: true,
    pluginId: PLUGIN_ID,
    targetDir,
    daemonStopped,
    launchAgent,
    windowsCleaned,
    removedDir,
  };
}

function parseCliArgs(argv = process.argv.slice(2)) {
  const res = { mode: 'status', targetDir: null, json: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--install') res.mode = 'install';
    else if (a === '--uninstall') res.mode = 'uninstall';
    else if (a === '--status') res.mode = 'status';
    else if (a === '--json') res.json = true;
    else if (a === '--target' && argv[i + 1]) { res.targetDir = argv[++i]; }
  }
  return res;
}

if (require.main === module) {
  const args = parseCliArgs(process.argv.slice(2));
  let result;
  if (args.mode === 'install') result = installPlugin({ targetDir: args.targetDir });
  else if (args.mode === 'uninstall') result = uninstallPlugin({ targetDir: args.targetDir });
  else result = getStatus({ targetDir: args.targetDir });

  if (args.json) {
    console.log(JSON.stringify(result, null, 2));
  } else {
    console.log(`[Prism Pet & Motion] ${args.mode.toUpperCase()} RESULT:`);
    console.log(JSON.stringify(result, null, 2));
    if (args.mode === 'install' && result.powertoolsDetected) {
      console.log('[Coexist] Detected agy-powertools — passive CDP attach mode enabled (Powertools manages Antigravity debug launch).');
    }
  }
  process.exit(result.ok ? 0 : 1);
}

module.exports = {
  PLUGIN_ID,
  LAUNCH_AGENT_LABEL,
  getDefaultPluginTargetDir,
  buildMacLaunchAgentPlist,
  installPlugin,
  getStatus,
  uninstallPlugin,
};
