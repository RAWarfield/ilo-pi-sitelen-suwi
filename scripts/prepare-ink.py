"""Build a deterministic variable-radius medial-axis vector representation of the
vendored path artwork. Original markup remains untouched. Regenerate after prepare-assets.py.
Requires Inkscape, Pillow, NumPy, SciPy, and scikit-image (0.26).
"""
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import json, math, subprocess, tempfile
import numpy as np
from PIL import Image
from skimage.morphology import medial_axis
from scipy.ndimage import gaussian_filter1d

ROOT=Path(__file__).resolve().parents[1]
CATALOG=ROOT/'assets'/'catalog.json'
def simplify(points,tol=.45):
    """Preserve both curvature and pen radius; no simplification across junctions."""
    if len(points)<=2:return points
    a=np.asarray(points[0]); b=np.asarray(points[-1]); ab=b[:2]-a[:2]
    p=np.asarray(points[1:-1]); den=np.dot(ab,ab)
    t=np.clip(((p[:,:2]-a[:2])@ab)/den,0,1) if den else np.zeros(len(p))
    delta=p-(a+t[:,None]*(b-a))
    error=np.maximum(np.linalg.norm(delta[:,:2],axis=1),np.abs(delta[:,2]))
    i=int(np.argmax(error))+1
    if error[i-1]<=tol:return [points[0],points[-1]]
    return simplify(points[:i+1],tol)[:-1]+simplify(points[i:],tol)
def trace(skeleton,dist):
    pixels=set(zip(*np.nonzero(skeleton)))
    adjacency={}
    for y,x in sorted(pixels):
        adj=[]
        for dy,dx in ((-1,0),(0,-1),(0,1),(1,0),(-1,-1),(-1,1),(1,-1),(1,1)):
            q=(y+dy,x+dx)
            if q not in pixels:continue
            # Do not create redundant triangle edges at orthogonal junctions.
            if dx and dy and ((y,x+dx) in pixels or (y+dy,x) in pixels):continue
            adj.append(q)
        adjacency[(y,x)]=adj
    visited=set(); chains=[]
    def edge(a,b):return (a,b) if a<b else (b,a)
    def walk(a,b):
        chain=[a,b];visited.add(edge(a,b))
        while len(adjacency[b])==2:
            c=next(q for q in adjacency[b] if q!=a)
            if edge(b,c) in visited:break
            chain.append(c);visited.add(edge(b,c));a,b=b,c
        return chain
    # First follow from endpoints and junctions, then closed loops.
    for p in sorted(pixels):
        if not adjacency[p]:chains.append([p])
        if len(adjacency[p])!=2:
            for q in adjacency[p]:
                if edge(p,q) not in visited:chains.append(walk(p,q))
    for p in sorted(pixels):
        for q in adjacency[p]:
            if edge(p,q) not in visited:chains.append(walk(p,q))
    return [simplify([(x+.5,y+.5,max(.45,float(dist[y,x])-.45)) for y,x in chain]) for chain in chains]
def smooth_chain(chain):
    """Smooth pixel-grid quantization at sub-vector-unit tolerance.
    Keep junction anchors exactly; local stroke radii retain slower source variation.
    Closed chains are filtered cyclically rather than introducing a seam.
    """
    if len(chain)<3:return chain
    pts=np.asarray(chain,dtype=float);d=np.linalg.norm(np.diff(pts[:,:2],axis=0),axis=1)
    arc=np.r_[0,np.cumsum(d)];total=arc[-1]
    if total<2:return chain
    loop=np.linalg.norm(pts[0]-pts[-1])<.001
    count=max(3,int(math.ceil(total/.45))+1)
    samples=np.linspace(0,total,count)
    values=np.column_stack([np.interp(samples,arc,pts[:,i]) for i in range(3)])
    if loop:
        body=values[:-1]
        smoothed=np.column_stack([gaussian_filter1d(body[:,i],2.2 if i<2 else 3.,mode='wrap') for i in range(3)])
        values=np.vstack([smoothed,smoothed[0]])
    else:
        smoothed=np.column_stack([gaussian_filter1d(values[:,i],2.2 if i<2 else 3.,mode='nearest') for i in range(3)])
        blend=np.minimum(1,np.minimum(samples,total-samples)/2.5)[:,None]
        values=values+(smoothed-values)*blend
    return [[round(float(v),3) for v in p] for p in simplify(values.tolist(),.25)]

def convert(item):
    group,name,a=item
    # Original comma-double contains an effectively infinite-radius arc
    # that causes some SVG renderers to discard its whole black outline.
    # Its exact limiting geometry is the straight segment to the same endpoint.
    if group=='containers' and name=='comma-double':
        a['markup']=a['markup'].replace('a9445916295861318 9445916295861318 0 0 0-7.707-.173','l-7.707-.173')
    x,y,w,h=a['viewBox']
    # 2 pixels per original vector unit, about 336px for a standard word.
    pw=max(16,round(w*2)); ph=max(16,round(h*2))
    with tempfile.TemporaryDirectory() as d:
        src=Path(d)/'source.svg';img=Path(d)/'ink.png'
        src.write_text(f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" viewBox="{x} {y} {w} {h}">{a["markup"]}</svg>')
        subprocess.run(['inkscape',str(src),f'--export-width={pw}',f'--export-height={ph}',f'--export-filename={img}'],check=True,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
        pixels=np.asarray(Image.open(img).convert('RGBA'))
    # Dark opaque source ink only; white artwork is retained separately as a knockout.
    black=(pixels[:,:,3]>127)&(pixels[:,:,:3].mean(axis=2)<128)
    if not black.any():raise ValueError('No ink in '+group+'/'+name)
    # Padding ensures edge-touching outlines have correct distances at the source bounds.
    sk,dist=medial_axis(np.pad(black,2),return_distance=True,rng=0)
    chains=trace(sk,dist);sx=w/pw;sy=h/ph
    # For word and syllable art retain original natural size. For the frames
    # use the shared nominal source glyph unit (168 design units = 100 output units),
    # not the length of an elongated frame variant. Punctuation is nominal too.
    reference=100/168 if group=='containers' else 100/max(w,h)
    ink_color=np.median(pixels[:,:,:3][black],axis=0).astype(int)
    color='#'+''.join(f'{i:02x}' for i in ink_color)
    a['ink']={'reference':round(reference,8),'color':color,'chains':[
        [[round(x+(px-2)*sx,3),round(y+(py-2)*sy,3),round(r*math.sqrt(sx*sy),3)] for px,py,r in chain]
        for chain in chains]}
    a['ink']['chains']=[smooth_chain(chain) for chain in a['ink']['chains']]
    return group,name,a
def main():
    import sys
    catalog=json.loads(CATALOG.read_text())
    entries=[(group,name,a) for group,data in catalog.items() for name,a in data.items()]
    if '--smooth-existing' in sys.argv:
        # Migration from the initial unsmoothed ink graph, without rerasterizing.
        for _,_,a in entries:a['ink']['chains']=[smooth_chain(chain) for chain in a['ink']['chains']]
    else:
        with ThreadPoolExecutor(max_workers=6) as pool:
            for i,(group,name,a) in enumerate(pool.map(convert,entries),1):
                catalog[group][name]=a
                if i%25==0:print(i,'/',len(entries),flush=True)
    tmp=CATALOG.with_suffix('.json.tmp');tmp.write_text(json.dumps(catalog,separators=(',',':')));tmp.replace(CATALOG)
    print('Prepared',len(entries),'ink graphs; bytes',CATALOG.stat().st_size,flush=True)
if __name__=='__main__':main()
