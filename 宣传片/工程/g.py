"""Shared vector, light, typography and projection utilities. Coordinates are design pixels."""
import skia as sk
import math, re, json, functools, random
import numpy as np
from pathlib import Path
from math import sin,cos,pi,exp,sqrt,radians,floor
from score import A, B, END, pulse_track
P=A/'plates'
UI=json.loads((P/'layout.json').read_text(encoding='utf8'))
levels=pulse_track()
cache=functools.lru_cache
R=sk.Rect.MakeXYWH
AA=sk.Paint.kStroke_Style
LINEAR=sk.SamplingOptions(sk.FilterMode.kLinear,sk.MipmapMode.kLinear)
WHITE='#f6f8ff';DARK='#080b15';ICE='#81eeff';LILAC='#cbb8ff'; MUTED='#b7c1dc'; WARM='#ffe0a2'
PALETTES=[u['palette'] for u in (UI['tone'+str(i)] for i in range(5))]
COOL=['#76faff','#9cc8ff','#cfacff','#f0a9ff'];GOLD=['#fff4cd','#ffcb86','#ff9894']

def cl(x):return max(0.,min(1.,x))
def ramp(a,b,x):return cl((x-a)/(b-a))
def sm(a,b,x):
    x=ramp(a,b,x);return x*x*(3.-2.*x)
def ease(a,b,x):
    x=ramp(a,b,x);return x*x*x*(10.-15.*x+6.*x*x)
def out(a,b,x):return 1.-(1.-ramp(a,b,x))**4
def expo(a,b,x):
    f=ramp(a,b,x);return 1. if f>=1. else (1.-2**(-8*f))/.99609375
def win(x,a,b,d=.56):return sm(a,a+d,x)*sm(b,b-d,x)
def mix(a,b,u):return a+(b-a)*u
def track(x,keys,fn=ease):
    if x<=keys[0][0]:return keys[0][1]
    for (a,v),(b,w) in zip(keys,keys[1:]):
        if x<=b:return mix(v,w,fn(a,b,x))
    return keys[-1][1]
@cache(256)
def rgb(c):
    if type(c)==int:return ((c>>16)&255,(c>>8)&255,c&255)
    c=c.lstrip('#'); c=c if len(c)==6 else ''.join(ch*2 for ch in c)
    return tuple(bytes.fromhex(c))
def tint(a,b,u):
    return '#%02x%02x%02x'%tuple(round(mix(x,y,cl(u))) for x,y in zip(rgb(a),rgb(b)))
def blendcols(a,b,u):return [tint(i,j,u) for i,j in zip(a,b)]
def col(c,alpha=1.):return sk.ColorSetARGB(int(255*cl(alpha)+.5),*rgb(c))
def linear(x,y,X,Y,colors,pts=None):
    return sk.GradientShader.MakeLinear([(x,y),(X,Y)],[col(*s) if isinstance(s,tuple) else col(s) for s in colors],pts)
def brush(c=WHITE,a=1.,sw=0,plus=False,blur=0):
    p=sk.Paint(AntiAlias=True)
    if isinstance(c,sk.Shader):p.setShader(c);p.setAlphaf(cl(a))
    else:p.setColor(col(c,a))
    if sw:p.setStyle(AA);p.setStrokeWidth(sw);p.setStrokeCap(sk.Paint.kRound_Cap);p.setStrokeJoin(sk.Paint.kRound_Join)
    if plus:p.setBlendMode(sk.BlendMode.kPlus)
    if blur>0:p.setMaskFilter(sk.MaskFilter.MakeBlur(sk.BlurStyle.kNormal_BlurStyle,blur))
    return p

def box(x,y,w,h,r,c,a=1.,sw=0,blur=0):
    if a>.001:cv.drawRoundRect(R(x,y,w,h),r,r,brush(c,a,sw,blur=blur))
def ball(x,y,r,c=WHITE,a=1.,sw=0,plus=False):
    if a>.001 and r>.001:cv.drawCircle(x,y,r,brush(c,a,sw,plus))
def strip(x,y,X,Y,c,a=1.,sw=1.,plus=False):
    if a>.001:cv.drawLine(x,y,X,Y,brush(c,a,sw,plus))
def glow(x,y,w,h,c,a=.35,add=True):
    if a<.002 or w<=0 or h<=0:return
    cv.save();cv.translate(x,y);cv.scale(w,h)
    shader=sk.GradientShader.MakeRadial((0,0),1.,[col(c,a),col(c,.64*a),col(c,.19*a),col(c,.032*a),col(c,0.)],[0.,.24,.56,.82,1.])
    cv.drawRect(R(-1,-1,2,2),brush(shader,plus=add));cv.restore()
