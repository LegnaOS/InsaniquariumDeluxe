import AppKit
import WebKit
import UniformTypeIdentifiers

class Delegate: NSObject, NSApplicationDelegate, WKUIDelegate, WKScriptMessageHandler {
    var window: NSWindow!
    var web: WKWebView!
    var terminating = false
    func applicationDidFinishLaunching(_ notification: Notification) {
        let config = WKWebViewConfiguration()
        config.userContentController.add(self, name: "exportConfig")
        config.userContentController.add(self, name: "fullscreen")
        for name in ["screenSaverSnapshot", "screenSaverEarnings", "revealScreenSaver"] { config.userContentController.add(self, name: name) }
        web = WKWebView(frame: .zero, configuration: config)
        web.uiDelegate = self
        window = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 1240, height: 820), styleMask: [.titled, .closable, .miniaturizable, .resizable], backing: .buffered, defer: false)
        window.title = "怪怪水族馆 · 珊瑚工坊"
        window.minSize = NSSize(width: 900, height: 680)
        window.contentView = web
        window.center()
        window.makeKeyAndOrderFront(nil)
        let menu = NSMenu()
        let appItem = NSMenuItem(); menu.addItem(appItem)
        let appMenu = NSMenu(); appItem.submenu = appMenu
        appMenu.addItem(withTitle: "退出 / Quit", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
        let editItem = NSMenuItem(); menu.addItem(editItem)
        let edit = NSMenu(title: "编辑 / Edit"); editItem.submenu = edit
        for (title, action, key) in [("撤销 / Undo", "undo:", "z"), ("剪切 / Cut", "cut:", "x"), ("复制 / Copy", "copy:", "c"), ("粘贴 / Paste", "paste:", "v"), ("全选 / Select All", "selectAll:", "a")] {
            edit.addItem(withTitle: title, action: Selector(action), keyEquivalent: key)
        }
        NSApplication.shared.mainMenu = menu
        let root = Bundle.main.resourceURL!.appendingPathComponent("web")
        web.loadFileURL(root.appendingPathComponent("index.html"), allowingReadAccessTo: root)
        NSApplication.shared.activate(ignoringOtherApps: true)
    }
    func applicationShouldTerminate(_ sender: NSApplication) -> NSApplication.TerminateReply {
        if terminating { return .terminateNow }
        terminating = true
        web.evaluateJavaScript("persist()") { _, _ in sender.reply(toApplicationShouldTerminate: true) }
        return .terminateLater
    }
    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { true }
    func webView(_ webView: WKWebView, runJavaScriptConfirmPanelWithMessage message: String, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (Bool) -> Void) {
        let alert = NSAlert(); alert.messageText = message
        alert.addButton(withTitle: "确定 / OK"); alert.addButton(withTitle: "取消 / Cancel")
        alert.beginSheetModal(for: window) { completionHandler($0 == .alertFirstButtonReturn) }
    }
    func webView(_ webView: WKWebView, runOpenPanelWith parameters: WKOpenPanelParameters, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping ([URL]?) -> Void) {
        let panel = NSOpenPanel(); panel.allowsMultipleSelection = parameters.allowsMultipleSelection
        panel.canChooseDirectories = false
        panel.beginSheetModal(for: window) { response in completionHandler(response == .OK ? panel.urls : nil) }
    }
    var supportDirectory: URL {
        FileManager.default.homeDirectoryForCurrentUser.appendingPathComponent("Library/Application Support/local.legna.coralworkshop", isDirectory: true)
    }
    func reply(_ function: String, _ object: [String: Any]) {
        guard let data = try? JSONSerialization.data(withJSONObject: object), let json = String(data: data, encoding: .utf8) else { return }
        web.evaluateJavaScript("window.\(function)?.(\(json))")
    }
    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        guard message.frameInfo.isMainFrame else { return }
        if message.name == "screenSaverSnapshot" {
            guard let object = message.body as? [String: Any], object["version"] as? Int == 1,
                  let profile = object["profileId"] as? String, !profile.isEmpty,
                  object["config"] is [String: Any], object["fish"] is [[String: Any]] else { return }
            do {
                let data = try JSONSerialization.data(withJSONObject: object, options: [.sortedKeys])
                guard data.count <= 8_000_000 else { throw NSError(domain:"CoralWorkshop",code:1,userInfo:[NSLocalizedDescriptionKey:"Snapshot exceeds 8 MB"]) }
                try FileManager.default.createDirectory(at: supportDirectory, withIntermediateDirectories: true)
                let url = supportDirectory.appendingPathComponent("screensaver.json")
                try data.write(to: url, options: .atomic)
                reply("screenSaverResult", ["ok": true, "path": url.path, "silent": object["silent"] as? Bool ?? false])
            } catch { reply("screenSaverResult", ["ok": false, "error": error.localizedDescription]) }
            return
        }
        if message.name == "screenSaverEarnings" {
            let folder = supportDirectory.appendingPathComponent("screensaver-earnings", isDirectory:true)
            let urls = (try? FileManager.default.contentsOfDirectory(at:folder, includingPropertiesForKeys:[.contentModificationDateKey], options:[.skipsHiddenFiles])) ?? []
            var records = [[String:Any]]()
            for url in urls.filter({$0.pathExtension == "json"}) {
                guard let data = try? Data(contentsOf:url), data.count < 100_000,
                      let record = try? JSONSerialization.jsonObject(with:data) as? [String:Any] else { continue }
                records.append(record)
            }
            reply("screenSaverIncome", ["records":records]); return
        }
        if message.name == "revealScreenSaver" {
            let url = Bundle.main.bundleURL.deletingLastPathComponent().appendingPathComponent("珊瑚水族箱.saver")
            if FileManager.default.fileExists(atPath:url.path) { NSWorkspace.shared.activateFileViewerSelecting([url]) }
            else { reply("screenSaverResult", ["ok":false,"error":"屏保组件在下载包中的 珊瑚水族箱.saver / Find the .saver component in the download package."]) }
            return
        }
        if message.name == "fullscreen" { window.toggleFullScreen(nil); return }
        guard message.name == "exportConfig" else { return }
        let object = message.body as? [String: Any]
        guard let value = (object?["contents"] as? String) ?? (message.body as? String) else { return }
        let filename = (object?["name"] as? String) == "coral-workshop-save.json" ? "coral-workshop-save.json" : "coral-workshop-config.json"
        let panel = NSSavePanel(); panel.nameFieldStringValue = filename
        panel.allowedContentTypes = [.json]
        panel.beginSheetModal(for: window) { response in
            guard response == .OK, let url = panel.url else { self.web.evaluateJavaScript("exportResult(false)"); return }
            do { try value.write(to: url, atomically: true, encoding: .utf8); self.web.evaluateJavaScript("exportResult(true)") }
            catch { let a = NSAlert(error: error); a.beginSheetModal(for: self.window) }
        }
    }
}
let app = NSApplication.shared
let delegate = Delegate()
app.delegate = delegate
app.setActivationPolicy(.regular)
app.run()
