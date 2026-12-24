"""Author explicit head/neck/foot and vowel component definitions.
This registry is deliberately curated, not a runtime shape classifier.
Source keys and paths are checked by prepare-orientable-components.py.
"""
import json
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
c=json.loads((ROOT/'assets/catalog.json').read_text())
outline=json.loads((ROOT/'assets/glyph-outline-definitions.json').read_text())
out={g:{n:{'source':outline[g][n]['source'],'components':[]} for n in a} for g,a in c.items()}
def add(g,n,role,bearing,paths=None,cut=None,behind=False,interior=False):
    item={'role':role,'bearing':bearing,'placement':'interior' if interior else 'edge','behind':behind}
    if paths is not None:item['paths']=paths
    if cut is not None:item['cut']=cut
    out[g][n]['components'].append(item)
def frame(n,role,bearing,paths=None,cut=None,behind=False):add('containers',n,role,bearing,paths,cut,behind)
def word(n,role,bearing,paths=None,cut=None,behind=False):add('word-glyphs',n,role,bearing,paths,cut,behind)
for n in c['containers']:
    fam=n.split('-')[0]
    if fam=='e':frame(n,'head',90,list(range(8)),behind=True)
    elif fam=='lon':frame(n,'head',270 if n in ['lon-horizontal','lon-side-horizontal','lon-side-single-side','lon-single-side'] else 0,[2,3,4,5])
    elif fam=='o':frame(n,'head',270 if n in ['o-double-side','o-horizontal','o-narrow-side','o-single-side'] else 0,list(range(2,9)))
    elif fam in ['tan','tawa']:frame(n,'head',270 if n.endswith(('horizontal','side')) else 0,list(range(2,7 if fam=='tan' else 6)))
    elif fam=='kepeken':frame(n,'head',90 if n.endswith('side') else 0,cut=.455 if n.endswith('side') else .545)
    elif fam=='poka':frame(n,'head',270 if n.endswith(('horizontal','side')) else 0,cut={'poka-horizontal':.25,'poka-single-side':.36,'poka-single':.36,'poka-vertical':.25}[n])
    elif fam=='pi':frame(n,'neck',270 if n in ['pi-single','pi-vertical'] else 0,cut={'pi-single':.19,'pi-vertical':.50,'pi-single-up':.18,'pi-horizontal':.18,'pi-double':.115}[n])
    elif fam=='sama':frame(n,'head',270 if n.endswith(('horizontal','side')) else 0,cut={'sama-horizontal':.145,'sama-single-side':.222,'sama-single':.23,'sama-vertical':.15}[n])
    elif fam=='la':frame(n,'foot',180,cut={'la-single':.79,'la-vertical':.86,'la-horizontal':.74,'la-double':.86}[n])
    elif fam=='cartouche':frame(n,'foot',180,cut=.69 if n in ['cartouche-round','cartouche-square'] else .825)
# Bare versions of the same headed logograms; retain their actual source art.
word('e','head',90,list(range(8)),behind=True)
word('lon','head',45,[2,3,4,5])
# The bare lon head replaces the upper-right corner, leaving open original
# capsule paths. Complete that corner using the existing path endpoints
# with matching horizontal/vertical tangency.
out['word-glyphs']['lon']['components'][0]['bodyCompletion']={'paths':[0,1],'cubic':[105.026,14.77,137.43,14.77,163.69,37.15,163.69,64.77]}
word('o','head',0,list(range(2,9)))
word('tan','head',0,list(range(2,7)))
word('tawa','head',0,list(range(2,6)))
word('kepeken','head',0,cut=.57)
word('poka','head',0,cut=.54)
word('pi','neck',0,cut=.24)
word('sama','head',0,cut=.27)
word('la','foot',180,cut=.56)
# Other unmistakably separate projecting identifying heads. Internal artwork
# stays on the body, even if it overlaps the selected head geometry.
word('alasa','head',0,[2,3])
word('noka','head',0,list(range(6)),behind=True)
word('luka','head',90,[0,1],behind=True)
word('kili','head',315,[2,3])
word('pali','head',0,[2,3])
# Path 3 also contains the independent eye brow; only the two head rings move.
out['word-glyphs']['pali']['components'][0]['subpaths']={'3':[0,1]}
word('oko','head',45,[2,3,4,5])
word('jo','head',0,[3,4,5,6])
word('sijelo','head',0,[2,3,4,5])
# A named foot is also present on the cartouche-derived word.
word('nimi','foot',180,cut=.70)
# Vowels have explicitly separable end paths, not the consonant or final n.
native_i={'i':0,'k':0,'l':270,'m':0,'n':270,'p':180,'s':0,'w':180}
native_u={'u':0,'j':225,'k':0,'l':270,'m':0,'n':270,'p':225,'s':0,'t':180}
for n,a in c['syllables'].items():
    stem=n[:-1] if n.endswith('n') and len(n)>1 else n
    if not stem or stem[-1] not in 'iu':continue
    v=stem[-1];con=stem[0] if len(stem)>1 else v
    defs=outline['syllables'][n];paths=defs['protectedPaths'][-(1 if v=='i' else 2):]
    add('syllables',n,'vowel',(native_i if v=='i' else native_u)[con],paths,interior=True)
    # Several authored paths include a consonant stroke and a vowel in one
    # filled vector. Explicit subpaths prevent moving the consonant marks.
    selection={'li':[2,3,4],'lu':[2],'mi':[1,2,3],'mu':[1],
               'pi':[2,3,4],'pu':[2],'tu':[1],'wi':[1,2,3]}.get(stem)
    if selection:out['syllables'][n]['components'][0]['subpaths']={str(paths[0]):selection}
# Integrated identifying caps: only the stated shared outline/face path
# crosses the cut seam. The listed identifying paths move in full; all
# other original paths stay on the body (e.g. the nimi window).
for g,ns in out.items():
    for n,entry in ns.items():
        if not entry['components']:continue
        spec=entry['components'][0]
        if 'cut' not in spec:continue
        fam=n.split('-')[0]
        source=outline[g][n];allpaths=sorted(set(source['facePaths']+source['protectedPaths']+[i for o in source['outlines'] for i in o['paths']]))
        if fam=='sama':shared=[8,9]
        elif fam=='la':shared=[2,3] if g=='word-glyphs' else allpaths[-2:]
        else:shared=[0,1]
        spec['sharedPaths']=shared
        spec['paths']=[] if n=='nimi' or fam=='cartouche' else [i for i in allpaths if i not in shared]
        if n=='nimi':spec['bodyExtent']=.96

(ROOT/'assets/glyph-orientable-components.json').write_text(json.dumps(out,indent=2)+'\n')
print('Explicit definitions',sum(len(x['components']) for g in out.values() for x in g.values()),'of',sum(len(g) for g in out.values()),'glyph assets')
