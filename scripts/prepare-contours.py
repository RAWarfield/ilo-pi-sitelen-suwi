"""Derive compact optical layout masks from the vendored SVG artwork.
Run after prepare-ink.py. Requires Inkscape, Pillow, NumPy, SciPy.
Masks are layout metadata only; the rendered art is still vector SVG.
"""
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import base64, json, subprocess, tempfile
import numpy as np
from PIL import Image
from scipy.ndimage import distance_transform_edt

ROOT=Path(__file__).resolve().parents[1]
CATALOG=ROOT/'assets'/'catalog.json'
SIZE=48

def convert(item):
    group,name,a=item
    x,y,w,h=a['viewBox']
    scale=144/max(w,h)
    pw,ph=max(8,round(w*scale)),max(8,round(h*scale))
    with tempfile.TemporaryDirectory() as d:
        src=Path(d)/'source.svg'; img=Path(d)/'mask.png'
        src.write_text(f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" viewBox="{x} {y} {w} {h}">{a["markup"]}</svg>')
        subprocess.run(['inkscape',str(src),f'--export-width={pw}',f'--export-height={ph}',f'--export-filename={img}'],check=True,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
        rgba=np.asarray(Image.open(img).convert('RGBA'))
    alpha=rgba[:,:,3]>100
    dark=alpha&(rgba[:,:,:3].mean(axis=2)<150)
    # Distinguish internal detail from the permitted outer overlap band.
    # Compute distance in physical source pixels before normalizing the grid.
    depth=distance_transform_edt(np.pad(alpha,1))[1:-1,1:-1]
    detail=dark&(depth>=max(2,min(pw,ph)*.085))
    def resized(mask):
        return np.array(Image.fromarray((mask*255).astype('uint8')).resize((SIZE,SIZE),Image.Resampling.BOX))>50
    silhouette=resized(alpha)
    black=resized(dark)&silhouette
    protected=resized(detail)&black
    grid=silhouette.astype('uint8')+black.astype('uint8')+protected.astype('uint8')
    flat=grid.reshape(-1,4)
    packed=(flat[:,0]|(flat[:,1]<<2)|(flat[:,2]<<4)|(flat[:,3]<<6)).astype('uint8')
    if not silhouette.any():raise ValueError('Empty contour '+group+'/'+name)
    a['contour']={'size':SIZE,'data':base64.b64encode(packed.tobytes()).decode('ascii')}
    return group,name,a

def main():
    catalog=json.loads(CATALOG.read_text())
    entries=[(g,n,a) for g,data in catalog.items() for n,a in data.items()]
    with ThreadPoolExecutor(max_workers=6) as pool:
        for g,n,a in pool.map(convert,entries):catalog[g][n]=a
    tmp=CATALOG.with_suffix('.json.tmp');tmp.write_text(json.dumps(catalog,separators=(',',':')));tmp.replace(CATALOG)
    print('Prepared',len(entries),'contour masks')
if __name__=='__main__':main()
