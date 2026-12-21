"""LUMA / 闲着的手机，变成桌上的时钟。
Time is in musical beats. Two separately blocked cameras, not a crop.
"""
from g import *
import g

# Consistent positions for the wordmark, with room for short-video UI.
def heading(a=1.,light=False):
    if V:signature(540,146,36,a,light,True)
    else:signature(260,107,31,a,light,True)

def drift(pal=None,a=1.,num=66):
    pal=pal or PALETTES[0]
    for i in range(num):
        xx=((i*.6180339887+T*.005*(1.+sin(i*71)))%1)*W;yy=H*((i*.3589567-T*.012+sin(i+T*.42)*.018)%1)
        amp=(.5+.5*sin(i*23+T*(.91+.39*sin(i))))**2;size=(.5+.5*cos(20*i))**4
        ball(xx,yy,.52+size*1.78,pal[i%4],a*.62*amp,plus=True)
        if size>.72:glow(xx,yy,17,17,pal[i%4],a*amp*.16)

def flash(t,amp=.5,pal=None):
    if abs(b-t)>.79:return
    p=pal or PALETTES[0];s=amp*exp(-((b-t)/.202)**2)
    glow(CX,CY,W*.9,H*.71,p[1],s);glow(CX,CY,W*.72,H*.16,WHITE,s*.5)

def studio(y,q=1.,pal=None,light=False):
    if q<.01:return
    pal=pal or PALETTES[0]
    # A reflected horizon with a broad penumbra under the product.
    glow(W*.35,y,W*.58,218,pal[0],.12*q);glow(W*.68,y,W*.6,285,pal[-1],.18*q)
    glow(CX,y,W*.56,58,'#02030c',.93*q,False)
    glow(CX,y+4,W*.48,12,'#000005',q,False)
    shader=linear(0,y,W,y,[(pal[0],0),pal[0],pal[1],pal[2],pal[3],(pal[3],0)],[0.,.12,.37,.63,.88,1.])
    strip(0,y,W,y,shader,q*.21,1.2,True)
    if not light:
        for j in range(3):glow((.26+.24*j)*W,y+6,W*.19,16,pal[j+1],.13*q)

def reflection(key,tm,x,y,width,top,alpha=.42):
    if alpha<.01:return
    w,h=UI[key]['w'],UI[key]['h'];s=width/w
    cv.save();cv.clipRect(R(0,top,W,H-top),True);cv.saveLayer(None,None)
    cv.save();cv.translate(x-width*.5,top+4+h*s*.88);cv.scale(s,-s*.88)
    cv.clipRRect(sk.RRect.MakeRectXY(R(0,0,w,h),33,33),True);screen(key,tm);cv.restore()
    p=brush(linear(0,top,0,top+width*.17,[(WHITE,.98),(WHITE,.41),(WHITE,.04),(WHITE,0)],[0,.28,.81,1]),alpha);p.setBlendMode(sk.BlendMode.kDstIn);cv.drawRect(R(0,top,W,H-top),p)
    cv.restore();cv.restore()

def opening():
    # 57, 58, 59, 00. Time appears before the product does.
    p=sm(0,3.8,b);exit=ease(3.34,4.18,b);bg(k=.55,angle=-.62+.1*p,light=.16)
    x,y=(540,1056) if V else (1350,534);s=1.042-.081*p-.24*exit
    drift(a=.78);tickring(x,y,(528 if V else 495)*s,.79*(1.-exit),-6+7*p)
    glow(x,y,724,479,'#3762a4',.17);heading(1.-exit)
    v=T-.72;num=58+floor(v);dt=v-floor(v)
    bigpair(num,dt,x,y,(548 if V else 525)*s,'flip',-19+22*p,7-11*p,-9+10*p)
    if V:
        reveal('闲着的手机',540,343,99,.54+b*.94,WHITE,1-exit)
        reveal('还能做什么？',563,476,105,b*1.16-.12,COOL,1-exit)
    else:
        reveal('闲着的手机',119,436,111,.54+b*.94,WHITE,1-exit,align=0)
        reveal('还能做什么？',119,587,120,b*1.16-.12,COOL,1-exit,align=0)
    # Tapered bar of seconds. The three seconds of anticipation end on the downbeat.
    xx,yy=(540,1660) if V else (254,740)
    for i in range(3):
        f=sm(.49+i*.999,.8+i*.999,T);wd=(66+f*26);u=xx+(i-1)*114
        box(u-wd*.5,yy,wd,4,2,WHITE,(1-exit)*.15)
        if f>0:box(u-wd*.5,yy,wd*f,4,2,COOL[i],(1-exit)*.96)
    flash(4,.56)

