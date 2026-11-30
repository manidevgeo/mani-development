// Procedural description of a conceptual building site, in metres (y up, the street side faces +z).
// Pure data with no three.js import, so the same parts drive both the WebGL model and the
// server-rendered SVG drawing. Nothing here depicts a real client project.
//
// Two plots side by side on one street. Left: a two-storey private house under a 38° gable roof
// (reinforced-concrete frame, masonry infill, timber rafters, standing-seam metal sheeting) with a
// single-storey timber-clad wing, terrace and pool. Right: a five-storey apartment building
// (concrete frame and flat slabs, masonry infill, rendered facade, cantilevered balconies with
// glass balustrades, flat roof with a stair core) with a forecourt and parking off the street.
//
// Every part has a reveal window [t0, t0 + dur] on a global build progress p that runs 0 → 6,
// one unit per construction stage. Parts removed later (hoarding, scaffolding, the tower crane,
// the site cabin) also have an `out` time. The model at any p is a pure function of p, so stage
// jumps can never leave it half-built.

export type Mat =
  | "soil" | "concrete" | "rebar" | "block" | "render" | "render2" | "rafter" | "roof" | "membrane"
  | "frame" | "glass" | "sill" | "door" | "cladding" | "backing" | "scaffold" | "plank"
  | "deck" | "lawn" | "paving" | "asphalt" | "water" | "hedge" | "canopy" | "trunk"
  | "crane" | "hoarding" | "cabin" | "carLight" | "carDark" | "railGlass";

export type Shape = "box" | "prism" | "tube" | "ico";

/** grow: rises along its local y · drop: lowered into place · pop: scales up from its base · spread: unrolls in plan */
export type Motion = "grow" | "drop" | "pop" | "spread";

export type Part = {
  mat: Mat;
  shape: Shape;
  /** Centre position and size (box dimensions before rotation). */
  x: number; y: number; z: number;
  w: number; h: number; d: number;
  /** Rotation about x and z (radians): three.js Euler order XYZ with y = 0, i.e. rz is applied first. */
  rx: number; rz: number;
  t0: number; dur: number;
  motion: Motion;
  /** Removal start (reverses the motion over `outDur`). */
  out?: number; outDur?: number;
  /** 0–1 brightness variation for natural materials. */
  tone?: number;
  /** Included in the line drawing used as loading state and WebGL fallback. */
  sketch?: boolean;
  /** Tower-crane parts: `spin` turns with the jib about the mast, `hoist` rides on the hook, `cable` stretches from its y down to the hook. */
  spin?: boolean; hoist?: boolean; cable?: boolean;
};

/** Progress value at fraction `f` of construction stage `stage` (1-based). */
const T = (stage: number, f: number) => stage - 1 + f;

// ── Dimensions ────────────────────────────────────────────────────────────────
export const PITCH = (38 * Math.PI) / 180;
const SIN = Math.sin(PITCH);
const COS = Math.cos(PITCH);
const TAN = Math.tan(PITCH);

const WALL = 0.3; // masonry thickness
const SKIN = 0.03; // render / backing thickness
const STONE = 0.04; // natural-stone slips at the entrance
const BASE = 0.045; // dark base course, 1.5 cm proud of the render
const BATTEN = 0.035; // larch batten depth over the backing
// Column section: 2 mm inside the masonry each side. Proud columns poked into the 3 cm render
// skin and bled through it as dashed lines along their edges once the facade was finished.
const COL = 0.296;
const GROUND = 0.04; // finished lawn level
const GRAVEL_TOP = 0.16; // drip strips bury the footing ledge
const FRAME_FACE = -0.08; // window frames sit 8 cm behind the wall face…
const FRAME_BACK = -0.2; // …and are 12 cm deep

export const LV = {
  footing: 0.15, // top of strip footings
  slab: 0.4, // ground-floor level
  baseTop: 0.62, // top of the base course
  f1Under: 3.18, // underside of first-floor slab (also the wing roof slab)
  f1: 3.4, // first-floor level / wing roof level
  ringUnder: 5.85,
  eave: 6.15, // top of the eaves ring beam (wall plate level)
  parapet: 3.75, // wing parapet top
};

export const MAIN = { x0: -7, x1: 1, z0: -5.5, z1: 5.5 };
const CX = (MAIN.x0 + MAIN.x1) / 2;
const HALF = (MAIN.x1 - MAIN.x0) / 2;
export const RIDGE = LV.eave + HALF * TAN;
export const WING = { x0: 1, x1: 7, z0: -5.5, z1: 1.5 };

/** The two plots together; the street runs along z1. */
export const SITE = { x0: -12.5, x1: 27, z0: -9, z1: 12 };
/** Boundary between the house plot and the apartment plot. */
const FENCE_X = 10.6;
/** Pavement (z0…kerb), road (kerb…road1) and far pavement (road1…z1), in z. */
export const STREET = { z0: SITE.z1, kerb: SITE.z1 + 2, road1: SITE.z1 + 8.4, z1: SITE.z1 + 10.6 };
/** What the camera looks at. */
export const CENTER = { x: 7, z: 3 };

// Apartment block: five storeys of 3.1 m, flat slabs, stair core on the roof.
export const APT = { x0: 14, x1: 24, z0: -6.5, z1: 5 };
const STOREY = 3.1;
const SLAB_T = 0.22;
const FLOORS = 5;
/** Finished floor level of storey i (0 = ground floor; FLOORS = roof slab top). */
const AF = (i: number) => LV.slab + i * STOREY;
const APT_ROOF = AF(FLOORS);
const APT_PARAPET = APT_ROOF + 0.6;
const CORE = { x0: 17.4, x1: 20.6, z0: -6.3, z1: -3.3, top: APT_ROOF + 2.7 };
const BALCONY_D = 1.5;
const BALCONIES: [number, number][] = [[14.6, 17.6], [20.4, 23.4]];

// Tower crane behind the apartment block, present from the end of the groundworks until the facade is done.
export const CRANE = { x: 26, z: -7.6, top: 19.6, out: 4.8 };
/** Jib direction (radians about y) at progress p: it slews slowly back and forth, keeping the hook inside the site. */
export const slewAngle = (p: number) => Math.PI + 0.15 + 0.4 * Math.sin(1.9 * (p - 1));
/** Height of the hook block at progress p: lifting and lowering loads, always clear of the jib. */
export const hookHeight = (p: number) => 10 + 6 * Math.sin(2.7 * p);

const EAVE_OVER = 0.5; // horizontal eaves overhang
const GABLE_OVER = 0.4; // verge overhang beyond the gables
const ROOF_Z0 = MAIN.z0 - GABLE_OVER;
const ROOF_Z1 = MAIN.z1 + GABLE_OVER;

// ── Openings (absolute heights) ───────────────────────────────────────────────
type OpeningKind = "window" | "glazedDoor" | "entrance";
type Opening = { a0: number; a1: number; y0: number; y1: number; kind: OpeningKind };

const GF_DOOR = [LV.slab, 2.9] as const;
const GF_WIN = [1.3, 2.9] as const;
const FF_TALL = [3.5, 5.6] as const;
const FF_WIN = [4.3, 5.6] as const;
/** Guard height of the Juliet railings, which is also the transom of the French windows. */
const RAIL_TOP = LV.f1 + 1.0;

const o = (a0: number, a1: number, [y0, y1]: readonly [number, number], kind: OpeningKind = "window"): Opening => ({ a0, a1, y0, y1, kind });

/** One facade plane. `axis` is the direction the wall runs; `at` is its outer face; `out` the outward sign. */
type Elevation = {
  axis: "x" | "z";
  at: number;
  out: 1 | -1;
  openings: Opening[];
  /** Reveal lining for an opening: the finish material and its depth in front of the wall face. */
  finish: (op: Opening) => { mat: Mat; t: number };
  wing?: boolean;
};

const rendered = () => ({ mat: "render" as Mat, t: SKIN });
const clad = () => ({ mat: "backing" as Mat, t: SKIN + BATTEN });

const FRONT: Elevation = {
  axis: "x", at: MAIN.z1, out: 1,
  openings: [o(-6.2, -3.4, GF_DOOR, "glazedDoor"), o(-2.6, 0.2, GF_DOOR, "glazedDoor"), o(-6.2, -3.4, FF_TALL, "glazedDoor"), o(-2.6, 0.2, FF_TALL, "glazedDoor")],
};
const BACK: Elevation = {
  axis: "x", at: MAIN.z0, out: -1, finish: rendered,
  openings: [o(-5.8, -4.2, GF_WIN), o(-1.8, -0.2, GF_WIN), o(-5.8, -4.2, FF_WIN), o(-1.8, -0.2, FF_WIN)],
};
const LEFT: Elevation = {
  axis: "z", at: MAIN.x0, out: -1, finish: rendered,
  openings: [o(-4.2, -2.8, GF_WIN), o(-0.6, 0.6, GF_WIN), o(2.6, 4.0, GF_WIN), o(-4.2, -2.8, FF_WIN), o(-0.6, 0.6, FF_WIN), o(2.6, 4.0, FF_WIN)],
};
const RIGHT: Elevation = {
  axis: "z", at: MAIN.x1, out: 1,
  // The ground floor beside the wing is the entrance wall, faced in natural stone.
  finish: (op) => (op.y0 < LV.f1 ? { mat: "stoneclad", t: STONE } : { mat: "render", t: SKIN }),
  openings: [o(2.3, 3.4, GF_DOOR, "entrance"), o(4.0, 4.9, GF_WIN), o(-4.2, -2.8, FF_WIN), o(-0.6, 0.6, FF_WIN), o(2.6, 4.0, FF_WIN)],
};
const WING_FRONT: Elevation = { axis: "x", at: WING.z1, out: 1, finish: clad, wing: true, openings: [o(1.6, 6.4, GF_DOOR, "glazedDoor")] };
const WING_SIDE: Elevation = { axis: "z", at: WING.x1, out: 1, finish: clad, wing: true, openings: [o(-3.9, -1.1, GF_WIN)] };
const WING_BACK: Elevation = { axis: "x", at: WING.z0, out: -1, finish: clad, wing: true, openings: [o(3.0, 5.4, GF_WIN)] };
const ELEVATIONS: Elevation[] = [FRONT, BACK, LEFT, RIGHT, WING_FRONT, WING_SIDE, WING_BACK];

