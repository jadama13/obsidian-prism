// 下沉运行期独立通道构建器：通道 14（纯粹星尘思考强度滑条 + 档位记忆，无 WebGL2 水晶条）、通道 16（对话右键 /btw 菜单）
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const {
  getFileSig,
  sha256Text,
  computeHash,
  serializeJsonForEval,
} = require('../utils/fs-safe.cjs');
const { reconcileConfigAliases } = require('../config/schema.cjs');
const { resolveBundleCachePathOption } = require('../compiler/cache-validate.cjs');
const { tokenizeJs } = require('../compiler/js-tokenizer.cjs');
const { mangleSafeLocals } = require('../compiler/js-mangler.cjs');
const {
  minifyJs,
  minifySingleSource,
  scanModulePoolCandidates,
  applyModulePoolReplacements,
} = require('../compiler/js-string-pool.cjs');
const {
  stripUnusedUpstreamMenuObserver,
  desugarInterpolatedTemplateTokens,
  foldStaticCssConstTokens,
} = require('../compiler/part-preprocess.cjs');
const { packDeflateBase91Expr } = require('../compiler/pack-deflate-b91.cjs');
const { CHANNEL_MAIN_FRAME_HOST_GUARD } = require('./host-guard.cjs');
const { tagChannelExpressionHash } = require('./channel-spec.cjs');

const EFFORT_SLIDER_WRAPPER_TPL = minifyJs(`(() => {
  try {
${CHANNEL_MAIN_FRAME_HOST_GUARD}

    const cleanupEffortSlider = () => {
      try { (window.__agPrismEffortSlider || globalThis.__agPrismEffortSlider)?.destroy?.(); } catch {}
      try {
        if (window.__agCodexEffortSliderInstance && window.__agCodexEffortSliderInstance.__prismOwned) {
          try { window.__agCodexEffortSliderInstance.stop?.(); } catch {}
          delete window.__agCodexEffortSliderInstance;
        }
      } catch {}
      try { document.querySelector?.('#ag-codex-effort-slider-styles[data-ag-prism-slider="1"]')?.remove?.(); } catch {}
      try { document.getElementById?.('ag-prism-effort-slider-hide')?.remove?.(); } catch {}
      try { document.documentElement?.removeAttribute?.('data-ces-slider-ready'); } catch {}
      for (const k of ['__agEffortSliderI18n','__agPrismModelSync','__agPrismEffortSlider','AntigravityCodexEffortSlider','__agCodexEffortSliderDisableAutoBoot']) {
        try { delete window[k]; } catch {}
        try { delete globalThis[k]; } catch {}
      }
    };
    const getLiveCfg = () => {
      try {
        const st = (window.__agPrism || window.__agClaudeStyle)?.getState?.();
        return st && st.cfg && typeof st.cfg === 'object' ? st.cfg : null;
      } catch { return null; }
    };

    const bootCfg = __BC__;
    const targetHash = __TH__;
    const mountOrReuse = () => {
      if (needDomMarkerOnReady && !hasDomMarker() && (isPlainHttpLocalhost || !/\\bantigravity\\b/i.test(String(document.title || '')))) {
        return { ok: false, status: 'skipped-non-host' };
      }
      const liveCfg = getLiveCfg();
      const liveMode = liveCfg ? (liveCfg.effortSliderModule !== undefined ? liveCfg.effortSliderModule : liveCfg.effortSlider) : undefined;
      if (liveMode === 'off' || liveMode === false) {
        cleanupEffortSlider();
        return { ok: true, status: 'off', skippedByLiveCfg: true };
      }
      const effectiveCfg = liveCfg || bootCfg;
      const existing = window.__agPrismEffortSlider || globalThis.__agPrismEffortSlider;
      if (existing && existing.__prismCodeHash === targetHash && typeof existing.sync === 'function') {
        try { existing.sync(effectiveCfg); } catch {}
        try { (window.__agPrism || window.__agClaudeStyle)?.syncAbsorbed?.(); } catch {}
        return { ok: true, reused: true, codeHash: targetHash };
      }

      cleanupEffortSlider();
      {;__RT__;}

      const mounted = window.__agPrismEffortSlider || globalThis.__agPrismEffortSlider;
      if (mounted && typeof mounted === 'object') {
        mounted.__prismCodeHash = targetHash;
        try { window.__agPrismEffortSlider = mounted; } catch {}
        try { globalThis.__agPrismEffortSlider = mounted; } catch {}
      }
      try { mounted?.sync?.(effectiveCfg); } catch {}
      try { (window.__agPrism || window.__agClaudeStyle)?.syncAbsorbed?.(); } catch {}
      return { ok: true, status: 'mounted', codeHash: targetHash };
    };

    if ((needDomMarkerOnReady || !document.documentElement) && typeof document.addEventListener === 'function') {
      document.addEventListener('DOMContentLoaded', () => { try { mountOrReuse(); } catch {} }, { once: true });
      return { ok: true, status: 'deferred', codeHash: targetHash };
    }
    return mountOrReuse();
  } catch (err) {
    return { ok: false, status: 'error', channel: '__CH__', error: String(err && err.message || err).slice(0, 300), stack: String(err && err.stack || '').slice(0, 600) };
  }
  })()`).replace("status:'error',channel:'__CH__'", "status: 'error', channel: 'effortSlider'");