def product():
    # Brand reveal, a tap on full-screen, then a continuous 3D roll into desk mode.
    enter=out(4,5.49,b);focus=ease(8.7,9.39,b);turn=ease(11.35,13.75,b)
    half=ease(11.65,12.8,b) if b<12.8 else 1.-ease(12.8,13.84,b)
    pull=ease(18.87,20.31,b);desk=sm(12.9,14.4,b)
    bg(k=.89-.68*desk,angle=-.42+turn*.51,light=.34);drift(a=.54)
    tm=28800+T-2.72
    h1=sm(4,4.48,b)*sm(12.,11.07,b)
    if h1>0:
        if V:
            signature(540,142,41,h1,False,True)
            reveal('变成一台全屏时钟',540,305,94,(b-4.04)*1.11,COOL,h1)
        else:
            signature(318,262,45,h1,False,True)
            reveal('变成一台',119,460,128,(b-4.01)*1.1,WHITE,h1,align=0)
            reveal('全屏时钟',119,636,153,(b-4.29)*1.1,COOL,h1,align=0)
    if V:
        x0=540+146*(1-enter);y0=1105+190*(1-enter);w0=589-98*(1-enter)+32*sm(5,8.9,b)-27*focus
        x1,y1,w1=540,1040,948
    else:
        x0=1341+300*(1-enter);y0=541+150*(1-enter);w0=394-85*(1-enter)+32*sm(5,8.9,b)-25*focus
        x1,y1,w1=960,622,1278
    yy=mix(y0,y1,turn)+9*sin(T*1.27)*(1-turn);xx=mix(x0,x1,turn)
    wd=mix(w0*844/390,w1,turn)*(1-.175*half)*(1+.045*sm(14,18.8,b)+.65*pull)
    ht=wd*390/844;edge=yy+ht/2+wd/844*11
    studio(edge,desk*(1-pull))
    if b>13.64:reflection('desk',tm,xx,yy,wd,edge,sm(13.64,15.4,b)*.36*(1-pull))
    if b<12.8:
        rz=7.5-10.3*sm(4.,10.,b)-90*turn-12*(1-enter)
        # The full-screen view is the same app after the controls have been hidden.
        key='hero' if b<9.48 else 'face'
        phone(key,tm,xx,yy,ht, -31+24*sm(4,10,b)+88*half,9-11*enter,rz,taps=[('#fullButton',T-9.25*B)] if b<9.48 else [],gloss=.072+.22*half)
        flash(9.49,.16)
    else:
        phone('desk',tm,xx,yy,wd,-11*(1-desk)-14*pull, -76*half-3+4*sm(14,17,b),90-90*turn-3*(1-desk)+8*pull,gloss=.047+.32*half,shadow=.16)
    tick=win(b,13.12,19.21,.71)
    if V:
        reveal('横放桌边',540,393,122,(b-13.03),WHITE,tick)
        reveal('抬眼就能看清',540,554,113,(b-13.31),COOL,tick)
        reveal('公历和农历，一起显示',540,1505,47,(b-14.37),MUTED,tick,'body',.078)
    else:
        reveal('横放桌边，抬眼就能看清',960,146,86,(b-13.04),COOL,tick)
        reveal('公历和农历，一起显示',960,256,37,(b-13.48),MUTED,tick,'body',.12)
    flash(4,.48);flash(12.8,.54);flash(20,.6)

