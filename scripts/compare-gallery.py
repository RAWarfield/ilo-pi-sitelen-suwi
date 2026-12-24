"""Optional development-only visual check. Requires Inkscape, Pillow, numpy.
Run after scripts/render-gallery.mjs. Reference JPEGs are never render inputs.
"""
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
from PIL import Image, ImageDraw
import subprocess,sys,json,numpy as np
root=Path(__file__).resolve().parents[1]
mode=sys.argv[1] if len(sys.argv)>1 else 'adjusted'
out=root/'gallery-review'/mode
entries=json.loads((root/'assets/gallery-examples.json').read_text())
def render(e):
 f=out/(e['id']+'.svg')
 subprocess.run(['inkscape',str(f),'--export-width=360',f'--export-filename={f.with_suffix(".png")}'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,check=True)
with ThreadPoolExecutor(max_workers=6) as pool:list(pool.map(render,entries))
def ink_crop(im):
 bg=Image.new('RGBA',im.size,'white');bg.alpha_composite(im.convert('RGBA'));im=bg.convert('RGB')
 y,x=np.where(np.asarray(im).mean(axis=2)<180)
 return im.crop((int(x.min()),int(y.min()),int(x.max()+1),int(y.max()+1)))
def pair(e):
 return (ink_crop(Image.open(root/'assets/gabel-reference'/(e['id']+'.jpg'))),ink_crop(Image.open(out/(e['id']+'.png'))))
metrics=[]
for i,e in enumerate(entries):
 a,b=pair(e);ra=a.width/a.height;rb=b.width/b.height
 metrics.append({'id':e['id'],'referenceAspect':ra,'renderAspect':rb,'relativeDifferencePercent':(rb/ra-1)*100})
for page in range((len(entries)+8)//9):
 image=Image.new('RGB',(1260,900),'white');draw=ImageDraw.Draw(image)
 for k,e in enumerate(entries[page*9:page*9+9]):
  a,b=pair(e);m=metrics[page*9+k];x=k%3*420;y=k//3*300
  draw.text((x+8,y+3),f"{e['id']} Ref {m['referenceAspect']:.2f} | Render {m['renderAspect']:.2f}",fill='black')
  for j,im in enumerate([a,b]):
   im.thumbnail((199,270),Image.Resampling.LANCZOS);image.paste(im,(x+j*210+(210-im.width)//2,y+20))
 image.save(out/f'compare-{page}.jpg',quality=92)
(out/'metrics.json').write_text(json.dumps(metrics,indent=2))
print(f'{len(metrics)} drawings checked; aspect difference is a secondary metric, not a visual pass/fail.')
