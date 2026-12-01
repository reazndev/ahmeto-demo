import {
  BufferGeometry,
  CapsuleGeometry,
  CircleGeometry,
  DataTexture,
  DoubleSide,
  Group,
  Material,
  Mesh,
  NearestFilter,
  NoBlending,
  OrthographicCamera,
  PlaneGeometry,
  Quaternion,
  RedFormat,
  Scene,
  ShaderMaterial,
  UnsignedByteType,
  Vector3,
  WebGLRenderer,
  WebGLRenderTarget,
} from 'three';
import {
  bodyHeightToU,
  bodyNormal,
  bodyPoint,
  createBodyGeometry,
  createLeafGeometry,
} from './pebble-geometry';
import { drawGlasses, drawMarks, drawTears } from './companion-overlay';
import { COMPANION_PALETTE, HeldPose } from './companion-pose';
import { CompanionProps } from './companion-props';
import { PebbleHats } from './pebble-hats';
import { PebbleTrinkets } from './pebble-trinkets';
import { EyeAnchor, PebbleOverlay, drawOverlay, eyeSize } from './pebble-overlay';
import { PebbleFrame, PebblePose } from './pebble-pose';
import {
  BODY_FRAGMENT,
  BODY_VERTEX,
  LEAF_FRAGMENT,
  LEAF_VERTEX,
  POST_FRAGMENT,
  POST_VERTEX,
  SHADOW_FRAGMENT,
} from './pebble-shaders';

// This module pulls in three.js. Import it with a dynamic import() only, so three stays out of the
// initial bundle (see pebble-view.ts).

/** The context attributes the renderer needs. Create the context with these, then pass it in. */
export const PEBBLE_CONTEXT: WebGLContextAttributes = {
  alpha: true,
  antialias: false,
  depth: false,
  premultipliedAlpha: true,
  // The canvas is tiny, so keeping the buffer costs nothing, and it lets anything else on the page
  // (a screenshot, a page transition that samples canvases) read Pebble at any time.
  preserveDrawingBuffer: true,
  powerPreference: 'low-power',
};

// Key light, in view space: from the upper right and the front, as in the reference renders
// (the shadow crescent sits lower left).
const LIGHT = new Vector3(0.5, 0.45, 0.74).normalize();
const CAMERA_PITCH = 0.1; // looking down a little, so the flat base reads as a curve
// The ground shadow: an ellipse a little wider than the base, flattened front to back. It fades
// over this much lift (body heights).
const GROUND_SHADOW_WIDTH = 1.55;
const GROUND_SHADOW_DEPTH = 2.1;
const GROUND_SHADOW_FADE = 0.12;

// How many tone steps the dither reaches across in the shadows. More than one mixes tones that
// are further apart, which gives the bold checkerboard of the reference instead of faint bands.
const DITHER_SPREAD = 2.6;

const STEM_RADIUS = 0.02;
const LEAF_LENGTH = 0.27;
const LEAF_HALF_WIDTH = 0.068;
const EYE_HEIGHT = 0.7;
const EYE_SPREAD = 0.28; // radians either side of the front

const hexToVector = (hex: string) =>
  new Vector3(
    parseInt(hex.slice(1, 3), 16) / 255,
    parseInt(hex.slice(3, 5), 16) / 255,
    parseInt(hex.slice(5, 7), 16) / 255,
  );

/** A capsule from `a` to `b`. Scale its x and z to change the thickness. */
function limb(a: Vector3, b: Vector3, radius: number, material: Material): Mesh {
  const axis = b.clone().sub(a);
  const mesh = new Mesh(new CapsuleGeometry(radius, axis.length(), 3, 8), material);
  mesh.position.copy(a).add(b).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), axis.normalize());
  return mesh;
}

/**
 * Draws Pebble into a canvas whose backing store is one pixel per art-pixel. Scale the canvas up
 * with CSS (`image-rendering: pixelated`) by a whole number of device pixels.
 */
export class PebbleRenderer {
  private readonly renderer: WebGLRenderer;
  private readonly target: WebGLRenderTarget;
  private readonly scene = new Scene();
  private readonly camera = new OrthographicCamera();

  private readonly postScene = new Scene();
  private readonly postCamera = new OrthographicCamera();
  private readonly postMaterial: ShaderMaterial;
  private overlay!: PebbleOverlay;
  private overlayTexture?: DataTexture;

  private readonly root = new Group();
  private readonly leafRoot = new Group();
  private readonly leafSpin = new Group();
  private readonly blade: Mesh;
  private readonly twin: Mesh;
  private readonly stems: Mesh[];
  private readonly shadow: Mesh;
  private readonly bodyMaterial: ShaderMaterial;
  private readonly bladeMaterial: ShaderMaterial;
  private readonly shadowMaterial: ShaderMaterial;

