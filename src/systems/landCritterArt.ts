// Pixel art for the land critters and the air spots (original drawings, Nov 30; Endesga 32 colors). Each critter has
// two walk frames as text grids facing right; an outline is added around the shape like the rest of the game's sprites.
import Phaser from 'phaser';

const PAL: Record<string, string> = {
  W: '#ffffff', g: '#c0cbdc', R: '#e43b44', O: '#f77622', Y: '#feae34', K: '#181425', G: '#63c74d', D: '#3e8948',
  B: '#262b44', N: '#3a4466', P: '#ead4aa', T: '#733e39', L: '#0099db',
};
const OUTLINE = '#181425';

const CRITTERS: Record<string, string[][]> = {
  goat: [
    [
      '.........gg.',
      '..........gW',
      '.WWWWWWWWWWK',
      'WWWWWWWWWWW.',
      'WWWWWWWWWW..',
      '.WgWWWWgW...',
      '.g.g..g.g...',
      '.K.K..K.K...',
    ],
    [
      '.........gg.',
      '..........gW',
      '.WWWWWWWWWWK',
      'WWWWWWWWWWW.',
      'WWWWWWWWWW..',
      '.WgWWWWgW...',
      '..g.gg.g....',
      '..K.KK.K....',
    ],
  ],
  boar: [
    [
      '..TTTTTTTT......',
      '.TTTTTTTTTTT....',
      'TTTTTTTTTTTTTKT.',
      'TTTTTTTTTTTTTTTP',
      'TTTTTTTTTTTTTTWP',
      '.TTTTTTTTTTTTTW.',
      '..T.T....T.T....',
      '..K.K....K.K....',
    ],
    [
      '..TTTTTTTT......',
      '.TTTTTTTTTTT....',
      'TTTTTTTTTTTTTKT.',
      'TTTTTTTTTTTTTTTP',
      'TTTTTTTTTTTTTTWP',
      '.TTTTTTTTTTTTTW.',
      '...T.T..T.T.....',
      '...K.K..K.K.....',
    ],
  ],
  monitor: [
    [
      '...........NNNN..',
      '....NNNNNNNNNKNNN',
      'NNNNNgNNNgNNNNNR.',
      '...NN..N..NN.....',
    ],
    [
      '...........NNNN..',
      '....NNNNNNNNNKNNN',
      'NNNNNgNNNgNNNNN..',
      '..NN...NN...NN...',
    ],
  ],
  chicken: [
    [
      '......RR..',
      '.....WKWO.',
      '.W...WWWR.',
      'WWWWWWWW..',
      'WgWWWWWW..',
      '.WggWWWW..',
      '..WWWWW...',
      '...O..O...',
      '..OO.OO...',
    ],
    [
      '......RR..',
      '.....WKWO.',
      '.W...WWWR.',
      'WWWWWWWW..',
      'WgWWWWWW..',
      '.WggWWWW..',
      '..WWWWW...',
      '....OO....',
      '...OO.O...',
    ],
  ],
  lizard: [
    [
      '..........GGG.',
      '...GGGGGGGGKGG',
      'GGGDGGGDGGGGG.',
      '..D...D..D....',
    ],
    [
      '..........GGG.',
      '...GGGGGGGGKGG',
      'GGGDGGGDGGGGG.',
      '...D...D.D....',
    ],
  ],
  crab: [
    [
      'O........O',
      'OO..KK..OO',
      '.OOOOOOOO.',
      'OOOOOOOOOO',
      '.O.O..O.O.',
    ],
    [
      'O........O',
      'OO..KK..OO',
      '.OOOOOOOO.',
      'OOOOOOOOOO',
      'O.O....O.O',
    ],
  ],
  penguin: [
    [
      '..BBB..',
      '.BBWKY.',
      '.BBWWY.',
      'BBWWWW.',
      'BBWWWW.',
      'BBWWWW.',
      '.BWWWW.',
      '.BBWWB.',
      '..O.O..',
    ],
    [
      '..BBB..',
      '.BBWKY.',
      '.BBWWY.',
      'BBWWWW.',
      'BBWWWW.',
      'BBWWWW.',
      '.BWWWW.',
      '.BBWWB.',
      '.O...O.',
    ],
  ],
};

/** Texture key of a critter's walk frame. */
export const critterKey = (kind: string, frame: number) => `critter_${kind}_${frame}`;
export const CRITTER_KINDS = Object.keys(CRITTERS);

function paint(scene: Phaser.Scene, key: string, rows: string[]): void {
  if (scene.textures.exists(key)) return;
  const h = rows.length;
  const w = Math.max(...rows.map((r) => r.length));
  const tex = scene.textures.createCanvas(key, w + 2, h + 2);
  if (!tex) return;
  const ctx = tex.getContext();
  const at = (x: number, y: number) => (rows[y]?.[x] ?? '.') !== '.';
  // Outline: every empty pixel next to a filled one.
  ctx.fillStyle = OUTLINE;
  for (let y = -1; y <= h; y++)
    for (let x = -1; x <= w; x++) {
      if (at(x, y)) continue;
      if (at(x - 1, y) || at(x + 1, y) || at(x, y - 1) || at(x, y + 1)) ctx.fillRect(x + 1, y + 1, 1, 1);
    }
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const c = rows[y][x];
      if (c === '.' || c === undefined) continue;
      ctx.fillStyle = PAL[c] ?? OUTLINE;
      ctx.fillRect(x + 1, y + 1, 1, 1);
    }
  tex.refresh();
  tex.setSmoothPixelArt?.(true);
}

/** Make every critter frame and the air bubble (once per game). */
export function makeLandLifeArt(scene: Phaser.Scene): void {
  for (const k of CRITTER_KINDS) CRITTERS[k].forEach((rows, i) => paint(scene, critterKey(k, i), rows));
  // A big air bubble: pale ring with a highlight (16x16 art px).
  const R = 7;
  const rows: string[] = [];
  for (let y = -R; y <= R; y++) {
    let row = '';
    for (let x = -R; x <= R; x++) {
      const d = Math.hypot(x, y);
      row += d > R + 0.3 ? '.' : d > R - 1.2 ? 'W' : (x === -3 && y === -3) || (x === -2 && y === -4) || (x === -4 && y === -2) ? 'W' : d < R - 1.2 ? 'L' : '.';
    }
    rows.push(row);
  }
  paint(scene, 'air_bubble', rows);
  // A gem to find (8x8) and the summit flag (10x14).
  paint(scene, 'mt_gem', ['...LL...', '..LWLL..', '.LWLLLL.', 'LLLLLLNL', '.LLLLNL.', '..LLNL..', '...LL...']);
  paint(scene, 'mt_flag', ['TRRRRRR...', 'TRRRRRRRR.', 'TRRYRRRRRR', 'TRRRRRRRR.', 'TRRRRRR...', 'T.........', 'T.........', 'T.........', 'T.........', 'T.........', 'T.........', 'T.........', 'T.........', 'TT........']);
}
