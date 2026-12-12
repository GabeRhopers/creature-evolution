import sys
from PIL import Image, ImageDraw, ImageFont
repo = sys.argv[1]
W, H = 1200, 630
img = Image.new('RGB', (W, H))
d = ImageDraw.Draw(img)
top, bot = (0x1d, 0x6f, 0xb8), (0x06, 0x1a, 0x2c)
for y in range(H):
    t = y / (H - 1)
    d.line([(0, y), (W, y)], fill=tuple(round(a + (b - a) * t) for a, b in zip(top, bot)))
# The adult Mosa swimming (from the game's own screenshot), scaled up with crisp pixels.
shot = Image.open(f'{repo}/docs/screenshots/mosa-hero.png').convert('RGBA')
crop = shot.crop((232, 352, 552, 458))
crop = crop.resize((crop.width * 3 // 2, crop.height * 3 // 2), Image.NEAREST)
# Drop the screenshot's flat sky-blue water so the creature sits on our gradient.
px = crop.load()
bg = px[5, 5]
for yy in range(crop.height):
    for xx in range(crop.width):
        r, g, b, a = px[xx, yy]
        if abs(r - bg[0]) + abs(g - bg[1]) + abs(b - bg[2]) < 40:
            px[xx, yy] = (0, 0, 0, 0)
img.paste(crop, (W - crop.width - 40, 90), crop)
icon = Image.open(f'{repo}/public/icons/icon-512.png').convert('RGBA').resize((150, 150), Image.NEAREST)
img.paste(icon, (64, 70), icon)
bold = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', 76)
reg = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', 36)
small = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', 28)
d.text((64, 260), 'Creature', font=bold, fill='white')
d.text((64, 345), 'Evolution', font=bold, fill='#fee761')
d.text((64, 455), 'Start small. Eat. Grow. Rule the reef.', font=reg, fill='#d7ecff')
d.rounded_rectangle((64, 520, 64 + 290, 570), radius=12, fill='#ffa53a')
d.text((84, 528), 'BETA · play free', font=small, fill='#0b1a2e')
img.save(f'{repo}/public/og.png', optimize=True)
print(img.size)
