// Prism Pet & Motion — Lean Frontend Microkernel (ui-runtime.js)
// Zero surface material overrides; Powertools-compatible; pure mascot, conversation motion, aura/ripple, effort slider & /btw menu orchestration.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory;
  else root.__agCsUiMain = factory;
})(typeof globalThis !== 'undefined' ? globalThis : window, function (initialConfig) {
  'use strict';

  const VERSION = '1.0.0';
  const D = document;
  const W = window;
  const GT = globalThis;
  const ST = setTimeout;
  const CT = clearTimeout;
  const LS = typeof localStorage !== 'undefined' ? localStorage : null;
  const CODE_HASH = initialConfig?.codeHash || '';
  const NS = 'http://www.w3.org/2000/svg';

  const safe = (fn) => { try { return fn?.(); } catch {} };
  const isFn = (v) => typeof v === 'function';
  const isStr = (v) => typeof v === 'string';
  const isObj = (v) => Boolean(v && typeof v === 'object' && !Array.isArray(v));
  const rAF = (fn) => (typeof requestAnimationFrame === 'function' ? requestAnimationFrame(fn) : 0);
  const cAF = (id) => { if (id && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(id); return 0; };
  const cT = (id) => { if (id) CT(id); return 0; };
  const dNow = () => Date.now();
  const pNow = () => (typeof performance !== 'undefined' && isFn(performance.now) ? performance.now() : dNow());

  // Fast-path config refresh if same runtime version & hash is already live
  const existingRuntime = W.__agPrism || W.__agClaudeStyle;
  if (existingRuntime && existingRuntime.version === VERSION && (!CODE_HASH || existingRuntime.codeHash === CODE_HASH)) {
    existingRuntime.refreshConfig(initialConfig);
    return;
  }

  // Cleanup any previous runtime instance cleanly
  while (Array.isArray(GT.__agCsCleanups) && GT.__agCsCleanups.length) {
    safe(() => GT.__agCsCleanups.pop()?.());
  }
  for (const k of ['__agPrism', '__agClaudeStyle']) {
    safe(() => W[k]?.destroy?.());
    safe(() => { delete W[k]; });
    safe(() => { delete GT[k]; });
  }

  const gMod = (k) => GT[k] || W[k] || null;
  const de = () => D.documentElement;
  const qs = (el, sel) => el?.querySelector?.(sel) || null;
  const qsa = (el, sel) => el?.querySelectorAll?.(sel) || [];
  const ga = (el, k) => el?.getAttribute?.(k);
  const sa = (el, k, v = '') => el?.setAttribute?.(k, String(v));
  const ra = (el, k) => el?.removeAttribute?.(k);
  const ha = (el, k) => Boolean(el?.hasAttribute?.(k));
  const rc = (el) => (isFn(el?.getBoundingClientRect) ? el.getBoundingClientRect() : null);
  const setAttrIfChanged = (el, k, v) => {
    if (!el) return;
    const sv = String(v);
    if (ga(el, k) !== sv) sa(el, k, sv);
  };
  const toggleAttr = (el, k, on) => {
    if (!el) return;
    if (on) setAttrIfChanged(el, k, '1');
    else if (ha(el, k)) ra(el, k);
  };

  // Config normalization (strictly 18 clean keys — zero UI material / theme keys)
  const STORAGE_KEY = 'ag-prism:config';
  const FILE_CFG_KEY = 'ag-prism:lastFileConfig';
  const pick = (v, list, fb) => (list.includes(v) ? v : fb);

  function normMascot(v) {
    if (v === false || v === 'off') return 'off';
    if (v === 'dual') return 'crab';
    if (typeof v === 'string' && /^(?:crab|minis|quad|quad-minis|r:[ckdw0-4,+m]+)$/.test(v)) return v;
    return 'crab';
  }

  function normConvRipple(v) {
    if (v === true || v === 'true' || v === 'on') return 'medium';
    return pick(v, ['off', 'subtle', 'medium', 'full'], 'subtle');
  }

  function normAmbient(v) {
    if (v === undefined || v === null || v === '') return '100';
    const n = Number(v);
    if (!Number.isFinite(n)) return '100';
    return String(Math.round(Math.max(0, Math.min(100, n))));
  }

  function normCfg(raw) {
    const s = isObj(raw) ? raw : {};
    const hrRaw = s.homeRipple !== undefined ? s.homeRipple : s.ripple;
    const homeRipple = hrRaw !== false && hrRaw !== 'off';
    const homeGlow = s.homeGlow !== undefined ? (s.homeGlow !== false && s.homeGlow !== 'off') : homeRipple;
    const langRaw = String((s.language !== undefined && s.language !== '' ? s.language : s.lang) || 'auto').trim().toLowerCase();
    const language = langRaw.startsWith('zh') ? 'zh-CN' : langRaw.startsWith('en') ? 'en' : 'auto';
    const perfRaw = s.performanceMode === 'eco' ? 'performance' : s.performanceMode === 'auto' ? 'balanced' : s.performanceMode;
    const effRaw = s.effortSliderModule !== undefined ? s.effortSliderModule : s.effortSlider;
    const effortSliderModule = effRaw === false || effRaw === 'off' ? 'off' : effRaw === true || effRaw === 'on' ? 'on' : 'auto';
    return {
      language,
      lang: language,
      mascot: normMascot(s.mascot),
      motionLevel: pick(s.motionLevel, ['off', 'subtle', 'standard', 'ultra'], 'ultra'),
      performanceMode: pick(perfRaw, ['balanced', 'performance', 'quality'], 'balanced'),
      ignoreReducedMotion: s.ignoreReducedMotion === true || s.ignoreReducedMotion === 'on',
      targetFps: pick(String(s.targetFps || '180'), ['60', '120', '180', 'native'], '180'),
      accentTone: pick(s.accentTone, ['follow', 'cobalt', 'iris', 'amber', 'mono'], 'follow'),
      ambientIntensity: normAmbient(s.ambientIntensity),
      darkAura: pick(s.darkAura, ['subtle', 'balanced', 'vivid'], 'subtle'),
      darkAuraStyle: pick(s.darkAuraStyle, ['prism', 'neon'], 'prism'),
      homeRipple,
      ripple: homeRipple ? 'on' : 'off',
      homeGlow,
      convRipple: normConvRipple(s.convRipple),
      effortSliderModule,
      effortMemory: s.effortMemory === false || s.effortMemory === 'off' ? 'off' : 'on',
      contextMenu: s.contextMenu !== false && s.contextMenu !== 'off',
      batterySaver: s.batterySaver === true || s.batterySaver === 'on' ? 'on' : 'off',
    };
  }

  const stripMeta = (obj) => {
    if (!isObj(obj)) return {};
    const { binding, codeHash, __fromFile, __ackEpoch, __uiSlice, __pmAuto, ...clean } = obj;
    return clean;
  };

  function loadSettings(base, override = null, fromFile = false) {
    const cleanBase = stripMeta(base);
    const cleanOv = isObj(override) ? stripMeta(override) : null;
    try {
      const stored = LS ? JSON.parse(LS.getItem(STORAGE_KEY) || 'null') : null;
      const merged = isObj(stored) ? { ...stored } : {};
      if (fromFile) {
        const next = normCfg({ ...merged, ...cleanBase, ...(cleanOv || {}) });
        LS?.setItem(FILE_CFG_KEY, JSON.stringify(cleanBase));
        LS?.setItem(STORAGE_KEY, JSON.stringify(next));
        return next;
      }
      const next = normCfg({ ...cleanBase, ...merged, ...(cleanOv || {}) });
      if (cleanOv && Object.keys(cleanOv).length) LS?.setItem(STORAGE_KEY, JSON.stringify(next));
      return next;
    } catch {
      return normCfg({ ...cleanBase, ...(cleanOv || {}) });
    }
  }

  let baseCfg = { ...(initialConfig || {}) };
  let cfg = loadSettings(baseCfg, null, Boolean(baseCfg.__fromFile));
  let destroyed = false;
  let mutDepth = 0;
  const runGuardedMut = (fn) => {
    mutDepth += 1;
    try { return fn(); } finally { mutDepth -= 1; }
  };

  // Passive host dark/light theme detector (never mutates host theme)
  function isDarkTheme() {
    const html = de();
    const body = D.body;
    const ptTheme = ga(body, 'data-agy-theme') || ga(html, 'data-theme') || '';
    if (/light/i.test(ptTheme)) return false;
    if (/dark/i.test(ptTheme)) return true;
    if (html?.classList?.contains?.('dark') || body?.classList?.contains?.('dark')) return true;
    if (html?.classList?.contains?.('light') || body?.classList?.contains?.('light')) return false;
    try {
      const bg = W.getComputedStyle?.(body || html)?.backgroundColor || '';
      const m = /rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/.exec(bg);
      if (m) return (0.299 * +m[1] + 0.587 * +m[2] + 0.114 * +m[3]) < 140;
    } catch {}
    return true;
  }

  function motionReduced() {
    if (cfg.motionLevel === 'off') return true;
    if (cfg.ignoreReducedMotion) return false;
    try {
      if (isFn(GT.__agPrismReducedMotion)) return Boolean(GT.__agPrismReducedMotion());
      return Boolean(W.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches);
    } catch { return false; }
  }

  const isMotionStandardOrUltra = () => !motionReduced() && (cfg.motionLevel === 'standard' || cfg.motionLevel === 'ultra');
  const isMotionUltra = () => !motionReduced() && cfg.motionLevel === 'ultra';
  const getAmbientFloat = () => Math.max(0, Math.min(1, (Number(cfg.ambientIntensity) || 0) / 100));
  const getMinFrameGapMs = () => {
    if (cfg.performanceMode === 'performance') return 33;
    const fps = cfg.targetFps === 'native' ? 180 : Number(cfg.targetFps) || 180;
    return Math.max(4, Math.floor(1000 / Math.max(30, fps)));
  };
  const canMountRealCanvas = (host) => Boolean(host && host.isConnected !== false && D.createElement);
  const resolveAuraSpectrumMode = () => {
    if (cfg.accentTone && cfg.accentTone !== 'follow') return cfg.accentTone;
    return isDarkTheme() && cfg.darkAuraStyle === 'neon' ? 'neon' : 'default';
  };

  // Pure-DOM 4-point thinking spark SVG factory (zero innerHTML, zero dependency on animated-icons)
  const SPARK_PATH = 'M12 1.8c.24 0 .45.16.51.4a15 15 0 0 0 .78 2.24c1.18 2.75 3.26 4.83 6.01 6.01.72.31 1.47.57 2.24.78.24.06.4.27.4.51s-.16.45-.4.51a15 15 0 0 0-2.24.78c-2.75 1.18-4.83 3.26-6.01 6.01a15 15 0 0 0-.78 2.24.53.53 0 0 1-1.02 0 15 15 0 0 0-.78-2.24c-1.18-2.75-3.26-4.83-6.01-6.01a15 15 0 0 0-2.24-.78.53.53 0 0 1 0-1.02 15 15 0 0 0 2.24-.78c2.75-1.18 4.83-3.26 6.01-6.01.31-.72.57-1.47.78-2.24.06-.24.27-.4.51-.4Z';
  const svgCache = new Map();
  function cloneCachedSparkSvg(key, size = 13) {
    let proto = svgCache.get(key);
    if (!proto) {
      proto = D.createElementNS ? D.createElementNS(NS, 'svg') : D.createElement('svg');
      sa(proto, 'viewBox', '0 0 24 24');
      sa(proto, 'width', String(size));
      sa(proto, 'height', String(size));
      sa(proto, 'fill', 'none');
      sa(proto, 'aria-hidden', 'true');
      const p = D.createElementNS ? D.createElementNS(NS, 'path') : D.createElement('path');
      sa(p, 'd', SPARK_PATH);
      sa(p, 'fill', 'currentColor');
      proto.appendChild(p);
      if (svgCache.size > 32) svgCache.clear();
      svgCache.set(key, proto);
    }
    return isFn(proto.cloneNode) ? proto.cloneNode(true) : proto;
  }

  // Passive model brand/camp reader (read-only, never mutates model trigger button)
  const RE_CLAUDE = /\b(claude|anthropic|sonnet|opus|haiku)\b/i;
  const RE_GPT = /\b(gpt|openai|o[134]|codex)\b/i;
  const RE_DEEPSEEK = /\bdeepseek\b|深度求索/i;
  const RE_ZCODE = /\b(zcode|chatglm|zhipu|glm\d*)\b|z\.ai|智谱/i;

  function detectModelInfo(scope = D) {
    const trig = qs(scope, '[data-testid="model-selector-trigger"]') || qs(D, '[data-testid="model-selector-trigger"]');
    const raw = String(trig?.textContent || ga(trig, 'data-model-label') || ga(trig, 'aria-label') || '').trim();
    const isOrchestrator = /\borchestrator\b|编排|调度器/i.test(raw);
    const brand = RE_CLAUDE.test(raw) ? 'claude'
      : RE_ZCODE.test(raw) ? 'zcode'
      : RE_DEEPSEEK.test(raw) ? 'deepseek'
      : RE_GPT.test(raw) ? 'openai'
      : isOrchestrator ? 'antigravity' : 'gemini';
    const mascotCamp = RE_CLAUDE.test(raw) ? 'claude' : RE_DEEPSEEK.test(raw) ? 'deepseek' : RE_GPT.test(raw) ? 'gpt' : 'gemini';
    const tier = /\b(xhigh|extra)\b|超高|极高/i.test(raw) ? 'xhigh'
      : /\b(high|max|thinking)\b|高思考|深度思考|高/i.test(raw) ? 'high'
      : /\b(low|lite|minimal)\b|低/i.test(raw) ? 'low' : 'medium';
    return { raw, brand, mascotCamp, camp: brand === 'claude' ? 'claude' : 'gemini', tier, isOrchestrator };
  }

  // Initialize supporting guards
  const domBus = gMod('__agDomBus') || gMod('__agPrismDomBus');
  const rmGuard = gMod('__agPrismReducedMotionGuard');
  const batGuard = gMod('__agPrismBatteryPowerGuard');
  const rippleCore = gMod('__agCsRippleCore');
  const motionEngine = gMod('__agMotionEngine');
  const convAuraMod = gMod('__agPrismConvAura');
  const homeRippleMod = gMod('__agPrismHomeRippleHost');
  const streamChoreoMod = gMod('__agPrismStreamChoreography');
  const miniSettingsMod = gMod('__agPrismMiniSettings');

  const isConvRunning = (syncOpt, scopeEl) => Boolean(convAuraMod && isFn(convAuraMod.isConvRunning) && convAuraMod.isConvRunning(syncOpt, scopeEl));

  // Mascot state & event bridge
  let msRoot = null;
  let msRig = null;
  let msHost = null;
  let msLastOrch = null;
  let msLastTier;
  let msActAt = 0;

  const notifyMascot = (type, payload = {}) => {
    if (destroyed || !msRig) return;
    safe(() => {
      if (isFn(msRig.notify)) msRig.notify(type, payload);
      else if (isFn(msRig.emit)) msRig.emit(type, payload);
    });
  };

  const baseCtlOpts = {
    isDestroyed: () => destroyed,
    isDarkTheme,
    motionReduced,
    getMinFrameGapMs,
    canMountRealCanvas,
    setAttrIfChanged,
    runGuardedMut,
  };
  const mkCtl = (fn, opts, fb = {}) => (isFn(fn) ? fn({ ...baseCtlOpts, ...opts }) : fb);

  const rippleCtl = mkCtl(homeRippleMod?.createHomeRippleController, {
    rippleCore,
    isAllowed: () => cfg.homeRipple !== false && !qs(D, '[data-agy-management-page]'),
    isGlowAllowed: () => cfg.homeGlow !== false && !qs(D, '[data-agy-management-page]'),
    isConvAllowed: () => cfg.convRipple !== 'off' && !qs(D, '[data-agy-management-page]'),
    getConvLevel: () => cfg.convRipple,
    isConvRunning,
    getAmbientIntensity: getAmbientFloat,
    getAccentTone: () => cfg.accentTone,
    onPointerPressMascot: (x) => {
      if (msRig && msRoot) {
        const mr = rc(msRoot);
        if (mr) notifyMascot('ripple', { x: x - mr.left });
      }
    },
  }, {});

  const convAuraCtl = mkCtl(convAuraMod?.createConvAuraController, {
    isHomeRippleEnabled: () => getAmbientFloat() > 0 && !qs(D, '[data-agy-management-page]'),
    isMotionStandardOrUltra,
    getAmbientIntensity: getAmbientFloat,
    getSpectrumMode: resolveAuraSpectrumMode,
    isWindowFocused: () => (isFn(D.hasFocus) ? D.hasFocus() : !D.hidden),
    extPane: true,
    rippleCore,
  }, { advancePhase: () => 'off' });

  const scCtl = mkCtl(streamChoreoMod?.createStreamChoreographyController, {
    motionEngine,
    isComposerRestyleEnabled: () => false,
    isMotionStandardOrUltra,
    isMotionUltra,
    isConvRunning,
    isThoughtIsolatedNode: (el) => Boolean(el?.closest?.('[data-agy-powertools-root],[data-agy-management-page],.ag-pm-root')),
    isThoughtMutationRecord: () => false,
    isManagedThoughtPanel: () => false,
    cloneCachedSvgElement: (k) => cloneCachedSparkSvg(k, 13),
    buildBrandMarkSvg: () => 'spark',
    applySingleHostIcon: () => {},
    rippleCtl,
    convAuraCtl,
    notifyMascot,
    onComposerGeomChange: () => {},
  }, { heroState: {} });

  // Send config patch back to daemon via __agPrismSetting CDP binding
  function persistPatchToHost(patchObj) {
    const bindingName = baseCfg?.binding || '__agPrismSetting';
    const fn = W[bindingName] || GT[bindingName] || W.__agPrismSetting || GT.__agPrismSetting;
    if (!isFn(fn)) return;
    const entries = Object.entries(patchObj);
    if (entries.length === 1) {
      safe(() => fn(JSON.stringify({ key: entries[0][0], value: entries[0][1] })));
    } else if (entries.length > 1) {
      safe(() => fn(JSON.stringify({ action: 'patch-batch', entries: patchObj })));
    }
  }

  function applyLocalPreview(patchObj) {
    if (destroyed || !isObj(patchObj)) return;
    baseCfg = { ...baseCfg, ...patchObj };
    cfg = loadSettings(baseCfg, patchObj, false);
    syncAll();
  }

  function applyLocalPatch(patchObj) {
    if (destroyed || !isObj(patchObj)) return;
    baseCfg = { ...baseCfg, ...patchObj };
    if (Object.prototype.hasOwnProperty.call(patchObj, 'language')) baseCfg.lang = patchObj.language;
    if (Object.prototype.hasOwnProperty.call(patchObj, 'homeRipple')) baseCfg.ripple = patchObj.homeRipple ? 'on' : 'off';
    cfg = loadSettings(baseCfg, patchObj, false);
    persistPatchToHost(patchObj);
    syncAll();
  }

  const miniSettingsCtl = mkCtl(miniSettingsMod?.createMiniSettingsController, {
    doc: D,
    win: W,
    version: VERSION,
    getConfig: () => ({ ...cfg }),
    getLang: () => cfg.language,
    isDark: isDarkTheme,
    onPreview: applyLocalPreview,
    onPatch: applyLocalPatch,
  }, {});

  let activeMascotCard = null;
  function getMascotHop() { return gMod('__agPrismMascotHop'); }

  function disposeMascot() {
    safe(() => getMascotHop()?.cancelForStage?.(msRoot));
    safe(() => (msRig?.dispose || msRig?.destroy)?.call(msRig));
    msRig = null;
    if (msRoot) {
      safe(() => msRoot.remove());
      msRoot = null;
    }
    if (msHost) {
      ra(msHost, 'data-ag-cs-crab-anchor');
      msHost = null;
    }
    activeMascotCard = null;
    ra(de(), 'data-ag-cs-has-crab');
  }

  function measurePowertoolsTopBarLift(card) {
    if (!card) return 0;
    const box = card.closest?.('[data-testid="agent-input-box"]') || card.parentElement;
    if (!box) return 0;
    const cardRect = rc(card);
    if (!cardRect || cardRect.height <= 0) return 0;
    let extraLift = 0;
    for (const el of qsa(box, '[data-agy-powertools-root]')) {
      if (card.contains?.(el)) continue;
      const r = rc(el);
      if (!r || r.height <= 0 || r.height > 64) continue;
      // Only lift for a Powertools bar sitting immediately above the composer card (e.g., Git branch bar)
      if (r.bottom <= cardRect.top + 8 && r.top >= cardRect.top - 64) {
        extraLift = Math.max(extraLift, Math.round(cardRect.top - r.top));
      }
    }
    return extraLift;
  }

  function listMascotCards() {
    if (qs(D, '[data-agy-management-page]')) return [];
    return Array.from(qsa(D, '.surface-composer-card')).filter((c) => {
      if (!c || c.isConnected === false || c.hidden) return false;
      if (c.closest?.('[data-agy-management-page],[data-agy-powertools-root]')) return false;
      const r = rc(c);
      return !r || (r.width > 120 && r.height > 20);
    });
  }

  function findMascotHostCard() {
    const cards = listMascotCards();
    if (!cards.length) return null;
    if (activeMascotCard && activeMascotCard.isConnected !== false && cards.includes(activeMascotCard)) {
      return activeMascotCard;
    }
    const hopApi = getMascotHop();
    const focused = isFn(hopApi?.resolveFocusedComposer) ? safe(() => hopApi.resolveFocusedComposer(D)) : null;
    if (focused && cards.includes(focused)) return focused;
    return cards[0] || null;
  }

  function maybeTransferMascotFocus(target) {
    if (destroyed || !target || cfg.mascot === 'off') return false;
    const cards = listMascotCards();
    if (cards.length < 2) return false;
    const hop = getMascotHop();
    let targetCard = target.closest?.('.surface-composer-card') || null;
    if (!targetCard) {
      const box = target.closest?.('[data-testid="agent-input-box"], [data-testid="side-question-panel"], [data-testid="interaction-takeover-card"]');
      const scope = box?.closest?.('[data-tiling-pane], [data-testid="conversation-view"], [data-main-content-body]') || box;
      if (scope) targetCard = qs(scope, '.surface-composer-card');
    }
    if (!targetCard || !cards.includes(targetCard)) return false;
    const currentCard = (msHost && msHost.isConnected !== false && cards.includes(msHost)) ? msHost : activeMascotCard;
    if (targetCard === currentCard) return false;
    if (isFn(hop?.shouldTransferMascotFocus)) {
      const decision = safe(() => hop.shouldTransferMascotFocus({
        target,
        targetCard,
        currentCard,
        cards,
        doc: D,
      }));
      if (!decision || !decision.allow) return false;
    }
    activeMascotCard = targetCard;
    syncMascot(detectModelInfo(targetCard.closest?.('[data-testid="conversation-view"]') || D));
    return true;
  }

  function syncMascot(modelInfo) {
    if (destroyed) return;
    if (cfg.mascot === 'off') {
      disposeMascot();
      return;
    }
    const rigMod = gMod('__agDualMascotRig');
    const mountFn = rigMod && (rigMod.mountDualMascotStage || rigMod.createDualMascotRig);
    if (!mountFn) return;

    const card = findMascotHostCard();
    if (!card) {
      if (msRoot && msRoot.isConnected === false) disposeMascot();
      return;
    }
    activeMascotCard = card;

    const html = de();
    const hop = getMascotHop();
    const prevHost = msHost;
    let reattached = false;

    if (!msRoot || msRoot.isConnected === false) {
      if (msRig) {
        safe(() => (msRig.dispose || msRig.destroy)?.call(msRig));
        msRig = null;
      }
      msRoot = D.createElement('div');
      msRoot.className = 'ag-cs-crab ag-cs-dual-stage';
      sa(msRoot, 'data-ag-owned', '1');
      sa(msRoot, 'translate', 'no');
      sa(msRoot, 'data-agy-no-translate', 'true');
      sa(msRoot, 'data-ag-no-i18n', '1');
    }

    const commitAnchor = () => {
      if (destroyed || !msRoot || !card || card.isConnected === false) return false;
      if (msHost && msHost !== card) ra(msHost, 'data-ag-cs-crab-anchor');
      msHost = card;
      sa(card, 'data-ag-cs-crab-anchor', 'composer');
      if (card.style && (!card.style.position || card.style.position === 'static')) {
        const pos = safe(() => W.getComputedStyle?.(card)?.position);
        if (!pos || pos === 'static') card.style.position = 'relative';
      }
      if (msRoot.parentElement !== card) {
        runGuardedMut(() => card.appendChild(msRoot));
        reattached = true;
      }
      return true;
    };

    if (prevHost && prevHost !== card && prevHost.isConnected !== false && isFn(hop?.runMascotHopTransition)) {
      const hr = safe(() => hop.runMascotHopTransition({
        stageEl: msRoot,
        fromAnchor: prevHost,
        toAnchor: card,
        anchorKind: 'composer',
        motionLevel: cfg.motionLevel,
        reducedMotion: motionReduced(),
        doc: D,
        win: W,
        onCommitAnchor: () => {
          const ok = commitAnchor();
          safe(() => msRig?.syncPowerState?.());
          return ok;
        },
      }));
      if (!hr || !hr.animated) commitAnchor();
    } else {
      commitAnchor();
    }

    // Lift stage neatly above any agy-powertools composer top bar (e.g. Git branch bar)
    const liftPx = measurePowertoolsTopBarLift(card);
    if (msRoot.style) {
      if (liftPx > 0) msRoot.style.setProperty('--ag-mascot-lift-y', liftPx + 'px');
      else msRoot.style.removeProperty('--ag-mascot-lift-y');
    }

    const rigHash = rigMod?.__prismCodeHash || '';
    if (msRig && (msRig.__r !== rigMod || (rigHash && msRig.__h !== rigHash) || (msRoot && msRoot.childElementCount === 0))) {
      safe(() => (msRig.dispose || msRig.destroy)?.call(msRig));
      msRig = null;
      msRoot.textContent = '';
    }

    // Pane-scoped + global (body-level) takeover detection so inactive split panes never disturb active mascot
    const activeScope = card.closest?.('[data-testid="conversation-view"], [data-tiling-pane]') || D;
    const openMenu = Boolean(qs(D, '[data-testid="model-selector-panel"]'));
    const allTakeovers = qsa(D, '[data-testid="interaction-takeover-card"], [data-testid="side-question-panel"]');
    const openTakeover = Array.from(allTakeovers).some((tk) => {
      if (!tk || tk.hidden || tk.isConnected === false) return false;
      const tkPane = tk.closest?.('[data-testid="conversation-view"], [data-tiling-pane]') || null;
      return !tkPane || tkPane === activeScope;
    });
    toggleAttr(html, 'data-ag-cs-model-menu', openMenu);
    toggleAttr(html, 'data-ag-cs-takeover-open', openTakeover);
    toggleAttr(msRoot, 'data-ag-mascot-peek', openMenu || openTakeover);
    setAttrIfChanged(html, 'data-ag-cs-has-crab', '1');

    const month = new Date().getMonth();
    const winterNow = month === 11 || month === 0;
    const streaming = isConvRunning(false, activeScope);
    const nextState = {
      camp: modelInfo.mascotCamp || 'gemini',
      mascot: cfg.mascot,
      streaming,
      streamTier: modelInfo.tier === 'high' || modelInfo.tier === 'xhigh' || modelInfo.isOrchestrator ? 3 : 2,
      hasError: Boolean(qs(activeScope, '[data-testid="agent-error"], [role="alert"][data-error="true"]')),
      yieldMode: openMenu || openTakeover ? 'peek' : 'none',
      leapOffsetY: 0,
      popoverRightWidth: 0,
      leftReserveWidth: 0,
      rightReserveWidth: 0,
      miniPileEnabled: /minis$|\+m$/.test(cfg.mascot),
      orchestrator: modelInfo.isOrchestrator,
      reducedMotion: motionReduced(),
      winter: winterNow,
    };

    if (!msRig && canMountRealCanvas(msRoot)) {
      try {
        msRig = mountFn(msRoot, nextState);
        if (msRig) {
          msRig.__r = rigMod;
          msRig.__h = rigHash;
        }
      } catch {
        msRig = null;
      }
    } else {
      safe(() => msRig?.setState?.(nextState));
    }

    if (!reattached) {
      if (msLastOrch !== null && msLastOrch !== modelInfo.isOrchestrator) {
        notifyMascot('orchestrator', { on: modelInfo.isOrchestrator });
      }
      if (msLastTier !== undefined && msLastTier !== modelInfo.tier && (modelInfo.tier === 'high' || modelInfo.tier === 'xhigh')) {
        notifyMascot('effort-tier', { tier: modelInfo.tier });
      }
    }
    msLastOrch = modelInfo.isOrchestrator;
    msLastTier = modelInfo.tier;
  }

  // ── Root Attribute & Subsystem Sync ─────────────────────────────────────────
  function syncRootAttrs() {
    const html = de();
    if (!html) return;
    const dark = isDarkTheme();
    const winBlurred = D.hidden || (isFn(D.hasFocus) && !D.hasFocus());
    setAttrIfChanged(html, 'data-ag-prism', 'on');
    setAttrIfChanged(html, 'data-ag-cs-style', '1');
    setAttrIfChanged(html, 'data-ag-cs-theme', dark ? 'dark' : 'light');
    setAttrIfChanged(html, 'data-ag-cs-motion', cfg.motionLevel);
    setAttrIfChanged(html, 'data-ag-cs-perf-mode', cfg.performanceMode);
    setAttrIfChanged(html, 'data-ag-cs-target-fps', cfg.targetFps);
    setAttrIfChanged(html, 'data-ag-cs-ambient', cfg.ambientIntensity);
    setAttrIfChanged(html, 'data-ag-cs-dark-aura', cfg.darkAura);
    setAttrIfChanged(html, 'data-ag-cs-dark-aura-style', cfg.darkAuraStyle);
    setAttrIfChanged(html, 'data-ag-cs-accent', cfg.accentTone);
    setAttrIfChanged(html, 'data-ag-cs-lang', cfg.language);
    setAttrIfChanged(html, 'data-ag-cs-effort-slider', cfg.effortSliderModule);
    toggleAttr(html, 'data-ag-cs-ignore-rm', cfg.ignoreReducedMotion);
    toggleAttr(html, 'data-ag-cs-win-blur', winBlurred);
    toggleAttr(html, 'data-ag-cs-blur-p', winBlurred);
    toggleAttr(html, 'data-ag-cs-doc-hidden', Boolean(D.hidden));
    safe(() => rmGuard?.sync?.(cfg, D, W));
    safe(() => batGuard?.sync?.(cfg, D, W));
  }

  function syncAbsorbedChannels() {
    // Effort slider (Ch14)
    const slider = gMod('__agPrismEffortSlider');
    if (slider) {
      if (cfg.effortSliderModule === 'off') safe(() => slider.destroy?.());
      else safe(() => slider.sync?.(cfg));
    }
    // Conversation /btw context menu (Ch16)
    const ctxMenu = gMod('__agPrismContextMenu');
    if (ctxMenu) {
      safe(() => ctxMenu.sync?.({
        enabled: cfg.contextMenu !== false,
        lang: cfg.language,
        motionLevel: cfg.motionLevel,
      }));
    }
  }

  let syncRaf = 0;
  let syncTimer = 0;
  let lastVisualSig = '';
  let convSeatEl = null;
  function syncConvSeat() {
    const inst = safe(() => convAuraCtl.getInstance?.());
    const nextSeat = inst && !inst.parked && inst.seatParent && inst.seatParent.isConnected !== false ? inst.seatParent : null;
    if (convSeatEl && convSeatEl !== nextSeat) ra(convSeatEl, 'data-ag-cs-conv-seat');
    convSeatEl = nextSeat;
    if (convSeatEl) setAttrIfChanged(convSeatEl, 'data-ag-cs-conv-seat', '1');
  }
  function syncAll() {
    if (destroyed) return;
    syncRootAttrs();
    const modelInfo = detectModelInfo(D);
    const visualSig = `${isDarkTheme() ? 1 : 0}|${cfg.ambientIntensity}|${cfg.darkAura}|${cfg.darkAuraStyle}|${cfg.accentTone}|${cfg.performanceMode}|${cfg.homeGlow ? 1 : 0}|${cfg.homeRipple ? 1 : 0}|${cfg.convRipple}`;
    const visualChanged = Boolean(lastVisualSig && visualSig !== lastVisualSig);
    lastVisualSig = visualSig;
    safe(() => rippleCtl.sync?.());
    safe(() => convAuraCtl.sync?.());
    syncConvSeat();
    if (visualChanged) {
      safe(() => rippleCtl.refreshTheme?.());
      safe(() => convAuraCtl.refreshTheme?.());
    }
    safe(() => scCtl.syncDualStreamEngine?.());
    safe(() => scCtl.syncThinkingSparks?.(modelInfo));
    safe(() => scCtl.syncWorkedForAutoUnfold?.());
    safe(() => scCtl.syncHeroRouteChoreography?.(modelInfo));
    safe(() => scCtl.syncLensOverlayOrigins?.());
    syncMascot(modelInfo);
    safe(() => miniSettingsCtl.sync?.());
    syncAbsorbedChannels();
  }

  function scheduleSync(delayMs = 0) {
    if (destroyed) return;
    if (delayMs > 0) {
      if (!syncTimer) {
        syncTimer = ST(() => {
          syncTimer = 0;
          scheduleSync(0);
        }, delayMs);
      }
      return;
    }
    if (!syncRaf) {
      syncRaf = rAF(() => {
        syncRaf = 0;
        if (!destroyed) syncAll();
      });
    }
  }

  // ── Event & Mutation Wiring ─────────────────────────────────────────────────
  const onFocusOrVis = () => {
    if (destroyed) return;
    syncRootAttrs();
    const paused = Boolean(D.hidden || (isFn(D.hasFocus) && !D.hasFocus()));
    safe(() => msRig?.setPowerState?.({ paused, hidden: Boolean(D.hidden) }));
    if (!paused) scheduleSync(60);
  };

  const onKeyDown = (e) => {
    if (destroyed || !e) return;
    const t = e.target;
    if (t?.closest?.('.surface-composer-card, [data-testid="agent-input-box"]')) {
      const now = pNow();
      if (now - msActAt >= 120) {
        msActAt = now;
        notifyMascot('typing', { key: e.key || '' });
      }
      if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
        notifyMascot('send', {});
        safe(() => scCtl.triggerSendLaunch?.());
        safe(() => convAuraCtl.notifySend?.());
      } else if (e.key === '/') {
        notifyMascot('slash', {});
      }
    }
  };

  const onCopy = () => {
    if (!destroyed) notifyMascot('code-copied', {});
  };

  const onPointerDown = (e) => {
    if (destroyed || !e) return;
    const t = e.target;
    if (t?.closest?.('.ag-pm-root')) return;
    maybeTransferMascotFocus(t);
    if (t?.closest?.('[data-testid="input-send-button"], [data-testid="send-button"]')) {
      notifyMascot('send', {});
      safe(() => scCtl.triggerSendLaunch?.());
      safe(() => convAuraCtl.notifySend?.());
    }
    if (scCtl.heroState) {
      scCtl.heroState.lastTriggerOrigin = { x: e.clientX, y: e.clientY, el: t, at: pNow() };
    }
  };

  const onFocusIn = (e) => {
    if (destroyed || !e) return;
    maybeTransferMascotFocus(e.target);
  };

  let mo = null;
  function bindRuntimeObservers() {
    W.addEventListener?.('focus', onFocusOrVis, true);
    W.addEventListener?.('blur', onFocusOrVis, true);
    D.addEventListener?.('visibilitychange', onFocusOrVis, true);
    D.addEventListener?.('keydown', onKeyDown, true);
    D.addEventListener?.('copy', onCopy, true);
    D.addEventListener?.('pointerdown', onPointerDown, true);
    D.addEventListener?.('focusin', onFocusIn, true);

    if (typeof MutationObserver === 'function' && D.body) {
      mo = new MutationObserver((records) => {
        if (destroyed || mutDepth > 0) return;
        let relevant = false;
        for (const r of records) {
          const t = r.target;
          if (t && (t.getAttribute?.('data-ag-owned') === '1' || t.closest?.('[data-ag-owned="1"],.ag-pm-root,.ag-cs-crab'))) continue;
          relevant = true;
          break;
        }
        if (relevant) scheduleSync(90);
      });
      mo.observe(D.body, { childList: true, subtree: true });
    }
  }

  function destroy() {
    if (destroyed) return;
    destroyed = true;
    syncRaf = cAF(syncRaf);
    syncTimer = cT(syncTimer);
    safe(() => mo?.disconnect());
    mo = null;
    W.removeEventListener?.('focus', onFocusOrVis, true);
    W.removeEventListener?.('blur', onFocusOrVis, true);
    D.removeEventListener?.('visibilitychange', onFocusOrVis, true);
    D.removeEventListener?.('keydown', onKeyDown, true);
    D.removeEventListener?.('copy', onCopy, true);
    D.removeEventListener?.('pointerdown', onPointerDown, true);
    D.removeEventListener?.('focusin', onFocusIn, true);
    disposeMascot();
    safe(() => getMascotHop()?.dispose?.(D));
    safe(() => scCtl.disconnectStreamObserver?.());
    safe(() => scCtl.clearTransientTimers?.());
    safe(() => scCtl.clearHighlightFade?.());
    safe(() => convAuraCtl.destroy?.());
    if (convSeatEl) { ra(convSeatEl, 'data-ag-cs-conv-seat'); convSeatEl = null; }
    safe(() => rippleCtl.destroy?.());
    safe(() => miniSettingsCtl.destroy?.());
    safe(() => rmGuard?.dispose?.(D));
    safe(() => batGuard?.dispose?.(D, W));
    safe(() => domBus?.dispose?.(D, W));
    const html = de();
    if (html) {
      for (const a of [
        'data-ag-prism', 'data-ag-cs-style', 'data-ag-cs-theme', 'data-ag-cs-motion',
        'data-ag-cs-perf-mode', 'data-ag-cs-target-fps', 'data-ag-cs-ambient',
        'data-ag-cs-dark-aura', 'data-ag-cs-dark-aura-style', 'data-ag-cs-accent',
        'data-ag-cs-lang', 'data-ag-cs-effort-slider', 'data-ag-cs-ignore-rm',
        'data-ag-cs-win-blur', 'data-ag-cs-blur-p', 'data-ag-cs-doc-hidden',
        'data-ag-cs-has-crab', 'data-ag-cs-model-menu', 'data-ag-cs-takeover-open',
      ]) ra(html, a);
    }
  }

  function refreshConfig(nextCfg) {
    if (destroyed) return false;
    if (isObj(nextCfg)) {
      baseCfg = { ...baseCfg, ...nextCfg };
      cfg = loadSettings(baseCfg, null, Boolean(nextCfg.__fromFile));
    }
    syncAll();
    return true;
  }

  const publicApi = {
    version: VERSION,
    codeHash: CODE_HASH,
    refreshConfig,
    patchConfig: applyLocalPatch,
    sync: syncAll,
    syncAbsorbed: syncAbsorbedChannels,
    getState: () => ({ version: VERSION, codeHash: CODE_HASH, destroyed, cfg: { ...cfg } }),
    destroy,
  };

  W.__agPrism = GT.__agPrism = publicApi;
  GT.__agCsCleanups = GT.__agCsCleanups || [];
  GT.__agCsCleanups.push(destroy);

  bindRuntimeObservers();
  syncAll();
  return publicApi;
});
