import Foundation

struct InstallManifestInfo {
    var protectedUserPaths: [String]
    var obsoletePaths: [String]
}

enum InstallManifestHelper {
    static let defaultProtectedUserPaths: [String] = [
        "config.json",
        ".bundle-cache.json",
        ".bundle-cache/",
        ".daemon.pid",
        ".watch.pid",
        ".relaunch-prompt-state.json",
        ".pending-restore-run-in-bg.json",
        "repo-meta.json",
        "backups/",
    ]

    private static let skippedNativeNames: Set<String> = [
        ".git", ".DS_Store", "__pycache__", ".daemon.pid", ".watch.pid", ".watch.lock",
        "node_modules", "installer", "scripts", "test", "dist",
        "Prism Pet & Motion.app", "Prism-Pet-Motion-macOS-universal.dmg",
    ]

    static func shouldSkipNativeAsset(_ name: String, relPath: String) -> Bool {
        if skippedNativeNames.contains(name) || name.hasSuffix(".log") || name.hasSuffix(".tmp") {
            return true
        }
        let lower = relPath.replacingOccurrences(of: "\\", with: "/").lowercased()
        return lower == "assets/screenshots" || lower.hasPrefix("assets/screenshots/")
    }

    static func isSafeManagedRelPath(_ relPath: String, allowTrailingSlash: Bool = false) -> Bool {
        if relPath.isEmpty { return false }
        if relPath.trimmingCharacters(in: .whitespacesAndNewlines) != relPath { return false }
        if relPath.contains("\0") || relPath.contains("\r") || relPath.contains("\n") { return false }

        let unified = relPath.replacingOccurrences(of: "\\", with: "/")
        if unified.hasPrefix("/") || unified.contains(":") { return false }

        let hasTrailing = unified.hasSuffix("/")
        if hasTrailing && !allowTrailingSlash { return false }

        let core = hasTrailing ? String(unified.dropLast()) : unified
        if core.isEmpty || core.hasSuffix("/") { return false }

        for seg in core.split(separator: "/", omittingEmptySubsequences: false) {
            if seg.isEmpty || seg == "." || seg == ".." { return false }
        }
        return true
    }

    private static func matchesAnyRule(_ lowerRel: String, rules: [String]) -> Bool {
        for raw in rules {
            var norm = raw.trimmingCharacters(in: .whitespacesAndNewlines)
                .replacingOccurrences(of: "\\", with: "/")
            while norm.hasPrefix("./") {
                norm = String(norm.dropFirst(2))
            }
            while norm.hasSuffix("/") {
                norm = String(norm.dropLast())
            }
            guard isSafeManagedRelPath(norm, allowTrailingSlash: false) else { continue }
            let lowerRule = norm.lowercased()
            if lowerRel == lowerRule || lowerRel.hasPrefix(lowerRule + "/") {
                return true
            }
        }
        return false
    }

    static func isProtectedUserPath(_ relPath: String, manifestProtectedPaths: [String]) -> Bool {
        var unified = relPath.trimmingCharacters(in: .whitespacesAndNewlines)
            .replacingOccurrences(of: "\\", with: "/")
        while unified.hasPrefix("./") {
            unified = String(unified.dropFirst(2))
        }
        while unified.hasSuffix("/") {
            unified = String(unified.dropLast())
        }
        guard !unified.isEmpty else { return false }
        let lowerRel = unified.lowercased()
        if matchesAnyRule(lowerRel, rules: defaultProtectedUserPaths) { return true }
        if !manifestProtectedPaths.isEmpty && matchesAnyRule(lowerRel, rules: manifestProtectedPaths) {
            return true
        }
        return false
    }

