import AppKit
import ScreenSaver
let app=NSApplication.shared
let path=CommandLine.arguments[1]
let bundle=Bundle(path:path)!
try bundle.loadAndReturnError()
guard let type=bundle.principalClass as? ScreenSaverView.Type, let view=type.init(frame:NSRect(x:0,y:0,width:960,height:600),isPreview:true) else { fatalError("Principal class did not load") }
let window=NSWindow(contentRect:NSRect(x:-4000,y:-4000,width:960,height:600),styleMask:[],backing:.buffered,defer:false)
window.contentView=view
let selector=NSSelectorFromString("diagnosticJSON")
func diagnostics()->String {view.perform(selector).takeUnretainedValue() as! String}
let initial=diagnostics()
view.startAnimation()
for _ in 0..<300 {view.animateOneFrame()}
let final=diagnostics()
let value=try JSONSerialization.jsonObject(with:Data(final.utf8)) as! [String:Any]
assert((value["error"] as? String)=="",final)
assert((value["assetCount"] as? Int ?? 0)>=200,final)
assert((value["time"] as? Double ?? 0)>9,final)
assert((value["ledgerWriter"] as? Bool)==false,"Preview must not bank shells")
assert(initial != final)
let bitmap=view.bitmapImageRepForCachingDisplay(in:view.bounds)!
view.cacheDisplay(in:view.bounds,to:bitmap)
try bitmap.representation(using:.png,properties:[:])!.write(to:URL(fileURLWithPath:CommandLine.arguments[2]))
view.stopAnimation()
let rendered=diagnostics()
let renderedValue=try JSONSerialization.jsonObject(with:Data(rendered.utf8)) as! [String:Any]
if CommandLine.arguments.count > 3 && CommandLine.arguments[3] == "mechanical" {
 let fish=renderedValue["fish"] as? [[String:Any]] ?? []
 assert(Set(fish.compactMap{$0["type"] as? String}) == Set(["copperfin","voltfin","vaultfin"]))
 let pets=renderedValue["pets"] as? [[String:Any]] ?? []
 assert(Set(pets.compactMap{$0["id"] as? String}) == Set(["rivet","lumen"]))
 assert((renderedValue["assetCount"] as? Int ?? 0)>=241)
} else {
 assert((renderedValue["paletteAtlases"] as? Int ?? 0)>=3,"Palette atlases should be composed during drawing")
}
print(rendered)
