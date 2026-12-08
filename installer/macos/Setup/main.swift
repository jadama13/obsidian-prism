import Cocoa
import Foundation
#if canImport(Darwin)
import Darwin
#endif

final class FlippedView: NSView {
    override var isFlipped: Bool { return true }
}

final class InstallerAppDelegate: NSObject, NSApplicationDelegate, NSWindowDelegate {
    private let opts: InstallerOptions
    private var window: NSWindow!
    private var statusHeadline: NSTextField!
    private var statusDetail: NSTextField!
    private var metaLabel: NSTextField!
    private var progressBar: NSProgressIndicator!
    private var logView: NSTextView!
    private var uninstallBtn: NSButton!
    private var openDirBtn: NSButton!
    private var installBtn: NSButton!
    private var closeBtn: NSButton!
    private var busy = false

    private var activePluginDir: String {
        return InstallerCore.resolvePluginDir(opts: opts)
    }

    init(opts: InstallerOptions) {
        self.opts = opts
        super.init()
    }

    private static func srgb(_ r: CGFloat, _ g: CGFloat, _ b: CGFloat, _ a: CGFloat = 1.0) -> NSColor {
        return NSColor(srgbRed: r / 255.0, green: g / 255.0, blue: b / 255.0, alpha: a)
    }

    private func setupMainMenu() {
        let mainMenu = NSMenu()

        let appMenuItem = NSMenuItem()
        mainMenu.addItem(appMenuItem)
        let appMenu = NSMenu()
        appMenu.addItem(NSMenuItem(
            title: InstallerI18n.tr("退出 Prism Pet & Motion", "Quit Prism Pet & Motion"),
            action: #selector(NSApplication.terminate(_:)),
            keyEquivalent: "q"
        ))
        appMenuItem.submenu = appMenu

        let editMenuItem = NSMenuItem()
        mainMenu.addItem(editMenuItem)
        let editMenu = NSMenu(title: InstallerI18n.tr("编辑", "Edit"))
        editMenu.addItem(NSMenuItem(
            title: InstallerI18n.tr("复制", "Copy"),
            action: #selector(NSText.copy(_:)),
            keyEquivalent: "c"
        ))
        editMenu.addItem(NSMenuItem(
            title: InstallerI18n.tr("全选", "Select All"),
            action: #selector(NSText.selectAll(_:)),
            keyEquivalent: "a"
        ))
        editMenuItem.submenu = editMenu

        NSApp.mainMenu = mainMenu
    }

