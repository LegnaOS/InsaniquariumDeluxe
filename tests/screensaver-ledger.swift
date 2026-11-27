import Foundation
let directory = URL(fileURLWithPath:CommandLine.arguments[1])
var one: CoralSaverLedger? = CoralSaverLedger(directory:directory,profileId:"profile-test")
assert(one!.isWriter)
let session=one!.sessionId
let two=CoralSaverLedger(directory:directory,profileId:"profile-test")
assert(!two.isWriter,"Two monitors must not both bank earnings")
one!.record(total:2);one!.record(total:1);one!.record(total:7)
let file=directory.appendingPathComponent("screensaver-earnings/"+session+".json")
let value=try JSONSerialization.jsonObject(with:Data(contentsOf:file)) as! [String:Any]
assert(value["totalShells"] as? Int == 7)
assert(value["profileId"] as? String == "profile-test")
assert(value["sessionId"] as? String == session)
two.record(total:100)
let fileCount = try FileManager.default.contentsOfDirectory(atPath:directory.appendingPathComponent("screensaver-earnings").path).count
assert(fileCount==1)
one=nil
let three=CoralSaverLedger(directory:directory,profileId:"profile-test")
assert(three.isWriter,"Lock should be released when previous host stops")
print("PASS: exclusive writer, monotonic cumulative ledger, one file per session, release/reacquire")
