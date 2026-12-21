"""4:3 still — native LUMA UI, a dedicated product arrangement, no cropping.
PowerShell: . .\env.ps1; & $py -B cover43.py
"""
from PIL import Image
import g,film
from render import surface,OUT

DEST=OUT/'LUMA-流光时钟-4比3封面.jpg'

def compose(canvas,scale):
    g.frame(canvas,100.35*g.B,False,scale)
    g.W=film.W=1600; g.H=film.H=1200; g.CX,g.CY=800,600; film.T=g.T
    pal=g.PALETTES[0]
    g.bg(k=.89,angle=-.36,light=.47)
    film.drift(pal,a=.8)
    cx,cy=1095,595
    g.glow(cx,cy,781,731,pal[1],.24)
    g.tickring(cx,cy,534,.47,g.T*1.5,whole=False)
    tm=20*3600+48*60+36.73
    g.phone('black',tm,cx-241,cy-7,287,17,-3,-10.5,shadow=.91,gloss=.115)
    g.phone('white',tm,cx+241,cy+18,287,-17,3,10.5,shadow=.9,gloss=.06)
    g.phone('face',tm,cx,cy,416,shadow=.91,gloss=.046)
    g.signature(336,357,67)
    g.txt('流光时钟',336,554,130,g.COOL,1.,'heavy',.056)
    g.txt('把闲置手机变成桌面时钟',336,731,44,g.WHITE,1.,'body',.052)

def render():
    width,height=3200,2400
    with surface(width,height) as (surf,fmt):
        compose(surf.getCanvas(),2)
        raw=bytearray(width*height*4)
        assert surf.readPixels(fmt,raw,width*4,0,0)
        img=Image.frombuffer('RGBA',(width,height),raw,'raw','RGBA',0,1).convert('RGB')
    img=img.resize((2560,1920),Image.Resampling.LANCZOS)
    img.save(DEST,quality=96,subsampling=0,optimize=True)
    with Image.open(DEST) as f:
        assert f.width*3==f.height*4;f.load()
        print(DEST,f.size,DEST.stat().st_size)
        f.thumbnail((1100,825),Image.Resampling.LANCZOS)
        f.save(OUT/'工程'/'验收'/'4比3封面预览.jpg',quality=94,subsampling=0)

if __name__=='__main__':render()
