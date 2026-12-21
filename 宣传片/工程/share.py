"""Make a smaller file for mobile sharing, keeping the finished AAC track."""
from pathlib import Path
import av,json,subprocess as sp,imageio_ffmpeg
from PIL import Image
basedir=Path(__file__).resolve().parent
src=basedir.parent/'LUMA-流光时钟-竖屏.mp4'
out=basedir.parent/'LUMA-流光时钟-竖屏轻量版.mp4'
tmp=out.with_stem(out.stem+'.encoding')
sp.run([imageio_ffmpeg.get_ffmpeg_exe(),'-hide_banner','-loglevel','error','-y','-i',str(src),'-map','0:v','-map','0:a','-vf','fps=30,scale=720:1280:flags=lanczos:in_color_matrix=bt709:out_color_matrix=bt709,format=yuv420p','-c:v','libx264','-preset','medium','-crf','17','-maxrate','2150k','-bufsize','4300k','-threads','8','-g','60','-profile:v','high','-level','3.1','-color_primaries','bt709','-color_trc','bt709','-colorspace','bt709','-c:a','copy','-movflags','+faststart',str(tmp)],check=True)
checks=basedir/'验收';checks.mkdir(exist_ok=True)
with av.open(str(tmp)) as c:
    v,a=c.streams;vc=v.codec_context
    assert (vc.width,vc.height)==(720,1280) and v.average_rate==30 and v.frames==2291
    assert abs(float(v.duration*v.time_base-a.duration*a.time_base))<1/30
    vc.thread_type='AUTO'
    frames=0;sheet=Image.new('RGB',(1080,640))
    for i,frame in enumerate(c.decode(video=0)):
        frames+=1
        for j,id0 in enumerate([1,160,340,640,790,1020,1281,1410,1622,1757,1900,2240]):
            if i==id0:sheet.paste(frame.to_image().resize((180,320),Image.Resampling.LANCZOS),(j%6*180,j//6*320))
    assert frames==v.frames
    sheet.save(checks/'轻量版抽查.jpg',quality=93)
    data=dict(name=out.name,frames=frames,fps=30,width=720,height=1280,seconds=float(v.duration*v.time_base),audio_seconds=float(a.duration*a.time_base),MiB=round(tmp.stat().st_size/1048576,2))
    print(data);(checks/'轻量版参数.json').write_text(json.dumps(data,ensure_ascii=False,indent=2),encoding='utf8')
tmp.replace(out)
