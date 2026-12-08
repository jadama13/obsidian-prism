import Foundation
#if canImport(Darwin)
import Darwin
#endif

final class InstallerOptions {
    var uninstall = false
    var silent = false
    var statusOnly = false
    var noAutostart = false
    var noNativeDaemon = false
    var pluginDir: String?
    var hostConfigDir: String?
    var lang: String?
    var outFile: String?
}

final class OperationResult {
    var ok = false
    var mode = "install"
    var headline = ""
    var detail = ""
    var pluginId = RuntimeLocator.pluginId
    var version = ""
    var pluginDir = ""
    var hostConfigDir = ""
    var syncedFiles = 0
    var configPreserved = false
    var powertoolsDetected = false
    var passiveCdpMode = false
    var launchAgentInstalled = false
    var launchAgentRemoved = false
    var daemonStarted = false
    var daemonStopped = false
    var runtimeLabel = ""
    var antigravityApp: String?
    var antigravityVersion: String?
    var cdpPort: Int?
    var warnings: [String] = []
}

enum InstallerCore {
    static func resolvePluginDir(opts: InstallerOptions) -> String {
        if let explicit = opts.pluginDir, !explicit.isEmpty {
            return URL(fileURLWithPath: explicit).standardizedFileURL.path
        }
        if let envDir = ProcessInfo.processInfo.environment["AG_PRISM_PLUGIN_DIR"], !envDir.isEmpty {
            return URL(fileURLWithPath: envDir).standardizedFileURL.path
        }
        return RuntimeLocator.getDefaultPluginDir()
    }

    static func resolvePayloadPluginSourceDir() -> String? {
        let fm = FileManager.default
        if let resPath = Bundle.main.resourcePath {
            let nested = ((resPath as NSString).appendingPathComponent("payload") as NSString)
                .appendingPathComponent("native-plugin")
            if fm.fileExists(atPath: (nested as NSString).appendingPathComponent("plugin.json")) {
                return nested
            }
        }
        if let execPath = Bundle.main.executablePath {
            let macosDir = (execPath as NSString).deletingLastPathComponent
            let contentsDir = (macosDir as NSString).deletingLastPathComponent
            let rel = (((contentsDir as NSString).appendingPathComponent("Resources") as NSString)
                .appendingPathComponent("payload") as NSString)
                .appendingPathComponent("native-plugin")
            if fm.fileExists(atPath: (rel as NSString).appendingPathComponent("plugin.json")) {
                return rel
            }
        }
        return nil
    }

    static func readVersion(in dirPath: String) -> String {
        let pluginJson = (dirPath as NSString).appendingPathComponent("plugin.json")
        guard let raw = try? String(contentsOfFile: pluginJson, encoding: .utf8),
              let obj = try? MiniJson.parseObject(raw),
              let ver = obj["version"]?.stringValue else {
            return ""
        }
        return ver
    }

    static func buildLaunchAgentPlist(runtime: JsRuntimeInfo, daemonScript: String, pluginDir: String) -> String {
        var envBlock = ""
        if runtime.runAsNode {
            envBlock = """
              <key>EnvironmentVariables</key>
              <dict>
                <key>ELECTRON_RUN_AS_NODE</key>
                <string>1</string>
              </dict>
            """
        }
        return """
        <?xml version="1.0" encoding="UTF-8"?>
        <!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
        <plist version="1.0">
        <dict>
          <key>Label</key><string>\(RuntimeLocator.xmlEscape(RuntimeLocator.launchAgentLabel))</string>
          <key>ProgramArguments</key>
          <array>
            <string>\(RuntimeLocator.xmlEscape(runtime.executable))</string>
            <string>\(RuntimeLocator.xmlEscape(daemonScript))</string>
            <string>--root</string>
            <string>\(RuntimeLocator.xmlEscape(pluginDir))</string>
          </array>
        \(envBlock.isEmpty ? "" : envBlock + "\n")  <key>WorkingDirectory</key><string>\(RuntimeLocator.xmlEscape(pluginDir))</string>
          <key>RunAtLoad</key><true/>
          <key>KeepAlive</key><dict><key>SuccessfulExit</key><false/></dict>
          <key>StandardOutPath</key><string>\(RuntimeLocator.xmlEscape((pluginDir as NSString).appendingPathComponent("daemon.out.log")))</string>
          <key>StandardErrorPath</key><string>\(RuntimeLocator.xmlEscape((pluginDir as NSString).appendingPathComponent("daemon.err.log")))</string>
        </dict>
        </plist>
        """
    }

