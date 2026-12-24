"""Build isolated vector parts from the authored component registry.
No runtime geometry classification, variant switching, or edits to the base catalog.
Integrated heads are split on a reviewed source-coordinate seam; the body
receives a closure across the source face at that seam. The original is still
used verbatim when no orientation change is requested.
"""
from pathlib import Path
import json, math, sys, tempfile, importlib.util, copy
from concurrent.futures import ThreadPoolExecutor
import xml.etree.ElementTree as ET
from svgpathtools import parse_path
from svgpathtools.parser import parse_transform
import numpy as np
ROOT=Path(__file__).resolve().parents[1]
def module(name):
    spec=importlib.util.spec_from_file_location(name,ROOT/'scripts'/f'{name}.py')
    m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m);return m
ink=module('prepare-ink');contour=module('prepare-contours');boundary=module('prepare-meld-boundaries');parts=module('prepare-glyph-components')
cat=json.loads((ROOT/'assets/catalog.json').read_text())
manifest=json.loads((ROOT/'assets/glyph-orientable-components.json').read_text())
outline=json.loads((ROOT/'assets/glyph-outline-definitions.json').read_text())
TAGS={'path','rect','ellipse','circle','polygon','polyline','line'}
def source_elements(root):
    parents={c:p for p in root.iter() for c in p}
    def in_defs(e):
        while e in parents:
            e=parents[e]
            if e.tag in ['defs','clipPath','mask']:return True
        return False
    return [e for e in root.iter() if e.tag in TAGS and not in_defs(e)],parents
# For generated clipped source parts, the existing source-path color pass
# must ignore the clip geometry itself. It is not artwork.
def artwork(a,groups,only=None):
    root=ET.fromstring('<svg>'+a['markup']+'</svg>');elems,parents=source_elements(root)
    membership={i:k for k,g in enumerate(groups) for i in g['paths']}
    import re
    for i,e in enumerate(elems):
        if only is not None and membership.get(i)!=only and i not in groups[only].get('boundaryFaces',[]):
            parents[e].remove(e);continue
        color=parts.COLORS[membership[i]] if i in membership else '#000000'
        for attr in ['fill','stroke','style']:
            if attr in e.attrib:e.set(attr,re.sub(r'#[0-9a-fA-F]{3,8}\b',lambda m:m[0] if m[0].lower() in ['#fff','#ffffff'] else color,e.get(attr)))
    return ''.join(ET.tostring(e,encoding='unicode') for e in root)
parts.artwork=artwork
def inverse_groups(a):
    r=ET.fromstring('<svg>'+a['markup']+'</svg>');elems,parents=source_elements(r);out=[]
    for e in elems:
        chain=[];p=parents.get(e)
        while p is not None:
            chain.append(p);p=parents.get(p)
        m=np.eye(3)
        for p in reversed(chain):
            if p.get('transform'):m=m@parse_transform(p.get('transform'))
        q=np.linalg.inv(m);out.append([round(float(v),10) for v in [q[0,0],q[1,0],q[0,1],q[1,1],q[0,2],q[1,2]]])
    return out
parts.inverse_groups=inverse_groups
def clip_polygon(points,axis,cut,low):
    def ok(p):return p[axis]<=cut+1e-8 if low else p[axis]>=cut-1e-8
    result=[]
    if not points:return result
    a=points[-1]
    for b in points:
        if ok(a)!=ok(b):
            t=(cut-a[axis])/(b[axis]-a[axis]);result.append([a[i]+(b[i]-a[i])*t for i in range(2)])
        if ok(b):result.append(b)
        a=b
    return result
def seam_intersections(loops,axis,cut):
    out=[]
    for loop in loops:
        a=loop[-1]
        for b in loop:
            if (a[axis]<=cut<b[axis]) or (b[axis]<=cut<a[axis]):
                t=(cut-a[axis])/(b[axis]-a[axis]);out.append(a[1-axis]+(b[1-axis]-a[1-axis])*t)
            a=b
    return sorted(out)
