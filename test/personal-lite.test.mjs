// Personal-lite domain suite: zero UI material gate, top-right mini settings UI,
// agy-powertools coexistence, 4-channel VM smoke, and macOS portable ZIP E2E sandbox test.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import http from 'node:http';
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { generateInfoPlist, stageAppPayload, SWIFT_SOURCES } from '../scripts/build-macos.mjs';
import { RelaunchGuard } from '../src/daemon/relaunch-guard.mjs';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(import.meta.dirname, '..');
const cdp = require(path.join(ROOT, 'cdp.js'));
const miniSettingsMod = require(path.join(ROOT, 'src', 'runtime', 'mini-settings.js'));
const ctxMenuMod = require(path.join(ROOT, 'context-menu-btw.js'));
const uiRuntimeFactory = require(path.join(ROOT, 'ui-runtime.js'));
const installPluginMod = require(path.join(ROOT, 'tools', 'install-plugin.cjs'));
const installManifest = require(path.join(ROOT, 'src', 'platform', 'install-manifest.cjs'));

function makeMiniDom() {
  const docL = new Map();
  const winL = new Map();

  function addL(map, type, fn, cap = false) {
    const k = `${type}:${cap ? 1 : 0}`;
    if (!map.has(k)) map.set(k, []);
    const arr = map.get(k);
    if (!arr.includes(fn)) arr.push(fn);
  }
  function delL(map, type, fn, cap = false) {
    const k = `${type}:${cap ? 1 : 0}`;
    const arr = map.get(k);
    if (!arr) return;
    const i = arr.indexOf(fn);
    if (i >= 0) arr.splice(i, 1);
  }
  function fireL(map, type, ev) {
    for (const cap of [1, 0]) {
      for (const fn of [...(map.get(`${type}:${cap}`) || [])]) fn(ev);
    }
  }

  function matchSingle(el, rawSel) {
    if (!el || el.nodeType !== 1) return false;
    const sel = rawSel.trim();
    if (!sel) return false;
    if (sel.includes(' ')) {
      const parts = sel.split(/\s+/).filter(Boolean);
      if (!matchSingle(el, parts[parts.length - 1])) return false;
      let cur = el.parentElement;
      for (let i = parts.length - 2; i >= 0; i--) {
        while (cur && !matchSingle(cur, parts[i])) cur = cur.parentElement;
        if (!cur) return false;
        cur = cur.parentElement;
      }
      return true;
    }
    let rem = sel;
    const tagM = rem.match(/^[a-zA-Z0-9-]+/);
    if (tagM) {
      if (el.tagName.toLowerCase() !== tagM[0].toLowerCase()) return false;
      rem = rem.slice(tagM[0].length);
    }
    const idM = rem.match(/#([a-zA-Z0-9_-]+)/);
    if (idM) {
      if (el.id !== idM[1]) return false;
      rem = rem.replace(idM[0], '');
    }
    for (const cm of rem.matchAll(/\.([a-zA-Z0-9_-]+)/g)) {
      if (!el.classList.contains(cm[1])) return false;
    }
    rem = rem.replace(/\.[a-zA-Z0-9_-]+/g, '');
    for (const am of rem.matchAll(/\[([a-zA-Z0-9_-]+)(?:(\^?=)"([^"]*)")?\]/g)) {
      if (!el.hasAttribute(am[1])) return false;
      if (am[2] === '=' && el.getAttribute(am[1]) !== am[3]) return false;
      if (am[2] === '^=' && !String(el.getAttribute(am[1]) || '').startsWith(am[3])) return false;
    }
    return true;
  }

  function matchAny(el, selList) {
    return String(selList || '')
      .split(',')
      .some((p) => p.trim() && matchSingle(el, p.trim()));
  }

  function mkEl(tag, init = {}) {
    const attrs = new Map();
    const classes = new Set();
    const elL = new Map();
    const children = [];
    let _text = init.text || '';
    const styleProps = new Map();
    const el = {
      nodeType: 1,
      tagName: String(tag || 'div').toUpperCase(),
      parentElement: null,
      parentNode: null,
      children,
      childNodes: children,
      isConnected: false,
      hidden: false,
      _rect: init.rect || { left: 0, top: 0, width: 320, height: 48, right: 320, bottom: 48 },
      style: {
        setProperty(k, v) { styleProps.set(k, String(v)); this[k] = String(v); },
        getPropertyValue(k) { return styleProps.get(k) || ''; },
        removeProperty(k) { styleProps.delete(k); delete this[k]; },
      },
      classList: {
        add(...cs) { cs.filter(Boolean).forEach((c) => classes.add(c)); attrs.set('class', [...classes].join(' ')); },
        remove(...cs) { cs.forEach((c) => classes.delete(c)); attrs.set('class', [...classes].join(' ')); },
        contains(c) { return classes.has(c); },
      },
      get id() { return attrs.get('id') || ''; },
      set id(v) { if (v) attrs.set('id', String(v)); else attrs.delete('id'); },
      get className() { return [...classes].join(' '); },
      set className(v) {
        classes.clear();
        String(v || '').split(/\s+/).filter(Boolean).forEach((c) => classes.add(c));
        if (classes.size) attrs.set('class', [...classes].join(' '));
        else attrs.delete('class');
      },
      get textContent() { return children.length && !_text ? children.map((c) => c.textContent).join('') : _text; },
      set textContent(v) { children.length = 0; _text = String(v ?? ''); },
      setAttribute(k, v) {
        attrs.set(k, String(v));
        if (k === 'class') this.className = String(v);
      },
      getAttribute(k) { return attrs.has(k) ? attrs.get(k) : null; },
      hasAttribute(k) { return attrs.has(k); },
      removeAttribute(k) { attrs.delete(k); },
      appendChild(ch) {
        if (ch.parentElement) ch.parentElement.removeChild(ch);
        ch.parentElement = el;
        ch.parentNode = el;
        children.push(ch);
        const mark = (n, val) => { n.isConnected = val; for (const c of n.children || []) mark(c, val); };
        if (el.isConnected) mark(ch, true);
        return ch;
      },
      insertBefore(ch, ref) {
        if (!ref) return el.appendChild(ch);
        const idx = children.indexOf(ref);
        if (idx < 0) return el.appendChild(ch);
        if (ch.parentElement) ch.parentElement.removeChild(ch);
        ch.parentElement = el;
        ch.parentNode = el;
        children.splice(idx, 0, ch);
        const mark = (n, val) => { n.isConnected = val; for (const c of n.children || []) mark(c, val); };
        if (el.isConnected) mark(ch, true);
        return ch;
      },
      removeChild(ch) {
        const i = children.indexOf(ch);
        if (i >= 0) children.splice(i, 1);
        ch.parentElement = null;
        ch.parentNode = null;
        const mark = (n) => { n.isConnected = false; for (const c of n.children || []) mark(c); };
        mark(ch);
        return ch;
      },
      remove() {
        if (el.parentElement) el.parentElement.removeChild(el);
        else el.isConnected = false;
      },
      contains(t) {
        let cur = t;
        while (cur) { if (cur === el) return true; cur = cur.parentElement; }
        return false;
      },
      closest(sel) {
        let cur = el;
        while (cur) { if (matchAny(cur, sel)) return cur; cur = cur.parentElement; }
        return null;
      },
      querySelectorAll(sel) {
        const out = [];
        const walk = (n) => {
          for (const c of n.children || []) {
            if (matchAny(c, sel)) out.push(c);
            walk(c);
          }
        };
        walk(el);
        return out;
      },
      querySelector(sel) { return el.querySelectorAll(sel)[0] || null; },
      addEventListener(type, fn) {
        if (!elL.has(type)) elL.set(type, []);
        elL.get(type).push(fn);
      },
      removeEventListener(type, fn) {
        const arr = elL.get(type);
        if (!arr) return;
        const i = arr.indexOf(fn);
        if (i >= 0) arr.splice(i, 1);
      },
      click() {
        const ev = { type: 'click', target: el, preventDefault() { this.defaultPrevented = true; }, stopPropagation() { this.stopped = true; } };
        for (const fn of [...(elL.get('click') || [])]) fn(ev);
        if (!ev.stopped) fireL(docL, 'click', ev);
      },
      getBoundingClientRect() { return { ...el._rect }; },
      getContext() { return null; },
    };
    if (init.id) el.id = init.id;
    if (init.className) el.className = init.className;
    if (init.attrs) for (const [k, v] of Object.entries(init.attrs)) el.setAttribute(k, v);
    return el;
  }

  const html = mkEl('html');
  html.isConnected = true;
  const head = mkEl('head');
  const body = mkEl('body');
  html.appendChild(head);
  html.appendChild(body);

  const doc = {
    documentElement: html,
    head,
    body,
    hidden: false,
    readyState: 'complete',
    title: 'Antigravity',
    hasFocus: () => true,
    createElement: (t) => mkEl(t),
    createElementNS: (_ns, t) => mkEl(t),
    createTextNode: (t) => ({ nodeType: 3, textContent: String(t ?? ''), parentElement: null, parentNode: null, remove() {} }),
    querySelector: (s) => html.querySelector(s),
    querySelectorAll: (s) => html.querySelectorAll(s),
    getElementById: (id) => html.querySelector(`#${id}`),
    addEventListener: (t, fn, opts) => addL(docL, t, fn, Boolean(typeof opts === 'boolean' ? opts : opts?.capture)),
    removeEventListener: (t, fn, opts) => delL(docL, t, fn, Boolean(typeof opts === 'boolean' ? opts : opts?.capture)),
    dispatch: (t, ev) => fireL(docL, t, ev),
    _docListeners: docL,
  };

  const win = {
    document: doc,
    location: { href: 'vscode-file://vscode-app/index.html', pathname: '/' },
    navigator: { language: 'zh-CN' },
    innerWidth: 1280,
    innerHeight: 800,
    devicePixelRatio: 2,
    performance: { now: () => 1000 },
    matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
    getComputedStyle: () => ({ backgroundColor: 'rgb(18, 18, 22)', position: 'static', getPropertyValue: () => '' }),
    requestAnimationFrame: () => 1,
    cancelAnimationFrame() {},
    setTimeout: () => 1,
    clearTimeout() {},
    setInterval: () => 1,
    clearInterval() {},
    addEventListener: (t, fn, opts) => addL(winL, t, fn, Boolean(typeof opts === 'boolean' ? opts : opts?.capture)),
    removeEventListener: (t, fn, opts) => delL(winL, t, fn, Boolean(typeof opts === 'boolean' ? opts : opts?.capture)),
    dispatch: (t, ev) => fireL(winL, t, ev),
    _winListeners: winL,
  };
  win.window = win;
  win.globalThis = win;
  doc.defaultView = win;

  return { doc, win, html, head, body, mkEl };
}

test('1. Zero "界面材质" hard gate: style.css, schema.cjs, and Ch14 effortSlider have 0 surface/material/crystal overrides', () => {
  const css = fs.readFileSync(path.join(ROOT, 'style.css'), 'utf8');
  // Zero frosted glass / backdrop-filter / blur
  assert.equal(/backdrop-filter/i.test(css), false, 'style.css must have 0 backdrop-filter rules');
  assert.equal(/\bblur\s*\(/i.test(css), false, 'style.css must have 0 blur() rules');
  // Zero host material / surface / bubble / sidebar / font overrides
  for (const forbiddenSel of [
    '.surface-composer-card',
    '[data-testid="user-message-bubble"]',
    '[data-testid="sidebar-split"]',
    '[data-testid="conversation-row-sidebar"]',
    '.agy-overlay',
    'data-ag-cs-palette',
    'data-ag-cs-light-preset',
    'data-ag-cs-corner',
    'data-ag-cs-composer',
    '--background:',
    '--sidebar:',
  ]) {
    assert.equal(css.includes(forbiddenSel), false, `style.css must NOT override host material selector/var: ${forbiddenSel}`);
  }

  // Zero material/theme/font config keys in CONFIG_SCHEMA
  const keys = Object.keys(cdp.CONFIG_SCHEMA);
  for (const forbiddenKey of [
    'palette', 'lightPreset', 'cornerStyle', 'userBubbleStyle', 'composerRestyle',
    'sidebarRestyle', 'visualAccents', 'wallpaperEnabled', 'customCss', 'fontPreset',
    'sidebarStudio', 'omniModule', 'telemetryModule', 'periodicModelPicker',
  ]) {
    assert.equal(keys.includes(forbiddenKey), false, `CONFIG_SCHEMA must NOT contain removed material/feature key: ${forbiddenKey}`);
  }

  // Pure starfield effort slider (Ch14): zero Orchestrator crystal bar or model glyph override
  const ch14 = cdp.findChannel('effortSlider');
  assert.ok(ch14, 'effortSlider channel must exist');
  const ch14Expr = ch14.build({ ...cdp.DEFAULT_CONFIG, effortSliderModule: 'on' }, { noDiskCache: true });
  assert.ok(ch14Expr.length > 0, 'effortSlider channel must compile when enabled');
  assert.equal(/mountCrystalPrismBar|OrchCrystal|modelGlyphCrystal/i.test(ch14Expr), false, 'Ch14 must exclude cut-crystal bar & model icon override');
});

test('2. Top-right titlebar mini settings icon & popover: flex beside Powertools, fallback float, Option+Shift+M, onPatch, codex launch & clean destroy', () => {
  const env = makeMiniDom();
  // Simulate Antigravity titlebar right-side action container with Powertools quick button
  const titlebarRow = env.mkEl('div', { className: 'titlebar-right' });
  const ptQuick = env.mkEl('div', { attrs: { 'data-agy-powertools-root': 'titlebar-quick' } });
  const moreBtn = env.mkEl('button', { attrs: { 'data-testid': 'titlebar-more-actions' } });
  titlebarRow.appendChild(ptQuick);
  titlebarRow.appendChild(moreBtn);
  env.body.appendChild(titlebarRow);

  let cfg = { ...cdp.DEFAULT_CONFIG };
  const patches = [];
  let codexOpened = 0;
  env.win.__agPrismMascotCodexUi = { openCodex() { codexOpened += 1; } };
  env.win.__agPrismMascotBond = {
    readSnapshot() {
      return {
        pets: { clawd: { xp: 120 }, cat: { xp: 20 } },
        codex: { pet: { n: 3 }, toss: { n: 1 }, stack: { n: 2 } },
      };
    },
  };

  const ctl = miniSettingsMod.createMiniSettingsController({
    doc: env.doc,
    win: env.win,
    version: '1.0.0',
    getConfig: () => ({ ...cfg }),
    getLang: () => cfg.language,
    onPatch: (p) => {
      patches.push(p);
      cfg = { ...cfg, ...p };
    },
  });

  ctl.sync();
  const slot = titlebarRow.querySelector('.ag-pm-trigger-slot');
  assert.ok(slot, 'Mini settings trigger slot must mount inside titlebar row');
  assert.equal(titlebarRow.children[0], slot, 'Trigger slot must insert cleanly before Powertools titlebar-quick without overlap');
  assert.equal(slot.getAttribute('translate'), 'no', 'Trigger slot must carry translate="no" for Powertools i18n immunity');
  assert.equal(slot.hasAttribute('data-pm-floating'), false, 'Docked trigger must not use floating fixed mode');

  // Click trigger -> opens popover
  const trig = slot.querySelector('.ag-pm-trigger');
  assert.ok(trig);
  trig.click();
  assert.equal(ctl.isOpen(), true);
  const pop = env.body.querySelector('.ag-pm-pop');
  assert.ok(pop, 'Popover must mount on click');
  assert.equal(pop.getAttribute('translate'), 'no', 'Popover must carry translate="no"');

  // Codex button launches __agPrismMascotCodexUi.openCodex() and shows Lv.3 3/18 badge
  const codexBtn = pop.querySelector('.ag-pm-codex-btn');
  assert.ok(codexBtn && codexBtn.textContent.includes('Lv.3') && codexBtn.textContent.includes('3/18'));
  codexBtn.click();
  assert.equal(codexOpened, 1);

  // Reopen via Option+Shift+M keyboard shortcut
  assert.equal(ctl.isOpen(), false, 'Opening codex closes mini popover cleanly');
  env.win.dispatch('keydown', { altKey: true, shiftKey: true, code: 'KeyM', key: 'M', preventDefault() {}, stopPropagation() {} });
  assert.equal(ctl.isOpen(), true, 'Option+Shift+M must toggle popover open');

  // Toggle a switch -> emits onPatch
  const switches = env.body.querySelectorAll('.ag-pm-switch');
  assert.ok(switches.length >= 4, 'Popover must render feature toggle switches');
  switches[0].click();
  assert.ok(patches.length >= 1, 'Clicking a toggle switch must call onPatch');

  // Escape closes popover
  env.win.dispatch('keydown', { key: 'Escape', preventDefault() {}, stopPropagation() {} });
  assert.equal(ctl.isOpen(), false);

  // Fallback floating mode when titlebar anchor is removed
  titlebarRow.remove();
  ctl.sync();
  const floatSlot = env.body.querySelector('.ag-pm-trigger-slot');
  assert.ok(floatSlot && floatSlot.getAttribute('data-pm-floating') === '1', 'Must fall back to top-right floating slot when titlebar anchor is absent');

  ctl.destroy();
  assert.equal(env.body.querySelector('.ag-pm-trigger-slot'), null);
  assert.equal(env.body.querySelector('.ag-pm-pop'), null);
});

test('3. agy-powertools coexistence: passive CDP relaunch guard, context menu deference, and mascot Git-bar roof lift', () => {
  // 3a) RelaunchGuard detects agy-powertools and enters passive CDP mode
  const fakeHome = fs.mkdtempSync(path.join(os.tmpdir(), 'prism-pt-home-'));
  try {
    const ptDir = path.join(fakeHome, '.gemini', 'config', 'plugins', 'agy-powertools');
    fs.mkdirSync(ptDir, { recursive: true });
    const guard = new RelaunchGuard({
      rootDir: path.join(fakeHome, '.gemini', 'config', 'plugins', 'agy-powertools-mods-prism-motion'),
      powertoolsCheck: () => cdp.isPowertoolsInstalled(fakeHome),
      getCdp: () => ({
        ensureAntigravityShortcutsCdpFlag: () => { throw new Error('must not patch shortcuts when Powertools present'); },
      }),
      log: () => {},
    });
    assert.equal(guard.isPowertoolsDeferActive(), true, 'RelaunchGuard must defer when agy-powertools exists');
    assert.equal(guard.isRelaunchGuardAllowed(), false, 'RelaunchGuard must disable relaunch & shortcut patching when Powertools is present');
    assert.equal(guard.maybeSyncShortcuts(true), null, 'maybeSyncShortcuts must return null without touching shortcuts');
  } finally {
    fs.rmSync(fakeHome, { recursive: true, force: true });
  }

  // 3b) context-menu-btw yields cleanly on Powertools regions and defaultPrevented events
  const env = makeMiniDom();
  const conv = env.mkEl('div', { attrs: { 'data-testid': 'conversation-view' } });
  const prose = env.mkEl('p', { text: 'Normal assistant text' });
  const fileLink = env.mkEl('span', { attrs: { 'data-uri': 'file:///Users/me/app.ts' }, text: 'app.ts' });
  const ptWidget = env.mkEl('div', { attrs: { 'data-agy-powertools-root': 'git-bar' } });
  const ptRunItem = env.mkEl('div', { className: 'pt-run-item' });
  conv.appendChild(prose);
  conv.appendChild(fileLink);
  conv.appendChild(ptWidget);
  conv.appendChild(ptRunItem);
  env.body.appendChild(conv);

  const ctx = ctxMenuMod.createContextMenuController({ doc: env.doc, win: env.win, stepDelayMs: 0 });
  const makeEv = (target, alreadyPrevented = false) => {
    const ev = {
      type: 'contextmenu',
      target,
      clientX: 200,
      clientY: 200,
      defaultPrevented: alreadyPrevented,
      preventDefault() { this.defaultPrevented = true; },
      stopPropagation() { this.stopped = true; },
    };
    env.doc.dispatch('contextmenu', ev);
    return ev;
  };

  assert.equal(makeEv(fileLink).defaultPrevented, false, 'Must yield to Powertools on [data-uri^="file://"]');
  assert.equal(makeEv(ptWidget).defaultPrevented, false, 'Must yield on [data-agy-powertools-root]');
  assert.equal(makeEv(ptRunItem).defaultPrevented, false, 'Must yield on .pt-run-item');
  assert.equal(makeEv(prose, true).defaultPrevented, true);
  assert.equal(ctx.isOpen(), false, 'Must never open when capture-phase listener already called preventDefault()');
  assert.equal(makeEv(prose, false).defaultPrevented, true, 'Normal prose right-click opens /btw menu');
  assert.equal(ctx.isOpen(), true);
  ctx.destroy();

  // 3c) ui-runtime lifts mascot stage cleanly above Powertools top bar above composer
  const rtEnv = makeMiniDom();
  const box = rtEnv.mkEl('div', { attrs: { 'data-testid': 'agent-input-box' }, rect: { left: 40, top: 480, width: 600, height: 140, right: 640, bottom: 620 } });
  const ptBar = rtEnv.mkEl('div', { attrs: { 'data-agy-powertools-root': 'composer-git-bar' }, rect: { left: 40, top: 488, width: 600, height: 28, right: 640, bottom: 516 } });
  const card = rtEnv.mkEl('div', { className: 'surface-composer-card', rect: { left: 40, top: 520, width: 600, height: 96, right: 640, bottom: 616 } });
  box.appendChild(ptBar);
  box.appendChild(card);
  rtEnv.body.appendChild(box);
  rtEnv.win.__agDualMascotRig = {
    mountDualMascotStage() { return { setState() {}, syncPowerState() {}, notify() {}, dispose() {} }; },
  };
  vm.runInNewContext(
    `(${uiRuntimeFactory.toString()})(${JSON.stringify({ ...cdp.DEFAULT_CONFIG, mascot: 'crab' })}, { version: '1.0.0', codeHash: 'pt-lift' });`,
    rtEnv.win
  );
  const stageEl = card.querySelector('.ag-cs-dual-stage');
  assert.ok(stageEl, 'Mascot stage must mount on composer card');
  assert.equal(stageEl.style.getPropertyValue('--ag-mascot-lift-y'), '32px', 'Mascot must lift 32px above Powertools composer top bar');
  rtEnv.win.__agPrism.destroy();
});

test('4. Full 4-channel compilation + VM syntax/teardown smoke test', () => {
  const ch1 = cdp.buildInjectExpression({ ...cdp.DEFAULT_CONFIG }, { noDiskCache: true });
  assert.doesNotThrow(() => new vm.Script(ch1), 'Ch1 bundle must parse cleanly');
  const refresh = cdp.buildConfigRefreshExpression({ mascot: 'quad', motionLevel: 'standard' });
  assert.doesNotThrow(() => new vm.Script(refresh), 'configRefresh must parse cleanly');
  assert.doesNotThrow(() => new vm.Script(cdp.REMOVE_EXPRESSION), 'REMOVE_EXPRESSION must parse cleanly');

  for (const ch of cdp.CHANNEL_REGISTRY) {
    const expr = ch.build({ ...cdp.DEFAULT_CONFIG, mascot: 'crab', effortSliderModule: 'on', contextMenu: true }, { noDiskCache: true });
    assert.ok(expr.length > 0, `Channel ${ch.id} must build non-empty payload when enabled`);
    assert.doesNotThrow(() => new vm.Script(expr), `Channel ${ch.id} must parse cleanly`);
    assert.doesNotThrow(() => new vm.Script(ch.teardown), `Channel ${ch.id} teardown must parse cleanly`);
  }
});

test('5. macOS native .app Info.plist (static AppIcon.icns, 0 launcher gen), Swift GUI sources, payload staging & sandbox install/reinstall/status/uninstall E2E with agy-powertools present', () => {
  // Verify Info.plist metadata & bundled static AppIcon.icns
  const plist = generateInfoPlist('1.0.0');
  assert.ok(plist.includes('<string>Prism Pet &amp; Motion</string>'), 'Info.plist must XML-escape display name');
  assert.ok(plist.includes('<string>io.github.jadama13.prism-pet-motion</string>'), 'Info.plist must set bundle identifier');
  assert.ok(plist.includes('<key>CFBundleIconFile</key>') && plist.includes('<string>AppIcon</string>'), 'Info.plist must declare bundled AppIcon');
  const icnsPath = path.join(ROOT, 'assets', 'AppIcon.icns');
  assert.equal(fs.existsSync(icnsPath), true, 'assets/AppIcon.icns must exist');
  assert.equal(fs.readFileSync(icnsPath).subarray(0, 4).toString('ascii'), 'icns', 'assets/AppIcon.icns must have valid ICNS magic header');

  // Verify all Swift installer sources exist and expose direct Install/Uninstall without launcher creation
  for (const rel of SWIFT_SOURCES) {
    assert.equal(fs.existsSync(path.join(ROOT, rel)), true, `Missing Swift source: ${rel}`);
  }
  const setupGuiSrc = fs.readFileSync(path.join(ROOT, 'installer/macos/Setup/main.swift'), 'utf8');
  assert.ok(setupGuiSrc.includes('handleInstallClick') && setupGuiSrc.includes('handleUninstallClick'));
  assert.equal(/Antigravity Prism\.app|launcherCheckbox|AppIcon\.icns/i.test(setupGuiSrc), false);

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'prism-macos-e2e-'));
  try {
    const payloadDir = path.join(tmpDir, 'Resources', 'payload');
    const stageRes = stageAppPayload({ rootDir: ROOT, payloadDir, version: '1.0.0' });
    assert.ok(stageRes.pluginFileCount >= 40, 'Staged .app payload should contain full managed runtime files');
    const stagedPluginSrc = stageRes.nativeDir;
    assert.equal(fs.existsSync(path.join(stagedPluginSrc, 'plugin.json')), true);
    assert.equal(fs.existsSync(path.join(stagedPluginSrc, 'install-manifest.json')), true);
    assert.equal(fs.existsSync(path.join(stagedPluginSrc, 'sidecars/daemon/main.mjs')), true);
    const daemonMode = fs.statSync(path.join(stagedPluginSrc, 'sidecars/daemon/main.mjs')).mode & 0o777;
    assert.equal((daemonMode & 0o111) !== 0, true, 'Staged sidecars/daemon/main.mjs must be POSIX executable');

    // Simulate user HOME with agy-powertools already installed
    const fakeHome = path.join(tmpDir, 'home');
    const ptDir = path.join(fakeHome, '.gemini', 'config', 'plugins', 'agy-powertools');
    fs.mkdirSync(ptDir, { recursive: true });
    fs.writeFileSync(path.join(ptDir, 'marker.txt'), 'POWERTOOLS-UNTOUCHED\n', 'utf8');

    const targetDir = path.join(fakeHome, '.gemini', 'config', 'plugins', 'agy-powertools-mods-prism-motion');

    // Fresh install from staged .app payload
    const inst1 = installPluginMod.installPlugin({
      sourceDir: stagedPluginSrc,
      homeDir: fakeHome,
      targetDir,
      startDaemon: false,
      installLaunchAgent: false,
    });
    assert.equal(inst1.ok, true);
    assert.equal(inst1.powertoolsDetected, true, 'Installer must detect coexisting agy-powertools');
    assert.equal(inst1.passiveCdpMode, true, 'Installer must activate passive CDP coexistence mode');
    assert.equal(fs.existsSync(path.join(targetDir, 'config.json')), true);

    // Customize user config.json, then reinstall -> config.json SHA-256 must stay 100% identical
    const cfgPath = path.join(targetDir, 'config.json');
    fs.writeFileSync(cfgPath, JSON.stringify({ mascot: 'quad-minis', motionLevel: 'ultra', contextMenu: true }, null, 2) + '\n', 'utf8');
    const shaBefore = installManifest.computeFileSha256(cfgPath);

    const inst2 = installPluginMod.installPlugin({
      sourceDir: stagedPluginSrc,
      homeDir: fakeHome,
      targetDir,
      startDaemon: false,
      installLaunchAgent: false,
    });
    assert.equal(inst2.ok, true);
    assert.equal(inst2.configPreserved, true);
    assert.equal(installManifest.computeFileSha256(cfgPath), shaBefore, 'Reinstall must preserve user config.json byte-for-byte');

    // Status check
    const st = installPluginMod.getStatus({ homeDir: fakeHome, targetDir });
    assert.equal(st.installed, true);
    assert.equal(st.powertoolsDetected, true);
    assert.equal(st.passiveCdpMode, true);

    // Uninstall -> removes companion plugin cleanly while leaving agy-powertools 100% untouched
    const uninst = installPluginMod.uninstallPlugin({
      homeDir: fakeHome,
      targetDir,
      removeLaunchAgent: false,
    });
    assert.equal(uninst.ok, true);
    assert.equal(fs.existsSync(targetDir), false, 'Companion plugin directory must be removed on uninstall');
    assert.equal(fs.readFileSync(path.join(ptDir, 'marker.txt'), 'utf8'), 'POWERTOOLS-UNTOUCHED\n', 'agy-powertools must remain 100% untouched');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

function encodeWsTextFrame(str) {
  const payload = Buffer.from(str, 'utf8');
  if (payload.length < 126) {
    return Buffer.concat([Buffer.from([0x81, payload.length]), payload]);
  }
  if (payload.length < 65536) {
    const hdr = Buffer.alloc(4);
    hdr[0] = 0x81;
    hdr[1] = 126;
    hdr.writeUInt16BE(payload.length, 2);
    return Buffer.concat([hdr, payload]);
  }
  const hdr = Buffer.alloc(10);
  hdr[0] = 0x81;
  hdr[1] = 127;
  hdr.writeBigUInt64BE(BigInt(payload.length), 2);
  return Buffer.concat([hdr, payload]);
}

function decodeWsFrames(buf, onMessage) {
  let offset = 0;
  while (offset + 2 <= buf.length) {
    const b0 = buf[offset];
    const b1 = buf[offset + 1];
    const opcode = b0 & 0x0f;
    const masked = (b1 & 0x80) !== 0;
    let len = b1 & 0x7f;
    let pos = offset + 2;
    if (len === 126) {
      if (pos + 2 > buf.length) break;
      len = buf.readUInt16BE(pos);
      pos += 2;
    } else if (len === 127) {
      if (pos + 8 > buf.length) break;
      len = Number(buf.readBigUInt64BE(pos));
      pos += 8;
    }
    const maskLen = masked ? 4 : 0;
    if (pos + maskLen + len > buf.length) break;
    let payload = Buffer.from(buf.subarray(pos + maskLen, pos + maskLen + len));
    if (masked) {
      const mask = buf.subarray(pos, pos + 4);
      for (let i = 0; i < payload.length; i += 1) payload[i] ^= mask[i & 3];
    }
    offset = pos + maskLen + len;
    if (opcode === 0x1) onMessage(payload.toString('utf8'));
  }
  return buf.subarray(offset);
}

test('6. Real sidecars/daemon/main.mjs stays alive, connects via CdpSession.connect, injects Ch1 + channels over WebSocket, and exits cleanly on SIGTERM', async () => {
  const methodsSeen = [];
  let evalCount = 0;
  let newDocCount = 0;
  let port = 0;
  const sockets = new Set();

  const server = http.createServer((req, res) => {
    if (req.url === '/json/list') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify([
          {
            id: 'page-antigravity-1',
            type: 'page',
            title: 'Antigravity',
            url: 'vscode-file://vscode-app/index.html',
            webSocketDebuggerUrl: `ws://127.0.0.1:${port}/devtools/page/page-antigravity-1`,
          },
        ])
      );
      return;
    }
    res.writeHead(404);
    res.end();
  });

  server.on('upgrade', (req, socket) => {
    sockets.add(socket);
    socket.on('close', () => sockets.delete(socket));
    const key = req.headers['sec-websocket-key'];
    const accept = crypto.createHash('sha1').update(`${key}258EAFA5-E914-47DA-95CA-C5AB0DC85B11`).digest('base64');
    socket.write(
      'HTTP/1.1 101 Switching Protocols\r\n' +
        'Upgrade: websocket\r\n' +
        'Connection: Upgrade\r\n' +
        `Sec-WebSocket-Accept: ${accept}\r\n\r\n`
    );
    let pending = Buffer.alloc(0);
    socket.on('data', (chunk) => {
      pending = decodeWsFrames(Buffer.concat([pending, chunk]), (raw) => {
        const msg = JSON.parse(raw);
        methodsSeen.push(msg.method);
        let result = {};
        if (msg.method === 'Page.getFrameTree') {
          result = { frameTree: { frame: { id: 'main-frame-1' } } };
        } else if (msg.method === 'Runtime.evaluate') {
          evalCount += 1;
          result = { result: { type: 'object', value: { ok: true, status: 'injected' } } };
        } else if (msg.method === 'Page.addScriptToEvaluateOnNewDocument') {
          newDocCount += 1;
          result = { identifier: `script-${newDocCount}` };
        }
        socket.write(encodeWsTextFrame(JSON.stringify({ id: msg.id, result })));
      });
    });
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  port = server.address().port;

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'prism-daemon-e2e-'));
  const staged = stageAppPayload({ rootDir: ROOT, payloadDir: path.join(tmpDir, 'payload'), version: '1.0.0' });
  const daemonRoot = staged.nativeDir;

  let child = null;
  let exitedEarly = false;
  try {
    child = spawn(process.execPath, [path.join(daemonRoot, 'sidecars/daemon/main.mjs'), '--root', daemonRoot, '--port', String(port)], {
      cwd: daemonRoot,
      env: { ...process.env, NODE_ENV: 'production', NODE_TEST_CONTEXT: '' },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    child.once('exit', () => { exitedEarly = true; });

    const deadline = Date.now() + 8000;
    while (Date.now() < deadline && newDocCount < 5 && !exitedEarly) {
      await new Promise((r) => setTimeout(r, 80));
    }

    assert.equal(exitedEarly, false, 'Daemon must stay alive and not exit immediately');
    assert.equal(fs.existsSync(path.join(daemonRoot, '.daemon.pid')), true, 'Daemon must write .daemon.pid lock');
    assert.ok(methodsSeen.includes('Page.enable'), 'Daemon must enable Page domain');
    assert.ok(methodsSeen.includes('Runtime.enable'), 'Daemon must enable Runtime domain');
    assert.ok(methodsSeen.includes('Runtime.addBinding'), 'Daemon must bind setting RPC');
    assert.ok(evalCount >= 5, `Daemon must evaluate Ch1 + 4 enabled channels (got ${evalCount})`);
    assert.ok(newDocCount >= 5, `Daemon must register Ch1 + 4 on-new-document scripts (got ${newDocCount})`);

    // SIGTERM must cleanly shut down and release .daemon.pid
    const exitPromise = new Promise((resolve) => child.once('exit', (code, sig) => resolve({ code, sig })));
    child.kill('SIGTERM');
    const exitRes = await Promise.race([
      exitPromise,
      new Promise((_, rej) => setTimeout(() => rej(new Error('Daemon did not exit on SIGTERM')), 4000)),
    ]);
    assert.equal(exitRes.code, 0, 'Daemon must exit cleanly with code 0 on SIGTERM');
    assert.equal(fs.existsSync(path.join(daemonRoot, '.daemon.pid')), false, 'Daemon must remove .daemon.pid on clean SIGTERM shutdown');
  } finally {
    if (child && !child.killed) {
      try { child.kill('SIGKILL'); } catch {}
    }
    for (const s of sockets) {
      try { s.destroy(); } catch {}
    }
    await new Promise((resolve) => server.close(resolve));
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('7. Regression: mini-settings preserves DOM across no-op sync(), mascot remounts after route swap, conv-aura light-mode cutoff & ambient=0 CSS, and zero caustic sweep', () => {
  const css = fs.readFileSync(path.join(ROOT, 'style.css'), 'utf8');

  // 7a) Mini-settings CSS no-drag + no-op sync() must not destroy open popover buttons mid-click
  assert.ok(/\.ag-pm-pop\s*\{[^}]*-webkit-app-region:\s*no-drag/i.test(css), '.ag-pm-pop must set -webkit-app-region: no-drag');
  const env = makeMiniDom();
  let cfg = { ...cdp.DEFAULT_CONFIG, language: 'zh-CN' };
  const patches = [];
  const ctl = miniSettingsMod.createMiniSettingsController({
    doc: env.doc,
    win: env.win,
    version: '1.0.0',
    getConfig: () => ({ ...cfg }),
    getLang: () => cfg.language,
    onPatch: (p) => { patches.push(p); cfg = { ...cfg, ...p }; },
  });
  ctl.sync();
  ctl.open();
  const pop = env.body.querySelector('.ag-pm-pop');
  const chipBefore = pop.querySelector('[data-pm-mascot="quad"]');
  assert.ok(chipBefore);
  ctl.sync();
  assert.equal(pop.querySelector('[data-pm-mascot="quad"]'), chipBefore, 'Unchanged sync() must keep popover button DOM nodes intact so click events are never dropped');
  chipBefore.click();
  assert.equal(cfg.mascot, 'quad');
  ctl.destroy();

  // 7b) Composer mascot anchor must enforce overflow:visible !important, and ui-runtime must remount msRig when old composer card unmounts (Home -> Conversation swap)
  assert.ok(/\[data-ag-cs-crab-anchor="composer"\]\s*\{[^}]*overflow\s*:\s*visible\s*!important/i.test(css), 'composer mascot anchor must set overflow: visible !important');
  const rtEnv = makeMiniDom();
  const homeCard = rtEnv.mkEl('div', { className: 'surface-composer-card', rect: { left: 40, top: 520, width: 600, height: 96, right: 640, bottom: 616 } });
  rtEnv.body.appendChild(homeCard);
  let mountCount = 0;
  let disposeCount = 0;
  rtEnv.win.__agDualMascotRig = {
    mountDualMascotStage(hostEl) {
      mountCount += 1;
      const actor = rtEnv.mkEl('div', { className: 'ag-v2-mascot-actor' });
      hostEl.appendChild(actor);
      return { setState() {}, syncPowerState() {}, notify() {}, dispose() { disposeCount += 1; } };
    },
  };
  vm.runInNewContext(
    `(${uiRuntimeFactory.toString()})(${JSON.stringify({ ...cdp.DEFAULT_CONFIG, mascot: 'crab', language: 'zh-CN' })});`,
    rtEnv.win
  );
  assert.equal(mountCount, 1);
  // Switch language back to 'auto' must stick (not revert to stale lang='zh-CN')
  rtEnv.win.__agPrism.patchConfig({ language: 'auto' });
  assert.equal(rtEnv.win.__agPrism.getState().cfg.language, 'auto', 'Switching language back to auto must take effect');

  // Simulate React route swap: old homeCard unmounts and new convCard mounts simultaneously
  homeCard.remove();
  const convCard = rtEnv.mkEl('div', { className: 'surface-composer-card', rect: { left: 40, top: 620, width: 600, height: 96, right: 640, bottom: 716 } });
  rtEnv.body.appendChild(convCard);
  rtEnv.win.__agPrism.sync();
  assert.equal(disposeCount, 1, 'Stale mascot rig from unmounted card must be disposed');
  assert.equal(mountCount, 2, 'Mascot rig must remount cleanly onto the new conversation composer card');
  assert.ok(convCard.querySelector('.ag-v2-mascot-actor'), 'New conversation composer card must contain live mascot actor');
  rtEnv.win.__agPrism.destroy();

  // 7c) Conv-aura seat positioning, light-mode bottom fade curtain suppression, and ambient="0" hide rule
  assert.ok(css.includes('[data-ag-cs-conv-seat="1"]'), 'style.css must position [data-ag-cs-conv-seat="1"]');
  assert.ok(css.includes('div.pointer-events-none.bottom-0'), 'style.css must suppress host bottom fade mask over conv-aura');
  assert.ok(css.includes('[data-ag-cs-ambient="0"]'), 'style.css must hide aura containers when data-ag-cs-ambient="0"');

  // 7d) Changed-files card caustic rainbow sweep removed
  assert.equal(css.includes('data-ag-cs-caustic'), false, 'style.css must have zero [data-ag-cs-caustic] rainbow sweep rules');
  assert.equal(css.includes('@keyframes ag-c-sw'), false, 'style.css must remove @keyframes ag-c-sw');

  // 7e) Continuous 0-100 ambientIntensity slider validation, preview/commit, dark-only gating, uninstall API & context-menu capture phase
  assert.equal(typeof cdp.readPort, 'function', 'cdp.readPort must be exported for remove.js/inject.js');
  assert.equal(cdp.validateConfigEntry('ambientIntensity', '0'), true);
  assert.equal(cdp.validateConfigEntry('ambientIntensity', '42'), true);
  assert.equal(cdp.validateConfigEntry('ambientIntensity', '100'), true);
  assert.equal(cdp.validateConfigEntry('ambientIntensity', '101'), false);
  assert.equal(cdp.validateConfigEntry('ambientIntensity', '-5'), false);
  assert.equal(cdp.validateConfigEntry('ambientIntensity', 'abc'), false);
  const removeSrc = fs.readFileSync(path.join(ROOT, 'remove.js'), 'utf8');
  assert.equal(removeSrc.includes('CdpSession.connect('), true, 'remove.js must use CdpSession.connect');
  assert.equal(removeSrc.includes('new CdpSession('), false, 'remove.js must not call deprecated new CdpSession(url)');
  const swiftCoreSrc = fs.readFileSync(path.join(ROOT, 'installer/macos/Setup/InstallerCore.swift'), 'utf8');
  assert.ok(
    swiftCoreSrc.indexOf('unloadAndRemoveLaunchAgent(removePlist: true)') < swiftCoreSrc.indexOf('appendingPathComponent("remove.js")'),
    'macOS uninstaller must unload LaunchAgent and stop daemon BEFORE running remove.js'
  );

  // Mini-settings light mode hides dark-only aura rows and exposes 0-100 range slider
  const lightEnv = makeMiniDom();
  let lCfg = { ...cdp.DEFAULT_CONFIG, ambientIntensity: '63', accentTone: 'follow' };
  const lPreviews = [];
  const lPatches = [];
  const lightCtl = miniSettingsMod.createMiniSettingsController({
    doc: lightEnv.doc,
    win: lightEnv.win,
    version: '1.0.0',
    getConfig: () => ({ ...lCfg }),
    getLang: () => 'zh-CN',
    isDark: () => false,
    onPreview: (p) => { lPreviews.push(p); lCfg = { ...lCfg, ...p }; },
    onPatch: (p) => { lPatches.push(p); lCfg = { ...lCfg, ...p }; },
  });
  lightCtl.sync();
  lightCtl.open();
  const lPop = lightEnv.body.querySelector('.ag-pm-pop');
  const slider = lPop.querySelector('[data-testid="ag-pm-ambient-slider"]');
  assert.ok(slider && slider.min === '0' && slider.max === '100' && slider.value === '63', 'Bottom aura must render 0-100 range slider');
  assert.equal(lPop.textContent.includes('极光风格'), false, 'Light mode must hide dark-only darkAuraStyle row');
  assert.equal(lPop.textContent.includes('暗色极光'), false, 'Light mode must hide dark-only darkAura row');
  lightCtl.destroy();

  // Context menu must listen in capture phase so host React bubble preventDefault() cannot swallow it
  const ctxSrc = fs.readFileSync(path.join(ROOT, 'context-menu-btw.js'), 'utf8');
  assert.ok(ctxSrc.includes("('contextmenu', onCtx, true)"), 'context-menu-btw must attach contextmenu listener in capture phase');

  // Auto language must prefer navigator.language (zh-CN) over hardcoded host <html lang="en">
  const langEnv = makeMiniDom();
  langEnv.html.lang = 'en';
  langEnv.html.setAttribute('data-ag-cs-lang', 'auto');
  langEnv.win.navigator = { language: 'zh-CN' };
  const langCtx = ctxMenuMod.createContextMenuController({ doc: langEnv.doc, win: langEnv.win, lang: 'auto' });
  assert.equal(langCtx.getState().lang, 'zh-CN', 'auto language must resolve zh-CN from navigator.language even when <html lang="en">');
  langCtx.destroy();
});
