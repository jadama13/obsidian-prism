// 通道 10（像素桌宠主引擎 + 跨窗格跃迁 + 冬日装饰）独立按需编译器（关闭态 0 B）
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
const { minifyCss } = require('../compiler/css-pack.cjs');
const { tokenizeJs } = require('../compiler/js-tokenizer.cjs');
const { mangleSafeLocals } = require('../compiler/js-mangler.cjs');
const { desugarInterpolatedTemplateTokens, foldStaticCssConstTokens } = require('../compiler/part-preprocess.cjs');
const {
  minifySingleSource,
  scanModulePoolCandidates,
  applyModulePoolReplacements,
} = require('../compiler/js-string-pool.cjs');
const { packDeflateBase91Expr } = require('../compiler/pack-deflate-b91.cjs');
const { tagChannelExpressionHash } = require('./channel-spec.cjs');

function createMascotChannelBuilder({ rootDir, readConfig, bundleCache }) {
  function shouldEnableMascot(config = null) {
    if (config && typeof config === 'object' && config.features && config.features.mascot === false) return false;
    const cfg = config && typeof config === 'object' ? reconcileConfigAliases(config) : readConfig();
    if (cfg && cfg.features && cfg.features.mascot === false) return false;
    return cfg.mascot !== 'off' && cfg.mascot !== false;
  }

  function readCompiledMascotAssets(opts = null) {
    const hopPath = path.join(rootDir, 'src', 'runtime', 'mascot-hop-transition.js');
    const winterPath = path.join(rootDir, 'src', 'runtime', 'mascot-winter-decor.js');
    const mascotPath = path.join(rootDir, 'dual-mascot-rig.js');
    if (!fs.existsSync(mascotPath)) {
      return { sig: '', minRuntime: '', codeHash: '' };
    }
    const hasHop = fs.existsSync(hopPath);
    const hasWinter = fs.existsSync(winterPath);
    const sig = `${hasHop ? getFileSig(hopPath) : '0'}|${hasWinter ? getFileSig(winterPath) : '0'}|${getFileSig(mascotPath)}`;
    const cachePath = resolveBundleCachePathOption(opts);
    const curMem = bundleCache.getChannelMemCache('mascot');
    if (!cachePath && curMem && curMem.sig === sig && curMem.codeHash) {
      return curMem;
    }
    const fileEntries = [];
    if (hasHop) fileEntries.push({ rel: 'src/runtime/mascot-hop-transition.js', fullPath: hopPath });
    if (hasWinter) fileEntries.push({ rel: 'src/runtime/mascot-winter-decor.js', fullPath: winterPath });
    fileEntries.push({ rel: 'dual-mascot-rig.js', fullPath: mascotPath });

    return bundleCache.resolveChannelAssetsWithDiskCache({
      channelName: 'mascot',
      sig,
      fileEntries,
      opts,
      compileFn: () => {
        const parts = [];
        if (hasHop) {
          let hopRaw = fs.readFileSync(hopPath, 'utf8');
          hopRaw = hopRaw.replace(/const HOP_CSS\s*=\s*(\[[\s\S]*?\]\.join\(''\));/, (m, expr) => {
            try {
              const val = vm.runInNewContext(expr, {}, { timeout: 500 });
              if (typeof val === 'string') return `const HOP_CSS = ${JSON.stringify(minifyCss(val))};`;
            } catch {}
            return m;
          });
          parts.push(hopRaw);
        }
        if (hasWinter) parts.push(fs.readFileSync(winterPath, 'utf8'));
        parts.push(fs.readFileSync(mascotPath, 'utf8'));
        const baseline = parts.map((p) => minifySingleSource(p, { allowMemberProps: false })).join(';\n');
        let minRuntime = baseline;
        try {
          const combined = parts.join(';\n');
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
              new vm.Script(packed, { filename: 'mascot-channel-bundle.js' });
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

  const MASCOT_WRAPPER_TPL = (
    '(()=>{' +
    minifySingleSource(
      `try{const w=window,g=globalThis,d=document,p=()=>w.__agPrism||w.__agClaudeStyle;try{if(w.self!==w.top)return{ok:!1,status:'skipped-subframe'}}catch{return{ok:!1,status:'skipped-subframe'}}try{const c=p()?.getState?.()?.cfg;if(c&&(c.mascot==='off'||c.mascot===!1)){try{(w.__agPrismMascotHop||g.__agPrismMascotHop)?.dispose?.()}catch{}try{w.__agDualMascotRig?.dispose?.()}catch{}try{p()?.sync?.()}catch{}try{d.getElementById?.('ag-prism-mascot-hop-style')?.remove?.()}catch{}try{d.querySelectorAll?.('.ag-cs-crab,.ag-cs-dual-stage,.ag-v2-habitat-prop,.ag-prism-mascot-hop-layer').forEach(n=>{try{n.__agMascotApi?.dispose?.()}catch{}n.remove?.()})}catch{}try{d.querySelectorAll?.('[data-ag-cs-crab-anchor]').forEach(n=>n.removeAttribute?.('data-ag-cs-crab-anchor'))}catch{}try{d.documentElement?.removeAttribute?.('data-ag-cs-has-crab');d.documentElement?.removeAttribute?.('data-ag-cs-mascot-drag')}catch{}try{delete w.__agDualMascotRig;delete g.__agDualMascotRig;delete w.__agPrismMascotArt;delete g.__agPrismMascotArt;delete w.__agPrismMascotHop;delete g.__agPrismMascotHop}catch{}return{ok:!0,status:'off',skippedByLiveCfg:!0}}}catch{}const tH=__TH__,ex=g.__agDualMascotRig||w.__agDualMascotRig;if(ex&&ex.__prismCodeHash===tH)return{ok:!0,reused:!0,codeHash:tH};__RT__;try{const m=g.__agDualMascotRig||w.__agDualMascotRig;if(m&&typeof m==='object'){m.__prismCodeHash=tH;w.__agDualMascotRig=m}}catch{}try{p()?.sync?.()}catch{}return{ok:!0,codeHash:tH}}catch(err){return __ERR__(err)}`,
      { allowMemberProps: false }
    ).replace(
      /__ERR__\(([^)]+)\)/,
      (_, v) => `{ok:!1,status:'error',channel:'mascot',error:String(${v}&&${v}.message||${v}).slice(0,300),stack:String(${v}&&${v}.stack||'').slice(0,600)}`
    ) +
    '})()'
  );

  function buildMascotChannelExpression(config = null, opts = null) {
    if (!shouldEnableMascot(config)) return '';
    const { minRuntime, codeHash } = readCompiledMascotAssets(opts);
    if (!minRuntime || !codeHash) return '';
    const hashJson = serializeJsonForEval(codeHash);
    const tplMap = { __TH__: hashJson, __RT__: minRuntime };
    return tagChannelExpressionHash(MASCOT_WRAPPER_TPL.replace(/__TH__|__RT__/g, (m) => tplMap[m]), codeHash);
  }

  return {
    shouldEnableMascot,
    buildMascotChannelExpression,
  };
}

module.exports = {
  createMascotChannelBuilder,
};