    static func stopDaemonInDir(_ pluginDir: String, log: ((String) -> Void)?) -> Bool {
        guard !pluginDir.isEmpty, FileManager.default.fileExists(atPath: pluginDir) else { return false }
        var stoppedAny = false
        if let pid = RuntimeLocator.readDaemonPid(pluginDir: pluginDir),
           RuntimeLocator.isExpectedDaemonProcess(pid: pid, pluginDir: pluginDir) {
            if RuntimeLocator.terminatePid(pid) {
                stoppedAny = true
                log?(InstallerI18n.tr(
                    "已停止本地守护进程 (PID \(pid))",
                    "Stopped local background daemon (PID \(pid))"
                ))
            }
        }
        // Clean up any lingering daemon matching this pluginDir's exact main.mjs path
        let normDir = RuntimeLocator.normalizeSystemRootPrefix(pluginDir).lowercased()
        let exactEntry = normDir + "/sidecars/daemon/main.mjs"
        let selfPid = getpid()
        let parentPid = getppid()
        let ps = RuntimeLocator.runProcessSync(executable: "/bin/ps", arguments: ["-ax", "-o", "pid=,command="])
        for rawLine in ps.stdout.components(separatedBy: CharacterSet.newlines) {
            let line = rawLine.trimmingCharacters(in: .whitespaces)
            if line.isEmpty { continue }
            let parts = line.split(maxSplits: 1, omittingEmptySubsequences: true, whereSeparator: { $0.isWhitespace })
            guard parts.count == 2,
                  let pid = Int32(parts[0]),
                  pid > 0, pid != selfPid, pid != parentPid else { continue }
            let cmd = String(parts[1]).replacingOccurrences(of: "\\", with: "/").lowercased()
            if cmd.contains("--type=") { continue }
            if cmd.contains(exactEntry) {
                if RuntimeLocator.terminatePid(pid) {
                    stoppedAny = true
                    log?(InstallerI18n.tr(
                        "已清理残留守护进程 (PID \(pid))",
                        "Cleaned up lingering background daemon (PID \(pid))"
                    ))
                }
            }
        }
        let pidFile = (pluginDir as NSString).appendingPathComponent(".daemon.pid")
        if !RuntimeLocator.isSymbolicLink(pidFile) {
            try? FileManager.default.removeItem(atPath: pidFile)
        }
        return stoppedAny
    }

    static func unloadAndRemoveLaunchAgent(removePlist: Bool) -> Bool {
        let plistPath = RuntimeLocator.getLaunchAgentPath()
        let fm = FileManager.default
        guard fm.fileExists(atPath: plistPath) else { return false }
        let uid = getuid()
        _ = RuntimeLocator.runProcessSync(executable: "/bin/launchctl", arguments: ["bootout", "gui/\(uid)", plistPath])
        _ = RuntimeLocator.runProcessSync(executable: "/bin/launchctl", arguments: ["unload", plistPath])
        if removePlist && !RuntimeLocator.isSymbolicLink(plistPath) {
            try? fm.removeItem(atPath: plistPath)
            return true
        }
        return false
    }

