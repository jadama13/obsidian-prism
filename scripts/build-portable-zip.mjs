#!/usr/bin/env node
// Build standalone zero-dependency macOS (and Linux) Portable ZIP package for Prism Pet & Motion.
// Sets POSIX 0755 executable bits on .command and .sh scripts so macOS Finder double-click works out of the box.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

const cdp = require(path.join(ROOT_DIR, 'cdp.js'));
const im = require(path.join(ROOT_DIR, 'src', 'platform', 'install-manifest.cjs'));

const PLUGIN_ID = 'agy-powertools-mods-prism-motion';

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let i = 0; i < 256; i += 1) {
    let c = i;
    for (let k = 0; k < 8; k += 1) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    t[i] = c >>> 0;
  }
  return t;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

export function buildUnixZip(entries) {
  const localParts = [];
  const centralParts = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBuf = Buffer.from(entry.name.replace(/\\/g, '/'), 'utf8');
    const rawBuf = Buffer.isBuffer(entry.data) ? entry.data : Buffer.from(String(entry.data), 'utf8');
    const compBuf = zlib.deflateRawSync(rawBuf, { level: 9 });
    const crc = crc32(rawBuf);
    const mode = Number.isInteger(entry.mode) ? entry.mode : 0o644;
    const extAttrs = (((0o100000 | (mode & 0o777)) << 16) >>> 0);

    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6);
    local.writeUInt16LE(8, 8);
    local.writeUInt16LE(0, 10);
    local.writeUInt16LE(0x596f, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(compBuf.length, 18);
    local.writeUInt32LE(rawBuf.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    local.writeUInt16LE(0, 28);
    localParts.push(local, nameBuf, compBuf);

    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE((3 << 8) | 20, 4); // Unix + ZIP 2.0
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0x0800, 8);
    central.writeUInt16LE(8, 10);
    central.writeUInt16LE(0, 12);
    central.writeUInt16LE(0x596f, 14);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(compBuf.length, 20);
    central.writeUInt32LE(rawBuf.length, 24);
    central.writeUInt16LE(nameBuf.length, 28);
    central.writeUInt16LE(0, 30);
    central.writeUInt16LE(0, 32);
    central.writeUInt16LE(0, 34);
    central.writeUInt16LE(0, 36);
    central.writeUInt32LE(extAttrs, 38);
    central.writeUInt32LE(offset, 42);
    centralParts.push(central, nameBuf);
    offset += local.length + nameBuf.length + compBuf.length;
  }

  const centralSize = centralParts.reduce((s, b) => s + b.length, 0);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralSize, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, ...centralParts, eocd]);
}

function makeShellWrapper(action, { interactivePause = false } = {}) {
  const flag = action === 'install' ? '--install' : action === 'uninstall' ? '--uninstall' : '--status';
  const pre = action === 'uninstall'
    ? 'if [ -f "$PLUGIN_SRC/remove.js" ]; then "$NODE_BIN" "$PLUGIN_SRC/remove.js" || true; fi\n'
    : '';
  const pause = interactivePause
    ? '\necho ""\nread -r -p "Press Return to close / 按回车键关闭窗口..." _\n'
    : '';
  return [
    '#!/usr/bin/env bash',
    'set -euo pipefail',
    'SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"',
    'PLUGIN_SRC="$SCRIPT_DIR/native-plugin"',
    'INSTALLER="$PLUGIN_SRC/tools/install-plugin.cjs"',
    '',
    '# Discover Node.js >= 22 (supports Homebrew Apple Silicon / Intel / nvm / fnm / Volta)',
    'export PATH="/opt/homebrew/bin:/usr/local/bin:$HOME/.nvm/current/bin:$HOME/.volta/bin:$PATH"',
    'NODE_BIN="$(command -v node || true)"',
    'if [ -z "$NODE_BIN" ]; then',
    '  echo "[Prism Pet & Motion] Node.js >= 22 is required. Install via: brew install node"',
    '  echo "[Prism Pet & Motion] 需要 Node.js >= 22，请先运行 brew install node 安装。"',
    interactivePause ? '  read -r -p "Press Return to close..." _' : '',
    '  exit 1',
    'fi',
    'NODE_MAJOR="$("$NODE_BIN" -p "parseInt(process.versions.node.split(\'.\')[0], 10)" 2>/dev/null || echo 0)"',
    'if [ "${NODE_MAJOR:-0}" -lt 22 ]; then',
    '  echo "[Prism Pet & Motion] Detected Node.js $("$NODE_BIN" -v); Node.js >= 22 is required."',
    interactivePause ? '  read -r -p "Press Return to close..." _' : '',
    '  exit 1',
    'fi',
    pre.trimEnd(),
    `"$NODE_BIN" "$INSTALLER" ${flag} "$@"`,
    pause.trimEnd(),
    '',
  ].filter((l, idx, arr) => !(l === '' && arr[idx - 1] === '')).join('\n');
}

