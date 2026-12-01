import {
  BoxGeometry,
  BufferGeometry,
  ConeGeometry,
  CylinderGeometry,
  DoubleSide,
  Group,
  IcosahedronGeometry,
  Mesh,
  NoBlending,
  Object3D,
  OctahedronGeometry,
  ShaderMaterial,
  SphereGeometry,
  TorusGeometry,
  Vector3,
  Vector4,
} from 'three';
import { EXTRA_INK, HatId } from './companion-pose';
import { INK_FRAGMENT, PROP_VERTEX } from './companion-shaders';
import { INK } from './pebble-pose';

// Hats for Pebble: small low-poly meshes in code, drawn through Pebble's own two passes in flat
// palette inks, exactly like the props (companion-props.ts). One unit is the height of the body;
// the crown is at y = 1. The hats sit in the body's group, so they turn, tip and squash with it.
//
// Every hat says where the leaf comes out (`leaf`, relative to the crown): through a pompom, the
// tip of a cone, the top of a top hat. The leaf is Pebble's hand, so a held prop moves with it.
//
// This module imports three.js: reach it through pebble-renderer.ts only.

const TAU = Math.PI * 2;
const FRONT_HALF = [-Math.PI / 2, Math.PI] as const; // thetaStart, thetaLength: the +z half
const DEPTH = 0.94; // the body is this much flatter front to back (pebble-geometry.ts)

interface Hat {
  group: Group;
  /** Where the leaf grows from, relative to the crown. */
  leaf: Vector3;
}

export class PebbleHats {
  private readonly hats = new Map<HatId, Hat>();
  private readonly disposables: { dispose(): void }[] = [];

  constructor(
    private readonly body: Object3D,
    private readonly light: Vector3,
  ) {}

  /** Show `hat` (or none) and return where the leaf now grows from, relative to the crown. */
  show(hat: HatId | null | undefined, out: Vector3): Vector3 {
    for (const [id, built] of this.hats) built.group.visible = id === hat;
    if (!hat) return out.set(0, 0, 0);
    const built = this.hats.get(hat) ?? this.build(hat);
    built.group.visible = true;
    return out.copy(built.leaf);
  }

  dispose(): void {
    this.disposables.forEach((item) => item.dispose());
  }