    static func installAndLoadLaunchAgent(runtime: JsRuntimeInfo, pluginDir: String) throws -> String {
        let plistPath = RuntimeLocator.getLaunchAgentPath()
        let daemonScript = (pluginDir as NSString).appendingPathComponent("sidecars/daemon/main.mjs")
        let plistContent = buildLaunchAgentPlist(runtime: runtime, daemonScript: daemonScript, pluginDir: pluginDir)
        guard let data = plistContent.data(using: .utf8) else {
            throw InstallerError("Failed to encode LaunchAgent plist")
        }
        try RuntimeLocator.atomicWriteNoFollow(data: data, toFile: plistPath, mode: mode_t(0o644))
        let uid = getuid()
        _ = RuntimeLocator.runProcessSync(executable: "/bin/launchctl", arguments: ["bootout", "gui/\(uid)", plistPath])
        _ = RuntimeLocator.runProcessSync(executable: "/bin/launchctl", arguments: ["unload", plistPath])
        let bootRes = RuntimeLocator.runProcessSync(executable: "/bin/launchctl", arguments: ["bootstrap", "gui/\(uid)", plistPath])
        if bootRes.code != 0 {
            _ = RuntimeLocator.runProcessSync(executable: "/bin/launchctl", arguments: ["load", "-w", plistPath])
        }
        return plistPath
    }

    static func updateHostPluginRegistration(hostConfigDir: String, enabled: Bool) throws {
        let cfgPath = (hostConfigDir as NSString).appendingPathComponent("config.json")
        if RuntimeLocator.isSymbolicLink(cfgPath) {
            throw InstallerError("Refused to modify symlinked host config.json")
        }
        var rootObj: [String: JsonValue] = [:]
        if let raw = try? String(contentsOfFile: cfgPath, encoding: .utf8),
           let parsed = try? MiniJson.parseObject(raw) {
            rootObj = parsed
        }
        var pluginsObj = rootObj["plugins"]?.objectValue ?? [:]
        if enabled {
            var entry = pluginsObj[RuntimeLocator.pluginId]?.objectValue ?? [:]
            entry["enabled"] = .bool(true)
            pluginsObj[RuntimeLocator.pluginId] = .object(entry)
        } else {
            pluginsObj.removeValue(forKey: RuntimeLocator.pluginId)
        }
        rootObj["plugins"] = .object(pluginsObj)
        let jsonText = MiniJson.stringify(.object(rootObj), pretty: true) + "\n"
        guard let data = jsonText.data(using: .utf8) else {
            throw InstallerError("Failed to encode host config.json")
        }
        try RuntimeLocator.atomicWriteNoFollow(data: data, toFile: cfgPath, mode: mode_t(0o600))
    }

    private static func copyPluginPayload(
        from srcRoot: String,
        to pluginDir: String,
        manifest: InstallManifestInfo,
        preservedConfig: inout Bool
    ) throws -> Int {
        let fm = FileManager.default
        var copied = 0

        func walk(srcDir: String, destDir: String, relPrefix: String) throws {
            try fm.createDirectory(atPath: destDir, withIntermediateDirectories: true, attributes: nil)
            let names = try fm.contentsOfDirectory(atPath: srcDir).sorted()
            for name in names {
                let rel = relPrefix.isEmpty ? name : "\(relPrefix)/\(name)"
                if InstallManifestHelper.shouldSkipNativeAsset(name, relPath: rel) { continue }
                let srcItem = (srcDir as NSString).appendingPathComponent(name)
                let destItem = (destDir as NSString).appendingPathComponent(name)
                if RuntimeLocator.isSymbolicLink(srcItem) { continue }

                var isDir: ObjCBool = false
                guard fm.fileExists(atPath: srcItem, isDirectory: &isDir) else { continue }
                if isDir.boolValue {
                    if InstallManifestHelper.isProtectedUserPath(rel, manifestProtectedPaths: manifest.protectedUserPaths) &&
                       fm.fileExists(atPath: destItem) {
                        continue
                    }
                    try walk(srcDir: srcItem, destDir: destItem, relPrefix: rel)
                } else {
                    if fm.fileExists(atPath: destItem) &&
                       InstallManifestHelper.isProtectedUserPath(rel, manifestProtectedPaths: manifest.protectedUserPaths) {
                        if rel.caseInsensitiveCompare("config.json") == .orderedSame {
                            preservedConfig = true
                        }
                        continue
                    }
                    let data = try Data(contentsOf: URL(fileURLWithPath: srcItem))
                    let mode: mode_t = (rel == "sidecars/daemon/main.mjs" || rel == "tools/install-plugin.cjs")
                        ? mode_t(0o755)
                        : mode_t(0o644)
                    try RuntimeLocator.atomicWriteNoFollow(data: data, toFile: destItem, mode: mode)
                    copied += 1
                }
            }
        }

        try walk(srcDir: srcRoot, destDir: pluginDir, relPrefix: "")
        return copied
    }