def layer(alpha):
    if alpha>.998:cv.save()
    else:cv.saveLayer(None,brush('#ffffff',alpha))

def finish():cv.restore()
def image(im,x,y,w,h,a=1.,src=None):
    p=sk.Paint(AntiAlias=True,Alphaf=cl(a)); dst=R(x,y,w,h)
    if src:cv.drawImageRect(im,src,dst,LINEAR,p)
    else:cv.drawImageRect(im,dst,LINEAR,p)
@cache(18)
def plate(k):
    im=sk.Image.open(str(P/(k+'.png')))
    return im.makeRasterImage()

def face(f,alt):
    candidate=sk.Typeface.MakeFromFile(str(f)) if Path(f).exists() else None
    return candidate or sk.FontMgr.RefDefault().matchFamilyStyle(alt,sk.FontStyle.Bold())
U=Path.home()/'AppData/Local/Microsoft/Windows/Fonts';F=Path('C:/Windows/Fonts')
TYPES={'heavy':face(U/'Alibaba-PuHuiTi-Heavy.ttf','Noto Sans SC'),'bold':face(F/'Noto Sans SC Bold (TrueType).otf','Microsoft YaHei'),
    'body':face(F/'Noto Sans SC Medium (TrueType).otf','Microsoft YaHei'),'thin':face(F/'Noto Sans SC (TrueType).otf','Microsoft YaHei'),
    'latin':face(F/'segoeuib.ttf','Segoe UI'),'lite':face(F/'segoeuisl.ttf','Segoe UI'),'mono':face(F/'consola.ttf','Consolas'),
    'mark':face(U/'Montserrat-Black.ttf','Segoe UI')}
@cache(380)
def writing(s,typ,track):
    # Build at 1000 em, then scale the outlines instead of hinting each animated frame.
    font=sk.Font(TYPES[typ],1000);font.setSubpixel(True);font.setLinearMetrics(True)
    ids=font.textToGlyphs(s);widths=font.getWidths(ids);x=0;path=sk.Path()
    if any(not i for i in ids):print('Missing glyph:',s,typ)
    for m,wd in zip(ids,widths):
        shape=font.getPath(m)
        if shape is not None:path.addPath(shape,x,0)
        x+=wd+track*1000
    rect=path.computeTightBounds()
    return path,rect.left(),rect.centerY(),rect.width(),rect.height()

def txt(s,x,y,size,c=WHITE,a=1,typ='heavy',ls=.012,align=.5,limit=None,outline=0):
    path,left,cy,width,h=writing(s,typ,ls);sc=size/1000
    if limit:sc=min(sc,limit/width)
    if a>.001:
        cv.save();cv.translate(x-width*sc*align,y);cv.scale(sc,sc);cv.translate(-left,-cy)
        if type(c)==list:c=linear(left,cy-h/3,left+width,cy+h/3,c)
        cv.drawPath(path,brush(c,a,outline/sc));cv.restore()
    return width*sc

def reveal(s,x,y,size,pos,c=WHITE,a=1,typ='heavy',ls=.012,align=.5,limit=None):
    if pos<=0 or a<=0:return
    e=out(0,1,pos);cv.save();cv.clipRect(R(-W,y-.81*size,3*W,size*1.55),True)
    txt(s,x,y+(1-e)*size*1.38,size,c,a*sm(0,.49,pos),typ,ls,align,limit);cv.restore()
def logo(x,y,w,a=1,draw=1.,palette=None):
    if a<=.002:return
    cv.save();cv.translate(x,y);cv.scale(w/85.2,w/85.2);cv.translate(-62,-64)
    grad=linear(20,47,103,79,palette or PALETTES[0],[0,.4,.78,1]);
    for i,(u,v,X,Y) in enumerate([(25,70,35,50),(39,82,61,38),(59,90,81,46),(83,78,99,46)]):
        t=out(i*.12,.6+i*.12,draw)
        if t>0:strip(u,v,mix(u,X,t),mix(v,Y,t),grad,a*cl(t*4),11.2)
    cv.restore()

def signature(x,y,size=36,a=1,light=False,zh=False):
    unit=writing('LUMA','latin',.165)[3]/1000;span=size*(unit+1.88+(3.75 if zh else 0));left=x-span*.5
    logo(left+size*.7,y,size*1.36,a);c='#14182b' if light else WHITE
    txt('LUMA',left+size*1.88,y,size,c,a,'latin',.165,0)
    if zh:txt('流光时钟',left+size*(unit+2.41),y,size*.77,c,a,'bold',.073,0)

