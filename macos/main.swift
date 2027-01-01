import AppKit
import IOKit.ps
import ServiceManagement
import WebKit

final class OrbitWindow: NSWindow {
    var editing = false
    var powerState: (Bool,Bool,Bool,Int)?
    override var canBecomeKey: Bool { editing }
    override var canBecomeMain: Bool { editing }
}

final class Host: NSObject, NSApplicationDelegate, NSWindowDelegate, WKNavigationDelegate, WKScriptMessageHandler, WKScriptMessageHandlerWithReply, WKUIDelegate {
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
    var display = "primary"
    var mirrors: [String:OrbitWindow] = [:]
    var pendingRecords: [String:[String:String]] = [:]
    func identifier(_ screen: NSScreen) -> String {
        let n = (screen.deviceDescription[NSDeviceDescriptionKey("NSScreenNumber")] as! NSNumber).uint32Value
        if let uuid = CGDisplayCreateUUIDFromDisplayID(n)?.takeRetainedValue() {
            return CFUUIDCreateString(nil,uuid) as String
        }
        return String(n)
    }
    var targetScreen: NSScreen? {
        NSScreen.screens.first(where: {identifier($0)==display}) ?? NSScreen.screens.first
    }
    var screenJSON: String {
        let list = NSScreen.screens.enumerated().map { ["id":identifier($1),"name":"\($0+1) · \($1.localizedName)"] }
        return String(decoding:try! JSONSerialization.data(withJSONObject:list),as:UTF8.self)
    }
    func layoutScreens() {
        guard let primary = targetScreen else { return }
        let id = identifier(primary)
        var others = NSScreen.screens.filter { display == "all" && identifier($0) != id }
        if profiling && display == "all" && others.isEmpty { others = [primary] }
        for (key,w) in mirrors where !others.contains(where:{identifier($0)==key}) {
            mirrors[key] = nil
            pendingRecords[key] = nil
            if let v = w.contentView as? WKWebView {
                v.navigationDelegate = nil
                v.configuration.userContentController.removeAllScriptMessageHandlers()
                v.stopLoading()
            }
            w.delegate = nil
            w.close()
        }
        if window.frame != primary.frame { window.setFrame(primary.frame, display:true) }
        if ready { web.evaluateJavaScript("orbit.screens(\(screenJSON),'\(id)')") }
        for screen in others {
            let key = identifier(screen)
            if let w = mirrors[key] {
                if w.frame != screen.frame { w.setFrame(screen.frame, display:true) }
                continue
            }
            let w = OrbitWindow(contentRect:screen.frame,styleMask:.borderless,backing:.buffered,defer:false)
            let v = WKWebView()
            mirrors[key] = w
            if profiling && key == id { w.setFrameOrigin(NSPoint(x:primary.frame.midX,y:primary.frame.minY)) }
            pendingRecords[key] = [:]
            w.isReleasedWhenClosed = false
            w.collectionBehavior = window.collectionBehavior
            w.ignoresMouseEvents = true
            w.hasShadow = false
            w.level = desktop
            w.contentView = v
            w.delegate = self
            v.navigationDelegate = self
            v.configuration.userContentController.add(self,name:"desktopImage")
            v.configuration.userContentController.addScriptMessageHandler(self, contentWorld: .page, name: "worldRead")
            installSaves(v,key)
            w.orderFrontRegardless()
            let url = Bundle.main.url(forResource:"wallpaper",withExtension:"html")!
            v.loadFileURL(url,allowingReadAccessTo:url)
        }
        power()
    }
    func send(_ v:WKWebView,_ key:String,_ value:String){
        v.callAsyncJavaScript("orbit.receive(key,value)",arguments:["key":key,"value":value],in:nil,in:.page,completionHandler:nil)
    }
    func installSaves(_ view:WKWebView? = nil,_ mirror:String? = nil) {
        let files = FileManager.default
        var saved = [String:String]()
        let urls = (try? files.contentsOfDirectory(at: directory, includingPropertiesForKeys: nil)) ?? []
        for url in urls where url.pathExtension == "json" {
            let key = url.deletingPathExtension().lastPathComponent
            if mirror != nil && key.hasPrefix("thumb-") { continue }
            if worldID(key) || (key.hasSuffix("-backup") && worldID(String(key.dropLast(7)))) { continue }
            saved[key] = try? String(contentsOf: url, encoding: .utf8)
        }
        if !testing && saved["settings"] == nil {
            let defaults = UserDefaults.standard
            let speed = ["Slow","Normal","Fast"][min(2,max(0,defaults.integer(forKey: "rotationSpeed")))]
            saved["settings"] = "{\"auto\":\(defaults.bool(forKey: "autoRotate")),\"speed\":\"\(speed)\"}"
        }
        let json = (try? JSONSerialization.data(withJSONObject: saved)) ?? Data("{}".utf8)
        if mirror == nil, let record = saved["display"], let choice = try? JSONDecoder().decode(String.self,from:Data(record.utf8)) { display = choice }
        let id = mirror ?? targetScreen.map(identifier) ?? ""
        let script = "window.replica=\(mirror != nil);window.orbitScreens=\(screenJSON);window.orbitScreen='\(id)';window.orbitFiles = " + String(decoding: json, as: UTF8.self)
        let controller = (view ?? web).configuration.userContentController
        controller.removeAllUserScripts()
        controller.addUserScript(WKUserScript(source: script, injectionTime: .atDocumentStart, forMainFrameOnly: true))
    }
    func applicationShouldTerminate(_ sender: NSApplication) -> NSApplication.TerminateReply {
        guard ready else { return .terminateNow }
        web.callAsyncJavaScript("return await orbit.flush()", arguments: [:], in: nil, in: .page) { result in
            let ok = (try? result.get() as? Bool) == true
            if !ok && !self.worldMode { self.startWorld() }
            sender.reply(toApplicationShouldTerminate: ok)
        }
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
        panel.nameFieldStringValue = "RoundAcre.json"
        panelOpen = true
        panel.beginSheetModal(for: window) { result in
            self.panelOpen = false
            guard result == .OK, let url = panel.url else { return }
            do { try Data(data.utf8).write(to: url, options: .atomic) }
            catch { self.web.evaluateJavaScript("orbit.saveError()") }
        }
    }
    func desktopImage(_ view:WKWebView) {
        var jpeg: Data?
        if let screen = view.window?.screen ?? targetScreen, let url = NSWorkspace.shared.desktopImageURL(for: screen),
           let image = NSImage(contentsOf: url), let tiff = image.tiffRepresentation,
           let pixels = NSBitmapImageRep(data: tiff) {
            jpeg = pixels.representation(using: .jpeg, properties: [.compressionFactor: 0.9])
        }
        view.evaluateJavaScript("orbit.desktopImage('\(jpeg?.base64EncodedString() ?? "")')")
    }

