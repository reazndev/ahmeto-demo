import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  Camera,
  CircleGeometry,
  CylinderGeometry,
  DoubleSide,
  Group,
  IcosahedronGeometry,
  Mesh,
  NoBlending,
  Object3D,
  PlaneGeometry,
  ShaderMaterial,
  TorusGeometry,
  Vector2,
  Vector3,
  Vector4,
} from 'three';
import { Mark, MarkKind } from './companion-overlay';
import {
  EXTRA_INK,
  HeldPose,
  JUGGLE_BEAT,
  PAGE_EVERY,
  PAGE_TURN,
  STREAK_DAYS,
  STREAK_WEEKS,
  WAVE_LENGTH,
  streakAt,
} from './companion-pose';
import { INK_FRAGMENT, PROP_VERTEX, TONE_FRAGMENT } from './companion-shaders';
import { INK, PebbleFrame, PebblePose } from './pebble-pose';

// The props of the section states: small low-poly meshes built in code, drawn through Pebble's
// own two passes. One unit is the height of the body, as everywhere else.
//
// Pebble has no arms. A prop is either held by the leaf (it follows the tip of the blade: the
// flag, the sign) or it floats beside the body (laptop, cubes, book, watering can). The props
// live in the scene, not in the body, so they keep facing the viewer when the body turns.
//
// This module imports three.js: reach it through pebble-renderer.ts only.

/** What the props need from the renderer. */
export interface PropStage {
  scene: Object3D;
  /** The leaf blade. Its tip is the "hand". */
  blade: Object3D;
  camera: Camera;
  light: Vector3;
  leafLength: number;
}

interface InkOptions {
  /** Palette index of the side that faces the light, and of the side that does not. */
  lit?: number;
  shade?: number;
  /** Palette indices per face of a box instead: front and back, top and bottom, sides. */
  faces?: readonly [number, number, number];
  /** Ruled lines: how many, their ink, their thickness (0 to 1), which face (-1 = any). */
  rule?: readonly [number, number, number, number];
  both?: boolean;
}

const TAU = Math.PI * 2;
const ease = (k: number) => k * k * (3 - 2 * k);
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

// Where the floating props sit, and the arc of the cubes.
// Typing: floating at the right. Low: in front of Pebble, the screen turned to its face.
const LAPTOP_AT = new Vector3(0.62, 0.8, 0);
const LAPTOP_LOW = new Vector3(0.34, 0.06, 0.56);
const LAPTOP_TURN = { typing: [0.25, -0.9], low: [0, -2.35] } as const;
/** Where the screen light aims on the face, in body heights above the ground and towards the viewer. */
const FACE = new Vector3(0, 0.56, 0.85);
const BOOK_AT = new Vector3(0.1, 0.3, 0.68);
const CAN_AT = new Vector3(-0.52, 1.0, 0.25);
const BONSAI_AT = new Vector3(-0.83, 0, 0.25);
// The cubes go over an arc, from its left end to its right end, and come back low, past the leaf.
const JUGGLE = { y: 1.44, z: 0.3, rx: 0.44, ry: 0.2, from: 3.578, to: -0.436, back: 0.2 };
const CUBE = 0.21;
const CUBE_TURN = 0.5;
const SIGN = 0.34;
const FLAG = 0.24;
const GLYPHS: readonly MarkKind[] = ['braces', 'prompt', 'hash'];
// The contribution chart: the newest square of the top row sits at CHART_AT, the older weeks to
// its left. A little behind the body's middle, so the tip of the leaf lands on the squares.
const CHART_AT = new Vector3(-0.47, 1.17, -0.2);
const TILE = 0.12;
const TILE_PITCH = 0.155;
const WEEKS = STREAK_WEEKS.length;
/** Palette indices of a square by level: front, top, sides. GitHub's empty grey, then four greens. */
const TILE_INKS: readonly (readonly [number, number, number])[] = [
  [INK.shadow, INK.midShadow, 1],
  [EXTRA_INK.moss, INK.leafShadow, INK.darkest],
  [INK.leafShadow, INK.leaf, EXTRA_INK.moss],
  [INK.leaf, EXTRA_INK.mint, INK.leafShadow],
  [EXTRA_INK.mint, EXTRA_INK.mint, INK.leaf],
];

