"""Confirm the listening comparison and fully decode both screening files."""
import json
import subprocess
from pathlib import Path
import imageio_ffmpeg
import numpy as np
from scipy.io.wavfile import read

work = Path('.local/film')
rate, samples = read(work/'master.wav', mmap=True)
edits = json.loads((work/'edit.json').read_text())
a,b = [samples[round(x['start']*rate):round(x['end']*rate)] for x in edits if x['label'].startswith('Interval ')]
extra = round(rate*4*60/119)
middle = round(rate*10*60/119)
assert not a[middle-45000:middle+45000].any()
assert not b[middle:middle+extra].any()
assert np.array_equal(a, np.vstack((b[:middle],b[middle+extra:])))
assert all(a["end"] <= b["start"] for a,b in zip(edits, edits[1:]))
print(len(edits), 'edits. Matched breaks pass with', extra, 'additional zero samples per channel.')
for suffix in ['mp3','mp4']:
    path = Path('documentary/screening/The-Held-Beat.'+suffix)
    info = subprocess.check_output([imageio_ffmpeg.get_ffmpeg_exe(),'-v','error','-xerror','-progress',
        'pipe:1','-i',str(path),'-f','null','-'],text=True)
    duration = int(info.split('out_time_us=')[-1].splitlines()[0])/1e6
    assert abs(duration-len(samples)/rate)<.12
    print(path,duration)
