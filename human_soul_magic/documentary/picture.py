"""Render the captioned waveform edition from cut.py. Run from human_soul_magic."""
import json
import math
import textwrap
import subprocess
from pathlib import Path
from functools import lru_cache
import numpy as np
import imageio_ffmpeg
from scipy.io.wavfile import read
from PIL import Image, ImageDraw, ImageFont

work = Path('.local/film')
out = Path('documentary/screening')
items = json.loads((work/'edit.json').read_text())
rate, pcm = read(work/'master.wav',mmap=True)
fps = 12
gold,white,green,dim,ink = '#f5ba72','#f9efda','#78d7c4','#95acb0','#0c2028'
titles = {
'invitation':('The Held Beat','A listening experiment','ONE FINGER   /   ONE PULSE'),
'title':('The Held Beat','An inquiry by Ranadriel','3 PARTS ENTHUSIASM   /   1 PART SELF HYPNOTISM'),
'origin':('The cameraman','Two rooms in an edited Short','C01    /    9xFQJ-ZjquQ    /    TRACK UNKNOWN'),
'rounds':('Four rounds','A reading of the build','119 BPM    /    4 × 4 PAIRS    /    SYNTHESIS'),
'contrast':('What goes quiet?','A drop in the low frequencies','C01    /    BELOW 130 Hz    /    20.8 TO 21.9 s'),
'physics':('The second push','A passive oscillator, already moving','250 ms   −0.279     /     505 ms   +1.099     /     WORK'),
'spine':('The receptive body','A reflex and an open question','ROSSIGNOL & JONES   1976    /    YAHIA ET AL.   1992'),
'iran':('Persian Reng','Two pulses share one span','IRAN    /    TONBAK    ·    DAF    ·    SORNA'),
'egypt':('Maqsum','A space between strokes','EGYPT    /    DARBUKA    ·    RIQQ    ·    OUD'),
'hindi':('Hindi cinema','From one instrument to another','INDIA    /    DHOLAK    ·    TABLA    ·    SITAR'),
'ewe':('Agbadza','Seven strokes over twelve pulses','GHANA    /    EWE    /    GANKOGUI'),
'shona':('Interlock','Two players, one emerging line','ZIMBABWE    /    SHONA    /    MBIRA'),
'healing':('Keeping time','An account of healing dance','KALAHARI    /    JU/’HOANSI    /    ORIGINAL CLAP STUDY'),
'pause':('The shelf life','How long does anticipation last?','ELECTRONICA    /    TWO RETURNS'),
'return':('The Held Beat','Human Soul Magic Esoterica','RANADRIEL    /    RESEARCH & SOUND BY ORIEL')}
paths = ['/usr/share/fonts/truetype/'+p+'.ttf' for p in
         ['liberation/LiberationSerif-Regular','dejavu/DejaVuSans','dejavu/DejaVuSansMono']]
@lru_cache(None)
def font(i,size):
    return ImageFont.truetype(paths[i],size)

def put(d,x,y,s,f,size,color=white,anchor='lm'):
    d.text((x,y),s,font=font(f,size),anchor=anchor,fill=color)

def polar(a,r):
    return 972+r*math.sin(2*math.pi*a),305-r*math.cos(2*math.pi*a)

def dot(d,p,r,c):
    x,y=p
    d.ellipse((x-r,y-r,x+r,y+r),fill=c)

def ring(d,r,c,w=1):
    d.ellipse((972-r,305-r,972+r,305+r),outline=c,width=w)

