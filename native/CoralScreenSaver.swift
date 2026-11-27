import AppKit
import ScreenSaver
import JavaScriptCore
import Darwin

// A separate native ScreenSaver.framework plug-in; no browser or Windows runtime.
@objc(CoralScreenSaverView)
public final class CoralScreenSaverView: ScreenSaverView {
    private var context: JSContext?
    private var state: [String: Any] = [:]
    private var assets: [String: [String: Any]] = [:]
    private var images: [String: NSImage] = [:]
    private var sounds: [String:NSSound] = [:]
    private var paletteKeys: [String] = []
    private var root: URL!
    private var options: [String: Any] = [:]
    private var background = "aquarium1"
    private var backgrounds = ["aquarium1"]
    private var frameCount = 0
    private var lastError = ""
    private var realSnapshot = false
    private var profileId: String?
    private var ledger: CoralSaverLedger?
    private var ledgerBaseline = 0
    private let support = FileManager.default.homeDirectoryForCurrentUser.appendingPathComponent("Library/Application Support/local.legna.coralworkshop")
    public override var isFlipped: Bool { true }

    public override init?(frame: NSRect, isPreview: Bool) {
        super.init(frame: frame, isPreview: isPreview)
        animationTimeInterval = 1.0 / 30.0
        root = Bundle(for: CoralScreenSaverView.self).resourceURL!
        loadSimulation()
    }
    public required init?(coder: NSCoder) { super.init(coder: coder); root = Bundle(for: CoralScreenSaverView.self).resourceURL!; loadSimulation() }
    private func loadSimulation() {
        let js = JSContext()!
        context = js
        js.exceptionHandler = { [weak self] _, exception in self?.lastError = exception?.toString() ?? "JavaScript error" }
        js.evaluateScript("var window = globalThis;")
        for name in ["assets", "engine", "mechanical"] {
            do { js.evaluateScript(try String(contentsOf: root.appendingPathComponent("web/\(name).js"), encoding: .utf8)) }
            catch { lastError = "Missing \(name): \(error)"; return }
        }
        var snapshot: [String: Any] = [:]
        let candidates = ProcessInfo.processInfo.environment["CORAL_SAVER_TEST_SNAPSHOT"].map{[URL(fileURLWithPath:$0)]} ?? [support.appendingPathComponent("screensaver.json"),root.appendingPathComponent("snapshot.json")]
        for url in candidates {
            if let data = try? Data(contentsOf: url), data.count <= 15_000_000,
               let value = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any],
               (value["version"] as? Int) == 1, value["fish"] is [Any] {
                snapshot = value; realSnapshot = !(value["demo"] as? Bool ?? false); break
            }
        }
        options = snapshot["options"] as? [String: Any] ?? [:]
        background = snapshot["background"] as? String ?? "aquarium1"
        backgrounds = snapshot["backgrounds"] as? [String] ?? [background]
        if backgrounds.isEmpty { backgrounds = [background] }
        profileId = snapshot["profileId"] as? String
        js.setObject(snapshot, forKeyedSubscript: "__snapshot" as NSString)
        js.evaluateScript("""
        var __config = __snapshot.config || Aqua.clone(Aqua.defaults);
        var __assetMap = Object.assign({}, BASE_ASSETS, __config.assets || {});
        Aqua.validate(__config, BASE_ASSETS);
        var __game = new Aqua.Game(__config,0,1,{
          mode:'virtual', pets:__snapshot.pets || [], unlockedPets:__snapshot.pets || [],
          habitat:__snapshot.habitat || {}, virtualFish:__snapshot.fish || [], virtualOptions:Object.assign({dropShells:true},__snapshot.options || {},{alienAttractor:!!(__snapshot.options||{}).showAttractor})
        });
        function __step(dt){__game.step(dt);var events=__game.events.splice(0);return JSON.stringify({events:events,time:__game.time,fish:__game.fish,pets:__game.pets,coins:__game.coins,food:__game.food,aliens:__game.aliens,projectiles:__game.projectiles,visuals:__game.visuals||[],shells:__game.shells});}
        function __pet(id){return Aqua.PETS.find(p=>p.id===id)}
        function __fish(id){return Aqua.FISH_TYPES[id]||Aqua.FISH_TYPES.guppy}
        """)
        if !lastError.isEmpty { return }
        assets = js.objectForKeyedSubscript("__assetMap")?.toDictionary() as? [String: [String: Any]] ?? [:]
        for (id, a) in assets {
            guard let src = a["src"] as? String else { continue }
            if src.hasPrefix("data:image/"), let comma = src.firstIndex(of: ","),
               let data = Data(base64Encoded: String(src[src.index(after: comma)...])), data.count <= 1_500_000 {
                images[id] = NSImage(data: data)
            } else if src.hasPrefix("assets/"), !src.contains(".."), !src.contains(":") {
                images[id] = NSImage(contentsOf: root.appendingPathComponent("web/" + src))
            }
        }
        updateState(dt: 0)
    }
    public override func startAnimation() {
        super.startAnimation()
        if !isPreview && realSnapshot && ledger == nil, let id = profileId, !id.isEmpty {
            ledgerBaseline = Int(state["shells"] as? Double ?? 0)
            ledger = CoralSaverLedger(directory: support, profileId: id)
        }
    }
    public override func stopAnimation() {
        ledger?.record(total: max(0,Int(state["shells"] as? Double ?? 0)-ledgerBaseline)); ledger = nil
        super.stopAnimation()
    }
    public override func animateOneFrame() {
        updateState(dt: animationTimeInterval)
        frameCount += 1
        if frameCount % 150 == 0 { ledger?.record(total: max(0,Int(state["shells"] as? Double ?? 0)-ledgerBaseline)) }
        needsDisplay = true
    }
    private func updateState(dt: Double) {
        guard lastError.isEmpty, let value = context?.objectForKeyedSubscript("__step")?.call(withArguments: [dt])?.toString(),
              let data = value.data(using: .utf8), let result = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any] else { return }
        state = result
        if !isPreview && (options["enableSound"] as? Bool ?? false) {
            for event in result["events"] as? [String] ?? [] where ["points","dropfood","hit","die","awooga"].contains(event) {
                if sounds[event] == nil {sounds[event]=NSSound(contentsOf:root.appendingPathComponent("web/assets/"+event+".wav"),byReference:true)}
                sounds[event]?.volume=0.3;sounds[event]?.play()
            }
        }
    }
    public override func draw(_ dirtyRect: NSRect) {
        NSColor.black.setFill(); bounds.fill()
        guard let gc = NSGraphicsContext.current else { return }
        let scale = min(bounds.width / 960, bounds.height / 600)
        gc.saveGraphicsState()
        let transform = NSAffineTransform()
        transform.translateX(by: (bounds.width - 960 * scale) / 2, yBy: (bounds.height - 600 * scale) / 2)
        transform.scale(by: scale); transform.concat()
        let time = state["time"] as? Double ?? 0, frame = Int(time * 10)
        let bg = (options["rotateBackdrops"] as? Bool ?? false) ? backgrounds[Int(time / 20) % backgrounds.count] : background
        images[bg]?.draw(in: NSRect(x: 0, y: 0, width: 960, height: 600), from: .zero, operation: .sourceOver, fraction: 1, respectFlipped: true, hints: nil)
        if options["showBubbulator"] as? Bool ?? false {
            sprite("bubbulator",["x":880.0,"y":555.0],65,90,frame,0)
            for i in 0..<16 {let x=860+sin(time+Double(i))*25,y=600-(time*30+Double(i)*47).truncatingRemainder(dividingBy:650);NSColor.white.withAlphaComponent(0.25).setStroke();let bubble=NSBezierPath(ovalIn:NSRect(x:x,y:y,width:8,height:8));bubble.stroke()}
        }
        if options["showAttractor"] as? Bool ?? false {sprite("aatop1",["x":75.0,"y":55.0],100,100,0,0)}
        for p in state["pets"] as? [[String: Any]] ?? [] {
            let id = p["form"] as? String ?? p["id"] as? String ?? "stinky"
            let size: Double = id == "wadsworth" ? 140 : 80
            sprite(id, p, size, size, 0, frame)
        }
        for f in state["fish"] as? [[String: Any]] ?? [] {
            let type = f["type"] as? String ?? "guppy"
            let spec = context?.objectForKeyedSubscript("__fish")?.call(withArguments: [type])?.toDictionary() as? [String: Any] ?? [:]
            var key = spec["asset"] as? String ?? "smallswim"
            let row = (type == "guppy" || spec["mechanical"] as? Bool == true) ? max(0,min(2,Int(f["grown"] as? Double ?? 0))) : (spec["row"] as? Int ?? 0)
            if key == "smallswim", let animation = f["animation"] as? String {
                if animation == "eat" { key = "smalleat" }; if animation == "turn" { key = "smallturn" }
            }
            let size: Double = spec["mechanical"] as? Bool == true ? 68 + min(3, f["grown"] as? Double ?? 0) * 6 : type == "ultravore" ? 125 : type == "breeder" ? 100 : 75
            var rendered = f
            if f["trait"] as? String == "reverse" {rendered["dir"] = -(f["dir"] as? Double ?? -1)}
            if ["guppy","carnivore"].contains(type), !(f["king"] as? Bool ?? false), let colored = coloredAtlas(f) {key=colored}
            sprite(key,rendered,size,size,row,frame)
            if options["showNames"] as? Bool ?? true { text(f["name"] as? String ?? "", x: f["x"] as? Double ?? 0, y: (f["y"] as? Double ?? 0)+30, centered: true) }
        }
        for f in state["food"] as? [[String:Any]] ?? [] {
            let type=f["foodType"] as? String ?? "food"
            let key=["guppy","carnivore"].contains(type) ? "smallswim" : ["star","beetle"].contains(type) ? "money" : "food"
            let row=type=="carnivore" ? 4 : type=="star" ? 2 : type=="beetle" ? 5 : type=="guppy" ? 0 : 1
            sprite(key,f,type=="food" ? 30:42,type=="food" ? 30:42,row,frame)
        }
        for c in state["coins"] as? [[String:Any]] ?? [] { sprite(c["kind"] as? String == "shell" ? "shells" : "money",c,45,45,c["row"] as? Int ?? 0,frame) }
        for a in state["aliens"] as? [[String:Any]] ?? [] { sprite(a["asset"] as? String ?? "sylv",a,140,140,0,frame) }
        for p in state["projectiles"] as? [[String:Any]] ?? [] {sprite(p["hostile"] as? Bool ?? false ? "missile":"energyball",p,34,34,0,frame)}
        for visual in state["visuals"] as? [[String:Any]] ?? [] {
            let key=visual["asset"] as? String ?? "sparkle",cols=assets[key]?["cols"] as? Int ?? 1
            let life=visual["life"] as? Double ?? 0,duration=max(0.01,visual["duration"] as? Double ?? 1.1)
            let index=min(cols-1,max(0,Int((1-life/duration)*Double(cols))))
            sprite(key,visual,120,120,visual["row"] as? Int ?? 0,index)
        }
        if options["darken"] as? Bool ?? false, time.truncatingRemainder(dividingBy: 60) > 50 { NSColor.black.withAlphaComponent(0.65).setFill(); NSRect(x:0,y:0,width:960,height:600).fill() }
        if options["showCollected"] as? Bool ?? true { text("◈ \(Int(state["shells"] as? Double ?? 0))",x:20,y:20) }
        if !realSnapshot { text("珊瑚工坊 · 示例水族箱 / Preview aquarium",x:20,y:560) }
        if !lastError.isEmpty { text(lastError,x:20,y:40) }
        gc.restoreGraphicsState()
    }
    private func coloredAtlas(_ fish:[String:Any]) -> String? {
        guard let appearance=fish["appearance"] as? [String:Any],let body=appearance["body"] as? [Int],let fin=appearance["fin"] as? [Int],body.count==3,fin.count==3,(body+fin).allSatisfy({$0>=0 && $0<=255}) else{return nil}
        let animation=fish["animation"] as? String ?? "swim"
        let state=["eat","turn"].contains(animation) ? animation : "swim"
        let carnivore=fish["type"] as? String == "carnivore"
        let accent=appearance["accent"] as? [Int] ?? body
        guard accent.count==3,accent.allSatisfy({$0>=0 && $0<=255}) else{return nil}
        let key="palette_"+(carnivore ? "carnivore_":"guppy_")+state+"_"+(body+fin+accent).map(String.init).joined(separator:"_")
        if images[key] != nil {return key}
        func source(_ name:String)->NSBitmapImageRep? {
            guard let data=try? Data(contentsOf:root.appendingPathComponent("web/assets/"+name+".png")) else{return nil}
            return NSBitmapImageRep(data:data)
        }
        var bitmap:NSBitmapImageRep?
        if carnivore {
            let maskName=state=="eat" ? "smalleat" : state=="turn" ? "smallturn":"smallswim"
            if let sheet=source("simcarnivore"),let mask=source(maskName) {bitmap=CoralFishPalette.composeCarnivore(sheet:sheet,mask:mask,state:state,colors:[body,fin,accent])}
        } else if let b=source("guppy_"+state+"1"),let f=source("guppy_"+state+"2"),let g=source("guppy_"+state+"3") {
            bitmap=CoralFishPalette.compose(base:b,fin:f,body:g,bodyColor:body,finColor:fin)
        }
        guard let composed=bitmap else{return nil}
        let image=NSImage(size:NSSize(width:composed.pixelsWide,height:composed.pixelsHigh));image.addRepresentation(composed)
        if paletteKeys.count>=64 {let old=paletteKeys.removeFirst();images.removeValue(forKey:old);assets.removeValue(forKey:old)}
        paletteKeys.append(key);images[key]=image;assets[key]=["cols":10,"rows":carnivore ? 1:3,"width":composed.pixelsWide,"height":composed.pixelsHigh]
        return key
    }
    private func sprite(_ key: String,_ entity:[String:Any],_ width:Double,_ height:Double,_ row:Int,_ frame:Int) {
        guard let a = assets[key], let image = images[key] else { return }
        let cols = max(1,a["cols"] as? Int ?? 1), rows = max(1,a["rows"] as? Int ?? 1)
        let sw = image.size.width / Double(cols), sh = image.size.height / Double(rows)
        let x = entity["x"] as? Double ?? 0, y = entity["y"] as? Double ?? 0
        let gc = NSGraphicsContext.current!; gc.saveGraphicsState()
        let tr = NSAffineTransform();tr.translateX(by:x,yBy:y)
        if (entity["dir"] as? Double ?? -1)>0 {tr.scaleX(by:-1,yBy:1)};tr.concat()
        let fittedHeight=min(height,width*sh/sw), fittedWidth=min(width,height*sw/sh)
        image.draw(in:NSRect(x:-fittedWidth/2,y:-fittedHeight/2,width:fittedWidth,height:fittedHeight),from:NSRect(x:Double(frame%cols)*sw,y:image.size.height-Double(row%rows+1)*sh,width:sw,height:sh),operation:.sourceOver,fraction:1,respectFlipped:true,hints:nil)
        gc.restoreGraphicsState()
    }
    private func text(_ value:String,x:Double,y:Double,centered:Bool=false){let attrs:[NSAttributedString.Key:Any] = [.font:NSFont.systemFont(ofSize:15,weight:.semibold),.foregroundColor:NSColor.white,.strokeColor:NSColor.black,.strokeWidth:-2];let s=value as NSString;s.draw(at:NSPoint(x:x-(centered ? s.size(withAttributes:attrs).width/2:0),y:y),withAttributes:attrs)}
    @objc public func diagnosticJSON() -> String {
        let value:[String:Any] = ["frame":frameCount,"time":state["time"] ?? 0,"fish":state["fish"] ?? [],"pets":state["pets"] ?? [],"shells":state["shells"] ?? 0,"assetCount":images.count,"paletteAtlases":paletteKeys.count,"error":lastError,"realSnapshot":realSnapshot,"preview":isPreview,"ledgerWriter":ledger?.isWriter ?? false]
        return String(data:(try? JSONSerialization.data(withJSONObject:value,options:[.sortedKeys])) ?? Data(),encoding:.utf8) ?? "{}"
    }
}

