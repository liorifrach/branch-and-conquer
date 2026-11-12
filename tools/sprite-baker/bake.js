// Renders glTF models into sprite sheets. Runs in a browser page driven by
// run.mjs; nothing here ships with the game. What to render is in sheets.js.
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { SHEETS, TEAMS } from "./sheets.js";

const SUPERSAMPLE = 4;
/** Camera tilt above the ground. */
const PITCH = (55 * Math.PI) / 180;

async function loadModel(frame) {
  const gltf = await new GLTFLoader().loadAsync(`/models/${frame.model}.gltf`);
  const model = gltf.scene;
  const materials = new Set();
  model.traverse((node) => {
    if (frame.hide?.includes(node.name)) node.visible = false;
    if (node.isMesh)
      for (const material of [node.material].flat()) materials.add(material);
  });
  if (frame.pose) {
    const clip = gltf.animations.find((a) => a.name === frame.pose.clip);
    if (!clip) throw new Error(`no animation named ${frame.pose.clip}`);
    const mixer = new THREE.AnimationMixer(model);
    mixer.clipAction(clip).play();
    mixer.setTime(frame.pose.time * clip.duration);
    model.updateMatrixWorld(true);
  }
  const box = new THREE.Box3().setFromObject(model, true);
  const size = box.getSize(new THREE.Vector3());
  const pivot = new THREE.Group().add(model);
  if (frame.fit === "height") {
    // The model is authored standing on its origin, so it is not re-centered:
    // the bounding box would shift the body away from an outstretched weapon.
    model.position.y = -box.min.y;
    pivot.scale.setScalar(frame.size / size.y);
  } else {
    const center = box.getCenter(new THREE.Vector3());
    model.position.set(-center.x, -box.min.y, -center.z);
    pivot.scale.setScalar(frame.size / Math.max(size.x, size.z));
  }
  return { pivot, materials: [...materials] };
}

function createStage(sheet) {
  const renderer = new THREE.WebGLRenderer({
    alpha: true,
    antialias: true,
    preserveDrawingBuffer: true,
  });
  const pixels = sheet.frame * SUPERSAMPLE;
  renderer.setSize(pixels, pixels, false);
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
  const half = sheet.half;
  const camera = new THREE.OrthographicCamera(
    -half,
    half,
    half,
    -half,
    0.1,
    20,
  );
  camera.position.set(
    0,
    sheet.lookAt + Math.sin(PITCH) * 5,
    Math.cos(PITCH) * 5,
  );
  camera.lookAt(0, sheet.lookAt, 0);
  camera.updateMatrixWorld(true);
  return { renderer, scene, camera };
}

/** Model yaw whose projected forward direction equals the game's facing angle. */
function yawForFacing(facing, forward = 0) {
  const ground = Math.atan2(
    Math.sin(facing) / Math.sin(PITCH),
    Math.cos(facing),
  );
  return Math.PI / 2 - ground + forward;
}

function blank(width, height = width) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

const RECOLOR = {
  /** Moves every hue to the game's crystal green and keeps the shading. */
  green(color) {
    const hsl = color.getHSL({});
    color.setHSL(0.22, Math.min(1, hsl.s * 1.1), hsl.l);
  },
  /** Grey-green stone, like the rocks drawn by hand before. */
  stone(color) {
    const light = 0.3 * color.r + 0.59 * color.g + 0.11 * color.b;
    color.setRGB(light * 0.92, light, light * 0.9);
  },
};

function recolored(figure, rule) {
  const c = figure.getContext("2d", { willReadFrequently: true });
  const image = c.getImageData(0, 0, figure.width, figure.height),
    d = image.data,
    color = new THREE.Color();
  for (let i = 0; i < d.length; i += 4) {
    if (!d[i + 3]) continue;
    color.setRGB(d[i] / 255, d[i + 1] / 255, d[i + 2] / 255);
    RECOLOR[rule](color);
    d[i] = Math.round(color.r * 255);
    d[i + 1] = Math.round(color.g * 255);
    d[i + 2] = Math.round(color.b * 255);
  }
  c.putImageData(image, 0, 0);
  return figure;
}