    static func spawnDaemon(runtime: JsRuntimeInfo, pluginDir: String) -> Bool {
        let daemonScript = (pluginDir as NSString).appendingPathComponent("sidecars/daemon/main.mjs")
        guard FileManager.default.fileExists(atPath: daemonScript) else { return false }
        if RuntimeLocator.isDaemonAlive(pluginDir: pluginDir) { return true }
        let proc = Process()
        proc.executableURL = URL(fileURLWithPath: runtime.executable)
        proc.arguments = [daemonScript, "--root", pluginDir]
        proc.currentDirectoryURL = URL(fileURLWithPath: pluginDir)
        var env = ProcessInfo.processInfo.environment
        if runtime.runAsNode {
            env["ELECTRON_RUN_AS_NODE"] = "1"
        } else {
            env.removeValue(forKey: "ELECTRON_RUN_AS_NODE")
        }
        proc.environment = env
        proc.standardInput = FileHandle.nullDevice
        proc.standardOutput = FileHandle.nullDevice
        proc.standardError = FileHandle.nullDevice
        do {
            try proc.run()
            let deadline = Date().addingTimeInterval(3.0)
            while Date() < deadline {
                if RuntimeLocator.isDaemonAlive(pluginDir: pluginDir) { return true }
                if !proc.isRunning { break }
                Thread.sleep(forTimeInterval: 0.1)
            }
            return RuntimeLocator.isDaemonAlive(pluginDir: pluginDir)
        } catch {
            return false
        }
    }

