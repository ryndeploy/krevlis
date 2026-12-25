"""
The sheet of locker_nathan.py (tex/locker_nathan.png): the top halves of Nathan's three shift change requests (E-23), and
the digits of his padlock's wheels. Approved with ACT 03's script (2026-12-25): nights to days, the reason left blank, no
filing stamp, dated February 9, 10 and 12.

  python art/blender/props/locker_nathan_atlas.py
"""
import os
import random
from PIL import Image, ImageDraw, ImageFont

random.seed(23)
F = lambda n, s: ImageFont.truetype('C:/Windows/Fonts/' + n, s)
im = Image.new('RGB', (1024, 1024), (205, 200, 184))
d = ImageDraw.Draw(im)
INK, PEN = (44, 44, 42), (28, 36, 92)
for k, day in enumerate((9, 10, 12)):
    y = k * 332
    d.rectangle((0, y, 639, y + 331), fill=(214 - k * 2, 209 - k * 2, 192 - k * 3))
    for _ in range(900):  # the paper's grain
        x_, y_ = random.randrange(640), y + random.randrange(332)
        c = im.getpixel((x_, y_))
        im.putpixel((x_, y_), tuple(v - random.randrange(12) for v in c))
    d.text((28, y + 22), 'SHIFT CHANGE REQUEST', font=F('arialbd.ttf', 31), fill=INK)
    d.text((28, y + 60), 'Gravehill Sawmill', font=F('arial.ttf', 18), fill=INK)
    d.line((28, y + 90, 612, y + 90), fill=INK, width=3)
    lab, pen = F('arialbd.ttf', 17), F('segoeprb.ttf', 29)
    d.text((28, y + 112), 'DATE', font=lab, fill=INK)
    d.line((92, y + 134, 262, y + 134), fill=INK, width=2)
    d.text((104 + random.randrange(8), y + 130), f'2/{day}/26', font=pen, fill=PEN, anchor='ls')
    d.text((288, y + 112), 'NAME', font=lab, fill=INK)
    d.line((350, y + 134, 612, y + 134), fill=INK, width=2)
    d.text((364 + random.randrange(8), y + 130), 'Nathan Cole', font=pen, fill=PEN, anchor='ls')
    for x, t, on in ((28, 'FROM', 1), (330, 'TO', 0)):
        d.text((x, y + 166), t, font=lab, fill=INK)
        for j, n in enumerate(('NIGHT', 'DAY')):
            bx = x + (66 if t == 'FROM' else 40) + j * 108
            d.rectangle((bx, y + 164, bx + 19, y + 183), outline=INK, width=2)
            d.text((bx + 27, y + 166), n, font=lab, fill=INK)
            if j != on:
                d.line((bx + 3, y + 167, bx + 18, y + 182), fill=PEN, width=4)
                d.line((bx + 19, y + 163, bx + 2, y + 183), fill=PEN, width=4)
    d.text((28, y + 212), 'REASON', font=lab, fill=INK)
    for q in (230, 262):
        d.line((112 if q == 230 else 28, y + q, 612, y + q), fill=INK, width=2)
    d.text((28, y + 292), 'OFFICE USE', font=lab, fill=INK)
    d.text((150, y + 292), 'RECEIVED', font=lab, fill=INK)
    d.rectangle((252, y + 278, 612, y + 320), outline=INK, width=2)
d.rectangle((700, 0, 760, 480), fill=(24, 24, 25))
for k in range(10):
    d.text((730, k * 48 + 24), str(k), font=F('arialbd.ttf', 42), fill=(226, 224, 214), anchor='mm')
im.save(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'tex', 'locker_nathan.png'))
