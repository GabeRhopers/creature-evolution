// Custom creature looks drawn in Sprite Studio.
//
// The studio lives in the same artifact as the game (studio/index.html), so
// both share device storage and the cloud database. A studio project is turned
// into game frames at load time:
//   studio pose   game animation
//   idle          standing still
//   move          swimming (falls back to idle)
//   attack        bite (first frame)
//   rest          digesting (first frame)
//   damage        hit flash (first frame)
//   celebrate     level-up
// The original crocodile always stays available as the fallback.

export interface StudioPose {
  name: string;
  fps?: number;
  frames: string[];
  /** Bite pose only: the frame where the jaws are widest open (the bite lands as they snap shut after it). */
  open?: number;
}
export interface StudioProject {
  name: string;
  w: number;
  h: number;
  palette: string[];
  poses: StudioPose[];
  updatedAt?: string;
  /** Sprite framework fields (see studio/frameworks.json). */
  framework?: string;
  /** Hitbox radius in canvas pixels, around the canvas center. */
  bodyRadius?: number;
  /** Where the creature eats, in canvas pixels. */
  mouth?: [number, number];
  /** Game pixels per canvas pixel. */
  pixelScale?: number;
  mouthRadius?: number;
  rev?: number;
  seedVersion?: number;
  /** Part of a hero skin made in the studio (New skin): which hero, the skin's name, its set id and the stage. */
  skinOf?: SkinOf;
}
export interface SkinOf {
  hero: string;
  name: string;
  set: string;
  stage: string;
}

/** Art geometry for the game, derived from a framework drawing. */
export interface SkinArt {
  radius: number;
  mouthReach: number;
  mouthRadius: number;
}
export interface StudioSummary {
  id: string;
  name: string;
  updatedAt: string;
  skinOf?: SkinOf;
}
/** Which studio frames feed which game animation (indices into the pose's frames). */
export interface PoseMap {
  swim: Array<[string, number]>;
  idle: Array<[string, number]>;
  bite?: [string, number];
  /** Every attack frame, played in order as one quick bite. */
  biteSeq: Array<[string, number]>;
  /** Index in biteSeq of the frame marked "jaws open" in the studio (the bite lands right after it). */
  biteOpen?: number;
  rest?: [string, number];
  damage?: [string, number];
  celebrate: Array<[string, number]>;
  /** Skeleton or body left behind when it dies. */
  dead?: [string, number];
  /** Walking on land (an optional `walk` pose; heroes that can go ashore). */
  walk: Array<[string, number]>;
  /** An optional `special` pose: played while the stage ability fires (the Great Hammerhead's Electric Pulse). */
  special: Array<[string, number]>;
  /** An optional `hatch` pose on a juvenile: played once when the hatchling breaks out of its egg. */
  hatch: Array<[string, number]>;
}

const ALPH = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
const LOCAL = 'spritestudio:';
/** Game frame size the crocodile was designed for (48x24 pixels at 3x). */
export const SKIN_FRAME_W = 144;
export const SKIN_FRAME_H = 72;

export function decodeFrame(s: string, n: number): Int16Array {
  const f = new Int16Array(n).fill(-1);
  for (let i = 0; i < Math.min(n, s.length); i++) {
    const c = s[i];
    f[i] = c === '.' ? -1 : ALPH.indexOf(c);
  }
  return f;
}

const isEmpty = (s: string) => !/[^.]/.test(s);