def mono():
    # Sweep through a color inversion from the actual toolbar button.
    u=out(20,21.6,b);flip=b>=23.28;retract=ease(24.6,26.62,b);expand=ease(25.32,27.24,b);leave=ease(30.81,32.21,b)
    inv=ease(23.20,23.63,b);value=mix(inv,.96,expand)
    bg(k=.08,white=value,light=0.,angle=.63)
    if V:
        x0,y0,w0=540,1118,582;x1,y1,w1=755,1129,433
        cx,cy=540,217
    else:
        x0,y0,w0=1314,539,412;x1,y1,w1=1482,550,381
        cx,cy=465,484
    # Bring the inversion button close, then open the composition into a diptych.
    zoom=sm(21.46,22.88,b)*(1-retract)
    wd=mix(w0+zoom*(213 if V else 292),w1,expand)*(1.-.198*leave)
    xx=mix(x0,x1,expand)+leave*W*.48
    yy=mix(y0+zoom*(258 if V else 334),y1,expand)+220*(1-u)
    if V:yy+=.5*(1-u)*w0
    yy+=10*expand*sin(T*1.6)
    if b>25.15:
        darkW=(423 if V else 373)*(1.-.16*leave)
        leftX=mix(x0-93,313 if V else 1062,expand)-leave*W*.61
        leftY=mix(y0,1051 if V else 522,expand)-9*expand*sin(T*1.6)
        phone('black',22*3600+506,leftX,leftY,darkW,13*expand,-5,-9*expand-1,shadow=.47,gloss=.092)
    face=('white' if flip else 'black')+('bar' if b<25.65 else '')
    if b<25.66 and flip:glow(xx,yy,wd,wd,'#ffffff',.25)
    phone(face,36000+506,xx,yy,wd,17-13*u-19*expand,5-8*zoom,7-7*u+7*expand,gloss=.045,shadow=.48,taps=[((249.6,61.1),T-23.14*B)])
    show=win(b,20.06,25.59,.52);fg=tint(WHITE,'#10131d',sm(.39,.49,inv));sub=tint('#b7bed2','#465060',sm(.39,.49,inv))
    if V:
        reveal('黑白，一键反转',cx,cy,102,(b-20.01)*1.14,fg,show)
        reveal('轻点顶部的黑白圆钮',540,348,42,b-20.48,sub,show,'body',.08)
    else:
        reveal('一键反转',124,439,133,b-20,fg,show,align=0)
        reveal('黑白配色',124,600,133,b-20.26,fg,show,align=0)
        reveal('轻点顶部的黑白圆钮',128,766,40,b-20.56,sub,show,'body',.08,0)
    q=win(b,25.86,31.73,.62)
    if V:
        reveal('只看时和分',540,253,113,b-25.81,'#090d17',q)
        reveal('日期、秒数都可以隐藏',540,397,43,b-26.28,'#494f60',q,'body',.06)
    else:
        reveal('只看时和分',104,421,111,b-25.81,'#090d17',q,align=0)
        reveal('日期、秒数都可以隐藏',109,580,43,b-26.28,'#454d60',q,'body',.045,0)
    flash(20,.46);flash(31.99,.37)

