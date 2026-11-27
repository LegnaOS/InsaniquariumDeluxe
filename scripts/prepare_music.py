#!/usr/bin/env python3
"""Decode this workspace's original MO3 subsongs with a project-local libopenmpt.
No system installation. Homebrew bottles are official and SHA-256 verified.
"""
from pathlib import Path
import ctypes as C, hashlib, json, subprocess, tarfile, wave, math, array, sys
ROOT=Path(__file__).resolve().parents[1];CACHE=ROOT/'.tools/music';OUT=ROOT/'web/music';CACHE.mkdir(parents=True,exist_ok=True);OUT.mkdir(parents=True,exist_ok=True)
BOTTLES={
 'libopenmpt':('0.8.10','d09b0484f592ab0f2290b046dd7791cdc7958018e04ef286b856e8218e47edee'),
 'libogg':('1.3.6','2423ff6b931f0393cd314052a7328a61fdd6f1d8519b65c4dff5ab560f82c52d'),'libvorbis':('1.3.7','c28d1e0b461a4cf6f5f6f3efaab44f15b91924f08474cfafe1')}
def fetch(url,headers=()):return subprocess.check_output(['curl','-fLsS',*headers,url])
def setup():
 for name,(version,digest) in BOTTLES.items():
  if (CACHE/name/version).exists():continue
  meta=json.loads(fetch('https://formulae.brew.sh/api/formula/'+name+'.json'));b=meta['bottle']['stable']['files']['arm64_sequoia'];digest=digest or b['sha256']
  if meta['versions']['stable']!=version:raise RuntimeError('Pinned dependency changed: '+name)
  token=json.loads(fetch('https://ghcr.io/token?service=ghcr.io&scope=repository:homebrew/core/'+name+':pull'))['token']
  data=fetch('https://ghcr.io/v2/homebrew/core/'+name+'/blobs/sha256:'+digest,['-H','Authorization: Bearer '+token]);assert hashlib.sha256(data).hexdigest()==digest
  archive=CACHE/(name+'.tar.gz');archive.write_bytes(data);tarfile.open(archive).extractall(CACHE,filter='data')
 for lib in CACHE.glob('*/*/lib/*.dylib'):
  if lib.is_symlink():continue
  for line in subprocess.check_output(['otool','-L',str(lib)],text=True).splitlines()[1:]:
   old=line.strip().split(' (')[0]
   if not old.startswith('@@'):continue
   basename=old.split('/')[-1];matches=list(CACHE.glob('*/*/lib/'+basename));new=str(matches[0]) if matches else '/opt/homebrew/opt/mpg123/lib/'+basename
   if not Path(new).exists():raise RuntimeError('Missing build-only dependency: '+new)
   subprocess.run(['install_name_tool','-change',old,new,str(lib)],check=True,capture_output=True)
  subprocess.run(['codesign','--force','--sign','-',str(lib)],check=True,capture_output=True)
setup();lib=C.CDLL(str(next(CACHE.glob('libopenmpt/*/lib/libopenmpt.0.dylib'))))
def bind(name,result,args):
 f=getattr(lib,'openmpt_module_'+name);f.restype=result;f.argtypes=args;return f
ptr=C.c_void_p;i=C.c_int;d=C.c_double;sz=C.c_size_t
create=bind('create_from_memory',ptr,[ptr,sz,ptr,ptr,ptr]);destroy=bind('destroy',None,[ptr]);select=bind('select_subsong',i,[ptr,i]);duration=bind('get_duration_seconds',d,[ptr]);read=bind('read_interleaved_stereo',sz,[ptr,i,sz,C.POINTER(C.c_int16)]);repeat=bind('set_repeat_count',i,[ptr,i]);getint={n:bind('get_'+n,i,[ptr]) for n in ['num_subsongs','num_orders','num_patterns','num_channels','num_samples','current_order']};orderpat=bind('get_order_pattern',i,[ptr,i]);restart=bind('get_restart_order',i,[ptr,i]);subname=bind('get_subsong_name',C.c_char_p,[ptr,i]);metadata=bind('get_metadata',C.c_char_p,[ptr,C.c_char_p]);seek=bind('set_position_seconds',d,[ptr,d]);seekOrder=bind('set_position_order_row',d,[ptr,i,i])
manifest={'decoder':'libopenmpt 0.8.10','sampleRate':44100,'channels':2,'sources':{},'tracks':{},'routingVerifiedFromOriginalBinary':False}
for file in sorted((ROOT.parent/'Music').glob('*.mo3')):
 data=file.read_bytes();m=create(data,len(data),None,None,None)
 if not m:raise RuntimeError('Decode failed: '+str(file))
 info={'sha256':hashlib.sha256(data).hexdigest(),'subsongs':getint['num_subsongs'](m),'orders':[orderpat(m,k) for k in range(getint['num_orders'](m))],'channels':getint['num_channels'](m),'samples':getint['num_samples'](m),'metadata':{key:(metadata(m,key.encode()) or b'').decode('utf8','replace') for key in ['title','artist','type','container','message']}}
 manifest['sources'][file.name]=info
 for sub in range(info['subsongs']):
  select(m,sub);repeat(m,0);seek(m,0);seconds=duration(m);key=file.stem.lower()+'-'+str(sub);wav=CACHE/(key+'.wav');start=getint['current_order'](m);restartSeconds=seekOrder(m,restart(m,sub),0);select(m,sub);seek(m,0);buf=(C.c_int16*(4096*2))();frames=0;squares=0;peak=0
  with wave.open(str(wav),'wb') as out:
   out.setparams((2,2,44100,0,'NONE','not compressed'))
   while frames<round(seconds*44100):
    count=read(m,44100,min(4096,round(seconds*44100)-frames),buf)
    if not count:break
    raw=C.string_at(buf,count*4);out.writeframesraw(raw);vals=array.array('h',raw);squares+=sum(v*v for v in vals);peak=max(peak,max(abs(v) for v in vals));frames+=count
  if frames>=44100*900:raise RuntimeError('Unbounded subsong '+key)
  dest=OUT/(key+'.m4a');subprocess.run(['ffmpeg','-v','error','-y','-i',str(wav),'-c:a','aac','-b:a','160k','-movflags','+faststart',str(dest)],check=True)
  rms=math.sqrt(squares/max(1,frames*2))/32768
  if rms<.0001:raise RuntimeError('Silent audio '+key)
  manifest['tracks'][key]={'src':'music/'+dest.name,'source':file.name,'subsong':sub,'name':(subname(m,sub) or b'').decode('utf8','replace'),'startOrder':start,'restartOrder':restart(m,sub),'restartSeconds':max(0,restartSeconds),'moduleDuration':round(seconds,6),'renderedDuration':frames/44100,'frames':frames,'peak':peak/32768,'rms':rms,'sha256':hashlib.sha256(dest.read_bytes()).hexdigest()}
  print(key,round(seconds,3),'sec',start,'order',round(rms,4),'RMS',flush=True)
 destroy(m)
(OUT/'manifest.json').write_text(json.dumps(manifest,ensure_ascii=False,indent=2)+'\n')
(OUT/'manifest.js').write_text('window.ORIGINAL_MUSIC = '+json.dumps(manifest,ensure_ascii=False)+';\n')