# The backgrounds are procedural: folded light through a thin film, with moving
# caustic highlights, edge falloff and a low-amplitude dither to prevent banding.
BACK=sk.RuntimeEffect.MakeForShader('''
uniform float2 res;
uniform float time;
uniform float3 pa;
uniform float3 pb;
uniform float3 pc;
uniform float3 pd;
uniform float4 mood;
float noise(float2 p){float3 z=fract(float3(p.xyx)*.1031);z+=dot(z,z.yzx+33.33);return fract((z.x+z.y)*z.z);}
float light(float2 z,float2 radius){z/=radius;return exp(-dot(z,z));}
half4 main(float2 xy){
 float2 uv=xy/res;float2 p=(xy-res*.5)/1080.;float t=time;
 float angle=mood.x;float k=mood.y; float lamp=mood.z;float white=mood.w;
 float2 q=float2(cos(angle)*p.x+sin(angle)*p.y,-sin(angle)*p.x+cos(angle)*p.y);
 float3 color=float3(.009,.013,.032)+float3(.006,.009,.015)*(1.-uv.y);
 color+=pa*light(p-float2(-.41,-.15+.24*sin(t*.42)),float2(.53,.45))*.087;
 color+=pc*light(p-float2(.37,.25+.13*cos(t*.57)),float2(.53,.52))*.142;
 color+=pb*light(q-float2(-.12,.04),float2(.79,.35))*.104;
 for(int i=0;i<3;i++){
  float f=float(i);float shift=t*(.34+.06*f)+f*2.2;
  float axis=sin(2.9*q.x+shift)*(.105+.024*f)+.19*sin(q.x*1.25+shift*.74)+.11*cos(shift*.47)+.25*(f-1.);
  float d=q.y-axis;float g=.32+.68*pow(.5+.5*cos(q.x*4.1+shift*1.8),2.0);
  float l=exp(-abs(d)*11.)*.2+exp(-abs(d)*(d>0.?150.:27.))*.35;
  l+=.46*exp(-abs(d)*550.);l+=.072*exp(-abs(d)*39.)*(.5+.5*cos(510.*d+q.x*1.2));
  float3 hue=mix(mix(pa,pb,smoothstep(-.72,.08,q.x)),mix(pc,pd,smoothstep(-.21,.66,q.x)),smoothstep(-.43,.3,q.x+sin(shift)*.12));
  color+=k*hue*l*g*(.86-f*.128);
 }
 float2 focus=p-float2(.11*sin(t*.41),.12);color+=lamp*light(focus,float2(.61,.54))*mix(pb,pc,.45)*.3;
 float vignette=1.-.44*dot(uv-.5,uv-.5);color*=vignette;
 float shade=.905+.055*sin(uv.x*2.6+uv.y*3.7+t*.39)-.09*length(uv-.5);
 color=mix(color,float3(shade,shade+.018,shade+.045)+color*.14,white);
 color+=(noise(floor(xy))-.5)*.011;return half4(color,1.);
}''')

def bg(pal=None,k=.55,angle=None,light=.04,white=0.,clock=None):
    pal=pal or PALETTES[0];u=sk.RuntimeShaderBuilder(BACK)
    for key,value in zip(('pa','pb','pc','pd'),pal):u.setUniform(key,[v/255 for v in rgb(value)])
    u.setUniform('res',[float(W),float(H)]);u.setUniform('time',float(T if clock is None else clock));u.setUniform('mood',[float(angle if angle is not None else (-.47 if V else -.31)),float(k),float(light),float(white)])
    cv.drawRect(R(0,0,W,H),brush(u.makeShader()))

def frame(canvas,sec,vertical,scale=1.):
    global cv,W,H,V,CX,CY,T,b,energy
    cv=canvas;V=vertical;W,H=(1080,1920) if V else (1920,1080);CX,CY=W/2,H/2;T=sec;b=T/B;energy=levels[round(sec*60)]
    cv.resetMatrix();cv.scale(scale,scale);cv.clear(sk.ColorBLACK)

