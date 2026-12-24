"""Flatten original white vector faces for bounded nonlinear warping.
No runtime dependencies: this is catalog preparation using svgpathtools.
Black outlines keep the separate constant-radius ink representation.
"""
from pathlib import Path
from io import StringIO
import json, math
from svgpathtools import Document

CATALOG=Path(__file__).resolve().parents[1]/'assets'/'catalog.json'
WHITE={'#fff','#ffffff','white'}
def prop(e,name,default=''):
    style=dict(tuple(part.split(':',1)) for part in e.get('style','').split(';') if ':' in part)
    return style.get(name,e.get(name,default)).strip()
def convert(a):
    x,y,w,h=a['viewBox']
    doc=Document(StringIO('<svg xmlns="http://www.w3.org/2000/svg">'+a['markup']+'</svg>'))
    faces=[];rules=[]
    group_rule=prop(next(iter(doc.tree.getroot())),'fill-rule','nonzero')
    # Every white fill in the current source catalog is an explicit path/ellipse/circle.
    paths=doc.paths(path_filter=lambda e:prop(e,'fill').lower() in WHITE)
    for path in paths:
        loops=[]
        for part in path.continuous_subpaths():
            points=[]
            for seg in part:
                # Limit segment spacing in normalized coordinates (long straight
                # edges must also be subdivided before a nonlinear warp).
                length=seg.length(error=.05)
                count=max(1,min(1024,math.ceil(length/(max(w,h)/100))))
                for i in range(count):
                    p=seg.point(i/count)
                    points.append([round((p.real-x)/w,5),round((p.imag-y)/h,5)])
            if part:
                p=part[-1].end
                points.append([round((p.real-x)/w,5),round((p.imag-y)/h,5)])
            if len(points)>2:loops.append(points)
        if loops:
            faces.append(loops);rules.append(prop(path.element,'fill-rule',group_rule))
    a['faces']=faces;a['faceRules']=rules
def main():
    catalog=json.loads(CATALOG.read_text())
    for group in catalog.values():
        for a in group.values():convert(a)
    tmp=CATALOG.with_suffix('.json.tmp')
    tmp.write_text(json.dumps(catalog,separators=(',',':')));tmp.replace(CATALOG)
    print('Prepared white vector faces:',sum(len(a['faces']) for g in catalog.values() for a in g.values()))
if __name__=='__main__':main()
