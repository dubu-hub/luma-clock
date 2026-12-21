"""Offline delivery / storyboard / cover. See 说明.md for commands."""
from pathlib import Path
import time, argparse, subprocess as sp, shutil, sys, contextlib, math
import numpy as np, skia as sk, imageio_ffmpeg
from PIL import Image,ImageDraw,ImageFont
import film,g
from score import A, END, B
FF=[imageio_ffmpeg.get_ffmpeg_exe(),'-hide_banner','-loglevel','error']
PROJ=A.parent;OUT=PROJ.parent
CUTS=[.24,1.93,3.83,5.77,8.76,10.54,12.31,13.53,15.96,18.62,21.2,23.03,23.7,25.41,26.6,29,33.55,34.5,37.65,40.24,42.61,45.45,49.55,53.78,58.16,62.38,63.89,67.6,71.3,74.67,77.91,79.86,82.98,85,87.38,89.58,90.65,92,94.56,97.43,100.65,103.08,105.84,108.7,111.96]
@contextlib.contextmanager
def surface(w,h,cpu=False):
    ctx=win=surf=None;fmt=sk.ImageInfo.Make(w,h,sk.ColorType.kRGBA_8888_ColorType,sk.AlphaType.kPremul_AlphaType)
    if not cpu:
        try:
            import glfw as gl
            assert gl.init()
            gl.window_hint(gl.VISIBLE,gl.FALSE);gl.window_hint(gl.DOUBLEBUFFER,gl.FALSE)
            win=gl.create_window(64,64,'LUMA Film',None,None);assert win
            gl.make_context_current(win);ctx=sk.GrDirectContext.MakeGL();ctx.setResourceCacheLimit(790000000)
            surf=sk.Surface.MakeRenderTarget(ctx,sk.Budgeted.kNo,fmt,4)
        except Exception as e:print('Fallback CPU',e)
    try:
        if not surf:surf=sk.Surface(w,h)
        print('OpenGL' if ctx else 'CPU',f'{w}x{h}',flush=True)
        yield surf,fmt
    finally:
        g.cv=film.cv=None;surf=None
        if ctx:ctx.releaseResourcesAndAbandonContext()
        if win:gl.destroy_window(win);gl.terminate()