    func applicationDidFinishLaunching(_ notification: Notification) {
        setupMainMenu()

        let win = NSWindow(
            contentRect: NSRect(x: 0, y: 0, width: 588, height: 462),
            styleMask: [.titled, .closable, .miniaturizable],
            backing: .buffered,
            defer: false
        )
        win.title = InstallerI18n.tr(
            "Prism Pet & Motion · 安装与卸载",
            "Prism Pet & Motion Installer"
        )
        win.appearance = NSAppearance(named: .aqua)
        win.backgroundColor = Self.srgb(248, 246, 243)
        win.isReleasedWhenClosed = false
        win.delegate = self

        let root = FlippedView(frame: NSRect(x: 0, y: 0, width: 588, height: 462))
        win.contentView = root

        // Clean typographic obsidian header (no generated icon required)
        let header = FlippedView(frame: NSRect(x: 0, y: 0, width: 588, height: 78))
        header.wantsLayer = true
        header.layer?.backgroundColor = Self.srgb(26, 25, 24).cgColor
        root.addSubview(header)

        let titleLabel = NSTextField(labelWithString: InstallerI18n.tr(
            "Prism Pet & Motion · 安装与卸载工具",
            "Prism Pet & Motion Installer"
        ))
        titleLabel.frame = NSRect(x: 22, y: 15, width: 544, height: 24)
        titleLabel.textColor = Self.srgb(250, 248, 245)
        titleLabel.font = NSFont.systemFont(ofSize: 17, weight: .bold)
        header.addSubview(titleLabel)

        let subtitleLabel = NSTextField(labelWithString: InstallerI18n.tr(
            "像素桌宠 · 对话动效 · 星尘思考滑条 · /btw 右键菜单（与 agy-powertools 零冲突共存）",
            "Pixel Mascots · Spring Motion · Starfield Effort Slider · /btw Menu (Powertools-compatible)"
        ))
        subtitleLabel.frame = NSRect(x: 22, y: 45, width: 544, height: 18)
        subtitleLabel.textColor = Self.srgb(217, 119, 87)
        subtitleLabel.font = NSFont.systemFont(ofSize: 12, weight: .regular)
        header.addSubview(subtitleLabel)

        // Status card
        let card = FlippedView(frame: NSRect(x: 20, y: 94, width: 548, height: 118))
        card.wantsLayer = true
        card.layer?.backgroundColor = NSColor.white.cgColor
        card.layer?.borderColor = Self.srgb(222, 217, 209).cgColor
        card.layer?.borderWidth = 1.0
        card.layer?.cornerRadius = 6.0
        root.addSubview(card)

        statusHeadline = NSTextField(labelWithString: InstallerI18n.tr(
            "正在检测本地 Antigravity 环境...",
            "Detecting local Antigravity environment..."
        ))
        statusHeadline.frame = NSRect(x: 14, y: 12, width: 520, height: 24)
        statusHeadline.textColor = Self.srgb(28, 25, 23)
        statusHeadline.font = NSFont.systemFont(ofSize: 14, weight: .bold)
        statusHeadline.lineBreakMode = .byTruncatingTail
        card.addSubview(statusHeadline)

        statusDetail = NSTextField(wrappingLabelWithString: InstallerI18n.tr(
            "正在检查伴生插件安装状态与 agy-powertools 共存环境...",
            "Checking companion plugin status and agy-powertools coexistence..."
        ))
        statusDetail.frame = NSRect(x: 14, y: 40, width: 520, height: 40)
        statusDetail.textColor = Self.srgb(87, 83, 78)
        statusDetail.font = NSFont.systemFont(ofSize: 12, weight: .regular)
        statusDetail.maximumNumberOfLines = 2
        card.addSubview(statusDetail)

        metaLabel = NSTextField(labelWithString: InstallerI18n.tr(
            "插件目录: \(activePluginDir)",
            "Plugin Dir: \(activePluginDir)"
        ))
        metaLabel.frame = NSRect(x: 14, y: 88, width: 520, height: 18)
        metaLabel.textColor = Self.srgb(120, 113, 108)
        metaLabel.font = NSFont.systemFont(ofSize: 11, weight: .regular)
        metaLabel.lineBreakMode = .byTruncatingMiddle
        card.addSubview(metaLabel)

        // Progress bar
        progressBar = NSProgressIndicator(frame: NSRect(x: 20, y: 222, width: 548, height: 14))
        progressBar.isIndeterminate = false
        progressBar.minValue = 0
        progressBar.maxValue = 100
        progressBar.doubleValue = 0
        root.addSubview(progressBar)

        // Log area
        let scroll = NSScrollView(frame: NSRect(x: 20, y: 246, width: 548, height: 152))
        scroll.hasVerticalScroller = true
        scroll.borderType = .bezelBorder
        let tv = NSTextView(frame: NSRect(x: 0, y: 0, width: 530, height: 148))
        tv.isEditable = false
        tv.isSelectable = true
        tv.backgroundColor = Self.srgb(252, 251, 249)
        tv.textColor = Self.srgb(41, 37, 36)
        tv.font = NSFont.monospacedSystemFont(ofSize: 11.5, weight: .regular)
        tv.isVerticallyResizable = true
        tv.isHorizontallyResizable = false
        tv.autoresizingMask = [.width]
        tv.textContainer?.widthTracksTextView = true
        scroll.documentView = tv
        root.addSubview(scroll)
        self.logView = tv

        // Action buttons (Install / Reinstall + Uninstall directly in one click)
        uninstallBtn = NSButton(
            title: InstallerI18n.tr("卸载并恢复原版", "Uninstall & Restore"),
            target: self,
            action: #selector(handleUninstallClick)
        )
        uninstallBtn.frame = NSRect(x: 20, y: 412, width: 144, height: 32)
        uninstallBtn.bezelStyle = .rounded
        uninstallBtn.isEnabled = false
        root.addSubview(uninstallBtn)

        openDirBtn = NSButton(
            title: InstallerI18n.tr("打开配置目录", "Open Config Dir"),
            target: self,
            action: #selector(handleOpenDirClick)
        )
        openDirBtn.frame = NSRect(x: 172, y: 412, width: 118, height: 32)
        openDirBtn.bezelStyle = .rounded
        openDirBtn.isEnabled = false
        root.addSubview(openDirBtn)

        installBtn = NSButton(
            title: InstallerI18n.tr("立即安装", "Install Now"),
            target: self,
            action: #selector(handleInstallClick)
        )
        installBtn.frame = NSRect(x: 304, y: 412, width: 148, height: 32)
        installBtn.bezelStyle = .rounded
        installBtn.keyEquivalent = "\r"
        installBtn.isEnabled = false
        root.addSubview(installBtn)

        closeBtn = NSButton(
            title: InstallerI18n.tr("关闭", "Close"),
            target: self,
            action: #selector(handleCloseClick)
        )
        closeBtn.frame = NSRect(x: 460, y: 412, width: 108, height: 32)
        closeBtn.bezelStyle = .rounded
        closeBtn.keyEquivalent = "\u{1b}"
        closeBtn.isEnabled = true
        root.addSubview(closeBtn)

        win.center()
        win.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps: true)
        self.window = win