export class CompanionProps {
  /** A small light a prop gives off this frame (the laptop screen), in world space. */
  readonly glow = { at: new Vector3(), strength: 0 };
  private readonly screenAt = new Object3D();
  private readonly marks: Mark[] = [];
  private readonly disposables: { dispose(): void }[] = [];
  private readonly light: Vector3;

  private readonly flag = new Group();
  private readonly stick: Mesh;
  private readonly cloth: Mesh;
  private readonly clothRest: Float32Array;
  private readonly crossAt = new Object3D();

  private readonly laptop = new Group();
  private readonly screen: ShaderMaterial;

  private readonly cubes: { mesh: Mesh; face: Object3D }[] = [];

  private readonly sign = new Group();
  private readonly signAt = new Object3D();

  private readonly book = new Group();
  private readonly pages: ShaderMaterial;
  private readonly turning = new Group();

  private readonly can = new Group();
  private readonly spoutAt = new Object3D();
  private readonly thin: Mesh[] = [];
  private readonly bonsai = new Group();

  private readonly chart = new Group();
  /** WEEKS + 1 columns of STREAK_DAYS squares: the extra week comes in while the others move along. */
  private readonly tiles: Mesh[] = [];
  private readonly tileInks: ShaderMaterial[];

  private readonly tuck = new Vector3();
  private readonly anchor = new Vector3();
  private readonly scratch2 = new Vector3();
  private readonly scratch = new Vector3();

