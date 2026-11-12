// Renders a GLB model into directional sprite sheets. Runs in a browser page
// driven by run.mjs; nothing here ships with the game.
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { DRACOLoader } from "three/examples/jsm/loaders/DRACOLoader.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

const params = new URLSearchParams(location.search);
const DIRECTIONS = 16;
const FRAME = 96;
const SUPERSAMPLE = 4;
/** Camera tilt above the ground, in degrees. */
const PITCH = (Number(params.get("pitch") ?? 55) * Math.PI) / 180;
/** Extra yaw if the model's front is not +Z. */
const FORWARD = (Number(params.get("forward") ?? 0) * Math.PI) / 180;
const TEAM_COLORS = ["#73c8f5", "#f57d68"];
/** Half of the visible height, in model heights. */
const HALF = 0.62;
const LOOK_AT_Y = 0.5;
/** The model stands on a built-in disc; hide everything below this height. */
const CLIP_BELOW = Number(params.get("clip") ?? 0);

async function loadModel() {
  const draco = new DRACOLoader().setDecoderPath(params.get("draco"));
  const gltf = await new GLTFLoader()
    .setDRACOLoader(draco)
    .loadAsync("/models/soldier.glb");
  const model = gltf.scene;
  const box = new THREE.Box3().setFromObject(model);
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  // Feet on the ground at the origin, one unit tall.
  model.position.set(-center.x, -box.min.y, -center.z);
  const pivot = new THREE.Group().add(model);
  pivot.scale.setScalar(1 / size.y);
  return pivot;
}

function createStage() {
  const renderer = new THREE.WebGLRenderer({
    alpha: true,
    antialias: true,
    preserveDrawingBuffer: true,
  });
  renderer.setSize(FRAME * SUPERSAMPLE, FRAME * SUPERSAMPLE, false);
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.clippingPlanes = [
    new THREE.Plane(new THREE.Vector3(0, 1, 0), -CLIP_BELOW),
  ];
  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.3;
  // Key light from the top-left, like the hand-drawn sprites.
  const key = new THREE.DirectionalLight(0xfff4e0, 3.2);
  key.position.set(-1.2, 2.4, 1.4);
  scene.add(key);
  const camera = new THREE.OrthographicCamera(
    -HALF,
    HALF,
    HALF,
    -HALF,
    0.1,
    20,
  );
  camera.position.set(0, LOOK_AT_Y + Math.sin(PITCH) * 5, Math.cos(PITCH) * 5);
  camera.lookAt(0, LOOK_AT_Y, 0);
  return { renderer, scene, camera };
}

/** Model yaw whose projected forward direction equals the game's facing angle. */
function yawForFacing(facing) {
  const ground = Math.atan2(
    Math.sin(facing) / Math.sin(PITCH),
    Math.cos(facing),
  );
  return Math.PI / 2 - ground + FORWARD;
}

/** Variant A keeps the model's own colors; D recolors it in the team color. */
function colorize(frame, variant, color) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = FRAME;
  const c = canvas.getContext("2d");
  c.drawImage(frame, 0, 0);
  if (variant === "D") return outlined(gradientMap(canvas, RAMPS[color]));
  if (variant === "E") return outlined(accentToTeam(canvas, color), color);
  return canvas;
}

/** Shadow, midtone and highlight colors for each team's units. */
const RAMPS = {
  "#73c8f5": ["#0c1f33", "#2f80c6", "#8fcdf5"],
  "#f57d68": ["#360e0b", "#cf4a36", "#f7a08c"],
};

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

/**
 * Recolors a single-color model by brightness: the darkest parts take the
 * ramp's shadow color and the brightest its highlight, with stretched contrast.
 */
function gradientMap(canvas, ramp) {
  const c = canvas.getContext("2d"),
    image = c.getImageData(0, 0, FRAME, FRAME),
    d = image.data,
    [dark, mid, light] = ramp.map(rgb);
  const luminance = (i) =>
    (0.3 * d[i] + 0.59 * d[i + 1] + 0.11 * d[i + 2]) / 255;
  let min = 1,
    max = 0;
  for (let i = 0; i < d.length; i += 4)
    if (d[i + 3] > 200) {
      min = Math.min(min, luminance(i));
      max = Math.max(max, luminance(i));
    }
  for (let i = 0; i < d.length; i += 4) {
    if (!d[i + 3]) continue;
    const t = Math.max(0, Math.min(1, (luminance(i) - min) / (max - min || 1)));
    // Midtone sits at 0.6 so most of the figure keeps the team color.
    const [from, to, k] =
      t < 0.6 ? [dark, mid, t / 0.6] : [mid, light, (t - 0.6) / 0.4];
    for (let j = 0; j < 3; j++) d[i + j] = from[j] + (to[j] - from[j]) * k;
  }
  c.putImageData(image, 0, 0);
  return canvas;
}

function rgbToHsl(r, g, b) {
  r /= 255;
  g /= 255;
  b /= 255;
  const max = Math.max(r, g, b),
    min = Math.min(r, g, b),
    l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min,
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h =
    max === r
      ? (g - b) / d + (g < b ? 6 : 0)
      : max === g
        ? (b - r) / d + 2
        : (r - g) / d + 4;
  return [h / 6, s, l];
}

