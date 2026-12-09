#!/usr/bin/env node
// Stop running Prism Pet & Motion daemon and cleanly remove all injected UI/styles from Antigravity windows.
'use strict';

const fs = require('fs');
const path = require('path');
const {
  PID_FILE,
  REMOVE_EXPRESSION,
  readPort,
  listPages,
  isEligibleTarget,
  CdpSession,
  readPidFromLockFile,
  isExpectedDaemonProcess,
} = require('./cdp.js');

function stopLocalDaemon(pidFile = PID_FILE) {
  try {
    const pid = readPidFromLockFile(pidFile);
    if (pid && pid !== process.pid && isExpectedDaemonProcess(pid)) {
      try { process.kill(pid, 'SIGTERM'); } catch {}
    }
    if (fs.existsSync(pidFile)) {
      const st = fs.lstatSync(pidFile);
      if (!st.isSymbolicLink() && st.isFile()) fs.unlinkSync(pidFile);
    }
    return { stopped: Boolean(pid), pid: pid || null };
  } catch {
    return { stopped: false, pid: null };
  }
}

async function removeFromOpenWindows({ portOverride = null, silent = false } = {}) {
  const port = portOverride || readPort();
  if (!port) {
    if (!silent) console.log('[prism-motion] No active Antigravity CDP port found.');
    return { ok: true, removed: 0 };
  }
  const pages = (await listPages(port).catch(() => [])).filter((p) => isEligibleTarget(p));
  let removed = 0;
  for (const page of pages) {
    let session = null;
    try {
      session = await CdpSession.connect(page.webSocketDebuggerUrl, 4000);
      await session.evaluate(REMOVE_EXPRESSION);
      removed += 1;
    } catch {
      // Best-effort cleanup across open pages
    } finally {
      if (session) session.close();
    }
  }
  if (!silent) console.log(`[prism-motion] Cleaned ${removed}/${pages.length} Antigravity window(s).`);
  return { ok: true, removed, total: pages.length };
}

async function runRemove(opts = {}) {
  const daemonRes = stopLocalDaemon(opts.pidFile || PID_FILE);
  if (daemonRes.stopped) {
    await new Promise((r) => setTimeout(r, 250));
  }
  const winRes = await removeFromOpenWindows(opts);
  return { ok: true, daemon: daemonRes, windows: winRes };
}

if (require.main === module) {
  const args = process.argv.slice(2);
  const portIdx = args.indexOf('--port');
  const portOverride = portIdx >= 0 ? Number(args[portIdx + 1]) || null : null;
  runRemove({ portOverride }).catch((err) => {
    console.error('[prism-motion] Remove error:', err?.message || err);
    process.exit(1);
  });
}

module.exports = {
  stopLocalDaemon,
  removeFromOpenWindows,
  runRemove,
};
