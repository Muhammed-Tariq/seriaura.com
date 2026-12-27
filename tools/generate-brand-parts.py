"""Crop authored logo characters/hearts for independent animation; no resampling."""
from pathlib import Path
from PIL import Image

folder = Path(__file__).resolve().parents[1] / 'assets/brand'
logo = Image.open(folder / 'logo.png').convert('RGBA')
for name, left, right in [('a', 735, 1145), ('u', 1145, 1520), ('ra', 1520, 1886)]:
    logo.crop((left, 107, right, 474)).save(folder / f'glyph-{name}.png')
# The other four slots repeat these crops in manual-interactions.js.
hearts = [logo.crop((left, 0, left + 72, 72)) for left in range(595, 1220, 104)]
for index, source in enumerate([1, 2, 3, 2, 1, 2, 1]):
    if hearts[index].tobytes() != hearts[source - 1].tobytes():
        raise ValueError('The wordmark has changed. Update the heart slots in manual-interactions.js.')
for index, heart in enumerate(hearts[:3], 1):
    heart.save(folder / f'heart-{index}.png')