def ink_hash(a):
    h=2166136261
    for c in a['ink']['chains']:
        h=((h^len(c))*16777619)&0xffffffff
        for p in c:
            for v in p:h=((h^(round(v*1000)&0xffffffff))*16777619)&0xffffffff
    return h
def generate(g,name,a,spec):
    entry=outline[g][name];root=ET.fromstring('<svg>'+a['markup']+'</svg>');elems,_=source_elements(root)
    n=len(elems);orig_paths=set(range(n));face_ids=entry['facePaths'];assert len(face_ids)==len(a['faces']),(g,name,face_ids,len(a['faces']))
    x,y,w,h=a['viewBox'];cut=spec.get('cut');native=spec['bearing'];axis=0 if native in [90,270] else 1;head_low=native in [0,270]
    shared=set(spec.get('sharedPaths',[]))
    head_paths=set(spec.get('paths',[]))|shared
    body_paths=(orig_paths-head_paths)|shared|{int(i) for i in spec.get('subpaths',{})}
    selected={'body':body_paths,'head':head_paths};result={}
    def fragment(keep,role):
        r=copy.deepcopy(root);elements,parents=source_elements(r)
        for i,e in enumerate(elements):
            if i not in keep:parents[e].remove(e)
            elif str(i) in spec.get('subpaths',{}):
                segments=parse_path(e.get('d')).continuous_subpaths();indices=set(spec['subpaths'][str(i)])
                assert indices and max(indices)<len(segments)
                e.set('d',' '.join(p.d() for j,p in enumerate(segments) if (j in indices)==(role=='head')))
            if role=='body' and i in spec.get('bodyCompletion',{}).get('paths',[]):
                p=spec['bodyCompletion']['cubic']
                e.set('d',e.get('d')+' C'+' '.join(map(str,p[2:]))+'Z')
        return ''.join(ET.tostring(e,encoding='unicode') for e in r)
    for role in ['body','head']:
        keep=selected[role];low=head_low if role=='head' else not head_low
        face_polys=[];face_rules=[]
        for j,(path_id,face) in enumerate(zip(face_ids,a['faces'])):
            if path_id not in keep:continue
            loops=[[list(p) for p in loop] for loop in face]
            if role=='body' and path_id in spec.get('bodyCompletion',{}).get('paths',[]):
                controls=np.array(spec['bodyCompletion']['cubic']).reshape(4,2)
                pts=[]
                for t in np.linspace(0,1,25)[1:]:
                    A,B,C,D=controls;q=(1-t)**3*A+3*(1-t)**2*t*B+3*(1-t)*t*t*C+t**3*D
                    pts.append([(q[0]-x)/w,(q[1]-y)/h])
                loops[0].extend(pts)
            if cut is not None and path_id in shared:loops=[clip_polygon(l,axis,cut,low) for l in loops];loops=[l for l in loops if len(l)>2]
            if loops:face_polys.append(loops);face_rules.append(a['faceRules'][j])
        remap={old:new for new,old in enumerate(sorted(keep))}
        closure=None;extraFace=None
        if cut is None:
            markup=fragment(keep,role)
        else:
            if axis==0:rx,ry,rw,rh=(x,y,w*cut,h) if low else (x+w*cut,y,w*(1-cut),h)
            else:rx,ry,rw,rh=(x,y,w,h*cut) if low else (x,y+h*cut,w,h*(1-cut))
            defs=f'<defs><clipPath id="component-clip"><rect x="{rx}" y="{ry}" width="{rw}" height="{rh}"/></clipPath></defs>'
            # Preserve original paint sequence; only the explicitly shared
            # source paths use the cut, never independent marks or infixes.
            runs=[]
            for i in sorted(keep):
                clipping=i in shared
                if not runs or runs[-1][0]!=clipping:runs.append((clipping,set()))
                runs[-1][1].add(i)
            markup=defs+''.join((f'<g clip-path="url(#component-clip)">{fragment(ids,role)}</g>' if clipping else fragment(ids,role)) for clipping,ids in runs)
            # Cut the shared white capsule face only, not a decorative pocket.
            biggest=max((loop for path_id,face in zip(face_ids,a['faces']) if path_id in shared for loop in face),
                        key=lambda p:abs(sum(u[0]*v[1]-u[1]*v[0] for u,v in zip(p,p[1:]+p[:1]))))
            xs=seam_intersections([biggest],axis,cut)
            assert len(xs)>=2,(g,name,cut,'missing attachment seam')
            t0,t1=xs[0],xs[-1]
            def local(t,p):
                q=[0.,0.];q[axis]=p;q[1-axis]=t;return q
            def coord(q):return f'{x+q[0]*w} {y+q[1]*h}'
            A=local(t0,cut);B=local(t1,cut)
            stroke=' fill="none" stroke="#231F20" stroke-width="6.667" stroke-linecap="round" stroke-linejoin="round"/>'
            if role=='head':
                # Close the cut cap, so a moved component has a usable
                # attachment edge even on a different body curvature.
                markup+=f'<path d="M{coord(A)}L{coord(B)}"'+stroke
            else:
                edge=cut
                # Maintain the original usable interior when the source
                # foot/head is integrated into the capsule's white face.
                if a.get('inner'):
                    inner=a['inner']
                    edge=min(cut,max(.02,inner[axis]-.035)) if head_low else max(cut,min(.98,inner[axis]+inner[axis+2]+.035))
                if 'bodyExtent' in spec:edge=spec['bodyExtent']
                if abs(edge-cut)>1e-6:
                    primaryDim=[w,h][axis];crossDim=[h,w][axis]
                    depth=abs(edge-cut)*primaryDim
                    radius=min(depth*.90,(t1-t0)*crossDim*.11)
                    rp=radius/primaryDim;rt=radius/crossDim
                    sign=-1 if head_low else 1;near=edge-sign*rp
                    path=[A,local(t0,near)]
                    for i in range(1,7):
                        th=math.pi-(math.pi/2)*i/6
                        path.append(local(t0+rt+rt*math.cos(th),near+sign*rp*math.sin(th)))
                    path.append(local(t1-rt,edge))
                    for i in range(1,7):
                        th=math.pi/2-(math.pi/2)*i/6
                        path.append(local(t1-rt+rt*math.cos(th),near+sign*rp*math.sin(th)))
                    path.append(B)
                    d='M'+'L'.join(coord(q) for q in path)
                    # Put the extension below the authored body artwork,
                    # including any independent inner window or marks.
                    markup=f'<path d="{d}Z" fill="#FFF"/><path d="{d}"'+stroke+markup
                    face_polys.insert(0,[path]);face_rules.insert(0,'nonzero')
                    remap={k:v+2 for k,v in remap.items()};closure=1;extraFace=0
                else:
                    closure=len(keep)
                    markup+=f'<path d="M{coord(A)}L{coord(B)}"'+stroke
        made={'id':a['id'] if role=='body' else a['id']+'-component-0','width':w,'height':h,'viewBox':[x,y,w,h],'markup':markup,'faces':face_polys,'faceRules':face_rules}
        if role=='body' and a.get('inner'):made['inner']=a['inner']
        _,_,made=ink.convert((g,name+'-'+role,made));made['ink']['reference']=a['ink']['reference']
        # Tight bounds for the movable component, retaining source coordinate
        # system and converting its flattened white faces to the new viewBox.
        if role=='head':
            ps=[(px-r,py-r,px+r,py+r) for ch in made['ink']['chains'] for px,py,r in ch]
            for face in face_polys:
                for loop in face:
                    ps.extend((x+u*w,y+v*h,x+u*w,y+v*h) for u,v in loop)
            l=min(p[0] for p in ps)-.25;t=min(p[1] for p in ps)-.25;r=max(p[2] for p in ps)+.25;b=max(p[3] for p in ps)+.25
            made.update(width=r-l,height=b-t,viewBox=[l,t,r-l,b-t])
            made['faces']=[[[[(x+u*w-l)/(r-l),(y+v*h-t)/(b-t)] for u,v in loop] for loop in face] for face in face_polys]
        _,_,made=contour.convert((g,name+'-'+role,made))
        _,loop=boundary.convert(made)
        made['component']={'role':role,'boundary':loop}
        if role=='body':
            # Recompile only the explicitly selected original outline paths.
            groups=[]
            for o in entry['outlines']:
                paths=[remap[i] for i in o['paths'] if i in remap]
                if closure is not None and not groups:paths.append(closure)
                if not paths:continue
                groups.append({'paths':paths,'boundary':'silhouette',**{k:o[k] for k in ['protect','perimeterOnly'] if k in o}})
            if not groups and closure is not None:groups=[{'paths':[closure],'boundary':'silhouette'}]
            # Definitions for body-only capsule art can reserve every ink
            # interval; otherwise the existing source-color ownership pass
            # protects interior art and all unselected paths.
            allpaths=set(i for o in groups for i in o['paths'])
            protected=[remap[i] for i in entry['protectedPaths'] if i in remap]
            # Clipped integrated art only retains a cropped piece of the
            # original protected identifying strokes; reserve it as before.
            bd={'source':boundary.key(made),'outlines':groups,'protectedPaths':protected,'facePaths':([extraFace] if extraFace is not None else [])+[remap[i] for i in face_ids if i in remap]}
            result['bodyDefinition']=bd
        result[role]=made
    return manifest[g][name]['source'],{**spec,'body':result['body'],'head':result['head']},result['bodyDefinition'],g,name