        refreshState()
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool {
        return true
    }

    func windowShouldClose(_ sender: NSWindow) -> Bool {
        return !busy
    }

    private func appendLog(_ msg: String) {
        let df = DateFormatter()
        df.dateFormat = "HH:mm:ss"
        let line = "[\(df.string(from: Date()))] \(msg)\n"
        DispatchQueue.main.async {
            let attr = NSAttributedString(
                string: line,
                attributes: [
                    .font: NSFont.monospacedSystemFont(ofSize: 11.5, weight: .regular),
                    .foregroundColor: Self.srgb(41, 37, 36),
                ]
            )
            self.logView.textStorage?.append(attr)
            self.logView.scrollToEndOfDocument(nil)
        }
    }

    private func updateProgress(_ pct: Int, _ msg: String) {
        let clamped = Double(max(0, min(100, pct)))
        DispatchQueue.main.async {
            self.progressBar.doubleValue = clamped
        }
        appendLog(msg)
    }

    private func setButtonsEnabled(_ enabled: Bool) {
        uninstallBtn.isEnabled = enabled
        openDirBtn.isEnabled = enabled
        installBtn.isEnabled = enabled
        closeBtn.isEnabled = enabled
    }

    private func refreshState() {
        setButtonsEnabled(false)
        closeBtn.isEnabled = true
        DispatchQueue.global(qos: .userInitiated).async {
            let st = InstallerCore.getStatus(opts: self.opts)
            let installed = st["installed"]?.boolValue ?? false
            let daemonAlive = st["daemonAlive"]?.boolValue ?? false
            let powertools = st["powertoolsDetected"]?.boolValue ?? false
            let version = st["version"]?.stringValue ?? ""
            let pluginDir = st["pluginDir"]?.stringValue ?? self.activePluginDir
            let hasDir = FileManager.default.fileExists(atPath: pluginDir)
            let runtimeLabel = st["runtimeLabel"]?.stringValue ?? ""

            DispatchQueue.main.async {
                self.metaLabel.stringValue = InstallerI18n.tr(
                    "插件目录: \(pluginDir)",
                    "Plugin Dir: \(pluginDir)"
                )
                let ptHintZh = powertools ? "（已检测到 agy-powertools，自动被动 CDP 共存）" : ""
                let ptHintEn = powertools ? " (agy-powertools detected: passive CDP coexist)" : ""
                if installed {
                    let verTag = version.isEmpty ? "" : " v\(version)"
                    let daemonTagZh = daemonAlive ? " · 后台守护运行中" : " · 后台守护未运行"
                    let daemonTagEn = daemonAlive ? " · Daemon Running" : " · Daemon Stopped"
                    self.statusHeadline.stringValue = InstallerI18n.tr(
                        "已安装 Prism Pet & Motion\(verTag)\(daemonTagZh)",
                        "Prism Pet & Motion\(verTag) Installed\(daemonTagEn)"
                    )
                    self.statusHeadline.textColor = Self.srgb(22, 101, 52)
                    self.statusDetail.stringValue = InstallerI18n.tr(
                        "点击「重新安装 / 更新」将保留你的 config.json 并刷新文件；点击「卸载并恢复原版」将彻底清理。\(ptHintZh)",
                        "Click Reinstall to update while keeping config.json, or Uninstall to cleanly restore native UI.\(ptHintEn)"
                    )
                    self.installBtn.title = InstallerI18n.tr("重新安装 / 更新", "Reinstall / Update")
                } else {
                    self.statusHeadline.stringValue = InstallerI18n.tr(
                        "就绪 · 点击下方按钮立即安装",
                        "Ready · Click Install Now to deploy"
                    )
                    self.statusHeadline.textColor = Self.srgb(28, 25, 23)
                    self.statusDetail.stringValue = InstallerI18n.tr(
                        "将部署至独立伴生目录并配置开机自启守护，零界面材质覆写。\(ptHintZh)",
                        "Deploys into companion plugin folder with auto-start daemon and zero UI material overrides.\(ptHintEn)"
                    )
                    self.installBtn.title = InstallerI18n.tr("立即安装", "Install Now")
                }
                self.installBtn.isEnabled = true
                self.uninstallBtn.isEnabled = installed || hasDir
                self.openDirBtn.isEnabled = hasDir
                self.closeBtn.isEnabled = true

                if !runtimeLabel.isEmpty {
                    self.appendLog(InstallerI18n.tr("检测到运行时: \(runtimeLabel)", "Detected runtime: \(runtimeLabel)"))
                }
                if daemonAlive, let pid = st["daemonPid"]?.intValue {
                    self.appendLog(InstallerI18n.tr("后台守护运行中 (PID \(pid))", "Background daemon running (PID \(pid))"))
                }
                if let port = st["cdpPort"]?.intValue {
                    self.appendLog(InstallerI18n.tr("检测到 Antigravity CDP 端口: \(port)", "Detected Antigravity CDP port: \(port)"))
                } else if st["antigravityRunning"]?.boolValue == true {
                    self.appendLog(InstallerI18n.tr(
                        "[!] Antigravity 正在运行但未找到 DevToolsActivePort（需带 --remote-debugging-port=0 启动）",
                        "[!] Antigravity is running without DevToolsActivePort (--remote-debugging-port=0 required)"
                    ))
                }
                if powertools {
                    self.appendLog(InstallerI18n.tr(
                        "检测到 agy-powertools：将保持被动 CDP 共存模式，不触碰 Powertools 目录",
                        "Detected agy-powertools: passive CDP coexistence active; Powertools untouched"
                    ))
                }
            }
        }
    }