# Projection of a machined rectangular device. The virtual lens is fixed when
# the shot changes from portrait to landscape; no photos of third-party hardware.
class Lens:
    def __init__(self,x,y,scale,yaw=0,pitch=0,roll=0,persp=2450):
        self.x,self.y,self.size,self.focus=x,y,scale,persp
        a,h,r=map(radians,[yaw,pitch,roll]);ca,sa,ch,sh,cr,sr=cos(a),sin(a),cos(h),sin(h),cos(r),sin(r)
        self.m0=(cr*ca,sr*ca,-sa);self.m1=(cr*sa*sh-sr*ch,sr*sa*sh+cr*ch,ca*sh);self.m2=(cr*sa*ch+sr*sh,sr*sa*ch-cr*sh,ca*ch)
    def plane(self,z=0,off=(0,0)):
        x,y=self.x+off[0],self.y+off[1];q=self.size;F=self.focus;l,m,n=self.m0,self.m1,self.m2
        g,h,i=-q*l[2]/F,-q*m[2]/F,1-q*n[2]*z/F
        return sk.Matrix.MakeAll(q*l[0]+x*g,q*m[0]+x*h,n[0]*q*z+x*i,q*l[1]+y*g,q*m[1]+y*h,n[1]*q*z+y*i,g,h,i)
    def at(self,px,py,z=0):
        p=self.plane(z).mapXY(px,py);return p.x(),p.y()
    def enter(self,z=0,off=(0,0)):
        cv.save();cv.concat(self.plane(z,off))

# Actual paths extracted from figures[] in the 1.8.0 app; all commands there
# use absolute coordinates. The counter forms are explicitly even-odd.
def outline(src):
    args=iter(re.findall(r'[A-Z]|-?(?:\d*\.)?\d+',src));p=sk.Path();p.setFillType(sk.PathFillType.kEvenOdd)
    def read(n):return [float(next(args)) for _ in range(n)]
    x=y=0
    for op in args:
        if op=='M':x,y=read(2);p.moveTo(x,y)
        elif op=='L':x,y=read(2);p.lineTo(x,y)
        elif op=='Q':a,b,x,y=read(4);p.quadTo(a,b,x,y)
        elif op=='C':a,b,c,d,x,y=read(6);p.cubicTo(a,b,c,d,x,y)
        elif op=='S':a,b=2*x-c,2*y-d;c,d,x,y=read(4);p.cubicTo(a,b,c,d,x,y)
        elif op=='H':x=read(1)[0];p.lineTo(x,y)
        elif op=='V':y=read(1)[0];p.lineTo(x,y)
        elif op=='Z':p.close()
        else:raise ValueError(op)
    return p
GLYPHS=[outline(s) for s in json.loads((P/'figures.json').read_text(encoding='utf8'))]

def tickring(x,y,r,a=.5,spin=0,pal=None,whole=True,n=120):
    if a<.001:return
    pal=pal or PALETTES[0];grad=linear(x-r,y-r*.25,x+r,y+r*.3,pal)
    cv.save();cv.translate(x,y);cv.rotate(spin)
    for i in range(n):
        ang=2*pi*i/n;co,si=sin(ang),-cos(ang);length=(.063 if i%10==0 else .035 if i%5==0 else .018)*r
        al=(.85 if i%10==0 else .46 if i%5==0 else .34)*a
        if not whole:al*=.5+.5*sin(ang*2+T*.58)
        strip(co*r,si*r,co*(r-length),si*(r-length),WHITE,al,2.8 if i%5==0 else 1.48)
    cv.restore();ball(x,y,r*1.035,grad,a*.24,1.)
    theta=T*(2*pi/60)+pi*.11
    xx=x+1.035*r*sin(theta);yy=y-1.035*r*cos(theta)
    glow(xx,yy,36,36,pal[0],a*.45);ball(xx,yy,5,pal[0],a)

def tap(x,y,dt,r=36,c='#dcfcff'):
    if dt<-.16 or dt>.61:return
    d=out(0,.59,dt);q=sm(-.16,0,dt)*sm(.39,.01,dt)
    ball(x,y,r*(.7-.42*q),c,q*.48);ball(x,y,r*(.53-.23*q),WHITE,q*.78,1.4)
    if dt>0:ball(x,y,r*(.21+1.04*d),c,(1-d)**.55*.87,2.65-d*1.45);glow(x,y,r*2,r*2,c,.22*(1-d))

# The renderer uses the three-frequency energy follower and the same family of
# interlaced curves as lights.js. The close-up increases the spatial resolution.
@cache(12)
def domain(n):
    x=np.linspace(0.,1.,n);return x,np.sin(x*pi)**1.72