function hslToRgb(h, s, l) {
  const f = (n) => {
    const k = (n + h * 12) % 12,
      a = s * Math.min(l, 1 - l);
    return 255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)));
  };
  return [f(0), f(8), f(4)];
}

/**
 * Keeps a multi-color model's own look: lifts its dark tones so the shape
 * reads at small sizes, and moves its saturated accents to the team's hue.
 */
function accentToTeam(canvas, color) {
  const c = canvas.getContext("2d"),
    image = c.getImageData(0, 0, FRAME, FRAME),
    d = image.data,
    [teamHue] = rgbToHsl(...rgb(color));
  for (let i = 0; i < d.length; i += 4) {
    if (!d[i + 3]) continue;
    const [h, s, l] = rgbToHsl(d[i], d[i + 1], d[i + 2]);
    const accent = s > 0.3 && l > 0.12;
    const out = accent
      ? hslToRgb(teamHue, Math.min(1, s * 1.3), Math.min(0.72, l * 1.9 + 0.12))
      : hslToRgb(h, s * 0.6, Math.pow(l, 0.62) * 0.9 + 0.05);
    for (let j = 0; j < 3; j++) d[i + j] = out[j];
  }
  c.putImageData(image, 0, 0);
  return canvas;
}

/** Adds a one-pixel outline so the figure reads against the ground. */
function outlined(figure, color = "#0b1513") {
  const silhouette = document.createElement("canvas");
  silhouette.width = silhouette.height = FRAME;
  const s = silhouette.getContext("2d");
  s.drawImage(figure, 0, 0);
  s.globalCompositeOperation = "source-in";
  s.fillStyle = color;
  s.fillRect(0, 0, FRAME, FRAME);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = FRAME;
  const c = canvas.getContext("2d");
  for (const [dx, dy] of [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1],
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ])
    c.drawImage(silhouette, dx, dy);
  c.drawImage(figure, 0, 0);
  return canvas;
}

window.bake = async () => {
  const pivot = await loadModel();
  const { renderer, scene, camera } = createStage();
  scene.add(pivot);

  // Where the feet (model origin) land inside a frame, as 0..1 fractions.
  camera.updateMatrixWorld(true);
  const feet = new THREE.Vector3(0, 0, 0).project(camera);
  const origin = { x: (feet.x + 1) / 2, y: (1 - feet.y) / 2 };

  const frames = [];
  const debug = {};
  for (let i = 0; i < DIRECTIONS; i++) {
    pivot.rotation.y = yawForFacing((i * Math.PI * 2) / DIRECTIONS);
    renderer.render(scene, camera);
    const frame = document.createElement("canvas");
    frame.width = frame.height = FRAME;
    const c = frame.getContext("2d");
    c.imageSmoothingQuality = "high";
    c.drawImage(renderer.domElement, 0, 0, FRAME, FRAME);
    frames.push(frame);
    // Full-resolution renders of two directions, for checking the model.
    if (i === 0 || i === 4)
      debug[i] = renderer.domElement.toDataURL("image/png");
  }

  const sheets = {};
  for (const variant of ["A", "D", "E"])
    for (const team of [0, 1]) {
      const color = TEAM_COLORS[team];
      const sheet = document.createElement("canvas");
      sheet.width = FRAME * DIRECTIONS;
      sheet.height = FRAME;
      const c = sheet.getContext("2d");
      frames.forEach((frame, i) => {
        const x = i * FRAME + origin.x * FRAME,
          y = origin.y * FRAME;
        // Soft contact shadow, then the team ring, then the model.
        c.fillStyle = "#09100e55";
        c.beginPath();
        c.ellipse(
          x + 3,
          y + 2,
          21,
          21 * Math.sin(PITCH) * 0.62,
          0,
          0,
          Math.PI * 2,
        );
        c.fill();
        // D recolors the model's own base disc, so it needs no drawn ring.
        if (variant !== "D") {
          c.strokeStyle = color;
          c.lineWidth = 3;
          c.beginPath();
          c.ellipse(x, y, 19, 19 * Math.sin(PITCH) * 0.62, 0, 0, Math.PI * 2);
          c.stroke();
        }
        c.drawImage(colorize(frame, variant, color), i * FRAME, 0);
      });
      sheets[`${variant}${team}`] = sheet;
    }

  // Contact sheet: every variant and team on the game's ground color.
  const keys = Object.keys(sheets);
  const contact = document.createElement("canvas");
  contact.width = FRAME * DIRECTIONS;
  contact.height = (FRAME + 18) * keys.length;
  const c = contact.getContext("2d");
  c.fillStyle = "#3d5638";
  c.fillRect(0, 0, contact.width, contact.height);
  c.font = "13px sans-serif";
  keys.forEach((key, row) => {
    const y = row * (FRAME + 18);
    c.fillStyle = "#e8f0dc";
    c.fillText(
      `variant ${key[0]} · team ${key[1]} · frames 0..15 (frame 0 faces right, 4 faces down)`,
      6,
      y + 13,
    );
    c.drawImage(sheets[key], 0, y + 18);
  });

  const info = renderer.info.render;
  return {
    origin,
    frame: FRAME,
    directions: DIRECTIONS,
    triangles: info.triangles,
    sheets: Object.fromEntries(
      keys.map((key) => [key, sheets[key].toDataURL("image/png")]),
    ),
    contact: contact.toDataURL("image/png"),
    debug,
  };
};
