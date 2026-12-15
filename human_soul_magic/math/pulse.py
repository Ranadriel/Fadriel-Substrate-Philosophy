"""Estimate recurrence of spectral changes. Run from human_soul_magic."""
import csv
import hashlib
from pathlib import Path
import av
import numpy as np
from scipy.signal import find_peaks

path = Path('.local/clip.webm')
with av.open(str(path)) as stream:
    frames = list(stream.decode(audio=0))
    assert all(f.sample_rate == 48000 and f.format.is_planar for f in frames)
    x = np.concatenate([f.to_ndarray().mean(axis=0) for f in frames])
print(hashlib.sha256(path.read_bytes()).hexdigest(), len(x)/48000)
# 40 ms Hann window, 5 ms hop. Keep time origin at first decoded sample.
windows = np.lib.stride_tricks.sliding_window_view(x, 1920)[::240]
spectrum = np.abs(np.fft.rfft(windows*np.hanning(1920)))
flux = np.maximum(0, np.diff(np.log1p(spectrum), axis=0))
with open('evidence/recurrence.csv', 'w') as out:
    rows = csv.writer(out, lineterminator='\n')
    rows.writerow(['band_Hz','start_s','end_s','rank','lag_ms','correlation'])
    for lo, hi in [(25,10000),(25,250),(250,10000)]:
        envelope = flux[:,lo//25:hi//25].sum(axis=1)
        for start, end in [(0,len(x)/48000),(0,12),(12,24),(24,36)]:
            y = envelope[int(start*200):int(end*200)]
            y = y - y.mean()
            ac = np.correlate(y,y,'full')[len(y)-1:]/np.dot(y,y)
            peaks, _ = find_peaks(ac, distance=12)
            ranked = sorted((i for i in peaks if 20 <= i <= 400),
                            key=lambda i: -ac[i])
            for rank, i in enumerate(ranked[:8], 1):
                rows.writerow([f'{lo}-{hi}', start, end, rank, i*5, round(ac[i],5)])

# Phase concentration for alternative equally spaced subdivisions.
# Use the same period for all windows. Magnitude is independent of phase origin.
with open('evidence/grid.csv','w') as out:
    rows = csv.writer(out, lineterminator='\n')
    rows.writerow(['start_s','end_s','cycle_s','peaks','slots','concentration'])
    envelope = flux[:,1:400].sum(axis=1)
    hits, _ = find_peaks(envelope, distance=14, prominence=np.std(envelope)*0.5)
    times = .025 + hits*.005
    for start, end in [(0,12),(12,24),(24,36)]:
        t = times[(times>=start)&(times<end)]
        for period in [1.005,120/119,1.010]:
            for k in [2,3,4,6,8,12]:
                strength = abs(np.exp(2j*np.pi*k*t/period).mean())
                rows.writerow([start,end,round(period,7),len(t),k,round(strength,4)])
