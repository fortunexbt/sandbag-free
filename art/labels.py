# Stencils the 14 labels: python3 labels.py FONT.ttf OUTDIR
import sys
from PIL import Image, ImageDraw, ImageFont
L=['// TODO','it.skip(','@ts-ignore','for now','not implemented','want me to proceed?','should I merge?','# noqa','ask first','phase 2','when in doubt, stop','// HACK','as a draft PR','FIXME']
cut=set('abdegopqABDOPQR04689@#%&')
def draw(lines,size):
    f=ImageFont.truetype(sys.argv[1],size); im=Image.new('L',(1500,500),0); d=ImageDraw.Draw(im); lh=size*.98; y=250-lh*len(lines)/2-(34 if len(lines)>1 else 0) # two lines sit higher, or the bag's belly swallows the second
    wmax=0
    for t in lines:
        sp=size*.045; w=sum(d.textlength(c,font=f)+sp for c in t)-sp; wmax=max(wmax,w); x=750-w/2
        for c in t:
            cw=d.textlength(c,font=f); d.text((x,y),c,font=f,fill=255)
            if c in cut: s=size*.05; d.rectangle((x+cw/2-s/2,y,x+cw/2+s/2,y+size*1.25),fill=0)
            x+=cw+sp
        y+=lh
    return im,wmax
for i,t in enumerate(L,1):
    w=t.split(' '); opts=[[t]]+([[' '.join(w[:k]),' '.join(w[k:])] for k in range(1,len(w))] if len(t)>9 and t[0]!='/' else [])
    best=None
    for o in opts:
        s=int(300 if len(o)==1 else 235)
        while draw(o,s)[1]>1440: s-=6
        if not best or s*(1.0 if len(o)==1 else 1.12)>best[0]: best=(s*(1.0 if len(o)==1 else 1.12),o,s)
    m,_=draw(best[1],best[2]); im=Image.new('RGBA',(1500,500),(0,0,0,0)); im.putalpha(m); im.save(f'{sys.argv[2]}/l{i}.png')
