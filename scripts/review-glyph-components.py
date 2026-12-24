"""Generate per-variant visual QA sheets from the immutable source vectors.
Red = editable outline; charcoal = protected ink; cyan = capsule arc reference.
Run: python scripts/review-glyph-components.py <output-directory>
This is source-only tooling; its diagnostic images are not deployed.
"""
import json,math,sys
from pathlib import Path
from PIL import Image,ImageDraw,ImageFont
ROOT=Path(__file__).resolve().parents[1];dest=Path(sys.argv[1]);dest.mkdir(parents=True,exist_ok=True)
cat=json.loads((ROOT/'assets/catalog.json').read_text());manifest=json.loads((ROOT/'assets/glyph-outline-definitions.json').read_text());defs=json.loads((ROOT/'src/glyph-component-data.ts').read_text().split('GlyphComponentIndex=',1)[1].strip().rstrip(';'))
font=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',12)
def slice_chain(c,a,b):
 def p(t):
  i=min(int(t),len(c)-1);u=t-i
  return c[i] if i==len(c)-1 else [x+(y-x)*u for x,y in zip(c[i],c[i+1])]
 return [p(a)]+[c[i] for i in range(int(a)+1,math.ceil(b))]+[p(b)]
def plot_cell(draw,a,d,ox,oy,label,cellw=160,cellh=170):
 x,y,w,h=a['viewBox'];s=min((cellw-14)/w,(cellh-36)/h);dx=ox+(cellw-w*s)/2;dy=oy+20+(cellh-30-h*s)/2
 def p(q):return (dx+(q[0]-x)*s,dy+(q[1]-y)*s)
 def ink(c,color):
  for i,q in enumerate(c):
   bb=p(q);r=max(.5,q[2]*s)
   draw.ellipse((bb[0]-r,bb[1]-r,bb[0]+r,bb[1]+r),fill=color)
   if i:draw.line([p(c[i-1]),bb],fill=color,width=max(1,round((c[i-1][2]+q[2])*s)))
 draw.text((ox+5,oy+2),label,fill='black',font=font)
 for c in a['ink']['chains']:ink(c,'#333333')
 for j,o in enumerate(d['outlines']):
  for i,start,end in o['runs']:ink(slice_chain(a['ink']['chains'][i],start,end),'#de1c24')
  loop=o['loop'];xy=[p(q) for q in loop];draw.line(xy+[xy[0]],fill='#00a2cf',width=1)
 draw.rectangle((ox,oy,ox+cellw-1,oy+cellh-1),outline='#dddddd')
for group,entries in cat.items():
 names=list(entries)
 for k in range(0,len(names),30):
  block=names[k:k+30];W,H=160*6,170*math.ceil(len(block)/6);im=Image.new('RGB',(W,H),'white');draw=ImageDraw.Draw(im)
  for i,n in enumerate(block):
   a=entries[n];d=defs[manifest[group][n]['source']];plot_cell(draw,a,d,i%6*160,i//6*170,n)
  im.save(dest/f'{group}-{k//30+1}.png')