// One non-preview host owns earnings across multiple monitors. Each session writes
// a monotonic cumulative ledger; the main app imports only unclaimed deltas.
public final class CoralSaverLedger {
    private var fd: Int32 = -1
    private var maximum = 0
    private let directory: URL
    private let profileId: String
    public let sessionId = UUID().uuidString
    public var isWriter: Bool { fd >= 0 }
    public init(directory: URL, profileId: String) {
        self.directory=directory;self.profileId=profileId
        do { try FileManager.default.createDirectory(at:directory,withIntermediateDirectories:true) }
        catch { NSLog("CoralScreenSaver ledger directory: %@",String(describing:error));return }
        let handle=open(directory.appendingPathComponent("screensaver-earnings.lock").path,O_CREAT|O_RDWR,0o600)
        if handle>=0 && flock(handle,LOCK_EX|LOCK_NB)==0 { fd=handle }
        else if handle>=0 {close(handle)}
        else {NSLog("CoralScreenSaver earnings lock unavailable: %@",String(cString:strerror(errno)))}
    }
    public func record(total:Int) {
        guard isWriter,total>=maximum,total>=0 else{return};maximum=total
        let folder=directory.appendingPathComponent("screensaver-earnings")
        do {try FileManager.default.createDirectory(at:folder,withIntermediateDirectories:true)
            let value:[String:Any] = ["version":1,"profileId":profileId,"sessionId":sessionId,"totalShells":maximum,"updatedAt":Int(Date().timeIntervalSince1970*1000)]
            let data=try JSONSerialization.data(withJSONObject:value,options:[.sortedKeys]);try data.write(to:folder.appendingPathComponent(sessionId+".json"),options:.atomic)
        } catch {NSLog("CoralScreenSaver earnings not written: %@",String(describing:error))}
    }
    deinit {if fd>=0 {flock(fd,LOCK_UN);close(fd)}}
}