def main():
    selected=set(sys.argv[2:]) if '--only' in sys.argv else None
    entries=[]
    for g,ns in manifest.items():
        for n,d in ns.items():
            assert d['source']==boundary.key(cat[g][n]),(g,n)
            if d['components'] and (not selected or g+'/'+n in selected):entries.append((g,n,cat[g][n],d['components'][0]))
    p=ROOT/'src/orientable-component-data.ts'
    data=json.loads(p.read_text().split('OrientableComponentIndex=',1)[1].rstrip(';\n')) if selected else {};body_entries=[]
    with ThreadPoolExecutor(max_workers=6) as pool:
        for i,(key,spec,bd,g,n) in enumerate(pool.map(lambda args:generate(*args),entries),1):
            data[key]=spec;parts.DEFS[g][n]=bd;body_entries.append((g,n,spec['body']))
            if i%10==0:print('Separated',i,'/',len(entries),flush=True)
    # Component geometry is generated independently, but meld uses exactly the
    # same source-path ownership algorithm as the original artwork.
    with tempfile.TemporaryDirectory() as directory:
        batches=[body_entries[i:i+8] for i in range(0,len(body_entries),8)]
        def batch(args):
            i,items=args
            tiles=parts.make_sheet(items,Path(directory),i)
            return [(manifest[g][n]['source'],parts.build(g,n,a,tiles)[1]) for g,n,a in items]
        with ThreadPoolExecutor(max_workers=4) as pool:
            for i,bs in enumerate(pool.map(batch,enumerate(batches)),1):
                for key,definition in bs:
                    data[key]['body']['component']['outline']=definition
                print('Body outline ownership',i,'/',len(batches),flush=True)
    p=ROOT/'src/orientable-component-data.ts'
    p.write_text('/** Generated from the explicit orientation registry. */\nimport type {OrientableComponentIndex} from "./head-components.js";\nexport const ORIENTABLE_COMPONENT_DATA:OrientableComponentIndex='+json.dumps(data,separators=(',',':'))+';\n')
    print('Prepared',len(data),'independently orientable components',p.stat().st_size,'bytes')
if __name__=='__main__':main()