THEMES=['极光','深海','日落','星芋','青柠']
def palette_picker():
    times=(34.55,36.74,38.94,41.18);idx=sum(ease(v-.54,v+.54,b) for v in times)
    i=floor(idx);mixp=idx-i;pal=blendcols(PALETTES[i],PALETTES[min(i+1,4)],mixp)
    arrive=out(32.,33.36,b);exit=ease(43.03,44.1,b)
    bg(pal,k=.88,angle=-.7+.184*idx,light=.33);drift(pal,.88)
    if V:cx,cy,w,step=540,935,493,598
    else:cx,cy,w,step=1370,534,391,491
    # The neighboring faces remain visible in portrait. In landscape the copy
    # sits over a deliberate dark falloff at left, not a cropped center shot.
    for j in sorted(range(5),key=lambda j:-abs(j-idx)):
        delta=j-idx;ab=abs(delta)
        if ab>1.86 or (not V and delta<-.98 and ab>1.15):continue
        k=sm(0,1.,ab);xx=cx+step*delta+W*.54*(1-arrive);yy=cy+(36 if V else 20)*k+7*sin(T*1.72+j)
        width=w*(1-.19*k)*(1.+.03*cos(idx*pi*2)+.30*exit)
        if not V and delta<-.71:xx-=272*sm(.71,1.11,ab)
        if xx>W+width or xx<-width:continue
        phone('tone'+str(j),18*3600+25*60+T-21,xx,yy,width,cl(ab)*(-23 if delta>0 else 23),4-4*k,3*delta,gloss=.07,shadow=.84)
    lightpal=[tint(c,WHITE,.36) for c in pal]
    if not V:
        box(0,0,1090,H,0,linear(0,0,1090,0,[('#050611',1.),('#050611',1.),('#060816',1.),('#060816',.0)],[0.,.55,.785,1.]))
    alpha=sm(32,32.5,b)*(1.-sm(43.05,43.54,b))
    if V:
        reveal('五种流光配色',540,220,103,b-31.89,lightpal,alpha)
        sx,sy,spacing=540,1612,172
    else:
        signature(263,199,36,alpha,False,True)
        reveal('五种',107,381,115,b-31.92,WHITE,alpha,align=0)
        reveal('流光配色',107,519,121,b-32.23,lightpal,alpha,align=0)
        sx,sy,spacing=451,725,152
    for j,(name,palette) in enumerate(zip(THEMES,PALETTES)):
        x=sx+(j-2)*spacing;r=35 if V else 31;wgt=sm(1,0,abs(j-idx));z=alpha*out(31.97+j*.085,32.91+j*.085,b)
        radius=r*(.75+.25*wgt)
        glow(x,sy,r*3,r*3,palette[1],.32*wgt*z);ball(x,sy,radius,linear(x-r,sy-r,x+r,sy+r,palette),z)
        ball(x,sy,r+10,WHITE,wgt*z,2.5)
        txt(name,x,sy+(87 if V else 78),36 if V else 32,tint('#969fb8',WHITE,wgt),z,'bold',.055)
    flash(32.,.78,pal);flash(44,.61,pal)

def modes():
    # True changing seconds, with the original four-mode bar enlarged below.
    n=min(3,floor((b-44)/4));key=['roll','flip','fade','spring'][n];cut=44+4*n;local=b-cut
    bg(k=.36,angle=-.47+.025*(b-44),light=.1);drift(a=.45)
    x,y=(540,943) if V else (1361,530);pos=out(0,1.05,local);sw=1.-pos
    k=win(b,44,60,.56);stamp=T-B*44+17.;sec=floor(stamp);dt=stamp-sec
    label=['垂直滚动','日历翻页','柔和渐变','弹性回跳'][n]
    aq=k*sm(4.,3.65,local)
    if V:
        reveal(label,540,236,123,local*1.54,COOL,aq)
        reveal('左右滑动，切换动效',540,390,46,b-44.12,WHITE,k,'body',.06)
    else:
        heading(k);reveal(label,117,355,131,local*1.54,COOL,aq,align=0)
        reveal('左右滑动，切换动效',119,513,48,b-44.12,WHITE,k,'body',.059,0)
    # The ring advances one major subdivision for every second of the close-up.
    rr=471 if V else 465;tickring(x,y,rr,.68,3*(stamp-17),whole=True)
    glow(x,y,rr*1.13,rr*.92,PALETTES[0][n],.11)
    v=.75+.25*pos
    bigpair(sec,dt,x+124*sw,y,(476 if V else 460)*v,key,11*sw,0,3*sw,2)
    # Selected control is taken from the app, including each of the real icons.
    w=911 if V else 697;bx,by=(540,1572) if V else (471,728);xx,yy=(bx-w/2,by-w*.081)
    im=plate(key);boxX,boxY,bw,bh=UI[key]['items']['#modes'];rh=w*bh/bw
    cv.save();cv.clipRRect(sk.RRect.MakeRectXY(R(xx,yy,w,rh),rh/2,rh/2),True);image(im,xx,yy,w,rh,1,R(boxX*3,boxY*3,bw*3,bh*3));cv.restore()
    if local<.98:
        dx=bx+w*((n+.5)/4-.5)*.967
        tap(dx,by,local*B-.038,46 if V else 37)
    # A narrow light traces the direction of the swipe at each transition.
    if .0<local<1.22:
        sv=sm(.0,1.22,local);sx=x+rr*(1.-2.*sv);glow(sx,y,115,rr*1.05,ICE,sin(pi*sv)*.15)
    flash(44,.41);flash(60,.47)

