from pathlib import Path
from PIL import Image
import json,re,subprocess
root=Path(__file__).resolve().parents[2];out=root/'mac-port/web/assets';out.mkdir(exist_ok=True)
files={p.stem.lower():p for p in (root/'images').iterdir() if p.suffix.lower() in ['.gif','.jpg']}
names=['aquarium1','aquarium2','aquarium3','aquarium4','aquarium5','aquarium6','smallswim','sylv','balrog','gus','destructor','ulysses','psychosquid','boss','money','food','stinky','niko','itchy','prego','zorf','clyde','eggpieces']
manifest={}
xml=(root/'properties/resources.xml').read_text()
for name in names:
 im=Image.open(files[name]).convert('RGBA')
 mask=files.get('_'+name) or files.get(name+'_')
 if mask:
  alpha=Image.open(mask).convert('L')
  if alpha.size==im.size:im.putalpha(alpha)
 im.save(out/(name+'.png'))
 tag=next((m for m in re.findall(r'<Image\b[^>]+>',xml) if re.search(r'path="'+name+'"',m,re.I)), '')
 def attr(k):
  m=re.search(k+r'="?(\d+)',tag);return int(m[1]) if m else 1
 manifest[name]={'src':'assets/'+name+'.png','cols':attr('cols'),'rows':attr('rows'),'width':im.width,'height':im.height}
(out.parent/'assets.js').write_text('window.BASE_ASSETS='+json.dumps(manifest)+';')
for name in ['BUY','DROPFOOD','POINTS','HIT','DIE','AWOOGA']:
 subprocess.run(['ffmpeg','-v','error','-y','-i',str(root/'Sounds'/(name+'.ogg')),str(out/(name.lower()+'.wav'))],check=True)
print('Prepared',len(manifest),'sprite sheets and 6 sounds')
