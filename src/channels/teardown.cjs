// 全量卸载清理表达式（REMOVE_EXPRESSION）与磁盘数据清理白名单
'use strict';

const { STYLE_ID, LEGACY_STYLE_ID } = require('../config/schema.cjs');
const channelTeardowns = require('./channel-teardowns.cjs');

const PURGE_DATA_FILES = Object.freeze([
  'obsidian-prism-config.backup.json',
]);

const REMOVE_EXPRESSION = `(() => {
  const _hadStyleOrRt = Boolean(document.getElementById?.(${JSON.stringify(STYLE_ID)}) || window.__agPrism || window.__agClaudeStyle || window.__agPrismCssMgr);
${Object.values(channelTeardowns.CHANNEL_TEARDOWN_MAP).map((expr) => `  try { ${expr}; } catch {}`).join('\n')}
  if (Array.isArray(globalThis.__agCsCleanups)) {
    while (globalThis.__agCsCleanups.length) {
      const fn = globalThis.__agCsCleanups.pop();
      try { if (typeof fn === 'function') fn(); } catch {}
    }
  }
  delete globalThis.__agCsCleanups;
  try { (window.__agPrismDomBus || globalThis.__agPrismDomBus)?.dispose?.(document, window); } catch {}
  try { (window.__agPrismReducedMotionGuard || globalThis.__agPrismReducedMotionGuard)?.dispose?.(document); } catch {}
  try { (window.__agPrismBatteryPowerGuard || globalThis.__agPrismBatteryPowerGuard)?.dispose?.(document, window); } catch {}
  try { (window.__agPrismRippleWorker || globalThis.__agPrismRippleWorker)?.disposeAll?.(); } catch {}
  try {
    if (window.__agPrism && typeof window.__agPrism.destroy === 'function') window.__agPrism.destroy();
    else if (window.__agClaudeStyle && typeof window.__agClaudeStyle.destroy === 'function') window.__agClaudeStyle.destroy();
  } catch {}
  delete globalThis.__agCsUiMain;
  for (const k of [
    '__agPrism', '__agClaudeStyle', '__agSP', '__agM',
    '__agPrismHomeRippleHost', '__agPrismStreamChoreography', '__agPrismConvAura',
    '__agPrismMiniSettings', '__agPrismRipple', '__agRippleForce2D',
    '__agMotionEngine', '__agCsRippleCore', '__agDomBus', '__agPrismDomBus',
    '__agPrismReducedMotion', '__agPrismApplyIgnoreReducedMotion',
    '__agPrismReducedMotionGuard', '__agPrismBatteryPowerGuard', '__agPrismRippleWorker',
  ]) {
    try { delete window[k]; } catch {}
    try { delete globalThis[k]; } catch {}
  }
  try { document.getElementById?.(${JSON.stringify(STYLE_ID)})?.remove?.(); } catch {}
  try { document.getElementById?.(${JSON.stringify(LEGACY_STYLE_ID)})?.remove?.(); } catch {}
  try { window.__agPrismCssMgr?.dispose?.(); delete window.__agPrismCssMgr; } catch {}
  const root = document.documentElement;
  if (root) {
    [
      'data-ag-prism', 'data-ag-cs-style', 'data-ag-cs-theme', 'data-ag-cs-motion',
      'data-ag-cs-battery-saving', 'data-ag-cs-ignore-rm', 'data-ag-cs-perf-mode',
      'data-ag-cs-stream-active', 'data-ag-cs-target-fps', 'data-ag-cs-effort-slider',
      'data-ces-slider-ready', 'data-ag-cs-has-crab', 'data-ag-cs-model-menu',
      'data-ag-cs-takeover-open', 'data-ag-cs-lang', 'data-ag-cs-accent',
      'data-ag-cs-ambient', 'data-ag-cs-dark-aura', 'data-ag-cs-dark-aura-style',
      'data-ag-cs-win-blur', 'data-ag-cs-blur-p', 'data-ag-cs-doc-hidden',
      'data-ag-cs-mascot-drag', 'data-ag-cs-conv-ripple',
    ].forEach((attr) => root.removeAttribute(attr));
  }
  try {
    document.querySelectorAll?.(
      '.ag-cs-ripple-host, .ag-cs-conv-aura-host, .ag-cs-thinking-spark, .ag-cs-liftoff-veil, .ag-cs-ctx-menu, .ag-cs-ctx-toast, .ag-pm-root, .ag-pm-trigger-slot, .ag-pm-pop, #ag-prism-overlay-portal'
    ).forEach((n) => n.remove?.());
  } catch {}
  try {
    const _unwrapParents = new Set();
    document.querySelectorAll?.('.ag-cs-stream-chunk, .ag-cs-thought-chunk, .ag-prism-thought-chunk').forEach((sp) => {
      const p = sp.parentNode;
      if (!p) return;
      while (sp.firstChild) p.insertBefore(sp.firstChild, sp);
      sp.remove?.();
      _unwrapParents.add(p);
    });
    _unwrapParents.forEach((p) => { try { p.normalize?.(); } catch {} });
  } catch {}
  try {
    document.querySelectorAll?.('[data-ag-cs-sonar], [data-ag-cs-liftoff-bubble], [data-ag-cs-caustic], [data-ag-cs-fiber-camp], [data-ag-cs-thought-streaming], [data-ag-row-stagger], [data-ag-cs-conv-seat]').forEach((el) => {
      ['data-ag-cs-sonar', 'data-ag-cs-liftoff-bubble', 'data-ag-cs-caustic', 'data-ag-cs-fiber-camp', 'data-ag-cs-thought-streaming', 'data-ag-row-stagger', 'data-ag-cs-conv-seat'].forEach((a) => el.removeAttribute?.(a));
    });
  } catch {}
  try {
    if (typeof CSS !== 'undefined' && CSS.highlights) {
      for (let i = 0; i < 5; i++) CSS.highlights.delete('ag-stream-f' + i);
    }
  } catch {}
  return { removed: true, hadPrior: _hadStyleOrRt };
})()`;

function getChannelTeardownExpression(id) {
  return channelTeardowns.CHANNEL_TEARDOWN_MAP[id] || '';
}

module.exports = {
  ...channelTeardowns,
  PURGE_DATA_FILES,
  REMOVE_EXPRESSION,
  getChannelTeardownExpression,
};
