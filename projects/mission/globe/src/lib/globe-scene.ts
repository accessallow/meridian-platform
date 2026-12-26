import {
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  Group,
  LineBasicMaterial,
  LineLoop,
  Mesh,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  SRGBColorSpace,
  Vector3 as ThreeVector,
  WebGLRenderer,
} from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { Line2 } from 'three/addons/lines/Line2.js';
import { LineGeometry } from 'three/addons/lines/LineGeometry.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import { GroundStation, Satellite } from '@mc/model';
import {
  coverageAngle,
  earthRotation,
  orbitOf,
  OrbitState,
  subsolarPoint,
  Vector3,
} from '@mc/orbit';
import { COVERAGE_ELEVATION } from './globe-marks';
import {
  directionOf,
  hiddenByEarth,
  nearestTarget,
  ScreenPoint,
  toGlobe,
  turnBetween,
  visibleStep,
} from './globe-math';
import { paintBaseMap } from './map-painter';
import { MapPalette } from './palette';

const MINUTE = 60_000;
const ORBIT_POINTS = 180;
const TEXTURE_WIDTH = 4096;
const DISTANCE = { min: 1.4, start: 3.4, max: 8 };
const TURN_MS = 600;
/** How far the glow reaches, in radii of the Earth. */
const AIR = 1.5;
/** The coverage of nothing: no direction is that near to another. */
const NOWHERE = 2;

const EARTH_VERTEX = `
  varying vec2 vUv;
  varying vec3 vNormal;
  void main() {
    vUv = uv;
    vNormal = mat3(modelMatrix) * normal;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;
/**
 * The map with a soft night, a soft edge, and a tint on the area that can see the satellite in
 * focus. The Earth has radius 1, so the normal is also the position.
 */
const EARTH_FRAGMENT = `
  uniform sampler2D map;
  uniform vec3 sun;
  uniform vec3 night;
  uniform vec3 focus;
  uniform vec3 below;
  uniform float reach;
  varying vec2 vUv;
  varying vec3 vNormal;
  void main() {
    vec3 n = normalize(vNormal);
    vec3 color = texture2D(map, vUv).rgb;
    color = mix(color, focus, 0.12 * smoothstep(reach - 0.001, reach + 0.001, dot(n, below)));
    color *= mix(night, vec3(1.0), smoothstep(-0.16, 0.22, dot(n, sun)));
    float face = dot(n, normalize(cameraPosition - n));
    color *= mix(mix(vec3(1.0), night, 0.6), vec3(1.0), smoothstep(0.0, 0.75, face));
    gl_FragColor = vec4(color, 1.0);
    #include <colorspace_fragment>
  }