    func applicationDidFinishLaunching(_ notification: Notification) {
        status.button?.image = NSImage(systemSymbolName: "globe.americas.fill", accessibilityDescription: "RoundAcre")
        status.button?.toolTip = "RoundAcre"
        let menu = NSMenu()
        menu.autoenablesItems = false
        menu.addItem(editWorld)
        editWorld.isEnabled = false
        menu.addItem(withTitle: "Quit RoundAcre", action: #selector(quit), keyEquivalent: "q")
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
        for name in ["exportWorld","desktopImage","login"] { web.configuration.userContentController.add(self, name: name) }
        web.configuration.userContentController.add(self, name: "finish")
        web.configuration.userContentController.add(self, name: "save")
        web.configuration.userContentController.addScriptMessageHandler(self, contentWorld: .page, name: "worldSave")
        web.configuration.userContentController.addScriptMessageHandler(self, contentWorld: .page, name: "worldRead")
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
        nc.addObserver(self, selector: #selector(power), name: ProcessInfo.thermalStateDidChangeNotification, object: nil)
        if let source = IOPSNotificationCreateRunLoopSource({ _ in
            (NSApp.delegate as? Host)?.power()
        }, nil)?.takeRetainedValue() {
            CFRunLoopAddSource(CFRunLoopGetMain(), source, .commonModes)
        }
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
        layoutScreens()
    }

    private let hintKey = "didShowReopenHint"
    private lazy var hintDefaults = testing ? UserDefaults(suiteName:"RoundAcre.hint."+UUID().uuidString)! : UserDefaults.standard

    func wallpaper() {
        let showHint = ready && worldMode && !profiling && !hintDefaults.bool(forKey:hintKey)
        window.editing = false
        window.ignoresMouseEvents = true
        window.level = desktop
        window.orderFrontRegardless()
        worldMode = false
        editWorld.isEnabled = ready
        if ready {
            web.evaluateJavaScript("orbit.finish(\(showHint))") { result, _ in
                if showHint && result as? Bool == true {
                    self.hintDefaults.set(true,forKey:self.hintKey)
                }
            }
            power()
            if NSApp.isActive { NSApp.deactivate() }
        }
    }

    // Use the system registration as the source of truth, including changes
    // made outside the app in System Settings.
    func login(_ enabled: Bool?) {
        let service = SMAppService.mainApp
        var failed = false
        if let enabled, !testing {
            do {
                if enabled { try service.register() }
                else if service.status != .notRegistered { try service.unregister() }
            } catch { failed = true }
        }
        let approval = service.status == .requiresApproval
        let active = service.status == .enabled || approval
        let hint = failed ? "Could not update Login Items" : (approval ? "Approve in System Settings → Login Items" : "")
        web.evaluateJavaScript("orbit.login(\(active),'\(hint)')")
    }

    private var rejectedTestNavigation = false
    private let page = Bundle.main.url(forResource:"wallpaper",withExtension:"html")!
    private let seasons = ["Spring","Summer","Autumn","Winter"]
    func webView(_ view: WKWebView, decidePolicyFor action: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        let allowed = action.targetFrame?.isMainFrame == true && action.request.url == page
        if testing && !allowed && action.request.url?.lastPathComponent == "blocked.html" {
            rejectedTestNavigation = true
        }
        decisionHandler(allowed ? .allow : .cancel)
    }
    private func worldID(_ key:String)->Bool {
        seasons.contains(key) || key.range(of:"^(Spring|Summer|Autumn|Winter)-[0-9a-f]{32}\\z",options:.regularExpression) != nil
    }
    func authorized(_ message: WKScriptMessage) -> Bool {
        message.frameInfo.isMainFrame && message.frameInfo.request.url == page
    }
    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage,
                               replyHandler: @escaping (Any?,String?) -> Void) {
        guard authorized(message) else { replyHandler(nil,"Unauthorized");return }
        if message.name == "worldRead", let id = message.body as? String, worldID(id) {
            var records = [String:String]()
            do {
                for key in [id,id+"-backup"] {
                    let url = directory.appendingPathComponent(key+".json")
                    if FileManager.default.fileExists(atPath:url.path) {
                        records[key] = try String(contentsOf:url,encoding:.utf8)
                    }
                }
                replyHandler(records,nil)
            } catch { replyHandler(nil,"Could not read world") }
            return
        }
        guard message.webView === web, message.name == "worldSave",
              let body = message.body as? [String:Any], let key = body["key"] as? String,
              worldID(key) || key == "gallery" else {
            replyHandler(nil,"Invalid world request"); return
        }
        do {
            let files = FileManager.default
            try files.createDirectory(at:directory,withIntermediateDirectories:true)
            if body["remove"] as? Bool == true, worldID(key) {
                let data = try Data(contentsOf:directory.appendingPathComponent("gallery.json"))
                guard let index = try JSONSerialization.jsonObject(with:data) as? [String:Any],
                      let entries = index["entries"] as? [[String:Any]],
                      !entries.contains(where: { $0["id"] as? String == key }) else {
                    replyHandler(nil,"World still in gallery");return
                }
                for file in [key,key+"-backup","view-"+key,"thumb-"+key] {
                    let url = directory.appendingPathComponent(file+".json")
                    if files.fileExists(atPath:url.path){try files.removeItem(at:url)}
                }
                replyHandler(true,nil);return
            }
            guard let value = body["value"] as? String else { replyHandler(nil,"Missing record");return }
            // The renderer provides the last successfully restored or acknowledged
            // record. Never promote a damaged primary over its good backup.
            if let previous = body["previous"] as? String {
                try Data(previous.utf8).write(to: directory.appendingPathComponent(key+"-backup.json"), options:.atomic)
            }
            try Data(value.utf8).write(to: directory.appendingPathComponent(key+".json"), options:.atomic)
            broadcast(key,value)
            replyHandler(true,nil)
        } catch { replyHandler(nil,"Could not write world") }
    }
    func broadcast(_ key:String,_ value:String) {
        for (id,w) in mirrors {
            if pendingRecords[id] != nil { pendingRecords[id]?[key] = value }
            else if let v = w.contentView as? WKWebView { send(v,key,value) }
        }
    }
    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        guard authorized(message) else { return }
        if message.name == "desktopImage" { desktopImage(message.webView ?? web); return }
        guard message.webView === web else { return }
        if message.name == "login", worldMode {
            login(message.body as? Bool)
            return
        }
        if message.name == "exportWorld", worldMode, let data = message.body as? String { exportWorld(data); return }
        if message.name == "finish" { if worldMode { wallpaper() }; return }
        guard let body = message.body as? [String:String], let key = body["key"],
              let value = body["value"], ["settings","display","active","image","catalogue","layouts"].contains(key) || (key.hasPrefix("view-") && worldID(String(key.dropFirst(5)))) || (key.hasPrefix("thumb-") && worldID(String(key.dropFirst(6)))) else { return }
        do {
            try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
            try Data(value.utf8).write(to: directory.appendingPathComponent(key + ".json"), options: .atomic)
            if key == "display", let choice = try? JSONDecoder().decode(String.self,from:Data(value.utf8)) {
                display = choice
                layoutScreens()
            } else if !key.hasPrefix("thumb-") {
                broadcast(key,value)
            }
        } catch { web.evaluateJavaScript("orbit.saveError()") }
    }
    private var reopenPending = false
    private var checkedLaunch = false

