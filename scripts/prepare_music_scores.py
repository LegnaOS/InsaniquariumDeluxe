#!/usr/bin/env python3
"""Parse original musical-fish scores; tempo scaling/rest semantics are reconstruction."""
from pathlib import Path
import re,json,hashlib,subprocess,base64
ROOT=Path(__file__).resolve().parents[1];out=ROOT/'web/music';out.mkdir(exist_ok=True)
notes={'c':0,'d':2,'e':4,'f':5,'g':7,'a':9,'b':11};units={'w':32,'h':16,'q':8,'e':4,'s':2,'t':1,'z':.5}
def duration(value):
 total=0
 for token in value.split('+'):
  if not token:continue
  if re.fullmatch(r'\d+',token):total+=float(token);continue
  m=re.fullmatch('([whqestz])(d*|t)?',token)
  if not m:raise ValueError('duration '+token)
  suffix=m[2] or '';total+=units[m[1]]*((2/3) if suffix=='t' else sum(.5**i for i in range(len(suffix)+1)))
 return total
songs={}
for file in sorted((ROOT.parent/'fishsongs').glob('*.txt')):
 raw=file.read_bytes();attrs={};lines={};events=[];warn=[];voice=1;speed=6;shift=0
 def state():return lines.setdefault(voice,{'time':0,'octave':4,'volume':1,'shift':0})
 for lineno,line in enumerate(raw.decode('utf8','replace').splitlines(),1):
  line=line.split('//')[0].strip()
  if not line or line.startswith('#'):continue
  if line.startswith('*'):
   command,_,value=line.partition(' ');value=value.strip().rstrip(';')
   if command=='*attrib':
    key,_,v=value.partition('=');attrs[key.strip()]=v.strip() if v else True
   elif command=='*line':voice=int(value);state()
   elif command=='*speed':speed=float(value)
   elif command=='*shift':shift=float(value)
   elif command=='*localshift':state()['shift']=float(value)
   elif command=='*volume':state()['volume']=float(value)
   elif command=='*rest':state()['time']=max(state()['time'],lines.get(int(value),{'time':0})['time'])
   elif command!='*on':warn.append([lineno,line,'unknown directive'])
   continue
  for part in re.split('[,;]',line):
   part=part.strip()
   if not part or part.startswith('#'):continue
   tokens=part.split()
   if len(tokens)!=2:warn.append([lineno,part,'token count']);continue
   note,value=tokens;s=state()
   try:seconds=duration(value)*speed/100
   except ValueError as e:warn.append([lineno,part,str(e)]);continue
   m=re.fullmatch('([a-gr])([b#n]?)([0-9]?)',note.lower())
   if not m:warn.append([lineno,part,'note grammar']);s['time']+=seconds;continue
   if m[3]:s['octave']=int(m[3])
   if m[1]!='r':
    midi=(s['octave']+1)*12+notes[m[1]]+({'b':-1,'#':1}.get(m[2],0))+shift+s['shift'];events.append({'at':round(s['time'],5),'midi':midi,'duration':round(max(.08,seconds),5),'volume':s['volume'],'voice':voice})
   s['time']+=seconds
 songs[file.stem]={'id':file.stem,'source':file.name,'sha256':hashlib.sha256(raw).hexdigest(),'attributes':attrs,'duration':round(max((s['time'] for s in lines.values()),default=0)+.5,5),'events':sorted(events,key=lambda e:e['at']),'warnings':warn}
print('songs',len(songs),'notes',sum(len(s['events']) for s in songs.values()),'warnings',sum(len(s['warnings']) for s in songs.values()))
subprocess.run(['ffmpeg','-v','error','-y','-i',str(ROOT.parent/'Sounds/ding.ogg'),str(out/'ding.wav')],check=True)
result={'tempoVerified':False,'tempoRule':'duration notation in 32nd-note units * speed / 100 seconds; rest syncs to referenced voice','sampleBaseMidi':59.07403916234659,'sampleBaseMidiEvidence':'ding.ogg dominant tone measured 248 Hz (MIDI 59.074) via Goertzel scan; actual BASS frequency mapping remains unverified','sampleData':'data:audio/wav;base64,'+base64.b64encode((out/'ding.wav').read_bytes()).decode(),'songs':songs}
(out/'fishsongs.json').write_text(json.dumps(result,ensure_ascii=False,separators=(',',':')))
(out/'fishsongs.js').write_text('window.ORIGINAL_FISH_SONGS='+json.dumps(result,ensure_ascii=False,separators=(',',':'))+';\n')
