"""Render narration locally. Run from human_soul_magic."""
import csv
from pathlib import Path
from hashlib import sha256
from kokoro_onnx import Kokoro
from scipy.io.wavfile import write
from scipy.signal import resample_poly
import numpy as np

root = Path('.local/narration')
engine = Kokoro(str(root/'kokoro-v1.0.onnx'), str(root/'voices-v1.0.bin'))
for row in csv.DictReader(open('documentary/script.tsv'), delimiter='\t'):
    text = row['text']
    for word, reading in [('Ranadriel', 'Rana dreel'), ('Ewe dance Agbadza','Eh veh dance Ag bah dzah'),
                          ('Ju/’hoansi', 'Zhoon twah see'), ('maqsum','mak soom'),
                          ('mbira','mbeera'), ('dholak','dole uck'), ('3 parts','three parts'), ('1 part','one part')]:
        text = text.replace(word, reading)
    path = root / (row['id']+'.wav')
    cache = root / (sha256(('af_heart.96'+text).encode()).hexdigest()+'.wav')
    if not cache.exists():
        a, sr = engine.create(text, 'af_heart', speed=.96, lang='en-us')
        a = resample_poly(a, 48000, sr)
        ix = np.where(abs(a)>.003)[0]
        a = a[max(0,ix[0]-2600):ix[-1]+4400]
        write(cache,48000,(a*(29000/abs(a).max())).astype('int16'))
    path.write_bytes(cache.read_bytes())
    print(row['id'],flush=True)
