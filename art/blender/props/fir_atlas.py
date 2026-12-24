"""Puts the four boughs fir_trees.py rendered and the log piles' bark on one picture, src/assets/sawmill/fir.webp."""
import os
import tempfile
import numpy as np
from PIL import Image, ImageFilter

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', '..'))
TMP = os.path.join(tempfile.gettempdir(), 'krevlis_fir')
out = Image.new('RGBA', (1024, 1024))
for i in range(4):  # v runs up in the model: tile 0, 1 lie above the bark, 2, 3 at the top
    b = Image.open(os.path.join(TMP, f'bough{i}.png')).convert('RGBA')
    a = np.asarray(b).astype(np.float32) / 255
    # colour runs out past the needles' edges, so smaller sizes of the picture have no dark rim
    rgb, al = a[..., :3] * a[..., 3:], a[..., 3:]
    fill = np.zeros_like(rgb)
    w = np.zeros_like(al)
    for r in (2, 8, 40):
        f = lambda x: np.asarray(Image.fromarray((np.clip(x, 0, 1) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(r))).astype(np.float32) / 255
        c, k = f(rgb), f(al[..., 0])[..., None]
        fill = np.where(w > 0.02, fill, c / np.maximum(k, 1e-3))
        w = np.maximum(w, k)
    a[..., :3] = a[..., :3] * al + fill * (1 - al)
    t = Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8), 'RGBA').resize((512, 384), Image.LANCZOS)
    out.paste(t, ((i % 2) * 512, 384 if i < 2 else 0))
bark = Image.open(os.path.join(ROOT, 'src/assets/sawmill/bark.webp')).convert('RGB').resize((512, 512), Image.LANCZOS)
for x in (0, 512):
    out.paste(bark.crop((0, 0, 512, 256)).convert('RGBA'), (x, 768))
p = os.path.join(ROOT, 'src/assets/sawmill/fir.webp')
out.save(p, 'WEBP', quality=88, method=6, exact=True)
print(os.path.getsize(p) // 1024, 'KB; covered', round(float((np.asarray(out)[:768, :, 3] > 110).mean()), 2))
