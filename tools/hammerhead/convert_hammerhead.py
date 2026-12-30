# Great Hammerhead, the eighth hero (Dec 28): Rhopers' ten pixel-art strips, five numbered frames each, facing left, on a
# white background with a soft grey drop shadow under every frame:
#   01_hatch      the egg cracks and bursts in an electric flash into the free shark (played once when it hatches)
#   02_egg_hurt   still in the egg: hurt / shout          03_egg_bite   still in the egg: bite (frame 2 = jaws open)
#   04_egg_look   still in the egg: looks around          05_egg_idle   still in the egg: idle bob (also its swim)
#   06_electric   adult electric attack (the Electric Pulse ability, and the level-up roar)
#   07_hurt       adult hurt    08_bite  adult bite (frame 2 = jaws open)    09_swim  adult swim    10_idle  adult idle
# This script cuts every strip into its five cells, clears the background, the drop shadow, the frame numbers and the
# little motion marks (the effect frames keep their sparks, bolts and flying shell pieces), samples each frame to art
# pixels at one shared scale (so the shark is the same size in every pose), maps the colors to Endesga 32 plus three signature colors for the electric glow, turns the
# frames to face right and writes hammerhead-{hatchling,juvenile,adult}.json (framework `hammerhead`, 100x64) into
# public/studio/seeds and next to this script. The juvenile and adult share the drawing (like the Elder Shark); the
# juvenile also carries the `hatch` pose. Then it draws hammerhead_preview.png (every pose of every stage).
#     python3 convert_hammerhead.py
import os, json
import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
SEEDS = os.path.join(HERE, '../../public/studio/seeds')
ALPH = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz'
STAMP = '2026-11-21T12:00:00.000Z'
VERSION = 3
E32 = json.load(open(os.path.join(HERE, '../../public/studio/palette-endesga32.json')))['colors']
# Signature colors (k-means of the electric glow and sparks on 06_electric): pale and mid electric cyan, spark gold. Only
# strongly colored pixels may take them, so the grey body keeps Endesga's blue greys.
SIGNATURE = ['#afeff6', '#84cedf', '#ebda96']
PALETTE = E32 + SIGNATURE

W, H, MARGIN = 100, 64, 2
SCALE = 2.75                 # source pixels per art pixel
CELL = 1344 / 5              # five frames across each 1344 px strip
CX, CY = 134.0, 371.0        # body center inside a cell (source px): the canvas center
SNOUT_COL = 96               # move, idle and bite frames: the snout's last column (after turning right), so the mouth never jumps
STRIPS = {n: f for n, f in ((int(f[:2]), f) for f in os.listdir(HERE) if f.endswith('.png') and f[:2].isdigit())}
EFFECT = {1, 6}              # strips whose sparks, bolts and shell pieces are kept


def label(mask):
    """8-connected components of a boolean mask -> (labels, sizes) (pure Python, no scipy)."""
    h, w = mask.shape
    m = mask.tolist()
    lab = [[0] * w for _ in range(h)]
    sizes = [0]
    n = 0
    for y in range(h):
        row = m[y]
        for x in range(w):
            if row[x] and not lab[y][x]:
                n += 1
                lab[y][x] = n
                st = [(y, x)]
                c = 0
                while st:
                    cy, cx = st.pop()
                    c += 1
                    for dy in (-1, 0, 1):
                        yy = cy + dy
                        if yy < 0 or yy >= h:
                            continue
                        for dx in (-1, 0, 1):
                            xx = cx + dx
                            if 0 <= xx < w and m[yy][xx] and not lab[yy][xx]:
                                lab[yy][xx] = n
                                st.append((yy, xx))
                sizes.append(c)
    return np.array(lab), sizes


def flood_from_edge(cand):
    """Pixels of `cand` connected (4-way) to the picture's edge."""
    h, w = cand.shape
    seen = np.zeros_like(cand)
    st = [(y, x) for y in range(h) for x in (0, w - 1) if cand[y, x]] + [(y, x) for x in range(w) for y in (0, h - 1) if cand[y, x]]
    for y, x in st:
        seen[y, x] = True
    while st:
        y, x = st.pop()
        for yy, xx in ((y - 1, x), (y + 1, x), (y, x - 1), (y, x + 1)):
            if 0 <= yy < h and 0 <= xx < w and cand[yy, xx] and not seen[yy, xx]:
                seen[yy, xx] = True
                st.append((yy, xx))
    return seen


Y0, Y1 = 230, 505            # rows of a strip that hold the frames (the numbers sit lower, at about 520)


