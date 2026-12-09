#!/usr/bin/env node
// Build standalone Universal macOS .app & .dmg installer for Prism Pet & Motion.
// Native Cocoa GUI with direct Install / Reinstall & Uninstall controls; bundles static purple Gemini pixel cat AppIcon.icns (no extra launcher generation).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

const cdp = require(path.join(ROOT_DIR, 'cdp.js'));
const im = require(path.join(ROOT_DIR, 'src', 'platform', 'install-manifest.cjs'));

export const APP_DISPLAY_NAME = 'Prism Pet & Motion';
export const APP_BUNDLE_NAME = `${APP_DISPLAY_NAME}.app`;
export const DMG_DEFAULT_NAME = 'Prism-Pet-Motion-macOS-universal.dmg';
export const BUNDLE_IDENTIFIER = 'io.github.jadama13.prism-pet-motion';
export const PLUGIN_ID = 'agy-powertools-mods-prism-motion';
export const ICON_ASSET_REL = 'assets/AppIcon.icns';

export const SWIFT_SOURCES = Object.freeze([
  'installer/macos/Common/MiniJson.swift',
  'installer/macos/Common/InstallManifest.swift',
  'installer/macos/Setup/RuntimeLocator.swift',
  'installer/macos/Setup/InstallerCore.swift',
  'installer/macos/Setup/main.swift',
]);