    static func loadFromDir(_ dirPath: String) -> InstallManifestInfo {
        var info = InstallManifestInfo(
            protectedUserPaths: defaultProtectedUserPaths,
            obsoletePaths: []
        )
        guard !dirPath.isEmpty else { return info }
        let manifestPath = (dirPath as NSString).appendingPathComponent("install-manifest.json")
        guard let raw = try? String(contentsOfFile: manifestPath, encoding: .utf8) else {
            return info
        }
        let clean = raw.replacingOccurrences(of: "\u{FEFF}", with: "").trimmingCharacters(in: .whitespacesAndNewlines)
        guard let obj = try? MiniJson.parseObject(clean) else {
            return info
        }
        if let arr = obj["protectedUserPaths"]?.arrayValue {
            for val in arr {
                if let s = val.stringValue?.trimmingCharacters(in: .whitespacesAndNewlines),
                   isSafeManagedRelPath(s, allowTrailingSlash: true),
                   !info.protectedUserPaths.contains(where: { $0.caseInsensitiveCompare(s) == .orderedSame }) {
                    info.protectedUserPaths.append(s)
                }
            }
        }
        if let arr = obj["obsoletePaths"]?.arrayValue {
            for val in arr {
                if let s = val.stringValue?.trimmingCharacters(in: .whitespacesAndNewlines),
                   isSafeManagedRelPath(s, allowTrailingSlash: false),
                   !isProtectedUserPath(s, manifestProtectedPaths: info.protectedUserPaths),
                   !info.obsoletePaths.contains(where: { $0.caseInsensitiveCompare(s) == .orderedSame }) {
                    info.obsoletePaths.append(s)
                }
            }
        }
        return info
    }

    @discardableResult
    static func cleanupObsoletePaths(
        in targetRoot: String,
        manifest: InstallManifestInfo,
        isSymbolicLink: (String) -> Bool,
        hasSymbolicLinkInChain: (String, String) -> Bool
    ) -> Int {
        guard !targetRoot.isEmpty, !manifest.obsoletePaths.isEmpty else { return 0 }
        let fm = FileManager.default
        let normRoot = URL(fileURLWithPath: targetRoot).standardizedFileURL.path
        let rootPrefix = normRoot.hasSuffix("/") ? normRoot : normRoot + "/"
        var removed = 0

        for rel in manifest.obsoletePaths {
            guard isSafeManagedRelPath(rel, allowTrailingSlash: false) else { continue }
            guard !isProtectedUserPath(rel, manifestProtectedPaths: manifest.protectedUserPaths) else { continue }
            let candidate = URL(fileURLWithPath: (normRoot as NSString).appendingPathComponent(rel)).standardizedFileURL.path
            guard candidate.hasPrefix(rootPrefix) else { continue }
            guard fm.fileExists(atPath: candidate) else { continue }
            let parentDir = (candidate as NSString).deletingLastPathComponent
            if hasSymbolicLinkInChain(parentDir, normRoot) || isSymbolicLink(candidate) {
                continue
            }
            var isDir: ObjCBool = false
            guard fm.fileExists(atPath: candidate, isDirectory: &isDir), !isDir.boolValue else { continue }
            if (try? fm.removeItem(atPath: candidate)) != nil {
                removed += 1
                pruneEmptyParents(of: candidate, stopRoot: normRoot, isSymbolicLink: isSymbolicLink)
            }
        }
        return removed
    }

    private static func pruneEmptyParents(of filePath: String, stopRoot: String, isSymbolicLink: (String) -> Bool) {
        let fm = FileManager.default
        let rootPrefix = stopRoot.hasSuffix("/") ? stopRoot : stopRoot + "/"
        var cur = (filePath as NSString).deletingLastPathComponent
        for _ in 0..<16 {
            guard cur != stopRoot, cur.hasPrefix(rootPrefix), !isSymbolicLink(cur) else { break }
            guard let items = try? fm.contentsOfDirectory(atPath: cur), items.isEmpty else { break }
            guard (try? fm.removeItem(atPath: cur)) != nil else { break }
            cur = (cur as NSString).deletingLastPathComponent
        }
    }
}