  constructor(private readonly stage: PropStage) {
    this.light = stage.light;

    // --- Flag: a stick in the leaf, a square of red cloth, the cross stamped on top. ---
    this.stick = new Mesh(this.keep(new CylinderGeometry(0.013, 0.013, 0.46, 6)), this.ink({ lit: INK.leafShadow }));
    this.stick.position.y = 0.1;
    this.cloth = new Mesh(
      this.keep(new PlaneGeometry(FLAG, FLAG, 8, 1)),
      this.ink({ lit: EXTRA_INK.red, both: true }),
    );
    this.cloth.position.set(0.013 + FLAG / 2, 0.33 - FLAG / 2, 0);
    this.clothRest = Float32Array.from(this.cloth.geometry.getAttribute('position').array);
    this.crossAt.position.z = 0.01;
    this.cloth.add(this.crossAt);
    this.flag.add(this.stick, this.cloth);

    // --- Laptop: a base with rows of keys, a dark lid, a dim green screen with lines of code. ---
    const base = new Mesh(
      this.keep(new BoxGeometry(0.46, 0.034, 0.31)),
      this.ink({ faces: [INK.midShadow, INK.light, INK.shadow], rule: [5, INK.midShadow, 0.4, 1] }),
    );
    const lid = new Group();
    lid.position.set(0, 0.017, -0.155);
    lid.rotation.x = -0.3;
    const shell = new Mesh(this.keep(new BoxGeometry(0.46, 0.31, 0.02)), this.ink({ faces: [1, INK.shadow, INK.shadow] }));
    shell.position.y = 0.155;
    // The screen: the bright green with lines of code in the darker one. It lights Pebble's face
    // green (`glow`); the eyes are drawn on top and stay dark.
    this.screen = this.ink({ lit: INK.leaf, rule: [5, INK.leafShadow, 0.45, -1] });
    const screen = new Mesh(this.keep(new PlaneGeometry(0.4, 0.25)), this.screen);
    screen.position.set(0, 0.155, 0.0105);
    // Where the light comes from: just in front of the middle of the screen.
    this.screenAt.position.set(0, 0.15, 0.12);
    lid.add(shell, screen, this.screenAt);
    this.laptop.add(base, lid);

    // --- Cubes: green in front, lit from the top, a glyph stamped on the front face. ---
    const cubeGeometry = this.keep(new BoxGeometry(CUBE, CUBE, CUBE));
    const cubeMaterial = this.ink({ faces: [INK.leaf, INK.highlight, INK.leafShadow] });
    for (let i = 0; i < 3; i++) {
      const mesh = new Mesh(cubeGeometry, cubeMaterial);
      const face = new Object3D();
      face.position.z = CUBE / 2 + 0.002;
      mesh.add(face);
      this.cubes.push({ mesh, face });
    }

    // --- Sign: a white board that hangs from the tip of the leaf. ---
    const board = new Mesh(
      this.keep(new BoxGeometry(SIGN, SIGN, 0.03)),
      this.ink({ faces: [EXTRA_INK.white, INK.light, INK.midShadow] }),
    );
    board.position.set(0.09, -SIGN / 2, 0);
    this.signAt.position.set(0.09, -SIGN / 2, 0.02);
    this.sign.add(board, this.signAt);

    // --- Book: open, held up with the pages towards Pebble, so the viewer sees its back. ---
    // Each half (cover + block of pages) is tilted up from the spine, so from behind the covers
    // form a shallow V: the half towards the light in bark, the other in shadow, a darker spine
    // ridge between them, and the thick page blocks showing along the top edge.
    const coverHalf = this.keep(new BoxGeometry(0.42, 0.03, 0.42));
    const block = this.keep(new BoxGeometry(0.38, 0.07, 0.38));
    this.pages = this.ink({
      faces: [EXTRA_INK.paper, EXTRA_INK.paper, EXTRA_INK.paper],
      rule: [6, EXTRA_INK.bark, 0.34, 1],
    });
    const edges = this.ink({ faces: [EXTRA_INK.paper, EXTRA_INK.paper, EXTRA_INK.paper] });
    for (const side of [-1, 1]) {
      const half = new Group();
      half.rotation.z = side * 0.32;
      const cover = new Mesh(
        coverHalf,
        this.ink({ lit: side > 0 ? EXTRA_INK.bark : EXTRA_INK.barkShade, shade: EXTRA_INK.barkShade }),
      );
      cover.position.set(side * 0.215, -0.03, 0);
      const page = new Mesh(block, [edges, edges, this.pages, edges, edges, edges]);
      page.position.set(side * 0.2, 0.022, 0);
      half.add(cover, page);
      this.book.add(half);
    }
    const spine = new Mesh(
      this.keep(new CylinderGeometry(0.03, 0.03, 0.42, 8)),
      this.ink({ lit: EXTRA_INK.barkShade, shade: EXTRA_INK.barkShade }),
    );
    spine.rotation.x = Math.PI / 2;
    spine.position.y = -0.04;
    this.book.add(spine);
    const sheet = this.keep(new PlaneGeometry(0.35, 0.35));
    sheet.rotateX(-Math.PI / 2);
    sheet.translate(0.175, 0, 0);
    this.turning.add(new Mesh(sheet, this.ink({ lit: EXTRA_INK.paper, both: true })));
    this.turning.position.y = 0.06;
    this.book.add(this.turning);
    // Held up with the pages towards Pebble and turned a little, so the viewer sees the back of
    // the book in perspective: the V of the covers, the spine, the page edges on top.
    this.book.rotation.set(-1.15, 0.35, 0.06);

    // --- Watering can: body, spout with a rose, handle. The body's own greys, dithered. ---
    const metal = this.tone(1.0, 4.6);
    const dark = this.tone(0.4, 3.4);
    const body = new Mesh(this.keep(new CylinderGeometry(0.092, 0.104, 0.17, 10)), metal);
    const mouth = new Mesh(this.keep(new CircleGeometry(0.076, 10)), this.ink({ lit: INK.darkest, both: true }));
    mouth.rotation.x = -Math.PI / 2;
    mouth.position.y = 0.086;
    const spout = new Mesh(this.keep(new CylinderGeometry(0.016, 0.03, 0.24, 6)), metal);
    spout.position.set(-0.17, 0.03, 0);
    spout.rotation.z = 1.0;
    const rose = new Mesh(this.keep(new CylinderGeometry(0.04, 0.02, 0.035, 8)), dark);
    rose.position.set(-0.275, 0.097, 0);
    rose.rotation.z = 1.0;
    this.spoutAt.position.set(-0.3, 0.1, 0);
    const handle = new Mesh(this.keep(new TorusGeometry(0.07, 0.015, 5, 10, Math.PI)), dark);
    handle.position.set(0.085, 0, 0);
    handle.rotation.z = -Math.PI / 2;
    this.thin.push(spout, handle);
    this.can.add(body, mouth, spout, rose, handle, this.spoutAt);

    // --- Bonsai (lab demo only): a clay pot, a crooked trunk, three clumps of leaves. ---
    const pot = new Mesh(
      this.keep(new BoxGeometry(0.26, 0.07, 0.16)),
      this.ink({ faces: [INK.midShadow, INK.mid, INK.shadow] }),
    );
    pot.position.y = 0.035;
    const bark = this.ink({ lit: EXTRA_INK.bark });
    const trunk = new Mesh(this.keep(new BoxGeometry(0.045, 0.15, 0.04)), bark);
    trunk.position.set(0.012, 0.135, 0);
    trunk.rotation.z = -0.3;
    const branch = new Mesh(this.keep(new BoxGeometry(0.035, 0.13, 0.035)), bark);
    branch.position.set(0.005, 0.24, 0);
    branch.rotation.z = 0.5;
    this.bonsai.add(pot, trunk, branch);
    const clump = this.keep(new IcosahedronGeometry(0.085, 0));
    const leaves = this.ink({ lit: INK.leaf, shade: INK.leafShadow });
    for (const [x, y, z, size] of [
      [-0.06, 0.335, 0, 1.05],
      [0.075, 0.3, 0.03, 0.85],
      [0.015, 0.41, 0, 0.85],
    ]) {
      const mesh = new Mesh(clump, leaves);
      mesh.position.set(x, y, z);
      mesh.scale.set(size, size * 0.72, size);
      this.bonsai.add(mesh);
    }
    this.bonsai.position.copy(BONSAI_AT);

    // --- Chart: GitHub's contribution squares as little blocks, turned a little towards Pebble. ---
    const tile = this.keep(new BoxGeometry(TILE, TILE, 0.06));
    this.tileInks = TILE_INKS.map((faces) => this.ink({ faces }));
    for (let i = 0; i < (WEEKS + 1) * STREAK_DAYS; i++) {
      const mesh = new Mesh(tile, this.tileInks[0]);
      this.tiles.push(mesh);
      this.chart.add(mesh);
    }
    this.chart.rotation.set(0.25, 0.4, 0);

    stage.scene.add(this.flag, this.laptop, this.sign, this.book, this.can, this.bonsai, this.chart);
    for (const cube of this.cubes) stage.scene.add(cube.mesh);
    this.hide();
  }

