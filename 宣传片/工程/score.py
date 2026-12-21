"""Score for 流光时钟: 28 four-beat bars at 88 bpm, plus foley made here."""
from pathlib import Path
import wave,subprocess as sp, numpy as np, imageio_ffmpeg
A=Path(__file__).parent/'assets'
R=48000; B=60/88; END=112*B; N=round(END*R)
def pulse_track():
    # Same envelope follower as the Android player, from the actual master.
    bands=np.frombuffer((A/'blue-hour.bands').read_bytes(),dtype=np.uint8).reshape(-1,3)/255.
    base=np.array([.45,.22,.08]); level=np.zeros(3); phase=dist=0; result=[]
    for i in range(int(END*60)+8):
        x=bands[int((i/60 % (B*64))*32)]
        base+=(x-base)*.028
        target=np.minimum(1,x*[.55,1.08,1.48]+np.maximum(x-base,0)*[3.2,4.5,5.8]); level+=(target-level)*np.where(target>level,.74,.24)
        bass,mid,high=level
        phase+=(.76+bass*.94+.48*mid)/60;dist+=(.052+bass*.094+mid*.025+high*.031)/60
        result.append(tuple(map(float,[bass,mid,high,phase,dist])))
    return result

def make_score():
    rng=np.random.default_rng(818)
    def times(d):return np.arange(round(d*R))/R
    def smooth(v):
        v=np.clip(v,0.,1.);return v*v*(3-2*v)
    def lpf(seq,fh):
        m=1000; u=np.arange(-m,m+1); fir=np.sinc(u*2*fh/R)*np.hanning(len(u));fir/=fir.sum();n=len(seq)+len(fir)-1
        n=2**(int(n-1).bit_length());return np.fft.irfft(np.fft.rfft(seq,n)*np.fft.rfft(fir,n),n)[m:m+len(seq)]
    data=np.frombuffer(sp.check_output([imageio_ffmpeg.get_ffmpeg_exe(),'-loglevel','error','-i',str(A/'blue-hour.mp3'),'-ar',str(R),'-ac','2','-f','f32le','-']),dtype='<f4').reshape(-1,2)
    assert abs(len(data)-B*64*R)<3
    bed=np.concatenate((data,data))[:N].astype('float64'); soft=np.stack([lpf(s,670) for s in bed.T],axis=1)
    beats=np.arange(N)/R/B
    env=lambda keys:np.interp(beats,*zip(*keys))
    # Pull the high end back before each drop; drop to a hush just before midnight.
    bright=env([(0,.04),(2,.17),(4,1),(19.85,1),(20.6,.32),(24,.42),(25,1),(59,1),(60,.17),(63.93,.08),(64,1),(75.7,1),(76,.5),(81,.72),(86,.20),(89.95,.02),(90,1),(102,1),(104,.84),(107,.28),(110,.03)])[:,None]
    gain=env([(0,0),(.2,.56),(3.4,.7),(4,1),(20,.96),(24,.84),(31.7,.86),(32,1),(60,.65),(63.9,.28),(64,1),(76,.95),(83,.81),(87,.49),(89.6,.15),(90,.95),(96,1),(103.8,1),(104,.86),(106.75,.66),(108,.08),(109,0)])[:,None]
    mix=(soft*(1-bright)+bright*bed)*gain
    def put(at,y,amp,p=0):
        start=round(at*R);lim=min(len(y),N-start); skip=max(0,-start)
        if lim<=skip:return
        mix[start+skip:start+lim]+=y[skip:lim,None]*np.array([np.sqrt(1-p),np.sqrt(1+p)])*amp
    def sine(f,t,phase=0):return np.sin(2*np.pi*f*t+phase)
    def ping(at,note,vol=.055,p=0,life=.66):
        t=times(4*life);hz=440*2**((note-69)/12)
        for j,detune in enumerate([.9984,1.0016]):
            y=(sine(hz*detune,t)+.19*sine(2.001*hz*detune,t)*np.exp(-4*t)+.081*sine(3.01*hz*detune,t)*np.exp(-13*t))*np.exp(-t/life)*smooth(t/.009)*smooth((4*life-t)/.13)
            put(at+j*.006,y,vol*.6, np.clip(p+(.29 if j else -.29),-.96,.96));put(at+j*.006+.184,y,vol*.123,-p);put(at+j*.006+.375,y,vol*.05,p)
    def sweep(beat,span=.72,vol=.025,p=0,low=True):
        t=times(span);u=t/span
        raw=rng.normal(size=len(t)); air=lpf(raw,5000)-lpf(raw,650); wind=lpf(raw,450)
        shape=np.sin(u*np.pi)**2*np.exp(-np.abs(u-.61)*3.5)
        y=(air*1.7*smooth(u)+wind*6)*shape
        at=beat*B-span*.61;put(at,y,vol,p);put(at+.019,y,vol*.33,-p)
        if low:
            t=times(.91);y=sine(44,t,(-10*np.exp(-t*23)))*np.exp(-6*t)*smooth(t/.01);put(beat*B,y,.077)
    def snap(at,vol=.11,p=0,thud=False):
        t=times(.105);raw=rng.normal(size=len(t));y=lpf(raw,7250)-lpf(raw,1030)
        pulse=(y*.72+.52*sine(1470 if not thud else 900,t)+.23*sine(2560,t))*np.exp(-t*168)*smooth(t/.0007)
        put(at,pulse,vol,p)
        if thud:
            y=(.87*sine(315,t,-1.1*np.exp(-t*132))+.32*sine(618,t)+.27*raw)*smooth(t/.001)*np.exp(-t*59)
            put(at+.065,y,vol*.56,-p)
    for b in [3.98,11.98,13.18,20,25.9,31.98,43.96,59.99,64,70,76,81.12,90,96.13,104]:sweep(b,1.2 if b in (64,90,104,31.98) else .82,.031 if b in (3.98,64,90,104) else .022)
    for i,b in enumerate((34.55,36.74,38.94,41.18,47.99,51.99,55.99)):sweep(b,.47,.025,(-1)**i*.33,False)
    for at in [.72,1.72,2.72,3.72,4.72,5.72]:snap(at,.12 if at<3 else .055,.23,True)
    for i in range(6):snap(B*13+.55+i,.04,.35,True)
    for b in (9.25,23.14,63.62,78.65,80.41):snap(B*b,.13,.18,True);ping(B*b,81,.046,.28,.13)
    for b,n in zip([4,4.5,5,6,25.9,32,34.55,36.74,38.94,41.18],[69,72,76,77,76,69,72,74,77,81]):ping(B*b,n,.038,-.21,.37)
    for i in range(11):snap(44*B+i,.053,(-1)**i*.19,3<=i<=5)
    for i in range(1,7):snap(90*B-i,.152 if i<=3 else .099,(-1)**i*.21,True)
    # A short constellation of bells at the rollover. The four-note signature returns in the lockup.
    for b,n in [(90,72),(90.09,76),(90.32,79),(90.72,84),(91.48,79),(92,81),(104,62),(104.16,69),(104.34,72),(104.6,76),(105.46,81),(107.5,74)]:ping(b*B,n,.057 if b<104 else .073, rng.uniform(-.45,.45),1.13 if b<104 else 1.42)
    for b in [90.23,91.54,93.45]:
        t=times(1.62); n=lpf(rng.normal(size=len(t)),3400); spark=np.zeros(len(t))
        for _ in range(90):
            a=int(rng.beta(1.7,3)*len(spark)*.92);spark[a:a+970]+=np.exp(-np.arange(970)/260)*rng.random()
        put(b*B,n*spark,.049,rng.uniform(-.75,.75))
    # Soft knee, no hard clipped samples. Short silent tail to prevent clicks on cut.
    mix*=smooth((END-np.arange(N)/R)/.64)[:,None];mix=1.12*mix
    mix=.90*np.tanh(mix/.90)
    with wave.open(str(A/'master.wav'),'wb') as f:
        f.setparams((2,2,R,0,'NONE','not compressed'));f.writeframes((mix*32767).round().astype('<i2').tobytes())
if __name__=='__main__':make_score()