  private readonly eyes: { point: Vector3; normal: Vector3 }[];
  private readonly anchors: EyeAnchor[] = [
    { x: 0, y: 0, visible: false },
    { x: 0, y: 0, visible: false },
  ];
  // The props of the companion states (companion-props.ts). Built on the first pose that holds one.
  private props?: CompanionProps;
  // The visitor card's hats (pebble-hats.ts). Built on the first pose that wears one.
  private hats?: PebbleHats;
  private trinkets?: PebbleTrinkets;
  private readonly crown = bodyPoint(1, 0);
  private readonly leafOffset = new Vector3();
  private readonly lenses: EyeAnchor[] = [
    { x: 0, y: 0, visible: false },
    { x: 0, y: 0, visible: false },
  ];
  private readonly toCamera = new Vector3();
  private readonly scratch = new Vector3();
  private readonly orientation = new Quaternion();

  private frame: PebbleFrame = { grid: 0, bodyPx: 0, baseline: 0 };
  private readonly disposables: { dispose(): void }[] = [];

  constructor(canvas: HTMLCanvasElement | OffscreenCanvas, context: WebGL2RenderingContext) {
    this.renderer = new WebGLRenderer({ canvas, context, ...PEBBLE_CONTEXT });
    this.renderer.setPixelRatio(1);
    this.renderer.setClearColor(0x000000, 0);

    this.target = new WebGLRenderTarget(1, 1, {
      minFilter: NearestFilter,
      magFilter: NearestFilter,
      generateMipmaps: false,
      depthBuffer: true,
    });

    // The shade and material id are data, not colour: no blending, so they land in the target raw.
    const shader = (vertexShader: string, fragmentShader: string, uniforms = {}) => {
      const material = new ShaderMaterial({
        vertexShader,
        fragmentShader,
        uniforms: { uLight: { value: LIGHT }, ...uniforms },
        blending: NoBlending,
      });
      this.disposables.push(material);
      return material;
    };
    const keep = <T extends BufferGeometry>(geometry: T) => {
      this.disposables.push(geometry);
      return geometry;
    };

    // Body.
    this.bodyMaterial = shader(BODY_VERTEX, BODY_FRAGMENT, {
      uGlowPos: { value: new Vector3() },
      uGlow: { value: 0 },
    });
    const body = new Mesh(keep(createBodyGeometry()), this.bodyMaterial);
    this.root.add(body);

    // Leaf: a short trunk on the crown, then a nub to the left and the blade to the right. The
    // nub and the blade turn together around the trunk (the propeller).
    const stemMaterial = shader(LEAF_VERTEX, LEAF_FRAGMENT, {
      uTone: { value: 0 },
      uMidrib: { value: 0 },
    });
    this.bladeMaterial = shader(LEAF_VERTEX, LEAF_FRAGMENT, {
      uTone: { value: 1 },
      uMidrib: { value: 1 },
    });
    stemMaterial.side = DoubleSide;
    this.bladeMaterial.side = DoubleSide;

    const junction = new Vector3(-0.012, 0.06, 0);
    const trunk = limb(new Vector3(0, -0.02, 0), junction, STEM_RADIUS, stemMaterial);
    const nub = limb(new Vector3(), new Vector3(-0.055, 0.03, 0), STEM_RADIUS, stemMaterial);
    this.stems = [trunk, nub];
    this.stems.forEach((stem) => keep(stem.geometry));

    const leafGeometry = keep(createLeafGeometry(LEAF_LENGTH, LEAF_HALF_WIDTH));
    this.blade = new Mesh(leafGeometry, this.bladeMaterial);
    this.twin = new Mesh(leafGeometry, this.bladeMaterial);
    const twinMount = new Group();
    twinMount.rotation.y = Math.PI;
    twinMount.add(this.twin);

    this.leafSpin.position.copy(junction);
    this.leafSpin.add(nub, this.blade, twinMount);
    this.leafRoot.position.copy(this.crown);
    this.leafRoot.add(trunk, this.leafSpin);
    this.root.add(this.leafRoot);

    // Contact shadow, flat on the ground.
    this.shadowMaterial = shader(LEAF_VERTEX, SHADOW_FRAGMENT, { uStrength: { value: 0 } });
    this.shadowMaterial.depthWrite = false;
    this.shadow = new Mesh(keep(new CircleGeometry(0.37, 32)), this.shadowMaterial);
    this.shadow.rotation.x = -Math.PI / 2;
    this.shadow.position.y = 0.001;
    this.shadow.renderOrder = -1;

    this.scene.add(this.shadow, this.root);

    // Where the eyes sit on the body. They are drawn by the overlay, at these points.
    const u = bodyHeightToU(EYE_HEIGHT);
    this.eyes = [-EYE_SPREAD, EYE_SPREAD].map((phi) => ({
      point: bodyPoint(u, phi),
      normal: bodyNormal(u, phi),
    }));

    this.camera.position.set(0, Math.sin(CAMERA_PITCH) * 4, Math.cos(CAMERA_PITCH) * 4);
    this.camera.lookAt(0, 0, 0);
    this.camera.updateMatrixWorld();
    this.toCamera.copy(this.camera.position).normalize();

    // Post-process: palette, dither, overlay.
    this.postMaterial = new ShaderMaterial({
      vertexShader: POST_VERTEX,
      fragmentShader: POST_FRAGMENT,
      uniforms: {
        tScene: { value: this.target.texture },
        tOverlay: { value: null },
        uGrid: { value: 1 },
        uPalette: { value: COMPANION_PALETTE.map(hexToVector) },
        uSpread: { value: DITHER_SPREAD },
      },
      blending: NoBlending,
      depthTest: false,
      depthWrite: false,
    });
    const quad = new Mesh(keep(new PlaneGeometry(2, 2)), this.postMaterial);
    quad.frustumCulled = false;
    this.postScene.add(quad);
    this.disposables.push(this.postMaterial, this.target);
  }

