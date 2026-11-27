"""Embed only layers that Canvas must read: file:// images can taint readback on WKWebView."""
from pathlib import Path
import base64,hashlib,json
root=Path(__file__).resolve().parents[1]
names=[f'guppy_{state}{layer}' for state in ['swim','eat','turn'] for layer in [1,2,3]]+['simcarnivore','smallswim','smalleat','smallturn']
data={};evidence={}
for name in names:
 raw=(root/'web/assets'/f'{name}.png').read_bytes()
 data[name]='data:image/png;base64,'+base64.b64encode(raw).decode()
 evidence[name]={'sha256':hashlib.sha256(raw).hexdigest(),'bytes':len(raw)}
(root/'web/fish-layers.js').write_text('window.FISH_LAYER_DATA='+json.dumps(data,separators=(',',':'))+';\n')
(root/'docs/fish-layer-hashes.json').write_text(json.dumps(evidence,indent=2)+'\n')
print('Embedded',len(data),'unmodified original atlas images for origin-clean Canvas pixel access')