/** Check a project before using it. Returns plain-language problems (empty = fine). */
export function validateProject(p: unknown): string[] {
  const out: string[] = [];
  const d = p as StudioProject | null;
  if (!d || typeof d !== 'object') return ['The drawing could not be read.'];
  if (!(d.w >= 4 && d.w <= 192 && d.h >= 4 && d.h <= 192)) out.push('The canvas size is not supported.');
  if (!Array.isArray(d.palette) || !d.palette.every((c) => /^#[0-9a-fA-F]{6}$/.test(c))) out.push('The colors could not be read.');
  if (!Array.isArray(d.poses)) out.push('The poses could not be read.');
  else {
    const map = poseMap(d);
    if (!map.swim.length && !map.idle.length) out.push('Draw at least one frame in the idle or move pose.');
  }
  return out;
}

/** Map studio poses to game animations, skipping empty frames. Pure. */
export function poseMap(p: StudioProject): PoseMap {
  const frames = (name: string): Array<[string, number]> => {
    const pose = p.poses.find((x) => x.name.toLowerCase() === name);
    if (!pose) return [];
    return pose.frames.map((s, i) => [s, i] as [string, number]).filter(([s]) => !isEmpty(s)).map(([, i]) => [name, i]);
  };
  const idle = frames('idle');
  const move = frames('move');
  const attack = frames('attack');
  const openMark = p.poses.find((x) => x.name.toLowerCase() === 'attack')?.open;
  const biteOpen = typeof openMark === 'number' ? attack.findIndex(([, i]) => i === openMark) : -1;
  return {
    swim: move.length ? move : idle,
    idle: idle.length ? idle : move.slice(0, 1),
    bite: frames('attack')[0],
    biteSeq: attack,
    biteOpen: biteOpen >= 0 ? biteOpen : undefined,
    rest: frames('rest')[0],
    damage: frames('damage')[0],
    celebrate: frames('celebrate'),
    dead: frames('dead')[0],
    walk: frames('walk'),
    special: frames('special'),
    hatch: frames('hatch'),
  };
}

/** Frame names inside the skin texture, ready for Fish.applySkin. */
export interface SkinFrames {
  swim: string[];
  idle?: string[];
  bite?: string;
  biteSeq?: string[];
  /** Index in biteSeq of the widest-open frame. */
  biteOpen?: number;
  rest?: string;
  damage?: string;
  celebrate?: string[];
  dead?: string;
  /** Walking on land (from the optional `walk` pose); missing = the swim frames. */
  walk?: string[];
  /** The stage ability's animation (optional `special` pose). */
  special?: string[];
  /** Breaking out of the egg, played once on hatching (optional `hatch` pose of a juvenile). */
  hatch?: string[];
  /** Frames per second set in the studio for each pose (the game plays them at that speed). */
  fps?: { idle?: number; swim?: number; celebrate?: number; walk?: number; special?: number; hatch?: number };
}

interface TextureHost {
  textures: {
    exists(key: string): boolean;
    remove(key: string): unknown;
    addCanvas(key: string, canvas: HTMLCanvasElement): { add(name: string, source: number, x: number, y: number, w: number, h: number): unknown; setSmoothPixelArt?(v: boolean): void } | null;
  };
}

/**
 * Draw every used frame into one canvas texture (frames side by side, 144x72
 * each, pixel art scaled up crisply and centered) and return the frame names.
 */
export function buildSkinTexture(host: TextureHost, key: string, p: StudioProject): SkinFrames & { art: SkinArt | null } {
  const map = poseMap(p);
  const used = new Map<string, string>(); // "pose:i" -> frame name
  const order: Array<[string, number]> = [];
  const want = (pf?: [string, number]) => {
    if (!pf) return undefined;
    const id = `${pf[0]}:${pf[1]}`;
    if (!used.has(id)) {
      used.set(id, `${key}_${used.size}`);
      order.push(pf);
    }
    return used.get(id)!;
  };
  const result: SkinFrames = {
    swim: map.swim.map((f) => want(f)!),
    idle: map.idle.map((f) => want(f)!),
    bite: want(map.bite),
    biteSeq: map.biteSeq.map((f) => want(f)!),
    biteOpen: map.biteOpen,
    rest: want(map.rest),
    damage: want(map.damage),
    celebrate: map.celebrate.map((f) => want(f)!),
    dead: want(map.dead),
    walk: map.walk.length ? map.walk.map((f) => want(f)!) : undefined,
    special: map.special.length ? map.special.map((f) => want(f)!) : undefined,
    hatch: map.hatch.length ? map.hatch.map((f) => want(f)!) : undefined,
    fps: {
      idle: poseFps(p, map.idle[0]?.[0]),
      swim: poseFps(p, map.swim[0]?.[0]),
      celebrate: poseFps(p, map.celebrate[0]?.[0]),
      walk: poseFps(p, map.walk[0]?.[0]),
      special: poseFps(p, map.special[0]?.[0]),
      hatch: poseFps(p, map.hatch[0]?.[0]),
    },
  };

  // Framework drawings keep their own canvas at 1 texture pixel per art pixel; the game
  // enlarges them with smooth pixel art, so every art pixel shows at the same width (the
  // canvas center is the body center). Older drawings are fitted into the 144x72 frame.
  const framed = isFramed(p);
  const k = framed ? 1 : Math.max(1, Math.floor(Math.min(SKIN_FRAME_W / p.w, SKIN_FRAME_H / p.h)));
  const fw = framed ? p.w * k : SKIN_FRAME_W;
  const fh = framed ? p.h * k : SKIN_FRAME_H;
  const ox = Math.floor((fw - p.w * k) / 2);
  const oy = Math.floor((fh - p.h * k) / 2);
  const canvas = document.createElement('canvas');
  canvas.width = fw * Math.max(1, order.length);
  canvas.height = fh;
  const g = canvas.getContext('2d')!;
  order.forEach(([pose, i], slot) => {
    const src = p.poses.find((x) => x.name.toLowerCase() === pose)!.frames[i];
    const px = decodeFrame(src, p.w * p.h);
    for (let y = 0; y < p.h; y++) {
      for (let x = 0; x < p.w; x++) {
        const c = px[y * p.w + x];
        if (c < 0 || c >= p.palette.length) continue;
        g.fillStyle = p.palette[c];
        g.fillRect(slot * fw + ox + x * k, oy + y * k, k, k);
      }
    }
  });
  if (host.textures.exists(key)) host.textures.remove(key);
  const tex = host.textures.addCanvas(key, canvas)!;
  order.forEach((_, slot) => tex.add(`${key}_${slot}`, 0, slot * fw, 0, fw, fh));
  if (framed) tex.setSmoothPixelArt?.(true);
  return { ...result, art: framed ? artFromProject(p) : null };
}

/** A pose's frames per second from the studio (undefined = the game's own timing). */
export function poseFps(p: StudioProject, pose?: string): number | undefined {
  if (!pose) return undefined;
  const fps = p.poses.find((x) => x.name.toLowerCase() === pose)?.fps;
  return typeof fps === 'number' && fps > 0 ? Math.min(30, fps) : undefined;
}

/** A drawing made on a sprite framework (it knows its body radius, mouth and scale). */
export function isFramed(p: StudioProject): boolean {
  return !!(p.framework && p.bodyRadius && p.bodyRadius > 0 && p.pixelScale && p.mouth);
}

/** Hitbox and mouth for the game, from the drawing's framework markers. */
export function artFromProject(p: StudioProject): SkinArt | null {
  if (!isFramed(p)) return null;
  // The texture holds 1 pixel per art pixel, so the radius is in art pixels.
  const r = p.bodyRadius!;
  return {
    radius: r,
    mouthReach: Math.max(0.5, (p.mouth![0] + 0.5 - p.w / 2) / r),
    mouthRadius: p.mouthRadius ?? 0.6,
  };
}

// ------------------------------------------------------------------ loading

type Db = {
  doc(path: string): { get(): Promise<{ exists: boolean; data(): unknown }> };
  collection(path: string): { get(): Promise<{ docs: Array<{ id: string; data(): unknown }> }> };
};
let dbPromise: Promise<Db | null> | null = null;
/** The artifact's cloud database, or null (signed out, offline, or running outside claude.ai). */
export function cloudDb(timeoutMs = 6000): Promise<Db | null> {
  if (!dbPromise) {
    const use = (window as unknown as { claude?: { use?: (n: string) => Promise<unknown> } }).claude?.use;
    dbPromise = use
      ? Promise.race([use('db') as Promise<Db | null>, new Promise<null>((r) => setTimeout(() => r(null), timeoutMs))]).catch(() => null)
      : Promise.resolve(null);
  }
  return dbPromise;
}

function readLocal(id: string): StudioProject | null {
  try {
    const v = JSON.parse(window.localStorage.getItem(LOCAL + id) || 'null');
    return v && typeof v === 'object' && 'poses' in v ? v : null;
  } catch {
    return null;
  }
}

/** Load a studio project: the newer of the device copy and the cloud copy. */
export async function loadStudioProject(id: string): Promise<StudioProject | null> {
  const local = readLocal(id);
  let cloud: StudioProject | null = null;
  const db = await cloudDb(local ? 2500 : 6000);
  if (db) {
    try {
      const d = await db.doc('projects/' + id).get();
      if (d.exists) cloud = d.data() as StudioProject;
    } catch {
      /* offline: use the device copy */
    }
  }
  if (local && cloud) return String(local.updatedAt) > String(cloud.updatedAt ?? '') ? local : cloud;
  return local ?? cloud;
}

/** All studio projects on this device and in the cloud, newest first. */
export async function listStudioProjects(): Promise<StudioSummary[]> {
  const out = new Map<string, StudioSummary>();
  try {
    for (let i = 0; i < window.localStorage.length; i++) {
      const key = window.localStorage.key(i)!;
      if (!key.startsWith(LOCAL) || key === LOCAL + 'last') continue;
      const v = readLocal(key.slice(LOCAL.length));
      if (v) out.set(key.slice(LOCAL.length), { id: key.slice(LOCAL.length), name: v.name, updatedAt: v.updatedAt ?? '', skinOf: cleanSkinOf(v.skinOf) });
    }
  } catch {
    /* storage blocked */
  }
  const db = await cloudDb(3000);
  if (db) {
    try {
      const snap = await db.collection('projects').get();
      for (const d of snap.docs) {
        const v = d.data() as StudioProject;
        out.set(d.id, { id: d.id, name: v.name, updatedAt: v.updatedAt ?? '', skinOf: cleanSkinOf(v.skinOf) });
      }
    } catch {
      /* offline */
    }
  }
  return [...out.values()].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

function cleanSkinOf(v: unknown): SkinOf | undefined {
  const o = v as SkinOf | null;
  if (!o || typeof o !== 'object' || typeof o.hero !== 'string' || typeof o.set !== 'string' || !/^sk-[\w-]{1,30}$/.test(o.set)) return undefined;
  return { hero: o.hero, name: String(o.name || 'Skin').slice(0, 40), set: o.set, stage: String(o.stage) };
}

// ------------------------------------------------------------------ hero skins (studio "New skin")
// A skin is three studio designs with the same set id: `${set}-hatchling`, `-juvenile`, `-adult`.
export interface HeroSkin {
  set: string;
  name: string;
  updatedAt: string;
}
/** The skins made for each hero, from a project list. Pure. Only complete sets (all stages) count. */
export function heroSkins(list: StudioSummary[], hero: string, stages: string[]): HeroSkin[] {
  const sets = new Map<string, { name: string; updatedAt: string; stages: Set<string> }>();
  for (const p of list) {
    const s = p.skinOf;
    if (!s || s.hero !== hero || p.id !== `${s.set}-${s.stage}`) continue;
    const e = sets.get(s.set) ?? { name: s.name, updatedAt: p.updatedAt, stages: new Set<string>() };
    e.stages.add(s.stage);
    if (p.updatedAt < e.updatedAt) e.updatedAt = p.updatedAt;
    sets.set(s.set, e);
  }
  return [...sets.entries()]
    .filter(([, e]) => stages.every((st) => e.stages.has(st)))
    .map(([set, e]) => ({ set, name: e.name, updatedAt: e.updatedAt }))
    .sort((a, b) => a.updatedAt.localeCompare(b.updatedAt));
}
/**
 * Skins shipped with the game (studio/seeds/<set>-<stage>.json, tagged `skinOf`): offered on the Look row like the player's
 * own. The Elder Croc's first look became one when Rhopers' new sheets replaced it as its default (Dec 1).
 */
export const SHIPPED_SKINS: Array<{ hero: string; set: string; name: string }> = [{ hero: 'elder_croc', set: 'sk-elderclassic', name: 'Classic' }];

/** The studio design id of a skin's stage. */
export const skinStageId = (set: string, stage: string) => `${set}-${stage}`;

/** The skin picked for each hero (from the profile). */
let heroLooks: Record<string, string> = {};
export function setHeroLooks(v: Record<string, string> | undefined): void {
  heroLooks = { ...(v ?? {}) };
}
/** The design id the hero wears at this stage: its picked skin when that is loaded, else null (the original). */
export function heroLookSkin(hero: string, stage: string): string | null {
  const set = heroLooks[hero];
  if (!set) return null;
  const id = skinStageId(set, stage);
  return stageLooks.has(id) ? id : null;
}

// ------------------------------------------------------------------ the active look

/** The project the next run uses (null = the original crocodile). */
let active: { id: string; project: StudioProject } | null = null;
export function setActiveSkin(v: { id: string; project: StudioProject } | null): void {
  active = v;
}
export function getActiveSkin() {
  return active;
}

// ------------------------------------------------------------------ stage looks
//
// Each growth stage has a look stored as a Sprite Studio project (for example
// "croc-hatchling"). If the studio has that project (it may have been edited),
// it is used; otherwise the design shipped with the game (studio/seeds).

const stageLooks = new Map<string, StudioProject>();
/** Timestamps of the starter designs shipped with the game; saving any edit replaces them. */
export const SEED_STAMPS = ['2026-11-21T08:45:00.000Z', '2026-11-21T09:30:00.000Z', '2026-11-21T11:30:00.000Z', '2026-11-21T12:00:00.000Z'];

/** Load stage designs by their project id (for example "croc-adult" or "mosa-hatchling"). */
export async function loadStageLooks(skins: string[]): Promise<void> {
  await Promise.all(
    skins.map(async (skin) => {
      const s = { skin };
      let project: StudioProject | null = null;
      try {
        project = await loadStudioProject(s.skin);
      } catch {
        project = null;
      }
      let shipped: StudioProject | null = null;
      try {
        const res = await fetch(`studio/seeds/${s.skin}.json`);
        if (res.ok) shipped = (await res.json()) as StudioProject;
      } catch {
        shipped = null;
      }
      // A starter design nobody edited (it still has the shipped timestamp) and an older
      // version than the one shipped with the game: use the newer design.
      const outdatedSeed =
        !!project && !!shipped && project.updatedAt !== undefined && SEED_STAMPS.includes(project.updatedAt) && (project.seedVersion ?? 1) < (shipped.seedVersion ?? 1);
      if (!project || outdatedSeed || validateProject(project).length) project = shipped;
      if (project && !validateProject(project).length) stageLooks.set(s.skin, project);
    }),
  );
}

export function getStageLook(skin: string): StudioProject | null {
  return stageLooks.get(skin) ?? null;
}
