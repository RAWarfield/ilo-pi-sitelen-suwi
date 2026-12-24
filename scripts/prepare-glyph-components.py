"""Compile reviewed source-path roles into immutable vector centerline components.
The input manifest defines which original SVG paths constitute each capsule.
The raster stage only maps the existing pressure-preserving vector graph onto
those authored paths. It cannot select any other path as the outline.
All undecidable/junction ink stays protected. Runtime uses the explicit runs,
never pixel data, radius heuristics, or artwork-wide perimeter classification.
"""
import json,re,math,subprocess,tempfile,importlib.util
from pathlib import Path
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
import xml.etree.ElementTree as E
import numpy as np
from PIL import Image
from scipy.ndimage import label,binary_fill_holes,distance_transform_edt
from svgpathtools.parser import parse_transform
ROOT=Path(__file__).resolve().parents[1]
spec=importlib.util.spec_from_file_location('boundary',ROOT/'scripts/prepare-meld-boundaries.py')
boundary=importlib.util.module_from_spec(spec);spec.loader.exec_module(boundary)
CAT=json.loads((ROOT/'assets/catalog.json').read_text())
DEFS=json.loads((ROOT/'assets/glyph-outline-definitions.json').read_text())
TAGS={'path','rect','ellipse','circle','polygon','polyline','line'}
COLORS=['#ff0000','#0000ff','#00aa00','#ff00ff']
def artwork(a,groups,only=None):
    root=E.fromstring('<svg>'+a['markup']+'</svg>');parents={c:p for p in root.iter() for c in p}
    elems=[e for e in root.iter() if e.tag in TAGS]
    membership={i:k for k,g in enumerate(groups) for i in g['paths']}
    for i,e in enumerate(elems):
        if only is not None and membership.get(i)!=only and i not in groups[only].get('boundaryFaces',[]):
            parents[e].remove(e);continue
        color=COLORS[membership[i]] if i in membership else '#000000'
        for attr in ('fill','stroke','style'):
            if attr in e.attrib:e.set(attr,re.sub(r'#[0-9a-fA-F]{3,8}\b',lambda m:m[0] if m[0].lower() in ['#fff','#ffffff'] else color,e.get(attr)))
    return ''.join(E.tostring(e,encoding='unicode') for e in root)
def inverse_groups(a):
    r=E.fromstring('<svg>'+a['markup']+'</svg>');parents={c:p for p in r.iter() for c in p}
    mats=[]
    for e in r.iter():
        if e.tag not in TAGS:continue
        chain=[];p=parents.get(e)
        while p is not None:chain.append(p);p=parents.get(p)
        m=np.eye(3)
        for p in reversed(chain):
            if p.get('transform'):m=m@parse_transform(p.get('transform'))
        inv=np.linalg.inv(m);mats.append([round(float(v),10) for v in [inv[0,0],inv[1,0],inv[0,1],inv[1,1],inv[0,2],inv[1,2]]])
    return mats