function makeReadme(version) {
  return [
    `Prism Pet & Motion v${version} — macOS Portable Installer`,
    '======================================================',
    '',
    '包含功能：',
    '  1. 像素桌宠（4 主宠 + 3 迷你蟹 + 11 种昼夜道具 + 跨窗格跃迁 + 冬日装饰 + 羁绊等级与 18 项互动图鉴）',
    '  2. 对话动效（4 档弹簧物理 + CSS.highlights 5 阶墨水渐显 + 思考星芒 + 底部反应光晕 + 主页/对话水波纹）',
    '  3. 思考强度滑条（纯星尘滑条 + 跨模型档位记忆，零水晶条与模型图标覆写）',
    '  4. 对话右键 /btw 侧边追问与快捷指令菜单（与 agy-powertools 文件/媒体右键自动互补）',
    '  5. 右上角标题栏旁极简小图标设置面板（Shortcut: Option+Shift+M，与 Powertools 标题栏按钮并排不遮挡）',
    '  6. 100% 零「界面材质」/主题换肤/字体覆写',
    '',
    '快速安装（macOS）：',
    '  - 方式 A（双击）：直接双击 Install.command 即可完成安装并启动后台守护进程。',
    '    * 若 macOS 拦截未签名脚本，右键 Install.command -> 打开，或在终端执行：',
    '      xattr -dr com.apple.quarantine . && ./install.sh',
    '  - 方式 B（终端）：./install.sh',
    '',
    '状态检查与卸载：',
    '  - 双击 Status.command 或运行 ./status.sh',
    '  - 双击 Uninstall.command 或运行 ./uninstall.sh',
    '',
    '与 agy-powertools 共存说明：',
    `  - 安装至独立伴生目录：~/.gemini/config/plugins/${PLUGIN_ID}`,
    '  - 检测到 ~/.gemini/config/plugins/agy-powertools 时自动进入被动 CDP 挂载模式（跳过重复启动器与重启弹窗）。',
    '',
    '开源许可：GPL-3.0-only（基于 @RMvdesi/obsidian-prism 精简改造，完整署名见 native-plugin/NOTICE 与 LICENSE）。',
    '',
  ].join('\n');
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

export function buildPortableZip({
  rootDir = ROOT_DIR,
  outPath = path.join(ROOT_DIR, 'dist', `${PLUGIN_ID}-v${cdp.PLUGIN_VERSION}-macos.zip`),
} = {}) {
  const version = cdp.PLUGIN_VERSION;
  const prefix = `${PLUGIN_ID}-v${version}`;
  const entries = [];
  const seen = new Set();

  const pushEntry = (rel, data, mode = 0o644) => {
    const fullName = `${prefix}/${rel.replace(/^\/+/, '')}`;
    if (seen.has(fullName)) return;
    seen.add(fullName);
    entries.push({ name: fullName, data, mode });
  };

  // Top-level macOS double-click .command & CLI .sh scripts (0755 executable)
  pushEntry('Install.command', makeShellWrapper('install', { interactivePause: true }), 0o755);
  pushEntry('Uninstall.command', makeShellWrapper('uninstall', { interactivePause: true }), 0o755);
  pushEntry('Status.command', makeShellWrapper('status', { interactivePause: true }), 0o755);
  pushEntry('install.sh', makeShellWrapper('install', { interactivePause: false }), 0o755);
  pushEntry('uninstall.sh', makeShellWrapper('uninstall', { interactivePause: false }), 0o755);
  pushEntry('status.sh', makeShellWrapper('status', { interactivePause: false }), 0o755);
  pushEntry('README.txt', makeReadme(version), 0o644);

  // Collect all managed native-plugin files
  const pluginFiles = collectPluginFiles(rootDir);

  for (const f of pluginFiles) {
    const mode = f.rel === 'sidecars/daemon/main.mjs' || f.rel === 'tools/install-plugin.cjs' ? 0o755 : 0o644;
    pushEntry(`native-plugin/${f.rel}`, fs.readFileSync(f.abs), mode);
  }

  const zipBuf = buildUnixZip(entries);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, zipBuf);
  return {
    ok: true,
    outPath,
    bytes: zipBuf.length,
    entryCount: entries.length,
    pluginFileCount: pluginFiles.length,
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  const args = process.argv.slice(2);
  const outIdx = args.indexOf('--out');
  const outPath = outIdx >= 0 && args[outIdx + 1] ? path.resolve(args[outIdx + 1]) : undefined;
  const res = buildPortableZip({ outPath });
  console.log(`[build:portable] Built ${path.relative(ROOT_DIR, res.outPath)} (${res.bytes} bytes, ${res.entryCount} entries)`);
}
