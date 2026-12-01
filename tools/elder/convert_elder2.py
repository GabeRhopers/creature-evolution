# The Elder Croc's new look (Dec 1): decodes Rhopers' two sheets (swim, walk) and runs build_elder2.mjs (Sprite Studio skin
# engine), then draws elder2_preview.png (every frame). The hatchling comes from tools/heroes/egg_hatchling.py elder_croc.
#     python3 tools/elder/convert_elder2.py
import os, subprocess, tempfile, json
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
ALPH = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz'


def main():
    args, tmp = [], []
    for name in ('swim', 'walk'):
        im = Image.open(os.path.join(HERE, f'elder_{name}_sheet.jpg')).convert('RGBA')
        with tempfile.NamedTemporaryFile(suffix='.raw', delete=False) as f:
            f.write(im.tobytes())
        tmp.append(f.name)
        args += [name, f.name, str(im.width), str(im.height)]
    subprocess.run(['node', os.path.join(HERE, 'build_elder2.mjs'), *args], check=True)
    for t in tmp:
        os.unlink(t)
    p = json.load(open(os.path.join(HERE, 'elder_croc-adult.json')))
    w, h = p['w'], p['h']
    tiles = []
    for pose in p['poses']:
        for fr in pose['frames']:
            t = Image.new('RGB', (w, h), (30, 70, 120))
            px = t.load()
            for i, ch in enumerate(fr):
                if ch != '.':
                    c = p['palette'][ALPH.index(ch)]
                    px[i % w, i // w] = tuple(int(c[j:j + 2], 16) for j in (1, 3, 5))
            tiles.append(t.resize((w * 3, h * 3), Image.NEAREST))
    cols = 4
    W, H = tiles[0].width, tiles[0].height
    sheet = Image.new('RGB', (cols * (W + 4), ((len(tiles) + cols - 1) // cols) * (H + 4)), (0, 0, 0))
    for i, t in enumerate(tiles):
        sheet.paste(t, ((i % cols) * (W + 4), (i // cols) * (H + 4)))
    sheet.save(os.path.join(HERE, 'elder2_preview.png'))


if __name__ == '__main__':
    main()
