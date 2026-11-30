"""Writes the block templates for islands (balance.json terrain.islandShapes) and the island list.

Each template: rows of '#' (block) and '.' (open), `water` = the index of the first row under the surface.
Profiles: blocks above the water per column, blocks below per column. Edit the PROFILES here (or the rows in
balance.json directly: the game only reads the rows). Run: python3 tools/islands/make_shapes.py
"""
import json, math, re, pathlib

def shape(above, below, jag_bottom=0, seed=1):
    cols = len(above)
    up = max(above)
    down = max(below) + jag_bottom
    rows = []
    for r in range(up + down):
        line = ''
        for c in range(cols):
            if r < up:
                line += '#' if up - r <= above[c] else '.'
            else:
                b = below[c]
                if jag_bottom and b > 0:
                    b += int(abs(math.sin(c * 1.7 + seed)) * (jag_bottom + 1)) % (jag_bottom + 1)
                line += '#' if r - up < b else '.'
        rows.append(line)
    return {'rows': rows, 'water': up}

def taper(n, top, low, edge):
    """Below-water depth per column: deepest in the middle, `edge` at the ends."""
    out = []
    for c in range(n):
        u = abs((c + 0.5) / n * 2 - 1)
        out.append(max(1, round(edge + (top - edge) * (1 - u ** 2) ** 0.7)) if u < 1 else low)
    return out

def plateau(n, height, slope):
    """Blocks above water: flat top `height`, stepping down one block every `slope` columns at each end."""
    return [max(0, min(height, 1 + min(c, n - 1 - c) // slope)) for c in range(n)]

S = {}
S['small'] = shape(plateau(14, 2, 2), taper(14, 5, 1, 2))
S['medium'] = shape(plateau(22, 3, 2), taper(22, 6, 1, 2))
S['large'] = shape([min(a, 3) + (1 if 12 <= c <= 17 else 0) for c, a in enumerate(plateau(30, 3, 3))], taper(30, 7, 1, 2))
S['home'] = shape(plateau(50, 3, 3), taper(50, 7, 1, 3))
S['peak'] = shape([max(0, min(7, 1 + min(c, 17 - c) // 1 - (1 if c % 5 == 2 else 0))) for c in range(18)], taper(18, 12, 2, 7))
cone = [max(0, min(5, 1 + min(c, 23 - c) // 2)) for c in range(24)]
cone = [h - (1 if 10 <= c <= 13 else 0) for c, h in enumerate(cone)]
S['crater'] = shape(cone, taper(24, 8, 1, 3))
S['mangrove'] = shape([1 if 2 <= c <= 17 else 0 for c in range(20)][:9] + [2, 2] + [1 if c <= 17 else 0 for c in range(11, 20)], taper(20, 7, 1, 3))
S['roof'] = shape([1 if 3 <= c <= 78 else 0 for c in range(82)], [26 if 2 <= c <= 79 else 20 for c in range(82)], jag_bottom=1, seed=3)

ISLANDS = [
    {'x': 1300, 'shape': 'home', 'style': 'sand'},
    {'x': 7950, 'shape': 'small', 'style': 'sand'},
    {'x': 14300, 'shape': 'medium', 'style': 'sand'},
    {'x': 20500, 'shape': 'large', 'style': 'sand'},
    {'x': 26333, 'shape': 'mangrove', 'style': 'mangrove'},
    {'x': 29500, 'shape': 'mangrove', 'style': 'mangrove'},
    {'x': 33100, 'shape': 'mangrove', 'style': 'mangrove'},
    {'x': 47000, 'shape': 'small', 'style': 'sand'},
    {'x': 57900, 'shape': 'crater', 'style': 'volcano'},
    {'x': 63500, 'shape': 'crater', 'style': 'volcano'},
    {'x': 68100, 'shape': 'crater', 'style': 'volcano'},
    {'x': 73500, 'shape': 'roof', 'style': 'cave'},
    {'x': 75700, 'shape': 'roof', 'style': 'cave'},
    {'x': 77900, 'shape': 'roof', 'style': 'cave'},
    {'x': 80100, 'shape': 'roof', 'style': 'cave'},
    {'x': 82300, 'shape': 'roof', 'style': 'cave'},
    {'x': 91400, 'shape': 'medium', 'style': 'sand'},
    {'x': 101467, 'shape': 'peak', 'style': 'iceberg'},
    {'x': 104844, 'shape': 'peak', 'style': 'iceberg'},
    {'x': 108222, 'shape': 'peak', 'style': 'iceberg'},
    {'x': 111800, 'shape': 'peak', 'style': 'iceberg'},
]

if __name__ == '__main__':
    p = pathlib.Path(__file__).resolve().parents[2] / 'src/data/balance.json'
    text = p.read_text()
    def block(name, sh):
        rows = ',\n'.join(f'          "{r}"' for r in sh['rows'])
        return f'      "{name}": {{\n        "water": {sh["water"]},\n        "rows": [\n{rows}\n        ]\n      }}'
    shapes = '    "islandShapes": {\n' + ',\n'.join(block(k, v) for k, v in S.items()) + '\n    },'
    isl = '    "islands": [\n' + ',\n'.join('      ' + json.dumps(i, separators=(', ', ': ')).replace('{', '{ ').replace('}', ' }') for i in ISLANDS) + '\n    ],'
    text = re.sub(r'    "islandShapes": \{.*?\n    \},\n', '', text, flags=re.S)
    text = re.sub(r'    "islands": \[\n.*?\n    \],', shapes + '\n' + isl, text, count=1, flags=re.S)
    json.loads(text)
    p.write_text(text)
    for k, v in S.items():
        print(k, len(v['rows'][0]), 'x', len(v['rows']), 'water', v['water'])
        if k in ('small', 'crater', 'mangrove', 'peak'):
            print('\n'.join(v['rows']))