const CONTEXT_MENU_WRAPPER_TPL = minifyJs(`(() => {
  try {
${CHANNEL_MAIN_FRAME_HOST_GUARD}

    const cleanupCtx = () => {
      try { (window.__agPrismContextMenu || globalThis.__agPrismContextMenu)?.destroy?.(); } catch {}
      try { document.querySelectorAll?.('.ag-cs-ctx-menu,.ag-cs-ctx-toast')?.forEach?.((n) => n.remove()); } catch {}
      try { delete window.__agPrismContextMenu; } catch {}
      try { delete globalThis.__agPrismContextMenu; } catch {}
    };
    const getLiveCfg = () => {
      try {
        const st = (window.__agPrism || window.__agClaudeStyle)?.getState?.();
        return st && st.cfg && typeof st.cfg === 'object' ? st.cfg : null;
      } catch { return null; }
    };

    const bootCfg = __BC__;
    const targetHash = __TH__;
    const mountOrReuse = () => {
      if (needDomMarkerOnReady && !hasDomMarker() && (isPlainHttpLocalhost || !/\\bantigravity\\b/i.test(String(document.title || '')))) {
        return { ok: false, status: 'skipped-non-host' };
      }
      const liveCfg = getLiveCfg();
      if (liveCfg && (liveCfg.contextMenu === false || liveCfg.contextMenu === 'off')) {
        cleanupCtx();
        return { ok: true, status: 'off', skippedByLiveCfg: true };
      }
      const effectiveCfg = liveCfg || bootCfg;
      const syncOpts = {
        enabled: effectiveCfg.contextMenu !== false && effectiveCfg.contextMenu !== 'off',
        lang: effectiveCfg.language || effectiveCfg.lang || 'auto',
        motionLevel: effectiveCfg.motionLevel || 'ultra',
      };
      const existing = window.__agPrismContextMenu || globalThis.__agPrismContextMenu;
      if (existing && existing.__prismCodeHash === targetHash && !existing.getState?.()?.destroyed && typeof existing.sync === 'function') {
        try { existing.sync(syncOpts); } catch {}
        return { ok: true, reused: true, codeHash: targetHash };
      }

      cleanupCtx();
      {;__RT__;}

      const mounted = window.__agPrismContextMenu || globalThis.__agPrismContextMenu;
      if (mounted && typeof mounted === 'object') {
        mounted.__prismCodeHash = targetHash;
        try { window.__agPrismContextMenu = mounted; } catch {}
        try { globalThis.__agPrismContextMenu = mounted; } catch {}
      }
      try { mounted?.sync?.(syncOpts); } catch {}
      return { ok: true, status: 'mounted', codeHash: targetHash };
    };

    if ((needDomMarkerOnReady || !document.documentElement) && typeof document.addEventListener === 'function') {
      document.addEventListener('DOMContentLoaded', () => { try { mountOrReuse(); } catch {} }, { once: true });
      return { ok: true, status: 'deferred', codeHash: targetHash };
    }
    return mountOrReuse();
  } catch (err) {
    return { ok: false, status: 'error', channel: '__CH__', error: String(err && err.message || err).slice(0, 300), stack: String(err && err.stack || '').slice(0, 600) };
  }
  })()`).replace("status:'error',channel:'__CH__'", "status: 'error', channel: 'contextMenu'");

function unwrapConfigAndOpts(config, opts, cfgKeys) {
  let resolvedCfg = config;
  let resolvedOpts = opts;
  if (
    !resolvedOpts &&
    config &&
    typeof config === 'object' &&
    ('cachePath' in config || 'noDiskCache' in config || 'deferCacheWrite' in config) &&
    !cfgKeys.some((k) => k in config)
  ) {
    resolvedOpts = config;
    resolvedCfg = null;
  }
  return { resolvedCfg, resolvedOpts };
}

