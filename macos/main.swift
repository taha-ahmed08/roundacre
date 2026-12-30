import AppKit
import WebKit

final class OrbitWindow: NSWindow {
    var editing = false
    override var canBecomeKey: Bool { editing }
    override var canBecomeMain: Bool { editing }
}

final class Host: NSObject, NSApplicationDelegate, NSWindowDelegate, WKNavigationDelegate, WKScriptMessageHandler {
    let window = OrbitWindow(contentRect: .zero, styleMask: .borderless, backing: .buffered, defer: false)
    let web = WKWebView()
    let status = NSStatusBar.system.statusItem(withLength: NSStatusItem.squareLength)
    let editWorld = NSMenuItem(title: "Edit World…", action: #selector(startWorld), keyEquivalent: "")
    var worldMode = false
    let edit = NSMenuItem(title: "Adjust Desktop…", action: #selector(toggle), keyEquivalent: "")
    let desktop = NSWindow.Level(rawValue: Int(CGWindowLevelForKey(.desktopWindow)) + 1)
    var ready = false
    var asleep = false
    var locked = false
    var manualPause = false
    let testing = CommandLine.arguments.contains("--check")

    lazy var directory: URL = {
        let files = FileManager.default
        if testing { return files.temporaryDirectory.appendingPathComponent(UUID().uuidString) }
        return files.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0].appendingPathComponent("Little Orbit")
    }()
    func installSaves() {
        let files = FileManager.default
        var saved = [String:String]()
        let urls = (try? files.contentsOfDirectory(at: directory, includingPropertiesForKeys: nil)) ?? []
        for url in urls where url.pathExtension == "json" {
            saved[url.deletingPathExtension().lastPathComponent] = try? String(contentsOf: url, encoding: .utf8)
        }
        let json = (try? JSONSerialization.data(withJSONObject: saved)) ?? Data("{}".utf8)
        let script = "window.orbitFiles = " + String(decoding: json, as: UTF8.self)
        let controller = web.configuration.userContentController
        controller.removeAllUserScripts()
        controller.addUserScript(WKUserScript(source: script, injectionTime: .atDocumentStart, forMainFrameOnly: true))
    }
    func applicationShouldTerminate(_ sender: NSApplication) -> NSApplication.TerminateReply {
        guard ready else { return .terminateNow }
        web.evaluateJavaScript("orbit.flush()") { _,_ in sender.reply(toApplicationShouldTerminate: true) }
        return .terminateLater
    }

    let rotateItem = NSMenuItem(title: "Auto-Rotate", action: #selector(toggleRotation), keyEquivalent: "")
    let speeds = NSMenu()
    var rotationEnabled = false
    var speedIndex = 0
    @objc func toggleRotation() {
        rotationEnabled.toggle()
        updateRotation()
    }
    @objc func selectSpeed(_ item: NSMenuItem) {
        speedIndex = item.tag
        updateRotation()
    }
    func updateRotation() {
        rotateItem.state = rotationEnabled ? .on : .off
        for item in speeds.items { item.state = item.tag == speedIndex ? .on : .off }
        if !testing {
            UserDefaults.standard.set(rotationEnabled, forKey: "autoRotate")
            UserDefaults.standard.set(speedIndex, forKey: "rotationSpeed")
        }
        power()
    }

    func applicationDidFinishLaunching(_ notification: Notification) {
        status.button?.image = NSImage(systemSymbolName: "globe.americas.fill", accessibilityDescription: "Little Orbit")
        status.button?.toolTip = "Little Orbit"
        let menu = NSMenu()
        menu.autoenablesItems = false
        menu.addItem(editWorld)
        editWorld.isEnabled = false
        menu.addItem(.separator())
        menu.addItem(edit)
        edit.isEnabled = false
        menu.addItem(withTitle: "Drag to rotate · Scroll to zoom", action: nil, keyEquivalent: "").isEnabled = false
        menu.addItem(withTitle: "Shift-drag to move · Esc to finish", action: nil, keyEquivalent: "").isEnabled = false
        menu.addItem(withTitle: "Reset View", action: #selector(reset), keyEquivalent: "")
        menu.addItem(rotateItem)
        let rate = menu.addItem(withTitle: "Rotation Speed", action: nil, keyEquivalent: "")
        rate.submenu = speeds
        for (index, name) in ["Slow", "Normal", "Fast"].enumerated() {
            let item = speeds.addItem(withTitle: name, action: #selector(selectSpeed), keyEquivalent: "")
            item.tag = index
            item.target = self
        }
        if !testing {
            rotationEnabled = UserDefaults.standard.bool(forKey: "autoRotate")
            speedIndex = min(2, max(0, UserDefaults.standard.integer(forKey: "rotationSpeed")))
        }
        updateRotation()
        menu.addItem(withTitle: "Pause Animation", action: #selector(pause), keyEquivalent: "")
        menu.addItem(.separator())
        menu.addItem(withTitle: "Quit Little Orbit", action: #selector(quit), keyEquivalent: "q")
        for item in menu.items { item.target = self }
        status.menu = menu

        window.delegate = self
        window.hasShadow = false
        window.isReleasedWhenClosed = false
        window.backgroundColor = .black
        window.collectionBehavior = [.canJoinAllSpaces, .stationary, .ignoresCycle]
        window.contentView = web
        web.navigationDelegate = self
        web.configuration.userContentController.add(self, name: "finish")
        web.configuration.userContentController.add(self, name: "save")
        installSaves()
        web.underPageBackgroundColor = .black
        resize()
        wallpaper()
        let url = Bundle.main.url(forResource: "wallpaper", withExtension: "html")!
        web.loadFileURL(url, allowingReadAccessTo: url)
        NSEvent.addLocalMonitorForEvents(matching: .keyDown) { [weak self] event in
            if event.keyCode == 53, self?.window.editing == true {
                if self?.worldMode == true { self?.web.evaluateJavaScript("orbit.escape()") }
                else { self?.wallpaper() }
                return nil
            }
            return event
        }
        let nc = NotificationCenter.default
        nc.addObserver(self, selector: #selector(resize), name: NSApplication.didChangeScreenParametersNotification, object: nil)
        nc.addObserver(self, selector: #selector(power), name: .NSProcessInfoPowerStateDidChange, object: nil)
        for name in [NSWorkspace.screensDidSleepNotification, NSWorkspace.screensDidWakeNotification,
                     NSWorkspace.sessionDidResignActiveNotification, NSWorkspace.sessionDidBecomeActiveNotification] {
            NSWorkspace.shared.notificationCenter.addObserver(self, selector: #selector(session(_:)), name: name, object: nil)
        }
        if testing {
            DispatchQueue.main.asyncAfter(deadline: .now()+20) { exit(2) }
        }
    }

    @objc func resize() {
        if let primary = NSScreen.screens.first { window.setFrame(primary.frame, display: true) }
    }

    func wallpaper() {
        window.editing = false
        window.ignoresMouseEvents = true
        window.level = desktop
        window.orderFrontRegardless()
        edit.title = "Adjust Desktop…"
        worldMode = false
        editWorld.isEnabled = ready
        if ready {
            web.evaluateJavaScript("orbit.finish()")
            power()
            if NSApp.isActive { NSApp.deactivate() }
        }
    }

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        guard message.frameInfo.isMainFrame else { return }
        if message.name == "finish" { if worldMode { wallpaper() }; return }
        guard let body = message.body as? [String:String], let key = body["key"],
              let value = body["value"], key.range(of: "^[A-Za-z-]+$", options: .regularExpression) != nil else { return }
        do {
            try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
            try Data(value.utf8).write(to: directory.appendingPathComponent(key + ".json"), options: .atomic)
        } catch { web.evaluateJavaScript("orbit.saveError()") }
    }
    @objc func startWorld() {
        guard ready, !window.editing else { return }
        worldMode = true
        toggle()
        web.evaluateJavaScript("orbit.editWorld()")
    }
    @objc func toggle() {
        if window.editing { wallpaper(); return }
        editWorld.isEnabled = false
        window.editing = true
        window.ignoresMouseEvents = false
        window.level = .normal
        edit.title = "Finish Editing"
        NSApp.activate(ignoringOtherApps: true)
        window.makeKeyAndOrderFront(nil)
        window.makeFirstResponder(web)
        power()
    }
    func windowDidResignKey(_ notification: Notification) {
        if window.editing { wallpaper() }
    }
    func windowDidChangeOcclusionState(_ notification: Notification) { power() }
    @objc func reset() {
        if ready { web.evaluateJavaScript("orbit.reset()") }
    }
    @objc func pause(_ item: NSMenuItem) {
        manualPause.toggle()
        item.state = manualPause ? .on : .off
        power()
    }
    @objc func session(_ note: Notification) {
        switch note.name {
        case NSWorkspace.screensDidSleepNotification: asleep = true
        case NSWorkspace.screensDidWakeNotification: asleep = false
        case NSWorkspace.sessionDidResignActiveNotification: locked = true
        default: locked = false
        }
        power()
    }
    @objc func power() {
        guard ready else { return }
        let stop = asleep || locked || (!window.editing && (manualPause || !window.occlusionState.contains(.visible)))
        let speed = rotationEnabled && !window.editing && !manualPause ? [1, 3, 6][speedIndex] : 0
        web.evaluateJavaScript("orbit.power(\(stop),\(ProcessInfo.processInfo.isLowPowerModeEnabled),\(speed))")
    }
    @objc func quit() { NSApp.terminate(nil) }
    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        ready = false
        wallpaper()
        edit.isEnabled = false
        installSaves()
        webView.reload()
    }
    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        web.evaluateJavaScript("typeof orbit === 'object' && !!document.querySelector('#planet').getContext('webgl2')") { result, error in
            guard result as? Bool == true else {
                self.edit.title = "WebGL 2 unavailable"
                self.window.orderOut(nil)
                if self.testing { exit(1) }
                return
            }
            self.ready = true
            self.edit.isEnabled = true
            self.editWorld.isEnabled = true
            self.power()
            if self.testing { self.check() }
        }
    }
    var restoringTestWorld = false
    func checkSeasonReload() {
        // Exercise the real UI and the on-disk bridge using an isolated test save.
        web.evaluateJavaScript("""
        (()=>{
          const click = label => [...document.querySelectorAll('button')].find(b=>b.textContent===label).click();
          click('World');click('Choose World');click('Winter');
          click('World');click('World Options');click('Clear World');click('Confirm');
          const mode=document.querySelector('#rotation');
          mode.value='Z';mode.dispatchEvent(new Event('change'));
          orbit.flush();
        })()
        """) { _,error in
            guard error == nil else { print("Season switch failed"); exit(1) }
            DispatchQueue.main.asyncAfter(deadline: .now()+0.45) {
                let url = self.directory.appendingPathComponent("Winter.json")
                guard let data = try? Data(contentsOf: url),
                      let save = try? JSONSerialization.jsonObject(with: data) as? [String:Any],
                      save["blank"] as? Bool == true else { print("Season write failed"); exit(1) }
                self.restoringTestWorld = true
                self.wallpaper()
                self.installSaves()
                self.ready = false
                self.web.reload()
            }
        }
    }
    func check() {
        let icons = Int(CGWindowLevelForKey(.desktopIconWindow))
        precondition(window.level == desktop && desktop.rawValue < icons && window.ignoresMouseEvents && !window.canBecomeKey)
        precondition(window.frame == NSScreen.screens.first!.frame)
        print("Desktop level", desktop.rawValue, "icons", icons, "visible", window.occlusionState.contains(.visible))
        startWorld()
        precondition(worldMode && window.canBecomeKey && !window.ignoresMouseEvents && window.level == .normal)
        if !restoringTestWorld { checkSeasonReload(); return }
        DispatchQueue.main.asyncAfter(deadline: .now()+1) {
            self.web.evaluateJavaScript("""
            (()=>{const c=document.querySelector('#planet'), gl=c.getContext('webgl2');
            if(document.querySelector('#rotation').value!=='Z')return null;
            document.querySelector('#build').click();
            const tabs=document.querySelectorAll('#categories button');
            const previews=Array.from(tabs,tab=>{
                tab.click();
                return [...document.querySelectorAll('#tiles img')].filter(img=>img.src.startsWith('data:image/png') && img.src.length>500).length;
            });
            tabs[2].click();
            if([...document.querySelectorAll('#tiles button')].map(b=>b.title).join(',')!=='Reindeer,Polar bear,Penguin,Arctic fox')return null;
            orbit.escape();
            const click = label => [...document.querySelectorAll('button')].find(b=>b.textContent===label).click();
            click('World');click('Choose World');click('Summer');
            if(tabs.length!==5 || previews.some(count=>count<3))return null;
            return [c.width,c.height,gl.getError(),getComputedStyle(document.querySelector('header')).display,
                    getComputedStyle(document.querySelector('footer')).display,
                    getComputedStyle(document.querySelector('#workbench')).display]})()
            """) { value, error in
                print("Renderer", value ?? "failed")
                guard let a = value as? [Any], (a[0] as? Int ?? 0)>300, a[2] as? Int == 0,
                      a[3] as? String == "none", a[4] as? String == "none", a[5] as? String == "flex" else { exit(1) }
                self.web.evaluateJavaScript("orbit.escape()")
                DispatchQueue.main.asyncAfter(deadline: .now()+0.4) {
                    guard !self.window.editing, self.window.ignoresMouseEvents,
                          self.window.level == self.desktop else { print("Editor exit failed"); exit(1) }
                    self.web.evaluateJavaScript("document.querySelector('#workbench').hidden") { hidden, _ in
                        guard hidden as? Bool == true else { exit(1) }
                        print("Editor closed, desktop click-through restored")
                        self.checkPixelsAndPause()
                    }
                }
            }
        }
    }
    // Check the actual web surface without reading the user's screen.
    func checkPixelsAndPause() {
        let config = WKSnapshotConfiguration()
        config.snapshotWidth = 320
        web.takeSnapshot(with: config) { image, error in
            guard let data = image?.tiffRepresentation,
                  let pixels = NSBitmapImageRep(data: data),
                  let center = pixels.colorAt(x: pixels.pixelsWide/2, y: pixels.pixelsHigh/2)?.usingColorSpace(.deviceRGB),
                  center.greenComponent > 0.3 else { print("Missing planet pixels"); exit(1) }
            print("Planet center", center)
            self.toggleRotation()
            self.selectSpeed(self.speeds.items[2])
            self.web.evaluateJavaScript("""
            let gaps=[], lastTime, revision, skipped=0;
            orbit.sample=(now,version)=>{
              if(lastTime)gaps.push(now-lastTime);
              if(revision===version)skipped++;
              revision=version;lastTime=now;
            };
            orbit.orientation
            """) { start,_ in
                DispatchQueue.main.asyncAfter(deadline: .now()+1.2) {
                    self.web.evaluateJavaScript("""
                    orbit.sample=null;
                    [...orbit.orientation,gaps.length,Math.max(0,...gaps),skipped]
                    """) { end,_ in
                        print("Orientation, intervals, longest gap (ms), skipped animal updates", end ?? "missing")
                        guard let a = start as? [Double], let b = end as? [Double],
                              NSWorkspace.shared.accessibilityDisplayShouldReduceMotion || (abs(b[1]-a[1]) > 0.03 && b[4] >= 8 && b[6] == 0) else { exit(1) }
                        self.checkPause()
                    }
                }
            }
        }
    }
    func checkPause() {
        self.manualPause = true
        self.power()
        self.web.evaluateJavaScript("orbit.frames") { before, _ in
            DispatchQueue.main.asyncAfter(deadline: .now()+0.4) {
                self.web.evaluateJavaScript("orbit.frames") { after, _ in
                    guard let count = before as? Int, count > 0, after as? Int == count else { exit(1) }
                    print("Paused frame count stable at",count)
                    let view = self.directory.appendingPathComponent("view-Summer.json")
                    guard FileManager.default.fileExists(atPath: view.path) else { exit(1) }
                    try? FileManager.default.removeItem(at: self.directory)
                    exit(0)
                }
            }
        }
    }

}

let app = NSApplication.shared
let delegate = Host()
app.delegate = delegate
app.run()
