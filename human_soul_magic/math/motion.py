"""Exploratory image coordinates only. Fixed crop for the 25–31 s shot."""
import csv
import av
import numpy as np
from scipy.signal import detrend

samples = []
with av.open('.local/frames.mp4') as stream:
    for frame in stream.decode(video=0):
        if frame.time >= 31:
            break
        if frame.time < 25:
            continue
        assert (frame.width,frame.height)==(720,1280)
        gray = frame.to_ndarray(format='gray')
        row = [round(frame.time,6)]
        for threshold in (75,105,135):
            # Find first sustained dark region (45 of 50 rows) below the white shirt.
            width = (gray[550:790,260:455]<threshold).sum(axis=1)
            row.append(550+int(np.flatnonzero(np.convolve((width>=100).astype(int), np.ones(50), "valid")>=45)[0]))
        samples.append(row)
with open('evidence/motion.csv','w') as out:
    rows = csv.writer(out, lineterminator='\n')
    rows.writerow(['time_s','edge75_px','edge105_px','edge135_px'])
    rows.writerows(samples)
t,*curves = np.array(samples).T
assert len(t)==180 and np.allclose(np.diff(t),1/30,atol=1e-6)
for y in curves:
    a = detrend(y)
    freqs = np.arange(50,401)/100
    power = abs(np.exp(-2j*np.pi*np.outer(freqs,t))@a)
    print(y.min(),y.max(),freqs[power.argmax()],
          [round(float(np.corrcoef(a[:-n],a[n:])[0,1]),3) for n in [15,30]])
