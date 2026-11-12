// Renders a glTF model into directional sprite sheets. Runs in a browser page
// driven by run.mjs; nothing here ships with the game.
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import {
  composite,
  createImage,
  downsample,
  ellipse,
  outlined,
  paste,
} from "./pixels.js";

const params = new URLSearchParams(location.search);
const DIRECTIONS = 16;
const FRAME = 96;
const SUPERSAMPLE = 4;
/** Camera tilt above the ground, in degrees. */
const PITCH = (Number(params.get("pitch") ?? 55) * Math.PI) / 180;
/** Extra yaw if the model's front is not +Z. */
const FORWARD = (Number(params.get("forward") ?? 0) * Math.PI) / 180;
/** Animation clip and the moment in it (0..1) that gives the baked pose. */
const CLIP = params.get("clip") ?? "Idle_Shoot";
const CLIP_TIME = Number(params.get("time") ?? 0);
/** The model carries every weapon of its kit; only this one is shown. */
const WEAPON = params.get("weapon") ?? "AK";
const WEAPONS = [
  "AK",
  "GrenadeLauncher",
  "Knife_1",
  "Knife_2",
  "Pistol",
  "Revolver",
  "Revolver_Small",
  "RocketLauncher",
  "ShortCannon",
  "Shotgun",
  "Shovel",
  "SMG",
  "Sniper",
  "Sniper_2",
];
/** The material of the helmet and vest, painted in the team color. */
const TEAM_MATERIAL = "Character_Main";
/** Ring colors match the game's TEAM_COLORS; uniforms are a deeper shade. */
const TEAMS = [
  { ring: "#73c8f5", uniform: "#2f8fdc" },
  { ring: "#f57d68", uniform: "#dc4a34" },
];
/** Half of the visible height, in model heights. */
const HALF = 0.72;
const LOOK_AT_Y = 0.5;

async function loadModel() {
  const gltf = await new GLTFLoader().loadAsync("/models/soldier.gltf");
  const model = gltf.scene;
  let uniform;
  model.traverse((node) => {
    if (WEAPONS.includes(node.name)) node.visible = node.name === WEAPON;
    if (node.isMesh)
      for (const material of [node.material].flat())
        if (material.name === TEAM_MATERIAL) uniform = material;
  });
  if (!uniform) throw new Error(`no material named ${TEAM_MATERIAL}`);
  const clip = gltf.animations.find((a) => a.name === CLIP);
  if (!clip) throw new Error(`no animation named ${CLIP}`);
  const mixer = new THREE.AnimationMixer(model);
  mixer.clipAction(clip).play();
  mixer.setTime(CLIP_TIME * clip.duration);
  model.updateMatrixWorld(true);
  // One unit tall with the feet on the ground, measured in the pose. The
  // model is authored standing on its origin, so it is not re-centered: the
  // bounding box would shift the body away from an outstretched weapon.
  const box = new THREE.Box3().setFromObject(model, true);
  const size = box.getSize(new THREE.Vector3());
  model.position.y = -box.min.y;
  const pivot = new THREE.Group().add(model);
  pivot.scale.setScalar(1 / size.y);
  return { pivot, uniform };
}

function createStage() {
  const renderer = new THREE.WebGLRenderer({
    alpha: true,
    // Edges are smoothed by rendering large and averaging (see capture), not
    // by the graphics driver.
    antialias: false,
    preserveDrawingBuffer: true,
  });
  renderer.setSize(FRAME * SUPERSAMPLE, FRAME * SUPERSAMPLE, false);
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.2;
  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.7;
  // Key light from the top-left, like the hand-drawn sprites.
  const key = new THREE.DirectionalLight(0xfff4e0, 2.6);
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
  camera.updateMatrixWorld(true);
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

/** Renders the scene and returns it as a FRAME-sized straight-alpha image. */
function capture(renderer, scene, camera) {
  renderer.render(scene, camera);
  const gl = renderer.getContext(),
    wide = FRAME * SUPERSAMPLE,
    pixels = new Uint8Array(wide * wide * 4);
  gl.readPixels(0, 0, wide, wide, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
  return downsample(pixels, FRAME, SUPERSAMPLE);
}

const toBase64 = (bytes) => {
  let text = "";
  for (let i = 0; i < bytes.length; i += 0x8000)
    text += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(text);
};

/**
 * Returns one sheet per team as straight RGBA bytes. Everything after the
 * WebGL render is plain arithmetic (pixels.js), not the 2D canvas, so the
 * result does not depend on the platform's canvas scaling or antialiasing.
 */
window.bake = async () => {
  const { pivot, uniform } = await loadModel();
  const { renderer, scene, camera } = createStage();
  scene.add(pivot);

  // Where the feet (model origin) land inside a frame, as 0..1 fractions.
  const feet = new THREE.Vector3(0, 0, 0).project(camera);
  const origin = { x: (feet.x + 1) / 2, y: (1 - feet.y) / 2 };
  const x = origin.x * FRAME,
    y = origin.y * FRAME,
    squash = Math.sin(PITCH) * 0.62;

  const sheets = TEAMS.map((team) => {
    uniform.color.set(team.uniform);
    const sheet = createImage(FRAME * DIRECTIONS, FRAME);
    for (let i = 0; i < DIRECTIONS; i++) {
      pivot.rotation.y = yawForFacing((i * Math.PI * 2) / DIRECTIONS);
      const figure = capture(renderer, scene, camera);
      // Soft contact shadow, then the team ring, then the outlined model.
      const frame = createImage(FRAME);
      ellipse(frame, x + 3, y + 2, 19, 19 * squash, "#09100e55");
      ellipse(frame, x, y, 17, 17 * squash, team.ring, 3);
      composite(frame, outlined(figure, "#0b1513"));
      paste(sheet, frame, i * FRAME);
    }
    return toBase64(sheet.data);
  });

  const gl = renderer.getContext(),
    info = gl.getExtension("WEBGL_debug_renderer_info");
  return {
    origin,
    frame: FRAME,
    directions: DIRECTIONS,
    width: FRAME * DIRECTIONS,
    height: FRAME,
    triangles: renderer.info.render.triangles,
    renderer: info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : "unknown",
    sheets,
  };
};
