import Cocoa
import Foundation
#if canImport(Darwin)
import Darwin
#endif

struct InstallerError: Error, LocalizedError {
    let message: String
    init(_ message: String) { self.message = message }
    var errorDescription: String? { return message }
}

enum InstallerI18n {
    private static var explicitLang: String?

    static func setExplicitLanguage(_ raw: String?) {
        guard let raw = raw?.trimmingCharacters(in: .whitespacesAndNewlines).lowercased(), !raw.isEmpty else { return }
        if raw.hasPrefix("zh") {
            explicitLang = "zh"
        } else if raw.hasPrefix("en") {
            explicitLang = "en"
        }
    }

    static var isChinese: Bool {
        if let lang = explicitLang { return lang == "zh" }
        if let envLang = ProcessInfo.processInfo.environment["AG_PRISM_LANG"]?.lowercased(), !envLang.isEmpty {
            return envLang.hasPrefix("zh")
        }
        for pref in Locale.preferredLanguages {
            let lower = pref.lowercased()
            if lower.hasPrefix("zh") { return true }
            if lower.hasPrefix("en") { return false }
        }
        return false
    }

    static func tr(_ zh: String, _ en: String) -> String {
        return isChinese ? zh : en
    }
}

struct AntigravityDetectResult {
    var appPath: String?
    var version: String?
    var isRunning = false
}

struct JsRuntimeInfo {
    let executable: String
    let runAsNode: Bool
    let label: String
}

enum RuntimeLocator {
    static let pluginId = "agy-powertools-mods-prism-motion"
    static let launchAgentLabel = "com.prism.pet-motion.daemon"

    static func getDefaultHomeDir() -> String {
        return FileManager.default.homeDirectoryForCurrentUser.path
    }

    static func getDefaultPluginDir(homeDir: String = getDefaultHomeDir()) -> String {
        return ((homeDir as NSString).appendingPathComponent(".gemini/config/plugins") as NSString)
            .appendingPathComponent(pluginId)
    }

    static func resolveHostConfigDir(pluginDir: String, explicitHostDir: String? = nil) -> String {
        if let explicit = explicitHostDir, !explicit.isEmpty {
            return URL(fileURLWithPath: explicit).standardizedFileURL.path
        }
        if let envDir = ProcessInfo.processInfo.environment["AG_PRISM_GEMINI_CONFIG_DIR"], !envDir.isEmpty {
            return URL(fileURLWithPath: envDir).standardizedFileURL.path
        }
        let resolved = URL(fileURLWithPath: pluginDir).standardizedFileURL.path
        let parent = (resolved as NSString).deletingLastPathComponent
        if (parent as NSString).lastPathComponent.lowercased() == "plugins" {
            return (parent as NSString).deletingLastPathComponent
        }
        return (getDefaultHomeDir() as NSString).appendingPathComponent(".gemini/config")
    }

    static func isPowertoolsPresent(hostConfigDir: String) -> Bool {
        let ptDir = ((hostConfigDir as NSString).appendingPathComponent("plugins") as NSString)
            .appendingPathComponent("agy-powertools")
        return FileManager.default.fileExists(atPath: ptDir)
    }

    static func getLaunchAgentPath(homeDir: String = getDefaultHomeDir()) -> String {
        return ((homeDir as NSString).appendingPathComponent("Library/LaunchAgents") as NSString)
            .appendingPathComponent("\(launchAgentLabel).plist")
    }

    static func runProcessSync(
        executable: String,
        arguments: [String],
        cwd: String? = nil,
        environment: [String: String]? = nil
    ) -> (code: Int32, stdout: String) {
        let proc = Process()
        proc.executableURL = URL(fileURLWithPath: executable)
        proc.arguments = arguments
        if let cwd = cwd, !cwd.isEmpty {
            proc.currentDirectoryURL = URL(fileURLWithPath: cwd)
        }
        if let environment = environment {
            proc.environment = environment
        }
        let pipe = Pipe()
        proc.standardInput = FileHandle.nullDevice
        proc.standardOutput = pipe
        proc.standardError = FileHandle.nullDevice
        do {
            try proc.run()
            let data = pipe.fileHandleForReading.readDataToEndOfFile()
            proc.waitUntilExit()
            let out = String(data: data, encoding: .utf8) ?? ""
            return (proc.terminationStatus, out)
        } catch {
            return (-1, "")
        }
    }

