import AppKit
func layer(_ n:Int)->NSBitmapImageRep {NSBitmapImageRep(data:try! Data(contentsOf:URL(fileURLWithPath:CommandLine.arguments[1]+"/web/assets/guppy_swim"+String(n)+".png")))!}
let b=layer(1),f=layer(2),g=layer(3)
let body=[107,219,232],fin=[62,111,218]
let output=CoralFishPalette.compose(base:b,fin:f,body:g,bodyColor:body,finColor:fin)!
let raw=output.bitmapData!,base=b.bitmapData!,finData=f.bitmapData!,bodyData=g.bitmapData!
for y in 0..<b.pixelsHigh {for x in 0..<b.pixelsWide {let i=y*b.bytesPerRow+x*4,j=y*output.bytesPerRow+x*4
    for k in 0..<3 {let expected=UInt8(min(255,Double(base[i+k])+Double(finData[i+k])*Double(fin[k])/255+Double(bodyData[i+k])*Double(body[k])/255).rounded(.toNearestOrEven));assert(raw[j+k]==expected)}
    assert(raw[j+3]==base[i+3])
}}
try output.representation(using:.png,properties:[:])!.write(to:URL(fileURLWithPath:CommandLine.arguments[2]))
assert(CoralFishPalette.compose(base:b,fin:f,body:g,bodyColor:[-1,0,0],finColor:fin)==nil)
print("PASS: 192000 RGBA pixels, identical additive formula and base alpha preservation")
let sheet=NSBitmapImageRep(data:try! Data(contentsOf:URL(fileURLWithPath:CommandLine.arguments[1]+"/web/assets/simcarnivore.png")))!
let colors=[[0,0,0],[141,245,190],[0,159,250]]
for (state,block) in [("swim",0),("eat",4),("turn",8)] {
    let name=state=="eat" ? "smalleat" : state=="turn" ? "smallturn":"smallswim"
    let mask=NSBitmapImageRep(data:try! Data(contentsOf:URL(fileURLWithPath:CommandLine.arguments[1]+"/web/assets/"+name+".png")))!
    let out=CoralFishPalette.composeCarnivore(sheet:sheet,mask:mask,state:state,colors:colors)!
    let src=sheet.bitmapData!,m=mask.bitmapData!,o=out.bitmapData!,w=out.pixelsWide,h=out.pixelsHigh
    for y in 0..<h {for x in 0..<w {let oi=y*out.bytesPerRow+x*4,bi=((block+3)*h+y)*sheet.bytesPerRow+x*4,ai=(4*h+y)*mask.bytesPerRow+x*4
        for k in 0..<3 {var expected=Double(src[bi+k]);for j in 0..<3 {expected+=Double(src[((block+j)*h+y)*sheet.bytesPerRow+x*4+k])*Double(colors[j][k])/255};assert(o[oi+k]==UInt8(min(255,expected).rounded(.toNearestOrEven)))}
        assert(o[oi+3]==m[ai+3])
    }}
}
print("PASS: Carnivore swim/eat/turn 192000 pixels, three light maps and row-4 alpha")
