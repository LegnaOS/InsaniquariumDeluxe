"""Extract shipped art without changing originals; preserve declared alpha and grids."""
from pathlib import Path
from PIL import Image
import json, re, subprocess, hashlib

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'mac-port/web/assets'
OUT.mkdir(exist_ok=True)
FILES = {p.stem.lower(): p for p in (ROOT/'images').iterdir() if p.suffix.lower() in ('.gif','.jpg','.png')}
xml = (ROOT/'properties/resources.xml').read_text()
# PopCap manifest permits unquoted numeric attributes and valueless flags, so
# parse its flat Image tags rather than claiming strict XML compatibility.
tags = []
for tag in re.findall(r'<Image\b[^>]+>', xml):
    a = {k: quoted or bare for k, quoted, bare in re.findall(r'(\w+)\s*=\s*(?:"([^"]*)"|(\w+))',tag)}
    if a.get('path','').lower() in FILES:
        tags.append(a)
by_path = {}
for a in tags:
    by_path.setdefault(a['path'].lower(), a)
# Include art not explicitly declared in this manifest, excluding alpha-only
# images. Those remain in the unmodified source directory for inspection.
for name in FILES:
    if not name.startswith('_') and not name.endswith('_'):
        by_path.setdefault(name, {'path': name})
# Grids visibly verified in docs/original-fish-contact-sheet.jpg; these are
# omitted by the manifest and were set by the original application at runtime.
visual_grids = {k:(10,5) for k in ['smalleat','smallturn','smalldie','hungryturn','hungryeat']}
visual_grids.update({k:(10,3) for k in FILES if k.startswith(('guppy_swim','guppy_eat','guppy_turn'))})
visual_grids.update({'simcarnivore':(10,12),'hungrybreeder':(10,12)})
manifest, report = {}, []
for name,a in by_path.items():
    im = Image.open(FILES[name]).convert('RGBA')
    cols, rows = visual_grids.get(name,(int(a.get('cols',1)),int(a.get('rows',1))))
    mask_name = (a.get('alphaimage') or a.get('alphagrid') or '').lower()
    if not mask_name:
        mask_name = next((k for k in ('_'+name,name+'_') if k in FILES), '')
    mask = FILES.get(mask_name)
    alpha_status='none'
    if mask:
        alpha = Image.open(mask).convert('L')
        if alpha.size == im.size:
            im.putalpha(alpha);alpha_status='full'
        elif 'alphagrid' in a and alpha.width*cols == im.width and alpha.height*rows == im.height:
            tiled=Image.new('L',im.size)
            for y in range(rows):
                for x in range(cols):tiled.paste(alpha,(x*alpha.width,y*alpha.height))
            im.putalpha(tiled);alpha_status='tiled'
        else:
            if 'alphaimage' in a or 'alphagrid' in a: raise ValueError(f'Explicit alpha mismatch {name}')
            alpha_status='size-mismatch-not-applied'
            print(f'NOTE: ignored implicit alpha mismatch {name}: {im.size} vs {mask_name}: {alpha.size}')
    if im.width % cols or im.height % rows:
        raise ValueError(f'Grid mismatch {name}: {im.size} / {cols}x{rows}')
    im.save(OUT/(name+'.png'),optimize=True)
    manifest[name]={'src':'assets/'+name+'.png','cols':cols,'rows':rows,'width':im.width,'height':im.height}
    report.append({'name':name,'source':str(FILES[name].relative_to(ROOT)),'sha256':hashlib.sha256(FILES[name].read_bytes()).hexdigest(),'cols':cols,'rows':rows,'gridSource':'visual inspection' if name in visual_grids else ('manifest' if ('cols' in a or 'rows' in a) else 'whole-image default'),'mask':mask_name or None,'alphaMode':alpha_status})
# Explicit aliases with different alpha definitions are retained by resource ID.
for a in tags:
    name=a['path'].lower();alias=a.get('id','').lower()
    if alias not in manifest and a.get('alphaimage') and a['alphaimage'].lower()!=next((r['mask'] for r in report if r['name']==name),None):
        im=Image.open(FILES[name]).convert('RGBA');im.putalpha(Image.open(FILES[a['alphaimage'].lower()]).convert('L'));im.save(OUT/(alias+'.png'),optimize=True)
        manifest[alias]={**manifest[name],'src':'assets/'+alias+'.png'}
(OUT.parent/'assets.js').write_text('window.BASE_ASSETS='+json.dumps(manifest,separators=(',',':'))+';\n')
docs=ROOT/'mac-port/docs';docs.mkdir(exist_ok=True)
(docs/'asset-manifest.json').write_text(json.dumps(report,indent=2)+'\n')
sounds={p.stem.lower():p for p in (ROOT/'Sounds').iterdir() if p.suffix.lower() in ('.ogg','.wav','.au')}
selected=['buy','dropfood','points','hit','die','awooga','buttonclick','buzzer','grow','hatch','applause','bonuscollect','chomp','pearl','splash','zap','tapglass','ricochet','crowned1','sing','nikoopen','nikoclose']
converted=[]
for name in selected:
    if name not in sounds: continue
    subprocess.run(['ffmpeg','-v','error','-y','-i',str(sounds[name]),str(OUT/(name+'.wav'))],check=True)
    converted.append(name)
print(f'Prepared {len(manifest)} images, {len(converted)} sounds; alpha/grid verification passed')