    static func runInstall(opts: InstallerOptions, progress: ((Int, String) -> Void)?) throws -> OperationResult {
        let res = OperationResult()
        res.mode = "install"
        let pluginDir = resolvePluginDir(opts: opts)
        let hostConfigDir = RuntimeLocator.resolveHostConfigDir(pluginDir: pluginDir, explicitHostDir: opts.hostConfigDir)
        res.pluginDir = pluginDir
        res.hostConfigDir = hostConfigDir

        func report(_ pct: Int, _ msg: String) {
            progress?(pct, msg)
        }

        if RuntimeLocator.isDangerousRootPath(pluginDir) {
            throw InstallerError(InstallerI18n.tr(
                "已拒绝使用受保护目录作为安装路径: \(pluginDir)",
                "Refused protected directory as plugin install path: \(pluginDir)"
            ))
        }
        let stopRoot = (pluginDir as NSString).deletingLastPathComponent
        if RuntimeLocator.isSymbolicLink(pluginDir) || RuntimeLocator.hasSymbolicLinkInChain(pluginDir, stopRoot: stopRoot) {
            throw InstallerError(InstallerI18n.tr(
                "安装目录路径包含符号链接，已拒绝操作: \(pluginDir)",
                "Install path contains a symbolic link; operation refused: \(pluginDir)"
            ))
        }

        report(10, InstallerI18n.tr("正在检查本地环境与内置插件资源...", "Checking local environment and bundled plugin payload..."))
        guard let payloadSrc = resolvePayloadPluginSourceDir() else {
            throw InstallerError(InstallerI18n.tr(
                "未找到应用内置的 native-plugin 资源目录",
                "Bundled native-plugin payload directory is missing"
            ))
        }
        res.version = readVersion(in: payloadSrc)
        let ag = RuntimeLocator.detectAntigravityDesktop()
        res.antigravityApp = ag.appPath
        res.antigravityVersion = ag.version
        res.cdpPort = RuntimeLocator.readCdpPort()
        res.powertoolsDetected = RuntimeLocator.isPowertoolsPresent(hostConfigDir: hostConfigDir)
        res.passiveCdpMode = res.powertoolsDetected

        if res.powertoolsDetected {
            report(18, InstallerI18n.tr(
                "检测到 agy-powertools：已自动启用被动 CDP 共存模式（零冲突）",
                "Detected agy-powertools: passive CDP coexistence mode enabled automatically"
            ))
        }

        report(25, InstallerI18n.tr("正在停止旧版守护进程...", "Stopping existing background daemon..."))
        if !opts.noAutostart {
            _ = unloadAndRemoveLaunchAgent(removePlist: false)
        }
        res.daemonStopped = stopDaemonInDir(pluginDir) { msg in report(30, msg) }

        let cfgPath = (pluginDir as NSString).appendingPathComponent("config.json")
        let cfgBeforeData: Data? = FileManager.default.fileExists(atPath: cfgPath)
            ? (try? Data(contentsOf: URL(fileURLWithPath: cfgPath)))
            : nil

        report(42, InstallerI18n.tr("正在同步插件文件至 \(pluginDir)...", "Syncing plugin files to \(pluginDir)..."))
        let manifest = InstallManifestHelper.loadFromDir(payloadSrc)
        var preservedCfg = false
        res.syncedFiles = try copyPluginPayload(from: payloadSrc, to: pluginDir, manifest: manifest, preservedConfig: &preservedCfg)
        res.configPreserved = preservedCfg || (cfgBeforeData != nil)

        if let beforeData = cfgBeforeData {
            let afterData = try? Data(contentsOf: URL(fileURLWithPath: cfgPath))
            if afterData != beforeData {
                throw InstallerError("config.json integrity violation during sync")
            }
        } else if !FileManager.default.fileExists(atPath: cfgPath) {
            let examplePath = (pluginDir as NSString).appendingPathComponent("config.example.json")
            if let exData = try? Data(contentsOf: URL(fileURLWithPath: examplePath)) {
                try RuntimeLocator.atomicWriteNoFollow(data: exData, toFile: cfgPath, mode: mode_t(0o600))
            }
        }

        _ = InstallManifestHelper.cleanupObsoletePaths(
            in: pluginDir,
            manifest: manifest,
            isSymbolicLink: RuntimeLocator.isSymbolicLink,
            hasSymbolicLinkInChain: RuntimeLocator.hasSymbolicLinkInChain
        )

        report(65, InstallerI18n.tr("正在注册伴生插件配置...", "Registering companion plugin in host config..."))
        try updateHostPluginRegistration(hostConfigDir: hostConfigDir, enabled: true)

        let runtime = RuntimeLocator.discoverJsRuntime(preferredApp: ag.appPath)
        if let rt = runtime {
            res.runtimeLabel = rt.label
            if !opts.noAutostart {
                report(78, InstallerI18n.tr("正在配置开机自启 LaunchAgent...", "Installing macOS LaunchAgent..."))
                _ = try installAndLoadLaunchAgent(runtime: rt, pluginDir: pluginDir)
                res.launchAgentInstalled = true
                let agentDeadline = Date().addingTimeInterval(1.5)
                while Date() < agentDeadline {
                    if RuntimeLocator.isDaemonAlive(pluginDir: pluginDir) { break }
                    Thread.sleep(forTimeInterval: 0.1)
                }
            }
            if !opts.noNativeDaemon {
                report(90, InstallerI18n.tr("正在启动后台守护进程 (\(rt.label))...", "Starting background daemon (\(rt.label))..."))
                res.daemonStarted = spawnDaemon(runtime: rt, pluginDir: pluginDir)
                if res.daemonStarted, let pid = RuntimeLocator.readDaemonPid(pluginDir: pluginDir) {
                    report(95, InstallerI18n.tr("后台守护已运行 (PID \(pid))", "Background daemon running (PID \(pid))"))
                } else if !res.daemonStarted {
                    res.warnings.append(InstallerI18n.tr(
                        "后台守护进程尚未确认存活，可查看 \(pluginDir)/daemon.err.log",
                        "Background daemon liveness could not be confirmed; check \(pluginDir)/daemon.err.log"
                    ))
                }
            }
        } else {
            res.warnings.append(InstallerI18n.tr(
                "未检测到 Node.js >= 22 或 Antigravity.app 运行时，安装文件已就绪，请先安装 Node.js 或 Antigravity",
                "Neither Node.js >= 22 nor Antigravity.app runtime was found; files deployed, install Node.js or Antigravity to run daemon"
            ))
        }

        if let port = res.cdpPort {
            report(97, InstallerI18n.tr(
                "检测到 Antigravity CDP 端口: \(port)（几秒内将自动注入当前窗口）",
                "Detected Antigravity CDP port: \(port) (injecting into active window automatically)"
            ))
        } else if ag.isRunning {
            res.warnings.append(InstallerI18n.tr(
                "检测到 Antigravity 正在运行但未开启调试端口（DevToolsActivePort 不存在），请通过 agy-powertools 或 --remote-debugging-port=0 重启 Antigravity 后生效",
                "Antigravity is running without DevToolsActivePort; relaunch via agy-powertools or --remote-debugging-port=0 to activate"
            ))
        }

        res.ok = true
        res.headline = InstallerI18n.tr(
            "安装成功！Prism Pet & Motion 已就绪",
            "Installed! Prism Pet & Motion is ready"
        )
        res.detail = res.powertoolsDetected
            ? InstallerI18n.tr(
                "已部署 \(res.syncedFiles) 个文件（Powertools 被动 CDP 共存模式），打开 Antigravity 即可在右上角看到极简设置按钮。",
                "Deployed \(res.syncedFiles) files in Powertools passive CDP coexistence mode. Open Antigravity to use the top-right settings trigger."
            )
            : InstallerI18n.tr(
                "已部署 \(res.syncedFiles) 个文件并配置后台守护，打开 Antigravity 即可体验桌宠、对话动效、思考滑条与 /btw 菜单。",
                "Deployed \(res.syncedFiles) files with background daemon ready. Open Antigravity to enjoy mascots, motion, effort slider & /btw menu."
            )
        report(100, res.headline)
        return res
    }