def cell(a, s, i):
    """Cut frame i of strip s: (rgb, foreground mask) in cell coordinates (x from the cell's left edge, y from Y0)."""
    x0, x1 = int(round(i * CELL)), int(round((i + 1) * CELL))
    c = a[Y0:Y1, x0:x1]
    lo, hi = c.min(2), c.max(2)
    white = (lo > 228) & (hi - lo < 22)
    ys = np.arange(c.shape[0])[:, None] + Y0
    # The drop shadow: a flat, very light grey oval under the frame.
    shadow = (ys >= 450) & (lo >= 203) & (hi <= 234) & (hi - lo < 16)
    bg = flood_from_edge(white | shadow)
    fg = ~bg
    if s not in (1, 2, 3, 4, 5):
        # White pockets closed in by fins (the egg's shell is white, so not on the egg strips).
        pure = (lo > 244) & fg
        lab, sizes = label(pure)
        for k, n in enumerate(sizes):
            if k and n >= 60:
                fg[lab == k] = False
    lab, sizes = label(fg)
    big = max(sizes[1:])
    keep = np.zeros(len(sizes), bool)
    for k, n in enumerate(sizes):
        if k and (n >= (30 if s in EFFECT else 0.06 * big)):
            keep[k] = True
    fg = keep[lab] & fg
    return c, fg


def sample(c, fg, ox, oy):
    """Art grid (H x W of RGB or None): art pixel (gx, gy) covers source [ox + gx*S, +S) x [oy + gy*S, +S)."""
    grid = [[None] * W for _ in range(H)]
    for gy in range(H):
        sy0, sy1 = oy + gy * SCALE, oy + (gy + 1) * SCALE
        a0, a1 = int(np.floor(sy0)), int(np.ceil(sy1))
        if a1 <= 0 or a0 >= c.shape[0]:
            continue
        for gx in range(W):
            sx0, sx1 = ox + gx * SCALE, ox + (gx + 1) * SCALE
            b0, b1 = int(np.floor(sx0)), int(np.ceil(sx1))
            if b1 <= 0 or b0 >= c.shape[1]:
                continue
            m = fg[max(0, a0):a1, max(0, b0):b1]
            if m.size == 0 or m.mean() < 0.5:
                continue
            px = c[max(0, a0):a1, max(0, b0):b1][m]
            # The darkest third decides thin outlines; otherwise the median color of the block.
            lum = px @ np.array([0.3, 0.59, 0.11])
            dark = px[lum <= np.percentile(lum, 25)]
            if dark.mean(0) @ np.array([0.3, 0.59, 0.11]) < 70:
                grid[gy][gx] = tuple(np.median(dark, 0))
            else:
                grid[gy][gx] = tuple(np.median(px, 0))
    return grid


def hex2rgb(h):
    return tuple(int(h[i:i + 2], 16) for i in (1, 3, 5))


PAL_RGB = np.array([hex2rgb(h) for h in PALETTE], float)
N32 = len(E32)


def nearest(rgb):
    pal = PAL_RGB if max(rgb) - min(rgb) > 40 else PAL_RGB[:N32]
    d = pal - np.array(rgb, float)
    # Weighted RGB distance (green counts most), close to how the eye sees it.
    return int(np.argmin((d[:, 0] ** 2) * 2 + (d[:, 1] ** 2) * 4 + (d[:, 2] ** 2) * 3))


def frame(s, i, anchor):
    a = ARR[s]
    c, fg = cell(a, s, i)
    ox = CX - W / 2 * SCALE
    oy = CY - Y0 - H / 2 * SCALE
    if anchor:
        # Facing left in the source: the snout is the body's leftmost column. Put it at SNOUT_COL after the turn.
        cols = np.nonzero(fg.any(0))[0]
        snout = cols.min()
        # After the turn, art column x shows source column (W - 1 - x); keep snout at W - 1 - SNOUT_COL.
        ox = snout - (W - 1 - SNOUT_COL) * SCALE
    g = sample(c, fg, ox, oy)
    idx = [[-1 if v is None else nearest(v) for v in row] for row in g]
    idx = [row[::-1] for row in idx]          # turn to face right
    # Keep the margin empty.
    for y in range(H):
        for x in range(W):
            if x < MARGIN or y < MARGIN or x >= W - MARGIN or y >= H - MARGIN:
                idx[y][x] = -1
    return idx


ARR = {s: np.asarray(Image.open(os.path.join(HERE, f)).convert('RGB')).astype(int) for s, f in STRIPS.items()}


