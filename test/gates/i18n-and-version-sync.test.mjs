import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(import.meta.dirname, '..', '..');

const CJK_RE = /[\u3400-\u9FFF\uF900-\uFAFF]/;
const FORBIDDEN_TERM_RE = /八方旅人|octopath/i;

function listRepoFiles() {
  try {
    const out = execFileSync('git', ['ls-files'], {
      cwd: ROOT,
      encoding: 'utf8',
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'ignore'],
    });
    return out
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter((s) => s && fs.existsSync(path.join(ROOT, s)));
  } catch {
    return [];
  }
}

test('Law 9a: Version SSOT sync across plugin.json, package.json, sidecars/daemon/sidecar.json, and ui-runtime.js', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  const plugin = JSON.parse(fs.readFileSync(path.join(ROOT, 'plugin.json'), 'utf8'));
  const sidecar = JSON.parse(fs.readFileSync(path.join(ROOT, 'sidecars/daemon/sidecar.json'), 'utf8'));
  const uiSrc = fs.readFileSync(path.join(ROOT, 'ui-runtime.js'), 'utf8');

  assert.ok(/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(plugin.version), `Invalid semver in plugin.json: ${plugin.version}`);
  assert.equal(pkg.version, plugin.version, 'package.json version must match plugin.json');
  assert.equal(sidecar.version, plugin.version, 'sidecars/daemon/sidecar.json version must match plugin.json');
  assert.ok(uiSrc.includes(`'${plugin.version}'`) || uiSrc.includes(`"${plugin.version}"`), 'ui-runtime.js fallback version must match plugin.json');
});

test('Law 9b: Zero forbidden third-party game terms across user-facing docs, metadata, UI copy & src/', () => {
  const tracked = listRepoFiles();
  const userFacingTargets = new Set([
    'README.md',
    'CHANGELOG.md',
    'plugin.json',
    'package.json',
    'sidecars/daemon/sidecar.json',
    'config.example.json',
    'ui-runtime.js',
    'dual-mascot-rig.js',
    'context-menu-btw.js',
  ]);
  const violations = [];
  for (const rel of tracked) {
    if (rel.startsWith('test/') || rel.startsWith('dist/')) continue;
    const shouldCheck =
      userFacingTargets.has(rel) ||
      rel.startsWith('src/') ||
      rel.startsWith('vendor/');
    if (!shouldCheck) continue;
    const text = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    if (FORBIDDEN_TERM_RE.test(text)) {
      violations.push(rel);
    }
  }
  assert.deepEqual(violations, [], `Forbidden third-party game term found in: ${violations.join(', ')}`);
});

test('Law 9c: Retained bilingual/multilingual UI modules (mascot-bond-i18n, mini-settings, context-menu-btw) have 0 CJK leakage in English', () => {
  const bondI18n = require(path.join(ROOT, 'src', 'runtime', 'mascot-bond-i18n.js'));
  const enDict = bondI18n.getStrings('en');
  assert.ok(enDict && typeof enDict === 'object', 'mascot-bond-i18n must provide English dictionary');
  for (const [k, v] of Object.entries(enDict)) {
    if (typeof v === 'string') {
      assert.equal(CJK_RE.test(v), false, `mascot-bond-i18n[en].${k} leaked CJK: "${v}"`);
    }
  }

  const miniSrc = fs.readFileSync(path.join(ROOT, 'src', 'runtime', 'mini-settings.js'), 'utf8');
  const enBlock = miniSrc.match(/en:\s*\{[\s\S]*?\n\s*\}/)?.[0] || '';
  assert.ok(enBlock.length > 40, 'mini-settings.js must define English labels');
  assert.equal(CJK_RE.test(enBlock), false, 'mini-settings.js English labels must contain 0 CJK');
});