public enum CoralFishPalette {
    // simcarnivore: 3 animation blocks × (3 light maps + base/eyes).
    public static func composeCarnivore(sheet:NSBitmapImageRep,mask:NSBitmapImageRep,state:String,colors:[[Int]])->NSBitmapImageRep? {
        let w=sheet.pixelsWide,h=sheet.pixelsHigh/12
        guard sheet.pixelsHigh%12==0,mask.pixelsWide==w,mask.pixelsHigh==h*5,
              colors.count==3,colors.allSatisfy({$0.count==3 && $0.allSatisfy({$0>=0 && $0<=255})}),
              [sheet,mask].allSatisfy({$0.bitsPerSample==8 && $0.samplesPerPixel==4 && !$0.isPlanar && $0.bitmapFormat.contains(.alphaNonpremultiplied) && !$0.bitmapFormat.contains(.alphaFirst)}),
              let output=NSBitmapImageRep(bitmapDataPlanes:nil,pixelsWide:w,pixelsHigh:h,bitsPerSample:8,samplesPerPixel:4,hasAlpha:true,isPlanar:false,colorSpaceName:.deviceRGB,bitmapFormat:.alphaNonpremultiplied,bytesPerRow:w*4,bitsPerPixel:32),
              let src=sheet.bitmapData,let alpha=mask.bitmapData,let out=output.bitmapData else{return nil}
        let block=state=="eat" ? 4 : state=="turn" ? 8:0
        for y in 0..<h {for x in 0..<w {let bi=((block+3)*h+y)*sheet.bytesPerRow+x*4,oi=y*output.bytesPerRow+x*4,ai=(4*h+y)*mask.bytesPerRow+x*4
            for k in 0..<3 {var value=Double(src[bi+k]);for j in 0..<3 {let li=((block+j)*h+y)*sheet.bytesPerRow+x*4;value+=Double(src[li+k])*Double(colors[j][k])/255};out[oi+k]=UInt8(min(255,value).rounded(.toNearestOrEven))}
            out[oi+3]=alpha[ai+3]
        }}
        return output
    }
    // Uint8ClampedArray compatible, unpremultiplied additive light-map composition.
    public static func compose(base:NSBitmapImageRep,fin:NSBitmapImageRep,body:NSBitmapImageRep,bodyColor:[Int],finColor:[Int])->NSBitmapImageRep? {
        let w=base.pixelsWide,h=base.pixelsHigh
        guard bodyColor.count==3,finColor.count==3,(bodyColor+finColor).allSatisfy({$0>=0 && $0<=255}),
              [base,fin,body].allSatisfy({$0.pixelsWide==w && $0.pixelsHigh==h && $0.bitsPerSample==8 && $0.samplesPerPixel==4 && !$0.isPlanar && $0.bitmapFormat.contains(.alphaNonpremultiplied) && !$0.bitmapFormat.contains(.alphaFirst)}),
              let output=NSBitmapImageRep(bitmapDataPlanes:nil,pixelsWide:w,pixelsHigh:h,bitsPerSample:8,samplesPerPixel:4,hasAlpha:true,isPlanar:false,colorSpaceName:.deviceRGB,bitmapFormat:.alphaNonpremultiplied,bytesPerRow:w*4,bitsPerPixel:32),
              let b=base.bitmapData,let f=fin.bitmapData,let g=body.bitmapData,let out=output.bitmapData else{return nil}
        for y in 0..<h {for x in 0..<w {let bi=y*base.bytesPerRow+x*4,fi=y*fin.bytesPerRow+x*4,gi=y*body.bytesPerRow+x*4,oi=y*output.bytesPerRow+x*4
            for k in 0..<3 {let value=min(255,Double(b[bi+k])+Double(f[fi+k])*Double(finColor[k])/255+Double(g[gi+k])*Double(bodyColor[k])/255);out[oi+k]=UInt8(value.rounded(.toNearestOrEven))}
            out[oi+3]=b[bi+3]
        }}
        return output
    }
}