def frames(s, which=range(5), anchor=False):
    return [frame(s, i, anchor) for i in which]


def project(title, poses, radius, mouth):
    used = sorted({v for _, _, fr, _ in poses for g in fr for row in g for v in row if v >= 0})
    remap = {v: k for k, v in enumerate(used)}
    enc = lambda g: ''.join('.' if v < 0 else ALPH[remap[v]] for row in g for v in row)
    out = []
    for name, fps, fr, extra in poses:
        out.append({'name': name, 'fps': fps, 'frames': [enc(g) for g in fr], **extra})
    return {'name': title, 'w': W, 'h': H, 'palette': [PALETTE[v] for v in used], 'framework': 'hammerhead', 'bodyRadius': radius,
            'pixelScale': 2, 'mouth': mouth, 'mouthRadius': 0.7, 'poses': out, 'updatedAt': STAMP, 'seedVersion': VERSION}


def mouth_of(g):
    """Just behind the snout, at the middle of the head's front columns (as the skin engine does)."""
    cols = [x for x in range(W) if any(g[y][x] >= 0 for y in range(H))]
    snout = max(cols) + 1
    ys = [y for x in range(snout - 4, snout) for y in range(H) if g[y][x] >= 0]
    return [snout - 3, round(sum(ys) / len(ys))]


def main():
    # The egg (hatchling): swim = the idle bob, idle = looking around, bite = the in-egg bite, hurt and shout.
    egg_idle = frames(5, anchor=True)
    egg_look = frames(4)
    egg_bite = frames(3, (0, 1, 2), anchor=True)
    egg_hurt = frames(2)
    hatch = frames(1)
    # The free shark (juvenile and adult).
    swim = frames(9, anchor=True)
    idle = frames(10, anchor=True)
    bite = frames(8, (0, 1, 2), anchor=True)
    hurt = frames(7)
    electric = frames(6)

    m_egg = mouth_of(egg_idle[0])
    m = mouth_of(swim[0])
    hatchling = project('Great Hammerhead 1: Hatchling', [
        ('idle', 4, egg_look, {}),
        ('move', 6, egg_idle, {}),
        ('attack', 10, egg_bite, {'open': 1}),
        ('damage', 6, egg_hurt[:1], {}),
        ('celebrate', 6, [egg_hurt[1], egg_hurt[2], egg_idle[0]], {}),
        ('rest', 2, egg_idle[:1], {}),
    ], 16, m_egg)
    shark = lambda title, extra: project(title, [
        ('idle', 4, idle, {}),
        ('move', 7, swim, {}),
        ('attack', 10, bite, {'open': 1}),
        ('damage', 6, hurt[:1], {}),
        ('celebrate', 8, electric, {}),
        ('rest', 2, idle[:1], {}),
        ('special', 8, electric, {}),
    ] + extra, 14, m)
    out = {
        'hatchling': hatchling,
        'juvenile': shark('Great Hammerhead 2: Juvenile', [('hatch', 6, hatch, {})]),
        'adult': shark('Great Hammerhead 3: Adult', []),
    }
    for stage, p in out.items():
        s = json.dumps(p, separators=(',', ':'))
        open(os.path.join(SEEDS, f'hammerhead-{stage}.json'), 'w').write(s)
        open(os.path.join(HERE, f'hammerhead-{stage}.json'), 'w').write(s)
        print(stage, 'palette', len(p['palette']), 'mouth', p['mouth'])
    preview(out)


def preview(out):
    rows = []
    for stage in ('hatchling', 'juvenile'):
        p = out[stage]
        pal = [hex2rgb(h) for h in p['palette']]
        for pose in p['poses']:
            if pose['name'] == 'rest':
                continue
            row = []
            for f in pose['frames']:
                t = Image.new('RGB', (W, H), (30, 70, 120))
                px = t.load()
                for k, ch in enumerate(f):
                    if ch != '.':
                        px[k % W, k // W] = pal[ALPH.index(ch)]
                row.append(t.resize((W * 3, H * 3), Image.NEAREST))
            rows.append(row)
    tw, th = W * 3 + 4, H * 3 + 4
    sheet = Image.new('RGB', (5 * tw, len(rows) * th), (0, 0, 0))
    for r, row in enumerate(rows):
        for c, t in enumerate(row):
            sheet.paste(t, (c * tw, r * th))
    sheet.save(os.path.join(HERE, 'hammerhead_preview.png'))


if __name__ == '__main__':
    main()
