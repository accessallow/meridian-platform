import {
  BackSide,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  Group,
  LineBasicMaterial,
  LineLoop,
  Mesh,
  PerspectiveCamera,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  Sprite,
  SpriteMaterial,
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
  circleAround,
  coverageAngle,
  earthRotation,
  orbitOf,
  subsolarPoint,
  Vector3,
} from '@mc/orbit';
import {
  directionOf,
  hiddenByEarth,
  nearestTarget,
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

const EARTH_VERTEX = `
  varying vec2 vUv;
  varying vec3 vNormal;
  void main() {
    vUv = uv;
    vNormal = mat3(modelMatrix) * normal;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;
/** The map, darker on the night side with a soft edge between. */
const EARTH_FRAGMENT = `
  uniform sampler2D map;
  uniform vec3 sun;
  varying vec2 vUv;
  varying vec3 vNormal;
  void main() {
    vec4 color = texture2D(map, vUv);
    float day = smoothstep(-0.12, 0.12, dot(normalize(vNormal), sun));
    gl_FragColor = vec4(color.rgb * mix(0.3, 1.0, day), 1.0);
    #include <colorspace_fragment>
  }
`;
const HALO_VERTEX = `
  varying vec3 vNormal;
  void main() {
    vNormal = normalize(normalMatrix * normal);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;
const HALO_FRAGMENT = `
  uniform vec3 color;
  varying vec3 vNormal;
  void main() {
    float strength = pow(clamp(-vNormal.z * 1.6, 0.0, 1.0), 2.5);
    gl_FragColor = vec4(color, strength * 0.55);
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
  readonly dot: Sprite;
  readonly label: Sprite;
  readonly path: LineLoop<BufferGeometry, LineBasicMaterial>;
  /** The mission time the path was computed for. */
  pathTime: number;
}

/**
 * The globe, drawn with WebGL. The frame turns with the Earth, so stations stand still and the
 * orbits, which do not turn, sweep over them. The constructor throws if WebGL is not available.
 */
export class GlobeScene {
  private readonly renderer: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(40, 1, 0.05, 50);
  private readonly controls: OrbitControls;
  private readonly earth: Mesh<SphereGeometry, ShaderMaterial>;
  private readonly halo: Mesh<SphereGeometry, ShaderMaterial>;
  /** Holds what does not turn with the Earth. */
  private readonly orbits = new Group();
  private readonly surface = new Group();
  /** Names are drawn over the Earth, so each is shown only while its mark is in view. */
  private labels: { readonly label: Sprite; readonly mark: Sprite }[] = [];
  private readonly coverage = new Line2(new LineGeometry(), new LineMaterial({ linewidth: 1.5 }));
  private readonly focusedPath = new Line2(
    new LineGeometry(),
    new LineMaterial({ linewidth: 2.5 }),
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
    this.renderer = new WebGLRenderer({ canvas, antialias: true });
    this.earth = new Mesh(
      new SphereGeometry(1, 96, 64),
      new ShaderMaterial({
        vertexShader: EARTH_VERTEX,
        fragmentShader: EARTH_FRAGMENT,
        uniforms: { map: { value: null }, sun: { value: new ThreeVector(1, 0, 0) } },
      }),
    );
    // Three.js spheres have their poles on y; here z points north.
    this.earth.rotation.x = Math.PI / 2;
    this.halo = new Mesh(
      new SphereGeometry(1.09, 64, 48),
      new ShaderMaterial({
        vertexShader: HALO_VERTEX,
        fragmentShader: HALO_FRAGMENT,
        uniforms: { color: { value: new Color() } },
        side: BackSide,
        transparent: true,
        depthWrite: false,
      }),
    );
    this.orbits.add(this.focusedPath);
    this.surface.add(this.coverage);
    this.scene.add(this.earth, this.halo, this.orbits, this.surface);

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
    this.markFocus(palette);
    this.dirty = true;
  }

  /** Draws the scene at mission time `time`, unless nothing has visibly changed. */
  render(time: number): void {
    this.advanceTurn();
    const { fov, position } = this.camera;
    const step = visibleStep(this.canvas.clientHeight, fov, position.length());
    if (!this.dirty && Math.abs(time - this.lastTime) < step) return;
    this.dirty = false;
    this.lastTime = time;
    const sun = directionOf(subsolarPoint(time));
    (this.earth.material.uniforms['sun']?.value as ThreeVector).set(sun.x, sun.y, sun.z);
    this.orbits.rotation.z = -earthRotation(time);
    for (const model of this.models) this.place(model, time);
    this.placeCoverage(time);
    for (const { label, mark } of this.labels) {
      label.visible = mark.visible && !hiddenByEarth(this.camera.position, mark.position);
    }
    this.renderer.render(this.scene, this.camera);
  }

  /** The satellite drawn at a point of the canvas, in CSS pixels, if there is one. */
  satelliteAt(x: number, y: number): Satellite | null {
    const { clientWidth, clientHeight } = this.canvas;
    const targets = this.models
      .filter((m) => m.dot.visible && !hiddenByEarth(this.camera.position, m.dot.position))
      .map((m) => {
        const p = m.dot.position.clone().project(this.camera);
        return {
          value: m.satellite,
          x: ((p.x + 1) / 2) * clientWidth,
          y: ((1 - p.y) / 2) * clientHeight,
        };
      });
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
    for (const mesh of [this.earth, this.halo, this.coverage, this.focusedPath]) {
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
    (this.earth.material.uniforms['map']?.value as CanvasTexture | null)?.dispose();
    this.renderer.dispose();
  }

  private focusPosition(time: number): ThreeVector | null {
    const { focused } = this.content;
    const state = focused ? orbitOf(focused).stateAt(time) : null;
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
    if (context) paintBaseMap(context, image.width, image.height, palette);
    const texture = new CanvasTexture(image);
    texture.colorSpace = SRGBColorSpace;
    texture.anisotropy = this.renderer.capabilities.getMaxAnisotropy();
    const map = this.earth.material.uniforms['map'];
    (map?.value as CanvasTexture | null)?.dispose();
    if (map) map.value = texture;
    (this.halo.material.uniforms['color']?.value as Color).set(palette.satellite);
    this.renderer.setClearColor(palette.space);
  }

  private clear(): void {
    for (const group of [this.orbits, this.surface]) {
      for (const child of [...group.children]) {
        if (child === this.focusedPath || child === this.coverage) continue;
        group.remove(child);
        if (child instanceof Sprite) disposeSprite(child as Sprite);
        else if (child instanceof LineLoop) {
          (child.geometry as BufferGeometry).dispose();
          (child.material as LineBasicMaterial).dispose();
        }
      }
    }
    this.models = [];
    this.labels = [];
  }

  private build(palette: MapPalette): void {
    this.clear();
    const { satellites, stations } = this.content;
    for (const station of stations) {
      const at = directionOf(station, 1.004);
      const mark = this.dot(palette.station, palette.space, 7, true);
      const label = this.label(station.name, palette.station, palette.space, 11);
      for (const sprite of [mark, label]) {
        sprite.position.set(at.x, at.y, at.z);
        this.surface.add(sprite);
      }
      this.labels.push({ label, mark });
    }
    this.models = satellites.map((satellite) => {
      const path = new LineLoop(
        new BufferGeometry(),
        new LineBasicMaterial({ color: palette.satellite, transparent: true, opacity: 0.45 }),
      );
      const dot = this.dot(palette.satellite, palette.space, 11, false);
      const label = this.label(satellite.name, palette.text, palette.space, 12);
      this.orbits.add(path);
      this.surface.add(dot, label);
      return { satellite, dot, label, path, pathTime: Number.NaN };
    });
  }

  private markFocus(palette: MapPalette): void {
    const stations = this.labels.slice(0, this.content.stations.length);
    for (const model of this.models) {
      const focused = model.satellite === this.content.focused;
      this.surface.remove(model.dot, model.label);
      disposeSprite(model.dot);
      disposeSprite(model.label);
      const dot = this.dot(
        focused ? palette.focus : palette.satellite,
        palette.space,
        focused ? 15 : 11,
        false,
      );
      const label = this.label(model.satellite.name, palette.text, palette.space, 12, focused);
      Object.assign(model, { dot, label, pathTime: Number.NaN });
      model.path.visible = !focused;
      this.surface.add(dot, label);
    }
    this.labels = [...stations, ...this.models.map(({ label, dot }) => ({ label, mark: dot }))];
    for (const line of [this.coverage, this.focusedPath]) {
      line.material.color.set(palette.focus);
      line.visible = this.content.focused !== null;
    }
  }

  private place(model: SatelliteModel, time: number): void {
    const orbit = orbitOf(model.satellite);
    const state = orbit.stateAt(time);
    model.dot.visible = state !== null;
    if (!state) return;
    const at = toGlobe(state.fixed);
    model.dot.position.set(at.x, at.y, at.z);
    model.label.position.copy(model.dot.position);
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
    const { focused } = this.content;
    const state = focused ? orbitOf(focused).stateAt(time) : null;
    if (!state) return;
    const ring = circleAround(state, coverageAngle(state.altitude, 5));
    setLine(
      this.coverage,
      ring.map((p) => directionOf(p, 1.003)),
      false,
    );
  }

  /** A round (or square) mark that keeps its size on the screen, in CSS pixels. */
  private dot(color: string, outline: string, size: number, square: boolean): Sprite {
    return this.sprite(size + 4, size + 4, (context) => {
      context.beginPath();
      if (square) context.rect(2, 2, size, size);
      else context.arc(size / 2 + 2, size / 2 + 2, size / 2, 0, 2 * Math.PI);
      context.fillStyle = color;
      context.fill();
      context.lineWidth = 1.5;
      context.strokeStyle = outline;
      context.stroke();
    });
  }

  private label(text: string, color: string, outline: string, size: number, bold = false): Sprite {
    const font = `${bold ? '600 ' : ''}${String(size)}px system-ui, sans-serif`;
    const measure = this.canvas.ownerDocument.createElement('canvas').getContext('2d');
    if (measure) measure.font = font;
    const width = Math.ceil(measure?.measureText(text).width ?? text.length * size) + 8;
    const height = size + 8;
    const sprite = this.sprite(width, height, (context) => {
      context.font = font;
      context.textBaseline = 'middle';
      context.lineJoin = 'round';
      context.lineWidth = 3;
      context.strokeStyle = outline;
      context.strokeText(text, 4, height / 2);
      context.fillStyle = color;
      context.fillText(text, 4, height / 2);
    });
    // To the right of the mark.
    sprite.center.set(-8 / width, 0.5);
    sprite.material.depthTest = false;
    sprite.renderOrder = bold ? 2 : 1;
    return sprite;
  }

  private sprite(
    width: number,
    height: number,
    paint: (context: CanvasRenderingContext2D) => void,
  ): Sprite {
    const image = this.canvas.ownerDocument.createElement('canvas');
    image.width = width * 2;
    image.height = height * 2;
    const context = image.getContext('2d');
    if (context) {
      context.scale(2, 2);
      paint(context);
    }
    const map = new CanvasTexture(image);
    map.colorSpace = SRGBColorSpace;
    const sprite = new Sprite(
      new SpriteMaterial({ map, sizeAttenuation: false, transparent: true, depthWrite: false }),
    );
    // Without attenuation a sprite of scale 1 at distance 1 spans 1 / (2 tan(fov / 2)) of the
    // height, so the scale for a size in pixels depends on the canvas.
    sprite.onBeforeRender = () => {
      const unit =
        (2 * Math.tan((this.camera.fov * Math.PI) / 360)) / Math.max(1, this.canvas.clientHeight);
      if (sprite.scale.y !== height * unit) {
        sprite.scale.set(width * unit, height * unit, 1);
        sprite.updateMatrixWorld(true);
      }
    };
    return sprite;
  }
}

function setLine(line: Line2, points: readonly Vector3[], close = true): void {
  const first = points[0];
  const all = close && first ? [...points, first] : points;
  line.geometry.dispose();
  line.geometry = new LineGeometry();
  line.geometry.setPositions(all.flatMap((p) => [p.x, p.y, p.z]));
}

function disposeSprite(sprite: Sprite): void {
  sprite.material.map?.dispose();
  sprite.material.dispose();
}