// Apartment elevations: the same openings on every floor, balcony doors above the ground floor.
const aptFloors = (f: (base: number, i: number) => Opening[]) => Array.from({ length: FLOORS }, (_, i) => f(AF(i), i)).flat();
const APT_FRONT: Elevation = {
  axis: "x", at: APT.z1, out: 1,
  openings: aptFloors((b, i) =>
    i === 0
      ? [o(14.9, 17.3, [b + 0.9, b + 2.4]), o(18.3, 19.7, [b, b + 2.5], "entrance"), o(20.7, 23.1, [b + 0.9, b + 2.4])]
      : [o(14.9, 17.3, [b, b + 2.4], "glazedDoor"), o(18.4, 19.6, [b + 1.2, b + 2.6]), o(20.7, 23.1, [b, b + 2.4], "glazedDoor")],
  ),
};
const APT_BACK: Elevation = {
  axis: "x", at: APT.z0, out: -1,
  openings: aptFloors((b) => [o(14.8, 16.6, [b + 0.9, b + 2.4]), o(17.3, 18.5, [b + 1.3, b + 2.4]), o(19.5, 20.7, [b + 1.3, b + 2.4]), o(21.4, 23.2, [b + 0.9, b + 2.4])]),
};
const sideOpenings = aptFloors((b) => [o(-5.4, -3.6, [b + 0.9, b + 2.4]), o(-1.6, 0.2, [b + 0.9, b + 2.4]), o(2.0, 3.8, [b + 0.9, b + 2.4])]);
const APT_LEFT: Elevation = { axis: "z", at: APT.x0, out: -1, openings: sideOpenings };
const APT_RIGHT: Elevation = { axis: "z", at: APT.x1, out: 1, openings: sideOpenings };

// ── Part helpers ──────────────────────────────────────────────────────────────
type Extra = Partial<Pick<Part, "rx" | "rz" | "out" | "outDur" | "tone" | "sketch" | "shape" | "motion" | "spin" | "hoist" | "cable">>;

