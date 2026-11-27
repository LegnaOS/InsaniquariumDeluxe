#!/usr/bin/env python3
"""Retain bounded static evidence for scene-to-module routing; does not run the EXE."""
from pathlib import Path
import json,hashlib,struct,pefile,capstone
root=Path(__file__).resolve().parents[1];source=root.parent/'InsaniquariumDeluxe.exe';raw=source.read_bytes();pe=pefile.PE(data=raw);base=pe.OPTIONAL_HEADER.ImageBase;md=capstone.Cs(capstone.CS_ARCH_X86,capstone.CS_MODE_32)
def instructions(lo,hi):return [{'address':hex(i.address),'instruction':i.mnemonic+' '+i.op_str} for i in md.disasm(pe.get_data(lo-base,hi-lo),lo)]
def dword(va):return struct.unpack('<I',pe.get_data(va-base,4))[0]
def rtti(vtable):
 col=dword(vtable-4);td=dword(col+12);return {'vtable':hex(vtable),'completeObjectLocator':hex(col),'typeDescriptor':hex(td),'type':pe.get_data(td-base+8,120).split(b'\0')[0].decode()}
evidence={'source':source.name,'sha256':hashlib.sha256(raw).hexdigest(),'evidenceType':'static PE instruction and MSVC RTTI inspection; not runtime trace','newMusicFlagInitialValue':pe.get_data(0x587ff0-base,1)[0],'blocks':{}}
for name,lo,hi in [('moduleLoader',0x4732ab,0x473363),('legacyToNewOrderMapping',0x46da30,0x46dae1),('playWrapper',0x46db40,0x46db72),('bassPlayExWrapper',0x4e2350,0x4e2415),('bonusPredicateAndTankMusic',0x46dc40,0x46dcff),('tankLookup',0x46d6c0,0x46d6db),('menuOverlayMusic',0x4542a6,0x4542c8),('petHatchMusic',0x444175,0x4441c2),('storyMusic',0x4548c3,0x4548f2),('interludeLullaby',0x43f5c0,0x43f654),('warningMusic',0x46ec90,0x46ed48),('invasionStart',0x46b24b,0x46b266),('boardMusicState',0x45dec0,0x45df71)]:evidence['blocks'][name]=instructions(lo,hi)
evidence['rtti']=[rtti(v) for v in [0x5500ec,0x54fbe4,0x54fca4,0x55079c]]
evidence['mapping']=[{'legacyModule':a,'legacyOrder':b,'newModule':4,'newOrder':c,'track':'insaniq2-'+str(i)} for i,(a,b,c) in enumerate([(0,22,0),(0,0,12),(2,32,25),(2,45,37),(2,0,45),(2,54,49),(2,5,50),(0,13,58)])]
(root/'web/music/routing-evidence.json').write_text(json.dumps(evidence,indent=2)+'\n')

manifestPath=root/'web/music/manifest.json'
if manifestPath.exists():
 manifest=json.loads(manifestPath.read_text());manifest['routeEvidence']={'status':'static-partial','file':'music/routing-evidence.json','sourceSha256':evidence['sha256'],'verifiedContexts':['main-menu','tank-1','tank-2','tank-3','tank-4','bonus','hatch','story','interlude','invasion-warning','invasion-start','virtual-normal-silence'],'remaining':['exact-transition-fades','warning-tick-to-seconds','all-boss-phase-transitions','resumed-battle-order-3-seek']};manifestPath.write_text(json.dumps(manifest,ensure_ascii=False,indent=2)+'\n');(root/'web/music/manifest.js').write_text('window.ORIGINAL_MUSIC = '+json.dumps(manifest,ensure_ascii=False)+';\n')
