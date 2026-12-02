"""The Trench Mountain (Dec 1, v1; v2 Dec 2: taller, more ledges, a tunnel with a hidden gem room, secret sky ledges): a big stepped mountain on top of the Twilight Trench's cave roof, for land heroes to climb.

Writes balance.json terrain.islandShapes["mountain"] and adds the island {x: 78000, shape: "mountain", style: "mountain"}.
Template chars: '#' block, '=' semi-solid ledge (jump up through it, stand on it, down drops through), '*' a gem to find,
'^' the summit flag, '.' open. Steps are 3 blocks high (a raptor jump plus a ledge grab); ledges stick out from the slopes
and float off them, with gems on them and in little alcoves cut into the rock.
Run: python3 tools/islands/make_mountain.py
"""
import json, pathlib

W = 104         # columns
A = 42          # rows above the water (the mountain reaches 42 blocks = 1344 px above the sea; the sky goes to 1400)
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
for i, r in enumerate(range(5, A - 2, 4)):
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
for r, side in [(10, -1), (19, 1), (31, -1), (37, 1)]:
    hw = 2 + 3 * (r // 3)
    c0 = mid + hw - 3 if side > 0 else mid - hw + 1
    for rr in (r, r - 1):
        for cc in (c0, c0 + 1):
            put(rr, cc, '.')
    put(r, c0, '*')

# v2: a tunnel into the mountain from its left side, ending in a hidden room in the middle of the rock (the right half
# stays solid, so the mountain is still one piece). Walk in from the step at row 27: the tunnel is 3 high (any hero fits)
# with its floor on that step; the room reaches up into the rock, with two gems on a semi-solid shelf and one on the floor.
for rr in (24, 25, 26):
    for cc in range(mid - 26, mid + 4):
        put(rr, cc, '.')
for rr in range(20, 27):
    for cc in range(mid - 4, mid + 4):
        put(rr, cc, '.')
for cc in range(mid - 3, mid + 3):
    put(24, cc, '=')                       # 3 rows above the floor: one jump
put(23, mid - 2, '*')
put(23, mid + 1, '*')
put(26, mid, '*')
put(26, mid - 13, '*')

# v2: secret sky ledges. A chain of small floating ledges leading off the side of the mountain high up, out of view from
# the slope: jump off the last ledge on the right to find them, with gems at the end.
for k, (r, c) in enumerate([(14, 0), (11, 5), (8, 10), (6, 15)]):
    hw = 2 + 3 * ((r + 2) // 3)
    c0 = mid + hw + 4 + c
    for cc in range(c0, c0 + 3):
        put(r, cc, '=')
    if k >= 2:
        put(r - 1, c0 + 1, '*')
# And a mirror chain on the left, lower down.
for k, (r, c) in enumerate([(30, 0), (27, 5), (24, 10)]):
    hw = 2 + 3 * ((r + 2) // 3)
    c0 = mid - hw - 7 - c
    for cc in range(c0, c0 + 3):
        put(r, cc, '=')
    if k == 2:
        put(r - 1, c0 + 1, '*')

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