  /**
   * Recolour the stone: seven tones, darkest to highlight (`null` = Pebble's own greys). The
   * visitor card uses it for its stone finishes; everything else keeps the default.
   */
  setBodyTones(tones: readonly string[] | null): void {
    const palette = this.postMaterial.uniforms['uPalette'].value as Vector3[];
    for (let i = 0; i < 7; i++) palette[i].copy(hexToVector(tones?.[i] ?? COMPANION_PALETTE[i]));
  }

  /** Change the canvas size or density. Cheap to call with an unchanged frame. */
  setFrame(frame: PebbleFrame): void {
    const { grid, bodyPx, baseline } = frame;
    if (
      grid === this.frame.grid &&
      bodyPx === this.frame.bodyPx &&
      baseline === this.frame.baseline
    )
      return;
    this.frame = { ...frame };

    this.renderer.setSize(grid, grid, false);
    this.target.setSize(grid, grid);

    // One world unit (the body height) is `bodyPx` art-pixels; the ground line is `baseline` up.
    const half = grid / 2 / bodyPx;
    this.camera.left = -half;
    this.camera.right = half;
    this.camera.bottom = -baseline / bodyPx;
    this.camera.top = (grid - baseline) / bodyPx;
    this.camera.near = 0.1;
    this.camera.far = 10;
    this.camera.updateProjectionMatrix();
    this.camera.updateMatrixWorld();

    this.overlay = new PebbleOverlay(grid);
    this.overlayTexture?.dispose();
    this.overlayTexture = new DataTexture(
      this.overlay.cells,
      grid,
      grid,
      RedFormat,
      UnsignedByteType,
    );
    this.overlayTexture.minFilter = NearestFilter;
    this.overlayTexture.magFilter = NearestFilter;
    this.postMaterial.uniforms['tOverlay'].value = this.overlayTexture;
    this.postMaterial.uniforms['uGrid'].value = grid;

    // Small canvases: keep the stem and the blade at least a pixel or so thick, and drop the
    // midrib, which would otherwise swallow the whole leaf.
    const stem = Math.max(1, 0.6 / bodyPx / STEM_RADIUS);
    this.stems.forEach((mesh) => mesh.scale.set(stem, 1, stem));
    this.bladeMaterial.uniforms['uMidrib'].value = bodyPx >= 70 ? 1 : 0;
    // The bold dither needs room. On small canvases it turns into noise, so it is calmed down.
    this.postMaterial.uniforms['uSpread'].value =
      bodyPx >= 60 ? DITHER_SPREAD : bodyPx >= 30 ? 2 : 1;
  }

