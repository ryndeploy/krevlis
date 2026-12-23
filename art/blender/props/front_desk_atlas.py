"""The pictures on the front desk (labels, forms, the screen, the notices): tex/front_desk_items.png, 1024 x 1536.
Everything is drawn here; words are English, and none of them is a clue.   python art/blender/props/front_desk_atlas.py"""
import os, random
from PIL import Image, ImageDraw, ImageFont, ImageFilter
random.seed(3); F = 'C:/Windows/Fonts/'; f = lambda n, s: ImageFont.truetype(F + n, s)
im = Image.new('RGB', (1024, 1536), '#c9c5b6'); d = ImageDraw.Draw(im)
def mid(b, t, ft, c): d.text(((b[0] + b[2]) / 2, (b[1] + b[3]) / 2), t, font=ft, fill=c, anchor='mm')
def scrawl(x, y, w, c='#2a3354', a=4):
    p = [(x, y)]
    while p[-1][0] < x + w: p.append((p[-1][0] + random.uniform(2, 5), y + random.uniform(-a, a)))
    d.line(p, fill=c, width=2)
# 0,0 512x300: the desk computer's screen
d.rectangle((0, 0, 511, 299), fill='#0d1a26'); d.rectangle((0, 0, 511, 34), fill='#23465f'); d.text((12, 7), 'GRAVEHILL PD   FRONT DESK', font=f('arialbd.ttf', 18), fill='#dfe8ec')
for i, (a, b) in enumerate((('LOST PROPERTY', 'OPEN'), ('NOISE COMPLAINT', 'CLOSED'), ('TOWED VEHICLE', 'OPEN'), ('PARKING PERMIT', 'PENDING'), ('LOST PROPERTY', 'CLOSED'), ('WELFARE CHECK', 'CLOSED'), ('STREET LIGHT OUT', 'REFERRED'))):
    y = 48 + i * 27
    if i == 0: d.rectangle((6, y - 3, 505, y + 21), fill='#1d3a50')
    d.text((14, y), a, font=f('consola.ttf', 17), fill='#b9cdd6'); d.text((350, y), b, font=f('consolab.ttf', 17), fill='#d9b45a' if b != 'CLOSED' else '#6f8a86')
d.rectangle((6, 246, 505, 290), outline='#3d6079'); d.text((14, 258), 'SEARCH NAME / PLATE / CASE NO._', font=f('consola.ttf', 16), fill='#7f9aa8')
# 0,300 512x112: the name plate
d.rectangle((0, 300, 511, 411), fill='#1b1712'); d.rectangle((8, 308, 503, 403), outline='#a98b46', width=3); mid((0, 300, 511, 411), 'SGT. F. DOYLE', f('arialbd.ttf', 56), '#d3b46a')
# 512,0 512x384: the visitors' log, two pages
d.rectangle((512, 0, 1023, 383), fill='#d3cebd'); d.line((768, 0, 768, 383), fill='#8f8a7a', width=3)
for x0 in (512, 770):
    d.text((x0 + 14, 10), 'VISITOR LOG', font=f('courbd.ttf', 20), fill='#26292e')
    for k, h in enumerate(('NAME', 'TO SEE', 'IN', 'OUT')): d.text((x0 + (14, 116, 184, 218)[k], 40), h, font=f('arialbd.ttf', 11), fill='#4a4d52')
    for r in range(15): d.line((x0 + 10, 60 + r * 21, x0 + 246, 60 + r * 21), fill='#9a968a')
    for x in (110, 178, 212): d.line((x0 + x, 38, x0 + x, 354), fill='#9a968a')
    for r in range(14 if x0 == 512 else 5):
        y = 72 + r * 21; scrawl(x0 + 14, y, random.uniform(50, 88)); scrawl(x0 + 116, y, random.uniform(25, 52)); scrawl(x0 + 184, y, 20, a=3); scrawl(x0 + 218, y, 20, a=3)
# 0,412 six binder spines, 80 x 300 each
for i, (t, c) in enumerate((('VISITORS', '#28323f'), ('PROPERTY', '#5a2a26'), ('PERMITS', '#28323f'), ('TOW LOG', '#2d3b31'), ('FORMS', '#3a3a3c'), ('ROSTERS', '#5a2a26'))):
    x = i * 80; d.rectangle((x, 412, x + 79, 711), fill=c); d.rectangle((x + 12, 440, x + 67, 610), fill='#d6d1c0')
    t_ = Image.new('RGB', (170, 55), '#d6d1c0'); ImageDraw.Draw(t_).text((85, 28), t, font=f('arialbd.ttf', 27), fill='#1f2226', anchor='mm'); im.paste(t_.rotate(90, expand=True), (x + 12, 440))
    d.ellipse((x + 26, 640, x + 53, 667), fill='#0c0c0d', outline='#8f9295', width=4)
# the notices for the board behind him
def sheet(b, head, rows, bg='#d8d3c3', hc='#1f2226', fill=None):
    d.rectangle(b, fill=bg)
    if fill: d.rectangle((b[0], b[1], b[2], b[1] + 40), fill=fill)
    mid((b[0], b[1], b[2], b[1] + 40), head, f('arialbd.ttf', 21), hc)
    y = b[1] + 56
    for r in rows:
        if r == '-': d.line((b[0] + 14, y + 6, b[2] - random.randint(14, 70), y + 6), fill='#7d7b73', width=3); y += 17
        elif r == '~': scrawl(b[0] + 14, y + 7, random.uniform(80, (b[2] - b[0]) * .7)); y += 22
        else: d.text((b[0] + 14, y), r, font=f('arialbd.ttf', 16), fill='#2c2f33'); y += 24
