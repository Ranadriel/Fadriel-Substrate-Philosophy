"""Extract the six-second display traces from C01. Run in human_soul_magic."""
import csv
import av
import numpy as np
from scipy.signal import find_peaks

with av.open('.local/clip.webm') as stream:
    frames = list(stream.decode(audio=0))
    assert all(f.sample_rate == 48000 and f.format.is_planar for f in frames)
    x = np.concatenate([f.to_ndarray().mean(axis=0) for f in frames])
# Window ends coincide with first and subsequent 5 ms bins, as in pulse.py.
samples = x[25*48000:31*48000].reshape(-1,240)
windows = np.lib.stride_tricks.sliding_window_view(x,1920)[::240]
spectrum = np.abs(np.fft.rfft(windows*np.hanning(1920)))[:,1:400]
flux = np.maximum(0,np.diff(np.log1p(spectrum),axis=0)).sum(axis=1)
peaks = set(find_peaks(flux,distance=25)[0])
with open('evidence/cues.csv','w') as out:
    writer = csv.writer(out,lineterminator=chr(10))
    writer.writerow(['time_s','mono_min','mono_max','flux','local_peak'])
    for n,block in enumerate(samples):
        i = 25*200+n-5  # 25 ms centre offset of the second spectral frame
        writer.writerow([25+n/200,round(float(min(block)),4),round(float(max(block)),4),
                         round(flux[i],3),int(i in peaks)])