  /** Draw one frame. A companion pose also carries `held`: a prop, glasses, where the eyes look. */
  render(pose: PebblePose & { held?: HeldPose }): void {
    const { grid, bodyPx } = this.frame;
    if (!grid) return;

    // Squash and stretch around the base, keeping the volume.
    const width = 1 / Math.sqrt(pose.stretch);
    this.root.position.y = pose.lift;
    this.root.rotation.set(pose.pitch, pose.yaw, pose.roll, 'ZYX');
    this.root.scale.set(width, pose.stretch, width);

    // The leaf does not squash with the body. On coarse canvases it is drawn a little larger.
    const boost = pose.leafScale * Math.min(1.3, Math.max(1, 1 + (40 - bodyPx) / 90));
    this.leafRoot.scale.set(boost / width, boost / pose.stretch, boost / width);
    this.leafSpin.rotation.y = pose.leafSpin;
    const bladeWidth = Math.max(1, 1.3 / bodyPx / boost / LEAF_HALF_WIDTH);
    for (const blade of [this.blade, this.twin]) {
      blade.rotation.set(pose.leafTwist, 0, pose.leafAngle, 'ZYX');
      blade.scale.set(1, bladeWidth, 1);
    }
    this.twin.scale.multiplyScalar(pose.leafTwin);
    this.twin.visible = pose.leafTwin > 0.02;

    // A hat (visitor card only): the leaf then grows out of the top of it.
    const hat = pose.held?.hat;
    if (hat) this.hats ??= new PebbleHats(this.root, LIGHT);
    this.hats?.show(hat, this.leafOffset);
    this.leafRoot.position.copy(this.crown);
    if (hat) this.leafRoot.position.add(this.leafOffset);

    // Ground shadow, always there: wider than the base so it shows around it, and it shrinks
    // and fades as Pebble leaves the ground (bob, hop, jump, the spin's hop).
    const air = Math.min(1, Math.max(0, pose.lift / GROUND_SHADOW_FADE));
    const spread = 1 - 0.35 * air;
    this.shadow.visible = true;
    this.shadow.scale.set(GROUND_SHADOW_WIDTH * spread, GROUND_SHADOW_DEPTH * spread, 1);
    this.shadowMaterial.uniforms['uStrength'].value = 1.15 * (1 - 0.55 * air);

    // Project the eye anchors to art-pixels for the overlay.
    this.root.updateMatrixWorld(true);
    // A trinket (visitor card only), placed once the leaf's matrices are up to date.
    const trinket = pose.held?.trinket;
    if (trinket) this.trinkets ??= new PebbleTrinkets(this.scene, this.blade, LIGHT, LEAF_LENGTH);
    this.trinkets?.show(trinket, pose.lift);
    this.orientation.setFromEuler(this.root.rotation);
    this.eyes.forEach((eye, i) => {
      const anchor = this.anchors[i];
      const p = this.scratch
        .copy(eye.point)
        .applyMatrix4(this.root.matrixWorld)
        .project(this.camera);
      anchor.x = (p.x * 0.5 + 0.5) * grid;
      anchor.y = (1 - (p.y * 0.5 + 0.5)) * grid;
      const facing = this.scratch.copy(eye.normal).applyQuaternion(this.orientation);
      anchor.visible = facing.dot(this.toCamera) > 0.2;
    });

    // The companion's prop, and its pixel details, which go under the eyes.
    const held = pose.held;
    let under: ((overlay: PebbleOverlay) => void) | undefined;
    if (held) {
      this.props ??= new CompanionProps({
        scene: this.scene,
        blade: this.blade,
        camera: this.camera,
        light: LIGHT,
        leafLength: LEAF_LENGTH,
      });
      const marks = this.props.update(pose, held, this.frame);
      this.bodyMaterial.uniforms['uGlow'].value = this.props.glow.strength;
      this.bodyMaterial.uniforms['uGlowPos'].value.copy(this.props.glow.at);
      // The glasses stay where the eyes are; the pupils move inside them.
      const d = eyeSize(bodyPx);
      this.anchors.forEach((anchor, i) => {
        Object.assign(this.lenses[i], anchor);
        anchor.x += Math.round(held.gaze[0] * d);
        anchor.y += Math.round(held.gaze[1] * d);
      });
      under = (overlay) => {
        drawMarks(overlay, bodyPx, marks);
        if (held.glasses) drawGlasses(overlay, bodyPx, this.lenses);
        if (held.tears !== undefined) drawTears(overlay, bodyPx, this.anchors, held.tears);
      };
    } else {
      this.props?.hide();
      this.bodyMaterial.uniforms['uGlow'].value = 0;
    }
    drawOverlay(this.overlay, this.frame, pose, this.anchors, under);
    this.overlayTexture!.needsUpdate = true;

    this.renderer.setRenderTarget(this.target);
    this.renderer.clear();
    this.renderer.render(this.scene, this.camera);
    this.renderer.setRenderTarget(null);
    this.renderer.render(this.postScene, this.postCamera);
  }

  dispose(): void {
    this.disposables.forEach((item) => item.dispose());
    this.props?.dispose();
    this.hats?.dispose();
    this.trinkets?.dispose();
    this.overlayTexture?.dispose();
    this.renderer.dispose();
    // Hand the context back right away: browsers only allow a handful per page.
    this.renderer.forceContextLoss();
  }
}
