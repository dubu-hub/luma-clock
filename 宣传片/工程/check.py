"""Check the delivered MP4s, not the scene graph, and build the contact sheet."""
from pathlib import Path
from PIL import Image,ImageDraw,ImageFont
from fractions import Fraction
import subprocess as sp, json, hashlib, sys, re
import numpy as np,av,imageio_ffmpeg
from score import END,B
ROOT=Path(__file__).resolve().parent; DELIVERY=ROOT.parent; CHECK=ROOT/'验收';CHECK.mkdir(exist_ok=True)
FF=imageio_ffmpeg.get_ffmpeg_exe()
# Deliberately use cuts away from the shutter instant for print-quality thumbnails.
SHOW=[1.91,7.64,16.11,29.11,37.89,49.73,62.16,68.76,72.97,79.49,86.17,93.23,100.39,109.21,111.95]

def inspect(orient):
    V=orient=='v';zh='竖屏' if V else '横屏';file=DELIVERY/f'LUMA-流光时钟-{zh}.mp4';fps=60
    wh=(1080,1920) if V else (1920,1080)
    goals={round(t*B*fps) for t in SHOW}|{0,round(fps*END)-1}
    cards=[];lum=[];diff=[];last=None;framecount=0
    with av.open(str(file)) as c:
        v,a=c.streams;vc=v.codec_context;ac=a.codec_context
        vid=float(v.duration*v.time_base);aud=float(a.duration*a.time_base)
        assert v.average_rate==60 and v.frames==round(fps*END) and v.start_time==a.start_time==0
        assert (vc.width,vc.height)==wh and vc.name=='h264' and vc.format.name=='yuv420p' and vc.colorspace==1
        assert ac.name=='aac' and ac.channels==2 and ac.sample_rate==48000
        assert abs(vid-aud)<.04 and vid>60
        print(file.name,vid,aud,v.frames,c.metadata,flush=True)
        vc.thread_type='AUTO'
        for i,f in enumerate(c.decode(video=0)):
            assert f.pts*f.time_base==Fraction(i,fps),(i,f.pts,f.time_base)
            framecount+=1
            plane=f.planes[0];yy=np.frombuffer(plane,dtype=np.uint8,count=plane.line_size*f.height).reshape(f.height,-1)[::18,:f.width:18].astype('int16');lum.append(float(yy.mean()))
            if last is not None:diff.append(float(abs(yy-last).mean()))
            last=yy
            if i in goals:
                img=f.to_image()
                img.thumbnail((388,690) if V else (688,387),Image.Resampling.LANCZOS)
                cards.append((i,img))
        assert framecount==v.frames and min(lum)>19
    audio_check=sp.run([FF,'-hide_banner','-nostats','-i',str(file),'-vn','-af','ebur128=peak=true','-f','null','-'],capture_output=True,check=True)
    summary=audio_check.stderr.decode('utf-8',errors='replace').rsplit('Summary:',1)[-1]
    measured=float(re.search(r'I:\s*(-?[\d.]+) LUFS',summary)[1]);peak=float(re.search(r'Peak:\s*(-?[\d.]+) dBFS',summary)[1])
    assert -21<measured<-12 and peak<-.15
    with av.open(str(file)) as c:
        allSound=np.concatenate([f.to_ndarray() for f in c.decode(audio=0)],axis=1)
        assert np.isfinite(allSound).all() and allSound.shape[1]>48000*76
        audiodigest=hashlib.sha256(allSound.tobytes()).hexdigest()
    info=dict(filename=file.name,profile='H.264 High, 4:2:0, BT.709',width=wh[0],height=wh[1],fps=60,frames=framecount,seconds=vid,audio='AAC Stereo 48 kHz',audio_seconds=aud,audio_sha256_pcm=audiodigest,LUFS=measured,peak_dBTP=peak,MiB=round(file.stat().st_size/1048576,2),luma_bounds=[round(min(lum),2),round(max(lum),2)],static_frames=int(sum(d==0 for d in diff)),sha256=hashlib.file_digest(file.open('rb'),'sha256').hexdigest())
    print(json.dumps(info,ensure_ascii=False,indent=2),flush=True)
    (CHECK/(zh+'参数.json')).write_text(json.dumps(info,indent=2,ensure_ascii=False),encoding='utf-8')
    # Inspect head and tail separately; create a compact contact sheet of the story.
    cards[0][1].save(CHECK/(zh+'首帧.jpg'),quality=94);cards[-1][1].save(CHECK/(zh+'尾帧.jpg'),quality=94)
    clips=cards[1:13]+cards[13:15];cw,ch=(265,471) if V else (496,279);cols=5 if V else 3
    pad=14;offset=91;tail=36;rows=(len(clips)+cols-1)//cols
    sheet=Image.new('RGB',(cols*(cw+pad)+pad,rows*(ch+tail)+offset+pad),'#0a0d18');d=ImageDraw.Draw(sheet)
    ft=lambda size:ImageFont.truetype('C:/Windows/Fonts/msyhbd.ttc',size)
    d.text((20,22),'LUMA   /   流光时钟',fill='#eef6ff',font=ft(31))
    d.text((sheet.width-24,35),f'{zh}成片    {wh[0]} × {wh[1]}     ·     60 fps     /     01:16',font=ft(21),fill='#a4e8fc',anchor='ra')
    for j,(idx,img) in enumerate(clips):
        x=pad+(j%cols)*(cw+pad);y=offset+(j//cols)*(ch+tail);sheet.paste(img.resize((cw,ch),Image.Resampling.LANCZOS),(x,y));mm,ss=divmod(idx/fps,60);d.text((x+3,y+ch+4),f'{int(mm):02d}:{ss:05.2f}',fill='#c6cfe8',font=ft(15))
    x=pad+(cols-1)*(cw+pad);y=offset+(rows-1)*(ch+tail)
    d.text((x+cw*.5,y+ch*.47),'学家多酒团队',fill='#fafaff',anchor='mm',font=ft(23));d.text((x+cw*.5,y+ch*.47+46),'配乐  /  蓝调时刻',fill='#a6adc8',anchor='mm',font=ft(17))
    sheet.save(CHECK/(zh+'成片分镜.jpg'),quality=93,subsampling=0)
if __name__=='__main__':
    for orient in (sys.argv[1:] or ['v','h']):inspect(orient)