def render(opts):
    vert=opts.fmt=='v';desc='竖屏' if vert else '横屏';name='LUMA-流光时钟'
    side=opts.size or (540 if opts.task=='board' else 1080);scale=side/1080
    w,h=(side,round(side*16/9)) if vert else (round(side*16/9),side)
    if opts.task=='movie':assert w%2==h%2==0
    path=Path(opts.out) if opts.out else (OUT/f'{name}-{desc}.mp4' if opts.task=='movie' else OUT/f'{name}-{desc}封面.jpg' if opts.task=='cover' else PROJ/('board-'+opts.fmt+'.jpg'))
    beatlist=[float(x) for x in opts.beats.split(',')] if opts.beats else CUTS
    fps=opts.fps
    if opts.task=='movie':
        beg=round(opts.start*fps);end=round(min(opts.end or END,END)*fps);n=end-beg
        has_gpu=not opts.cpu and sp.run(FF+['-f','lavfi','-i','color=s=1920x1080:r=1','-vframes','1','-c:v','h264_nvenc','-f','null','-'],stderr=sp.DEVNULL).returncode==0
        vcodec=['-c:v','h264_nvenc','-preset','p6','-tune','hq','-rc','vbr','-cq','18','-b:v','0','-maxrate','18M','-bufsize','36M','-spatial-aq','1','-aq-strength','7','-temporal-aq','1','-bf','3','-rc-lookahead','24'] if has_gpu else ['-c:v','libx264','-crf','16','-preset','medium']
        if not (A/'master.wav').exists():
            import score;score.make_score()
        temp=path.with_stem(path.stem+'.encoding')
        command=FF+['-y','-f','rawvideo','-pix_fmt','rgba','-s:v',f'{w}x{h}','-r',str(fps),'-i','pipe:0','-ss',str(beg/fps),'-t',str(n/fps),'-i',str(A/'master.wav'),'-map','0:v:0','-map','1:a:0','-vf','scale=out_color_matrix=bt709:out_range=tv,format=yuv420p','-color_primaries','bt709','-color_trc','bt709','-colorspace','bt709','-color_range','tv']+vcodec+['-profile:v','high','-g',str(2*fps),'-af','volume=2.3dB,apad','-c:a','aac','-b:a','256k','-ar','48000','-t',str(n/fps),'-movflags','+faststart','-metadata','title=LUMA · 流光时钟','-metadata','artist=学家多酒团队','-metadata','comment=音乐：LUMA《蓝调时刻》',str(temp)]
        print('Encoding',vcodec[1],n,'frames',path,flush=True)
    with surface(w,h,opts.cpu) as (surf,fmt):
        data=bytearray(w*h*4);cv=surf.getCanvas()
        def draw(sec):
            film.compose(cv,sec,vert,scale,opts.task=='cover')
            assert cv.getSaveCount()==1,f'unbalanced canvas at {sec}: {cv.getSaveCount()}'
            if not surf.readPixels(fmt,data,w*4,0,0):raise RuntimeError('Readback error')
        def img(sec):
            draw(sec);return Image.frombuffer('RGBA',(w,h),data,'raw','RGBA',0,1).convert('RGB')
        if opts.task=='cover':img(100.35*B).save(path,quality=97,subsampling=0)
        elif opts.task=='still':img(beatlist[0]*B).save(path,quality=97,subsampling=0)
        elif opts.task=='board':
            cols=opts.cols or (5 if vert else 3);tw=opts.thumb or (237 if vert else 435);th=round(tw*h/w)
            pad=8;dial=25;board=Image.new('RGB',(cols*(tw+pad)+pad,math.ceil(len(beatlist)/cols)*(th+pad+dial)+pad),'#171924');pen=ImageDraw.Draw(board);font=ImageFont.truetype('C:/Windows/Fonts/consola.ttf',15)
            for i,beat in enumerate(beatlist):
                x=pad+i%cols*(tw+pad);y=pad+i//cols*(th+pad+dial)
                thumb=img(beat*B).resize((tw,th),Image.Resampling.LANCZOS);board.paste(thumb,(x,y));pen.text((x+3,y+th+3),f'{beat*B:05.2f} s   {beat:g}',fill='#ccd3ea',font=font)
            board.save(path,quality=92,subsampling=0)
        else:
            proc=sp.Popen(command,stdin=sp.PIPE);start=time.perf_counter();last=start
            try:
                for i in range(beg,end):
                    draw(i/fps);view=memoryview(data)
                    while view:
                        k=proc.stdin.write(view)
                        if not k:raise RuntimeError('Encoder pipe closed')
                        view=view[k:]
                    current=time.perf_counter()
                    if current-last>9 or i+1==end:
                        last=current;print(f'{(i+1-beg)/n:.1%} | {i+1-beg}/{n} | {(i+1-beg)/(current-start):.1f} fps | {current-start:.1f}s',flush=True)
            finally:
                proc.stdin.close();result=proc.wait()
            if result:raise RuntimeError(f'FFmpeg returned {result}')
            temp.replace(path)
        del cv
    print(path.resolve(),flush=True)
if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('task',choices=['movie','cover','board','still']);p.add_argument('fmt',choices=['v','h']);p.add_argument('--size',type=int);p.add_argument('--out');p.add_argument('--fps',type=int,default=60);p.add_argument('--start',type=float,default=0.);p.add_argument('--end',type=float);p.add_argument('--cpu',action='store_true');p.add_argument('--beats',help='comma-separated beat positions');p.add_argument('--thumb',type=int);p.add_argument('--cols',type=int);render(p.parse_args())