function escapeXml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function generateInfoPlist(version = cdp.PLUGIN_VERSION) {
  const safeShortVersion = escapeXml(version);
  const numericMatch = String(version).match(/^\d+(?:\.\d+){0,2}/);
  const safeBundleVersion = escapeXml(numericMatch ? numericMatch[0] : '1.0.0');
  const safeName = escapeXml(APP_DISPLAY_NAME);
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleDevelopmentRegion</key>
  <string>zh_CN</string>
  <key>CFBundleDisplayName</key>
  <string>${safeName}</string>
  <key>CFBundleExecutable</key>
  <string>${safeName}</string>
  <key>CFBundleIconFile</key>
  <string>AppIcon</string>
  <key>CFBundleIdentifier</key>
  <string>${escapeXml(BUNDLE_IDENTIFIER)}</string>
  <key>CFBundleInfoDictionaryVersion</key>
  <string>6.0</string>
  <key>CFBundleName</key>
  <string>${safeName}</string>
  <key>CFBundlePackageType</key>
  <string>APPL</string>
  <key>CFBundleShortVersionString</key>
  <string>${safeShortVersion}</string>
  <key>CFBundleSignature</key>
  <string>????</string>
  <key>CFBundleVersion</key>
  <string>${safeBundleVersion}</string>
  <key>LSMinimumSystemVersion</key>
  <string>11.0</string>
  <key>NSHighResolutionCapable</key>
  <true/>
  <key>NSPrincipalClass</key>
  <string>NSApplication</string>
  <key>NSAppTransportSecurity</key>
  <dict>
    <key>NSAllowsLocalNetworking</key>
    <true/>
  </dict>
</dict>
</plist>
`;
}

export function collectPluginFiles(rootDir = ROOT_DIR) {
  const pluginFiles = [];
  const fileSeen = new Set();
  const addPluginFile = (rel) => {
    const norm = String(rel || '').replace(/\\/g, '/');
    if (!norm || fileSeen.has(norm) || im.isProtectedUserPath(norm)) return;
    const abs = path.join(rootDir, ...norm.split('/'));
    if (!fs.existsSync(abs) || fs.lstatSync(abs).isSymbolicLink() || !fs.statSync(abs).isFile()) return;
    fileSeen.add(norm);
    pluginFiles.push({ rel: norm, abs });
  };

  for (const rel of cdp.buildSyncRootFiles(rootDir)) addPluginFile(rel);
  for (const sub of cdp.SYNC_SUBDIRS) {
    for (const rel of im.collectManagedSubdirFiles(rootDir, sub, {
      allowedExts: ['.cjs', '.mjs', '.js', '.json', '.svg', '.css'],
    })) {
      addPluginFile(rel);
    }
  }
  pluginFiles.sort((a, b) => a.rel.localeCompare(b.rel));
  return pluginFiles;
}

export function stageAppPayload({ rootDir = ROOT_DIR, payloadDir, version = cdp.PLUGIN_VERSION }) {
  const nativeDir = path.join(payloadDir, 'native-plugin');
  fs.mkdirSync(nativeDir, { recursive: true });

  const pluginFiles = collectPluginFiles(rootDir);
  const manifestEntries = [];
  for (const f of pluginFiles) {
    const data = fs.readFileSync(f.abs);
    const dest = path.join(nativeDir, ...f.rel.split('/'));
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, data);
    if (f.rel === 'sidecars/daemon/main.mjs' || f.rel === 'tools/install-plugin.cjs') {
      fs.chmodSync(dest, 0o755);
    }
    manifestEntries.push({ path: f.rel, scope: 'plugin', data, required: true });
  }

  const freshCfgBuf = Buffer.from(JSON.stringify(cdp.createFreshInstallConfig(), null, 2) + '\n', 'utf8');
  fs.writeFileSync(path.join(nativeDir, 'config.json'), freshCfgBuf);

  const installManifest = im.buildInstallManifest({
    version,
    entries: manifestEntries,
  });
  const manifestBuf = Buffer.from(JSON.stringify(installManifest, null, 2) + '\n', 'utf8');
  fs.writeFileSync(path.join(nativeDir, im.INSTALL_MANIFEST_FILENAME), manifestBuf);

  return {
    nativeDir,
    pluginFileCount: pluginFiles.length,
    totalFiles: pluginFiles.length + 2,
  };
}

function ensureMacosTools() {
  if (process.platform !== 'darwin') {
    throw new Error('macOS .app/.dmg build requires macOS (xcrun, swiftc, lipo, codesign, hdiutil)');
  }
  const sdkPath = execFileSync('xcrun', ['--show-sdk-path', '--sdk', 'macosx'], { encoding: 'utf8' }).trim();
  const swiftc = execFileSync('xcrun', ['--find', 'swiftc'], { encoding: 'utf8' }).trim();
  const lipo = execFileSync('xcrun', ['--find', 'lipo'], { encoding: 'utf8' }).trim();
  return { sdkPath, swiftc, lipo };
}

function compileUniversalSwift({ swiftc, lipo, sdkPath, sources, frameworks = [], outputPath, stageDir, name }) {
  const arches = ['arm64', 'x86_64'];
  const slices = [];
  for (const arch of arches) {
    const sliceOut = path.join(stageDir, `${name}-${arch}`);
    const buildArgs = (minMacos) => {
      const args = [
        '-swift-version', '5',
        '-O',
        '-sdk', sdkPath,
        '-target', `${arch}-apple-macos${minMacos}`,
      ];
      for (const fw of frameworks) {
        args.push('-framework', fw);
      }
      args.push(...sources, '-o', sliceOut);
      return args;
    };
    try {
      execFileSync(swiftc, buildArgs('11.0'), { stdio: 'inherit' });
    } catch (err) {
      if (arch === 'x86_64') {
        console.warn('[build:macos] x86_64-apple-macos11.0 link failed (toolchain missing x86_64 Swift 5.6 compat libs); retrying with x86_64-apple-macos13.0');
        execFileSync(swiftc, buildArgs('13.0'), { stdio: 'inherit' });
      } else {
        throw err;
      }
    }
    slices.push(sliceOut);
  }
  execFileSync(lipo, ['-create', ...slices, '-output', outputPath], { stdio: 'inherit' });
  fs.chmodSync(outputPath, 0o755);
}

function createDmgWithRetry(srcFolder, dmgPath) {
  const maxAttempts = 3;
  let lastErr;
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      if (fs.existsSync(dmgPath)) fs.rmSync(dmgPath, { force: true });
      execFileSync(
        'hdiutil',
        ['create', '-volname', APP_DISPLAY_NAME, '-srcfolder', srcFolder, '-ov', '-format', 'UDZO', dmgPath],
        { stdio: 'inherit' }
      );
      return;
    } catch (err) {
      lastErr = err;
      if (attempt < maxAttempts) {
        Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 2000);
      }
    }
  }
  throw lastErr;
}

function dirSizeBytes(dirPath) {
  let total = 0;
  for (const entry of fs.readdirSync(dirPath, { withFileTypes: true })) {
    const full = path.join(dirPath, entry.name);
    if (entry.isSymbolicLink()) continue;
    if (entry.isDirectory()) total += dirSizeBytes(full);
    else total += fs.statSync(full).size;
  }
  return total;
}

export function buildMacosApp({
  rootDir = ROOT_DIR,
  appOut = path.join(ROOT_DIR, 'dist', APP_BUNDLE_NAME),
  dmgOut = path.join(ROOT_DIR, 'dist', DMG_DEFAULT_NAME),
  createDmg = true,
  version = cdp.PLUGIN_VERSION,
} = {}) {
  const { sdkPath, swiftc, lipo } = ensureMacosTools();
  const stageDir = fs.mkdtempSync(path.join(os.tmpdir(), 'prism-pet-motion-macos-'));

  try {
    const sources = SWIFT_SOURCES.map((rel) => path.join(rootDir, ...rel.split('/')));
    const setupBin = path.join(stageDir, APP_DISPLAY_NAME);
    compileUniversalSwift({
      swiftc,
      lipo,
      sdkPath,
      sources,
      frameworks: ['Cocoa'],
      outputPath: setupBin,
      stageDir,
      name: 'setup',
    });

    const stagedApp = path.join(stageDir, APP_BUNDLE_NAME);
    const contentsDir = path.join(stagedApp, 'Contents');
    const macosDir = path.join(contentsDir, 'MacOS');
    const resourcesDir = path.join(contentsDir, 'Resources');
    const payloadDir = path.join(resourcesDir, 'payload');

    fs.mkdirSync(macosDir, { recursive: true });
    fs.mkdirSync(payloadDir, { recursive: true });

    fs.writeFileSync(path.join(contentsDir, 'Info.plist'), generateInfoPlist(version), 'utf8');
    fs.writeFileSync(path.join(contentsDir, 'PkgInfo'), 'APPL????', 'ascii');

    const destBin = path.join(macosDir, APP_DISPLAY_NAME);
    fs.copyFileSync(setupBin, destBin);
    fs.chmodSync(destBin, 0o755);

    const iconSrc = path.join(rootDir, ...ICON_ASSET_REL.split('/'));
    if (!fs.existsSync(iconSrc)) {
      throw new Error(`Missing macOS app icon asset: ${ICON_ASSET_REL}`);
    }
    fs.copyFileSync(iconSrc, path.join(resourcesDir, 'AppIcon.icns'));

    const payloadInfo = stageAppPayload({ rootDir, payloadDir, version });

    execFileSync('codesign', ['--force', '--deep', '--sign', '-', stagedApp], { stdio: 'inherit' });

    if (fs.existsSync(appOut)) {
      fs.rmSync(appOut, { recursive: true, force: true });
    }
    fs.mkdirSync(path.dirname(appOut), { recursive: true });
    execFileSync('ditto', [stagedApp, appOut], { stdio: 'inherit' });

    let dmgSizeBytes = 0;
    if (createDmg) {
      const dmgStage = path.join(stageDir, 'dmg-stage');
      fs.mkdirSync(dmgStage, { recursive: true });
      execFileSync('ditto', [stagedApp, path.join(dmgStage, APP_BUNDLE_NAME)], { stdio: 'inherit' });
      fs.symlinkSync('/Applications', path.join(dmgStage, 'Applications'));

      const tempDmg = path.join(stageDir, 'out.dmg');
      createDmgWithRetry(dmgStage, tempDmg);
      fs.mkdirSync(path.dirname(dmgOut), { recursive: true });
      fs.copyFileSync(tempDmg, dmgOut);
      dmgSizeBytes = fs.statSync(dmgOut).size;
    }

    return {
      ok: true,
      appOut,
      dmgOut: createDmg ? dmgOut : null,
      appSizeBytes: dirSizeBytes(appOut),
      dmgSizeBytes,
      fileCount: payloadInfo.totalFiles,
    };
  } finally {
    fs.rmSync(stageDir, { recursive: true, force: true });
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  const args = process.argv.slice(2);
  let dmgOut = path.join(ROOT_DIR, 'dist', DMG_DEFAULT_NAME);
  let appOut = path.join(ROOT_DIR, 'dist', APP_BUNDLE_NAME);
  let createDmg = true;
  let version = cdp.PLUGIN_VERSION;

  for (let i = 0; i < args.length; i += 1) {
    if ((args[i] === '--out' || args[i] === '-o' || args[i] === '--dmg') && i + 1 < args.length) {
      dmgOut = path.resolve(args[++i]);
    } else if (args[i] === '--app-out' && i + 1 < args.length) {
      appOut = path.resolve(args[++i]);
    } else if (args[i] === '--version' && i + 1 < args.length) {
      version = args[++i];
    } else if (args[i] === '--no-dmg') {
      createDmg = false;
    }
  }

  const res = buildMacosApp({ appOut, dmgOut, createDmg, version });
  const dmgMsg = res.dmgOut ? `, DMG ${(res.dmgSizeBytes / 1024).toFixed(1)} KB (${res.dmgOut})` : '';
  console.log(
    `[build:macos] Built ${res.appOut} (${(res.appSizeBytes / 1024).toFixed(1)} KB; ${res.fileCount} payload files${dmgMsg})`
  );
}
