"""
What the design fixes about the two papers in the guard booth, written on their sheet (tex/sawmill_booth.png), over
what is there; can be run again.
  the roster (E-21): the dates of its three weeks (2026-02-02 .. 22), and N. COLE on the night of Friday the 13th
  the gate log (E-22): two lines in another hand (heavier, upright, black)
Everything else stays an unreadable scrawl. Then run sawmill_booth.py in Blender and python tools/pack_models.py.

  python art/blender/props/sawmill_booth_atlas.py
"""
import os
import random
from PIL import Image, ImageDraw, ImageFont

P = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'tex', 'sawmill_booth.png')
im = Image.open(P).convert('RGB')
d = ImageDraw.Draw(im)
PAPER, LINE, INK = im.getpixel((300, 422)), (106, 105, 98), (28, 32, 66)
X = [97, 182, 267, 352, 437, 522, 607, 692]
Y = [467, 501, 535, 569, 603, 637, 670, 704, 738, 772]
small = ImageFont.truetype('C:/Windows/Fonts/courbd.ttf', 12)
hand = ImageFont.truetype('C:/Windows/Fonts/segoeprb.ttf', 17)
for week in range(3):
    for day in range(7):
        x, y = X[day], Y[week * 3]
        d.rectangle((x + 66, y + 2, x + 83, y + 13), fill=PAPER)
        d.text((x + 82, y + 2), str(2 + week * 7 + day), font=small, fill=(40, 40, 42), anchor='ra')
d.rectangle((X[4] + 2, Y[5] + 2, X[5] - 2, Y[6] - 2), fill=PAPER)
d.text((X[4] + 7, Y[5] + 16), 'N. Cole', font=hand, fill=INK, anchor='lm')

GX = [716, 790, 864, 938, 1012]
random.seed(5)
for y0, y1 in ((569, 591), (637, 659)):
    for x0, x1 in zip(GX, GX[1:]):
        d.rectangle((x0 + 2, y0 + 2, x1 - 2, y1 - 2), fill=PAPER)
        x = x0 + 9
        while x < x1 - 22 - random.random() * 12:  # upright strokes with a foot
            top = y0 + random.choice((4, 5, 8))
            d.line((x, top, x, y1 - 5), fill=(20, 20, 22), width=2)
            d.line((x, y1 - 5, x + 5, y1 - 5 - random.choice((0, 5, 9))), fill=(20, 20, 22), width=2)
            x += random.choice((7, 8, 10))
im.save(P)