def make_sheet(entries,dir,batch):
    # Nest source SVGs at their original viewBox, at 2 pixels per design unit.
    # Batch renders keep Inkscape startup costs small.
    tiles=[]; positions={};xx=yy=row=0;W=3400
    for g,n,a in entries:
        groups=DEFS[g][n]['outlines']
        x,y,w,h=a['viewBox'];pw,ph=max(16,round(w*2)),max(16,round(h*2))
        for only in [None,*range(len(groups))]:
            if xx+pw+4>W:xx=0;yy+=row+4;row=0
            positions[(g,n,only)]=(xx,yy,pw,ph)
            tiles.append(f'<svg x="{xx}" y="{yy}" width="{pw}" height="{ph}" viewBox="{x} {y} {w} {h}" preserveAspectRatio="none">{artwork(a,groups,only)}</svg>')
            xx+=pw+4;row=max(row,ph)
    H=yy+row
    path=dir/f'b{batch}.svg';png=dir/f'b{batch}.png'
    path.write_text(f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}">'+''.join(tiles)+'</svg>')
    subprocess.run(['inkscape',str(path),'--export-filename='+str(png)],check=True,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
    img=Image.open(png).convert('RGBA')
    return {key:np.array(img.crop((x,y,x+w,y+h))) for key,(x,y,w,h) in positions.items()}
def area_largest(mask):
    labs,n=label(mask);counts=np.bincount(labs.ravel());counts[0]=0
    if n==0:return None
    return binary_fill_holes(labs==counts.argmax())
def color_mask(p,k):
    rgb=p[:,:,:3].astype(int);target=np.array([int(COLORS[k][i:i+2],16) for i in [1,3,5]])
    # Hue rather than exact byte equality: antialiasing against the white
    # face is still the selected source path, not protected black ink.
    if k==0: chroma=(rgb[:,:,0]-rgb[:,:,1]>24)&(rgb[:,:,0]-rgb[:,:,2]>24)
    elif k==1: chroma=(rgb[:,:,2]-rgb[:,:,0]>24)&(rgb[:,:,2]-rgb[:,:,1]>24)
    elif k==2: chroma=(rgb[:,:,1]-rgb[:,:,0]>24)&(rgb[:,:,1]-rgb[:,:,2]>24)
    else: chroma=(rgb[:,:,0]-rgb[:,:,1]>24)&(rgb[:,:,2]-rgb[:,:,1]>24)
    return (p[:,:,3]>95)&chroma
def near_projection(points,loop):
    a=np.array(loop);z=np.roll(a,-1,axis=0);v=z-a;den=np.sum(v*v,axis=1)
    delta=points[:,None,:]-a[None,:,:];t=np.clip(np.sum(delta*v[None,:,:],axis=2)/np.maximum(den,1e-9),0,1)
    res=delta-t[:,:,None]*v[None,:,:];d2=np.sum(res*res,axis=2)
    i=np.argmin(d2,axis=1);return np.sqrt(d2[np.arange(len(i)),i]),i,t[np.arange(len(i)),i],v[i]
def coords(a,ps,pw,ph):
    x,y,w,h=a['viewBox'];return np.clip(((ps[:,0]-x)*pw/w).astype(int),0,pw-1),np.clip(((ps[:,1]-y)*ph/h).astype(int),0,ph-1)
def build(g,n,a,tiles):
    entry=DEFS[g][n];assert entry['source']==boundary.key(a)
    groups=entry['outlines'];whole=tiles[g,n,None];ph,pw=whole.shape[:2];x,y,w,h=a['viewBox'];pxscale=min(pw/w,ph/h)
    # All source ink not painted in the selected component's color is protected.
    masks=[color_mask(whole,k) for k in range(len(groups))]
    dark=(whole[:,:,3]>127)&(whole[:,:,:3].mean(axis=2)<175)
    # Each component keeps its own explicit source outline, even when another
    # path overlaps/hides part of the capsule. Hidden edges cannot make contacts.
    components=[]
    for k,group in enumerate(groups):
        alone=color_mask(tiles[g,n,k],k);filled=area_largest(alone)
        if filled is None:raise ValueError(f'{g}/{n} missing original outline {k}')
        ownership=filled
        # Open / multipart authored strokes may trace both sides of their own
        # ink ribbon. Use the explicitly designated complete glyph silhouette
        # as their shared arc coordinate, keeping source ownership independent.
        if group.get('boundary')=='silhouette':
            filled=area_largest(whole[:,:,3]>127)
            ownership=filled
        elif group.get('boundaryFaces'):
            # The author already supplied a filled capsule face, even where
            # its drawn stroke is open. Include that face in the reference
            # region; it closes the gap without creating any editable ink.
            assert set(group['boundaryFaces'])<=set(entry['facePaths'])
            filled=area_largest(tiles[g,n,k][:,:,3]>127)
        def trace_source(mask):
            return [[round(x+(float(i)-1)*w/pw,3),round(y+(float(j)-1)*h/ph,3)] for i,j in boundary.trace(mask)]
        loop=trace_source(filled)
        ownership_loop=loop if ownership is filled else trace_source(ownership)
        # Avoid selecting another authored stroke, including where a head or
        # infix joins the outline. Conservatively retain the junction.
        visible=masks[k];other=(dark&~np.logical_or.reduce(masks))|np.logical_or.reduce([m for i,m in enumerate(masks) if i!=k] or [np.zeros_like(visible)])
        guard=np.zeros((ph,pw),bool)
        for x0,y0,x1,y1 in group.get('protect',[]):
            guard[int(y0*ph):math.ceil(y1*ph),int(x0*pw):math.ceil(x1*pw)]=True
        other|=guard
        # An authored path can contain multiple subpaths or a fused seam.
        # In those paths only the principal outer perimeter may be selected.
        # Inward seams are protected before any arc is evaluated.
        # The image border is exterior too: a stroke clipped by the SVG
        # viewport must not look deep inside the filled region to the EDT.
        outside=distance_transform_edt(np.pad(ownership,1,constant_values=False))[1:-1,1:-1]/pxscale
        # Include the outside raster neighborhood in distance measurements.
        to_other=distance_transform_edt(~other)/pxscale if other.any() else np.full((ph,pw),1e6)
        to_visible=distance_transform_edt(~visible)/pxscale
        components.append(dict(loop=loop,ownership_loop=ownership_loop,visible=visible,other=other,outside=outside,to_other=to_other,to_visible=to_visible,group=group,runs=[]))
    # Subdivide original *linear* segments only. An interval is an explicit
    # immutable reference to two original knots or a linear fraction thereof.
    for ci,chain in enumerate(a['ink']['chains']):
        if len(chain)<2:continue
        pts=np.array(chain);d=np.linalg.norm(np.diff(pts[:,:2],axis=0),axis=1)
        samples=[];params=[];dirs=[]
        for i,length in enumerate(d):
            count=max(1,math.ceil(length/.65));ts=(np.arange(count)+.5)/count
            samples.extend(pts[i]+ts[:,None]*(pts[i+1]-pts[i]));params.extend((i+j/count,i+(j+1)/count) for j in range(count));dirs.extend([pts[i+1,:2]-pts[i,:2]]*count)
        ps=np.array(samples);ds=np.array(dirs);ix,iy=coords(a,ps,pw,ph);labels=np.full(len(ps),-1,int)
        for k,c in enumerate(components):
            # Actual source color grants permission. Distance from other ink
            # is a protective guard, never a permission to claim a different path.
            permitted=(c['to_visible'][iy,ix]<=.65)&(c['to_other'][iy,ix]>=ps[:,2]+.30)
            if not c['group'].get('perimeterOnly'):
                labels[permitted]=k
                continue
            permitted&=(c['outside'][iy,ix]<=ps[:,2]+1.25)
            if not permitted.any():continue
            ii=np.flatnonzero(permitted)
            dist,_,_,vv=near_projection(ps[ii,:2],c['ownership_loop'])
            dot=np.abs(np.sum(ds[ii]*vv,axis=1))/np.maximum(np.linalg.norm(ds[ii],axis=1)*np.linalg.norm(vv,axis=1),1e-7)
            # Guard inner branches that share the same filled source path.
            ok=(dist<=ps[ii,2]+1.25)&((dot>=.60) if c['group'].get('boundary')!='silhouette' else True)
            labels[ii[ok]]=k
        # Join contiguous intervals of the same component. Sources not
        # explicitly labelled outline remain solely in the protected component.
        start=0
        for i in range(1,len(labels)+1):
            if i==len(labels) or labels[i]!=labels[start]:
                k=labels[start]
                if k>=0:components[k]['runs'].append([ci,round(params[start][0],6),round(params[i-1][1],6)])
                start=i
    inv=inverse_groups(a)
    ink_hash=2166136261
    for chain in a['ink']['chains']:
        ink_hash=((ink_hash^len(chain))*16777619)&0xffffffff
        for point in chain:
            for v in point:ink_hash=((ink_hash^(round(v*1000)&0xffffffff))*16777619)&0xffffffff
    result={'inkHash':ink_hash,'outlines':[],'protectedPaths':entry['protectedPaths'],'facePaths':entry['facePaths']}
    for c in components:
        result['outlines'].append({'paths':c['group']['paths'],'loop':c['loop'],'runs':c['runs'],'inverse':{str(i):inv[i] for i in c['group']['paths']}})
    return entry['source'],result
def main():
    import sys
    entries=[(g,n,a) for g,G in CAT.items() for n,a in G.items()]
    selected=None
    if '--only' in sys.argv:
        selected=set(json.loads(Path(sys.argv[sys.argv.index('--only')+1]).read_text()))
        entries=[(g,n,a) for g,n,a in entries if g+'/'+n in selected]
    with tempfile.TemporaryDirectory() as d:
        d=Path(d);batches=[entries[i:i+12] for i in range(0,len(entries),12)]
        def work(arg):
            batch,items=arg;tiles=make_sheet(items,d,batch);return [build(g,n,a,tiles) for g,n,a in items]
        result=json.loads((Path('/tmp')/'glyph-component-data.json').read_text()) if selected else {}
        with ThreadPoolExecutor(max_workers=4) as pool:
            for i,res in enumerate(pool.map(work,enumerate(batches)),1):
                result.update(res);print(f'Batch {i}/{len(batches)}',flush=True)
    output=ROOT/'src/glyph-component-data.ts'
    output.write_text('/** Generated from the per-glyph source-path manifest. Never hand-edit this index. */\nimport type {GlyphComponentIndex} from "./glyph-components.js";\nexport const GLYPH_COMPONENT_DATA:GlyphComponentIndex='+json.dumps(result,separators=(',',':'))+';\n')
    # Diagnostic data for reviewing definitions separately from runtime.
    (Path('/tmp')/'glyph-component-data.json').write_text(json.dumps(result,separators=(',',':')))
    print('Prepared',len(result),'glyphs;',sum(len(o['runs']) for a in result.values() for o in a['outlines']),'outline runs',output.stat().st_size,'bytes')
if __name__=='__main__':main()