    static func detectAntigravityDesktop() -> AntigravityDetectResult {
        var res = AntigravityDetectResult()
        let running = NSWorkspace.shared.runningApplications
        for app in running {
            let bundlePath = app.bundleURL?.path ?? ""
            let name = app.localizedName ?? ""
            if bundlePath.lowercased().hasSuffix("/antigravity.app") || name.caseInsensitiveCompare("Antigravity") == .orderedSame {
                res.isRunning = true
                if !bundlePath.isEmpty {
                    res.appPath = bundlePath
                }
                break
            }
        }
        let fm = FileManager.default
        if res.appPath == nil {
            let home = getDefaultHomeDir()
            let candidates = [
                "/Applications/Antigravity.app",
                (home as NSString).appendingPathComponent("Applications/Antigravity.app"),
            ]
            for cand in candidates where fm.fileExists(atPath: cand) {
                res.appPath = cand
                break
            }
        }
        if let appPath = res.appPath {
            let plistPath = (appPath as NSString).appendingPathComponent("Contents/Info.plist")
            if let dict = NSDictionary(contentsOfFile: plistPath) {
                res.version = (dict["CFBundleShortVersionString"] as? String) ?? (dict["CFBundleVersion"] as? String)
            }
        }
        return res
    }

    static func readCdpPort() -> Int? {
        let home = getDefaultHomeDir()
        let candidates = [
            (home as NSString).appendingPathComponent("Library/Application Support/Antigravity/DevToolsActivePort"),
            (home as NSString).appendingPathComponent(".gemini/antigravity/DevToolsActivePort"),
        ]
        for path in candidates {
            guard let text = try? String(contentsOfFile: path, encoding: .utf8) else { continue }
            let firstLine = text.components(separatedBy: CharacterSet.newlines).first?
                .trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
            if let port = Int(firstLine), port > 0 && port < 65536 {
                return port
            }
        }
        return nil
    }

    static func queryNodeMajorVersion(_ nodeExe: String) -> Int? {
        let res = runProcessSync(executable: nodeExe, arguments: ["-p", "process.versions.node"])
        guard res.code == 0 else { return nil }
        let trimmed = res.stdout.trimmingCharacters(in: .whitespacesAndNewlines)
        guard let majorStr = trimmed.split(separator: ".").first, let major = Int(majorStr) else {
            return nil
        }
        return major
    }

    static func findSystemNode22() -> String? {
        let fm = FileManager.default
        let home = getDefaultHomeDir()
        var candidates: [String] = []
        if let pathEnv = ProcessInfo.processInfo.environment["PATH"], !pathEnv.isEmpty {
            for seg in pathEnv.split(separator: ":") {
                let dir = String(seg).trimmingCharacters(in: .whitespacesAndNewlines)
                if !dir.isEmpty {
                    candidates.append((dir as NSString).appendingPathComponent("node"))
                }
            }
        }
        candidates.append(contentsOf: [
            "/opt/homebrew/bin/node",
            "/usr/local/bin/node",
            (home as NSString).appendingPathComponent(".volta/bin/node"),
            (home as NSString).appendingPathComponent(".nvm/current/bin/node"),
            (home as NSString).appendingPathComponent(".local/share/fnm/aliases/default/bin/node"),
            (home as NSString).appendingPathComponent("Library/Application Support/fnm/aliases/default/bin/node"),
        ])
        let nvmVersions = (home as NSString).appendingPathComponent(".nvm/versions/node")
        if let dirs = try? fm.contentsOfDirectory(atPath: nvmVersions) {
            for ver in dirs.sorted().reversed() {
                candidates.append(((nvmVersions as NSString).appendingPathComponent(ver) as NSString).appendingPathComponent("bin/node"))
            }
        }
        var seen = Set<String>()
        for cand in candidates {
            let std = URL(fileURLWithPath: cand).standardizedFileURL.path
            if seen.contains(std) { continue }
            seen.insert(std)
            if fm.isExecutableFile(atPath: std), let major = queryNodeMajorVersion(std), major >= 22 {
                return std
            }
        }
        return nil
    }