  /**
   * Pose the props for one frame. Call it after the body's matrices are up to date. Returns the
   * pixel details to stamp into the overlay.
   */
  update(pose: PebblePose, held: HeldPose, frame: PebbleFrame): readonly Mark[] {
    const { bodyPx } = frame;
    const t = held.clip;
    this.marks.length = 0;
    this.glow.strength = 0;
    this.hide();

    // The hand: the tip of the blade, in world space.
    const reach = this.stage.leafLength;
    const hand = this.scratch.set(reach, 0, 0.35 * reach).applyMatrix4(this.stage.blade.matrixWorld);
    if (held.wave >= 0) this.mark('wave', hand, bodyPx, held.wave * WAVE_LENGTH, frame);

    const prop = held.prop;
    if (!prop || held.scale <= 0.01) return this.marks;

    this.tuck.set(0, 0.55 + pose.lift, -0.5);
    const bob = 0.012 * Math.sin((t / 2.6) * TAU);
    // The details appear once the prop is nearly out, so nothing is stamped onto thin air.
    const out = held.scale > 0.7 && held.reach > 0.7;
    const thin = (radius: number) => Math.max(1, 0.55 / (bodyPx * radius));

    switch (prop) {
      case 'flag': {
        this.place(this.flag, this.anchor.copy(hand).setZ(hand.z + 0.03), held, 0);
        this.flag.rotation.z = -0.05 + 0.05 * Math.sin((t / 2.2) * TAU - 0.6);
        this.stick.scale.set(thin(0.013), 1, thin(0.013));
        this.ripple(t);
        if (out) this.mark('cross', this.crossAt, FLAG * bodyPx * held.scale, t, frame);
        break;
      }

      case 'laptop': {
        const low = ease(clamp01(held.low));
        this.anchor.lerpVectors(LAPTOP_AT, LAPTOP_LOW, low);
        this.anchor.y += bob * 0.5 * (1 - low);
        const [x0, y0] = LAPTOP_TURN.typing;
        const [x1, y1] = LAPTOP_TURN.low;
        this.laptop.rotation.set(x0 + (x1 - x0) * low, y0 + (y1 - y0) * low, 0);
        this.place(this.laptop, this.anchor, held, low > 0.01 ? 0 : bodyPx);
        this.screen.uniforms['uRule'].value.x = Math.min(5, Math.max(2, Math.round((0.25 * bodyPx) / 3.4)));
        // Held low, the screen lights the face; floating at the side it lights nothing.
        // The light aims between the screen and the face, so the glow sits on the face.
        this.screenAt.getWorldPosition(this.glow.at);
        this.glow.at.lerp(this.scratch2.copy(FACE).setY(FACE.y + pose.lift), 0.65);
        const flicker = 0.9 + 0.1 * Math.abs(Math.sin(t * Math.PI * 7));
        this.glow.strength =
          0.95 * flicker * low * clamp01((held.scale - 0.3) / 0.7) * clamp01(held.reach);
        break;
      }

      case 'cubes': {
        this.cubes.forEach((cube, i) => {
          // One cube passes the leaf every beat, at the start of the beat; the other two are up
          // on the arc, a third of the way apart.
          const s = (((t / (3 * JUGGLE_BEAT) + i / 3 + 1 - JUGGLE.back / 2) % 1) + 1) % 1;
          const endX = JUGGLE.rx * Math.cos(JUGGLE.to);
          const endY = JUGGLE.y + JUGGLE.ry * Math.sin(JUGGLE.to);
          if (s < 1 - JUGGLE.back) {
            const angle = JUGGLE.from + (JUGGLE.to - JUGGLE.from) * (s / (1 - JUGGLE.back));
            this.anchor.set(JUGGLE.rx * Math.cos(angle), JUGGLE.y + JUGGLE.ry * Math.sin(angle), JUGGLE.z);
          } else {
            const p = (s - (1 - JUGGLE.back)) / JUGGLE.back;
            this.anchor.set(endX * (1 - 2 * ease(p)), endY - 0.05 * Math.sin(Math.PI * p), JUGGLE.z);
          }
          this.place(cube.mesh, this.anchor, held, 0);
          cube.mesh.rotation.set(0.45, CUBE_TURN, 0.12 * Math.sin(s * TAU * 2 + i));
          const face = CUBE * Math.cos(CUBE_TURN) * bodyPx * held.scale;
          if (out) this.mark(GLYPHS[i], cube.face, face, t, frame);
        });
        break;
      }

      case 'sign': {
        this.anchor.copy(hand).setZ(Math.max(hand.z, 0.4));
        this.anchor.y += 0.01;
        this.place(this.sign, this.anchor, held, 0);
        // It swings a little from the point it hangs on.
        this.sign.rotation.z = 0.05 * Math.sin((t / 2.6) * TAU - 0.8);
        if (out) this.mark('merge', this.signAt, SIGN * bodyPx * held.scale, t, frame);
        break;
      }

      case 'book': {
        this.place(this.book, this.anchor.copy(BOOK_AT).setY(BOOK_AT.y + bob), held, bodyPx);
        // As many lines of text as the pages have room for: about three art-pixels a line.
        this.pages.uniforms['uRule'].value.x = Math.min(7, Math.max(2, Math.round((0.29 * bodyPx) / 3.6)));
        const turn = clamp01((((t % PAGE_EVERY) + PAGE_EVERY) % PAGE_EVERY) / PAGE_TURN);
        this.turning.visible = turn > 0 && turn < 1;
        this.turning.rotation.z = 0.32 + (Math.PI - 0.64) * ease(turn);
        break;
      }

      case 'can': {
        this.place(this.can, this.anchor.copy(CAN_AT).setY(CAN_AT.y + bob), held, bodyPx);
        this.can.rotation.z = 0.42 + 0.08 * Math.sin((t / 2.8) * TAU);
        for (const part of this.thin) part.scale.set(thin(0.022), 1, thin(0.022));
        this.bonsai.visible = held.bonsai;
        this.bonsai.scale.setScalar(Math.max(held.scale, 1e-4));
        if (out) {
          const floor = held.bonsai ? 0.44 : 0.03;
          const spout = this.spoutAt.getWorldPosition(this.anchor);
          this.mark('drops', spout, Math.max(0, spout.y - floor) * bodyPx, t, frame);
        }
        break;
      }

      case 'chart': {
        this.place(this.chart, this.anchor.copy(CHART_AT).setY(CHART_AT.y + bob * 0.5), held, 0);
        this.poseChart(t, held.streak ?? -1);
        break;
      }
    }

    return this.marks;
  }

