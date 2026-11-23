import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import {
  buildPbrHarvester,
  buildPbrHeadquarters,
  buildPbrSentinel,
  buildPbrTank,
} from "./assets-3d.js";
import { createMilitaryMaterials } from "./materials.js";
import {
  buildPbrAntiTankDrone,
  buildPbrArtillery,
  buildPbrAttackHelicopter,
  buildPbrBulldozer,
  buildPbrGrenadier,
  buildPbrGunboat,
  buildPbrHeavyHarvester,
  buildPbrMedic,
  buildPbrPort,
  buildPbrRpgSoldier,
  buildPbrShieldedSentinel,
  buildPbrSniperTower,
  buildPbrTunnelEntrance,
  buildPbrTurret,
} from "./roster-3d.js";

// Exact PORTRAIT_KINDS order from PR #444 (+ tunnel-entrance appended at index 17)
const PORTRAIT_BUILDERS = [
  ["headquarters", (m) => buildPbrHeadquarters(m), 0.42],
  ["soldier", (m) => buildPbrSentinel(m, { showRing: false }), 0.52],
  ["artillery", (m) => buildPbrArtillery(m), 0.58],
  ["tank", (m) => buildPbrTank(m), 0.58],
  ["anti-tank-drone", (m) => buildPbrAntiTankDrone(m), 0.45],
  ["shielded-sentinel", (m) => buildPbrShieldedSentinel(m), 0.42],
  ["aircraft", (m) => buildPbrAttackHelicopter(m), 0.56],
  ["harvester", (m) => buildPbrHarvester(m), 0.56],
  ["heavy-harvester", (m) => buildPbrHeavyHarvester(m), 0.56],
  ["turret", (m) => buildPbrTurret(m), 0.45],
  ["sniper-tower", (m) => buildPbrSniperTower(m), 0.42],
  ["medic", (m) => buildPbrMedic(m), 0.48],
  ["bulldozer", (m) => buildPbrBulldozer(m), 0.56],
  ["rpg-soldier", (m) => buildPbrRpgSoldier(m), 0.52],
  ["grenadier", (m) => buildPbrGrenadier(m), 0.5],
  ["port", (m) => buildPbrPort(m), 0.42],
  ["gunboat", (m) => buildPbrGunboat(m), 0.56],
  ["tunnel-entrance", (m) => buildPbrTunnelEntrance(m), 0.36],
];

async function run() {
  const frameSize = 128;
  const renderer = new THREE.WebGLRenderer({
    alpha: true,
    antialias: true,
    preserveDrawingBuffer: true,
  });
  renderer.setSize(frameSize, frameSize, false);
  renderer.setPixelRatio(1);
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.55;

  // Dramatic studio portrait key + cool rim lighting (no ground shadow plane)
  const key = new THREE.DirectionalLight(0xfff1d6, 3.2);
  key.position.set(-8, 12, 10);
  scene.add(key);
  const rim = new THREE.DirectionalLight(0x9ac8ff, 1.35);
  rim.position.set(9, 7, -8);
  scene.add(rim);
  scene.add(new THREE.HemisphereLight(0xa4c4e4, 0x343d2d, 0.85));

  let resolveAssets;
  const assetsLoaded = new Promise((r) => {
    resolveAssets = r;
  });
  const manager = new THREE.LoadingManager(() => resolveAssets());
  const loader = new THREE.TextureLoader(manager);

  const teamMats = [
    createMilitaryMaterials(loader, 0),
    createMilitaryMaterials(loader, 1),
  ];
  await assetsLoaded;
  await new Promise((r) => setTimeout(r, 250));

  // Heroic 24° 3/4 portrait camera pitch (matches reference UI cards & PR #444)
  const pitch = (24 * Math.PI) / 180;
  const dist = 16;
  const results = {};

  for (const team of [0, 1]) {
    const mats = teamMats[team];
    const sheet = document.createElement("canvas");
    sheet.width = frameSize * PORTRAIT_BUILDERS.length;
    sheet.height = frameSize;
    const sc = sheet.getContext("2d");

    for (let i = 0; i < PORTRAIT_BUILDERS.length; i++) {
      const [, buildFn, yaw] = PORTRAIT_BUILDERS[i];
      const obj = buildFn(mats);
      obj.rotation.y = yaw;
      scene.add(obj);
      obj.updateMatrixWorld(true);

      // Auto-fit orthographic frustum tightly to the rotated model's bounding box
      const box = new THREE.Box3().setFromObject(obj);
      const center = box.getCenter(new THREE.Vector3());
      const size = box.getSize(new THREE.Vector3());
      const radius = Math.max(size.x, size.y, size.z) * 0.58;

      const camera = new THREE.OrthographicCamera(
        -radius,
        radius,
        radius,
        -radius,
        0.1,
        60,
      );
      camera.position.set(
        center.x,
        center.y + Math.sin(pitch) * dist,
        center.z + Math.cos(pitch) * dist,
      );
      camera.lookAt(center);
      camera.updateMatrixWorld(true);

      renderer.render(scene, camera);
      sc.drawImage(renderer.domElement, i * frameSize, 0);
      scene.remove(obj);
    }

    results[`portraits-${team}.png`] = {
      dataUrl: sheet.toDataURL("image/png"),
      frameSize,
      count: PORTRAIT_BUILDERS.length,
    };
  }

  renderer.dispose();
  window.__PORTRAITS_RESULT__ = results;
}

run().catch((err) => console.error(err));