    @objc private func handleInstallClick() {
        guard !busy else { return }
        busy = true
        setButtonsEnabled(false)
        progressBar.doubleValue = 5
        statusHeadline.stringValue = InstallerI18n.tr("正在安装 Prism Pet & Motion...", "Installing Prism Pet & Motion...")
        statusHeadline.textColor = Self.srgb(28, 25, 23)

        DispatchQueue.global(qos: .userInitiated).async {
            do {
                let res = try InstallerCore.runInstall(opts: self.opts) { pct, msg in
                    self.updateProgress(pct, msg)
                }
                DispatchQueue.main.async {
                    self.busy = false
                    self.statusHeadline.stringValue = res.headline
                    self.statusHeadline.textColor = Self.srgb(22, 101, 52)
                    self.statusDetail.stringValue = res.detail
                    for w in res.warnings {
                        self.appendLog("[!] \(w)")
                    }
                    self.installBtn.title = InstallerI18n.tr("重新安装 / 更新", "Reinstall / Update")
                    self.installBtn.isEnabled = true
                    self.uninstallBtn.isEnabled = true
                    self.openDirBtn.isEnabled = true
                    self.closeBtn.isEnabled = true
                }
            } catch {
                DispatchQueue.main.async {
                    self.busy = false
                    self.statusHeadline.stringValue = InstallerI18n.tr("安装失败", "Installation Failed")
                    self.statusHeadline.textColor = Self.srgb(185, 28, 28)
                    self.statusDetail.stringValue = error.localizedDescription
                    self.appendLog("[ERR] \(error.localizedDescription)")
                    let hasDir = FileManager.default.fileExists(atPath: self.activePluginDir)
                    self.installBtn.isEnabled = true
                    self.uninstallBtn.isEnabled = hasDir
                    self.openDirBtn.isEnabled = hasDir
                    self.closeBtn.isEnabled = true
                }
            }
        }
    }

