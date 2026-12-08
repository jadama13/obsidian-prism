// Prism Pet & Motion CDP 核心门面（Facade）：聚合 src/ 下无环分层模块
'use strict';

const fs = require('fs');
const path = require('path');

const ROOT_DIR = __dirname;
const PID_FILE = path.join(ROOT_DIR, '.daemon.pid');

const fsSafe = require('./src/utils/fs-safe.cjs');
const schema = require('./src/config/schema.cjs');
const { createConfigStore } = require('./src/config/store.cjs');
const transport = require('./src/cdp/transport.cjs');
const shortcutFlags = require('./src/platform/shortcut-flags.cjs');
const { createProcessProbe } = require('./src/platform/process-probe.cjs');
const winLnk = require('./src/platform/win-lnk.cjs');
const linuxDesktop = require('./src/platform/linux-desktop.cjs');
const shortcutGuard = require('./src/platform/shortcut-guard.cjs');
const { createLocaleDialog } = require('./src/platform/locale-dialog.cjs');
const { createHostRelaunch } = require('./src/platform/host-relaunch.cjs');
const { createRelaunchHelper } = require('./src/platform/relaunch-helper.cjs');
const { minifyCss } = require('./src/compiler/css-pack.cjs');
const { minifyGlsl } = require('./src/compiler/glsl-minifier.cjs');
const { minifyJs } = require('./src/compiler/js-string-pool.cjs');
const partPreprocess = require('./src/compiler/part-preprocess.cjs');
const { createCh1Templates } = require('./src/compiler/ch1-templates.cjs');
const { createCh1Compiler } = require('./src/compiler/ch1-bundle.cjs');
const {
  createInitialBundleCacheStats,
  createBundleCache,
} = require('./src/compiler/bundle-cache.cjs');
const teardown = require('./src/channels/teardown.cjs');
const { createAllChannelBuilders } = require('./src/channels/builders-all.cjs');
const { createChannelRegistry } = require('./src/channels/registry.cjs');

const PLUGIN_VERSION = fsSafe.readPkgVersionSafe(ROOT_DIR);

const configStore = createConfigStore({ rootDir: ROOT_DIR });
const processProbe = createProcessProbe({ rootDir: ROOT_DIR, portFile: fsSafe.PORT_FILE });
const localeDialog = createLocaleDialog();
const hostRelaunch = createHostRelaunch({ rootDir: ROOT_DIR });
const relaunchHelper = createRelaunchHelper({
  rootDir: ROOT_DIR,
  collectKnownPrismDaemonPids: hostRelaunch.collectKnownPrismDaemonPids,
});

const bundleStats = createInitialBundleCacheStats();
let bundleCache = null;

const ch1Templates = createCh1Templates({
  rootDir: ROOT_DIR,
  pluginVersion: PLUGIN_VERSION,
  readConfig: configStore.readConfig,
  resolveCurrentBundleCodeHash: () => bundleCache.resolveCurrentBundleCodeHash(),
  detectSystemUiLocale: localeDialog.detectSystemUiLocale,
});

const ch1Compiler = createCh1Compiler({
  rootDir: ROOT_DIR,
  stats: bundleStats,
  getInjectWrapperTemplate: () => ch1Templates.getInjectWrapperTemplate(),
});

bundleCache = createBundleCache({
  rootDir: ROOT_DIR,
  pluginVersion: PLUGIN_VERSION,
  stats: bundleStats,
  readConfig: configStore.readConfig,
  compiler: ch1Compiler,
  templates: ch1Templates,
});

const allBuilders = createAllChannelBuilders({
  rootDir: ROOT_DIR,
  readConfig: configStore.readConfig,
  bundleCache,
});
const channelRegistry = createChannelRegistry({
  builders: allBuilders,
  readConfig: configStore.readConfig,
  teardownMap: teardown.CHANNEL_TEARDOWN_MAP,
});

const { setChannelMemCache: _dropSetChannelMemCache, ...publicBundleCache } = bundleCache;