sheet((512, 384, 767, 711), 'DUTY ROSTER', [], fill='#2f4152', hc='#e4e2d8')
for r in range(11):
    y = 434 + r * 25; d.line((520, y, 760, y), fill='#8a877d')
    if r < 10: scrawl(526, y + 13, random.uniform(50, 76)); [d.rectangle((622 + k * 20, y + 5, 636 + k * 20, y + 20), fill=random.choice(('#d8d3c3', '#7f93a3', '#7f93a3', '#b7a46b'))) for k in range(7)]
for k in range(8): d.line((619 + k * 20, 434, 619 + k * 20, 684), fill='#8a877d')
sheet((768, 384, 1023, 547), 'LOST + FOUND', ['Tag every item.', 'Log it in PROPERTY.', '-', '-'], fill='#7a5f22', hc='#efe9d6')
sheet((768, 548, 1023, 711), 'VISITORS', ['Photo ID.  Sign in.', 'Escort at all times.', '-', '-'], fill='#6b2723', hc='#efe9d6')
sheet((0, 712, 239, 1023), 'PROPERTY RECEIPT', ['-', '-', '~', '~', '-', '~', '-', '-', '~', '-', '-'])
sheet((240, 712, 479, 1023), 'PERMIT APPLICATION', ['-', '~', '-', '~', '-', '-', '-', '~', '-', '-', '-'])
sheet((480, 712, 719, 1023), 'MEMO', ['To: all shifts', '-', '-', '-', '-', '-', '-', '~'])
# tags
def tag(b, t, s, bg, c): d.rectangle(b, fill=bg); mid(b, t, f('arialbd.ttf', s), c)
tag((720, 712, 847, 759), 'IN', 34, '#d6d1c0', '#1f2226'); tag((848, 712, 1023, 759), 'OUT', 34, '#d6d1c0', '#1f2226')
tag((720, 760, 1023, 839), 'LOST + FOUND', 38, '#8c6d45', '#2a1d10')
d.rectangle((720, 840, 799, 919), fill='#c8b45a'); [scrawl(728, 856 + k * 18, 50, '#33343a', 3) for k in range(3)]
d.rectangle((800, 840, 879, 919), fill='#b98a86'); [scrawl(808, 856 + k * 18, 50, '#33343a', 3) for k in range(3)]
d.rectangle((880, 840, 1023, 919), fill='#10201c'); d.text((890, 850), 'CH 1', font=f('consolab.ttf', 40), fill='#69d6a0')
tag((720, 920, 879, 967), 'A - K', 28, '#d6d1c0', '#1f2226'); tag((880, 920, 1023, 967), 'L - Z', 28, '#d6d1c0', '#1f2226')
tag((720, 968, 879, 1023), 'FORMS', 28, '#d6d1c0', '#1f2226'); tag((880, 968, 1023, 1023), '', 10, '#d2cdbd', '#000')
# 0,1024 1024x150: the plate on the counter's front, with the city's own mark (a white hill and a lamp)
d.rectangle((0, 1024, 1023, 1173), fill='#141c28'); d.rectangle((6, 1030, 1017, 1167), outline='#8f7a42', width=3)
def crest(x, y, s, bg='#1d2c40'):
    d.polygon([(x - s, y - s), (x, y - s * 1.22), (x + s, y - s), (x + s * .92, y + s * .35), (x, y + s * 1.2), (x - s * .92, y + s * .35)], fill=bg, outline='#b0965a', width=max(2, int(s / 14)))
    d.pieslice((x - s * .72, y - s * .02, x + s * .72, y + s * 1.2), 180, 360, fill='#c9c8bf'); d.rectangle((x - s * .035, y - s * .55, x + s * .035, y + s * .1), fill='#b0965a'); d.ellipse((x - s * .16, y - s * .82, x + s * .16, y - s * .5), fill='#e6c878')
crest(88, 1099, 50); d.text((166, 1099), 'GRAVEHILL POLICE DEPARTMENT', font=f('arialbd.ttf', 47), fill='#c6b27c', anchor='lm')
# 0,1174 three posters, 340 x 362 each
def poster(i, bg, hc, big, small):
    x = i * 341; d.rectangle((x, 1174, x + 340, 1535), fill=bg); d.rectangle((x + 9, 1183, x + 331, 1526), outline=hc, width=3); y = 1215
    for t in big: d.text((x + 170, y), t, font=f('arialbd.ttf', 40), fill=hc, anchor='mt'); y += 46
    y = 1450
    for t in small: d.text((x + 170, y), t, font=f('arial.ttf', 21), fill=hc, anchor='mt'); y += 27
    return x + 170
x = poster(0, '#20364c', '#d9d5c6', ['SAW', 'SOMETHING?'], ['Tell the front desk.', 'Open day and night.']); d.ellipse((x - 62, 1335, x + 62, 1405), outline='#d9d5c6', width=6); d.ellipse((x - 22, 1348, x + 22, 1392), fill='#d9d5c6')
x = poster(1, '#c9c3ae', '#6b2723', ['WINTER ROADS', 'SLOW DOWN'], ['Lights on.  Belts on.', 'Leave more room.']); d.polygon([(x, 1322), (x - 62, 1428), (x + 62, 1428)], outline='#6b2723', width=9); [d.line((x + k, 1375, x + k - 9, 1392, x + k + 6, 1402, x + k - 4, 1416), fill='#6b2723', width=5) for k in (-15, 18)]
x = poster(2, '#2d3b31', '#d6cfb4', ['JOIN THE', 'DEPARTMENT'], ['Ask for a form', 'at the front desk.']); crest(x, 1376, 50, '#1b2720')
im.filter(ImageFilter.GaussianBlur(.4)).save(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'tex', 'front_desk_items.png'), optimize=True)
