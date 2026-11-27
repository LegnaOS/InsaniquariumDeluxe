"""Pack accepted Image 2.6 renders into runtime atlases; never synthesize frames."""
from pathlib import Path
from PIL import Image, ImageOps
import json, hashlib
ROOT=Path(__file__).resolve().parents[1]
SRC=ROOT/'output/imagegen/mechanical';DST=ROOT/'web/assets/expansion';DST.mkdir(parents=True,exist_ok=True)
def components(im):
    # Find full silhouettes before splitting rows: generated sheets can cross nominal grid lines.
    w,h=im.size;mask=bytearray(im.getchannel('A').point(lambda a:1 if a>20 else 0).tobytes());found=[];start=0
    while True:
        seed=mask.find(b'\x01',start)
        if seed<0:break
        start=seed+1;mask[seed]=0;stack=[seed];count=0;x0=w;y0=h;x1=y1=0
        while stack:
            p=stack.pop();y,x=divmod(p,w);count+=1;x0=min(x0,x);x1=max(x1,x);y0=min(y0,y);y1=max(y1,y)
            for ny in range(max(0,y-1),min(h,y+2)):
                for nx in range(max(0,x-1),min(w,x+2)):
                    n=ny*w+nx
                    if mask[n]:mask[n]=0;stack.append(n)
        if count>100:found.append((count,(max(0,x0-2),max(0,y0-2),min(w,x1+3),min(h,y1+3))))
    return found
report=[]
for key in ['mech_harbor','mech_reactor','rivet','lumen','copperfin','voltfin','vaultfin','mech_currency']:
    growing=key in ['copperfin','voltfin','vaultfin']
    source=SRC/(key+'-growth.png' if growing else 'lumen-clean.png' if key=='lumen' else key+'.png')
    im=Image.open(source)
    if key in ['mech_harbor','mech_reactor']:
        out=ImageOps.fit(im.convert('RGB'),(960,600),Image.Resampling.LANCZOS)
        frames=1
    else:
        assert im.mode=='RGBA' and im.getchannel('A').getextrema()==(0,255),(key,'requires real alpha')
        w,h=im.size;cells=[]
        cols,rows=(4,3) if growing else (2,2)
        if growing:
            blobs=sorted(components(im),reverse=True)[:cols*rows]
            assert len(blobs)==cols*rows,(key,'wrong number of silhouettes',len(blobs))
            boxes=sorted([b for _,b in blobs],key=lambda b:(b[1]+b[3])/2)
            for row in range(rows):
                for box in sorted(boxes[row*cols:(row+1)*cols],key=lambda b:(b[0]+b[2])/2):
                    cells.append(im.crop(box))
        else:
            for i in range(cols*rows):
                c=im.crop(((i%cols)*w//cols,(i//cols)*h//rows,(i%cols+1)*w//cols,(i//cols+1)*h//rows))
                box=c.getchannel('A').point(lambda p:255 if p>20 else 0).getbbox()
                assert box,(key,i,'empty frame')
                cells.append(c.crop(box))
        scale=112/max(max(c.size) for c in cells)
        out=Image.new('RGBA',(128,512) if key=='mech_currency' else (512,384) if growing else (512,128))
        for i,c in enumerate(cells):
            c=c.resize((round(c.width*scale),round(c.height*scale)),Image.Resampling.LANCZOS)
            x=(0 if key=='mech_currency' else 128*(i%4))+(128-c.width)//2
            y=(128*i if key=='mech_currency' else 128*(i//4) if growing else 0)+(128-c.height)//2
            out.alpha_composite(c,(x,y))
        frames=12 if growing else 4
    out.save(DST/(key+'.png'),optimize=True)
    report.append({'id':key,'source':str(source.relative_to(ROOT)),'sha256':hashlib.sha256(source.read_bytes()).hexdigest(),'sourceSize':im.size,'runtimeSize':out.size,'frames':frames,'alpha':out.mode=='RGBA'})
(ROOT/'docs/mechanical-asset-report.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n')
print('Packed',len(report),'accepted assets')
# Review sheet uses the exact runtime frames, not the source render.
from PIL import ImageDraw, ImageFont
preview=Image.new('RGB',(960,760),'#123044');draw=ImageDraw.Draw(preview)
font_path='/System/Library/Fonts/Supplemental/Arial.ttf'
font=ImageFont.truetype(font_path,23) if Path(font_path).exists() else ImageFont.load_default()
small=ImageFont.truetype(font_path,18) if Path(font_path).exists() else ImageFont.load_default()
draw.text((25,16),'MECHANICAL OCEAN - ACTUAL GROWTH SPRITES',font=font,fill='#ffe3a3')
for row,(key,label) in enumerate([('copperfin','Copperfin'),('voltfin','Voltfin'),('vaultfin','Vaultfin')]):
    atlas=Image.open(DST/(key+'.png'));y=65+row*225;draw.text((25,y),label,font=font,fill='#ffe3a3')
    for stage,title in enumerate(['Juvenile','Adolescent','Adult']):
        x=190+stage*245;frame=atlas.crop((0,stage*128,128,(stage+1)*128)).resize((190,190),Image.Resampling.LANCZOS)
        preview.paste(frame,(x,y+12),frame);draw.text((x+50,y+192),title,font=small,fill='white')
preview.save(SRC/'growth-preview.png')