def album_art(x,y,size,a=1):
    if a<=.001:return
    r=size*.231;cv.save();cv.translate(x,y);cv.scale(size/128.,size/128.)
    box(-64,-64,128,128,29,'#070916',a);box(-64,-64,128,128,29,linear(-64,-64,64,64,['#8ddafd','#33447d','#895ed3']),a*.71,1.3)
    logo(-2,0,85.2,a);cv.restore()

def music_tag(x,y,sz,a):
    if a<.002:return
    cv.save();cv.translate(x,y);cv.scale(sz,sz)
    album_art(-183,0,98,a)
    txt('蓝调时刻',-100,-17,42,WHITE,a,'bold',.069,0)
    txt('LUMA   /   内置音乐',-98,30,24,MUTED,a,'body',.06,0)
    for j in range(13):
        h=8+(12+57*energy[j%3])*(.5+.5*sin(j*13.9+T*9.1+.29*sin(j*T)))
        box(117+10.1*j,-h*.5,5.2,h,2.6,tint(ICE,'#c898ff',j/12),a)
    cv.restore()

def music():
    if b<64.34:
        u=out(60,61.64,b);down=ease(63.83,64.45,b);headingA=win(b,60.,64.35,.57)
        bg(k=.75,angle=-.37,light=.29);drift(a=.72)
        playing=b>=63.71;key='play' if playing else 'deck'
        if V:
            x,y,w=540,1102,819+45*sm(61.,63.6,b)
            y+=630*(1-u)+850*down
            phone(key,0,x,y,w,-16+13*u,3,-4+4*u,pivot=(195,643),taps=[((345,658),T-63.62*B)],gloss=.06,cam=False,lens=4500)
            box(0,0,W,870,0,linear(0,0,0,870,[('#03040e',1),('#040510',1),('#050712',.91),('#050712',0)],[0.,.42,.69,1.]))
            reveal('放一首喜欢的歌',540,295,105,b-60.1,WHITE,headingA)
            reveal('内置《蓝调时刻》，也能选本地音乐',540,450,39,b-60.29,COOL,headingA,'body',.032)
        else:
            x,y,w=1375,532,743+40*sm(61,63.6,b)
            phone(key,0,x+530*(1-u)+400*down,y,w,-14+9*u,3,5-3*u,pivot=(195,642),taps=[((345,658),T-63.62*B)],gloss=.05,cam=False,lens=4500)
            heading(headingA);reveal('放一首',111,354,115,b-60.1,WHITE,headingA,align=0);reveal('喜欢的歌',111,510,137,b-60.29,COOL,headingA,align=0)
            reveal('内置《蓝调时刻》，也能选本地音乐',116,696,38,b-60.58,MUTED,headingA,'body',.027,0)
        flash(60,.4);flash(64.31,.84);return
    k=win(b,64.27,70.12,.74);grow=out(64.32,65.78,b);mixview=ease(69.17,70.85,b)
    bg(k=.08+.43*mixview,angle=-.48,light=.11+.064*energy[0]);drift(a=.79,num=139)
    if mixview<1:
        amp=energy[0];width=W*((1.36 if V else 1.2)+.22*(1-grow)+.19*mixview);ht=(734 if V else 612)*(.6+.44*grow)
        wave(CX-width*.5,CY-ht*.5+17,width,ht,a=1.-mixview,macro=True)
        if V:
            reveal('看见每一拍',540,435,127,b-64.42,COOL,k)
            music_tag(540,1472,1.25,k)
        else:
            reveal('看见每一拍',960,201,112,b-64.42,COOL,k)
            music_tag(960,922,1.1,k)
    if b>69.2:
        # Pull the virtual camera through the waveform into the landscape display.
        exit=ease(75.13,76.36,b);u=sm(69.32,70.82,b)
        targetW=965 if V else 1326
        targetY=982 if V else 590
        wd=targetW*(1.+1.97*(1-mixview)+.056*sm(71,75,b));yy=targetY+(1.-mixview)*(H*.83)-exit*H*.84
        if u>.001:
            if u<.996:layer(u)
            phone('crt',20*3600+48*60+T-24,CX,yy,wd,12-21*sm(69.,75.83,b),4*mixview-9,-8+11*sm(69.,76,b),gloss=.068,shadow=.75,lens=3600)
            if u<.996:finish()
        show=win(b,70.53,75.34,.64)
        if V:
            reveal('光波跟着音乐走',540,506,98,b-70.11,WHITE,show)
            music_tag(540,1509,1.09,show*sm(70.8,71.53,b))
        else:
            reveal('光波跟着音乐走',960,148,86,b-70.11,COOL,show)
    flash(64.31,.61);flash(70.,.21);flash(76.,.62)

