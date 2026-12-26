"""거울 속 형체(307호 욕실): OpenAI로 만든 흰 배경 그림 -> 배경이 투명한 webp.
usage: python make_stranger.py in.png out.webp
"""
import sys
import numpy as np
from PIL import Image, ImageFilter

im = np.asarray(Image.open(sys.argv[1]).convert('RGB')).astype(np.float32)
lum = im.mean(2)
a = np.clip((236 - lum) / (236 - 78), 0, 1)
# white mixed into the edge is taken out again: what is left of the figure there is black
rgb = np.clip((im - 255 * (1 - a[..., None])) / np.maximum(a[..., None], 0.05), 0, 70)
# its rim stays black: the game lifts the traces of cloth and skin, and a grey rim would shine
soft = Image.fromarray((a * 255).astype(np.uint8)).filter(ImageFilter.MinFilter(9)).filter(ImageFilter.GaussianBlur(7))
rgb *= np.clip((np.asarray(soft).astype(np.float32) / 255 - 0.45) / 0.5, 0, 1)[..., None]
ys, xs = np.where(a > 0.3)
box = (max(0, xs.min() - 12), max(0, ys.min() - 12), min(im.shape[1], xs.max() + 12), ys.max() + 4)
out = Image.fromarray(np.dstack([rgb, a * 255]).astype(np.uint8), 'RGBA').crop(box)
out = out.resize((round(out.width * 1024 / out.height), 1024), Image.LANCZOS)
r, g, b, al = out.split()
out.putalpha(al.filter(ImageFilter.GaussianBlur(0.8)))
out.save(sys.argv[2], quality=86, method=6)
print(out.size, 'w/h', out.width / out.height)
