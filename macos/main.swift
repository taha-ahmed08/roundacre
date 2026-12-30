import AppKit
import WebKit

final class OrbitWindow: NSWindow {
    var editing = false
    override var canBecomeKey: Bool { editing }
    override var canBecomeMain: Bool { editing }
}

final class Host: NSObject, NSApplicationDelegate, NSWindowDelegate, WKNavigationDelegate, WKScriptMessageHandler, WKUIDelegate {
    let window = OrbitWindow(contentRect: .zero, styleMask: .borderless, backing: .buffered, defer: false)
    let web = WKWebView()
    let status = NSStatusBar.system.statusItem(withLength: NSStatusItem.squareLength)
    let editWorld = NSMenuItem(title: "Edit World", action: #selector(startWorld), keyEquivalent: "")
    var worldMode = false
    let desktop = NSWindow.Level(rawValue: Int(CGWindowLevelForKey(.desktopWindow)) + 1)
    var ready = false
    var asleep = false
    var locked = false
    var panelOpen = false
    let profiling = CommandLine.arguments.contains("--profile")
    let testing = CommandLine.arguments.contains("--check") || CommandLine.arguments.contains("--profile")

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
        if !testing && saved["settings"] == nil {
            let defaults = UserDefaults.standard
            let speed = ["Slow","Normal","Fast"][min(2,max(0,defaults.integer(forKey: "rotationSpeed")))]
            saved["settings"] = "{\"auto\":\(defaults.bool(forKey: "autoRotate")),\"speed\":\"\(speed)\"}"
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

    func webView(_ webView: WKWebView, runOpenPanelWith parameters: WKOpenPanelParameters,
                 initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping ([URL]?) -> Void) {
        guard worldMode && frame.isMainFrame else { completionHandler(nil); return }
        let panel = NSOpenPanel()
        panelOpen = true
        panel.beginSheetModal(for: window) { result in
            self.panelOpen = false
            completionHandler(result == .OK ? panel.urls : nil)
        }
    }
    func exportWorld(_ data: String) {
        let panel = NSSavePanel()
        panel.nameFieldStringValue = "Little Orbit.json"
        panelOpen = true
        panel.beginSheetModal(for: window) { result in
            self.panelOpen = false
            guard result == .OK, let url = panel.url else { return }
            do { try Data(data.utf8).write(to: url, options: .atomic) }
            catch { self.web.evaluateJavaScript("orbit.saveError()") }
        }
    }
    func desktopImage() {
        var jpeg: Data?
        if let screen = NSScreen.screens.first, let url = NSWorkspace.shared.desktopImageURL(for: screen),
           let image = NSImage(contentsOf: url), let tiff = image.tiffRepresentation,
           let pixels = NSBitmapImageRep(data: tiff) {
            jpeg = pixels.representation(using: .jpeg, properties: [.compressionFactor: 0.9])
        }
        web.evaluateJavaScript("orbit.desktopImage('\(jpeg?.base64EncodedString() ?? "")')")
    }

    func applicationDidFinishLaunching(_ notification: Notification) {
        status.button?.image = NSImage(systemSymbolName: "globe.americas.fill", accessibilityDescription: "Little Orbit")
        status.button?.toolTip = "Little Orbit"
        let menu = NSMenu()
        menu.autoenablesItems = false
        menu.addItem(editWorld)
        editWorld.isEnabled = false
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
        web.uiDelegate = self
        for name in ["exportWorld","desktopImage"] { web.configuration.userContentController.add(self, name: name) }
        web.configuration.userContentController.add(self, name: "finish")
        web.configuration.userContentController.add(self, name: "save")
        installSaves()
        web.underPageBackgroundColor = .black
        resize()
        wallpaper()
        let url = Bundle.main.url(forResource: "wallpaper", withExtension: "html")!
        web.loadFileURL(url, allowingReadAccessTo: url)
        NSEvent.addLocalMonitorForEvents(matching: .keyDown) { [weak self] event in
            if event.keyCode == 53, self?.window.editing == true, self?.panelOpen == false {
                if self?.worldMode == true { self?.web.evaluateJavaScript("orbit.escape()") }
                else { self?.wallpaper() }
                return nil
            }
            return event
        }
        let nc = NotificationCenter.default
        nc.addObserver(self, selector: #selector(resize), name: NSApplication.didChangeScreenParametersNotification, object: nil)
        nc.addObserver(self, selector: #selector(power), name: .NSProcessInfoPowerStateDidChange, object: nil)
        NSWorkspace.shared.notificationCenter.addObserver(self, selector: #selector(resize),
            name: NSWorkspace.activeSpaceDidChangeNotification, object: nil)
        for name in [NSWorkspace.screensDidSleepNotification, NSWorkspace.screensDidWakeNotification,
                     NSWorkspace.sessionDidResignActiveNotification, NSWorkspace.sessionDidBecomeActiveNotification] {
            NSWorkspace.shared.notificationCenter.addObserver(self, selector: #selector(session(_:)), name: name, object: nil)
        }
        if testing {
            DispatchQueue.main.asyncAfter(deadline: .now()+45) { exit(2) }
        }
    }

    @objc func resize() {
        if let primary = NSScreen.screens.first, primary.frame != window.frame {
            window.setFrame(primary.frame, display: true)
        }
        power()
    }

    func wallpaper() {
        window.editing = false
        window.ignoresMouseEvents = true
        window.level = desktop
        window.orderFrontRegardless()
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
        if message.name == "desktopImage" { desktopImage(); return }
        if message.name == "exportWorld", worldMode, let data = message.body as? String { exportWorld(data); return }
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
        NSApp.activate(ignoringOtherApps: true)
        window.makeKeyAndOrderFront(nil)
        window.makeFirstResponder(web)
        power()
    }
    func windowDidResignKey(_ notification: Notification) {
        if window.editing && !panelOpen { wallpaper() }
    }
    func windowDidChangeOcclusionState(_ notification: Notification) { power() }
    @objc func session(_ note: Notification) {
        switch note.name {
        case NSWorkspace.screensDidSleepNotification: asleep = true
        case NSWorkspace.screensDidWakeNotification: asleep = false
        case NSWorkspace.sessionDidResignActiveNotification: locked = true
        default: locked = false
        }
        power()
    }
    var lastPower: (Bool, Bool)?
    @objc func power() {
        guard ready else { return }
        let stop = asleep || locked || !window.isVisible || !window.isOnActiveSpace || !window.occlusionState.contains(.visible)
        let eco = ProcessInfo.processInfo.isLowPowerModeEnabled
        if let previous = lastPower, previous == (stop, eco) { return }
        lastPower = (stop, eco)
        web.evaluateJavaScript("orbit.power(\(stop),\(eco))")
    }
    @objc func quit() { NSApp.terminate(nil) }
    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        ready = false
        wallpaper()
        installSaves()
        webView.reload()
    }
    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        web.evaluateJavaScript("typeof orbit === 'object' && !!document.querySelector('#planet').getContext('webgl2')") { result, error in
            guard result as? Bool == true else {
                self.window.orderOut(nil)
                if self.testing { exit(1) }
                return
            }
            self.lastPower = nil
            self.ready = true
            self.editWorld.isEnabled = true
            self.power()
            if self.profiling { self.profile() } else if self.testing { self.check() }
        }
    }
    func profile(_ step: Int = 0) {
        let names = ["Wallpaper", "Editor", "Eco"]
        if step == names.count {
            try? FileManager.default.removeItem(at: directory)
            exit(0)
        }
        if step == 1 { startWorld() }
        if step == 2 { wallpaper(); web.evaluateJavaScript("orbit.power(false,true)") }
        DispatchQueue.main.asyncAfter(deadline: .now()+1.5) {
            self.web.evaluateJavaScript("""
            window.gaps=[];window.prev=0;
            orbit.sample=t=>{if(window.prev)gaps.push(t-window.prev);window.prev=t};
            !!document.querySelector('#planet').getContext('webgl2').getExtension('EXT_disjoint_timer_query_webgl2')
            """) { timer,_ in
                print("BEGIN",names[step],"GPU timer",timer ?? "unknown");fflush(stdout)
                DispatchQueue.main.asyncAfter(deadline: .now()+5) {
                    self.web.evaluateJavaScript("""
                    orbit.sample=null;gaps.sort((a,b)=>a-b);
                    JSON.stringify({frames:gaps.length+1,p95:gaps[Math.floor(.95*gaps.length)],max:Math.max(...gaps)})
                    """) { stats,_ in
                        print("END",stats ?? "failed");fflush(stdout)
                        DispatchQueue.main.asyncAfter(deadline: .now()+0.25) { self.profile(step+1) }
                    }
                }
            }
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
          document.querySelector('#settings').click();
          const set = (id,value)=>{const e=document.getElementById(id);e.value=value;e.dispatchEvent(new Event('input'))};
          set('lighting','Night');set('weather','Rain');set('background','Gradient');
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
                // Isolated fixtures should never prevent a healthy season loading.
                try? Data("{".utf8).write(to: self.directory.appendingPathComponent("Summer.json"))
                try? Data("{}".utf8).write(to: self.directory.appendingPathComponent("view-Summer.json"))
                self.installSaves()
                self.ready = false
                self.web.reload()
            }
        }
    }
    func check() {
        precondition(status.menu?.items.map{$0.title} == ["Edit World","Quit Little Orbit"])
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
            document.querySelector('#settings').click();
            if(document.querySelectorAll('#prefs details').length!==7 ||
               document.querySelector('#rotation').closest('details').querySelector('summary').textContent!=='Rotation' ||
               document.querySelector('#space').children.length!==0 ||
               document.querySelector('#lighting').value!=='Night' ||
               document.querySelector('#particles').children.length===0 ||
               document.querySelector('#background').value!=='Gradient')return null;
            document.querySelector('#defaults').click();
            const has = selector=>!!document.querySelector('#space '+selector);
            if(!has('.meteor')||!has('.glint')||has('.satellite')||has('.nebula'))return null;
            for(const id of ['planets','nebula','shooting','twinkle'])document.getElementById(id).click();
            if(has('.meteor')||has('.glint')||!has('.satellite')||!has('.nebula'))return null;
            document.querySelector('#defaults').click();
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
            if(document.querySelector('#save-error').hidden||document.querySelector('#rotation').value!=='Orbit')return null;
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

            self.web.evaluateJavaScript("""
            document.querySelector('#auto').click();
            const speed=document.querySelector('#speed');
            speed.value='Fast';speed.dispatchEvent(new Event('input'));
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
        self.web.evaluateJavaScript("document.querySelector('#pause').click()")
        DispatchQueue.main.asyncAfter(deadline: .now()+0.25) { self.verifyPaused() }
    }
    // Exercise the same handlers as system notifications without changing
    // the user's power state, display configuration or active Space.
    func checkLifecycle(_ step: Int = 0) {
        if step == 3 {
            print("Sleep, inactive session and hidden window recovery passed")
            try? FileManager.default.removeItem(at: directory)
            exit(0)
        }
        if step == 0 {
            web.evaluateJavaScript("document.querySelector('#pause').click()")
            let primary = NSScreen.screens.first!
            print("Screens",NSScreen.screens.count,"primary",primary.frame)
            precondition(window.collectionBehavior.contains([.canJoinAllSpaces,.stationary]))
            window.setFrame(primary.frame.insetBy(dx: 60, dy: 40), display: true)
            resize()
            precondition(window.frame == primary.frame && window.screen == primary)
        }
        if step == 2 { window.orderOut(nil); power() }
        else { session(Notification(name: step == 0 ? NSWorkspace.screensDidSleepNotification : NSWorkspace.sessionDidResignActiveNotification)) }
        web.evaluateJavaScript("orbit.frames") { start,_ in
            DispatchQueue.main.asyncAfter(deadline: .now()+0.45) {
                self.web.evaluateJavaScript("orbit.frames") { stopped,_ in
                    guard let n = start as? Int, stopped as? Int == n else { print("Unexpected render",step);exit(1) }
                    if step == 2 { self.window.orderFrontRegardless(); self.power() }
                    else { self.session(Notification(name: step == 0 ? NSWorkspace.screensDidWakeNotification : NSWorkspace.sessionDidBecomeActiveNotification)) }
                    DispatchQueue.main.asyncAfter(deadline: .now()+0.55) {
                        self.web.evaluateJavaScript("orbit.frames") { resumed,_ in
                            guard (resumed as? Int ?? 0) > n, self.window.ignoresMouseEvents else { print("Resume failed",step);exit(1) }
                            self.checkLifecycle(step+1)
                        }
                    }
                }
            }
        }
    }
    func verifyPaused() {
        self.web.evaluateJavaScript("orbit.frames") { before, _ in
            DispatchQueue.main.asyncAfter(deadline: .now()+0.4) {
                self.web.evaluateJavaScript("orbit.frames") { after, _ in
                    guard let count = before as? Int, count > 0, after as? Int == count else { exit(1) }
                    print("Paused frame count stable at",count)
                    let view = self.directory.appendingPathComponent("view-Summer.json")
                    guard FileManager.default.fileExists(atPath: view.path) else { exit(1) }
                    self.checkLifecycle()
                }
            }
        }
    }

}

let app = NSApplication.shared
let delegate = Host()
app.delegate = delegate
app.run()