# Firework velocities are seeded once; rerenders and both aspect ratios stay in sync.
_rng=random.Random(70206)
@cache(18)
def bursts(idx):
    rng=random.Random(206000+idx)
    return [(rng.random()*2*pi,rng.uniform(.64,1.25)*(1. if j%4 else .52),rng.choice(['#ffe5af','#ff9466','#ffb365','#fff2d7','#ffa896']),rng.uniform(.67,1.37)) for j in range(91)]

def fireworks():
    cues=[(90.14,.19,.21,390),(90.74,.79,.37,332),(91.69,.67,.12,393),(92.24,.1,.69,336),(93.44,.84,.66,364),(94.41,.35,.17,442),(95.22,.81,.2,270)]
    for idx,(beat,posX,posY,r) in enumerate(cues):
        dt=T-beat*B
        if dt<0 or dt>2.66:continue
        x,y=W*posX,H*posY;rr=r*(.86 if V else 1.)
        glow(x,y,rr*1.5,rr*1.5,'#ff5b32',.42*exp(-dt*2.63));glow(x,y,rr*.5,rr*.5,'#ffe3a6',.72*exp(-dt*11))
        for m,(angle,v,c,life) in enumerate(bursts(idx)):
            op=sm(life*1.89,.23,dt)*(.59+.41*sin(21*dt+m*19)**2)
            if op<.004:continue
            def xy(t):
                length=rr*v*(1-exp(-t*2.17))*.91
                return x+cos(angle)*length,y+sin(angle)*length+74*t*t
            X,Y=xy(dt);p,q=xy(max(0,dt-.066-.042*v))
            strip(X,Y,p,q,c,op*.58,1.82,True);ball(X,Y,1.96,c,.85*op,plus=True)
            if m%3==0:glow(X,Y,12,12,c,op*.36)
            if m%2==0 and dt>.32:ball(*xy(dt-.19),1.24,c,.63*op,plus=True)

