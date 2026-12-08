// 声明式多通道静态规格表（4 条按需通道唯一真相源：Ch10 桌宠 / Ch10.5 羁绊图鉴 / Ch14 思考滑条 / Ch16 对话右键菜单）
'use strict';

const { defineSpec } = require('./channel-spec.cjs');

const gExpr = (g) => `(window.${g} || globalThis.${g})`;
const stdProbe = (hasKey, hashKey, g, extra = '') => [
  `${hasKey}: Boolean(${gExpr(g)}${extra ? ` && ${extra.replace(/\$g/g, gExpr(g))}` : ''})`,
  `${hashKey}: String(${gExpr(g)}?.__prismCodeHash || '')`,
];

const CHANNEL_STATIC_SPECS = Object.freeze([
  defineSpec({
    id: 'mascot', channelNumber: 10, order: 100, tier: 'addon',
    label: 'Dual Mascot Rig', configKeys: ['mascot'],
    files: ['src/runtime/mascot-hop-transition.js', 'src/runtime/mascot-winter-decor.js', 'dual-mascot-rig.js'],
    mountGlobal: '__agDualMascotRig', budgetBytes: 144 * 1024,
    probeLines: stdProbe('hasMascot', 'mascotCodeHash', '__agDualMascotRig'),
    fieldOverrides: {
      cdpShouldFn: 'shouldEnableMascot', cdpBuildFn: 'buildMascotChannelExpression',
      cdpRemoveConst: 'MASCOT_REMOVE_EXPRESSION',
    },
    defaultShouldEnable: (cfg) => cfg?.mascot !== 'off' && cfg?.mascot !== false,
    cfgSig: (cfg) => (cfg?.mascot === 'off' || cfg?.mascot === false ? 'off' : String(cfg?.mascot || 'crab')),
  }),
  defineSpec({
    id: 'mascotBond', channelNumber: 10.5, order: 105, tier: 'addon', topLevelPack: true,
    label: 'Mascot Bond & Codex UI', configKeys: ['mascot'],
    files: ['src/runtime/mascot-bond-core.js', 'src/runtime/mascot-bond-i18n.js', 'src/runtime/mascot-codex-ui.js'],
    mountGlobal: '__agPrismMascotBond', budgetBytes: 64 * 1024,
    probeLines: stdProbe('hasMascotBond', 'mascotBondCodeHash', '__agPrismMascotBond'),
    fieldOverrides: {
      cdpShouldFn: 'shouldEnableMascotBond', cdpBuildFn: 'buildMascotBondChannelExpression',
      cdpRemoveConst: 'MASCOT_BOND_REMOVE_EXPRESSION',
    },
    defaultShouldEnable: (cfg) => cfg?.mascot !== 'off' && cfg?.mascot !== false,
    cfgSig: (cfg) => (cfg?.mascot === 'off' || cfg?.mascot === false ? 'off' : String(cfg?.mascot || 'crab')),
  }),
  defineSpec({
    id: 'effortSlider', channelNumber: 14, order: 140, tier: 'runtime', topLevelPack: true, staticRuntimePack: true,
    label: 'Starfield Reasoning Effort Slider', configKeys: ['effortSliderModule', 'effortMemory'],
    files: ['vendor/effort-slider/model-sync-helper.js', 'vendor/effort-slider/upstream-client.js', 'vendor/effort-slider/slider-coexist.js'],
    mountGlobal: '__agPrismEffortSlider', respectSkippedByLiveCfg: true, budgetBytes: 112 * 1024,
    probeLines: stdProbe('hasEffortSlider', 'effortSliderCodeHash', '__agPrismEffortSlider'),
    defaultShouldEnable: (cfg) => {
      const raw = cfg?.effortSliderModule !== undefined ? cfg.effortSliderModule : cfg?.effortSlider;
      return raw !== 'off' && raw !== false;
    },
    cfgSig: (cfg) => {
      const raw = cfg?.effortSliderModule !== undefined ? cfg.effortSliderModule : cfg?.effortSlider;
      if (raw === 'off' || raw === false) return 'off';
      const mem = cfg?.effortMemory === 'off' || cfg?.effortMemory === false ? 'off' : 'on';
      return `${String(raw || 'auto')}:${mem}`;
    },
  }),
  defineSpec({
    id: 'contextMenu', channelNumber: 16, order: 160, tier: 'runtime', topLevelPack: true, staticRuntimePack: true,
    label: 'Context Menu & /btw Side Chat', configKeys: ['contextMenu', 'language', 'motionLevel'],
    files: ['context-menu-btw.js'], mountGlobal: '__agPrismContextMenu',
    respectSkippedByLiveCfg: true, budgetBytes: 32 * 1024,
    probeLines: stdProbe('hasContextMenu', 'contextMenuCodeHash', '__agPrismContextMenu', '!$g.getState?.()?.destroyed'),
    defaultShouldEnable: (cfg) => cfg?.contextMenu !== false && cfg?.contextMenu !== 'off',
    cfgSig: (cfg) => (cfg?.contextMenu === false || cfg?.contextMenu === 'off' ? 'off' : 'on'),
  }),
]);

const CHANNEL_CACHE_NAMES = Object.freeze(CHANNEL_STATIC_SPECS.map((s) => s.cacheKey));
const CHANNEL_CACHE_FORMAT_MAP = Object.freeze(
  Object.fromEntries(CHANNEL_STATIC_SPECS.map((s) => [s.cacheKey, s.cacheFormat]))
);
const RUNTIME_TIER_CHANNEL_IDS = Object.freeze(
  CHANNEL_STATIC_SPECS.filter((s) => s.tier === 'runtime').map((s) => s.id)
);

module.exports = {
  CHANNEL_STATIC_SPECS,
  CHANNEL_CACHE_NAMES,
  CHANNEL_CACHE_FORMAT_MAP,
  RUNTIME_TIER_CHANNEL_IDS,
};
