// Prism Pet & Motion 极简本地守护进程（Ch1 + 4 通道按需热同步 · 自动检测 agy-powertools 退让重启权限）
import path from 'node:path';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
import {
  DEFAULT_ROOT_DIR,
  resolvePortFileCandidates,
  discoverActivePort,
  isEligibleTarget,
  isPluginEnabledInHostConfig,
  isPowertoolsInstalled,
} from './constants.mjs';
import { writeFileAtomicSync, sanitizeGitRemoteUrl } from './fs-atomic.mjs';
import { DaemonLogger, sanitizeSecretText, sanitizeLogLine } from './logger.mjs';
import {
  PidLockManager,
  parseTasklistCsvImageName,
  queryWindowsProcessImageNameSync,
  verifyDaemonPidLockToken,
  isObsidianPrismDaemonCommandLine,
  parseArgs,
  isMainEntry,
  DAEMON_SHUTDOWN_SIGNALS,
  registerDaemonShutdownSignals,
} from './pid-lock.mjs';
import {
  HOST_FSM_STATES,
  ENTRY_FSM_STATES,
  CHANNEL_FSM_STATES,
  AWAITING_DOM_MAX_ATTEMPTS,
  CHANNEL_CIRCUIT_FAIL_THRESHOLD,
  ConfigFingerprintTracker,
  computeConfigFingerprint,
  extractSignificantTargetUrl,
  evaluateTargetInfoChange,
} from './session-fsm.mjs';
import { RelaunchGuard } from './relaunch-guard.mjs';
import {
  RpcDispatcher,
  isTrustedMainFrameBindingCall,
  isTrustedHostContext,
} from './rpc-dispatcher.mjs';

const require = createRequire(import.meta.url);