def wave(x,y,w,h,palette=None,a=1.,macro=False,shift=0.,drive=1.):
    if a<.003:return
    pa,pb,pc,pd=palette or PALETTES[0];bas,mid,hi,t,dist=energy;t=t+shift
    bas*=drive;mid*=drive;hi*=drive
    u,env=domain(366 if macro else 139 if w<720 else 196)
    strength=env*(.72+.12*np.sin(6*u+t*.63)+.40*(bas*(1-u)+hi*u+mid*env)+.16*bas)
    m=u*pi*5.5-t+.86*np.sin(2*pi*u+t*.42);n=u*pi*6.35+t*.72+.47*np.cos(3*pi*u-t*.43)
    ripple=.09*np.cos(13*pi*u-t*1.6)+hi*.13*np.sin(u*42+t*3)
    curves=(strength*(.96*np.sin(m)+ripple),strength*(.72*np.sin(n+.7)+ripple),strength*(.87*np.cos(pi*u*4.5-t*.8+1.9)-ripple),strength*.39*np.sin(pi*u*7+t*.65))
    amp=min(w*(.154 if macro else .105),h*.415)
    grad=linear(x,y,x+w,y,[(pa,0.),(pa,.53),pa,pb,pc,pd,(pd,.55),(pd,0.)],[0,.09,.26,.46,.64,.76,.91,1])
    xx=(x+u*w).tolist();ym=y+h*.5
    def shape(off):
        yy=ym+amp*off/np.sqrt(1+.65*off**4)
        return sk.Path().addPoly(list(zip(xx,yy.tolist())),False)
    width=(w/1160 if macro else max(.71,w/1170))
    if macro:
        glow(x+w*.36,ym,w*.38,h*.64,pa,.12*a);glow(x+.64*w,ym,w*.35,h*.64,pc,.16*a)
    for j,k,count,op in [(0,1,52 if macro else 22,.31),(2,0,36 if macro else 15,.17),(1,3,25 if macro else 12,.14)]:
        p=brush(grad,op*a,.87*width,True)
        lines=sk.Path()
        for i in range(count):
            v=i*pi/count;f=.5-.5*cos(v)
            lines.addPath(shape(curves[j]*(1.-f)+curves[k]*f+.86*sin(v)*curves[3]))
        cv.drawPath(lines,p)
    for z,light in zip(curves,[1,.76,.58]):
        path=shape(z)
        for size,al in ([(65,.018),(34,.026),(17,.053),(7,.15),(2.8,.38),(1.5,.92)] if macro else [(22,.03),(10,.06),(4,.155),(1.5,.92)]):cv.drawPath(path,brush(grad,a*al*light,size*width,True))
    for i in range(157 if macro else 59):
        ix=int((i*.6180339887%1)*len(u));delay=i*5.72;power=(.5+.5*sin(t*1.85+delay))
        yy=ym+amp*(curves[0][ix]*.33+env[ix]*sin(i*49.742)*(.86+.27*sin(delay+t*.6))*(1.7 if macro else 1.))
        ball(xx[ix]+sin(t+delay)*w*.016,yy,width*(.32+.55*(1+sin(i*92))),grad,.84*a*power,plus=True)

@cache(4)
def perimeter(w,h):
    p=sk.Path();p.addRoundRect(R(8,8,w-16,h-16),26.,26.);return sk.PathMeasure(p,True,2.)

def trails(w,h,shift=0):
    path=perimeter(w,h);len0=path.getLength();bas,mid,hi,t,dist=energy
    for i in range(3):
        end=(dist+i/3+.027+shift)%1*len0
        for length,sw,alpha in [(.17,2,.2),(.088,2.3,.26),(.037,2.45,.51),(.012,2.5,.84)]:
            start=end-len0*length;p=sk.Path()
            if start<0:path.getSegment(len0+start,len0,p,True)
            path.getSegment(max(0,start),end,p,True)
            cv.drawPath(p,brush('#f2ffff',alpha*(.78+hi*.22),sw))

# Paper/ink rendering is separated so that the light and perspective can be
# evaluated at arbitrary sub-frame times, even in the very large macro shots.
def ink(n,color,flip=False,mono=False,a=1.,scale=1.,lift=0):
    if a<.001:return
    cv.save();cv.translate(40,60+lift);k=scale*(.84 if flip else 1.);cv.scale(k,k);cv.translate(-40,-60)
    grad=color if mono else linear(0,5,13,115,['#ffffff','#f3f8ff',tint('#ebf5ff',color,.27)],[0,.36,1])
    cv.drawPath(GLYPHS[int(n)],brush(grad,a));cv.restore()

def patch(im,coords):
    x,y,w,h=coords;pad=.02*h
    image(im,2.4,0,75.2,120,1,R((x+pad)*3,y*3,(w-pad*2)*3,h*3))

