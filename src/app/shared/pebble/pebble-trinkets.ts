import {
  BufferGeometry,
  CapsuleGeometry,
  CircleGeometry,
  ConeGeometry,
  CylinderGeometry,
  DoubleSide,
  Group,
  Mesh,
  NoBlending,
  Object3D,
  ShaderMaterial,
  SphereGeometry,
  TorusGeometry,
  Vector3,
  Vector4,
} from 'three';
import { EXTRA_INK, TrinketId } from './companion-pose';
import { INK_FRAGMENT, PROP_VERTEX } from './companion-shaders';
import { INK } from './pebble-pose';

// Trinkets for the visitor card: small things beside Pebble, low-poly and in flat palette inks
// like the props (companion-props.ts). They live in the scene, not in the body, so they stay
// upright; a balloon's string runs from the tip of the leaf. One unit is the body's height.
//
// This module imports three.js: reach it through pebble-renderer.ts only.

const UP = new Vector3(0, 1, 0);
const BALLOON_AT = new Vector3(0.6, 1.3, 0.1);

export class PebbleTrinkets {
  private readonly built = new Map<TrinketId, Group>();
  private readonly disposables: { dispose(): void }[] = [];
  private string?: Mesh;
  private readonly hand = new Vector3();
  private readonly knot = new Vector3();

  constructor(
    private readonly scene: Object3D,
    /** The leaf blade: its tip holds the balloon's string. */
    private readonly blade: Object3D,
    private readonly light: Vector3,
    private readonly leafLength: number,
  ) {}

  /** Show `id` (or none). Call after the body's matrices are up to date. */
  show(id: TrinketId | null | undefined, lift: number): void {
    for (const [key, group] of this.built) group.visible = key === id;
    if (!id) return;
    const group = this.built.get(id) ?? this.build(id);
    group.visible = true;

    if (id === 'balloon' && this.string) {
      // The string: from the tip of the leaf to the knot under the balloon.
      const reach = this.leafLength;
      this.hand.set(reach, 0, 0.35 * reach).applyMatrix4(this.blade.matrixWorld);
      this.knot.copy(BALLOON_AT).setY(BALLOON_AT.y + lift - 0.19);
      const axis = this.knot.clone().sub(this.hand);
      this.string.position.copy(this.hand).add(this.knot).multiplyScalar(0.5);
      this.string.scale.set(1, axis.length(), 1);
      this.string.quaternion.setFromUnitVectors(UP, axis.normalize());
      group.position.y = lift;
      this.string.position.y -= lift; // the string is in scene space, the group is lifted
    }
  }

  dispose(): void {
    this.disposables.forEach((item) => item.dispose());
  }