    static func runUninstall(opts: InstallerOptions, progress: ((Int, String) -> Void)?) -> OperationResult {
        let res = OperationResult()
        res.mode = "uninstall"
        let pluginDir = resolvePluginDir(opts: opts)
        let hostConfigDir = RuntimeLocator.resolveHostConfigDir(pluginDir: pluginDir, explicitHostDir: opts.hostConfigDir)
        res.pluginDir = pluginDir
        res.hostConfigDir = hostConfigDir
        res.powertoolsDetected = RuntimeLocator.isPowertoolsPresent(hostConfigDir: hostConfigDir)

        func report(_ pct: Int, _ msg: String) {
            progress?(pct, msg)
        }

        let ag = RuntimeLocator.detectAntigravityDesktop()
        res.antigravityApp = ag.appPath

        report(20, InstallerI18n.tr("正在从当前 Antigravity 窗口清理已注入界面...", "Cleaning up injected UI from running Antigravity windows..."))
        let removeJs = (pluginDir as NSString).appendingPathComponent("remove.js")
        if !opts.noNativeDaemon,
           FileManager.default.fileExists(atPath: removeJs),
           let rt = RuntimeLocator.discoverJsRuntime(preferredApp: ag.appPath) {
            var env = ProcessInfo.processInfo.environment
            if rt.runAsNode { env["ELECTRON_RUN_AS_NODE"] = "1" } else { env.removeValue(forKey: "ELECTRON_RUN_AS_NODE") }
            _ = RuntimeLocator.runProcessSync(executable: rt.executable, arguments: [removeJs], cwd: pluginDir, environment: env)
        }

        report(45, InstallerI18n.tr("正在卸载 LaunchAgent 与停止后台守护...", "Removing LaunchAgent and stopping background daemon..."))
        if !opts.noAutostart {
            res.launchAgentRemoved = unloadAndRemoveLaunchAgent(removePlist: true)
        }
        res.daemonStopped = stopDaemonInDir(pluginDir) { msg in report(55, msg) }

        report(75, InstallerI18n.tr("正在清理伴生插件注册信息...", "Unregistering companion plugin entry..."))
        try? updateHostPluginRegistration(hostConfigDir: hostConfigDir, enabled: false)

        report(88, InstallerI18n.tr("正在移除插件目录...", "Removing plugin directory..."))
        if !RuntimeLocator.isDangerousRootPath(pluginDir) && FileManager.default.fileExists(atPath: pluginDir) {
            let base = (pluginDir as NSString).lastPathComponent
            if base == RuntimeLocator.pluginId || opts.pluginDir != nil {
                if !RuntimeLocator.isSymbolicLink(pluginDir) {
                    try? FileManager.default.removeItem(atPath: pluginDir)
                }
            }
        }

        res.ok = true
        res.headline = InstallerI18n.tr(
            "卸载完成！已恢复 Antigravity 原生界面",
            "Uninstall Complete! Native Antigravity UI restored"
        )
        res.detail = res.powertoolsDetected
            ? InstallerI18n.tr(
                "已完整移除 Prism Pet & Motion 及其守护配置，agy-powertools 未受任何影响。",
                "Removed Prism Pet & Motion cleanly; agy-powertools remains untouched."
            )
            : InstallerI18n.tr(
                "已停止后台守护、移除自启配置并清理全部插件文件。",
                "Stopped daemon, removed LaunchAgent, and cleaned up all plugin files."
            )
        report(100, res.headline)
        return res
    }