def flipcell(old,new,color,dt,im,coords,standalone=False):
    # Normalized to the same 80 x 120 viewBox used for all six glyphs.
    if standalone:
        box(2.4,2.2,75.2,120.,7.92,'#111729');patch(im,coords)
    if old==new or dt<0 or dt>=.437:
        ink(new if dt>=0 else old,color,True)
    else:
        def page(v,top,darkness,ratio=1.,leaf=False):
            if ratio<.005:return
            cv.save()
            if leaf:
                cv.translate(40,60);cv.scale(1.,ratio);cv.translate(-40,-60)
            cv.clipRect(R(1.,0 if top else 60,78.,60),False);patch(im,coords);ink(v,color,True)
            if darkness>0:box(2.4,0,75.2,120,7.92,'#020310',darkness)
            elif darkness<0:box(2.4,0,75.2,120,7.92,WHITE,-darkness)
            cv.restore()
        page(new,True,.46*(1-out(0,.235,dt)));page(old,False,.35*sm(0,.174,dt)+.52*sm(.15,.31,dt))
        if dt<.155:
            v=ramp(0,.155,dt)**1.64;page(old,True,.49*v,cos(pi*.5*v),True)
        else:
            q=ramp(.155,.437,dt);angle=track(q,[(0,90),(.58,0),(.76,10),(1.,0)],out)
            page(new,False,.55*(angle/90)-.042*exp(-((q-.58)/.072)**2),cos(radians(angle)),True)
    box(2.4,59.,75.2,2.6,.1,'#00000d',.25);box(2.4,60.65,75.2,.62,0,WHITE,.21);box(2.4,59.25,75.2,1.5,0,'#060815')

def digit(old,new,color,dt,mode,im,coords,mono=False,standalone=False):
    if mode=='flip':return flipcell(old,new,color,dt,im,coords,standalone)
    if old==new or dt>=.62 or dt<0:return ink(new if dt>=0 else old,color,mono=mono)
    cv.save();cv.clipRect(R(0,0,80,120),True)
    if mode=='roll':
        dy=120*expo(0,.49,dt);ink(old,color,mono=mono,lift=-dy);ink(new,color,mono=mono,lift=120-dy)
    elif mode=='fade':
        z=sm(0,.32,dt);q=out(.055,.545,dt);ink(old,color,mono=mono,a=1-z,scale=1.+.06*z);ink(new,color,mono=mono,a=q,scale=.94+.06*q)
    else:
        q=out(0,.175,dt);z=ramp(.075,.62,dt);m=1.-(1.-z)**4*cos(2.86*pi*z)
        ink(old,color,mono=mono,a=1.-q,scale=1-.45*q);ink(new,color,mono=mono,a=cl(m),lift=28.8*(1.-m),scale=.54+.46*m)
    cv.restore()

def hhmmss(t):
    t=floor(t)%86400;return f'{t//3600:02d}{t//60%60:02d}{t%60:02d}'