    @objc private func handleUninstallClick() {
        guard !busy else { return }
        let alert = NSAlert()
        alert.messageText = InstallerI18n.tr("确认卸载", "Confirm Uninstall")
        alert.informativeText = InstallerI18n.tr(
            "确定要卸载 Prism Pet & Motion、停止后台守护并恢复 Antigravity 原生界面吗？（不会影响 agy-powertools）",
            "Uninstall Prism Pet & Motion, stop its background daemon, and restore native Antigravity UI? (agy-powertools will not be touched)"
        )
        alert.alertStyle = .informational
        alert.addButton(withTitle: InstallerI18n.tr("确认卸载", "Uninstall"))
        alert.addButton(withTitle: InstallerI18n.tr("取消", "Cancel"))
        guard alert.runModal() == .alertFirstButtonReturn else { return }

        busy = true
        setButtonsEnabled(false)
        progressBar.doubleValue = 5
        statusHeadline.stringValue = InstallerI18n.tr("正在卸载 Prism Pet & Motion...", "Uninstalling Prism Pet & Motion...")
        statusHeadline.textColor = Self.srgb(28, 25, 23)

        DispatchQueue.global(qos: .userInitiated).async {
            let res = InstallerCore.runUninstall(opts: self.opts) { pct, msg in
                self.updateProgress(pct, msg)
            }
            DispatchQueue.main.async {
                self.busy = false
                self.statusHeadline.stringValue = res.headline
                self.statusHeadline.textColor = Self.srgb(22, 101, 52)
                self.statusDetail.stringValue = res.detail
                self.installBtn.title = InstallerI18n.tr("立即安装", "Install Now")
                self.installBtn.isEnabled = true
                self.uninstallBtn.isEnabled = false
                self.openDirBtn.isEnabled = FileManager.default.fileExists(atPath: self.activePluginDir)
                self.closeBtn.isEnabled = true
            }
        }
    }

    @objc private func handleOpenDirClick() {
        let dir = activePluginDir
        if FileManager.default.fileExists(atPath: dir) {
            NSWorkspace.shared.open(URL(fileURLWithPath: dir))
        }
    }

    @objc private func handleCloseClick() {
        if !busy {
            window.close()
        }
    }
}

