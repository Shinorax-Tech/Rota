"""Builds every Rota icon from the final artwork in branding/ (needs Pillow).
Run: python scripts/make-icons.py

branding/Rota-core.png        layered cards with a tick (transparent)
branding/Rota-background.png  amber arcs (rounded square)
The arcs are cropped inside their rounded corners to get a full-bleed square, so
each platform can apply its own mask (iOS squircle, Android circle or squircle).
"""
import base64, io, re
from PIL import Image, ImageChops, ImageDraw, ImageFilter

core = Image.open('branding/Rota-core.png').convert('RGBA')
bg = Image.open('branding/Rota-background.png').convert('RGBA')
W = bg.width
INSET = 90  # the background is fully opaque from here in
square = Image.new('RGBA', (W - 2 * INSET,) * 2, (245, 140, 50, 255))
square.alpha_composite(bg.crop((INSET, INSET, W - INSET, W - INSET)))
mark = core.crop(core.split()[3].getbbox())


def compose(size, frac):
    """Cards centred on full-bleed arcs, `frac` = card width / icon width, with a soft shadow"""
    S = size * 4
    base = square.resize((S, S), Image.LANCZOS)
    mw = int(S * frac)
    m = mark.resize((mw, int(mark.height * mw / mark.width)), Image.LANCZOS)
    x, y = (S - m.width) // 2, (S - m.height) // 2
    shadow = Image.new('RGBA', m.size, (120, 40, 0, 255))
    shadow.putalpha(m.split()[3].point(lambda v: int(v * 0.38)))
    layer = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    layer.paste(shadow, (x, y + int(S * 0.025)), shadow)
    base.alpha_composite(layer.filter(ImageFilter.GaussianBlur(S * 0.025)))
    base.alpha_composite(m, (x, y))
    return base.resize((size, size), Image.LANCZOS)


def rounded(img, r=0.2237):
    S = img.width * 4
    mask = Image.new('L', (S, S), 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, S - 1, S - 1), int(S * r), fill=255)
    out = img.copy()
    out.putalpha(mask.resize(img.size, Image.LANCZOS))
    return out


# Home screen: iOS masks the corners itself; Android "any" gets rounded corners;
# "maskable" keeps the cards inside the 80% safe circle so a round mask never cuts them
compose(180, 0.615).convert('RGB').save('public/apple-touch-icon.png', optimize=True)
for s in (192, 512):
    rounded(compose(s, 0.615)).save(f'public/icon-{s}.png', optimize=True)
    compose(s, 0.6).convert('RGB').save(f'public/icon-maskable-{s}.png', optimize=True)

# Browser tab
fav = [rounded(compose(s, 0.66)) for s in (48, 32, 16)]
fav[0].save('public/favicon.ico', sizes=[(16, 16), (32, 32), (48, 48)], append_images=fav[1:])
rounded(compose(64, 0.66)).save('public/favicon-64.png', optimize=True)

# In the app: round version for pills, rounded-square app icon, cards alone
compose(160, 0.6).save('public/brand/rota-round.webp', quality=90)
rounded(compose(256, 0.615)).save('public/brand/rota-icon.webp', quality=90)
mark.resize((320, int(mark.height * 320 / mark.width)), Image.LANCZOS).save('public/brand/rota-mark.webp', quality=90)

# Notification badge (Android draws it in one colour): the card shape with the tick cut out
a = core.split()[3]
bright = core.convert('L').point(lambda v: 255 if v > 200 else 0)
tick = Image.new('L', a.size, 0)
tick.paste(bright.crop((280, 650, 640, 920)), (280, 650))
sil = ImageChops.subtract(a.point(lambda v: 255 if v > 128 else 0), tick).crop(a.getbbox())
side = max(sil.size)
pad = int(side * 0.08)
big = Image.new('L', (side + 2 * pad,) * 2, 0)
big.paste(sil, (pad + (side - sil.width) // 2, pad + (side - sil.height) // 2))
badge = Image.new('RGBA', big.size, (255, 255, 255, 0))
badge.putalpha(big)
badge.resize((96, 96), Image.LANCZOS).save('public/badge-96.png', optimize=True)

# Welcome and sign-in art: refresh the embedded cards (between the ART markers)
buf = io.BytesIO()
mark.resize((440, int(mark.height * 440 / mark.width)), Image.LANCZOS).save(buf, 'WEBP', quality=88)
uri = 'data:image/webp;base64,' + base64.b64encode(buf.getvalue()).decode()
for name in ('art-banner', 'art-welcome'):
    path = f'public/{name}.svg'
    svg = open(path, encoding='utf8').read()
    open(path, 'w', encoding='utf8').write(re.sub(r'href="data:image/webp;base64,[^"]+"', f'href="{uri}"', svg))
print('icons done')
