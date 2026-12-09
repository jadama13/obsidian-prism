// Prism Pet & Motion Binding RPC Dispatcher & Main-Frame Context Guard
import { isAutomatedTestRuntime } from './pid-lock.mjs';

export function isTrustedMainFrameBindingCall(entry, executionContextId) {
  if (!entry) return false;
  const hasCtxId = typeof executionContextId === 'number';
  const contexts = entry.contextFrames instanceof Map ? entry.contextFrames : null;
  const meta = hasCtxId && contexts ? contexts.get(executionContextId) : null;
  if (meta) {
    if (meta.isDefault !== true) return false;
    if (meta.type && meta.type !== 'default') return false;
    if (!entry.mainFrameId || !meta.frameId || meta.frameId !== entry.mainFrameId) return false;
    return true;
  }
  if (entry.hasFrameTree || entry.mainFrameId) return false;
  if (contexts && contexts.size > 0) return false;
  if (hasCtxId) return false;
  return isAutomatedTestRuntime();
}

export function isTrustedHostContext(
  entry,
  ctxId,
  expectedDocGen = null,
  { stopped = false, expectedContext = undefined, requireTrackedFrames = false, strictContextType = false } = {}
) {
  if (stopped || !entry || entry.session?.closed) return false;
  if (entry.hostVerified !== true) return false;
  const contexts = entry.contextFrames instanceof Map ? entry.contextFrames : null;
  const hasTrackedFrames = Boolean(entry.hasFrameTree || entry.mainFrameId || (contexts && contexts.size > 0));
  if (!requireTrackedFrames && !hasTrackedFrames) {
    return isTrustedMainFrameBindingCall(entry, ctxId) && isAutomatedTestRuntime();
  }
  if (typeof ctxId !== 'number' || !contexts) return false;
  const currentMeta = contexts.get(ctxId);
  if (!currentMeta) return false;
  if (expectedContext !== undefined && currentMeta !== expectedContext) return false;
  if (currentMeta.isDefault !== true) return false;
  if (strictContextType ? currentMeta.type !== 'default' : currentMeta.type && currentMeta.type !== 'default') return false;
  if (!entry.mainFrameId || currentMeta.frameId !== entry.mainFrameId) return false;
  if (typeof entry.documentGen === 'number') {
    if (expectedDocGen !== null && entry.documentGen !== expectedDocGen) return false;
    if (typeof currentMeta.docGen === 'number' && currentMeta.docGen !== entry.documentGen) return false;
  }
  return true;
}

export class RpcDispatcher {
  constructor({ getCdp, log, onConfigChanged } = {}) {
    this._getCdp = getCdp;
    this._log = log || (() => {});
    this._onConfigChanged = onConfigChanged || (async () => {});
  }

  async handleBindingCalled(entry, params) {
    if (!params || typeof params.name !== 'string') return false;
    const cdp = this._getCdp?.();
    if (!cdp) return false;
    const { SETTING_BINDING, LEGACY_SETTING_BINDING } = cdp;
    if (params.name !== SETTING_BINDING && params.name !== LEGACY_SETTING_BINDING) return false;
    if (!isTrustedMainFrameBindingCall(entry, params.executionContextId)) {
      const meta = entry?.contextFrames instanceof Map ? entry.contextFrames.get(params.executionContextId) : null;
      this._log(`[rpc] Blocked untrusted binding call: ${params.name} (ctx=${params.executionContextId}, main=${entry?.mainFrameId || ''}, frame=${meta?.frameId || ''})`);
      return false;
    }
    if (typeof params.payload !== 'string' || params.payload.length > 8192) return false;
    let parsed;
    try {
      parsed = JSON.parse(params.payload);
    } catch {
      return false;
    }
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return false;

    const patch = {};
    if (parsed.action === 'patch-batch' && parsed.entries && typeof parsed.entries === 'object' && !Array.isArray(parsed.entries)) {
      for (const [k, v] of Object.entries(parsed.entries)) {
        if (cdp.validateConfigEntry(k, v)) patch[k] = v;
      }
    } else if (typeof parsed.key === 'string' && cdp.validateConfigEntry(parsed.key, parsed.value)) {
      patch[parsed.key] = parsed.value;
    }

    if (Object.keys(patch).length === 0) return false;
    const cur = cdp.readConfig();
    const next = cdp.writeConfig({ ...cur, ...patch });
    this._log(`[config] Updated ${Object.keys(patch).join(', ')}`);
    await this._onConfigChanged(next, entry);
    return true;
  }
}