  private build(id: HatId): Hat {
    const hat: Hat = { group: new Group(), leaf: new Vector3() };
    const g = hat.group;

    switch (id) {
      // A red knit dome with a white cuff and a pompom; the leaf pokes out of the pompom.
      case 'beanie': {
        const dome = this.mesh(
          new SphereGeometry(0.335, 18, 9, 0, TAU, 0, Math.PI / 2),
          this.ink(EXTRA_INK.red, EXTRA_INK.redShade, [4, EXTRA_INK.redShade, 0.3]),
        );
        dome.scale.set(1, 0.74, DEPTH);
        dome.position.y = 0.83;
        const cuff = this.mesh(
          new CylinderGeometry(0.345, 0.352, 0.09, 20),
          this.ink(EXTRA_INK.white, EXTRA_INK.paper),
        );
        cuff.scale.z = DEPTH;
        cuff.position.y = 0.855;
        const pompom = this.mesh(
          new IcosahedronGeometry(0.065, 1),
          this.ink(EXTRA_INK.white, EXTRA_INK.paper),
        );
        pompom.position.y = 1.09;
        g.add(dome, cuff, pompom);
        hat.leaf.set(0, 0.13, 0);
        break;
      }

      // A white cap with a green peak to the front (tipped down, so it reads from the front).
      case 'cap': {
        const dome = this.mesh(
          new SphereGeometry(0.33, 18, 9, 0, TAU, 0, Math.PI / 2),
          this.ink(EXTRA_INK.white, EXTRA_INK.paper),
        );
        dome.scale.set(1, 0.64, DEPTH);
        dome.position.y = 0.86;
        const peak = this.mesh(
          new CylinderGeometry(0.25, 0.25, 0.03, 18, 1, false, ...FRONT_HALF),
          this.ink(INK.leaf, INK.leafShadow),
        );
        peak.scale.z = 1.1;
        peak.position.set(0, 0.87, 0.2);
        peak.rotation.x = 0.38;
        const button = this.mesh(
          new SphereGeometry(0.03, 8, 6),
          this.ink(INK.leaf, INK.leafShadow),
        );
        button.position.y = 1.07;
        g.add(dome, peak, button);
        hat.leaf.set(0, 0.09, 0);
        break;
      }

      // A gold band with five points; the leaf grows up through the middle.
      case 'crown': {
        const gold = this.ink(EXTRA_INK.gold, EXTRA_INK.goldShade);
        gold.side = DoubleSide;
        const band = this.mesh(new CylinderGeometry(0.25, 0.225, 0.13, 10, 1, true), gold);
        band.scale.z = DEPTH;
        band.position.y = 0.94;
        g.add(band);
        const point = this.keep(new ConeGeometry(0.05, 0.12, 4));
        for (let i = 0; i < 5; i++) {
          const phi = (i / 5) * TAU;
          const tip = new Mesh(point, gold);
          tip.position.set(0.245 * Math.sin(phi), 1.06, 0.245 * DEPTH * Math.cos(phi));
          g.add(tip);
        }
        const gem = this.mesh(
          new OctahedronGeometry(0.035),
          this.ink(EXTRA_INK.red, EXTRA_INK.redShade),
        );
        gem.position.set(0, 0.945, 0.245 * DEPTH);
        g.add(gem);
        hat.leaf.set(0, 0.02, 0);
        break;
      }

      // A tall night-blue cone on a wide brim, tipped back a little, with gold stars. The leaf
      // sprouts from the tip.
      case 'wizard': {
        const night = this.ink(EXTRA_INK.night, EXTRA_INK.nightShade);
        const brim = this.mesh(new CylinderGeometry(0.42, 0.42, 0.024, 24), night);
        brim.scale.z = DEPTH;
        brim.position.y = 0.9;
        const cone = new Group();
        cone.position.y = 0.9;
        cone.rotation.z = -0.28;
        const body = this.mesh(new ConeGeometry(0.26, 0.42, 16), night);
        body.position.y = 0.21;
        cone.add(body);
        const star = this.keep(new OctahedronGeometry(0.032));
        const gold = this.ink(EXTRA_INK.gold, EXTRA_INK.goldShade);
        for (const [x, y] of [
          [-0.06, 0.12],
          [0.08, 0.2],
          [-0.02, 0.29],
        ]) {
          const s = new Mesh(star, gold);
          // On the front of the cone: its radius at this height, a little proud of the surface.
          s.position.set(x, y, 0.26 * (1 - y / 0.42) * 0.92 + 0.01);
          cone.add(s);
        }
        g.add(brim, cone);
        hat.leaf.set(0.42 * Math.sin(0.28), 0.9 + 0.42 * Math.cos(0.28) - 1, 0);
        break;
      }

      // A night-blue top hat with a red band.
      case 'tophat': {
        const night = this.ink(EXTRA_INK.night, EXTRA_INK.nightShade);
        const brim = this.mesh(new CylinderGeometry(0.33, 0.33, 0.024, 24), night);
        brim.scale.z = DEPTH;
        brim.position.y = 0.93;
        const crown = this.mesh(new CylinderGeometry(0.2, 0.21, 0.28, 18), night);
        crown.position.y = 0.93 + 0.14;
        const band = this.mesh(
          new CylinderGeometry(0.213, 0.215, 0.055, 18),
          this.ink(EXTRA_INK.red, EXTRA_INK.redShade),
        );
        band.position.y = 0.975;
        g.add(brim, crown, band);
        hat.leaf.set(0, 0.21, 0);
        break;
      }

      // A small striped party cone, tipped to one side, with a pompom on the tip.
      case 'party': {
        const cone = new Group();
        cone.position.set(-0.04, 0.96, 0);
        cone.rotation.z = 0.22;
        const body = this.mesh(
          new ConeGeometry(0.15, 0.34, 14),
          this.ink(EXTRA_INK.red, EXTRA_INK.redShade, [3, EXTRA_INK.white, 0.42]),
        );
        body.position.y = 0.17;
        const pompom = this.mesh(
          new IcosahedronGeometry(0.045, 1),
          this.ink(EXTRA_INK.gold, EXTRA_INK.goldShade),
        );
        pompom.position.y = 0.355;
        cone.add(body, pompom);
        g.add(cone);
        hat.leaf.set(-0.04 - 0.37 * Math.sin(0.22), 0.96 + 0.37 * Math.cos(0.22) - 1, 0);
        break;
      }

      // A gold ring floating above the crown, tilted towards the viewer. The leaf stays put.
      case 'halo': {
        const ring = this.mesh(
          new TorusGeometry(0.2, 0.028, 6, 24),
          this.ink(EXTRA_INK.gold, EXTRA_INK.goldShade),
        );
        ring.rotation.x = Math.PI / 2 - 0.35;
        ring.position.y = 1.3;
        g.add(ring);
        break;
      }

      // A graduation cap: skull cap, a square board turned 45 degrees, a gold tassel.
      case 'gradcap': {
        const night = this.ink(EXTRA_INK.night, EXTRA_INK.nightShade);
        const skull = this.mesh(new CylinderGeometry(0.235, 0.27, 0.11, 18), night);
        skull.scale.z = DEPTH;
        skull.position.y = 0.92;
        const board = this.mesh(new BoxGeometry(0.56, 0.026, 0.56), night);
        board.position.y = 0.99;
        board.rotation.y = Math.PI / 4;
        const gold = this.ink(EXTRA_INK.gold, EXTRA_INK.goldShade);
        const button = this.mesh(new CylinderGeometry(0.03, 0.03, 0.02, 8), gold);
        button.position.y = 1.012;
        const cord = this.mesh(new CylinderGeometry(0.01, 0.01, 0.38, 4), gold);
        cord.rotation.z = Math.PI / 2;
        cord.position.set(0.19, 1.008, 0);
        const tassel = this.mesh(new CylinderGeometry(0.018, 0.03, 0.15, 6), gold);
        tassel.position.set(0.38, 0.93, 0);
        g.add(skull, board, button, cord, tassel);
        hat.leaf.set(0, 0.02, 0);
        break;
      }

      // A tall white chef's toque: a band and a puffed top. The leaf comes out of the puff.
      case 'chef': {
        const white = this.ink(EXTRA_INK.white, EXTRA_INK.paper);
        const band = this.mesh(new CylinderGeometry(0.255, 0.27, 0.12, 18), white);
        band.scale.z = DEPTH;
        band.position.y = 0.93;
        const puff = this.mesh(new SphereGeometry(0.3, 16, 10), white);
        puff.scale.set(1, 0.62, DEPTH);
        puff.position.y = 1.1;
        g.add(band, puff);
        hat.leaf.set(0, 0.27, 0);
        break;
      }

      // A viking helmet: a dark iron dome with a gold rim and two ivory horns. The leaf pokes out
      // on top. (Not in the stone's own tones, or it would vanish into the body.)
      case 'viking': {
        const dome = this.mesh(
          new SphereGeometry(0.33, 18, 9, 0, TAU, 0, Math.PI / 2),
          this.ink(EXTRA_INK.night, EXTRA_INK.nightShade),
        );
        dome.scale.set(1, 0.72, DEPTH);
        dome.position.y = 0.84;
        const rim = this.mesh(
          new CylinderGeometry(0.34, 0.345, 0.05, 20),
          this.ink(EXTRA_INK.gold, EXTRA_INK.goldShade),
        );
        rim.scale.z = DEPTH;
        rim.position.y = 0.85;
        const horn = this.keep(new ConeGeometry(0.055, 0.24, 8));
        const ivory = this.ink(EXTRA_INK.paper, EXTRA_INK.bark);
        for (const side of [-1, 1]) {
          const h = new Mesh(horn, ivory);
          h.position.set(side * 0.33, 0.99, 0);
          h.rotation.z = -side * 0.75;
          g.add(h);
        }
        g.add(dome, rim);
        hat.leaf.set(0, 0.09, 0);
        break;
      }

      // Headphones: a band over the crown and green ear cups on either side.
      case 'headphones': {
        const night = this.ink(EXTRA_INK.night, EXTRA_INK.nightShade);
        const band = this.mesh(new TorusGeometry(0.37, 0.028, 6, 24, Math.PI), night);
        band.position.y = 0.7;
        const cup = this.keep(new CylinderGeometry(0.11, 0.11, 0.08, 14));
        const green = this.ink(INK.leaf, INK.leafShadow);
        for (const side of [-1, 1]) {
          const c = new Mesh(cup, green);
          c.rotation.z = Math.PI / 2;
          c.position.set(side * 0.44, 0.68, 0);
          g.add(c);
        }
        g.add(band);
        break;
      }

      // A ring of little flowers around the crown: red, white and gold, with green between.
      case 'flowers': {
        const blossom = this.keep(new IcosahedronGeometry(0.05, 0));
        const leaf = this.keep(new SphereGeometry(0.03, 6, 4));
        const inks = [
          this.ink(EXTRA_INK.red, EXTRA_INK.redShade),
          this.ink(EXTRA_INK.white, EXTRA_INK.paper),
          this.ink(EXTRA_INK.gold, EXTRA_INK.goldShade),
        ];
        const green = this.ink(INK.leaf, INK.leafShadow);
        for (let i = 0; i < 9; i++) {
          const phi = (i / 9) * TAU;
          const f = new Mesh(blossom, inks[i % 3]);
          f.position.set(0.255 * Math.sin(phi), 0.94, 0.255 * DEPTH * Math.cos(phi));
          const l = new Mesh(leaf, green);
          const half = phi + Math.PI / 9;
          l.position.set(0.26 * Math.sin(half), 0.925, 0.26 * DEPTH * Math.cos(half));
          g.add(f, l);
        }
        break;
      }

      // A red bow on the side of the crown.
      case 'bow': {
        const red = this.ink(EXTRA_INK.red, EXTRA_INK.redShade);
        const bow = new Group();
        bow.position.set(-0.2, 0.93, 0.14);
        bow.rotation.set(0.2, 0.3, 0.35);
        const loop = this.keep(new ConeGeometry(0.075, 0.15, 8));
        for (const side of [-1, 1]) {
          const l = new Mesh(loop, red);
          l.rotation.z = side * (Math.PI / 2);
          l.position.x = side * 0.075;
          bow.add(l);
        }
        const knot = this.mesh(new SphereGeometry(0.035, 8, 6), red);
        bow.add(knot);
        g.add(bow);
        break;
      }
    }

    this.body.add(g);
    this.hats.set(id, hat);
    return hat;
  }

  private mesh(geometry: BufferGeometry, material: ShaderMaterial): Mesh {
    return new Mesh(this.keep(geometry), material);
  }

  private keep<T extends BufferGeometry>(geometry: T): T {
    this.disposables.push(geometry);
    return geometry;
  }

  /** Flat ink: `lit` where the surface faces the light, `shade` elsewhere; optional stripes. */
  private ink(
    lit: number,
    shade: number,
    stripes?: readonly [count: number, ink: number, thickness: number],
  ): ShaderMaterial {
    const rule = stripes ? [stripes[0], stripes[1], stripes[2], -1] : [0, 0, 0, -1];
    const material = new ShaderMaterial({
      vertexShader: PROP_VERTEX,
      fragmentShader: INK_FRAGMENT,
      uniforms: {
        uLight: { value: this.light },
        uInk: { value: new Vector3(lit, shade, 0) },
        uFaces: { value: 0 },
        uRule: { value: new Vector4(...rule) },
      },
      blending: NoBlending,
    });
    this.disposables.push(material);
    return material;
  }
}
