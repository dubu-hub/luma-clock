# Rebuild after changing the bundled track (requires numpy and imageio-ffmpeg).
# The three bytes per 1/32 s are music levels, not a recording. This lets the
# native demo player drive the lights without opening any recording permission.
from pathlib import Path
import numpy as np
import imageio_ffmpeg, subprocess

root = Path(__file__).resolve().parents[1]
rate, size = 32000, 2048
pcm = np.frombuffer(subprocess.check_output([imageio_ffmpeg.get_ffmpeg_exe(), '-v', 'error',
    '-i', str(root/'assets/blue-hour.mp3'), '-ac', '1', '-ar', str(rate), '-f', 'f32le', '-']), dtype='<f4')
frames = np.lib.stride_tricks.sliding_window_view(np.pad(pcm, size//2), size)[::rate//32]
power = np.abs(np.fft.rfft(frames * np.blackman(size),axis=1)) / size
volume = np.clip((20*np.log10(np.maximum(power,1e-8))+85)/69, 0, 1)
hz = np.fft.rfftfreq(size,1/rate)
bands = [np.mean(volume[:,(hz>=a)&(hz<b)]**2,axis=1)**.5 for a,b in [(35,170),(170,1400),(1600,8400)]]
(root/'android/blue-hour.bands').write_bytes((np.stack(bands,axis=1)*255).astype('uint8').tobytes())
