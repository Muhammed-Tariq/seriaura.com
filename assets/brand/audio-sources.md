# Brand-page audio

## Current alarm

`missile-alert-loop.mp3` is an excerpt of
[Missile Alert](https://soundbible.com/2056-Missile-Alert.html) by BOMB SIREN
(CC BY 3.0). It covers 4.2 to 8.2 seconds of the
[original recording](https://soundbible.com/mp3/BOMB_SIREN-BOMB_SIREN-247265934.mp3)
with short fades at both edges.

`missile-alert-original-light.wav` is the four-second loop played on the
brand page. The base mix blends 80% of the recording with 20% of a lightly
denoised copy, then scales the result to 68%. The player volume remains 0.6.

A second pass reduces background chatter, rumble and hiss between the blasts.
It protects the recurring frequencies in the siren's echo and fades the
noise reduction in and out within each gap. The generator verifies that
all 64,800 samples in the four 675 ms blasts match the base mix exactly.
The visual pulses still follow the audio playhead using
`brand-guidelines/warning-cues.js`.

To rebuild just the alarm, install NumPy and FFmpeg and run
`python tools/generate-brand-audio.py --alarm-only` from the repository root.

## Current pronunciations

All four `*-emma.wav` clips use Kokoro v1.0 (82M), bf_emma at 0.95 speed,
via kokoro-onnx 0.6.1. This is the same British voice for every name.
Each is one continuous utterance, with explicit phonemes and no syllable joins:

- `seriaura-emma.wav`: /ˌsɛɹiˈɔːɹə/
- `siriaura-emma.wav`: /ˌsɪɹiˈɔːɹə/
- `ser-eye-aura-emma.wav`: /sɜːɹˈaɪˌɔːɹə/
- `sewiauwa-emma.wav`: /ˌsɛwiˈɔːwə/

Seriaura and Sewiauwa differ only in the two ɹ → w phonemes.
All files play locally without a live speech service.

Model: https://huggingface.co/hexgrad/Kokoro-82M (Apache 2.0)
Runtime: https://github.com/thewh1teagle/kokoro-onnx (MIT)