export class PrismDaemon {
  constructor(opts = {}) {
    const {
      rootDir = DEFAULT_ROOT_DIR,
      bundleCachePath = undefined,
      overridePort = null,
      portFile = null,
      pollIntervalMs = 2500,
      enabledCheck = () => isPluginEnabledInHostConfig(),
      relaunchHooks = null,
      daemonPidVerifier = null,
      powertoolsCheck = null,
      silent = false,
    } = opts;

    this._rootDir = path.resolve(rootDir);
    this._bundleCachePath = bundleCachePath;
    this._overridePort = overridePort;
    this._portFile = portFile;
    this._pollIntervalMs = Math.max(500, Number(pollIntervalMs) || 2500);
    this._enabledCheck = enabledCheck;
    this._cdp = require(path.join(this._rootDir, 'cdp.js'));

    const ownerToken = `${process.pid}-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;
    this.logger = new DaemonLogger({
      logFile: path.join(this._rootDir, 'daemon.log'),
      silent,
      getCdp: () => this._cdp,
    });
    this.pidLock = new PidLockManager({
      pidFile: path.join(this._rootDir, '.daemon.pid'),
      ownerToken,
      getCdp: () => this._cdp,
      loadedCdpVerifier: typeof this._cdp?.isExpectedDaemonProcess === 'function' ? this._cdp.isExpectedDaemonProcess : null,
      daemonPidVerifier,
    });
    this.relaunchGuard = new RelaunchGuard({
      rootDir: this._rootDir,
      overridePort: this._overridePort,
      portFile: this._portFile,
      relaunchHooks,
      powertoolsCheck,
      getCdp: () => this._cdp,
      isRunning: () => this._running,
      hasLoopTimer: () => Boolean(this._timer),
      log: (m) => this.log(m),
    });
    this.rpcDispatcher = new RpcDispatcher({
      getCdp: () => this._cdp,
      log: (m) => this.log(m),
      onConfigChanged: (cfg) => this.broadcastConfigAndChannels(cfg),
    });

    this._configTracker = new ConfigFingerprintTracker();
    this._sessions = new Map();
    this._running = false;
    this._busy = false;
    this._timer = null;
    this.hostFsmState = HOST_FSM_STATES.IDLE;
    this._injectExpr = '';
    this._codeHash = '';
  }

  log(msg) {
    this.logger.log(msg);
  }

  _cacheOpts() {
    return this._bundleCachePath !== undefined ? { cachePath: this._bundleCachePath } : null;
  }

  _compileCore(cfg) {
    const opts = this._cacheOpts();
    this._injectExpr = opts ? this._cdp.buildInjectExpression(cfg, opts) : this._cdp.buildInjectExpression(cfg);
    this._codeHash = this._cdp.resolveCurrentBundleCodeHash?.() || '';
  }

  async _syncChannelsOnEntry(entry, cfg) {
    if (!entry || entry.session.closed) return;
    const opts = this._cacheOpts();
    for (const ch of this._cdp.CHANNEL_REGISTRY) {
      const enabled = Boolean(ch.shouldEnable(cfg));
      const sig = enabled ? (ch.cfgSig ? ch.cfgSig(cfg) : 'on') : 'off';
      if (entry.channelSigs.get(ch.id) === sig && entry.channelMounted.get(ch.id) === enabled) continue;
      if (enabled) {
        const expr = opts ? ch.build(cfg, opts) : ch.build(cfg);
        if (!expr) continue;
        await entry.session.evaluate(expr).catch(() => {});
        const prevScript = entry.channelScripts.get(ch.id);
        if (prevScript) {
          await entry.session.send('Page.removeScriptToEvaluateOnNewDocument', { identifier: prevScript }).catch(() => {});
        }
        const added = await entry.session.send('Page.addScriptToEvaluateOnNewDocument', { source: expr }).catch(() => null);
        if (added?.identifier) entry.channelScripts.set(ch.id, added.identifier);
        entry.channelMounted.set(ch.id, true);
        entry.channelSigs.set(ch.id, sig);
      } else {
        const prevScript = entry.channelScripts.get(ch.id);
        if (prevScript) {
          await entry.session.send('Page.removeScriptToEvaluateOnNewDocument', { identifier: prevScript }).catch(() => {});
          entry.channelScripts.delete(ch.id);
        }
        if (ch.teardown) {
          await entry.session.evaluate(ch.teardown).catch(() => {});
        }
        entry.channelMounted.set(ch.id, false);
        entry.channelSigs.set(ch.id, 'off');
      }
    }
  }

  async _attachTarget(target, cfg) {
    if (this._sessions.has(target.id)) return;
    let session;
    try {
      session = await this._cdp.CdpSession.connect(target.webSocketDebuggerUrl, 4000);
    } catch (err) {
      this.log(`[attach] Connect failed (${target.id}): ${sanitizeSecretText(err?.message || err)}`);
      return;
    }
    if (!this._running || this._sessions.has(target.id)) {
      session.close();
      return;
    }
    const entry = {
      id: target.id,
      url: target.url || '',
      session,
      hostVerified: false,
      hasFrameTree: false,
      mainFrameId: '',
      documentGen: 0,
      contextFrames: new Map(),
      ch1ScriptId: null,
      channelScripts: new Map(),
      channelMounted: new Map(),
      channelSigs: new Map(),
      fsmState: ENTRY_FSM_STATES.PROBING_HOST,
    };
    this._sessions.set(target.id, entry);

    session.onClose = () => {
      if (this._sessions.get(target.id) === entry) {
        this._sessions.delete(target.id);
      }
    };

    session.on('Runtime.executionContextCreated', (p) => {
      const ctx = p?.context;
      if (!ctx || typeof ctx.id !== 'number') return;
      entry.contextFrames.set(ctx.id, {
        frameId: ctx.auxData?.frameId || '',
        isDefault: Boolean(ctx.auxData?.isDefault),
        type: ctx.auxData?.type || 'default',
        docGen: entry.documentGen,
      });
    });
    session.on('Runtime.executionContextDestroyed', (p) => {
      if (typeof p?.executionContextId === 'number') entry.contextFrames.delete(p.executionContextId);
    });
    session.on('Runtime.executionContextsCleared', () => {
      entry.contextFrames.clear();
      entry.documentGen += 1;
    });
    session.on('Page.frameNavigated', (p) => {
      if (p?.frame && !p.frame.parentId) {
        entry.mainFrameId = p.frame.id || entry.mainFrameId;
        entry.documentGen += 1;
      }
    });
    session.on('Runtime.bindingCalled', (params) => {
      void this.rpcDispatcher.handleBindingCalled(entry, params).catch(() => {});
    });

    try {
      await session.send('Page.enable');
      await session.send('Runtime.enable');
      const ft = await session.send('Page.getFrameTree').catch(() => null);
      if (ft?.frameTree?.frame?.id) {
        entry.hasFrameTree = true;
        entry.mainFrameId = ft.frameTree.frame.id;
      }
      await session.send('Runtime.addBinding', { name: this._cdp.SETTING_BINDING }).catch(() => {});
      await session.send('Runtime.addBinding', { name: this._cdp.LEGACY_SETTING_BINDING }).catch(() => {});

      const res = await session.evaluate(this._injectExpr).catch(() => null);
      if (res && res.status === 'skipped-non-host') {
        entry.fsmState = ENTRY_FSM_STATES.IGNORED;
        return;
      }
      const added = await session.send('Page.addScriptToEvaluateOnNewDocument', { source: this._injectExpr }).catch(() => null);
      if (added?.identifier) entry.ch1ScriptId = added.identifier;
      entry.hostVerified = true;
      entry.fsmState = ENTRY_FSM_STATES.HEALTHY_BACKOFF;
      await this._syncChannelsOnEntry(entry, cfg);
      this.log(`[attach] Injected Ch1 + channels into ${this._cdp.redactSensitiveUrl(target.url || target.id)}`);
    } catch (err) {
      if (this._sessions.get(target.id) === entry) {
        this._sessions.delete(target.id);
      }
      session.close();
      this.log(`[attach] Failed (${target.id}): ${sanitizeSecretText(err?.message || err)}`);
    }
  }

  async broadcastConfigAndChannels(cfg) {
    this._configTracker.recordSelfWrite(cfg);
    this._compileCore(cfg);
    const refreshExpr = this._cdp.buildConfigRefreshExpression(cfg);
    for (const entry of this._sessions.values()) {
      if (entry.session.closed || entry.fsmState === ENTRY_FSM_STATES.IGNORED) continue;
      if (entry.ch1ScriptId) {
        await entry.session.send('Page.removeScriptToEvaluateOnNewDocument', { identifier: entry.ch1ScriptId }).catch(() => {});
        entry.ch1ScriptId = null;
      }
      const added = await entry.session.send('Page.addScriptToEvaluateOnNewDocument', { source: this._injectExpr }).catch(() => null);
      if (added?.identifier) entry.ch1ScriptId = added.identifier;
      await entry.session.evaluate(refreshExpr).catch(() => {});
      await this._syncChannelsOnEntry(entry, cfg);
    }
  }

  async tick() {
    if (!this._running || this._busy) return;
    this._busy = true;
    try {
      if (!this._enabledCheck()) {
        await this.detachAll(true);
        return;
      }
      const port = discoverActivePort(this._overridePort, this._portFile);
      if (!port) {
        this.hostFsmState = HOST_FSM_STATES.MISSING_CDP;
        await this.relaunchGuard.handleMissingCdpPort?.();
        return;
      }
      this.relaunchGuard._noPortSinceMs = 0;
      this.relaunchGuard._hasActiveCdpPort = true;
      this.hostFsmState = HOST_FSM_STATES.ATTACHED;

      const cfg = this._cdp.readConfig();
      const { changed } = this._configTracker.checkExternalChange(cfg);
      if (!this._injectExpr || changed) {
        this._compileCore(cfg);
      }

      const pages = await this._cdp.listPages(port).catch(() => []);
      const eligible = pages.filter((t) => isEligibleTarget(t));
      const activeIds = new Set(eligible.map((t) => t.id));

      for (const [id, entry] of this._sessions.entries()) {
        if (!activeIds.has(id) || entry.session.closed) {
          entry.session.close();
          this._sessions.delete(id);
        }
      }

      for (const target of eligible) {
        if (!this._sessions.has(target.id)) {
          await this._attachTarget(target, cfg);
        } else if (changed) {
          const entry = this._sessions.get(target.id);
          if (entry && entry.fsmState !== ENTRY_FSM_STATES.IGNORED) {
            const refreshExpr = this._cdp.buildConfigRefreshExpression(cfg);
            await entry.session.evaluate(refreshExpr).catch(() => {});
            await this._syncChannelsOnEntry(entry, cfg);
          }
        }
      }
    } catch (err) {
      this.log(`[!] tick error: ${sanitizeSecretText(err?.message || err)}`);
    } finally {
      this._busy = false;
    }
  }

  async detachAll(runRemove = false) {
    for (const entry of this._sessions.values()) {
      if (runRemove && !entry.session.closed) {
        await entry.session.evaluate(this._cdp.REMOVE_EXPRESSION).catch(() => {});
      }
      entry.session.close();
    }
    this._sessions.clear();
  }

  async start() {
    if (this._running) return;
    this._running = true;
    this.pidLock.claimOwnership();
    this.log(`[boot] Prism Pet & Motion daemon started (pid=${process.pid})`);
    if (this.relaunchGuard.isPowertoolsDeferActive()) {
      this.log('[coexist] Detected agy-powertools — passive CDP attach mode active (relaunch prompt & shortcut sync deferred)');
    }
    this._timer = setInterval(() => {
      void this.tick();
    }, this._pollIntervalMs);
    await this.tick();
  }

  async stop(runRemove = false) {
    this._running = false;
    this.hostFsmState = HOST_FSM_STATES.STOPPING;
    if (this._timer) {
      clearInterval(this._timer);
      this._timer = null;
    }
    await this.detachAll(runRemove);
    this.pidLock.releaseOwnership();
  }
}

export async function runDaemonCli(argv = process.argv) {
  const args = parseArgs(argv);
  const daemon = new PrismDaemon({
    rootDir: args.rootDir || DEFAULT_ROOT_DIR,
    overridePort: args.port || null,
    portFile: args.portFile || null,
    pollIntervalMs: args.pollIntervalMs || 2500,
    silent: Boolean(args.silent),
  });
  registerDaemonShutdownSignals(daemon);
  await daemon.start();
  return daemon;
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
  isMainEntry,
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
