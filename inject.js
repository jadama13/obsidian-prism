#!/usr/bin/env node
// Inject Prism Pet & Motion into running Antigravity windows over CDP (--watch for live hot-reload).
'use strict';

const fs = require('fs');
const path = require('path');
const cdp = require('./cdp.js');

const {
  SETTING_BINDING,
  LEGACY_SETTING_BINDING,
  CHANNEL_REGISTRY,
  validateConfigEntry,
  isEligibleTarget,
  readConfig,
  writeConfig,
  readPort,
  listPages,
  CdpSession,
  buildInjectExpression,
  buildConfigRefreshExpression,
} = cdp;

async function syncChannelsOnce(session, cfg) {
  for (const ch of CHANNEL_REGISTRY) {
    const enabled = Boolean(ch.shouldEnable(cfg));
    if (enabled) {
      const expr = ch.build(cfg);
      if (expr) await session.evaluate(expr).catch(() => {});
    } else if (ch.teardown) {
      await session.evaluate(ch.teardown).catch(() => {});
    }
  }
}

async function injectOnce({ portOverride = null, silent = false } = {}) {
  const port = portOverride || readPort();
  if (!port) {
    if (!silent) console.error('[prism-motion] Antigravity CDP debug port not found. Launch Antigravity with --remote-debugging-port=0.');
    return { ok: false, injected: 0 };
  }
  const cfg = readConfig();
  const ch1Expr = buildInjectExpression(cfg);
  const pages = (await listPages(port).catch(() => [])).filter((p) => isEligibleTarget(p));
  let injected = 0;

  for (const page of pages) {
    let session = null;
    try {
      session = await CdpSession.connect(page.webSocketDebuggerUrl, 4000);
      await session.send('Runtime.enable');
      await session.send('Runtime.addBinding', { name: SETTING_BINDING }).catch(() => {});
      await session.send('Runtime.addBinding', { name: LEGACY_SETTING_BINDING }).catch(() => {});
      const res = await session.evaluate(ch1Expr);
      if (res && res.status !== 'skipped-non-host') {
        await syncChannelsOnce(session, cfg);
        injected += 1;
      }
    } catch (err) {
      if (!silent) console.error(`[prism-motion] Inject failed for ${page.id}: ${err?.message || err}`);
    } finally {
      if (session) session.close();
    }
  }
  if (!silent) console.log(`[prism-motion] Injected into ${injected}/${pages.length} Antigravity window(s).`);
  return { ok: injected > 0, injected, total: pages.length };
}

async function runWatch({ portOverride = null } = {}) {
  const sessions = new Map();
  let stopped = false;

  async function syncAllWindows(forceRecompile = false) {
    const port = portOverride || readPort();
    if (!port) return;
    if (forceRecompile) cdp.resetBundleCacheForTest();
    const cfg = readConfig();
    const ch1Expr = buildInjectExpression(cfg);
    const pages = (await listPages(port).catch(() => [])).filter((p) => isEligibleTarget(p));
    const activeIds = new Set(pages.map((p) => p.id));

    for (const [id, entry] of sessions.entries()) {
      if (!activeIds.has(id) || entry.session.closed) {
        entry.session.close();
        sessions.delete(id);
      }
    }

    for (const page of pages) {
      let entry = sessions.get(page.id);
      if (!entry) {
        let session;
        try {
          session = await CdpSession.connect(page.webSocketDebuggerUrl, 4000);
        } catch {
          continue;
        }
        entry = { id: page.id, session };
        sessions.set(page.id, entry);
        session.onClose = () => sessions.delete(page.id);
        session.on('Runtime.bindingCalled', async (params) => {
          if (params?.name !== SETTING_BINDING && params?.name !== LEGACY_SETTING_BINDING) return;
          try {
            const parsed = JSON.parse(params.payload || '{}');
            const patch = {};
            if (parsed.action === 'patch-batch' && parsed.entries && typeof parsed.entries === 'object') {
              for (const [k, v] of Object.entries(parsed.entries)) {
                if (validateConfigEntry(k, v)) patch[k] = v;
              }
            } else if (typeof parsed.key === 'string' && validateConfigEntry(parsed.key, parsed.value)) {
              patch[parsed.key] = parsed.value;
            }
            if (!Object.keys(patch).length) return;
            const nextCfg = writeConfig({ ...readConfig(), ...patch });
            const refExpr = buildConfigRefreshExpression(nextCfg);
            for (const item of sessions.values()) {
              if (item.session.closed) continue;
              await item.session.evaluate(refExpr).catch(() => {});
              await syncChannelsOnce(item.session, nextCfg);
            }
          } catch {}
        });
        try {
          await session.send('Page.enable');
          await session.send('Runtime.enable');
          await session.send('Runtime.addBinding', { name: SETTING_BINDING }).catch(() => {});
          await session.send('Runtime.addBinding', { name: LEGACY_SETTING_BINDING }).catch(() => {});
          await session.evaluate(ch1Expr);
          await syncChannelsOnce(session, cfg);
          console.log(`[prism-motion] Attached watch session: ${page.id}`);
        } catch {
          sessions.delete(page.id);
          session.close();
        }
      } else if (forceRecompile) {
        await entry.session.evaluate(ch1Expr).catch(() => {});
        await syncChannelsOnce(entry.session, cfg);
      }
    }
  }

  await syncAllWindows(false);
  const poll = setInterval(() => { if (!stopped) void syncAllWindows(false); }, 2500);
  const watcher = fs.watch(__dirname, { persistent: false }, (_ev, fname) => {
    if (!fname || !/\.(?:js|cjs|css|json)$/i.test(fname) || fname.startsWith('.')) return;
    if (!stopped) void syncAllWindows(true);
  });

  const shutdown = () => {
    stopped = true;
    clearInterval(poll);
    try { watcher.close(); } catch {}
    for (const entry of sessions.values()) entry.session.close();
    sessions.clear();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
  console.log('[prism-motion] Watch mode running. Press Ctrl+C to stop.');
}

if (require.main === module) {
  const args = process.argv.slice(2);
  const watch = args.includes('--watch');
  const portIdx = args.indexOf('--port');
  const portOverride = portIdx >= 0 ? Number(args[portIdx + 1]) || null : null;
  (watch ? runWatch({ portOverride }) : injectOnce({ portOverride })).catch((err) => {
    console.error('[prism-motion] Error:', err?.message || err);
    process.exit(1);
  });
}

module.exports = {
  injectOnce,
  runWatch,
};
