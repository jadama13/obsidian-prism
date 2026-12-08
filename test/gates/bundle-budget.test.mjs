import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(import.meta.dirname, '..', '..');
const cdp = require(path.join(ROOT, 'cdp.js'));

const CH1_HARD_LIMIT = 280000;
const CONFIG_REFRESH_HARD_LIMIT = 6144;
const TARGET_LOCALES = ['auto', 'zh-CN', 'en'];

function listTrackedFiles() {
  try {
    const tracked = execFileSync('git', ['ls-files'], {
      cwd: ROOT,
      encoding: 'utf8',
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'ignore'],
    });
    const untracked = execFileSync('git', ['ls-files', '--others', '--exclude-standard'], {
      cwd: ROOT,
      encoding: 'utf8',
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'ignore'],
    });
    return [...new Set([...tracked.split(/\r?\n/), ...untracked.split(/\r?\n/)])]
      .map((s) => s.trim())
      .filter((s) => s && fs.existsSync(path.join(ROOT, s)));
  } catch {
    const out = [];
    const walk = (dir) => {
      for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
        if (ent.name === '.git' || ent.name === 'node_modules' || ent.name === 'dist') continue;
        const abs = path.join(dir, ent.name);
        if (ent.isDirectory()) walk(abs);
        else if (ent.isFile()) out.push(path.relative(ROOT, abs).replace(/\\/g, '/'));
      }
    };
    walk(ROOT);
    return out;
  }
}

test('Law 4: Channel 1 (auto/zh-CN/en) < 280,000 B & incremental configRefresh < 6,144 B', () => {
  const summary = [];
  for (const locale of TARGET_LOCALES) {
    const expr = cdp.buildInjectExpression({ ...cdp.DEFAULT_CONFIG, language: locale });
    const bytes = Buffer.byteLength(expr, 'utf8');
    summary.push(`${locale}=${bytes}B`);
    assert.ok(
      bytes < CH1_HARD_LIMIT,
      `Channel 1 [${locale}] payload ${bytes} B exceeds hard limit ${CH1_HARD_LIMIT} B`
    );
  }

  const refreshExpr = cdp.buildConfigRefreshExpression({ mascot: 'quad' });
  const refreshBytes = Buffer.byteLength(refreshExpr, 'utf8');
  assert.ok(
    refreshBytes < CONFIG_REFRESH_HARD_LIMIT,
    `Incremental configRefresh payload ${refreshBytes} B exceeds hard limit ${CONFIG_REFRESH_HARD_LIMIT} B`
  );

  console.log(`[bundle-budget] Ch1: ${summary.join(', ')} | configRefresh=${refreshBytes}B`);
});

test('Law 4+: Declarative CHANNEL_REGISTRY 4 on-demand channels stay within budgets and compile to 0 B when disabled', () => {
  assert.equal(cdp.CHANNEL_REGISTRY.length, 4, 'Personal-lite CHANNEL_REGISTRY must cover exactly 4 on-demand channels');
  const seenIds = new Set();
  for (const ch of cdp.CHANNEL_REGISTRY) {
    assert.equal(typeof ch.id, 'string');
    assert.ok(ch.id.length > 0 && !seenIds.has(ch.id), `Duplicate or empty channel id: ${ch.id}`);
    seenIds.add(ch.id);
    assert.ok(Array.isArray(ch.configKeys), `Channel ${ch.id} must declare configKeys array`);
    assert.ok(Array.isArray(ch.files) && ch.files.length > 0, `Channel ${ch.id} must declare non-empty files array`);
    assert.ok(Number.isInteger(ch.budgetBytes) && ch.budgetBytes > 0, `Channel ${ch.id} must declare positive integer budgetBytes`);
    assert.equal(typeof ch.shouldEnable, 'function', `Channel ${ch.id} must declare shouldEnable()`);
    assert.equal(typeof ch.build, 'function', `Channel ${ch.id} must declare build()`);
    assert.equal(typeof ch.teardown, 'string');
    assert.ok(ch.teardown.length > 0, `Channel ${ch.id} must declare non-empty teardown expression`);
  }

  const allEnabledCfg = {
    ...cdp.DEFAULT_CONFIG,
    mascot: 'crab',
    effortSliderModule: 'on',
    contextMenu: true,
  };
  const report = cdp.getChannelBudgetReport(allEnabledCfg, { noDiskCache: true });
  assert.equal(report.ok, true, `Over-budget channels: ${report.overBudgetChannels.join(', ')}`);
  const lines = [];
  for (const ch of report.channels) {
    assert.equal(ch.enabled, true, `Channel ${ch.id} expected enabled under allEnabledCfg`);
    assert.ok(ch.bytes > 0, `Channel ${ch.id} compiled to 0 B unexpectedly`);
    assert.ok(
      ch.bytes <= ch.budgetBytes,
      `Channel ${ch.id} payload ${ch.bytes} B exceeds budgetBytes ${ch.budgetBytes} B`
    );
    lines.push(`${ch.id}=${ch.bytes}B/${ch.budgetBytes}B`);
  }

  const allDisabledCfg = {
    ...cdp.DEFAULT_CONFIG,
    mascot: 'off',
    effortSliderModule: 'off',
    contextMenu: false,
  };
  const offReport = cdp.getChannelBudgetReport(allDisabledCfg, { noDiskCache: true });
  for (const id of ['mascot', 'mascotBond', 'effortSlider', 'contextMenu']) {
    const ch = cdp.findChannel(id);
    assert.ok(ch, `Channel ${id} must be registered`);
    assert.equal(ch.shouldEnable(allDisabledCfg), false, `${id} shouldEnable must be false when gated off`);
    assert.equal(ch.build(allDisabledCfg, { noDiskCache: true }), '', `${id} build must return 0 B when gated off`);
    const row = offReport.channels.find((c) => c.id === id);
    assert.equal(row?.bytes, 0, `${id} disabled budget row must report strictly 0 B`);
  }

  console.log(`[bundle-budget] Channels (${report.channels.length}): ${lines.join(' | ')}`);
});

test('Law 10: Tracked core text files enforce strict 0 UTF-8 BOM and 0 CRLF line endings', () => {
  const tracked = listTrackedFiles();
  const checkedExts = new Set(['.js', '.cjs', '.mjs', '.css', '.json', '.md', '.sh', '.command']);
  const bomViolations = [];
  const crlfViolations = [];

  for (const rel of tracked) {
    if (rel.startsWith('dist/')) continue;
    const ext = path.extname(rel).toLowerCase();
    if (!checkedExts.has(ext)) continue;
    const buf = fs.readFileSync(path.join(ROOT, rel));
    if (buf.length >= 3 && buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf) {
      bomViolations.push(rel);
    }
    if (buf.includes(0x0d)) {
      crlfViolations.push(rel);
    }
  }

  assert.deepEqual(bomViolations, [], `UTF-8 BOM detected: ${bomViolations.join(', ')}`);
  assert.deepEqual(crlfViolations, [], `CRLF line endings detected: ${crlfViolations.join(', ')}`);
});
