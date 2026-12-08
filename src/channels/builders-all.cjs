// 4 通道按需构建器统一装配工厂（Ch10 桌宠 · Ch10.5 羁绊图鉴 · Ch14 思考滑条 · Ch16 对话右键菜单）
'use strict';

const { createMascotChannelBuilder } = require('./builders-mascot.cjs');
const { createMascotBondBuilder } = require('./builders-mascot-bond.cjs');
const { createRuntimeChannelBuilders } = require('./builders-runtime.cjs');

function createAllChannelBuilders({ rootDir, readConfig, bundleCache }) {
  const baseDeps = { rootDir, readConfig, bundleCache };
  return Object.assign(
    {},
    createMascotChannelBuilder(baseDeps),
    createMascotBondBuilder(baseDeps),
    createRuntimeChannelBuilders(baseDeps)
  );
}

module.exports = {
  createAllChannelBuilders,
};