  hide(): void {
    this.flag.visible = false;
    this.laptop.visible = false;
    this.sign.visible = false;
    this.book.visible = false;
    this.can.visible = false;
    this.bonsai.visible = false;
    this.chart.visible = false;
    for (const cube of this.cubes) cube.mesh.visible = false;
  }

  dispose(): void {
    this.disposables.forEach((item) => item.dispose());
  }

  /** Put a prop between the spot behind the body and its anchor, at the size the pose asks for. */
  private place(object: Object3D, anchor: Vector3, held: HeldPose, snap: number): void {
    object.position.lerpVectors(this.tuck, anchor, ease(clamp01(held.reach)));
    // A floating prop rests on whole art-pixels, so its ruled lines do not shimmer as it bobs.
    if (snap && held.reach >= 1) {
      object.position.x = Math.round(object.position.x * snap) / snap;
      object.position.y = Math.round(object.position.y * snap) / snap;
    }
    object.scale.setScalar(Math.max(held.scale, 1e-4));
    object.visible = true;
    object.updateMatrixWorld(true);
  }

  /** Queue a pixel detail at a point of the scene. */
  private mark(kind: MarkKind, at: Object3D | Vector3, px: number, t: number, frame: PebbleFrame): void {
    const point = at instanceof Vector3 ? this.anchor.copy(at) : at.getWorldPosition(this.anchor);
    point.project(this.stage.camera);
    this.marks.push({
      kind,
      x: (point.x * 0.5 + 0.5) * frame.grid,
      y: (1 - (point.y * 0.5 + 0.5)) * frame.grid,
      px,
      t,
    });
  }

