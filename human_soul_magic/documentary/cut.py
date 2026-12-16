"""Edit list and stereo master for The Held Beat. No external media."""
import csv
import json
import subprocess
from pathlib import Path

import imageio_ffmpeg
import numpy as np
import pyloudnorm as pyln
from scipy.io.wavfile import read, write

RATE = 48000
work = Path('.local/film')
work.mkdir(parents=True, exist_ok=True)
out = Path('documentary/screening')
out.mkdir(exist_ok=True)
meter = pyln.Meter(RATE)


def read_pcm(path):
    rate, y = read(path)
    assert rate == RATE
    return y.astype('float32') / 32768


def excerpt(key, section, beats, offset=0, **settings):
    base = Path('.local/ensemble')
    if settings:
        base = work / 'variants' / key
        config = work / 'options.json'
        config.write_text(json.dumps(dict(key=key, **settings)))
        subprocess.run(['node','ensemble/bounce.cjs',config,base],check=True)
    data = json.loads((base / (key+'.json')).read_text())
    music = read_pcm(base / (key+'.wav'))
    beat = data['beat']
    a = data['sections'][section]['start'] + offset*beat
    return music[round(a*RATE):round((a+beats*beat)*RATE)].copy()


def fade(y, end=.14):
    y[:96] *= np.linspace(0,1,96)[:,None]
    size = round(end*RATE)
    y[-size:] *= np.linspace(1,0,size)[:,None]
    return y


def loud(y, target=-17):
    gain = 10**((target-meter.integrated_loudness(y))/20)
    return y * min(.86/abs(y).max(),gain)


def quiet(t):
    return np.zeros((round(t*RATE),2),dtype='float32')


drop = excerpt('electronic',4,16,-8,hold='air')
left = round(8*60/119*RATE)
right = round(12*60/119*RATE)
assert not drop[left+1:right-1].any()
# Reuse the exact sound on either side, including the mix gain and fades.
short = loud(fade(drop))
long = np.vstack((short[:left+5],quiet(4*60/119),short[left+5:]))
assert np.array_equal(short[~(short==0)],long[~(long==0)])
music = {
    'start': [('Finger pulse',excerpt('electronic',4,16,-8,hold='air',levels=[1,.45,.5,.25,0]))],
    'count': [('Four rounds',excerpt('c01',1,36))],
    'what': [('High line',excerpt('c01',5,12,-4,repeats=1)),
             ('Drum decay',excerpt('c01',5,12,-4,repeats=1,hold='air'))],
    'iran': [('Even',excerpt('reng',1,8,human=0)),
             ('Unequal',excerpt('reng',1,8,human=0,split=62.5))],
    'egypt': [('Darbuka',excerpt('maqsum',0,8))],
    'egypt2': [('Darbuka, riqq, oud',excerpt('maqsum',2,8))],
    'film': [('Dholak',excerpt('filmi',0,8))],
    'film2': [('Strings',excerpt('filmi',4,12,-4))],
    'bell': [('Bell alone',excerpt('ewe',0,8))],
    'bell2': [('Bell with claps',excerpt('ewe',2,12))],
    'mbira': [('First line',excerpt('shona',0,8))],
    'mbira2': [('Interlock',excerpt('shona',1,12))],
    'claps': [('Claps',excerpt('hands',1,12))],
    'test': [('Interval A',short),('Interval B',long)],
    'end': [('Coda',excerpt('shona',5,16))],
}
beds = {'title':('shona',0), 'origin':('c01',0), 'physics':('filmi',4),
        'spine':('shona',0),'pause':('electronic',2),'return':('shona',1)}
pieces = [quiet(.45)]
timeline = []


def add(item, title, y, gap):
    start = sum(map(len,pieces))
    timeline.append(dict(scene=item['scene'],id=item['id'],label=title,
                         start=start/RATE,end=(start+len(y))/RATE))
    pieces.extend([y,quiet(gap)])


for row in csv.DictReader(open('documentary/script.tsv'),delimiter='\t'):
    key = row['id']
    voice = read_pcm(Path('.local/narration')/(key+'.wav'))
    voice = loud(np.column_stack([voice,voice]), -16)
    add(row,row['text'],voice,.56 if key in music else .39)
    for name, source in music.get(key,[]):
        y = source if key=='test' else loud(fade(source,1.5 if key=='end' else .14))
        add(row,name,y,.92 if key=='test' else .54)

master = np.vstack(pieces)
for scene,(key,index) in beds.items():
    items = [item for item in timeline if item['scene']==scene and
             (scene!='return' or item['id']=='last' or item['label'].startswith('A musician'))]
    start = round(items[0]['start']*RATE)
    end = round(items[-1]['end']*RATE)
    y = excerpt(key,index,100)[:end-start]
    y = loud(fade(y,1.2),-35)
    y[:RATE] *= np.linspace(0,1,RATE)[:,None]
    master[start:start+len(y)] += y
assert np.max(np.abs(master)) < 1
(work/'edit.json').write_text(json.dumps(timeline,indent=2,ensure_ascii=False))
write(work/'master.wav',RATE,np.rint(master*32767).astype('int16'))
print(len(master)/RATE,'seconds',20*np.log10(abs(master).max()),'dBFS')
subprocess.run([imageio_ffmpeg.get_ffmpeg_exe(),'-loglevel','error','-y','-i',work/'master.wav',
                '-metadata','title=The Held Beat','-metadata','artist=Human Soul Magic Esoterica',
                '-b:a','160k',out/'The-Held-Beat.mp3'],check=True)
