"""The Trench Mountain (Dec 1, v1): a big stepped mountain on top of the Twilight Trench's cave roof, for land heroes to climb.

Writes balance.json terrain.islandShapes["mountain"] and adds the island {x: 78000, shape: "mountain", style: "mountain"}.
Template chars: '#' block, '=' semi-solid ledge (jump up through it, stand on it, down drops through), '*' a gem to find,
'^' the summit flag, '.' open. Steps are 3 blocks high (a raptor jump plus a ledge grab); ledges stick out from the slopes
and float off them, with gems on them and in little alcoves cut into the rock.
Run: python3 tools/islands/make_mountain.py
"""
import json, pathlib

W = 82          # columns
A = 36          # rows above the water (the mountain reaches 36 blocks = 1152 px above the sea)
X = 78000

grid = [['.'] * W for _ in range(A + 1)]
mid = W // 2

# Solid core: a stepped pyramid, 3 rows per step, 3 columns wider each side per step (room for a critter on each step).
for r in range(A + 1):
    hw = 2 + 3 * (r // 3)
    for c in range(mid - hw, mid + hw):
        if 0 <= c < W:
            grid[r][c] = '#'

def put(r, c, ch):
    if 0 <= r < len(grid) and 0 <= c < W:
        grid[r][c] = ch

# Ledges: every 6 rows on alternating sides, a semi-solid ledge sticks out 4 columns past the slope, one row above a step's
# top, with a gem on its far end. Plus floating ledges off the slope a little higher (a route of their own).
for i, r in enumerate(range(5, A - 2, 6)):
    hw = 2 + 3 * (r // 3)
    side = 1 if i % 2 == 0 else -1
    edge = mid + hw if side > 0 else mid - hw - 1
    for k in range(1, 5):
        put(r, edge + side * k, '=')
    put(r - 1, edge + side * 4, '*')
    # A floating ledge on the other side, 3 rows up, a little away from the rock.
    hw2 = 2 + 3 * ((r - 3) // 3)
    edge2 = mid - hw2 - 3 if side > 0 else mid + hw2 + 2
    for k in range(0, 3):
        put(r - 3, edge2 - k if side > 0 else edge2 + k, '=')
    if i % 2 == 1:
        put(r - 4, edge2 - 1 if side > 0 else edge2 + 1, '*')

# Alcoves: little caves cut into the steps (2 wide, 2 high) with a gem inside.
for r, side in [(10, -1), (19, 1), (28, -1), (33, 1)]:
    hw = 2 + 3 * (r // 3)
    c0 = mid + hw - 3 if side > 0 else mid - hw + 1
    for rr in (r, r - 1):
        for cc in (c0, c0 + 1):
            put(rr, cc, '.')
    put(r, c0, '*')

# The summit: a flag on the top step.
put(0, mid - 1, '.')
put(0, mid, '.')
top_hw = 2
for c in range(mid - top_hw, mid + top_hw):
    grid[0][c] = '.'
for c in range(mid - top_hw, mid + top_hw):
    grid[1][c] = '#'
put(0, mid, '^')

rows = [''.join(r) for r in grid]
shape = {'rows': rows, 'water': A}

p = pathlib.Path(__file__).resolve().parents[2] / 'src/data/balance.json'
text = p.read_text()
data = json.loads(text)
data['terrain']['islandShapes']['mountain'] = shape
isl = data['terrain']['islands']
isl[:] = [i for i in isl if i.get('shape') != 'mountain']
isl.append({'x': X, 'shape': 'mountain', 'style': 'mountain'})
p.write_text(json.dumps(data, indent=2) + '\n')
print('\n'.join(rows))
print('gems', sum(r.count('*') for r in rows), 'ledges', sum(r.count('=') for r in rows))