module.exports = {
  STYLE_ID: schema.STYLE_ID,
  LEGACY_STYLE_ID: schema.LEGACY_STYLE_ID,
  PLUGIN_VERSION,
  SETTING_BINDING: schema.SETTING_BINDING,
  LEGACY_SETTING_BINDING: schema.LEGACY_SETTING_BINDING,
  PORT_FILE: fsSafe.PORT_FILE,
  PID_FILE,
  CONFIG_FILE: configStore.CONFIG_FILE,
  CONFIG_PATH: configStore.CONFIG_PATH,
  CONFIG_SCHEMA: schema.CONFIG_SCHEMA,
  DEFAULT_CONFIG: schema.DEFAULT_CONFIG,
  VALIDATORS: schema.VALIDATORS,
  validateConfigEntry: schema.validateConfigEntry,
  reconcileConfigAliases: schema.reconcileConfigAliases,
  createFreshInstallConfig: schema.createFreshInstallConfig,
  isEligibleTarget: transport.isEligibleTarget,
  isSwarmSidecarUrl: transport.isSwarmSidecarUrl,
  redactSensitiveUrl: transport.redactSensitiveUrl,
  readPidFromLockFile: processProbe.readPidFromLockFile,
  parseWindowsTasklistCsv: processProbe.parseWindowsTasklistCsv,
  inspectProcessSync: processProbe.inspectProcessSync,
  matchesExpectedDaemonSignature: processProbe.matchesExpectedDaemonSignature,
  isExpectedDaemonProcess: processProbe.isExpectedDaemonProcess,
  CDP_OPT_IN_SWITCH: shortcutFlags.CDP_OPT_IN_SWITCH,
  LNK_MAX_FILE_BYTES: winLnk.LNK_MAX_FILE_BYTES,
  APP_STORAGE_MAX_BYTES: relaunchHelper.APP_STORAGE_MAX_BYTES,
  assertSafeRegularFileSync: fsSafe.assertSafeRegularFileSync,
  writeFileAtomicNoSymlinkSync: fsSafe.writeFileAtomicNoSymlinkSync,
  readPort: transport.readPort,
  listPages: transport.listPages,
  CdpSession: transport.CdpSession,
  readConfig: configStore.readConfig,
  writeConfig: configStore.writeConfig,
  ensureConfigExists: configStore.ensureConfigExists,
  invalidateConfigCache: configStore.invalidateConfigCache,
  ensureAntigravityShortcutsCdpFlag: shortcutGuard.ensureAntigravityShortcutsCdpFlag,
  restoreAntigravityShortcutsCdpFlag: shortcutGuard.restoreAntigravityShortcutsCdpFlag,
  detectRunningAntigravityHostSync: hostRelaunch.detectRunningAntigravityHostSync,
  recordRelaunchPromptState: relaunchHelper.recordRelaunchPromptState,
  detectSystemUiLocale: localeDialog.detectSystemUiLocale,
  readCss: ch1Compiler.readCss,
  readFlatMinCss: ch1Compiler.readFlatMinCss,
  compileUnifiedBundle: ch1Compiler.compileUnifiedBundle,
  buildConfigRefreshExpression: ch1Templates.buildConfigRefreshExpression,
  minifyCss,
  minifyGlsl,
  minifyJs,
  RUNTIME_PARTS: partPreprocess.RUNTIME_PARTS,
  DEFERRED_ROOT_MODULES: partPreprocess.DEFERRED_ROOT_MODULES,
  SYNC_ROOT_FILES: partPreprocess.SYNC_ROOT_FILES,
  SYNC_SUBDIRS: partPreprocess.SYNC_SUBDIRS,
  buildSyncRootFiles: partPreprocess.buildSyncRootFiles,
  ...publicBundleCache,
  ...allBuilders,
  ...teardown,
  ...channelRegistry,
  getBundleCacheStats: () => ({ ...bundleStats }),
  resetBundleCacheForTest: () => {
    ch1Compiler.clearMemCaches();
    bundleCache.resetMemCaches?.();
  },
  isPowertoolsInstalled: (homeDir = null) => {
    try {
      const os = require('os');
      const base = homeDir || os.homedir();
      return fs.existsSync(path.join(base, '.gemini', 'config', 'plugins', 'agy-powertools'));
    } catch {
      return false;
    }
  },
};