def festival():
    pal=PALETTES[2];cold=sm(75.82,77.38,b);night=sm(81.34,89.95,b);hit=sm(89.94,90.59,b)
    bg(blendcols(PALETTES[0],pal,cold),k=.43-.27*night+.31*hit,angle=-.6+.31*night,light=.27-.22*night+.42*hit)
    drift(pal,a=.61+hit*.29,num=110)
    if b>=90:fireworks()
    if b<81.12:
        show=win(b,76,81.16,.55);u=out(76.02,77.49,b);clos=ease(80.52,81.36,b);selected=b>=78.71
        plateKey='chosen' if selected else 'choose';tm=86390+T-76*B
        on=[((195,456),T-78.65*B),('#countdownDone',T-80.41*B)]
        if V:
            w=802+84*sm(77.,80.8,b);y=884+550*(1-u)+650*clos
            phone(plateKey,tm,540,y,w,-9+8*u,2,-3+3*u,pivot=(195,422),taps=on,gloss=.034,lens=5100)
            box(0,0,W,626,0,linear(0,0,0,626,[('#1b0c13',1),('#180c16',1),('#180c16',.88),('#180c16',0)],[0.,.39,.55,1.]))
            reveal('挑个日子，开始倒数',540,201,88,b-76.07,GOLD,show)
            reveal('选择节日，也能自定义日期',540,335,41,b-76.32,'#ebd5d4',show,'body',.053)
        else:
            w=695+96*sm(77,80.79,b);xx=1367+550*(1-u)+600*clos
            phone(plateKey,tm,xx,536,w,-8+4*u,-3,3,pivot=(195,419),taps=on,gloss=.033,lens=4600)
            reveal('挑个日子',126,375,119,b-76.03,WHITE,show,align=0)
            reveal('开始倒数',126,532,143,b-76.36,GOLD,show,align=0)
            reveal('选择节日，也能自定义日期',131,712,41,b-76.53,'#ebd5d4',show,'body',.036,0)
        flash(76,.38,pal);flash(81.13,.53,pal);return
    tm=86400+T-90*B;left=max(0,86400-floor(tm));key='eve'+str(left)
    # The real lunar date and countdown rows turn at precisely the same instant.
    entry=out(81.12,82.52,b);zoom=ease(83.66,86.11,b)*(1-ease(88.19,90.07,b));end=sm(95.03,96.36,b)
    if V:
        w=mix(582+entry*24,1653,zoom)*(1-.08*hit+.74*end)
        x=540;y=mix(1120+90*(1-entry),1044,zoom);roll=mix(4-5*entry,0,zoom)+2.72*hit
        xx=540;yy=249
    else:
        w=mix(386+entry*24,1332,zoom)*(1.-.024*hit+.41*end)
        x=mix(1343,1412,zoom)+W*.64*end;y=mix(544+124*(1-entry),552,zoom);roll=mix(6-10*entry,0,zoom)+6.8*hit
        xx,yy=111,401
    # The closest shot frames both changing seconds and the countdown row.
    pivot=(195,mix(422,665,zoom));yaw=mix(-23+20*entry,0,zoom)+hit*5
    phone(key,tm,x,y,w,yaw,(-3-5*(1-entry))*(1-zoom),roll,pivot=pivot,shadow=.65,gloss=.038,lens=5300)
    if V:
        box(0,0,W,744,0,linear(0,0,0,744,[('#0d0913',1),('#130b15',.81),('#160d17',0)],[0.,.41,1.]),zoom)
    else:
        box(0,0,1176,H,0,linear(0,0,1176,0,[('#0d0913',1),('#140910',1),('#180b15',.0)],[0.,.64,1.]),zoom)
    pre=win(b,81.16,83.93 if V else 89.93,.52);post=win(b,90.05,95.74,.69)
    if V:
        reveal('距离春节',540,183,89,b-81.14,WHITE,pre)
        reveal('还有最后几秒',540,302,105,b-81.43,GOLD,pre)
        reveal('新年好！',574,282,141,b-90.07,GOLD,post)
    else:
        reveal('距离春节',117,420,117,b-81.17,WHITE,pre,align=0)
        reveal('还有最后几秒',117,590,111,b-81.43,GOLD,pre,align=0)
        reveal('新年好！',129,505,167,b-90.07,GOLD,post,align=0)
    flash(81.12,.52,pal);flash(90.17,.75,pal);flash(96.,.58,pal)