    static func getStatus(opts: InstallerOptions) -> [String: JsonValue] {
        let pluginDir = resolvePluginDir(opts: opts)
        let hostConfigDir = RuntimeLocator.resolveHostConfigDir(pluginDir: pluginDir, explicitHostDir: opts.hostConfigDir)
        let fm = FileManager.default
        let installed = fm.fileExists(atPath: (pluginDir as NSString).appendingPathComponent("plugin.json"))
            && fm.fileExists(atPath: (pluginDir as NSString).appendingPathComponent("cdp.js"))
        let ag = RuntimeLocator.detectAntigravityDesktop()
        let daemonPid = RuntimeLocator.readDaemonPid(pluginDir: pluginDir)
        let daemonAlive = RuntimeLocator.isDaemonAlive(pluginDir: pluginDir)
        let powertoolsDetected = RuntimeLocator.isPowertoolsPresent(hostConfigDir: hostConfigDir)
        let port = RuntimeLocator.readCdpPort()
        let runtime = RuntimeLocator.discoverJsRuntime(preferredApp: ag.appPath)
        let version = installed ? readVersion(in: pluginDir) : (resolvePayloadPluginSourceDir().map { readVersion(in: $0) } ?? "")

        return [
            "ok": .bool(installed),
            "pluginId": .string(RuntimeLocator.pluginId),
            "version": .string(version),
            "installed": .bool(installed),
            "pluginDir": .string(pluginDir),
            "hostConfigDir": .string(hostConfigDir),
            "hasConfig": .bool(fm.fileExists(atPath: (pluginDir as NSString).appendingPathComponent("config.json"))),
            "daemonAlive": .bool(daemonAlive),
            "daemonPid": (daemonAlive && daemonPid != nil) ? .int(Int64(daemonPid!)) : .null,
            "launchAgentInstalled": .bool(fm.fileExists(atPath: RuntimeLocator.getLaunchAgentPath())),
            "powertoolsDetected": .bool(powertoolsDetected),
            "passiveCdpMode": .bool(powertoolsDetected),
            "antigravityApp": ag.appPath.map { .string($0) } ?? .null,
            "antigravityVersion": ag.version.map { .string($0) } ?? .null,
            "antigravityRunning": .bool(ag.isRunning),
            "cdpPort": port.map { .int(Int64($0)) } ?? .null,
            "runtimeLabel": runtime.map { .string($0.label) } ?? .null,
        ]
    }
}
