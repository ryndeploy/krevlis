"""
Noah seated (CHAPTER 02 ACT 03): src/assets/figure/sit.png, black on nothing, 300 px a metre, its bottom the floor. The head,
collar and shoulders are the standing figure's own (stand.png), so he is the same man as in CHAPTER 01; from the elbows
down he is drawn: forearms on the knees, the coat over the lap and hanging at its sides, legs, shoes. No face, no person model.

  python art/figure/make_sit.py
"""
from PIL import Image, ImageChops, ImageDraw, ImageFilter

K = 4  # drawn four times as large
S = Image.open('src/assets/figure/stand.png').convert('RGBA').getchannel('A')
W, H, CUT = 260, 408, 176
top = S.crop((0, 0, S.width, CUT)).resize((S.width * K, CUT * K), Image.LANCZOS)
a = Image.new('L', (W * K, H * K), 0)
x0, y0 = (W - S.width) // 2, 0
a.paste(top, (x0 * K, y0 * K))
low = Image.new('L', a.size, 0)
d = ImageDraw.Draw(low)
C = W / 2


def poly(pts, both=True):
    for s in ((1, -1) if both else (1,)):
        d.polygon([((C + s * x) * K, y * K) for x, y in pts], fill=255)


def limb(pts, both=True):
    """Discs along a line, (x, y, r): a sleeve, a leg."""
    for s in ((1, -1) if both else (1,)):
        for (ax, ay, ar), (bx, by, br) in zip(pts, pts[1:]):
            for i in range(61):
                t = i / 60
                x, y, r = ax + (bx - ax) * t, ay + (by - ay) * t, ar + (br - ar) * t
                d.ellipse(((C + s * x - r) * K, (y - r) * K, (C + s * x + r) * K, (y + r) * K), fill=255)


poly([(0, 150), (50, 150), (52, 200), (56, 240), (60, 262), (0, 268)])                      # the coat's front
limb([(61, 150, 17), (67, 184, 17), (67, 208, 15.5), (55, 234, 12.5), (44, 252, 10)])       # sleeves: elbows a little out, forearms in
limb([(42, 254, 9), (34, 266, 9), (27, 274, 7)])                                            # hands on the knees
limb([(30, 262, 24), (44, 272, 26), (45, 282, 24)])                                         # thighs, seen end on
poly([(48, 244), (68, 258), (73, 284), (74, 306), (68, 309), (58, 296)])                    # the coat's skirt, over the bench at his sides
limb([(45, 286, 22), (46, 318, 17.5), (46, 352, 14), (46, 382, 12.5)])                      # shins
limb([(46, 384, 12.5), (48, 393, 13), (50, 396, 11)])                                       # shoes
poly([(34, 392), (62, 392), (63, 402), (59, 406), (38, 406), (34, 402)])
low = low.filter(ImageFilter.GaussianBlur(2.6 * K)).point(lambda v: max(0, min(255, (v - 118) * 14)))  # cloth has no corners
a = ImageChops.lighter(a, low).resize((W, H), Image.LANCZOS)
im = Image.new('RGBA', a.size, (0, 0, 0, 0))
im.putalpha(a)
im.save('src/assets/figure/sit.png', optimize=True)