    func applicationShouldHandleReopen(_ sender: NSApplication, hasVisibleWindows flag: Bool) -> Bool {
        // Desktop windows count as visible even when there is no editor.
        if !ready { reopenPending = true }
        else if !window.editing { startWorld() }
        else if !panelOpen { window.makeKeyAndOrderFront(nil) }
        return false
    }

    private func handleLaunch(_ defaults: UserDefaults) {
        let key = "didLaunchRoundAcre"
        if !checkedLaunch {
            checkedLaunch = true
            if !defaults.bool(forKey:key) {
                // Existing installations should stay quiet on login after an upgrade.
                let records = try? FileManager.default.contentsOfDirectory(atPath:directory.path)
                if records?.contains(where:{ $0.hasSuffix(".json") }) != true {
                    reopenPending = true
                }
                defaults.set(true,forKey:key)
            }
        }
        if reopenPending {
            reopenPending = false
            startWorld()
        }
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
    var lastPower: (Bool,Bool,Bool,Int)?
    @objc func power() {
        guard ready else { return }
        let stop = !profiling && (asleep || locked || !window.isVisible || !window.isOnActiveSpace || !window.occlusionState.contains(.visible))
        let eco = ProcessInfo.processInfo.isLowPowerModeEnabled
        let info = IOPSCopyPowerSourcesInfo().takeRetainedValue()
        let battery = IOPSGetProvidingPowerSourceType(info).takeUnretainedValue() as String == kIOPSBatteryPowerValue
        let pressure = ProcessInfo.processInfo.thermalState.rawValue
        for (id,w) in mirrors where pendingRecords[id] == nil {
            let suspended = !profiling && (asleep || locked || !w.isOnActiveSpace || !w.occlusionState.contains(.visible))
            if let state = w.powerState, state == (suspended,eco,battery,pressure) { continue }
            w.powerState = (suspended,eco,battery,pressure)
            (w.contentView as? WKWebView)?.evaluateJavaScript("orbit.power(\(suspended),\(eco),\(battery),\(pressure))")
        }
        if let previous = lastPower, previous == (stop,eco,battery,pressure) { return }
        lastPower = (stop,eco,battery,pressure)
        web.evaluateJavaScript("orbit.power(\(stop),\(eco),\(battery),\(pressure))")
    }
    @objc func quit() { NSApp.terminate(nil) }
    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        if webView !== web {
            guard let id = mirrors.first(where:{$0.value.contentView === webView})?.key else { return }
            pendingRecords[id] = [:]
            installSaves(webView,id)
            webView.reload()
            return
        }
        ready = false
        wallpaper()
        installSaves()
        webView.reload()
    }
    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        webView.callAsyncJavaScript("await window.orbitReady; return typeof orbit === 'object' && !!document.querySelector('#planet').getContext('webgl2')",arguments:[:],in:nil,in:.page) { result in
            guard (try? result.get() as? Bool) == true else {
                if self.testing { print("Startup failed",result);exit(1) }
                return
            }
            self.rendererReady(webView)
        }
    }
    func rendererReady(_ webView:WKWebView) {
        if webView !== web {
            guard let id = mirrors.first(where:{$0.value.contentView === webView})?.key else { return }
            mirrors[id]?.powerState = nil
            let updates = pendingRecords.removeValue(forKey:id) ?? [:]
            for (key,value) in updates { send(webView,key,value) }
            power()
            return
        }
        lastPower = nil
        ready = true
        editWorld.isEnabled = true
        power()
        if profiling { profile() }
        else if testing { check() }
        else { handleLaunch(.standard) }
    }
    func profile(_ step: Int = 0) {
        let names = ["Wallpaper", "Editor", "Eco", NSScreen.screens.count > 1 ? "AllDisplays" : "SimulatedMirror"]
        if step == names.count {
            try? FileManager.default.removeItem(at: directory)
            exit(0)
        }
        if step == 1 { startWorld() }
        if step == 2 { wallpaper(); web.evaluateJavaScript("orbit.power(false,true)") }
        // One connected screen uses a partially offset second window so both WebViews stay visible.
        if step == 3 {
            web.evaluateJavaScript("orbit.power(false,false)")
            display = "all"
            layoutScreens()
        }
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
        web.callAsyncJavaScript("""
          const click = label => [...document.querySelectorAll('button')].find(b=>b.textContent===label).click();
          const $=selector=>document.querySelector(selector);
          async function change(action,name){
            click('World');
            $('#gallery-actions [data-action='+action+']').click();
            const dialog=$('#gallery-dialog');
            const done=new Promise(resolve=>dialog.addEventListener('close',()=>resolve(),{once:true}));
            if(name)$('#world-name').value=name;
            $('#gallery-ok').click();
            await done;
            return await orbit.settled();
          }
          if(!await change('duplicate','Gallery check'))return false;
          if(!await change('delete'))return false;
          click('World');
          if($('#world-list').children.length!==1||!$('#world-list img').src.startsWith('data:image/'))return false;
          click('Winter');
          return await orbit.settled()
        """,arguments:[:],in:nil,in:.page) { result in
            guard (try? result.get() as? Bool) == true else { print("Gallery or Winter failed",result);exit(1) }
            let names = try! FileManager.default.contentsOfDirectory(atPath:self.directory.path)
            precondition(!names.contains(where:{$0.contains("Summer-")}))
            print("Gallery duplicate, delete and seasonal switch passed")
            self.forceSaveFailure()
        }
    }
    func forceSaveFailure() {
        // A directory at the destination forces an actual atomic write failure.
        let url = directory.appendingPathComponent("Winter.json")
        try! FileManager.default.createDirectory(at:url,withIntermediateDirectories:true)
        web.evaluateJavaScript("""
        (()=>{
          const click = label => [...document.querySelectorAll('button')].find(b=>b.textContent===label).click();
          click('World');click('Clear World');click('Confirm');
          const mode=document.querySelector('#rotation');
          mode.value='Z';mode.dispatchEvent(new Event('change'));
          document.querySelector('#settings').click();
          const set = (id,value)=>{const e=document.getElementById(id);e.value=value;e.dispatchEvent(new Event('input'))};
          set('quality','Battery Saver');set('lighting','Night');set('weather','Rain');set('background','Gradient');
          orbit.flush();
        })()
        """) { _,error in
            guard error == nil else { print("Season switch failed"); exit(1) }
            DispatchQueue.main.asyncAfter(deadline: .now()+0.45) {
                self.web.callAsyncJavaScript("return !(await orbit.flush()) && !document.querySelector('#save-error').hidden",
                                             arguments:[:],in:nil,in:.page) { result in
                    guard (try? result.get() as? Bool) == true else { print("Write failure missed"); exit(1) }
                    try! FileManager.default.removeItem(at:url)
                    self.checkRetry(url)
                }
            }
        }
    }
    func checkRetry(_ url:URL) {
        web.callAsyncJavaScript("""
            if(!await orbit.flush() || !JSON.parse((await webkit.messageHandlers.worldRead.postMessage('Winter')).Winter).blank)return false;
            document.querySelector('#undo').click();
            return await orbit.flush() && !JSON.parse((await webkit.messageHandlers.worldRead.postMessage('Winter')).Winter).blank;
            """, arguments:[:],in:nil,in:.page) { result in
            let backup = self.directory.appendingPathComponent("Winter-backup.json")
            guard (try? result.get() as? Bool) == true,
                  let data = try? Data(contentsOf:backup),
                  let save = try? JSONSerialization.jsonObject(with:data) as? [String:Any],
                  save["blank"] as? Bool == true else { print("Retry or backup failed",result); exit(1) }
            self.restoringTestWorld = true
            self.wallpaper()
            try! Data("{".utf8).write(to:url)
            try! Data("{".utf8).write(to:self.directory.appendingPathComponent("Summer.json"))
            try! Data("{}".utf8).write(to:self.directory.appendingPathComponent("view-Summer.json"))
            self.installSaves()
            self.ready = false
            self.web.reload()
        }
    }
    func check() {
        precondition(status.menu?.items.map{$0.title} == ["Edit World","Quit RoundAcre"])
        let icons = Int(CGWindowLevelForKey(.desktopIconWindow))
        precondition(window.level == desktop && desktop.rawValue < icons && window.ignoresMouseEvents && !window.canBecomeKey)
        precondition(window.frame == NSScreen.screens.first!.frame)
        print("Desktop level", desktop.rawValue, "icons", icons, "visible", window.occlusionState.contains(.visible))
        let suite = "RoundAcre.check." + UUID().uuidString
        let defaults = UserDefaults(suiteName:suite)!
        defer { defaults.removePersistentDomain(forName:suite) }
        checkedLaunch = false
        handleLaunch(defaults)
        if restoringTestWorld {
            precondition(!window.editing) // Existing data without a launch marker.
            _ = applicationShouldHandleReopen(NSApp,hasVisibleWindows:true)
            _ = applicationShouldHandleReopen(NSApp,hasVisibleWindows:true)
            print("Upgrade and repeated reopen passed")
        } else {
            precondition(window.editing)
            wallpaper()
            web.evaluateJavaScript("!document.querySelector('#reopen-hint').hidden") { result,_ in
                precondition(result as? Bool == true)
            }
            checkedLaunch = false
            handleLaunch(defaults)
            precondition(!window.editing && window.ignoresMouseEvents)
            _ = applicationShouldHandleReopen(NSApp,hasVisibleWindows:true)
            print("First launch, subsequent launch and reopen passed")
        }
        precondition(worldMode && window.canBecomeKey && !window.ignoresMouseEvents && window.level == .normal)
        if !restoringTestWorld { checkSeasonReload(); return }
        DispatchQueue.main.asyncAfter(deadline: .now()+1) {
            let winter = self.directory.appendingPathComponent("Winter.json")
            guard let data = try? Data(contentsOf:winter),
                  let save = try? JSONSerialization.jsonObject(with:data) as? [String:Any],
                  save["blank"] as? Bool == true else { print("Recovery failed"); exit(1) }
            print("Write failure, retry, backup rotation and automatic recovery passed")
            self.web.callAsyncJavaScript("""
            return await (async()=>{const c=document.querySelector('#planet'), gl=c.getContext('webgl2');
            if(document.querySelector('#rotation').value!=='Z')return null;
            document.querySelector('#settings').click();
            if(document.querySelectorAll('#prefs details').length!==9 ||
               document.querySelector('#quality').value!=='Battery Saver' ||
               document.querySelector('#rotation').closest('details').querySelector('summary').textContent!=='Rotation' ||
               document.querySelector('#space').children.length!==0 ||
               document.querySelector('#lighting').value!=='Night' ||
               [...document.querySelector('#lighting').options].map(o=>o.value).join(',')!=='Automatic,Sunrise,Daytime,Sunset,Night' ||
               document.querySelector('#calendar').checked ||
               !document.querySelector('#villagers').checked || !document.querySelector('#boats').checked ||
               document.querySelector('#fireflies').checked || document.querySelector('#butterflies').checked ||
               !orbit.weather ||
               document.querySelector('#background').value!=='Gradient')return null;
            document.querySelector('#defaults').click();
            if(document.querySelector('#quality').value!=='Automatic')return null;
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
            if([...document.querySelectorAll('#tiles .asset')].map(b=>b.title).join(',')!=='Rabbit,Butterfly,Chick,Bee,Cow,Sheep,Duck,Horse,Fox,Squirrel,Hedgehog,Owl,Reindeer,Polar bear,Penguin,Arctic fox,Hen')return null;
            const search=document.querySelector('#search-assets');
            search.value='fox';search.dispatchEvent(new Event('input'));
            const matches=()=>[...document.querySelectorAll('#tiles .asset')].map(b=>b.title).join(',');
            if(matches()!=='Fox,Arctic fox')return null;
            document.querySelector('#tiles .star').click();
            document.querySelector('#favourites').click();
            if(matches()!=='Fox')return null;
            document.querySelector('#seasonal').click();
            if(matches()!=='')return null;
            document.querySelector('#seasonal').click();
            orbit.escape();
            const click = label => [...document.querySelectorAll('button')].find(b=>b.textContent===label).click();
            click('World');click('Summer');await orbit.settled();
            if(document.querySelector('#save-error').hidden||document.querySelector('#rotation').value!=='Orbit')return null;
            if(tabs.length!==5 || previews.some(count=>count<3))return null;
            return [c.width,c.height,gl.getError(),getComputedStyle(document.querySelector('header')).display,
                    getComputedStyle(document.querySelector('footer')).display,
                    getComputedStyle(document.querySelector('#workbench')).display]})()
            """,arguments:[:],in:nil,in:.page) { result in
                let value = try? result.get()
                print("Renderer", value ?? "failed")
                guard let a = value as? [Any], (a[0] as? Int ?? 0)>300, a[2] as? Int == 0,
                      a[3] as? String == "none", a[4] as? String == "none", a[5] as? String == "flex" else { exit(1) }
                self.web.evaluateJavaScript("orbit.escape()")
                DispatchQueue.main.asyncAfter(deadline: .now()+0.4) {
                    guard !self.window.editing, self.window.ignoresMouseEvents,
                          self.window.level == self.desktop else { print("Editor exit failed"); exit(1) }
                    precondition(self.hintDefaults.bool(forKey:self.hintKey))
                    self.hintDefaults.removeObject(forKey:self.hintKey)
                    self.web.evaluateJavaScript("document.querySelector('#workbench').hidden && document.querySelector('#reopen-hint').hidden") { hidden, _ in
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
    func checkDisplays(){
        guard NSScreen.screens.count > 1 else { finishChecks(); return }
        let second = NSScreen.screens[1], key = identifier(second)
        startWorld()
        web.evaluateJavaScript("""
        (()=>{
          const choose=(id,value)=>{
            const el=document.getElementById(id);el.value=value;el.dispatchEvent(new Event('change'))
          };
          choose('display','all');
          document.querySelector('#settings').click();
          document.querySelector('#framing').closest('details').open=true;
        })()
        """)
        DispatchQueue.main.asyncAfter(deadline:.now()+1.6){
            guard let w=self.mirrors[key],let v=w.contentView as? WKWebView,w.frame==second.frame,
                  w.ignoresMouseEvents,!w.canBecomeKey,w.level==self.desktop else { print("Mirror window failed");exit(1) }
            self.web.evaluateJavaScript("""
            (()=>{
              const framing=document.querySelector('#framing');
              framing.value='\(key)';framing.dispatchEvent(new Event('change'));
              const scale=document.querySelector('#scale');
              scale.value='75';scale.dispatchEvent(new Event('input'));
              orbit.flush();
              const click = label => [...document.querySelectorAll('button')].find(b=>b.textContent===label).click();
              click('World');click('Spring');
            })()
            """)
            DispatchQueue.main.asyncAfter(deadline:.now()+1){
                v.evaluateJavaScript("""
                (()=>{
                  const frames=JSON.parse(orbitFiles['view-Summer']).frames;
                  return orbit.frames>0 && orbit.season==='Spring' && document.querySelector('#planet').getContext('webgl2').getError()===0 &&
                    frames[orbitScreen].scale===.75 && frames[orbitScreens[0].id].scale===1 &&
                    document.querySelector('#workbench').hidden;
                })()
                """) { ok,error in
                    guard ok as? Bool == true else { print("Display sync failed",error as Any);exit(1) }
                    self.web.evaluateJavaScript("document.querySelector('#display').value='\(key)';document.querySelector('#display').dispatchEvent(new Event('change'))")
                    DispatchQueue.main.asyncAfter(deadline:.now()+0.65){
                        guard self.window.frame==second.frame,self.mirrors.isEmpty else { print("Display targeting failed");exit(1) }
                        self.wallpaper()
                        print("All Displays, independent framing, season sync and specific display passed")
                        self.finishChecks()
                    }
                }
            }
        }
    }
    func finishChecks(){
        let other = page.deletingLastPathComponent().appendingPathComponent("blocked.html")
        web.load(URLRequest(url:other))
        DispatchQueue.main.asyncAfter(deadline:.now()+0.5) {
            guard self.rejectedTestNavigation, self.web.url == self.page else {
                print("Navigation restriction failed"); exit(1)
            }
            print("Unapproved local navigation rejected")
            try? FileManager.default.removeItem(at: self.directory)
            exit(0)
        }
    }
    func checkLifecycle(_ step: Int = 0) {
        if step == 3 {
            print("Sleep, inactive session and hidden window recovery passed")
            checkDisplays();return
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