func parseInstallerArgs(_ args: [String]) -> InstallerOptions {
    let opts = InstallerOptions()
    var i = 1
    while i < args.count {
        let a = args[i]
        if a == "--uninstall" || a == "--remove" { opts.uninstall = true }
        else if a == "--silent" || a == "-s" { opts.silent = true }
        else if a == "--status" { opts.statusOnly = true }
        else if a == "--no-autostart" { opts.noAutostart = true }
        else if a == "--no-native-daemon" || a == "--no-daemon" { opts.noNativeDaemon = true }
        else if (a == "--plugin-dir" || a == "--install-dir" || a == "--target") && i + 1 < args.count {
            i += 1
            opts.pluginDir = args[i]
        } else if a == "--host-config-dir" && i + 1 < args.count {
            i += 1
            opts.hostConfigDir = args[i]
        } else if a == "--lang" && i + 1 < args.count {
            i += 1
            opts.lang = args[i]
            InstallerI18n.setExplicitLanguage(args[i])
        } else if a.hasPrefix("--lang=") {
            let val = String(a.dropFirst("--lang=".count))
            opts.lang = val
            InstallerI18n.setExplicitLanguage(val)
        } else if a == "--out" && i + 1 < args.count {
            i += 1
            opts.outFile = args[i]
        }
        i += 1
    }
    return opts
}

func writeOperationOutFile(_ outFile: String?, res: OperationResult) {
    let dict: [String: JsonValue] = [
        "ok": .bool(res.ok),
        "mode": .string(res.mode),
        "pluginId": .string(res.pluginId),
        "version": .string(res.version),
        "headline": .string(res.headline),
        "detail": .string(res.detail),
        "pluginDir": .string(res.pluginDir),
        "hostConfigDir": .string(res.hostConfigDir),
        "syncedFiles": .int(Int64(res.syncedFiles)),
        "configPreserved": .bool(res.configPreserved),
        "powertoolsDetected": .bool(res.powertoolsDetected),
        "passiveCdpMode": .bool(res.passiveCdpMode),
        "launchAgentInstalled": .bool(res.launchAgentInstalled),
        "launchAgentRemoved": .bool(res.launchAgentRemoved),
        "daemonStarted": .bool(res.daemonStarted),
        "daemonStopped": .bool(res.daemonStopped),
        "runtimeLabel": .string(res.runtimeLabel),
        "warnings": .array(res.warnings.map { .string($0) }),
    ]
    let text = MiniJson.stringify(.object(dict), pretty: true) + "\n"
    if let outFile = outFile, !outFile.isEmpty {
        try? text.write(toFile: outFile, atomically: true, encoding: .utf8)
    } else {
        print(text, terminator: "")
    }
}

func runInstallerMain() -> Int32 {
    let opts = parseInstallerArgs(CommandLine.arguments)

    if opts.statusOnly {
        let st = InstallerCore.getStatus(opts: opts)
        let text = MiniJson.stringify(.object(st), pretty: true) + "\n"
        if let outFile = opts.outFile, !outFile.isEmpty {
            try? text.write(toFile: outFile, atomically: true, encoding: .utf8)
        } else {
            print(text, terminator: "")
        }
        return 0
    }

    if opts.silent {
        do {
            let res = opts.uninstall
                ? InstallerCore.runUninstall(opts: opts, progress: nil)
                : try InstallerCore.runInstall(opts: opts, progress: nil)
            writeOperationOutFile(opts.outFile, res: res)
            return res.ok ? 0 : 1
        } catch {
            let errObj: [String: JsonValue] = [
                "ok": .bool(false),
                "error": .string(error.localizedDescription),
            ]
            let text = MiniJson.stringify(.object(errObj), pretty: true) + "\n"
            if let outFile = opts.outFile, !outFile.isEmpty {
                try? text.write(toFile: outFile, atomically: true, encoding: .utf8)
            } else {
                fputs(text, stderr)
            }
            return 1
        }
    }

    let app = NSApplication.shared
    app.setActivationPolicy(.regular)
    let delegate = InstallerAppDelegate(opts: opts)
    app.delegate = delegate
    app.run()
    return 0
}

exit(runInstallerMain())
