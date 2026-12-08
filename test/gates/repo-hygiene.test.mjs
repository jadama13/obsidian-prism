import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const ROOT = path.resolve(import.meta.dirname, '..', '..');

// Phase 1 root-file allowlist ratchet (see RFC #69):
// Metadata files + existing runtime modules awaiting Phase 2 src/ migration.
// Adding new ad-hoc files to the repository root fails this gate.
const ALLOWED_ROOT_FILES = new Set([
  // Repository & package metadata
  '.gitattributes',
  '.gitignore',
  'AGENTS.md',
  'CHANGELOG.md',
  'CITATION.cff',
  'LICENSE',
  'NOTICE',
  'README.md',
  'README.en.md',
  'THIRD_PARTY_NOTICES.md',
  'config.example.json',
  'package.json',
  'plugin.json',
  // Legacy runtime modules pending Phase 2 src/ consolidation
  'animated-icons.js',
  'cdp.js',
  'context-menu-btw.js',
  'conv-aura.js',
  'crystal-prism-core.js',
  'dual-mascot-rig.js',
  'home-ripple-host.js',
  'home-studio-panel.js',
  'host-workbench-enhancer.js',
  'i18n-core.js',
  'i18n-locales.js',
  'inject.js',
  'model-glyph-crystal.js',
  'motion-engine.js',
  'prism-rim-canvas.js',
  'pulse-vial-bridge.js',
  'remove.js',
  'ripple-core.js',
  'settings-panel.js',
  'smooth-caret.js',
  'stream-choreography.js',
  'style.css',
  'ui-runtime.js',
  'usage-core.js',
  'vial-core.js',
]);

// Existing legacy version-stamped test files grandfathered until Phase 3 consolidation.
// New tests MUST be named by domain (or appended to existing domain tests), never v10x-* / issueXX-*.
const LEGACY_VERSIONED_TESTS = new Set([
  'v107-beta2-thought-proxy.test.mjs',
  'v107-beta2-ui.test.mjs',
  'v107-beta3-compact-ctx.test.mjs',
  'v107-beta3-installer-hardening.test.mjs',
  'v107-beta3-qa-spinner.test.mjs',
  'v107-beta3-slider-slash.test.mjs',
  'v107-beta3-update-resilience.test.mjs',
  'v107-beta3-wallpaper.test.mjs',
  'v107-beta4-features.test.mjs',
  'v107-bundle-cache.test.mjs',
  'v107-channel5-thought.test.mjs',
  'v107-channel6-inline-diff.test.mjs',
  'v107-clawd-physics.test.mjs',
  'v107-context-menu-btw.test.mjs',
  'v107-notranslate-deadcode.test.mjs',
  'v107-redteam-regressions.test.mjs',
  'v107-select-dark-contrast.test.mjs',
  'v107-settings-and-fullscreen.test.mjs',
  'v107-settings-modules-fps.test.mjs',
  'v107-sidebar-resize-perf.test.mjs',
  'v107-vram-reclaim.test.mjs',
  'v107-wave3-canvas-i18n-perf.test.mjs',
  'v107-wave3-daemon-perf.test.mjs',
  'v107-wave3-ui-perf.test.mjs',
  'v108-conv-ripple.test.mjs',
  'v108-i18n-and-host-off.test.mjs',
  'v108-issue57-58.test.mjs',
  'v108-linux-support.test.mjs',
  'v108-ls-memory-guard.test.mjs',
  'v108-periodic-lock-and-cssom.test.mjs',
  'v108-split-view-multipane.test.mjs',
  'v234-compat.test.mjs',
  'v235-effort-and-locked-selectors.test.mjs',
  'v235-sidecar-theme-sync.test.mjs',
]);

function listTrackedRootFiles() {
  try {
    const out = execFileSync('git', ['ls-files', '--', ':!*/*'], {
      cwd: ROOT,
      encoding: 'utf8',
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'ignore'],
    });
    return out
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l && !l.includes('/'));
  } catch {
    const ignored = new Set(['config.json', '.bundle-cache.json', '.DS_Store', 'package-lock.json']);
    return fs
      .readdirSync(ROOT, { withFileTypes: true })
      .filter((d) => d.isFile() && !ignored.has(d.name))
      .map((d) => d.name);
  }
}

const ADR_FILES = [
  'docs/adr/README.md',
  'docs/adr/ADR-001-zero-runtime-deps.md',
  'docs/adr/ADR-002-host-safety-and-cdp-allowlist.md',
  'docs/adr/ADR-003-anti-av-and-two-step-signing.md',
  'docs/adr/ADR-004-ch1-budget-and-single-channel-registry.md',
  'docs/adr/ADR-005-explicit-fsm-and-composition.md',
  'docs/adr/ADR-006-zero-innerhtml-and-cssom-hygiene.md',
  'docs/adr/ADR-007-dlc-module-paradigm.md',
  'docs/adr/ADR-008-budget-headroom-and-anti-obfuscation.md',
  'docs/adr/ADR-009-ch25-ch26-gate-admission.md',
];

