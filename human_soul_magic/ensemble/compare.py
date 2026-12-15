"""Private C01 resynthesis by time-varying band gain. No source phase is copied.

Run in human_soul_magic after node ensemble/bounce.cjs c01. Stores working
audio in .local only. A short, numeric, section-level report can be published.
"""
import csv
import hashlib
import json
from pathlib import Path

import av
import numpy as np
import pyloudnorm as pyln
from scipy import signal
from scipy.io import wavfile
from scipy.ndimage import gaussian_filter1d

RATE = 48000
HERE = Path(__file__).resolve().parents[1]
PRIVATE = HERE / '.local'
OUT = PRIVATE / 'ensemble'
SOURCE = PRIVATE / 'clip.webm'
REF_HASH = '96d565e229e61fc695b79960a9bd7d7fcc0135ee45fe7ca264d2cf5b62479c75'
METER = pyln.Meter(RATE)
EPS = 1e-12


def read_original():
    if hashlib.sha256(SOURCE.read_bytes()).hexdigest() != REF_HASH:
        raise ValueError('The measurements below require the recorded C01 source file.')
    with av.open(str(SOURCE)) as media:
        frames = list(media.decode(audio=0))
        assert all(f.sample_rate == RATE and f.format.name == 'fltp' for f in frames)
        return np.concatenate([f.to_ndarray().T for f in frames], axis=0)


def mono(x):
    return x.mean(axis=1)


def db(x):
    return 20 * np.log10(np.maximum(np.abs(x), EPS))


def rms(x):
    return np.sqrt(np.mean(x.astype(np.float64)**2, axis=0))


def match(x, lufs):
    target = lufs - METER.integrated_loudness(x)
    gain = min(target, -1.3 - db(np.max(np.abs(x))))
    return x * 10**(gain / 20)


def stft(x, n, hop):
    return signal.stft(x, RATE, window='hann', nperseg=n, noverlap=n-hop,
                       boundary='zeros', padded=True)[2]


def band_gain(reference, dry, amount=1.0):
    # Pool the two waveforms into perceptually broad, overlapping bands.
    # Interpolate corrections back to frequency bins. Preserve the complex
    # phase and within-band harmonic structure of the synthesis.
    length = len(dry)
    n, hop = 2048, 320
    f = np.fft.rfftfreq(n, 1 / RATE)
    centers = np.geomspace(42, 16700, 32)
    pos = np.interp(np.log(f+1), np.log(centers+1), np.arange(len(centers)))
    weight = np.maximum(0, 1 - np.abs(pos[None, :] - np.arange(len(centers))[:, None]))
    band_powers = []
    for x in [reference, dry]:
        z = stft(mono(x), n, hop)
        energy = weight @ (z.real**2 + z.imag**2)
        band_powers.append(gaussian_filter1d(energy, .50, axis=1))
    delta = 10*np.log10((band_powers[0]+1e-10)/(band_powers[1]+1e-10))
    correction = 10**(amount*(weight.T @ np.clip(delta, -42, 34))/20)
    result = []
    for lane in dry.T:
        z = stft(lane, n, hop)
        _, y = signal.istft(z * correction, RATE, window='hann', nperseg=n, noverlap=n-hop)
        result.append(y[:length])
    return np.ascontiguousarray(np.stack(result, axis=1), dtype=np.float32)


def describe(x):
    v = mono(x)
    low = signal.sosfilt(signal.butter(4, 130, fs=RATE, output='sos'), v)
    windows = np.lib.stride_tricks.sliding_window_view(v, 1920)[::240]
    spec = abs(np.fft.rfft(windows*np.hanning(1920)))[:, 1:400]
    flux = np.maximum(np.diff(np.log1p(spec), axis=0), 0).sum(axis=1)
    def envelope(y):
        return db(rms(y[:len(y)//480*480].reshape(-1,480).T))
    return dict(full=envelope(v), bass=envelope(low), flux=flux, waveform=v)


def report(data):
    stats = {k: describe(x) for k, x in data.items()}
    bounds = [0, 4.56, 8.605, 12.63, 16.665, 20.695, 28.75, 36.82, 38.47]
    rows = []
    for lo, hi in [(0, 38.47), *zip(bounds, bounds[1:])]:
        for key, v in stats.items():
            r = stats['source']
            def compare_at(field, scale):
                sl = slice(round(lo*scale), round(hi*scale))
                return np.corrcoef(r[field][sl], v[field][sl])[0,1]
            sel = slice(round(lo*100), round(hi*100))
            rows.append([key, lo, hi, compare_at('full',100), compare_at('bass',100),
                         compare_at('flux',200), compare_at('waveform',RATE),
                         np.mean(abs(r['bass'][sel]-v['bass'][sel]))])
    with (OUT/'comparison.csv').open('w') as out:
        writer = csv.writer(out, lineterminator='\n')
        writer.writerow(['version','start_s','end_s','level_r','low_r','flux_r',
                         'sample_r','mean_abs_low_error_db'])
        for row in rows:
            writer.writerow(row[:3]+[round(float(x),5) for x in row[3:]])
    for row in rows[:3]:
        print(row[0], 'r(level, bass, flux, samples), low MAE', np.round(row[3:],4))


def main():
    rate, raw = wavfile.read(OUT / 'c01.wav')
    assert rate == RATE and raw.shape[1] == 2
    dry = raw.astype('float32') / 32768
    ref = read_original()
    if abs(len(ref)-len(dry)) > 80:
        raise ValueError('Use the default C01 score for this comparison.')
    n = min(len(ref),len(dry))
    ref, dry = ref[:n], dry[:n]
    level = METER.integrated_loudness(dry)
    source = match(ref, level)
    guided = match(band_gain(source, dry), level)
    versions = dict(source=source, score=dry, guided=guided)
    measures = {}
    for key, audio in versions.items():
        measures[key] = dict(lufs=round(float(METER.integrated_loudness(audio)),3),
                             peak_dbfs=round(float(db(np.max(abs(audio)))),3))
        if key != 'score':
            wavfile.write(OUT/(key+'.wav'), RATE, np.round(32767*audio).astype('<i2'))
    print(measures)
    (OUT/'levels.json').write_text(json.dumps(measures,indent=2)+'\n')
    report(versions)


if __name__ == '__main__':
    main()