  /**
   * The squares of the chart, `t` seconds into its loop. `streak` is the poke's light running
   * along it (0 to 1), or negative.
   */
  private poseChart(t: number, streak: number): void {
    const s = streakAt(t);
    const slide = s.shift >= 0 ? ease(s.shift) : 0;
    this.tiles.forEach((mesh, i) => {
      // Column 0 is the oldest week, WEEKS - 1 the one being filled, WEEKS the next one.
      const column = Math.floor(i / STREAK_DAYS);
      const day = i % STREAK_DAYS;
      const week = STREAK_WEEKS[(s.week - (WEEKS - 1) + column + WEEKS) % WEEKS];
      let level =
        column < WEEKS - 1
          ? week[day]
          : column === WEEKS
            ? 0
            : day < s.day
              ? week[day]
              : day === s.day
                ? s.level
                : 0;
      // While the weeks move along, the oldest shrinks away and the next one grows in.
      let size = column === 0 ? 1 - slide : column === WEEKS ? slide : 1;
      let lift = 0;
      // The square the leaf just hit dips in and comes back a size up.
      if (column === WEEKS - 1 && day === s.day && s.hit >= 0) {
        const k = Math.min(1, s.hit / 0.28);
        lift = -0.035 * Math.sin(Math.PI * k);
        size *= 1 + 0.2 * Math.sin(Math.PI * k);
      }
      // The poke: a light runs from the oldest week to the newest, lifting each square.
      if (streak >= 0 && column < WEEKS) {
        const peak = 0.12 + (column / (WEEKS - 1)) * 0.76;
        const f = Math.max(0, 1 - Math.abs(streak - peak) / 0.2);
        if (f > 0.3) level = 4;
        lift += 0.05 * f;
        size *= 1 + 0.12 * f;
      }
      mesh.visible = size > 0.02;
      mesh.position.set((column - (WEEKS - 1) - slide) * TILE_PITCH, -day * TILE_PITCH + lift * 0.4, lift);
      mesh.scale.setScalar(Math.max(size, 1e-4));
      mesh.material = this.tileInks[level];
    });
    this.chart.updateMatrixWorld(true);
  }