function build(): Part[] {
  const parts: Part[] = [];

  /** Axis-aligned box from extents. */
  const box = (mat: Mat, [x0, x1]: Range, [y0, y1]: Range, [z0, z1]: Range, t0: number, dur: number, motion: Motion, extra: Extra = {}) =>
    parts.push({ mat, shape: "box", x: (x0 + x1) / 2, y: (y0 + y1) / 2, z: (z0 + z1) / 2, w: x1 - x0, h: y1 - y0, d: z1 - z0, rx: 0, rz: 0, t0, dur, motion, ...extra });

  /** Box positioned on a facade: u along the wall, v vertical, n0/n1 offsets outward from the outer face. */
  const onWall = (e: Elevation, mat: Mat, u: Range, v: Range, n0: number, n1: number, t0: number, dur: number, motion: Motion, extra: Extra = {}) => {
    const p0 = e.at + e.out * n0;
    const p1 = e.at + e.out * n1;
    const n: Range = [Math.min(p0, p1), Math.max(p0, p1)];
    if (e.axis === "x") box(mat, u, v, n, t0, dur, motion, extra);
    else box(mat, n, v, u, t0, dur, motion, extra);
  };

  /** A box rotated about z (for roof members, along a slope in the x–y plane). */
  const slopeZ = (mat: Mat, cx: number, cy: number, z0: number, z1: number, len: number, thick: number, rz: number, t0: number, dur: number, motion: Motion, extra: Extra = {}) =>
    parts.push({ mat, shape: "box", x: cx, y: cy, z: (z0 + z1) / 2, w: len, h: thick, d: z1 - z0, rx: 0, rz, t0, dur, motion, ...extra });

  const tube = (mat: Mat, x: number, y: number, z: number, len: number, r: number, rx: number, rz: number, t0: number, dur: number, extra: Extra = {}) =>
    parts.push({ mat, shape: "tube", x, y, z, w: r * 2, h: len, d: r * 2, rx, rz, t0, dur, motion: "grow", ...extra });

  /** A tube between two points (any direction), growing from `a` toward `b`. */
  const strut = (mat: Mat, a: [number, number, number], b: [number, number, number], r: number, t0: number, dur: number, extra: Extra = {}) => {
    const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2];
    const len = Math.hypot(dx, dy, dz);
    // Euler XYZ with y = 0 maps local +y to (-sin rz, cos rz·cos rx, cos rz·sin rx).
    const ux = dx / len, uy = dy / len, uz = dz / len;
    const rz = -Math.asin(Math.max(-1, Math.min(1, ux)));
    const rx = Math.abs(Math.cos(rz)) < 1e-6 ? 0 : Math.atan2(uz, uy);
    tube(mat, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, len, r, rx, rz, t0, dur, extra);
  };

  /**
   * Rectangles covering [u0,u1]×[v0,v1] minus the openings that fall inside it, as a grid cut at
   * every opening edge in both directions. Each cell edge is then either a real edge (an opening or
   * the end of the run) or meets a neighbouring cell along its whole length, which is what lets the
   * renderer bevel only the real ones. `lintel` marks a cell directly over an opening. With
   * `columns`, vertically adjacent solid cells are merged (continuous cladding boards).
   */
  const solidRects = (u0: number, u1: number, v0: number, v1: number, openings: Opening[], columns = false) => {
    const inside = openings.filter((op) => op.a1 > u0 && op.a0 < u1 && op.y1 > v0 && op.y0 < v1);
    const cutsOf = (lo: number, hi: number, vals: number[]) =>
      [lo, hi, ...vals].filter((c) => c >= lo && c <= hi).sort((a, b) => a - b).filter((c, i, arr) => i === 0 || c - arr[i - 1] > 1e-3);
    const us = cutsOf(u0, u1, inside.flatMap((op) => [op.a0, op.a1]));
    const vs = cutsOf(v0, v1, inside.flatMap((op) => [op.y0, op.y1]));
    const open = (a: number, b: number, c: number, d: number) =>
      inside.some((op) => op.a0 <= a + 1e-6 && op.a1 >= b - 1e-6 && op.y0 <= c + 1e-6 && op.y1 >= d - 1e-6);
    const out: { u: Range; v: Range; lintel: boolean }[] = [];
    for (let i = 0; i < us.length - 1; i++) {
      const [a, b] = [us[i], us[i + 1]];
      for (let j = 0; j < vs.length - 1; j++) {
        const [c, d] = [vs[j], vs[j + 1]];
        if (open(a, b, c, d)) continue;
        const lintel = j > 0 && open(a, b, vs[j - 1], c);
        const prev = out[out.length - 1];
        if (columns && prev && prev.u[0] === a && Math.abs(prev.v[1] - c) < 1e-6 && !lintel) prev.v = [prev.v[0], d];
        else out.push({ u: [a, b], v: [c, d], lintel });
      }
    }
    return out;
  };

  /** Concrete column of section COL on the wall centreline. */
  const col = (x: number, z: number, y0: number, y1: number, t0: number, dur = 0.18) =>
    box("concrete", [x - COL / 2, x + COL / 2], [y0, y1], [z - COL / 2, z + COL / 2], t0, dur, "grow");

  /** Four starter bars waiting for a column. */
  const starters = (x: number, z: number, y: number, t0: number) => {
    for (const [dx, dz] of [[-0.08, -0.08], [0.08, -0.08], [-0.08, 0.08], [0.08, 0.08]])
      tube("rebar", x + dx, y + 0.45, z + dz, 0.9, 0.014, 0, 0, t0, 0.12);
  };

  /** Scaffolding around a volume: two rows of standards, ledgers at each lift, boards, one brace per run. */
  const scaffold = (runs: { axis: "x" | "z"; at: number; out: 1 | -1; a0: number; a1: number }[], top: number, lifts: number[], t: number, removal: { out: number; outDur: number }) => {
    runs.forEach((r, ri) => {
      const n = Math.max(2, Math.round((r.a1 - r.a0) / 2.1) + 1);
      const tr = t + ri * 0.04;
      for (const off of [0.35, 1.15]) {
        const p = r.at + r.out * off;
        for (let i = 0; i < n; i++) {
          const a = r.a0 + ((r.a1 - r.a0) * i) / (n - 1);
          const [x, z] = r.axis === "x" ? [a, p] : [p, a];
          tube("scaffold", x, top / 2, z, top, 0.03, 0, 0, tr + i * 0.01, 0.16, removal);
        }
        for (const y of [...lifts, top - 0.1]) {
          const mid = (r.a0 + r.a1) / 2;
          const len = r.a1 - r.a0;
          if (r.axis === "x") tube("scaffold", mid, y, p, len, 0.025, 0, Math.PI / 2, tr + 0.12 + y * 0.01, 0.16, removal);
          else tube("scaffold", p, y, mid, len, 0.025, Math.PI / 2, 0, tr + 0.12 + y * 0.01, 0.16, removal);
        }
      }
      for (const y of lifts) {
        const n0 = r.at + r.out * 0.4;
        const n1 = r.at + r.out * 1.1;
        const ns: [number, number] = [Math.min(n0, n1), Math.max(n0, n1)];
        if (r.axis === "x") box("plank", [r.a0, r.a1], [y + 0.03, y + 0.07], ns, tr + 0.22 + y * 0.01, 0.16, "spread", { ...removal, tone: (ri % 3) / 3 });
        else box("plank", ns, [y + 0.03, y + 0.07], [r.a0, r.a1], tr + 0.22 + y * 0.01, 0.16, "spread", { ...removal, tone: (ri % 3) / 3 });
      }
      const len = Math.hypot(4.2, Math.min(4.2, r.a1 - r.a0));
      const ang = Math.atan2(4.2, Math.min(4.2, r.a1 - r.a0));
      const p = r.at + r.out * 1.15;
      const mid = r.a0 + Math.min(4.2, r.a1 - r.a0) / 2;
      if (r.axis === "x") tube("scaffold", mid, 2.2, p, len, 0.022, 0, Math.PI / 2 - ang, tr + 0.3, 0.14, removal);
      else tube("scaffold", p, 2.2, mid, len, 0.022, -(Math.PI / 2 - ang), 0, tr + 0.3, 0.14, removal);
    });
  };

  /** Masonry infill on a run of facades, floor by floor, with every opening formed. */
  const masonry = (walls: { e: Elevation; u0: number; u1: number; floors: [number, number][] }[], t: number, perFloor: number) => {
    walls.forEach(({ e, u0, u1, floors }, wi) => {
      floors.forEach(([v0, v1], fi) => {
        solidRects(u0, u1, v0, v1, e.openings).forEach(([a, b, c, d], k) =>
          onWall(e, "block", [a, b], [c, d], -WALL, 0, t + fi * perFloor + wi * 0.025 + k * 0.006, 0.2, "grow"),
        );
      });
    });
  };

  /** Render skin over facade regions, leaving the openings. */
  const renderSkin = (runs: { e: Elevation; mat: Mat; regions: [number, number, number, number][] }[], t: number) => {
    runs.forEach(({ e, mat, regions }, ri) =>
      regions.forEach(([u0, u1, v0, v1]) =>
        solidRects(u0, u1, v0, v1, e.openings).forEach(([a, b, c, d], k) =>
          onWall(e, mat, [a, b], [c, d], 0, SKIN, t + ri * 0.04 + k * 0.005, 0.2, "grow", { sketch: true }),
        ),
      ),
    );
  };

  /** Anthracite frames with glazing or a door leaf, recessed into the reveal, with sills under windows. */
  const joinery = (elevations: Elevation[], t: number) => {
    let opening = 0;
    elevations.forEach((e) => {
      e.openings.forEach((op) => {
        const tt = t + (opening++ % 24) * 0.012;
        const F = 0.06; // frame bar
        const n0 = -0.2, n1 = -0.08; // recessed into the reveal
        const f = (u: [number, number], v: [number, number]) => onWall(e, "frame", u, v, n0, n1, tt, 0.14, "pop");
        f([op.a0, op.a1], [op.y1 - F, op.y1]);
        f([op.a0, op.a1], [op.y0, op.y0 + F]);
        f([op.a0, op.a0 + F], [op.y0 + F, op.y1 - F]);
        f([op.a1 - F, op.a1], [op.y0 + F, op.y1 - F]);
        const width = op.a1 - op.a0;
        const panes = op.kind === "entrance" ? 1 : Math.max(1, Math.round(width / 1.3));
        for (let k = 1; k < panes; k++) {
          const u = op.a0 + (width * k) / panes;
          f([u - F / 2, u + F / 2], [op.y0 + F, op.y1 - F]);
        }
        if (op.kind === "entrance") {
          onWall(e, "door", [op.a0 + F, op.a1 - F], [op.y0 + F, op.y1 - F], -0.16, -0.12, tt + 0.1, 0.12, "grow", { sketch: true });
        } else {
          onWall(e, "glass", [op.a0 + F, op.a1 - F], [op.y0 + F, op.y1 - F], -0.15, -0.13, tt + 0.08, 0.14, "grow", { sketch: true });
        }
        if (op.kind === "window") onWall(e, "sill", [op.a0 - 0.05, op.a1 + 0.05], [op.y0 - 0.05, op.y0], -0.2, 0.08, tt + 0.04, 0.1, "spread");
      });
    });
  };

  /** Frameless glass balustrade with a slim handrail along the three open sides of a balcony. */
  const balustrade = (x0: number, x1: number, z0: number, z1: number, y: number, t: number) => {
    const H = 1.1;
    const g = 0.03;
    box("railGlass", [x0 + 0.05, x1 - 0.05], [y + 0.08, y + H], [z1 - 0.06 - g, z1 - 0.06], t, 0.14, "grow", { sketch: true });
    box("railGlass", [x0 + 0.03, x0 + 0.03 + g], [y + 0.08, y + H], [z0, z1 - 0.06 - g], t + 0.02, 0.14, "grow");
    box("railGlass", [x1 - 0.03 - g, x1 - 0.03], [y + 0.08, y + H], [z0, z1 - 0.06 - g], t + 0.02, 0.14, "grow");
    box("frame", [x0, x1], [y + H, y + H + 0.05], [z1 - 0.1, z1 - 0.03], t + 0.06, 0.1, "spread");
    box("frame", [x0, x0 + 0.07], [y + H, y + H + 0.05], [z0, z1 - 0.1], t + 0.06, 0.1, "spread");
    box("frame", [x1 - 0.07, x1], [y + H, y + H + 0.05], [z0, z1 - 0.1], t + 0.06, 0.1, "spread");
  };

  /** A parked car: body, cabin, four wheels. Nose toward -z. */
  const car = (mat: Mat, x: number, z: number, t: number) => {
    box(mat, [x - 0.88, x + 0.88], [0.32, 0.86], [z - 2.2, z + 2.2], t, 0.14, "pop", { sketch: true });
    box("frame", [x - 0.78, x + 0.78], [0.86, 1.42], [z - 1.0, z + 1.35], t + 0.03, 0.12, "pop", { sketch: true });
    box("frame", [x - 0.84, x + 0.84], [0.76, 0.86], [z - 2.22, z + 2.22], t, 0.14, "pop");
    for (const [dx, dz] of [[-0.8, -1.4], [0.8, -1.4], [-0.8, 1.4], [0.8, 1.4]])
      tube("frame", x + dx, 0.33, z + dz, 0.24, 0.33, 0, Math.PI / 2, t + 0.02, 0.1);
  };

  /** Faceted tree: trunk, then canopy. */
  const tree = (x: number, z: number, s: number, t: number, tone: number) => {
    parts.push({ mat: "trunk", shape: "tube", x, y: 1.0 * s, z, w: 0.22 * s, h: 2.0 * s, d: 0.22 * s, rx: 0, rz: 0, t0: t, dur: 0.16, motion: "grow" });
    parts.push({ mat: "canopy", shape: "ico", x, y: 3.1 * s, z, w: 3.0 * s, h: 3.4 * s, d: 3.0 * s, rx: 0, rz: 0, t0: t + 0.06, dur: 0.2, motion: "pop", tone, sketch: true });
  };

  // ═══ Site set-up (0 → 0.3): hoarding round both plots, gate, site cabin ════
  const HOARD = { out: 4.86, outDur: 0.12 };
  const hoardingRuns: { axis: "x" | "z"; at: number; a0: number; a1: number; gap?: [number, number] }[] = [
    { axis: "x", at: SITE.z1 + 0.15, a0: SITE.x0 - 0.15, a1: SITE.x1 + 0.15, gap: [18.2, 23.0] },
    { axis: "z", at: SITE.x0 - 0.15, a0: SITE.z0 - 0.15, a1: SITE.z1 + 0.15 },
    { axis: "z", at: SITE.x1 + 0.15, a0: SITE.z0 - 0.15, a1: SITE.z1 + 0.15 },
    { axis: "x", at: SITE.z0 - 0.15, a0: SITE.x0 - 0.15, a1: SITE.x1 + 0.15 },
  ];
  let hp = 0;
  hoardingRuns.forEach((r) => {
    const n = Math.ceil((r.a1 - r.a0) / 2.4);
    const w = (r.a1 - r.a0) / n;
    for (let i = 0; i <= n; i++) {
      const a = r.a0 + w * i;
      const [x, z] = r.axis === "x" ? [a, r.at] : [r.at, a];
      tube("scaffold", x, 1.15, z, 2.3, 0.04, 0, 0, 0.02 + hp * 0.004, 0.14, HOARD);
      if (i === n) break;
      const inGap = r.gap && a + 0.01 >= r.gap[0] && a + w - 0.01 <= r.gap[1];
      const span: [number, number] = [a + 0.03, a + w - 0.03];
      const tone = ((hp * 31) % 7) / 7;
      if (inGap) {
        // Site gate: two dark leaves.
        if (r.axis === "x") box("frame", span, [0.15, 2.05], [r.at - 0.02, r.at + 0.02], 0.1 + hp * 0.004, 0.12, "grow", { ...HOARD, tone: 0.5 });
      } else if (r.axis === "x") box("hoarding", span, [0.1, 2.1], [r.at - 0.02, r.at + 0.02], 0.04 + hp * 0.004, 0.14, "grow", { ...HOARD, tone });
      else box("hoarding", [r.at - 0.02, r.at + 0.02], [0.1, 2.1], span, 0.04 + hp * 0.004, 0.14, "grow", { ...HOARD, tone });
      hp++;
    }
  });
  // Site cabin on sleeper beams, at the front of the apartment plot.
  const CABIN = { out: 4.78, outDur: 0.14 };
  box("concrete", [11.7, 17.5], [0, 0.2], [7.6, 7.9], 0.06, 0.1, "spread", CABIN);
  box("concrete", [11.7, 17.5], [0, 0.2], [9.5, 9.8], 0.06, 0.1, "spread", CABIN);
  box("cabin", [11.6, 17.6], [0.2, 2.8], [7.4, 10.0], 0.1, 0.16, "pop", CABIN);
  box("frame", [12.2, 13.1], [0.2, 2.3], [10.0, 10.03], 0.24, 0.1, "grow", CABIN);
  box("frame", [14.0, 15.3], [1.3, 2.3], [10.0, 10.03], 0.26, 0.1, "grow", CABIN);
  box("frame", [15.9, 17.2], [1.3, 2.3], [10.0, 10.03], 0.26, 0.1, "grow", CABIN);
  box("frame", [11.57, 11.6], [1.3, 2.3], [8.0, 9.4], 0.28, 0.1, "grow", CABIN);

  // ═══ Stage 1 · Foundations (0 → 1) ══════════════════════════════════════════
  // House: levelled soil, strip footings, ground slabs.
  box("soil", [-9, 8.6], [0, 0.02], [-7, 7.2], 0.12, 0.26, "spread");
  const strips: [[number, number], [number, number]][] = [
    [[MAIN.x0 - 0.2, MAIN.x1 + 0.2], [MAIN.z1 - 0.5, MAIN.z1 + 0.2]],
    [[MAIN.x0 - 0.2, WING.x1 + 0.2], [MAIN.z0 - 0.2, MAIN.z0 + 0.5]],
    [[MAIN.x0 - 0.2, MAIN.x0 + 0.5], [MAIN.z0 - 0.2, MAIN.z1 + 0.2]],
    [[MAIN.x1 - 0.5, MAIN.x1 + 0.2], [MAIN.z0 - 0.2, MAIN.z1 + 0.2]],
    [[WING.x1 - 0.5, WING.x1 + 0.2], [WING.z0 - 0.2, WING.z1 + 0.2]],
    [[MAIN.x1, WING.x1 + 0.2], [WING.z1 - 0.5, WING.z1 + 0.2]],
    [[MAIN.x0, MAIN.x1], [-0.35, 0.35]], // internal bearing line
  ];
  strips.forEach(([xs, zs], i) => box("concrete", xs, [0, LV.footing], zs, 0.26 + i * 0.05, 0.22, "spread"));
  box("concrete", [MAIN.x0, MAIN.x1], [LV.footing, LV.slab], [MAIN.z0, MAIN.z1], 0.62, 0.24, "spread", { sketch: true });
  box("concrete", [WING.x0, WING.x1], [LV.footing, LV.slab], [WING.z0, WING.z1], 0.68, 0.22, "spread", { sketch: true });

  // Column grid on the wall centrelines.
  const inX = (x: number) => (x < CX ? MAIN.x0 + 0.15 : MAIN.x1 - 0.15);
  const gfCols: [number, number][] = [
    [inX(MAIN.x0), MAIN.z0 + 0.15], [inX(MAIN.x0), -2], [inX(MAIN.x0), 1.35], [inX(MAIN.x0), MAIN.z1 - 0.15],
    [inX(MAIN.x1), MAIN.z0 + 0.15], [inX(MAIN.x1), -2], [inX(MAIN.x1), 1.35], [inX(MAIN.x1), MAIN.z1 - 0.15],
    [-3, MAIN.z1 - 0.15], [-3, MAIN.z0 + 0.15],
    [WING.x1 - 0.15, WING.z0 + 0.15], [WING.x1 - 0.15, WING.z1 - 0.15],
  ];
  const ffCols = gfCols.slice(0, 10);
  gfCols.forEach(([x, z], i) => starters(x, z, LV.slab, 0.84 + i * 0.008));

  // Apartment: excavation, raft foundation, starter bars.
  box("soil", [13, 25], [0, 0.02], [-7.6, 6.2], 0.16, 0.24, "spread");
  box("concrete", [APT.x0 - 0.4, APT.x1 + 0.4], [0, LV.slab], [APT.z0 - 0.4, APT.z1 + 0.4], 0.5, 0.26, "spread", { sketch: true });
  const aptCols: [number, number][] = [];
  for (const x of [APT.x0 + 0.16, (APT.x0 + APT.x1) / 2, APT.x1 - 0.16])
    for (const z of [APT.z0 + 0.16, (APT.z0 + APT.z1) / 2, APT.z1 - 0.16]) aptCols.push([x, z]);
  aptCols.forEach(([x, z], i) => starters(x, z, LV.slab, 0.88 + i * 0.008));

  // Tower crane erected at the end of the groundworks: lattice mast, then the slewing top.
  const CR = { out: CRANE.out, outDur: 0.2 };
  const M = 0.6; // half mast width
  for (const [dx, dz] of [[-M, -M], [M, -M], [-M, M], [M, M]])
    tube("crane", CRANE.x + dx, CRANE.top / 2, CRANE.z + dz, CRANE.top, 0.05, 0, 0, 0.9, 0.22, CR);
  const LEVEL = 1.6;
  for (let y = LEVEL, k = 0; y < CRANE.top; y += LEVEL, k++) {
    const t = 0.9 + (y / CRANE.top) * 0.2;
    tube("crane", CRANE.x, y, CRANE.z - M, 2 * M, 0.03, 0, Math.PI / 2, t, 0.1, CR);
    tube("crane", CRANE.x, y, CRANE.z + M, 2 * M, 0.03, 0, Math.PI / 2, t, 0.1, CR);
    tube("crane", CRANE.x - M, y, CRANE.z, 2 * M, 0.03, Math.PI / 2, 0, t, 0.1, CR);
    tube("crane", CRANE.x + M, y, CRANE.z, 2 * M, 0.03, Math.PI / 2, 0, t, 0.1, CR);
    const s = k % 2 ? 1 : -1;
    strut("crane", [CRANE.x - s * M, y - LEVEL, CRANE.z - M], [CRANE.x + s * M, y, CRANE.z - M], 0.025, t, 0.1, CR);
    strut("crane", [CRANE.x + s * M, y - LEVEL, CRANE.z + M], [CRANE.x - s * M, y, CRANE.z + M], 0.025, t, 0.1, CR);
    strut("crane", [CRANE.x - M, y - LEVEL, CRANE.z + s * M], [CRANE.x - M, y, CRANE.z - s * M], 0.025, t, 0.1, CR);
    strut("crane", [CRANE.x + M, y - LEVEL, CRANE.z - s * M], [CRANE.x + M, y, CRANE.z + s * M], 0.025, t, 0.1, CR);
  }
  box("concrete", [CRANE.x - 2.2, CRANE.x + 2.2], [0, 0.6], [CRANE.z - 2.2, CRANE.z + 2.2], 0.86, 0.1, "spread", CR);
  // Slewing parts are defined with the jib along +x from the mast and rotated by slewAngle(p) at render time.
  const S = { ...CR, spin: true };
  const TOP = CRANE.top;
  const cx = CRANE.x, cz = CRANE.z;
  box("crane", [cx - 0.75, cx + 0.75], [TOP, TOP + 0.5], [cz - 0.75, cz + 0.75], 1.12, 0.12, "drop", S);
  box("frame", [cx + 0.2, cx + 1.7], [TOP + 0.5, TOP + 2.5], [cz - 1.9, cz - 0.6], 1.16, 0.12, "drop", S); // cab
  box("glass", [cx + 1.7, cx + 1.73], [TOP + 1.2, TOP + 2.4], [cz - 1.8, cz - 0.7], 1.2, 0.1, "grow", S);
  const JIB = 28, CJ = 7.5, JY = TOP + 0.6;
  const SD = { ...S, motion: "drop" as Motion };
  tube("crane", cx + (0.75 + JIB) / 2, JY, cz - 0.55, JIB - 0.75, 0.04, 0, Math.PI / 2, 1.18, 0.14, SD);
  tube("crane", cx + (0.75 + JIB) / 2, JY, cz + 0.55, JIB - 0.75, 0.04, 0, Math.PI / 2, 1.18, 0.14, SD);
  tube("crane", cx + (0.75 + JIB) / 2, JY + 1.2, cz, JIB - 0.75, 0.04, 0, Math.PI / 2, 1.18, 0.14, SD);
  for (let x = cx + 2.4, k = 0; x < cx + JIB - 0.4; x += 2.4, k++) {
    const t = 1.2 + k * 0.006;
    strut("crane", [x, JY, cz - 0.55], [x, JY + 1.2, cz], 0.022, t, 0.1, SD);
    strut("crane", [x, JY, cz + 0.55], [x, JY + 1.2, cz], 0.022, t, 0.1, SD);
    if (x + 2.4 < cx + JIB - 0.4) strut("crane", [x, JY, cz + (k % 2 ? 0.55 : -0.55)], [x + 2.4, JY, cz + (k % 2 ? -0.55 : 0.55)], 0.02, t, 0.1, SD);
  }
  tube("crane", cx - (0.75 + CJ) / 2, JY, cz - 0.6, CJ - 0.75, 0.04, 0, Math.PI / 2, 1.18, 0.14, SD); // counter-jib
  tube("crane", cx - (0.75 + CJ) / 2, JY, cz + 0.6, CJ - 0.75, 0.04, 0, Math.PI / 2, 1.18, 0.14, SD);
  for (let x = cx - 2.5; x > cx - CJ; x -= 2.1) tube("crane", x, JY, cz, 1.2, 0.025, Math.PI / 2, 0, 1.22, 0.1, SD);
  box("crane", [cx - 5.2, cx - 3.8], [JY - 0.9, JY + 0.05], [cz - 0.6, cz + 0.6], 1.24, 0.1, "drop", S); // hoist winch
  for (let k = 0; k < 3; k++) box("concrete", [cx - CJ + 0.2 + k * 0.6, cx - CJ + 0.7 + k * 0.6], [JY - 1.4, JY - 0.05], [cz - 0.7, cz + 0.7], 1.26 + k * 0.02, 0.1, "drop", S);
  const APEX: [number, number, number] = [cx, TOP + 4.6, cz];
  for (const [dx, dz] of [[-0.6, -0.6], [0.6, -0.6], [-0.6, 0.6], [0.6, 0.6]]) strut("crane", [cx + dx, TOP + 0.5, cz + dz], APEX, 0.035, 1.14, 0.12, S);
  strut("crane", APEX, [cx + JIB * 0.62, JY + 1.2, cz], 0.02, 1.3, 0.1, S); // jib ties
  strut("crane", APEX, [cx + JIB * 0.3, JY + 1.2, cz], 0.02, 1.3, 0.1, S);
  strut("crane", APEX, [cx - CJ + 0.3, JY, cz], 0.02, 1.3, 0.1, S); // counter-jib tie
  const TROLLEY = cx + 17;
  box("frame", [TROLLEY - 0.5, TROLLEY + 0.5], [JY - 0.45, JY - 0.05], [cz - 0.65, cz + 0.65], 1.3, 0.1, "drop", S);
  parts.push({ mat: "frame", shape: "tube", x: TROLLEY, y: JY - 0.45, z: cz, w: 0.03, h: 1, d: 0.03, rx: 0, rz: 0, t0: 1.32, dur: 0.08, motion: "grow", ...S, cable: true });
  box("frame", [TROLLEY - 0.2, TROLLEY + 0.2], [-0.9, 0], [cz - 0.14, cz + 0.14], 1.32, 0.08, "drop", { ...S, hoist: true }); // hook block
  box("crane", [TROLLEY - 0.12, TROLLEY + 0.12], [-1.3, -0.9], [cz - 0.1, cz + 0.1], 1.32, 0.08, "drop", { ...S, hoist: true }); // hook

  // ═══ Stage 2 · Structural frame (1 → 2) ═════════════════════════════════════
  gfCols.forEach(([x, z], i) => col(x, z, LV.slab, LV.f1Under, 1.02 + i * 0.018));
  box("concrete", [MAIN.x0, MAIN.x1], [LV.f1Under, LV.f1], [MAIN.z0, MAIN.z1], 1.32, 0.2, "drop", { sketch: true });
  box("concrete", [WING.x0, WING.x1], [LV.f1Under, LV.f1], [WING.z0, WING.z1], 1.38, 0.2, "drop", { sketch: true });
  // Cantilevered balcony slab along the first-floor living rooms.
  box("concrete", [-6.5, 0.5], [LV.f1Under + 0.04, LV.f1], [MAIN.z1, MAIN.z1 + 1.6], 1.42, 0.16, "drop", { sketch: true });
  ffCols.forEach(([x, z], i) => col(x, z, LV.f1, LV.ringUnder, 1.55 + i * 0.016));
  // Eaves ring beam: front/back full length, sides between them (no coplanar overlaps).
  box("concrete", [MAIN.x0, MAIN.x1], [LV.ringUnder, LV.eave], [MAIN.z1 - WALL, MAIN.z1], 1.78, 0.14, "drop");
  box("concrete", [MAIN.x0, MAIN.x1], [LV.ringUnder, LV.eave], [MAIN.z0, MAIN.z0 + WALL], 1.8, 0.14, "drop");
  box("concrete", [MAIN.x0, MAIN.x0 + WALL], [LV.ringUnder, LV.eave], [MAIN.z0 + WALL, MAIN.z1 - WALL], 1.82, 0.14, "drop");
  box("concrete", [MAIN.x1 - WALL, MAIN.x1], [LV.ringUnder, LV.eave], [MAIN.z0 + WALL, MAIN.z1 - WALL], 1.84, 0.14, "drop");

  // Apartment frame rises floor by floor: columns, then the flat slab with its balconies.
  const PER_FLOOR = 0.19;
  for (let i = 0; i < FLOORS; i++) {
    const t = 1.0 + i * PER_FLOOR;
    aptCols.forEach(([x, z], k) => col(x, z, AF(i), AF(i + 1) - SLAB_T, t + k * 0.008, 0.12));
    box("concrete", [APT.x0, APT.x1], [AF(i + 1) - SLAB_T, AF(i + 1)], [APT.z0, APT.z1], t + 0.1, 0.1, "drop", { sketch: true });
    if (i + 1 < FLOORS)
      BALCONIES.forEach(([x0, x1], b) =>
        box("concrete", [x0, x1], [AF(i + 1) - 0.18, AF(i + 1)], [APT.z1, APT.z1 + BALCONY_D], t + 0.14 + b * 0.02, 0.1, "drop", { sketch: true }),
      );
  }

  // Materials stacked on site while the structure and walls go up.
  const PALLET = { out: 3.4, outDur: 0.2 };
  for (const [x, z, t] of [[-10.6, 9.4, 1.7], [-9.2, 9.4, 1.76], [12.4, -5.6, 1.82], [24.6, 8.2, 1.88], [24.6, 9.5, 1.94]] as const)
    box("block", [x - 0.6, x + 0.6], [0.14, 1.1], [z - 0.5, z + 0.5], t, 0.12, "pop", { ...PALLET, tone: ((Math.abs(x) * 7) % 5) / 5 });
  box("rafter", [-11.2, -7.2], [0.14, 0.7], [5.6, 6.4], 2.5, 0.12, "pop", { out: 3.9, outDur: 0.2 });

  // ═══ Stage 3 · Walls & envelope (2 → 3) ═════════════════════════════════════
  const SC = { out: 4.78, outDur: 0.18 };
  scaffold(
    [
      { axis: "x", at: MAIN.z1, out: 1, a0: MAIN.x0 - 1.15, a1: MAIN.x1 + 0.6 },
      { axis: "z", at: MAIN.x0, out: -1, a0: MAIN.z0 - 1.15, a1: MAIN.z1 + 1.15 },
      { axis: "x", at: MAIN.z0, out: -1, a0: MAIN.x0 - 1.15, a1: MAIN.x1 + 0.6 },
      { axis: "z", at: MAIN.x1, out: 1, a0: WING.z1 + 0.6, a1: MAIN.z1 + 1.15 },
    ],
    LV.eave + 1.1,
    [2.2, 4.2, 6.2],
    2.0,
    SC,
  );
  scaffold(
    [
      { axis: "x", at: APT.z1 + BALCONY_D, out: 1, a0: APT.x0 - 1.15, a1: APT.x1 + 1.15 },
      { axis: "z", at: APT.x0, out: -1, a0: APT.z0 - 1.15, a1: APT.z1 + BALCONY_D + 1.15 },
      { axis: "x", at: APT.z0, out: -1, a0: APT.x0 - 1.15, a1: APT.x1 + 1.15 },
      { axis: "z", at: APT.x1, out: 1, a0: APT.z0 - 1.15, a1: APT.z1 + BALCONY_D + 1.15 },
    ],
    APT_PARAPET + 1.0,
    [2.2, 4.2, 6.2, 8.2, 10.2, 12.2, 14.2, 16.2],
    2.02,
    SC,
  );

  masonry(
    [
      { e: FRONT, u0: MAIN.x0, u1: MAIN.x1, floors: [[LV.slab, LV.f1Under], [LV.f1, LV.ringUnder]] },
      { e: BACK, u0: MAIN.x0, u1: MAIN.x1, floors: [[LV.slab, LV.f1Under], [LV.f1, LV.ringUnder]] },
      { e: LEFT, u0: MAIN.z0 + WALL, u1: MAIN.z1 - WALL, floors: [[LV.slab, LV.f1Under], [LV.f1, LV.ringUnder]] },
      { e: RIGHT, u0: MAIN.z0 + WALL, u1: MAIN.z1 - WALL, floors: [[LV.slab, LV.f1Under], [LV.f1, LV.ringUnder]] },
      { e: WING_FRONT, u0: WING.x0, u1: WING.x1, floors: [[LV.slab, LV.f1Under]] },
      { e: WING_BACK, u0: WING.x0, u1: WING.x1, floors: [[LV.slab, LV.f1Under]] },
      { e: WING_SIDE, u0: WING.z0 + WALL, u1: WING.z1 - WALL, floors: [[LV.slab, LV.f1Under]] },
    ],
    2.18,
    0.3,
  );
  // Gable walls up to the roof line.
  for (const [z0, z1, t] of [[MAIN.z1 - WALL, MAIN.z1, T(4, 0.8)], [MAIN.z0, MAIN.z0 + WALL, T(4, 0.83)]] as const)
    parts.push({ mat: "block", shape: "prism", x: CX, y: (LV.eave + RIDGE) / 2, z: (z0 + z1) / 2, w: MAIN.x1 - MAIN.x0, h: RIDGE - LV.eave, d: z1 - z0, rx: 0, rz: 0, t0: t, dur: 0.18, motion: "grow" });
  // Wing parapet upstand.
  box("concrete", [WING.x0, WING.x1], [LV.f1, LV.parapet], [WING.z1 - 0.2, WING.z1], T(4, 0.86), 0.12, "grow");
  box("concrete", [WING.x0, WING.x1], [LV.f1, LV.parapet], [WING.z0, WING.z0 + 0.2], T(4, 0.88), 0.12, "grow");
  box("concrete", [WING.x1 - 0.2, WING.x1], [LV.f1, LV.parapet], [WING.z0 + 0.2, WING.z1 - 0.2], T(4, 0.86), 0.12, "grow");

  const aptFloorBands: [number, number][] = Array.from({ length: FLOORS }, (_, i) => [AF(i), AF(i + 1) - SLAB_T]);
  masonry(
    [
      { e: APT_FRONT, u0: APT.x0, u1: APT.x1, floors: aptFloorBands },
      { e: APT_BACK, u0: APT.x0, u1: APT.x1, floors: aptFloorBands },
      { e: APT_LEFT, u0: APT.z0 + WALL, u1: APT.z1 - WALL, floors: aptFloorBands },
      { e: APT_RIGHT, u0: APT.z0 + WALL, u1: APT.z1 - WALL, floors: aptFloorBands },
    ],
    2.06,
    0.15,
  );
  // Roof parapet and the stair core above the roof.
  box("block", [APT.x0, APT.x1], [APT_ROOF, APT_PARAPET], [APT.z1 - 0.2, APT.z1], 2.86, 0.12, "grow");
  box("block", [APT.x0, APT.x1], [APT_ROOF, APT_PARAPET], [APT.z0, APT.z0 + 0.2], 2.88, 0.12, "grow");
  box("block", [APT.x0, APT.x0 + 0.2], [APT_ROOF, APT_PARAPET], [APT.z0 + 0.2, APT.z1 - 0.2], 2.86, 0.12, "grow");
  box("block", [APT.x1 - 0.2, APT.x1], [APT_ROOF, APT_PARAPET], [APT.z0 + 0.2, APT.z1 - 0.2], 2.88, 0.12, "grow");
  box("block", [CORE.x0, CORE.x1], [APT_ROOF, CORE.top], [CORE.z0, CORE.z1], 2.9, 0.14, "grow", { sketch: true });

  // ═══ Stage 4 · Roofs (3 → 4) ════════════════════════════════════════════════
  const yLeft = (x: number) => LV.eave + (x - MAIN.x0) * TAN;
  const yRight = (x: number) => LV.eave + (MAIN.x1 - x) * TAN;
  const slopeLen = (HALF + EAVE_OVER) / COS;
  const lx = (MAIN.x0 - EAVE_OVER + CX) / 2;
  const rxm = (CX + MAIN.x1 + EAVE_OVER) / 2;
  /** Centre of a member lying `off` metres above the roof line, mid-slope. */
  const onSlope = (side: -1 | 1, off: number): [number, number] =>
    side < 0 ? [lx - SIN * off, yLeft(lx) + COS * off] : [rxm + SIN * off, yRight(rxm) + COS * off];

  box("rafter", [MAIN.x0, MAIN.x0 + 0.16], [LV.eave, LV.eave + 0.14], [MAIN.z0, MAIN.z1], T(5, 0.0), 0.1, "drop"); // wall plates
  box("rafter", [MAIN.x1 - 0.16, MAIN.x1], [LV.eave, LV.eave + 0.14], [MAIN.z0, MAIN.z1], T(5, 0.02), 0.1, "drop");
  // Ridge beam: kept below the rafter tops and just inside the verge trims, so no end grain shows.
  box("rafter", [CX - 0.11, CX + 0.11], [RIDGE - 0.15, RIDGE + 0.2], [ROOF_Z0 + 0.08, ROOF_Z1 - 0.08], T(5, 0.06), 0.14, "drop");
  const nRaft = 15;
  for (let i = 0; i < nRaft; i++) {
    const z = ROOF_Z0 + 0.1 + ((ROOF_Z1 - ROOF_Z0 - 0.2) * i) / (nRaft - 1);
    for (const side of [-1, 1] as const) {
      const [cxs, cys] = onSlope(side, 0.1);
      slopeZ("rafter", cxs, cys, z - 0.04, z + 0.04, slopeLen, 0.2, side < 0 ? PITCH : -PITCH, 3.14 + i * 0.016 + (side > 0 ? 0.008 : 0), 0.14, "drop");
    }
  }
  // Standing-seam sheeting in four bays per slope, then seams, ridge cap, verges, fascias and gutters.
  const bays = 4;
  for (let b = 0; b < bays; b++) {
    const z0 = ROOF_Z0 + ((ROOF_Z1 - ROOF_Z0) * b) / bays;
    const z1 = ROOF_Z0 + ((ROOF_Z1 - ROOF_Z0) * (b + 1)) / bays;
    for (const side of [-1, 1] as const) {
      const [cxs, cys] = onSlope(side, 0.225);
      slopeZ("roof", cxs, cys, z0, z1, slopeLen + 0.04, 0.05, side < 0 ? PITCH : -PITCH, 3.52 + b * 0.06 + (side > 0 ? 0.03 : 0), 0.14, "drop", { sketch: true });
    }
  }
  for (let z = ROOF_Z0 + 0.25; z < ROOF_Z1 - 0.1; z += 0.5) {
    for (const side of [-1, 1] as const) {
      const [cxs, cys] = onSlope(side, 0.27);
      slopeZ("roof", cxs, cys, z - 0.012, z + 0.012, slopeLen + 0.02, 0.045, side < 0 ? PITCH : -PITCH, 3.76 + (z - ROOF_Z0) * 0.008, 0.12, "grow");
    }
  }
  const capY = RIDGE + 0.25 / COS;
  // The cap runs out over the verge trims so it closes their apex joint from above.
  box("roof", [CX - 0.2, CX + 0.2], [capY - 0.04, capY + 0.08], [ROOF_Z0 - 0.05, ROOF_Z1 + 0.05], T(5, 0.88), 0.08, "drop", { tone: 0.5 });
  for (const z of [ROOF_Z0 - 0.02, ROOF_Z1 + 0.02]) {
    for (const side of [-1, 1] as const) {
      const [cxs, cys] = onSlope(side, 0.12);
      slopeZ("roof", cxs, cys, z - 0.025, z + 0.025, slopeLen + 0.06, 0.32, side < 0 ? PITCH : -PITCH, 3.9, 0.08, "grow", { sketch: true });
    }
    // Apex block: the two square-cut trims leave a V between their ends where the rafters show.
    box("roof", [CX - 0.15, CX + 0.15], [RIDGE + 0.03, RIDGE + 0.3], [z - 0.025, z + 0.025], T(5, 0.9), 0.08, "grow", { tone: 0.5 });
  }
  const eaveL = MAIN.x0 - EAVE_OVER;
  const eaveR = MAIN.x1 + EAVE_OVER;
  box("roof", [eaveL - 0.04, eaveL], [yLeft(eaveL) - 0.12, yLeft(eaveL) + 0.26], [ROOF_Z0, ROOF_Z1], T(5, 0.92), 0.08, "grow", { sketch: true, tone: 0.5 });
  box("roof", [eaveR, eaveR + 0.04], [yRight(eaveR) - 0.12, yRight(eaveR) + 0.26], [ROOF_Z0, ROOF_Z1], T(5, 0.92), 0.08, "grow", { sketch: true, tone: 0.5 });
  // Half-round gutters hung off the fascia (tube along z).
  const GUTTER_R = 0.075;
  const gY = yLeft(eaveL) - 0.03;
  const gxL = eaveL - 0.04 - GUTTER_R;
  const gxR = eaveR + 0.04 + GUTTER_R;
  for (const gx of [gxL, gxR]) tube("frame", gx, gY, (ROOF_Z0 + ROOF_Z1) / 2, ROOF_Z1 - ROOF_Z0, GUTTER_R, Math.PI / 2, 0, T(5, 0.94), 0.06);
  // Soffits under the eaves overhang.
  box("render", [eaveL, MAIN.x0], [yLeft(eaveL) - 0.02, yLeft(eaveL) + 0.01], [ROOF_Z0, ROOF_Z1], T(5, 0.9), 0.08, "spread");
  box("render", [MAIN.x1, eaveR], [yRight(eaveR) - 0.02, yRight(eaveR) + 0.01], [ROOF_Z0, ROOF_Z1], T(5, 0.9), 0.08, "spread");
  // Verge soffits: the underside of the gable overhangs, lined like the eaves.
  for (const [z0, z1] of [[MAIN.z1 + SKIN, ROOF_Z1], [ROOF_Z0, MAIN.z0 - SKIN]] as const) {
    for (const side of [-1, 1] as const) {
      const [cx, cy] = onSlope(side, -0.0125);
      slopeZ("render", cx, cy, z0, z1, slopeLen, 0.025, side < 0 ? PITCH : -PITCH, T(5, 0.91), 0.08, "grow");
    }
  }
  // Wing flat roof: membrane inside the parapet, metal coping on top.
  box("membrane", [WING.x0, WING.x1 - 0.2], [LV.f1, LV.f1 + 0.03], [WING.z0 + 0.2, WING.z1 - 0.2], 3.2, 0.22, "spread", { sketch: true });
  box("frame", [WING.x0, WING.x1 + 0.06], [LV.parapet, LV.parapet + 0.05], [WING.z1 - 0.24, WING.z1 + 0.06], 3.44, 0.08, "spread", { sketch: true });
  box("frame", [WING.x0, WING.x1 + 0.06], [LV.parapet, LV.parapet + 0.05], [WING.z0 - 0.06, WING.z0 + 0.24], 3.46, 0.08, "spread", { sketch: true });
  box("frame", [WING.x1 - 0.24, WING.x1 + 0.06], [LV.parapet, LV.parapet + 0.05], [WING.z0 + 0.24, WING.z1 - 0.24], 3.48, 0.08, "spread");

  // Apartment flat roof: membrane, parapet coping, core roof, rooftop plant.
  box("membrane", [APT.x0 + 0.2, APT.x1 - 0.2], [APT_ROOF, APT_ROOF + 0.03], [APT.z0 + 0.2, APT.z1 - 0.2], 3.24, 0.22, "spread", { sketch: true });
  box("frame", [APT.x0 - 0.06, APT.x1 + 0.06], [APT_PARAPET, APT_PARAPET + 0.05], [APT.z1 - 0.24, APT.z1 + 0.06], 3.5, 0.08, "spread", { sketch: true });
  box("frame", [APT.x0 - 0.06, APT.x1 + 0.06], [APT_PARAPET, APT_PARAPET + 0.05], [APT.z0 - 0.06, APT.z0 + 0.24], 3.52, 0.08, "spread", { sketch: true });
  box("frame", [APT.x0 - 0.06, APT.x0 + 0.24], [APT_PARAPET, APT_PARAPET + 0.05], [APT.z0 + 0.24, APT.z1 - 0.24], 3.54, 0.08, "spread");
  box("frame", [APT.x1 - 0.24, APT.x1 + 0.06], [APT_PARAPET, APT_PARAPET + 0.05], [APT.z0 + 0.24, APT.z1 - 0.24], 3.54, 0.08, "spread");
  box("membrane", [CORE.x0 - 0.1, CORE.x1 + 0.1], [CORE.top, CORE.top + 0.08], [CORE.z0 - 0.1, CORE.z1 + 0.1], 3.6, 0.1, "drop", { sketch: true });
  box("frame", [21.6, 23.2], [APT_ROOF + 0.03, APT_ROOF + 1.0], [-5.6, -4.2], 3.7, 0.1, "pop"); // lift plant
  box("frame", [15.0, 16.0], [APT_ROOF + 0.03, APT_ROOF + 0.8], [1.5, 3.5], 3.74, 0.1, "pop");

  // ═══ Stage 5 · Windows, doors & facades (4 → 5) ═════════════════════════════
  renderSkin(
    [
      { e: FRONT, mat: "render", regions: [[MAIN.x0 - SKIN, MAIN.x1 + SKIN, LV.slab, LV.eave]] },
      { e: BACK, mat: "render", regions: [[MAIN.x0 - SKIN, MAIN.x1 + SKIN, LV.slab, LV.eave]] },
      { e: LEFT, mat: "render", regions: [[MAIN.z0, MAIN.z1, LV.slab, LV.eave]] },
      { e: RIGHT, mat: "render", regions: [[WING.z1, MAIN.z1, LV.slab, LV.f1], [MAIN.z0, MAIN.z1, LV.f1 + 0.03, LV.eave]] },
    ],
    4.02,
  );
  for (const [z0, z1, t] of [[MAIN.z1, MAIN.z1 + SKIN, T(7, 0.14)], [MAIN.z0 - SKIN, MAIN.z0, T(7, 0.18)]] as const)
    parts.push({ mat: "render", shape: "prism", x: CX, y: (LV.eave + RIDGE + 0.02) / 2, z: (z0 + z1) / 2, w: MAIN.x1 - MAIN.x0 + 2 * SKIN, h: RIDGE + 0.02 - LV.eave, d: z1 - z0, rx: 0, rz: 0, t0: t, dur: 0.18, motion: "grow", sketch: true });
  // Balcony edges rendered white to match the facade.
  box("render", [-6.5 - SKIN, 0.5 + SKIN], [LV.f1Under + 0.04, LV.f1], [MAIN.z1 + 1.6, MAIN.z1 + 1.6 + SKIN], 4.14, 0.12, "grow");
  box("render", [-6.5 - SKIN, -6.5], [LV.f1Under + 0.04, LV.f1], [MAIN.z1 + SKIN, MAIN.z1 + 1.6], 4.14, 0.12, "grow");
  box("render", [0.5, 0.5 + SKIN], [LV.f1Under + 0.04, LV.f1], [MAIN.z1 + SKIN, MAIN.z1 + 1.6], 4.14, 0.12, "grow");

  // Wing: dark backing, then vertical larch battens.
  const wingClad: { e: Elevation; u0: number; u1: number }[] = [
    { e: WING_FRONT, u0: WING.x0, u1: WING.x1 + SKIN + 0.05 },
    { e: WING_SIDE, u0: WING.z0, u1: WING.z1 },
    { e: WING_BACK, u0: WING.x0, u1: WING.x1 + SKIN + 0.05 },
  ];
  let batten = 0;
  wingClad.forEach(({ e, u0, u1 }, ci) => {
    solidRects(u0, u1, LV.slab, LV.parapet, e.openings).forEach(({ u: [a, b], v: [c, d] }) =>
      onWall(e, "backing", [a, b], [c, d], 0, SKIN, T(7, 0.06 + ci * 0.03), 0.16, "grow", { sketch: true }),
    );
    // Battens run the full height of each column between openings.
    solidRects(u0, u1, LV.slab, LV.parapet, e.openings, true).forEach(({ u: [a, b], v: [c, d] }) => {
      for (let u = a + 0.05; u + 0.07 <= b + 1e-6; u += 0.13) {
        const tone = ((batten++ * 7919) % 97) / 97;
        onWall(e, "cladding", [u, u + 0.07], [c, d], SKIN, SKIN + BATTEN, T(7, 0.24 + ci * 0.06 + (u - a) * 0.012), 0.14, "grow", { tone });
      }
    });
  });

  // Apartment: warm-grey rendered ground floor (down to the ground, hiding the raft), light render above, core rendered too.
  const aptTop = APT_PARAPET + 0.02;
  renderSkin(
    [
      { e: APT_FRONT, mat: "render", regions: [[APT.x0 - SKIN, APT.x1 + SKIN, AF(1), aptTop]] },
      { e: APT_BACK, mat: "render", regions: [[APT.x0 - SKIN, APT.x1 + SKIN, AF(1), aptTop]] },
      { e: APT_LEFT, mat: "render", regions: [[APT.z0, APT.z1, AF(1), aptTop]] },
      { e: APT_RIGHT, mat: "render", regions: [[APT.z0, APT.z1, AF(1), aptTop]] },
      { e: APT_FRONT, mat: "render2", regions: [[APT.x0 - SKIN, APT.x1 + SKIN, 0, AF(1)]] },
      { e: APT_BACK, mat: "render2", regions: [[APT.x0 - SKIN, APT.x1 + SKIN, 0, AF(1)]] },
      { e: APT_LEFT, mat: "render2", regions: [[APT.z0, APT.z1, 0, AF(1)]] },
      { e: APT_RIGHT, mat: "render2", regions: [[APT.z0, APT.z1, 0, AF(1)]] },
    ],
    4.0,
  );
  box("render", [CORE.x0 - SKIN, CORE.x1 + SKIN], [APT_ROOF, CORE.top], [CORE.z1, CORE.z1 + SKIN], 4.2, 0.12, "grow", { sketch: true });
  box("render", [CORE.x0 - SKIN, CORE.x1 + SKIN], [APT_ROOF, CORE.top], [CORE.z0 - SKIN, CORE.z0], 4.2, 0.12, "grow");
  box("render", [CORE.x0 - SKIN, CORE.x0], [APT_ROOF, CORE.top], [CORE.z0, CORE.z1], 4.22, 0.12, "grow");
  box("render", [CORE.x1, CORE.x1 + SKIN], [APT_ROOF, CORE.top], [CORE.z0, CORE.z1], 4.22, 0.12, "grow", { sketch: true });
  // Balcony fronts and side edges in light render; the slab tops stay as pale concrete.
  for (let i = 1; i < FLOORS; i++)
    BALCONIES.forEach(([x0, x1]) => {
      box("render", [x0 - SKIN, x1 + SKIN], [AF(i) - 0.18, AF(i)], [APT.z1 + BALCONY_D, APT.z1 + BALCONY_D + SKIN], 4.26 + i * 0.02, 0.12, "grow", { sketch: true });
      box("render", [x0 - SKIN, x0], [AF(i) - 0.18, AF(i)], [APT.z1 + SKIN, APT.z1 + BALCONY_D], 4.26 + i * 0.02, 0.12, "grow");
      box("render", [x1, x1 + SKIN], [AF(i) - 0.18, AF(i)], [APT.z1 + SKIN, APT.z1 + BALCONY_D], 4.26 + i * 0.02, 0.12, "grow");
    });

  joinery([FRONT, BACK, LEFT, RIGHT, WING_FRONT, WING_SIDE, WING_BACK, APT_FRONT, APT_BACK, APT_LEFT, APT_RIGHT], 4.34);

  // Glass balustrades: the house balcony and every apartment balcony.
  balustrade(-6.5, 0.5, MAIN.z1 + 0.05, MAIN.z1 + 1.6, LV.f1, 4.6);
  for (let i = 1; i < FLOORS; i++) BALCONIES.forEach(([x0, x1], b) => balustrade(x0, x1, APT.z1 + 0.05, APT.z1 + BALCONY_D, AF(i), 4.62 + i * 0.03 + b * 0.015));

  // Entrance canopies and downpipes.
  box("frame", [MAIN.x1, MAIN.x1 + 1.1], [3.0, 3.1], [2.0, 3.7], 4.66, 0.1, "spread", { sketch: true });
  box("frame", [17.9, 20.1], [3.05, 3.17], [APT.z1, APT.z1 + 1.7], 4.68, 0.1, "spread", { sketch: true });
  const pipeTop = yLeft(eaveL) - 0.1;
  for (const [x, z] of [[MAIN.x0 - SKIN - 0.07, MAIN.z1 - 0.25], [MAIN.x0 - SKIN - 0.07, MAIN.z0 + 0.25], [MAIN.x1 + SKIN + 0.07, MAIN.z1 - 0.25]] as const)
    tube("frame", x, (0.05 + pipeTop) / 2, z, pipeTop - 0.05, 0.05, 0, 0, 4.72, 0.1);
  for (const [x, z] of [[APT.x0 - SKIN - 0.07, APT.z0 + 0.3], [APT.x1 + SKIN + 0.07, APT.z0 + 0.3], [APT.x1 + SKIN + 0.07, APT.z1 - 0.3]] as const)
    tube("frame", x, APT_PARAPET / 2, z, APT_PARAPET - 0.1, 0.05, 0, 0, 4.74, 0.1);

  // ═══ Stage 6 · Landscape, street and handover (5 → 6) ═══════════════════════
  box("lawn", [SITE.x0 + 0.25, FENCE_X - 0.1], [0, 0.04], [SITE.z0 + 0.25, SITE.z1 - 0.25], 5.0, 0.3, "spread", { sketch: true });
  box("lawn", [FENCE_X + 0.1, SITE.x1 - 0.25], [0, 0.04], [SITE.z0 + 0.25, SITE.z1 - 0.25], 5.04, 0.3, "spread", { sketch: true });
  // House: stone terrace with two steps up to the living-room doors, stepping-stone path, entrance steps.
  box("paving", [MAIN.x0 - 0.3, MAIN.x1], [0.04, 0.1], [MAIN.z1, MAIN.z1 + 2.4], 5.1, 0.18, "spread", { sketch: true });
  box("paving", [MAIN.x0 - 0.3, MAIN.x1], [0.1, 0.25], [MAIN.z1, MAIN.z1 + 0.75], 5.14, 0.12, "spread");
  box("paving", [MAIN.x0 - 0.3, MAIN.x1], [0.25, LV.slab], [MAIN.z1, MAIN.z1 + 0.4], 5.16, 0.12, "spread");
  for (let i = 0; i < 7; i++) {
    const z = SITE.z1 - 0.9 - i * 0.92;
    box("paving", [1.5, 2.7], [0.04, 0.09], [z - 0.32, z + 0.32], 5.12 + i * 0.02, 0.12, "spread", { sketch: true });
  }
  box("paving", [MAIN.x1, MAIN.x1 + 1.2], [0.04, 0.25], [1.9, 3.8], 5.18, 0.12, "spread");
  box("paving", [MAIN.x1, MAIN.x1 + 0.6], [0.25, LV.slab], [2.1, 3.6], 5.2, 0.12, "spread");
  // Timber terrace in front of the wing.
  box("backing", [WING.x0, WING.x1], [0.04, 0.3], [WING.z1, WING.z1 + 3.6], 5.18, 0.12, "spread");
  for (let z = WING.z1 + 0.02, i = 0; z + 0.14 <= WING.z1 + 3.6 + 1e-6; z += 0.16, i++)
    box("deck", [WING.x0, WING.x1], [0.3, 0.36], [z, z + 0.14], 5.2 + i * 0.008, 0.12, "spread", { tone: ((i * 37) % 11) / 11, sketch: i === 0 });
  // Pool with stone coping.
  const PX0 = 2.0, PX1 = 6.6, PZ0 = 6.1, PZ1 = 8.5, C = 0.3;
  box("water", [PX0, PX1], [0, 0.07], [PZ0, PZ1], 5.32, 0.2, "spread", { sketch: true });
  box("paving", [PX0 - C, PX1 + C], [0.04, 0.13], [PZ0 - C, PZ0], 5.3, 0.14, "spread", { sketch: true });
  box("paving", [PX0 - C, PX1 + C], [0.04, 0.13], [PZ1, PZ1 + C], 5.3, 0.14, "spread", { sketch: true });
  box("paving", [PX0 - C, PX0], [0.04, 0.13], [PZ0, PZ1], 5.3, 0.14, "spread", { sketch: true });
  box("paving", [PX1, PX1 + C], [0.04, 0.13], [PZ0, PZ1], 5.3, 0.14, "spread", { sketch: true });
  for (const x of [4.2, 5.4]) box("render", [x, x + 0.7], [0.36, 0.5], [WING.z1 + 1.6, WING.z1 + 3.4], 5.78, 0.1, "pop"); // sun loungers
  // Low rendered garden wall along the street with a gap for the path; hedges on the other sides and between the plots.
  box("render", [SITE.x0 + 0.3, 1.2], [0.04, 0.75], [SITE.z1 - 0.55, SITE.z1 - 0.35], 5.36, 0.14, "grow", { sketch: true });
  box("render", [3.0, FENCE_X - 0.2], [0.04, 0.75], [SITE.z1 - 0.55, SITE.z1 - 0.35], 5.38, 0.14, "grow", { sketch: true });
  box("hedge", [SITE.x0 + 0.3, SITE.x0 + 1.0], [0.04, 1.1], [SITE.z0 + 0.3, SITE.z1 - 1.0], 5.5, 0.16, "grow", { tone: 0.3, sketch: true });
  box("hedge", [SITE.x0 + 0.3, SITE.x1 - 0.3], [0.04, 1.2], [SITE.z0 + 0.3, SITE.z0 + 1.0], 5.52, 0.16, "grow", { tone: 0.6, sketch: true });
  box("hedge", [FENCE_X - 0.3, FENCE_X + 0.3], [0.04, 1.3], [SITE.z0 + 1.0, SITE.z1 - 1.0], 5.54, 0.16, "grow", { tone: 0.1, sketch: true });
  box("hedge", [SITE.x1 - 1.0, SITE.x1 - 0.3], [0.04, 1.1], [SITE.z0 + 1.0, SITE.z1 - 1.0], 5.56, 0.16, "grow", { tone: 0.8, sketch: true });

  // Apartment forecourt: entrance apron with two steps, path to the street, two parking bays, bike stands, a bench.
  box("paving", [APT.x0 - 0.3, APT.x1 + 0.3], [0.04, 0.1], [APT.z1, APT.z1 + 2.0], 5.12, 0.16, "spread", { sketch: true });
  box("paving", [17.8, 20.2], [0.1, 0.25], [APT.z1, APT.z1 + 0.8], 5.16, 0.12, "spread");
  box("paving", [17.8, 20.2], [0.25, LV.slab], [APT.z1, APT.z1 + 0.4], 5.18, 0.12, "spread");
  box("paving", [18.0, 20.0], [0.04, 0.1], [APT.z1 + 2.0, SITE.z1], 5.2, 0.16, "spread", { sketch: true });
  box("asphalt", [20.2, SITE.x1 - 0.4], [0.03, 0.08], [APT.z1 + 2.0, SITE.z1], 5.22, 0.18, "spread", { sketch: true });
  for (const x of [20.5, 23.0, 25.5]) box("paving", [x - 0.05, x + 0.05], [0.08, 0.09], [APT.z1 + 2.4, SITE.z1 - 0.4], 5.4, 0.1, "spread");
  car("carLight", 21.75, 9.6, 5.7);
  car("carDark", 24.25, 9.9, 5.76);
  for (const x of [15.6, 16.2, 16.8]) {
    tube("frame", x, 0.45, APT.z1 + 2.5, 0.8, 0.02, 0, 0, 5.44, 0.1);
    tube("frame", x, 0.45, APT.z1 + 3.0, 0.8, 0.02, 0, 0, 5.44, 0.1);
    tube("frame", x, 0.85, APT.z1 + 2.75, 0.5, 0.02, Math.PI / 2, 0, 5.46, 0.08);
  }
  box("deck", [12.6, 14.4], [0.42, 0.5], [9.2, 9.7], 5.62, 0.1, "pop", { tone: 0.5 }); // bench
  box("frame", [12.8, 13.0], [0.04, 0.42], [9.2, 9.7], 5.6, 0.1, "grow");
  box("frame", [14.0, 14.2], [0.04, 0.42], [9.2, 9.7], 5.6, 0.1, "grow");

  // Street furniture: two lamp posts on the pavement.
  for (const x of [-7.5, 13.5]) {
    tube("frame", x, 3.2, STREET.kerb - 0.5, 6.4, 0.07, 0, 0, 5.4, 0.16);
    box("frame", [x - 0.12, x + 0.12], [6.25, 6.4], [STREET.kerb - 0.6, STREET.kerb + 0.6], 5.52, 0.08, "spread");
  }

  // Trees along the boundaries of both plots.
  const trees: [number, number, number][] = [
    [-10, -6.4, 1.15], [-9.8, 1.5, 1.0], [-10.2, 8.6, 0.9], [9.2, -6.6, 1.2], [9.4, -1.2, 0.95], [9.3, 8.9, 1.05], [-3.5, -7.6, 0.85],
    [12.3, -5.0, 1.0], [25.6, -5.8, 1.1], [25.8, 1.5, 0.95], [12.4, 10.2, 0.9], [15.4, 10.4, 0.8],
  ];
  trees.forEach(([x, z, s], i) => tree(x, z, s, 5.54 + i * 0.025, (i % 5) / 5));

  markSoftEdges(parts);
  return parts;
}