/** Adds a one-pixel dark outline so the figure reads against the ground. */
function outlined(figure) {
  const size = figure.width;
  const silhouette = blank(size);
  const s = silhouette.getContext("2d");
  s.drawImage(figure, 0, 0);
  s.globalCompositeOperation = "source-in";
  s.fillStyle = "#0b1513";
  s.fillRect(0, 0, size, size);
  const canvas = blank(size);
  const c = canvas.getContext("2d");
  for (const [dx, dy] of [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1],
  ])
    c.drawImage(silhouette, dx, dy);
  c.drawImage(figure, 0, 0);
  return canvas;
}

/** Renders one sheet: one image per team, or a single image. */
window.bake = async (name) => {
  const sheet = SHEETS[name];
  const size = sheet.frame;
  const { renderer, scene, camera } = createStage(sheet);

  // Where the model origin lands inside a frame, as 0..1 fractions.
  const ground = new THREE.Vector3(0, 0, 0).project(camera);
  const origin = { x: (ground.x + 1) / 2, y: (1 - ground.y) / 2 };
  const x = origin.x * size,
    y = origin.y * size,
    squash = Math.sin(PITCH) * 0.62;

  const loaded = new Map();
  const images = [];
  for (const team of sheet.teams ? TEAMS : [null]) {
    const image = blank(size * sheet.frames.length, size);
    const c = image.getContext("2d");
    for (const [i, frame] of sheet.frames.entries()) {
      if (!loaded.has(frame.model))
        loaded.set(frame.model, await loadModel(frame));
      const { pivot, materials } = loaded.get(frame.model);
      if (team)
        for (const material of materials) {
          material.userData.base ??= material.color.clone();
          if (material.name === sheet.paint) material.color.set(team.paint);
          else if (sheet.tint)
            material.color
              .copy(material.userData.base)
              .lerp(new THREE.Color(team.ring), sheet.tint);
        }
      pivot.rotation.y = frame.yaw ?? yawForFacing(frame.facing, frame.forward);
      scene.add(pivot);
      renderer.render(scene, camera);
      scene.remove(pivot);
      let figure = blank(size);
      const f = figure.getContext("2d");
      f.imageSmoothingQuality = "high";
      f.drawImage(renderer.domElement, 0, 0, size, size);
      if (frame.recolor) figure = recolored(figure, frame.recolor);
      c.save();
      c.translate(i * size, 0);
      // Soft contact shadow, then the team ring, then the model.
      if (sheet.shadow) {
        c.fillStyle = "#09100e55";
        c.beginPath();
        c.ellipse(
          x + 3,
          y + 2,
          sheet.shadow,
          sheet.shadow * squash,
          0,
          0,
          Math.PI * 2,
        );
        c.fill();
      }
      if (team && sheet.ring) {
        c.strokeStyle = team.ring;
        c.lineWidth = 3;
        c.beginPath();
        c.ellipse(x, y, sheet.ring, sheet.ring * squash, 0, 0, Math.PI * 2);
        c.stroke();
      }
      c.drawImage(outlined(figure), 0, 0);
      c.restore();
    }
    images.push(image.toDataURL("image/png"));
  }
  const triangles = renderer.info.render.triangles;
  renderer.dispose();
  return {
    origin,
    frame: size,
    frames: sheet.frames.length,
    triangles,
    images,
  };
};

/** Compares a baked sheet with a committed one, pixel by pixel. */
window.compare = async (baked, committed) => {
  const pixels = async (url) => {
    const image = new Image();
    image.src = url;
    await image.decode();
    const canvas = blank(image.width, image.height);
    const c = canvas.getContext("2d", { willReadFrequently: true });
    c.drawImage(image, 0, 0);
    return c.getImageData(0, 0, image.width, image.height);
  };
  const [a, b] = await Promise.all([pixels(baked), pixels(committed)]);
  if (a.width !== b.width || a.height !== b.height)
    return { sameSize: false, differing: -1, largest: 255 };
  let differing = 0,
    largest = 0;
  for (let i = 0; i < a.data.length; i += 4) {
    let delta = 0;
    for (let j = 0; j < 4; j++)
      delta = Math.max(delta, Math.abs(a.data[i + j] - b.data[i + j]));
    if (delta) differing++;
    largest = Math.max(largest, delta);
  }
  return { sameSize: true, differing, largest, total: a.data.length / 4 };
};