  /** The cloth of the flag: a wave that runs away from the stick. */
  private ripple(t: number): void {
    const position = this.cloth.geometry.getAttribute('position') as BufferAttribute;
    for (let i = 0; i < position.count; i++) {
      const x = this.clothRest[i * 3];
      const free = x / FLAG + 0.5; // 0 at the stick, 1 at the free edge
      const wave = Math.sin(free * 5 - t * 6.5);
      position.setY(i, this.clothRest[i * 3 + 1] + 0.016 * free * wave);
      position.setZ(i, 0.03 * free * wave);
    }
    position.needsUpdate = true;
    this.cloth.scale.x = 0.95 + 0.04 * Math.sin(t * 6.5 + 1);
    this.cloth.position.x = 0.013 + (FLAG / 2) * this.cloth.scale.x;
    this.cloth.updateMatrixWorld(true);
  }

  private keep<T extends BufferGeometry>(geometry: T): T {
    this.disposables.push(geometry);
    return geometry;
  }

  private ink(options: InkOptions): ShaderMaterial {
    const lit = options.lit ?? 0;
    const [a, b, c] = options.faces ?? [lit, options.shade ?? lit, 0];
    const material = new ShaderMaterial({
      vertexShader: PROP_VERTEX,
      fragmentShader: INK_FRAGMENT,
      uniforms: {
        uLight: { value: this.light },
        uInk: { value: new Vector3(a, b, c) },
        uFaces: { value: options.faces ? 1 : 0 },
        uRule: { value: new Vector4(...(options.rule ?? [0, 0, 0, -1])) },
      },
      blending: NoBlending,
    });
    if (options.both) material.side = DoubleSide;
    this.disposables.push(material);
    return material;
  }

  private tone(darkest: number, lightest: number): ShaderMaterial {
    const material = new ShaderMaterial({
      vertexShader: PROP_VERTEX,
      fragmentShader: TONE_FRAGMENT,
      uniforms: { uLight: { value: this.light }, uRange: { value: new Vector2(darkest, lightest) } },
      blending: NoBlending,
    });
    this.disposables.push(material);
    return material;
  }
}