    static func findAntigravityElectronRuntime(preferredApp: String? = nil) -> String? {
        let fm = FileManager.default
        if let envExe = ProcessInfo.processInfo.environment["AG_PRISM_ELECTRON_EXE"]?.trimmingCharacters(in: .whitespacesAndNewlines),
           !envExe.isEmpty, fm.isExecutableFile(atPath: envExe) {
            return envExe
        }
        let home = getDefaultHomeDir()
        var bundles: [String] = []
        if let pref = preferredApp?.trimmingCharacters(in: .whitespacesAndNewlines), !pref.isEmpty {
            bundles.append(pref)
        }
        bundles.append("/Applications/Antigravity.app")
        bundles.append((home as NSString).appendingPathComponent("Applications/Antigravity.app"))
        let relBinaries = [
            "Contents/Frameworks/Antigravity Helper.app/Contents/MacOS/Antigravity Helper",
            "Contents/Frameworks/Antigravity Helper (Plugin).app/Contents/MacOS/Antigravity Helper (Plugin)",
            "Contents/MacOS/Antigravity",
        ]
        for bundle in bundles {
            for rel in relBinaries {
                let candidate = (bundle as NSString).appendingPathComponent(rel)
                if fm.isExecutableFile(atPath: candidate) {
                    return candidate
                }
            }
        }
        return nil
    }

    static func discoverJsRuntime(preferredApp: String? = nil) -> JsRuntimeInfo? {
        if let nodePath = findSystemNode22() {
            return JsRuntimeInfo(executable: nodePath, runAsNode: false, label: "Node.js (\(nodePath))")
        }
        if let electronPath = findAntigravityElectronRuntime(preferredApp: preferredApp) {
            return JsRuntimeInfo(executable: electronPath, runAsNode: true, label: "Antigravity Electron RunAsNode")
        }
        return nil
    }

    static func readDaemonPid(pluginDir: String) -> Int32? {
        let pidFile = (pluginDir as NSString).appendingPathComponent(".daemon.pid")
        guard let raw = try? String(contentsOfFile: pidFile, encoding: .utf8) else { return nil }
        let trimmed = raw.trimmingCharacters(in: .whitespacesAndNewlines)
        if trimmed.isEmpty { return nil }
        if trimmed.hasPrefix("{"), let obj = try? MiniJson.parseObject(trimmed), let p = obj["pid"]?.intValue, p > 0 {
            return Int32(p)
        }
        if let p = Int32(trimmed), p > 0 {
            return p
        }
        return nil
    }

    static func isPidAlive(_ pid: Int32) -> Bool {
        guard pid > 0 else { return false }
        if kill(pid, 0) == 0 { return true }
        return errno == EPERM
    }

    static func isExpectedDaemonProcess(pid: Int32, pluginDir: String) -> Bool {
        guard pid > 0, isPidAlive(pid) else { return false }
        let ps = runProcessSync(executable: "/bin/ps", arguments: ["-p", "\(pid)", "-o", "command="])
        let cmd = ps.stdout.replacingOccurrences(of: "\\", with: "/").lowercased()
        if cmd.isEmpty { return false }
        if cmd.contains("sidecars/daemon/main.mjs") {
            let normDir = normalizeSystemRootPrefix(pluginDir).lowercased()
            if normDir.isEmpty || cmd.contains(normDir) || cmd.contains(pluginId) {
                return true
            }
        }
        return false
    }

    static func isDaemonAlive(pluginDir: String) -> Bool {
        guard let pid = readDaemonPid(pluginDir: pluginDir) else { return false }
        return isExpectedDaemonProcess(pid: pid, pluginDir: pluginDir)
    }

    @discardableResult
    static func terminatePid(_ pid: Int32) -> Bool {
        guard pid > 0, pid != getpid(), pid != getppid() else { return false }
        guard isPidAlive(pid) else { return false }
        _ = kill(pid, SIGTERM)
        let deadline = Date().addingTimeInterval(2.5)
        while Date() < deadline {
            if !isPidAlive(pid) { return true }
            Thread.sleep(forTimeInterval: 0.05)
        }
        _ = kill(pid, SIGKILL)
        let killDeadline = Date().addingTimeInterval(1.0)
        while Date() < killDeadline {
            if !isPidAlive(pid) { return true }
            Thread.sleep(forTimeInterval: 0.05)
        }
        return !isPidAlive(pid)
    }

    static func normalizeSystemRootPrefix(_ rawPath: String) -> String {
        let trimmed = rawPath.trimmingCharacters(in: .whitespacesAndNewlines)
        if trimmed.isEmpty { return "" }
        let std = URL(fileURLWithPath: trimmed).standardizedFileURL.path
        let clean = (std.count > 1 && std.hasSuffix("/")) ? String(std.dropLast()) : std
        if clean == "/tmp" { return "/private/tmp" }
        if clean.hasPrefix("/tmp/") { return "/private" + clean }
        if clean == "/var" { return "/private/var" }
        if clean.hasPrefix("/var/") { return "/private" + clean }
        return clean
    }