def family(cover=False):
    # A trio made of the three real styles. Two different blocking diagrams.
    pal=PALETTES[0];u=out(96.04,97.95,b);split=out(96.67,99.16,b);exit=ease(102.78,104.34,b);floaty=sin(T*1.19)*9
    if cover:u=split=1.;exit=floaty=0
    bg(k=.91,angle=-.36,light=.51);drift(pal,a=.85)
    if V:
        cx,cy=540,(1110 if not cover else 1112);w=460 if not cover else 473;sep=254;scale=.716
    else:
        cx,cy=1325,535;w=393;sep=297;scale=.805
    glow(cx,cy,827,671,pal[1],.24);tickring(cx,cy,590 if V else 535,.42*split*(1-exit),T*1.5,whole=False)
    disp=sep*(split-exit*.95);shift=H*.84*exit
    if split>0:
        phone('black',20*3600+48*60+36.73,cx-disp,cy+44+floaty-47*split+shift,w*scale,18,-4,-12*split,shadow=.91,gloss=.115)
        phone('white',20*3600+48*60+36.73,cx+disp,cy+24-floaty+shift,w*scale,-18,3,12*split,shadow=.9,gloss=.06)
    phone('face',(20*3600+48*60+36.73 if cover else 20*3600+48*60+T-30),cx,cy+floaty+shift+(1-u)*420,w*(.71+.29*u),-19*(1-u),-2+2*split,-7+7*u,shadow=.91,gloss=.046)
    a=win(b,96.,103.92,.67) if not cover else 1.
    if V:
        if cover:
            signature(540,178,51,1.,False,False);txt('流光时钟',540,389,155,COOL,1.,'heavy',.067)
            txt('把闲置手机变成桌面时钟',540,1724,49,WHITE,1.,'body',.063)
        else:
            signature(540,146,40,a,False,True)
            reveal('给闲置手机',540,299,103,b-96.05,WHITE,a)
            reveal('一个新位置',540,436,116,b-96.42,COOL,a)
    else:
        if cover:
            signature(369,298,75,1.,False,False);txt('流光时钟',97,496,148,COOL,1.,'heavy',.069,0);txt('把闲置手机变成桌面时钟',102,690,50,WHITE,1.,'body',.055,0)
        else:
            signature(286,254,39,a,False,True)
            reveal('给闲置手机',109,450,112,b-96.05,WHITE,a,align=0)
            reveal('一个新位置',109,606,122,b-96.42,COOL,a,align=0)
    if not cover:flash(96.01,.55);flash(104,.77)

def endcard():
    p=out(104.,105.92,b);h=sm(104.4,106.3,b);air=sm(104.,106.73,b)
    bg(k=.29,angle=.31,light=.12);drift(a=.43)
    # The four strokes are drawn with the same coordinates as the bundled icon.
    x,y=(540,662) if V else (960,316)
    w=(259 if V else 181)*(1.+.27*(1.-p));glow(x,y,w*1.28,w,'#4a77fb',.36*p)
    logo(x,y,w,1.,ramp(104.02,105.41,b))
    yy=y+(247 if V else 164);sz=139 if V else 112
    reveal('LUMA',CX,yy,sz,b-104.49,WHITE,1.,'latin',.193)
    reveal('流光时钟',CX,yy+(146 if V else 119),85 if V else 68,b-104.93,COOL,1.,'bold',.188)
    row=yy+(352 if V else 268)
    reveal('Android 8.0+   /   网页版',CX,row,44 if V else 35,b-105.64,WHITE,.95,'body',.045)
    endwave=sm(105.81,107.68,b);wd=1.31*W;wh=295 if V else 193
    wave(CX-wd/2,(1513 if V else 882)-wh*.5,wd,wh,a=endwave*.69,macro=True)
    txt('学家多酒团队  出品',CX,1718 if V else 995,31 if V else 25,'#acb6d2',sm(106.4,107.73,b),'body',.18)
    flash(104,.71)

def compose(canvas,t,vertical=True,scale=1.,cover=False):
    global cv,T,b,energy,W,H,V,CX,CY
    g.frame(canvas,t,vertical,scale)
    cv,T,b,energy,W,H,V,CX,CY=g.cv,g.T,g.b,g.energy,g.W,g.H,g.V,g.CX,g.CY
    if cover:return family(True)
    if b<4:opening()
    elif b<20:product()
    elif b<32:mono()
    elif b<44:palette_picker()
    elif b<60:modes()
    elif b<76:music()
    elif b<96:festival()
    elif b<104:family()
    else:endcard()
