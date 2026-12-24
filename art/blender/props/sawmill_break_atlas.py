"""The pictures in the sawmill's break building (posters, notices, a newspaper, labels): tex/sawmill_break.png, 1024 x 1024.
Everything is drawn here; words are English, and none of them is a clue.   python art/blender/props/sawmill_break_atlas.py"""
import os, random
from PIL import Image, ImageDraw, ImageFont
random.seed(11); F = 'C:/Windows/Fonts/'; f = lambda n, s: ImageFont.truetype(F + n, s)
im = Image.new('RGB', (1024, 1024), '#c9c4b2'); d = ImageDraw.Draw(im)
def mid(x, y, t, ft, c): d.text((x, y), t, font=ft, fill=c, anchor='mm')
def lines(x0, x1, y0, y1, step, c='#6f6c62', w=2):
    for y in range(y0, y1, step): d.line((x0, y, x1 - random.choice((0, 0, 0, 8, 40)), y), fill=c, width=w)
def poster(x, head, body, bg, fg, band):
    d.rectangle((x, 0, x + 255, 383), fill=bg); d.rectangle((x + 8, 8, x + 247, 375), outline=fg, width=3); d.rectangle((x + 8, 8, x + 247, 74), fill=band)
    mid(x + 128, 41, head, f('arialbd.ttf', 34), '#e6e0cc')
    for i, t in enumerate(body): mid(x + 128, 300 + i * 30, t, f('arialbd.ttf', 21), fg)
# 0,0 four posters, 256 x 384 each
poster(0, 'HARD HATS', ('BEYOND THIS DOOR', 'NO EXCEPTIONS'), '#c7a53a', '#1c1b18', '#1c1b18')
d.pieslice((58, 118, 198, 258), 180, 360, fill='#1c1b18'); d.rectangle((40, 188, 216, 204), fill='#1c1b18'); d.rectangle((118, 108, 138, 188), fill='#c7a53a')
poster(256, 'LOCK IT OUT', ('BLADE STOPPED', 'POWER OFF', ), '#cfc9b6', '#5e1d18', '#7c2820')
d.ellipse((334, 110, 434, 210), outline='#5e1d18', width=12); d.rounded_rectangle((322, 168, 446, 264), 10, fill='#5e1d18'); d.ellipse((374, 196, 394, 216), fill='#cfc9b6'); d.rectangle((380, 210, 388, 238), fill='#cfc9b6')
poster(512, 'EARS + EYES', ('PLUGS AND GLASSES', 'AT EVERY SAW'), '#3b5a63', '#dcd7c6', '#1d3037')
for s in (-1, 1): d.ellipse((640 + s * 44 - 38, 140, 640 + s * 44 + 38, 210), outline='#dcd7c6', width=9)
d.arc((560, 96, 720, 250), 200, 340, fill='#dcd7c6', width=10)
poster(768, 'CLEAN UP', ('WIPE THE TABLE', 'WASH YOUR CUP'), '#d3cebc', '#2b4a38', '#2b4a38')
d.rounded_rectangle((846, 130, 930, 240), 12, fill='#2b4a38'); d.arc((914, 150, 964, 214), 270, 90, fill='#2b4a38', width=10)
# 0,384 384x480: the front page of the town's paper
d.rectangle((0, 384, 383, 863), fill='#c4c0b3'); mid(192, 414, 'The Gravehill Courier', f('timesbd.ttf', 34), '#23221f'); d.line((14, 440, 370, 440), fill='#23221f', width=2)
mid(192, 474, 'MORE SNOW ON THE WAY', f('timesbd.ttf', 28), '#23221f'); mid(192, 502, 'Plows out from five each morning, county says', f('timesi.ttf', 16), '#33322d')
d.rectangle((14, 522, 246, 676), fill='#8d8b84'); d.polygon([(14, 640), (90, 566), (150, 620), (206, 574), (246, 612), (246, 676), (14, 676)], fill='#b9b7af')
for i in range(9): x = 24 + i * 26; d.polygon([(x, 662), (x + 9, 606 + i % 3 * 9), (x + 18, 662)], fill='#4b4a46')
lines(258, 370, 526, 850, 8, w=2); lines(14, 126, 690, 850, 8, w=2); lines(136, 246, 690, 850, 8, w=2)
# 384,384 256x320: shifts, in ruled boxes with pencil marks
d.rectangle((384, 384, 639, 703), fill='#d2cdbd'); d.rectangle((384, 384, 639, 424), fill='#3f4a42'); mid(512, 404, 'BREAK TIMES', f('arialbd.ttf', 24), '#e2dece')
for i, (a, b) in enumerate((('MORNING', '9:30'), ('NOON', '12:00'), ('AFTERNOON', '3:00'))): d.text((402, 446 + i * 44), a, font=f('arialbd.ttf', 21), fill='#2a2c2b'); d.text((622, 446 + i * 44), b, font=f('arialbd.ttf', 21), fill='#7c2820', anchor='ra'); d.line((400, 480 + i * 44, 624, 480 + i * 44), fill='#8a877b', width=2)
lines(402, 620, 600, 690, 16)
# 640,384 192x320 and 832,384 192x320: typed notices
for x, h in ((640, 'NOTICE'), (832, 'FIRST AID')):
    d.rectangle((x, 384, x + 191, 703), fill='#d8d3c5' if h == 'NOTICE' else '#ccd0c4'); mid(x + 96, 412, h, f('courbd.ttf', 28), '#2a2a28' if h == 'NOTICE' else '#2b5a40'); lines(x + 18, x + 176, 446, 676, 17)
# 384,704: small labels. the coffee machine's plate, the jar's, the carton's, a blank card for the lockers, the first aid cross
d.rectangle((384, 704, 575, 767), fill='#1b1c1d'); mid(480, 736, 'MODEL 12', f('arialbd.ttf', 30), '#b9b6aa')
d.rectangle((576, 704, 703, 767), fill='#d6d1bf'); mid(640, 736, 'SUGAR', f('arialbd.ttf', 28), '#2b2a27')
d.rectangle((704, 704, 895, 831), fill='#6e4a2a'); mid(800, 744, 'GROUND', f('arialbd.ttf', 28), '#dccdaa'); mid(800, 784, 'COFFEE', f('arialbd.ttf', 36), '#dccdaa')
d.rectangle((896, 704, 1023, 767), fill='#bdb8a6'); d.rectangle((902, 710, 1017, 761), outline='#8b877a', width=2)
d.rectangle((384, 768, 511, 895), fill='#cfd0c8'); d.rectangle((432, 784, 463, 879), fill='#2b5a40'); d.rectangle((400, 816, 495, 847), fill='#2b5a40')
d.rectangle((512, 768, 703, 863), fill='#b9ad90'); mid(608, 816, 'FILTERS', f('arialbd.ttf', 34), '#4a3a24')
# 704,832 320x192: four playing cards' faces and backs
for i in range(4):
    x = 708 + i * 78; d.rounded_rectangle((x, 836, x + 71, 939), 6, fill='#d9d5c8')
    if i == 3: d.rectangle((x + 6, 842, x + 65, 933), fill='#4c2a2a')
    else: c = ('#23221f', '#7c2820', '#23221f')[i]; d.text((x + 6, 840), ('8', 'Q', '4')[i], font=f('timesbd.ttf', 26), fill=c); mid(x + 36, 892, ('♣', '♦', '♠')[i], f('seguisym.ttf', 40), c)
p = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'tex', 'sawmill_break.png'); im.save(p, optimize=True); print(p, os.path.getsize(p))
