"""Rebuild brand audio. --alarm-only needs NumPy and FFmpeg. For names, also
install kokoro-onnx and soundfile and set KOKORO_MODEL_DIR to the model folder.
"""
import argparse
from pathlib import Path
import os
import subprocess
import sys
import wave

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / '.tooling/phoneme-tts'))
import numpy as np


def quiet_alarm_gaps(sound, rate):
    """Suppress chatter, rumble and hiss between the four recorded blasts."""
    def ease(x):
        u = np.clip(x, 0, 1)
        return u * u * (3 - 2 * u)

    # These resonances recur in all four tails. Keep the echo intact, with
    # 60 Hz shoulders around each protected band to avoid ringing.
    freq = np.fft.rfftfreq(len(sound), 1 / rate)
    bands = [(840, 118), (1185, 140), (1700, 330), (2216, 157), (2565, 150), (5100, 160)]
    protected = np.maximum.reduce([
        ease((radius - abs(freq - center)) / 60) for center, radius in bands
    ])
    floor = .055 + .23 * ease((freq - 660) / 175) - .07 * ease((freq - 5500) / 300)
    noise = np.fft.irfft(np.fft.rfft(sound) * (1 - protected) * (1 - floor))

    # Match brand-guidelines/warning-cues.js. Leave every sample of the
    # sounding windows untouched. Crossfade only the noise at either edge.
    t = np.arange(len(sound)) % rate / rate
    gap = ease((t - .675) / .046) * ease((1 - t) / .008)
    cleaned = sound - gap * noise
    assert np.array_equal(cleaned[t < .675], sound[t < .675])
    return cleaned


def alarm():
    source = ROOT / 'assets/brand/missile-alert-loop.mp3'
    rate = 24000
    decoded = subprocess.check_output([
        'ffmpeg', '-loglevel', 'error', '-i', str(source),
        '-ac', '1', '-ar', str(rate), '-f', 'f32le', 'pipe:1'
    ])
    recording = np.frombuffer(decoded, dtype='<f4').astype(float)
    assert len(recording) == 4 * rate, 'Alarm timing changed. Check the cue windows.'
    # Reproduce the site's original mix before cleaning just the gaps.
    size,hop=2048,256
    window=np.hanning(size)
    padded=np.pad(recording,(size,size))
    starts=list(range(0,len(padded)-size+1,hop))
    spectra=np.array([np.fft.rfft(padded[start:start+size]*window) for start in starts])
    times=(np.array(starts)+size/2-size)/rate
    quiet=(times>=0)&(times<4)&(times%1>.76)&(times%1<.94)
    noise=np.median(abs(spectra[quiet]),axis=0)
    gain=np.clip(1-noise/(abs(spectra)+1e-9),.8,1)
    restored=np.zeros_like(padded);weight=np.zeros_like(padded)
    for start,frame in zip(starts,np.fft.irfft(spectra*gain,n=size)):
        restored[start:start+size]+=frame*window
        weight[start:start+size]+=window**2
    cleaned=(restored/np.maximum(weight,1e-9))[size:size+len(recording)]
    sound=(recording*.8+cleaned*.2)*.68
    difference=np.sqrt(np.mean((sound-recording*.68)**2))/np.sqrt(np.mean((recording*.68)**2))
    assert difference<.015,'The base mix must remain extremely close to the original'
    sound = quiet_alarm_gaps(sound, rate)
    output=ROOT / 'assets/brand/missile-alert-original-light.wav'
    with wave.open(str(output),'wb') as wav:
        wav.setparams((1,2,rate,len(sound),'NONE','not compressed'))
        wav.writeframes((np.clip(sound,-1,1)*32767).astype('<i2').tobytes())
    print(f'{output.name}: 4 seconds, original mix with reduced noise between pulses')


def names():
    from kokoro_onnx import Kokoro
    import soundfile as sf
    folder = Path(os.environ['KOKORO_MODEL_DIR'])
    engine = Kokoro(str(folder / 'kokoro-v1.0.onnx'), str(folder / 'voices-v1.0.bin'))
    base = 'ˌsɛɹiˈɔːɹə'
    voice = 'bf_emma'
    assert voice in engine.get_voices()
    for name, phonemes in [('seriaura', base), ('siriaura', 'ˌsɪɹiˈɔːɹə'), ('ser-eye-aura', 'sɜːɹˈaɪˌɔːɹə'), ('sewiauwa', base.replace('ɹ', 'w'))]:
        assert engine.tokenizer.known(phonemes) == phonemes
        samples, rate = engine.create(phonemes, voice=voice, speed=.95, lang='en-gb', is_phonemes=True)
        # Every name uses one continuous inference and exactly the same voice and settings.
        output = ROOT / f'assets/brand/{name}-emma.wav'
        sf.write(str(output), samples, rate, subtype='PCM_16')
        print(f'{output.name}: {len(samples) / rate:.2f} seconds, {phonemes}')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--alarm-only', action='store_true', help='Skip speech generation')
    args = parser.parse_args()
    alarm()
    if not args.alarm_only:
        names()