/**
 * Finds axis-aligned boxes of the same material that touch face to face (a wall cell and the cell
 * beside it, a frame rail and its stile) and flags those sides as soft, so the shader bevel only
 * rounds edges that are real corners in the finished house. A face that neighbours cover entirely
 * is also flagged hidden: drawn, its outer edge would z-fight with the neighbour's front face and
 * show as a dashed line along the seam. Boxes are bucketed by material and boundary plane, so this
 * stays cheap for a few thousand parts.
 */
function markSoftEdges(parts: Part[]) {
  type Side = { p: Part; axis: number; pos: boolean };
  const buckets = new Map<string, Side[]>();
  const lo = (p: Part, a: number) => [p.x - p.w / 2, p.y - p.h / 2, p.z - p.d / 2][a];
  const hi = (p: Part, a: number) => [p.x + p.w / 2, p.y + p.h / 2, p.z + p.d / 2][a];
  for (const p of parts) {
    if (p.shape !== "box" || p.rx !== 0 || p.rz !== 0) continue;
    for (let a = 0; a < 3; a++) {
      for (const pos of [false, true]) {
        const key = `${p.mat}|${a}|${Math.round((pos ? hi(p, a) : lo(p, a)) * 1000)}`;
        let list = buckets.get(key);
        if (!list) buckets.set(key, (list = []));
        list.push({ p, axis: a, pos });
      }
    }
  }
  /** Contact area of two boxes across a plane normal to `axis` (0 when they do not overlap). */
  const contact = (a: Part, b: Part, axis: number) => {
    let area = 1;
    for (let k = 0; k < 3; k++) {
      if (k === axis) continue;
      const o = Math.min(hi(a, k), hi(b, k)) - Math.max(lo(a, k), lo(b, k));
      if (o <= 1e-4) return 0;
      area *= o;
    }
    return area;
  };
  const faceArea = (p: Part, axis: number) => [p.h * p.d, p.w * p.d, p.w * p.h][axis];
  const covered = new Map<Part, { area: number; by: Part[] }[]>();
  const cover = (p: Part, bit: number, area: number, by: Part) => {
    let c = covered.get(p);
    if (!c) covered.set(p, (c = Array.from({ length: 6 }, () => ({ area: 0, by: [] }))));
    c[bit].area += area;
    c[bit].by.push(by);
    p.soft = (p.soft ?? 0) | (1 << bit);
  };
  for (const list of buckets.values()) {
    if (list.length < 2) continue;
    for (const A of list) {
      if (!A.pos) continue;
      for (const B of list) {
        if (B.pos || B.p === A.p) continue;
        const area = contact(A.p, B.p, A.axis);
        if (area <= 0) continue;
        cover(A.p, 2 * A.axis + 1, area, B.p);
        cover(B.p, 2 * A.axis, area, A.p);
      }
    }
  }
  // Neighbours along one face never overlap each other, so summed contact = covered area.
  for (const [p, c] of covered) {
    c.forEach(({ area, by }, bit) => {
      if (area >= faceArea(p, bit >> 1) * 0.999) (p.coveredBy ??= []).push({ bit, by });
    });
  }
}

export const PARTS: readonly Part[] = build();