def screen(key,tm,taps=(),drive=1.,preview=None):
    spec=UI[key];w,h=spec['w'],spec['h'];im=plate(key);pal=spec['palette']
    image(im,0,0,w,h)
    if not spec['dialog']:
        old,new=hhmmss(tm-1),hhmmss(tm);dt=tm-floor(tm);mode=spec['mode'];mono=spec['style']!='glow'
        for i,coords in enumerate(spec['digits']):
            x,y,dw,dh=coords
            if dw<=0:continue
            cv.save();cv.translate(x,y);cv.scale(dw/80,dh/120)
            digit(old[i],new[i],pal[i//2],dt,mode,im,coords,mono);cv.restore()
        if not mono:
            wave(*spec['items']['#wave'],pal,drive=drive);trails(w,h)
    for target,dt in taps:
        if type(target)==str:
            x,y,ww,hh=spec['items'][target];xx,yy=x+ww/2,y+hh/2
        else:xx,yy=target
        tap(xx,yy,dt,32,pal[0] if spec['style']=='glow' else '#6fa8ff')

# Metal rails: 3D faces are projected independently. Highlights are long diffuse
# strips, limited to the frame and glass, never printed onto the original UI.
def phone(key,tm,x,y,width,yaw=0,pitch=0,roll=0,*,pivot=None,taps=(),gloss=.06,shadow=.77,drive=1.,lens=2450,cam=True):
    spec=UI[key];w,h=spec['w'],spec['h'];wide=spec['wide'];hw,hh=w*.5,h*.5
    if pivot is not None:
        base=Lens(0,0,width/w,yaw,pitch,roll,lens);dx,dy=base.at(pivot[0]-hw,pivot[1]-hh);x-=dx;y-=dy
    proj=Lens(x,y,width/w,yaw,pitch,roll,lens);X=-hw;Y=-hh
    def rect(d):return (X-d,Y-d,w+2*d,h+2*d,34+d)
    if shadow>0:
        proj.enter(-20,(0,27));box(*rect(10),'#000109',shadow*.61,blur=24);box(*rect(7),'#000107',shadow*.66,blur=6);cv.restore()
    specular=.19*sin(T*.63)+.1*sin(radians(roll))
    metal=['#555870','#f6f5ff','#a5acbd','#393e4b','#7b8093','#273042','#2a3349','#a5aed0','#ebf4ff','#555c7a','#24283d']
    stops=[0.,.049,.088,.15,.27,.36,.68,.8,.89,.96,1.]
    rail=linear(-hw,(-.87+specular)*hh,hw,(.98+specular)*hh,metal,stops)
    # Side keys face their corresponding edge in either orientation.
    proj.enter(-9)
    edge=linear(X-13,Y,hw+13,hh,['#c9d4e9','#4e5771','#c5d8ed','#202633','#a0b0d6'])
    for start,size in [(-226,99),(-89,60)]:
        if wide:box(start,Y-13,size,9,3,edge)
        else:box(hw+5,start,8.5,size,3,edge)
    cv.restore()
    depth=1 if abs(yaw)+abs(pitch)<6 else 8 if abs(yaw)+abs(pitch)<45 else 16
    for j in range(depth,-1,-1):
        proj.enter(-2.-j/depth*19);box(*rect(9.2+(sin(pi*j/depth)*.52)),rail)
        if j==depth:box(*rect(8.),'#191b29',.96)
        if j:box(*rect(9.+sin(pi*j/depth)*.52),'#070a12',.47-.25*sin(pi*j/depth))
        cv.restore()
    proj.enter()
    box(*rect(9.15),rail);box(*rect(8.69),WHITE,.61,.62);box(*rect(7.45),'#10131e');box(*rect(6.68),rail,.74);box(*rect(6.),'#010208');box(*rect(1.1),'#202533')
    cv.save();cv.clipRRect(sk.RRect.MakeRectXY(R(X,Y,w,h),34,34),True);cv.translate(X,Y)
    screen(key,tm,taps,drive)
    if cam:
        cx,cy=(15,hh) if wide else (hw,15)
        ball(cx,cy,5.21,'#05050a');ball(cx,cy,3.9,'#151823');ball(cx,cy,3.,'#050712');ball(cx-.65,cy-.81,1.27,'#181e36');ball(cx-1.,cy-1.,.61,'#57698b')
    cv.restore()
    if gloss>.0001:
        bx=-.26+sin(T*.92)*.41+yaw/165
        sheen=linear(X+w*bx,Y,hw+w*bx,Y+h*.6,[(WHITE,.92),(WHITE,.26),(WHITE,.017),(WHITE,.75),(WHITE,.1),(WHITE,0)],[0,.28,.52,.533,.79,1.])
        box(*rect(5.85),sheen,gloss)
    box(*rect(5.7),linear(X,Y,hw,hh,[('#fff',.55),('#fff',0),('#fff',0),('#fff',.3)]),.92,.69)
    cv.restore();return proj

# Enlarge a pair of real cells without rasterizing the vector ink.
def bigpair(num,dt,x,y,height,mode='flip',yaw=0,pitch=0,roll=0,inkgroup=2,fade=1.):
    if fade<.001:return
    proj=Lens(x,y,height/120,yaw,pitch,roll,2600);proj.enter();spec=UI['face'];im=plate('face')
    new=f'{num%60:02d}';old=f'{(num-1)%60:02d}'
    for i in range(2):
        cv.save();cv.translate((i-1)*80,-60)
        if mode=='flip':
            box(2.6,3.,75.,120.,8,'#00010c',.83,blur=4.2);box(2.75,2.,74.5,120.,7.96,'#272c49')
        digit(old[i],new[i],spec['palette'][inkgroup],dt,mode,im,spec['digits'][i],False,True)
        cv.restore()
    cv.restore()

# Fragment version of the same pattern – avoids the CPU stroke tessellation on
# moving perspective surfaces. The CPU path remains a portable reference.
wave_reference=wave
WAVE=sk.RuntimeEffect.MakeForShader('''
uniform float4 au;
uniform float2 size;
uniform float2 scale;
uniform float3 a;
uniform float3 b;
uniform float3 c;
uniform float3 d;
float4 shape(float x) {
 float bass=au.x;float mid=au.y;float high=au.z;float t=au.w;float pi=3.14159265;
 float env=pow(max(.0,sin(x*pi)),1.72);
 float str=env*(.72+.12*sin(6.*x+t*.63)+.4*(bass*(1.-x)+high*x+mid*env)+.16*bass);
 float ph=x*pi*5.5-t+.86*sin(pi*x*2.+t*.42);
 float ph2=x*pi*6.35+t*.72+.47*cos(pi*x*3.-t*.43);
 float r=.09*cos(13.*pi*x-t*1.6)+high*.13*sin(x*42.+t*3.);
 return str*float4(.96*sin(ph)+r,.72*sin(ph2+.7)+r,.87*cos(pi*x*4.5-t*.8+1.9)-r,.39*sin(pi*x*7.+t*.65));
}
float limit(float x){return x*inversesqrt(1.+.65*x*x*x*x);}
float ray(float y,float q,float del,float amp,float wd){
 float dz=abs(y-limit(q)*amp)*inversesqrt(1.+del*del)/wd;
 return .88*exp(-1.49*dz*dz)+.36*exp(-.52*dz)+.085*exp(-.164*dz)+.024*exp(-.072*dz);
}
half4 main(float2 p){
 float x=p.x/size.x;float yy=p.y-size.y*.5;float ampl=scale.x;float w=scale.y;
 float4 v=shape(x);float4 g=(shape(x+1./size.x)-v)*ampl;
 float3 rgb=mix(mix(a,b,smoothstep(.26,.46,x)),mix(c,d,smoothstep(.64,.76,x)),smoothstep(.46,.64,x));
 float edge=min(smoothstep(0.,.255,x),smoothstep(1.,.75,x));
 float sum=.0;
 for(int j=0;j<3;j++){
  float4 q=(j==0)? v.xyzw : ((j==1)? v.zxyw : v.ywxw);
  float4 z=(j==0)? g.xyzw : ((j==1)? g.zxyw : g.ywxw);
  float l=.0;
  for(int i=0;i<28;i++){
   float ph=(float(i)+.32)*.1121997376;
   float3 abc=float3(.5+.5*cos(ph),.5-.5*cos(ph),.86*sin(ph));
   float r=dot(q.xyw,abc);float dy=dot(z.xyw,abc);
   float dd=(yy-limit(r)*ampl)*inversesqrt(1.+dy*dy)/w;
   l+=max(0.,1.-abs(dd)*1.45);
  }
  sum+=l*((j==0)?.26:((j==1)?.119:.067));
 }
 sum+=ray(yy,v.x,g.x,ampl,w)+.72*ray(yy,v.y,g.y,ampl,w)+.5*ray(yy,v.z,g.z,ampl,w);
 return half4(half3(rgb*sum*edge),half(min(1.,sum*edge)));
}''')

def wave(x,y,w,h,palette=None,a=1.,macro=False,shift=0.,drive=1.):
    if a<.003:return
    pal=palette or PALETTES[0];bas,mid,hi,t,dist=energy;t+=shift
    amp=min(w*(.161 if macro else .105),h*.415);line=w/1030 if macro else max(.74,w/1170)
    cv.save();cv.translate(x,y);u=sk.RuntimeShaderBuilder(WAVE)
    u.setUniform('size',[float(w),float(h)]);u.setUniform('au',[bas*drive,mid*drive,hi*drive,t]);u.setUniform('scale',[amp,line])
    for s,c in zip('abcd',pal):u.setUniform(s,[v/255 for v in rgb(c)])
    if macro:
        glow(.33*w,.49*h,.45*w,.6*h,pal[0],.13*a);glow(.68*w,.52*h,.42*w,.6*h,pal[2],.18*a)
    cv.drawRect(R(0,0,w,h),brush(u.makeShader(),a,plus=True))
    grad=linear(0.,0.,w,0.,[(pal[0],0),pal[0],pal[1],pal[2],pal[3],(pal[3],0)],[0,.25,.45,.65,.78,1.])
    for i in range(165 if macro else 55):
        xx=i*.6180339887%1;delay=i*5.72;power=.5+.5*sin(t*1.85+delay)
        yy=h*.5+amp*sin(xx*pi)**1.72*(sin(i*49.742)*(.86+.27*sin(delay+t*.6))*(1.72 if macro else 1.)+.23*sin(xx*17.-t))
        ball(xx*w+sin(t+delay)*w*.016,yy,line*(.32+.51*(1+sin(i*92))),grad,.85*a*power,plus=True)
    cv.restore()
