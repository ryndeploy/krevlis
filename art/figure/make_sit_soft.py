"""
Noah seated, his edge thinning out (룡 2026-12-25: he is a hallucination): src/assets/figure/sit_soft.png from sit.png,
which stays as it is. The middle is as black as before; at the outline it lets the room through, half in and half out,
so that he grows no thinner.

  python art/figure/make_sit_soft.py
"""
from PIL import Image, ImageFilter

im = Image.open('src/assets/figure/sit.png').convert('RGBA')
a = im.getchannel('A')
wide = a.filter(ImageFilter.GaussianBlur(9)).point(lambda v: max(0, min(255, round((v - 30) * 255 / 180))))
out = Image.new('RGBA', im.size, (0, 0, 0, 0))
out.putalpha(wide)
out.save('src/assets/figure/sit_soft.png', optimize=True)