def make(scene):
    title,sub,info = titles[scene]
    y,x = np.mgrid[:720,:1280]
    glow = np.exp(-((x-970)**2+(y-290)**2)/176000)
    bg = np.stack([9+14*glow,19+40*glow,27+39*glow],axis=2)
    im = Image.fromarray(bg.astype('uint8'))
    d=ImageDraw.Draw(im)
    put(d,72,51,'H U M A N   S O U L   M A G I C     /     E S O T E R I C A',2,17,gold)
    put(d,1208,51,'%02d   /   %02d'%(list(titles).index(scene)+1,len(titles)),2,18,dim,'rm')
    d.line((72,86,1208,86),'#375058')
    put(d,72,184,title,0,76 if len(title)<17 else 68)
    put(d,74,254,sub,1,29,green)
    put(d,76,309,info,2,18,dim)
    for radius in [132,155,158,188,198]:
        ring(d,radius,'#426061' if radius!=158 else '#988361')
    for i in range(96):
        d.line([polar(i/96,163),polar(i/96,184 if i%4==0 else 172)],gold if i%8==0 else '#638181',2)
    # A family of interlaced closed curves with different winding numbers.
    k = [4,3,5,4,6,2,7,6,8,5,12,8,3,4,3][list(titles).index(scene)]
    for j in range(16):
        p=np.linspace(0,1,481)
        r=87+(33+j*.7)*np.sin(2*np.pi*k*p+j*.15)
        d.line([polar(a,b) for a,b in zip(p,r)],['#376469','#45807a','#568d81','#74ac9d'][j//4])
    d.line((72,532,1208,532),'#375058')
    return im

def stamp(sec):
    m=round(sec*1000)
    return '00:%02d:%02d,%03d'%(m//60000,m//1000%60,m%1000)

def captions(item):
    s=item['label']
    music = s[-1] not in '.?'
    if music:
        s='[ '+s+' ]'
    lines=textwrap.wrap(s,58)
    groups=['\n'.join(lines[i:i+2]) for i in range(0,len(lines),2)]
    total=sum(map(len,groups))
    t=item['start']
    for block in groups:
        end=t+(item['end']-item['start'])*len(block)/total
        yield t,end,block,music
        t=end

caps=[c for i in items for c in captions(i)]
(out/'The-Held-Beat.srt').write_text(''.join(
    f'{n+1}\n{stamp(a)} --> {stamp(b)}\n{s}\n\n' for n,(a,b,s,music) in enumerate(caps)).rstrip()+"\n")
# Peak envelope of the preceding two seconds. No preview of the return.
peaks=np.max(abs(pcm[:len(pcm)//400*400].reshape(-1,400,2)),axis=(1,2))/32768
peaks=np.pad(peaks,(240,12))
proc=subprocess.Popen([imageio_ffmpeg.get_ffmpeg_exe(),'-loglevel','error','-y','-f','rawvideo',
    '-pix_fmt','rgb24','-s','1280x720','-r',str(fps),'-i','-','-i',str(work/'master.wav'),
    '-c:v','libx264','-threads','6','-preset','fast','-crf','21','-pix_fmt','yuv420p',
    '-c:a','aac','-b:a','160k','-movflags','+faststart',str(out/'The-Held-Beat.mp4')],stdin=subprocess.PIPE)
scene=None
for n in range(math.ceil(len(pcm)/rate*fps)):
    t=n/fps
    item=next((i for i in items if i['end']+.18>t),items[-1])
    if scene!=item['scene']:
        scene=item['scene']
        bg=make(scene)
    im=bg.copy()
    d=ImageDraw.Draw(im)
    j=n*10
    v=peaks[j:j+240]
    d.line((76,421,725,421),'#4a6d6a')
    for i,h in enumerate(v):
        if h>.001:
            x=76+i*2.7
            h=round(h**.72*85)
            d.line((x,421-h,x,421+h),green if i<220 else gold,2)
    put(d,76,502,'STEREO PEAKS    /    LAST 2 SECONDS',2,14,dim)
    ring(d,25+round(41*max(v[-10:])),green,2)
    dot(d,(972,305),6+round(10*max(v[-10:])),gold)
    s=item['label']
    if s[-1] not in '.?' and item['start']<=t<=item['end']:
        elapsed=t-item['start']
        if scene=='rounds':
            step=int(elapsed*119/120)
            for i in range(16):
                dot(d,polar(i/16,188),10 if i%4==0 else 7,gold if i<=step else ink)
        if scene in ('ewe','egypt','iran'):
            count,period,onsets={'ewe':(12,240/106,[0,2,4,5,7,9,11]),
                                'egypt':(8,240/102,[0,1,3,4,6]),
                                'iran':(16,120/112,[0,10 if s=='Unequal' else 8])}[scene]
            for i in onsets:
                dot(d,polar(i/count,188),10,gold)
            dot(d,polar(elapsed/period,188),7,white)
    for a,b,block,music in caps:
        if a<=t<b:
            d.multiline_text((640,615),block,font=font(1,31),fill=gold if music else white,
                             anchor='mm',spacing=12,align='center')
            break
    if s=='Coda':
        put(d,640,672,'SYNTHETIC NARRATION   /   KOKORO   •   ORIGINAL SOUND STUDIES   /   ORIEL',2,17,dim,'mm')
    if n in (300,940,1820,3000,4620):
        im.save(work/f'frame{n}.png')
    proc.stdin.write(im.tobytes())
proc.stdin.close()
assert proc.wait()==0