  private build(id: TrinketId): Group {
    const g = new Group();

    switch (id) {
      // A red balloon floating up and to the right, tied to the leaf.
      case 'balloon': {
        const red = this.ink(EXTRA_INK.red, EXTRA_INK.redShade);
        const ball = this.mesh(new SphereGeometry(0.15, 14, 10), red);
        ball.scale.set(1, 1.18, 1);
        ball.position.copy(BALLOON_AT);
        const knot = this.mesh(new ConeGeometry(0.03, 0.05, 6), red);
        knot.position.copy(BALLOON_AT).setY(BALLOON_AT.y - 0.18);
        // A unit-long thread along y, stretched between the leaf and the knot every frame.
        this.string = this.mesh(
          new CylinderGeometry(0.008, 0.008, 1, 4),
          this.ink(INK.highlight, INK.mid),
        );
        g.add(ball, knot, this.string);
        break;
      }

      // A rubber duck on the ground at the right, looking at Pebble.
      case 'duck': {
        const gold = this.ink(EXTRA_INK.gold, EXTRA_INK.goldShade);
        const body = this.mesh(new SphereGeometry(0.13, 12, 9), gold);
        body.scale.set(1.25, 0.78, 1);
        body.position.set(0, 0.1, 0);
        const tail = this.mesh(new ConeGeometry(0.05, 0.09, 6), gold);
        tail.position.set(0.15, 0.17, 0);
        tail.rotation.z = -0.7;
        const head = this.mesh(new SphereGeometry(0.085, 12, 9), gold);
        head.position.set(-0.07, 0.26, 0);
        const beak = this.mesh(
          new ConeGeometry(0.035, 0.08, 6),
          this.ink(EXTRA_INK.red, EXTRA_INK.redShade),
        );
        beak.rotation.z = Math.PI / 2;
        beak.position.set(-0.17, 0.25, 0.01);
        const eye = this.mesh(new SphereGeometry(0.014, 6, 4), this.ink(INK.eye, INK.eye));
        eye.position.set(-0.11, 0.29, 0.07);
        g.add(body, tail, head, beak, eye);
        g.position.set(0.6, 0, 0.3);
        break;
      }

      // A white mug of coffee on the ground at the right.
      case 'mug': {
        const white = this.ink(EXTRA_INK.white, EXTRA_INK.paper);
        white.side = DoubleSide;
        const cup = this.mesh(new CylinderGeometry(0.1, 0.09, 0.2, 14, 1, true), white);
        cup.position.y = 0.1;
        const base = this.mesh(new CircleGeometry(0.09, 14), white);
        base.rotation.x = -Math.PI / 2;
        base.position.y = 0.002;
        const coffee = this.mesh(
          new CircleGeometry(0.092, 14),
          this.ink(EXTRA_INK.barkShade, EXTRA_INK.barkShade),
        );
        coffee.rotation.x = -Math.PI / 2;
        coffee.position.y = 0.18;
        const handle = this.mesh(new TorusGeometry(0.055, 0.015, 5, 10, Math.PI), white);
        handle.rotation.z = -Math.PI / 2;
        handle.position.set(0.1, 0.1, 0);
        const band = this.mesh(
          new CylinderGeometry(0.101, 0.098, 0.04, 14, 1, true),
          this.ink(INK.leaf, INK.leafShadow),
        );
        band.position.y = 0.08;
        g.add(cup, base, coffee, handle, band);
        g.position.set(0.58, 0, 0.32);
        g.rotation.y = -0.5;
        g.scale.setScalar(1.35);
        break;
      }

      // A small cactus in a clay pot on the ground at the left.
      case 'cactus': {
        const pot = this.mesh(
          new CylinderGeometry(0.11, 0.085, 0.13, 12),
          this.ink(EXTRA_INK.bark, EXTRA_INK.barkShade),
        );
        pot.position.y = 0.065;
        const soil = this.mesh(
          new CircleGeometry(0.1, 12),
          this.ink(EXTRA_INK.barkShade, EXTRA_INK.barkShade),
        );
        soil.rotation.x = -Math.PI / 2;
        soil.position.y = 0.131;
        const green = this.ink(INK.leaf, INK.leafShadow);
        const stem = this.mesh(new CapsuleGeometry(0.06, 0.18, 4, 10), green);
        stem.position.y = 0.26;
        const arm = this.mesh(new CapsuleGeometry(0.035, 0.07, 4, 8), green);
        arm.position.set(0.075, 0.28, 0);
        const flower = this.mesh(
          new SphereGeometry(0.03, 8, 6),
          this.ink(EXTRA_INK.red, EXTRA_INK.redShade),
        );
        flower.position.y = 0.42;
        g.add(pot, soil, stem, arm, flower);
        g.position.set(-0.6, 0, 0.28);
        break;
      }
    }

    this.scene.add(g);
    this.built.set(id, g);
    return g;
  }

  private mesh(geometry: BufferGeometry, material: ShaderMaterial): Mesh {
    this.disposables.push(geometry);
    return new Mesh(geometry, material);
  }

  private ink(lit: number, shade: number): ShaderMaterial {
    const material = new ShaderMaterial({
      vertexShader: PROP_VERTEX,
      fragmentShader: INK_FRAGMENT,
      uniforms: {
        uLight: { value: this.light },
        uInk: { value: new Vector3(lit, shade, 0) },
        uFaces: { value: 0 },
        uRule: { value: new Vector4(0, 0, 0, -1) },
      },
      blending: NoBlending,
    });
    this.disposables.push(material);
    return material;
  }
}