    static func isSymbolicLink(_ path: String) -> Bool {
        guard !path.isEmpty else { return true }
        do {
            let attrs = try FileManager.default.attributesOfItem(atPath: path)
            guard let ftype = attrs[.type] as? FileAttributeType else { return true }
            return ftype == .typeSymbolicLink
        } catch {
            let nsErr = error as NSError
            if nsErr.domain == NSCocoaErrorDomain &&
               (nsErr.code == NSFileReadNoSuchFileError || nsErr.code == NSFileNoSuchFileError) {
                return false
            }
            if nsErr.domain == NSPOSIXErrorDomain && nsErr.code == Int(ENOENT) {
                return false
            }
            return true
        }
    }

    static func hasSymbolicLinkInChain(_ targetPath: String, stopRoot: String) -> Bool {
        let normTarget = normalizeSystemRootPrefix(targetPath)
        let normStop = normalizeSystemRootPrefix(stopRoot)
        var cur = normTarget
        for _ in 0..<32 {
            if cur.isEmpty || cur == "/" || cur == normStop { break }
            if isSymbolicLink(cur) { return true }
            let parent = (cur as NSString).deletingLastPathComponent
            if parent == cur { break }
            cur = parent
        }
        return false
    }

    static func isDangerousRootPath(_ dirPath: String) -> Bool {
        let norm = normalizeSystemRootPrefix(dirPath)
        if norm.isEmpty { return true }
        let sysProtected = ["/", "/Users", "/Applications", "/System", "/Library", "/tmp", "/private/tmp", "/var", "/private/var"]
        if sysProtected.contains(norm) { return true }
        let home = normalizeSystemRootPrefix(getDefaultHomeDir())
        let userProtected = [
            home,
            (home as NSString).appendingPathComponent("Library"),
            (home as NSString).appendingPathComponent("Library/Application Support"),
            (home as NSString).appendingPathComponent("Documents"),
            (home as NSString).appendingPathComponent(".gemini"),
            (home as NSString).appendingPathComponent(".gemini/config"),
            (home as NSString).appendingPathComponent(".gemini/config/plugins"),
            (home as NSString).appendingPathComponent(".gemini/config/plugins/agy-powertools"),
            (home as NSString).appendingPathComponent(".gemini/antigravity"),
        ]
        for p in userProtected {
            if norm == p || p.hasPrefix(norm + "/") { return true }
        }
        return false
    }

    static func atomicWriteNoFollow(data: Data, toFile destPath: String, mode: mode_t) throws {
        let dir = (destPath as NSString).deletingLastPathComponent
        try FileManager.default.createDirectory(atPath: dir, withIntermediateDirectories: true, attributes: nil)
        if isSymbolicLink(destPath) {
            throw InstallerError("Refused to overwrite symbolic link: \(destPath)")
        }
        let tmpPath = "\(destPath).tmp-\(getpid())-\(UUID().uuidString.prefix(8))"
        let fd = Darwin.open(tmpPath, O_WRONLY | O_CREAT | O_EXCL | O_NOFOLLOW, mode)
        if fd < 0 {
            throw InstallerError("Failed to create temp file: \(tmpPath) (errno=\(errno))")
        }
        var writeOk = false
        defer {
            Darwin.close(fd)
            if !writeOk {
                _ = Darwin.unlink(tmpPath)
            }
        }
        try data.withUnsafeBytes { rawBuf in
            guard let base = rawBuf.baseAddress else { return }
            var remaining = rawBuf.count
            var offset = 0
            while remaining > 0 {
                let written = Darwin.write(fd, base.advanced(by: offset), remaining)
                if written < 0 {
                    if errno == EINTR { continue }
                    throw InstallerError("Failed to write temp file: \(tmpPath) (errno=\(errno))")
                }
                remaining -= written
                offset += written
            }
        }
        _ = Darwin.fchmod(fd, mode)
        if Darwin.rename(tmpPath, destPath) != 0 {
            throw InstallerError("Failed to atomically move \(tmpPath) -> \(destPath) (errno=\(errno))")
        }
        writeOk = true
    }

    static func xmlEscape(_ s: String) -> String {
        return s
            .replacingOccurrences(of: "&", with: "&amp;")
            .replacingOccurrences(of: "<", with: "&lt;")
            .replacingOccurrences(of: ">", with: "&gt;")
            .replacingOccurrences(of: "\"", with: "&quot;")
    }
}
