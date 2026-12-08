#!/usr/bin/env node
// Prism Pet & Motion 守护进程入口壳
import module from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  resolveDefaultCompileCacheDir,
  shouldEnableDaemonCompileCache,
} from '../../src/daemon/compile-cache-guard.mjs';
import {
  sanitizeSecretText,
  sanitizeLogLine,
  sanitizeGitRemoteUrl,
  writeFileAtomicSync,
  resolvePortFileCandidates,
  discoverActivePort,
  isEligibleTarget,
  isPluginEnabledInHostConfig,
  isPowertoolsInstalled,
  parseTasklistCsvImageName,
  queryWindowsProcessImageNameSync,
  verifyDaemonPidLockToken,
  isObsidianPrismDaemonCommandLine,
  PrismDaemon,
  isMainEntry as isMainEntryBase,
  DAEMON_SHUTDOWN_SIGNALS,
  registerDaemonShutdownSignals,
  isTrustedMainFrameBindingCall,
  isTrustedHostContext,
  HOST_FSM_STATES,
  ENTRY_FSM_STATES,
  CHANNEL_FSM_STATES,
  AWAITING_DOM_MAX_ATTEMPTS,
  CHANNEL_CIRCUIT_FAIL_THRESHOLD,
  ConfigFingerprintTracker,
  computeConfigFingerprint,
  extractSignificantTargetUrl,
  evaluateTargetInfoChange,
  runDaemonCli,
} from '../../src/daemon/index.mjs';

const __filename = fileURLToPath(import.meta.url);

try {
  if (
    typeof module.enableCompileCache === 'function' &&
    shouldEnableDaemonCompileCache({
      argv: process.argv,
      execArgv: process.execArgv,
      env: process.env,
      isMain: isMainEntryBase(process.argv[1], __filename),
    })
  ) {
    const compileCacheDir =
      resolveDefaultCompileCacheDir(os.homedir()) ||
      path.join(os.homedir(), '.gemini', 'antigravity', 'sidecar_data', 'agy-powertools-mods-prism-motion', 'compile-cache');
    module.enableCompileCache(compileCacheDir);
  }
} catch {}

export function isMainEntry(argv1, moduleFilename = __filename) {
  return isMainEntryBase(argv1, moduleFilename);
}

export {
  sanitizeSecretText,
  sanitizeLogLine,
  sanitizeGitRemoteUrl,
  writeFileAtomicSync,
  resolvePortFileCandidates,
  discoverActivePort,
  isEligibleTarget,
  isPluginEnabledInHostConfig,
  isPowertoolsInstalled,
  parseTasklistCsvImageName,
  queryWindowsProcessImageNameSync,
  verifyDaemonPidLockToken,
  isObsidianPrismDaemonCommandLine,
  PrismDaemon,
  DAEMON_SHUTDOWN_SIGNALS,
  registerDaemonShutdownSignals,
  isTrustedMainFrameBindingCall,
  isTrustedHostContext,
  HOST_FSM_STATES,
  ENTRY_FSM_STATES,
  CHANNEL_FSM_STATES,
  AWAITING_DOM_MAX_ATTEMPTS,
  CHANNEL_CIRCUIT_FAIL_THRESHOLD,
  ConfigFingerprintTracker,
  computeConfigFingerprint,
  extractSignificantTargetUrl,
  evaluateTargetInfoChange,
};

if (isMainEntry(process.argv[1], __filename)) {
  runDaemonCli(process.argv);
}