function createRuntimeChannelBuilders({ rootDir, readConfig, bundleCache }) {
  // ── Channel 14: Pure Starfield Reasoning Effort Slider + Effort Memory ─────
  function shouldEnableEffortSlider(config = null) {
    const cfg = config && typeof config === 'object' ? reconcileConfigAliases(config) : readConfig();
    const raw = cfg.effortSliderModule !== undefined ? cfg.effortSliderModule : cfg.effortSlider;
    return raw !== 'off' && raw !== false;
  }

  function readCompiledEffortSliderAssets(opts = null) {
    const msRel = 'vendor/effort-slider/model-sync-helper.js';
    const upRel = 'vendor/effort-slider/upstream-client.js';
    const coRel = 'vendor/effort-slider/slider-coexist.js';
    const msPath = path.join(rootDir, 'vendor', 'effort-slider', 'model-sync-helper.js');
    const upPath = path.join(rootDir, 'vendor', 'effort-slider', 'upstream-client.js');
    const coPath = path.join(rootDir, 'vendor', 'effort-slider', 'slider-coexist.js');
    if (!fs.existsSync(upPath) || !fs.existsSync(coPath)) {
      return { sig: '', minRuntime: '', codeHash: '' };
    }
    const hasMs = fs.existsSync(msPath);
    const sig = `pure|${hasMs ? getFileSig(msPath) : 'noms'}|${getFileSig(upPath)}|${getFileSig(coPath)}`;
    const cachePath = resolveBundleCachePathOption(opts);
    const curMem = bundleCache.getChannelMemCache('effortSlider');
    if (!cachePath && curMem && curMem.sig === sig && curMem.codeHash) {
      return curMem;
    }
    const fileEntries = [];
    if (hasMs) fileEntries.push({ rel: msRel, fullPath: msPath });
    fileEntries.push({ rel: upRel, fullPath: upPath }, { rel: coRel, fullPath: coPath });
    return bundleCache.resolveChannelAssetsWithDiskCache({
      channelName: 'effortSlider',
      sig,
      fileEntries,
      opts,
      compileFn: () => {
        const upRaw = stripUnusedUpstreamMenuObserver(fs.readFileSync(upPath, 'utf8'));
        const coRaw = fs.readFileSync(coPath, 'utf8');
        const msRaw = hasMs ? fs.readFileSync(msPath, 'utf8') : '';
        const parts = [
          'globalThis.__agCodexEffortSliderDisableAutoBoot=true;',
          ...(msRaw ? [minifySingleSource(msRaw, { allowMemberProps: false })] : []),
          minifySingleSource(upRaw, { allowMemberProps: false }),
          minifySingleSource(coRaw, { allowMemberProps: false }),
        ];
        const baseline = parts.join('\n');
        let minRuntime = baseline;
        try {
          const combined = [
            'globalThis.__agCodexEffortSliderDisableAutoBoot=true;',
            ...(msRaw ? [msRaw] : []),
            upRaw,
            coRaw,
          ].join(';\n');
          const tokens = desugarInterpolatedTemplateTokens(mangleSafeLocals(foldStaticCssConstTokens(tokenizeJs(combined))));
          const occurrences = scanModulePoolCandidates(tokens, false);
          const selected = [];
          for (const [strVal, list] of occurrences.entries()) {
            const valBytes = Buffer.byteLength(strVal, 'utf8');
            const totalOrig = list.reduce((s, x) => s + x.origBytes, 0);
            const hasStrLit = list.some((x) => x.kind === 'str');
            if ((list.length >= 2 && totalOrig > valBytes * 0.35 + 4 + list.length * 2) || (hasStrLit && valBytes >= 8)) {
              selected.push({ strVal, list, totalOrig });
            }
          }
          if (selected.length > 0) {
            selected.sort((a, b) => b.list.length - a.list.length || b.totalOrig - a.totalOrig);
            const packed = applyModulePoolReplacements(tokens, selected, (activeItems, bodyCode) => {
              const varNames = activeItems.map((x) => x.varName);
              const joined = activeItems.map((x) => x.strVal).join('\x7f');
              const poolExpr = packDeflateBase91Expr(joined, { lzThreshold: 760, sharedGlobal: true });
              return `{const[${varNames.join(',')}]=${poolExpr}.split("\\x7f");${bodyCode}}`;
            });
            if (packed && Buffer.byteLength(packed, 'utf8') + 20 < Buffer.byteLength(baseline, 'utf8')) {
              new vm.Script(packed, { filename: 'effort-slider-channel-bundle.js' });
              minRuntime = packed;
            }
          }
        } catch {}
        const codeHash = computeHash(minRuntime);
        return { minRuntime, codeHash };
      },
      toCacheEntry: (assets, sourceHash) => ({
        sourceHash,
        codeHash: assets.codeHash,
        minRuntime: assets.minRuntime,
        payloadSha256: sha256Text(`${assets.codeHash}\0${assets.minRuntime}`),
        updatedAt: Date.now(),
      }),
      fromCacheEntry: (entry) => ({
        minRuntime: entry.minRuntime,
        codeHash: entry.codeHash,
      }),
    });
  }

  function buildEffortSliderChannelExpression(config = null, opts = null) {
    const { resolvedCfg, resolvedOpts } = unwrapConfigAndOpts(config, opts, ['effortSliderModule', 'effortSlider', 'effortMemory']);
    const cfg = resolvedCfg && typeof resolvedCfg === 'object' ? reconcileConfigAliases(resolvedCfg) : readConfig();
    if (!shouldEnableEffortSlider(cfg)) return '';
    const { minRuntime, codeHash } = readCompiledEffortSliderAssets(resolvedOpts);
    if (!minRuntime || !codeHash) return '';
    const bootCfg = {
      effortSliderModule: cfg.effortSliderModule || 'auto',
      effortMemory: cfg.effortMemory === 'off' || cfg.effortMemory === false ? 'off' : 'on',
      language: cfg.language || cfg.lang || 'auto',
    };
    const tplMap = {
      __BC__: serializeJsonForEval(bootCfg),
      __TH__: serializeJsonForEval(codeHash),
      __RT__: minRuntime,
    };
    return tagChannelExpressionHash(EFFORT_SLIDER_WRAPPER_TPL.replace(/__BC__|__TH__|__RT__/g, (m) => tplMap[m]), codeHash);
  }

  // ── Channel 16: Conversation Right-Click /btw Context Menu ─────────────────
  function shouldEnableContextMenu(config = null) {
    const cfg = config && typeof config === 'object' ? reconcileConfigAliases(config) : readConfig();
    return cfg.contextMenu !== false && cfg.contextMenu !== 'off';
  }

  function readCompiledContextMenuAssets(opts = null) {
    const rel = 'context-menu-btw.js';
    const filePath = path.join(rootDir, rel);
    if (!fs.existsSync(filePath)) return { sig: '', minRuntime: '', codeHash: '' };
    const sig = getFileSig(filePath);
    const cachePath = resolveBundleCachePathOption(opts);
    const curMem = bundleCache.getChannelMemCache('contextMenu');
    if (!cachePath && curMem && curMem.sig === sig && curMem.codeHash) return curMem;
    return bundleCache.resolveChannelAssetsWithDiskCache({
      channelName: 'contextMenu',
      sig,
      fileEntries: [{ rel, fullPath: filePath }],
      opts,
      compileFn: () => {
        const minRuntime = minifySingleSource(fs.readFileSync(filePath, 'utf8'), { allowMemberProps: false });
        const codeHash = computeHash(minRuntime);
        return { minRuntime, codeHash };
      },
      toCacheEntry: (assets, sourceHash) => ({
        sourceHash,
        codeHash: assets.codeHash,
        minRuntime: assets.minRuntime,
        payloadSha256: sha256Text(`${assets.codeHash}\0${assets.minRuntime}`),
        updatedAt: Date.now(),
      }),
      fromCacheEntry: (entry) => ({
        minRuntime: entry.minRuntime,
        codeHash: entry.codeHash,
      }),
    });
  }

  function buildContextMenuChannelExpression(config = null, opts = null) {
    const { resolvedCfg, resolvedOpts } = unwrapConfigAndOpts(config, opts, ['contextMenu', 'language', 'lang', 'motionLevel']);
    const cfg = resolvedCfg && typeof resolvedCfg === 'object' ? reconcileConfigAliases(resolvedCfg) : readConfig();
    if (!shouldEnableContextMenu(cfg)) return '';
    const { minRuntime, codeHash } = readCompiledContextMenuAssets(resolvedOpts);
    if (!minRuntime || !codeHash) return '';
    const bootCfg = {
      contextMenu: true,
      language: cfg.language || cfg.lang || 'auto',
      motionLevel: cfg.motionLevel || 'ultra',
    };
    const tplMap = {
      __BC__: serializeJsonForEval(bootCfg),
      __TH__: serializeJsonForEval(codeHash),
      __RT__: minRuntime,
    };
    return tagChannelExpressionHash(CONTEXT_MENU_WRAPPER_TPL.replace(/__BC__|__TH__|__RT__/g, (m) => tplMap[m]), codeHash);
  }

  return {
    shouldEnableEffortSlider,
    buildEffortSliderChannelExpression,
    shouldEnableContextMenu,
    buildContextMenuChannelExpression,
  };
}

module.exports = {
  createRuntimeChannelBuilders,
};