test('Phase 1 directory hygiene: community docs live in .github/, ADRs in docs/adr/, and root stays within allowlist', () => {
  for (const rel of [
    'AGENTS.md',
    '.github/ARCHITECTURE.md',
    '.github/CONTRIBUTING.md',
    '.github/SECURITY.md',
    'LICENSE',
    'NOTICE',
    'THIRD_PARTY_NOTICES.md',
    ...ADR_FILES,
    'scripts/run-tests.mjs',
    'scripts/build-macos.mjs',
    'installer/macos/Setup/main.swift',
    'test/helpers/mini-dom.mjs',
  ]) {
    assert.ok(fs.existsSync(path.join(ROOT, rel)), `Expected core file to exist: ${rel}`);
  }

  for (const rel of ['AGENTS.md', ...ADR_FILES]) {
    const txt = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    assert.equal(/八方旅人|octopath/i.test(txt), false, `Forbidden terminology detected in governance doc: ${rel}`);
  }

  const trackedRoot = listTrackedRootFiles();
  const unexpected = trackedRoot.filter((f) => !ALLOWED_ROOT_FILES.has(f));
  assert.deepEqual(
    unexpected,
    [],
    `Unexpected root file(s) outside allowlist: ${unexpected.join(', ')}`
  );
});

test('Phase 1 documentation relative links resolve to real files on disk', () => {
  const docsToCheck = ['README.md'];
  for (const relDoc of docsToCheck) {
    const absDoc = path.join(ROOT, relDoc);
    const rawContent = fs.readFileSync(absDoc, 'utf8');
    const content = rawContent.replace(/```[\s\S]*?```/g, '').replace(/`[^`\n]+`/g, '');
    const docDir = path.dirname(absDoc);

    const mdLinks = [...content.matchAll(/\]\(([^)\s]+)\)/g)].map((m) => m[1]);
    const htmlRefs = [...content.matchAll(/\b(?:src|srcset|href)="([^"]+)"/g)].map((m) => m[1]);
    for (const rawRef of [...mdLinks, ...htmlRefs]) {
      if (/^(?:https?:|mailto:|#)/i.test(rawRef)) continue;
      const cleanRef = rawRef.split('#')[0].split('?')[0];
      if (!cleanRef) continue;
      const target = path.resolve(docDir, cleanRef);
      assert.ok(
        fs.existsSync(target),
        `Broken relative link in ${relDoc}: "${rawRef}" (resolved to ${path.relative(ROOT, target)})`
      );
    }
  }
});

test('Phase 1 test naming ratchet & package.json fast/gates/portable scripts + shared MiniDOM helper', async () => {
  const testEntries = fs.readdirSync(path.join(ROOT, 'test'), { withFileTypes: true });
  const badNewVersioned = testEntries
    .filter((d) => d.isFile() && d.name.endsWith('.test.mjs'))
    .map((d) => d.name)
    .filter((name) => /^(?:v\d+|issue\d+)-/i.test(name) && !LEGACY_VERSIONED_TESTS.has(name));
  assert.deepEqual(
    badNewVersioned,
    [],
    `New tests must be named by domain or appended to an existing domain test: ${badNewVersioned.join(', ')}`
  );

  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  assert.ok(
    typeof pkg.scripts['test:gates'] === 'string' &&
      (pkg.scripts['test:gates'].includes('--gates') || pkg.scripts['test:gates'].includes('test/gates/')),
    'package.json must expose test:gates'
  );
  assert.ok(typeof pkg.scripts['test:fast'] === 'string' && pkg.scripts['test:fast'].includes('run-tests.mjs'), 'package.json must expose test:fast');
  assert.ok(typeof pkg.scripts['build:macos'] === 'string' && pkg.scripts['build:macos'].includes('build-macos.mjs'), 'package.json must expose build:macos');
  assert.ok(pkg.scripts.test.includes('test/gates/'), 'npm test must include test/gates/*.test.mjs');

  for (const gateFile of [
    'repo-hygiene.test.mjs',
    'architecture-fitness.test.mjs',
    'bundle-budget.test.mjs',
    'security-redteam.test.mjs',
    'i18n-and-version-sync.test.mjs',
    'performance-fitness.test.mjs',
  ]) {
    assert.ok(fs.existsSync(path.join(ROOT, 'test', 'gates', gateFile)), `Expected gate test to exist: test/gates/${gateFile}`);
  }

  // 3) Shared test/helpers/mini-dom.mjs works cleanly
  const helperMod = await import('../helpers/mini-dom.mjs');
  assert.equal(typeof helperMod.createSettingsMiniDom, 'function');
  assert.equal(typeof helperMod.assertFileHygiene, 'function');
  assert.equal(typeof helperMod.assertCssHygiene, 'function');
  const { doc, dialog, panel } = helperMod.createSettingsMiniDom();
  assert.equal(doc.querySelector('[role="dialog"]'), dialog);
  assert.ok(panel.querySelector('div.space-y-2'));
  helperMod.assertFileHygiene([
    path.join(ROOT, 'test/helpers/mini-dom.mjs'),
    path.join(ROOT, 'test/gates/repo-hygiene.test.mjs'),
    path.join(ROOT, 'scripts/run-tests.mjs'),
  ]);
});