`;
const HALO_VERTEX = `
  varying vec2 vPlace;
  void main() {
    vPlace = position.xy;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;
/** A glow around the Earth, stronger on the side of the Sun. */
const HALO_FRAGMENT = `
  uniform vec3 color;
  uniform vec3 sun;
  varying vec2 vPlace;
  void main() {
    float radius = length(vPlace);
    float day = smoothstep(-0.55, 0.75, dot(vPlace / max(radius, 0.001), sun.xy));
    float strength = exp(-max(radius - 1.0, 0.0) * 17.0) * (0.16 + 0.36 * day);
    gl_FragColor = vec4(color, strength);
    #include <colorspace_fragment>
  }
`;

/** What the globe draws. */
export interface GlobeContent {
  readonly satellites: readonly Satellite[];
  readonly stations: readonly GroundStation[];
  readonly focused: Satellite | null;
}

interface SatelliteModel {
  readonly satellite: Satellite;
  /** Where it is, or `null` where its orbit does not say. */
  at: Vector3 | null;
  readonly path: LineLoop<BufferGeometry, LineBasicMaterial>;
  /** The mission time the path was computed for. */
  pathTime: number;
}

/** Something of the fleet and where it is on the screen. */
interface Placed {
  readonly at: ScreenPoint;
}

/**
 * The Earth and the orbits, drawn with WebGL. {@link GlobeMarks} draws the rest over it. The frame turns with the Earth, so stations stand still and the
 * orbits, which do not turn, sweep over them. The constructor throws if WebGL is not available.
 */
export class GlobeScene {
  private readonly renderer: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(40, 1, 0.05, 50);
  private readonly controls: OrbitControls;
  private readonly earth: Mesh<SphereGeometry, ShaderMaterial>;
  private readonly halo: Mesh<PlaneGeometry, ShaderMaterial>;
  /** Holds what does not turn with the Earth. */
  private readonly orbits = new Group();
  private readonly focusedPath = new Line2(
    new LineGeometry(),
    new LineMaterial({ linewidth: 2.2 }),
  );
  private models: SatelliteModel[] = [];
  private content: GlobeContent = { satellites: [], stations: [], focused: null };
  private palette: MapPalette | null = null;
  private turn: {
    readonly from: [number, number];
    readonly to: [number, number];
    readonly start: number;
  } | null = null;
  private dirty = true;
  private lastTime = Number.NaN;

  constructor(private readonly canvas: HTMLCanvasElement) {
    this.renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true });
    this.renderer.setClearColor(0, 0);
    this.earth = new Mesh(
      new SphereGeometry(1, 96, 64),
      new ShaderMaterial({
        vertexShader: EARTH_VERTEX,
        fragmentShader: EARTH_FRAGMENT,
        uniforms: {
          map: { value: null },
          sun: { value: new ThreeVector(1, 0, 0) },
          night: { value: new Color() },
          focus: { value: new Color() },
          below: { value: new ThreeVector(1, 0, 0) },
          reach: { value: NOWHERE },
        },
      }),
    );
    // Three.js spheres have their poles on y; here z points north.
    this.earth.rotation.x = Math.PI / 2;
    this.halo = new Mesh(
      new PlaneGeometry(2 * AIR, 2 * AIR),
      new ShaderMaterial({
        vertexShader: HALO_VERTEX,
        fragmentShader: HALO_FRAGMENT,
        uniforms: { color: { value: new Color() }, sun: { value: new ThreeVector(1, 0, 0) } },
        transparent: true,
        depthWrite: false,
      }),
    );
    this.orbits.add(this.focusedPath);
    this.scene.add(this.earth, this.halo, this.orbits);

    this.camera.up.set(0, 0, 1);
    this.lookFrom(0.35, 0.45, DISTANCE.start);
    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enablePan = false;
    this.controls.enableDamping = false;
    this.controls.minDistance = DISTANCE.min;
    this.controls.maxDistance = DISTANCE.max;
    this.controls.rotateSpeed = 0.6;
    this.controls.addEventListener('start', () => {
      this.turn = null;
    });
    this.controls.addEventListener('change', () => {
      this.dirty = true;
    });
  }

  resize(width: number, height: number): void {
    if (width === 0 || height === 0) return;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.dirty = true;
  }

  /** Sets what to draw and in which colours. */
  update(content: GlobeContent, palette: MapPalette): void {
    const recolour = JSON.stringify(palette) !== JSON.stringify(this.palette);
    const rebuild =
      recolour ||
      content.satellites !== this.content.satellites ||
      content.stations !== this.content.stations;
    const refocus = rebuild || content.focused !== this.content.focused;
    this.content = content;
    this.palette = palette;
    if (recolour) this.paint(palette);
    if (rebuild) this.build(palette);
    if (!refocus) return;
    this.markFocus();
    this.dirty = true;
  }

  /**
   * Draws the scene at mission time `time`, unless nothing has visibly changed. Returns whether it
   * did.
   */
  render(time: number): boolean {
    this.advanceTurn();
    const { fov, position } = this.camera;
    const step = visibleStep(this.canvas.clientHeight, fov, position.length());
    if (!this.dirty && Math.abs(time - this.lastTime) < step) return false;
    this.dirty = false;
    this.lastTime = time;
    const sun = directionOf(subsolarPoint(time));
    vector(this.earth, 'sun').set(sun.x, sun.y, sun.z);
    this.orbits.rotation.z = -earthRotation(time);
    for (const model of this.models) this.place(model, time);
    this.placeCoverage(time);
    this.placeHalo(sun);
    this.renderer.render(this.scene, this.camera);
    return true;
  }

  /** The satellites as last drawn. */
  satellites(): (Placed & { readonly satellite: Satellite })[] {
    return this.models.flatMap(({ satellite, at }) =>
      at ? [{ satellite, at: this.project(at) }] : [],
    );
  }

  /** The ground stations as last drawn. */
  stations(): (Placed & { readonly station: GroundStation })[] {
    return this.content.stations.map((station) => ({
      station,
      at: this.project(directionOf(station, 1.002)),
    }));
  }

  /** Where a point in globe units is on the canvas. */
  project(point: Vector3): ScreenPoint {
    const p = new ThreeVector(point.x, point.y, point.z).project(this.camera);
    return {
      x: ((p.x + 1) / 2) * this.canvas.clientWidth,
      y: ((1 - p.y) / 2) * this.canvas.clientHeight,
      hidden: hiddenByEarth(this.camera.position, point),
    };
  }

  /** The satellite drawn at a point of the canvas, in CSS pixels, if there is one. */
  satelliteAt(x: number, y: number): Satellite | null {
    const targets = this.satellites()
      .filter(({ at }) => !at.hidden)
      .map(({ satellite, at }) => ({ value: satellite, x: at.x, y: at.y }));
    return nearestTarget(targets, x, y);
  }

  /** Whether the satellite in focus is well in view, not behind the Earth or at its edge. */
  focusInView(time: number): boolean {
    const position = this.focusPosition(time);
    if (!position) return true;
    return position.normalize().dot(this.camera.position.clone().normalize()) > 0.3;
  }

  /** Turns the globe until the satellite in focus is in the middle. */
  centreFocus(time: number, animate: boolean): void {
    const position = this.focusPosition(time);
    if (!position) return;
    const to: [number, number] = [
      Math.atan2(position.y, position.x),
      Math.asin(position.z / position.length()),
    ];
    this.turn = { from: this.angles(), to, start: animate ? performance.now() : -Infinity };
  }

  /** Turns the globe by angles in radians, for the keyboard. */
  rotate(longitude: number, latitude: number): void {
    const [lon, lat] = this.angles();
    this.turn = null;
    this.lookFrom(lon + longitude, lat + latitude, this.camera.position.length());
  }

  /** Moves nearer (`factor` below 1) or further away. */
  zoom(factor: number): void {
    const [lon, lat] = this.angles();
    this.lookFrom(lon, lat, this.camera.position.length() * factor);
  }

  dispose(): void {
    this.controls.dispose();
    this.clear();
    for (const mesh of [this.earth, this.halo, this.focusedPath]) {
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
    (this.earth.material.uniforms['map']?.value as CanvasTexture | null)?.dispose();
    this.renderer.dispose();
  }

  /** The state of the satellite in focus at `time`. */
  focusState(time: number): OrbitState | null {
    const { focused } = this.content;
    return focused ? orbitOf(focused).stateAt(time) : null;
  }

  private focusPosition(time: number): ThreeVector | null {
    const state = this.focusState(time);
    if (!state) return null;
    const { x, y, z } = toGlobe(state.fixed);
    return new ThreeVector(x, y, z);
  }

  private angles(): [number, number] {
    const { x, y, z } = this.camera.position;
    return [Math.atan2(y, x), Math.asin(z / this.camera.position.length())];
  }

  private lookFrom(longitude: number, latitude: number, distance: number): void {
    const tilt = Math.max(-1.5, Math.min(1.5, latitude));
    const length = Math.max(DISTANCE.min, Math.min(DISTANCE.max, distance));
    this.camera.position.set(
      Math.cos(tilt) * Math.cos(longitude) * length,
      Math.cos(tilt) * Math.sin(longitude) * length,
      Math.sin(tilt) * length,
    );
    this.camera.lookAt(0, 0, 0);
    this.dirty = true;
  }

  private advanceTurn(): void {
    if (!this.turn) return;
    const share = Math.min(1, (performance.now() - this.turn.start) / TURN_MS);
    const [lon, lat] = turnBetween(this.turn.from, this.turn.to, share);
    this.lookFrom(lon, lat, this.camera.position.length());
    if (share >= 1) this.turn = null;
  }

  private paint(palette: MapPalette): void {
    const image = this.canvas.ownerDocument.createElement('canvas');
    image.width = Math.min(TEXTURE_WIDTH, this.renderer.capabilities.maxTextureSize);
    image.height = image.width / 2;
    const context = image.getContext('2d');
    if (context) paintBaseMap(context, image.width, image.height, palette, 15);
    const texture = new CanvasTexture(image);
    texture.colorSpace = SRGBColorSpace;
    texture.anisotropy = this.renderer.capabilities.getMaxAnisotropy();
    const map = this.earth.material.uniforms['map'];
    (map?.value as CanvasTexture | null)?.dispose();
    if (map) map.value = texture;
    color(this.halo, 'color').set(palette.air);
    color(this.earth, 'night').set(palette.night);
    color(this.earth, 'focus').set(palette.focus);
    this.focusedPath.material.color.set(palette.focus);
  }

  private clear(): void {
    for (const { path } of this.models) {
      this.orbits.remove(path);
      path.geometry.dispose();
      path.material.dispose();
    }
    this.models = [];
  }

  private build(palette: MapPalette): void {
    this.clear();
    this.models = this.content.satellites.map((satellite) => {
      const path = new LineLoop(
        new BufferGeometry(),
        new LineBasicMaterial({ color: palette.focus, transparent: true, opacity: 0.4 }),
      );
      this.orbits.add(path);
      return { satellite, at: null, path, pathTime: Number.NaN };
    });
  }

  private markFocus(): void {
    for (const model of this.models) {
      model.path.visible = model.satellite !== this.content.focused;
      model.pathTime = Number.NaN;
    }
    this.focusedPath.visible = this.content.focused !== null;
  }

  private place(model: SatelliteModel, time: number): void {
    const orbit = orbitOf(model.satellite);
    const state = orbit.stateAt(time);
    model.at = state && toGlobe(state.fixed);
    if (!state) return;
    const period = orbit.period * MINUTE;
    if (Math.abs(time - model.pathTime) < period) return;
    // One revolution seen from outside; it barely changes, so it is computed once in a while.
    model.pathTime = time;
    const points = orbit
      .statesBetween(time, time + period - 1, period / ORBIT_POINTS)
      .map((s) => toGlobe(s.inertial));
    const flat = points.flatMap((p) => [p.x, p.y, p.z]);
    model.path.geometry.setAttribute('position', new BufferAttribute(new Float32Array(flat), 3));
    if (model.satellite === this.content.focused) setLine(this.focusedPath, points);
  }

  private placeCoverage(time: number): void {
    const state = this.focusState(time);
    const reach = this.earth.material.uniforms['reach'];
    if (!reach) return;
    reach.value = NOWHERE;
    if (!state) return;
    const { x, y, z } = directionOf(state);
    vector(this.earth, 'below').set(x, y, z);
    const angle = coverageAngle(state.altitude, COVERAGE_ELEVATION);
    reach.value = Math.cos((angle * Math.PI) / 180);
  }

  /** Turns the glow to the camera and makes it as large as the Earth looks from there. */
  private placeHalo(sun: Vector3): void {
    const distance = this.camera.position.length();
    this.halo.quaternion.copy(this.camera.quaternion);
    this.halo.scale.setScalar(distance / Math.sqrt(distance * distance - 1));
    vector(this.halo, 'sun')
      .set(sun.x, sun.y, sun.z)
      .applyQuaternion(this.camera.quaternion.clone().invert());
  }
}

type Shaded = Mesh<BufferGeometry, ShaderMaterial>;
const vector = (mesh: Shaded, name: string) => mesh.material.uniforms[name]?.value as ThreeVector;
const color = (mesh: Shaded, name: string) => mesh.material.uniforms[name]?.value as Color;

function setLine(line: Line2, points: readonly Vector3[]): void {
  const first = points[0];
  line.geometry.dispose();
  line.geometry = new LineGeometry();
  if (first) line.geometry.setPositions([...points, first].flatMap((p) => [p.x, p.y, p.z]));
}
