"""Convert trusted vendored SVGs into portable SVG fragments; infer safe container insets.
Requires Pillow and Inkscape only when regenerating asset metadata.
"""
import xml.etree.ElementTree as E
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
import json, re, subprocess, tempfile
from PIL import Image
ROOT=Path(__file__).resolve().parents[1]
def local(s): return s.split('}')[-1]
ALLOWED={'g','path','rect','circle','ellipse','polygon','polyline','line'}
def fragment(e):
    tag=local(e.tag)
    if tag not in ALLOWED: return ''
    attrs={}
    for k,v in e.attrib.items():
        k=local(k)
        if k in ('d','fill','fill-rule','stroke','stroke-width','stroke-linecap','stroke-linejoin','stroke-miterlimit','stroke-opacity','fill-opacity','opacity','transform','x','y','width','height','rx','ry','cx','cy','r','points','x1','x2','y1','y2','style'):
            if 'url(' in v or '<' in v: raise ValueError(v)
            attrs[k]=v
    n=E.Element(tag,attrs)
    for child in e:
        s=fragment(child)
        if s:n.append(E.fromstring(s))
    return E.tostring(n,encoding='unicode')
def largest_white(path):
    with tempfile.TemporaryDirectory() as d:
        p=Path(d)/'r.png'
        subprocess.run(['inkscape',str(path),'--export-width=240','--export-filename='+str(p)],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,check=True)
        im=Image.open(p).convert('RGBA')
        w,h=im.size; px=im.load(); heights=[0]*w; best=(0,0,0,0,0)
        for y in range(h):
            for x in range(w):
                r,g,b,a=px[x,y]; heights[x]=heights[x]+1 if min(r,g,b,a)>242 else 0
            stack=[]
            for x in range(w+1):
                height=heights[x] if x<w else 0
                start=x
                while stack and stack[-1][1]>height:
                    z,ht=stack.pop(); start=z
                    if ht*(x-z)>best[0]:best=(ht*(x-z),z,y-ht+1,x,y+1)
                if not stack or stack[-1][1]<height:stack.append((start,height))
        _,x0,y0,x1,y1=best
        # 1% safety inset, leaving space next to thick outlines.
        return [round((x0+2)/w,4),round((y0+2)/h,4),round(max(1,x1-x0-4)/w,4),round(max(1,y1-y0-4)/h,4)]
def one(path):
    e=E.parse(path).getroot()
    dims=[float(re.match(r'[0-9.]+',e.attrib[k]).group()) for k in ('width','height')]
    v=[float(s) for s in e.attrib.get('viewBox',f'0 0 {dims[0]} {dims[1]}').replace(',',' ').split()]
    entry={'id':path.stem,'width':v[2],'height':v[3],'viewBox':v,'markup':''.join(fragment(i) for i in e)}
    if path.parent.name=='containers': entry['inner']=largest_white(path)
    return path.parent.name,path.stem,entry
files=sorted((ROOT/'assets').glob('*/*.svg'))
out={}
with ThreadPoolExecutor(max_workers=6) as pool:
    for category,name,entry in pool.map(one,files):out.setdefault(category,{})[name]=entry
(ROOT/'assets'/'catalog.json').write_text(json.dumps(out,separators=(',',':')))
print({k:len(v) for k,v in out.items()})
