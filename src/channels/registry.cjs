// 声明式多通道微内核注册表（4 通道唯一真相源：Ch10 桌宠 / Ch10.5 羁绊图鉴 / Ch14 思考滑条 / Ch16 对话右键菜单）
'use strict';

const { reconcileConfigAliases } = require('../config/schema.cjs');
const { buildPageHealthProbeExpression: buildHealthProbe } = require('./channel-health-probe.cjs');
const {
  CHANNEL_STATIC_SPECS,
  CHANNEL_CACHE_NAMES,
  CHANNEL_CACHE_FORMAT_MAP,
  RUNTIME_TIER_CHANNEL_IDS,
} = require('./channel-specs.cjs');

function buildPageHealthProbeExpression(specs = CHANNEL_STATIC_SPECS) {
  return buildHealthProbe(specs);
}

function createChannelRegistry({ builders, readConfig, teardownMap = null }) {
  const specMap = new Map(CHANNEL_STATIC_SPECS.map((s) => [s.id, s]));

  const bindEntry = (id, shouldEnable, build, buildForReport) => {
    const spec = specMap.get(id);
    const resolvedShouldEnable =
      typeof shouldEnable === 'function'
        ? shouldEnable
        : (cfg) => spec.defaultShouldEnable(cfg && typeof cfg === 'object' ? reconcileConfigAliases(cfg) : readConfig());
    const teardownExpr =
      (teardownMap && teardownMap[id]) ||
      (builders && spec.fields.cdpRemoveConst && builders[spec.fields.cdpRemoveConst]) ||
      '';
    return Object.freeze({
      ...spec,
      shouldEnable: resolvedShouldEnable,
      build,
      teardown: teardownExpr,
      _buildForReport: buildForReport || ((cfg, opts) => build(cfg, opts)),
    });
  };

  const CHANNEL_REGISTRY = Object.freeze([
    bindEntry('mascot', builders.shouldEnableMascot, builders.buildMascotChannelExpression),
    bindEntry('mascotBond', builders.shouldEnableMascotBond, builders.buildMascotBondChannelExpression),
    bindEntry('effortSlider', builders.shouldEnableEffortSlider, builders.buildEffortSliderChannelExpression),
    bindEntry('contextMenu', builders.shouldEnableContextMenu, builders.buildContextMenuChannelExpression),
  ]);

  const registryById = new Map(CHANNEL_REGISTRY.map((ch) => [ch.id, ch]));
  const findChannel = (id) => (typeof id === 'string' && id ? registryById.get(id) || null : null);
  const getChannelsByTier = (tier) => CHANNEL_REGISTRY.filter((ch) => ch.tier === tier);
  const getChannelsByInjectMode = (injectMode) => CHANNEL_REGISTRY.filter((ch) => ch.injectMode === injectMode);
  const getChannelDescriptors = () =>
    CHANNEL_REGISTRY.map((ch) => ({
      id: ch.id,
      cacheKey: ch.cacheKey,
      channelNumber: ch.channelNumber,
      order: ch.order,
      tier: ch.tier,
      injectMode: ch.injectMode,
      label: ch.label,
      mountGlobal: ch.mountGlobal,
      probeKey: ch.probeKey,
      configKeys: [...ch.configKeys],
      files: [...ch.files],
      budgetBytes: ch.budgetBytes,
      hasTeardown: typeof ch.teardown === 'string' && ch.teardown.length > 0,
    }));

  function getChannelBudgetReport(config = null, opts = null) {
    const cfg = config && typeof config === 'object' ? reconcileConfigAliases(config) : readConfig();
    const buildOpts = opts && typeof opts === 'object' ? opts : { noDiskCache: true };
    const channels = [];
    const overBudgetChannels = [];
    let totalBytes = 0;
    let totalBudgetBytes = 0;

    for (const ch of CHANNEL_REGISTRY) {
      const enabled = Boolean(ch.shouldEnable(cfg));
      const expr = enabled ? String(ch._buildForReport(cfg, buildOpts) || '') : '';
      const bytes = Buffer.byteLength(expr, 'utf8');
      const withinBudget = bytes <= ch.budgetBytes;
      totalBytes += bytes;
      totalBudgetBytes += ch.budgetBytes;
      if (!withinBudget) overBudgetChannels.push(ch.id);
      channels.push({
        id: ch.id,
        channelNumber: ch.channelNumber,
        label: ch.label,
        enabled,
        bytes,
        budgetBytes: ch.budgetBytes,
        withinBudget,
        files: [...ch.files],
        configKeys: [...ch.configKeys],
      });
    }

    return { ok: overBudgetChannels.length === 0, totalBytes, totalBudgetBytes, overBudgetChannels, channels };
  }

  return {
    CHANNEL_REGISTRY,
    CHANNEL_CACHE_NAMES,
    RUNTIME_TIER_CHANNEL_IDS,
    buildPageHealthProbeExpression,
    findChannel,
    getChannelsByTier,
    getChannelsByInjectMode,
    getChannelDescriptors,
    getChannelBudgetReport,
  };
}

module.exports = {
  CHANNEL_STATIC_SPECS,
  CHANNEL_CACHE_NAMES,
  CHANNEL_CACHE_FORMAT_MAP,
  RUNTIME_TIER_CHANNEL_IDS,
  buildPageHealthProbeExpression,
  createChannelRegistry,
};
