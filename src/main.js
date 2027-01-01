import * as THREE from "https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js";
import { GLTFLoader } from "https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/loaders/GLTFLoader.js";

const root = document.querySelector("#game");
const speedLabel = document.querySelector("#speed");
const statusLabel = document.querySelector("#status");
const errorLabel = document.querySelector("#error");

try {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x9bb6c0);
  scene.fog = new THREE.Fog(0x9bb6c0, 85, 260);

  const camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.1, 600);
  camera.position.set(0, 6.5, 12);
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  renderer.setSize(innerWidth, innerHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  root.prepend(renderer.domElement);

  scene.add(new THREE.HemisphereLight(0xe4f3ff, 0x59634b, 2));
  const sun = new THREE.DirectionalLight(0xfff0d2, 2.1);
  sun.position.set(-18, 28, 12);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  scene.add(sun);

  const material = (color, roughness = 0.82) => new THREE.MeshStandardMaterial({ color, roughness });
  const asphalt = material(0x343a3a);
  const lanePaint = material(0xe8e4d5);
  const grass = material(0x687c52);
  const dark = material(0x15191a);
  const glass = new THREE.MeshStandardMaterial({ color: 0x263b40, roughness: 0.28, metalness: 0.12 });
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(700, 700), grass);
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.14;
  ground.receiveShadow = true;
  scene.add(ground);

  // Subtle procedural asphalt grain, generated locally (no external texture dependency).
  const roadCanvas = document.createElement("canvas");
  roadCanvas.width = 256; roadCanvas.height = 256;
  const roadCtx = roadCanvas.getContext("2d");
  roadCtx.fillStyle = "#343a3a"; roadCtx.fillRect(0, 0, 256, 256);
  let grain = 9137;
  for (let i = 0; i < 2600; i++) {
    grain = (grain * 1664525 + 1013904223) >>> 0;
    const x = grain % 256;
    grain = (grain * 1664525 + 1013904223) >>> 0;
    const y = grain % 256;
    const shade = 48 + (grain % 48);
    roadCtx.fillStyle = `rgba(${shade},${shade + 3},${shade + 3},0.22)`;
    roadCtx.fillRect(x, y, 1 + (grain % 2), 1);
  }
  const roadTexture = new THREE.CanvasTexture(roadCanvas);
  roadTexture.wrapS = roadTexture.wrapT = THREE.RepeatWrapping;
  roadTexture.repeat.set(2, 24);
  roadTexture.colorSpace = THREE.SRGBColorSpace;
  asphalt.map = roadTexture;
  asphalt.roughness = 0.96;
  const road = new THREE.Mesh(new THREE.PlaneGeometry(17, 500), asphalt);
  road.rotation.x = -Math.PI / 2;
  road.position.z = -170;
  road.receiveShadow = true;
  scene.add(road);

  const laneMarks = [];
  for (let z = 55; z > -430; z -= 14) {
    for (const x of [-2.8, 2.8]) {
      const mark = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.025, 6.5), lanePaint);
      mark.position.set(x, 0.02, z);
      scene.add(mark);
      laneMarks.push(mark);
    }
  }

  for (const x of [-8.35, 8.35]) {
    const edge = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.05, 500), lanePaint);
    edge.position.set(x, 0.03, -170);
    scene.add(edge);
  }

  // Guardrails and regularly spaced roadside posts add depth without heavy assets.
  const roadside = [];
  for (const side of [-1, 1]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.42, 500), material(0x9a9c96, 0.55));
    rail.position.set(side * 9.1, 0.52, -170);
    scene.add(rail);
    for (let z = 45; z > -430; z -= 24) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.9, 0.16), material(0xd2d0c4));
      post.position.set(side * 9.1, 0.35, z);
      scene.add(post);
      roadside.push(post);
    }
  }


  // Algerian highway scenery: palms, low roadside buildings and bilingual signs.
  const scenery = [];
  function addPalm(x, z, scale = 1) {
    const tree = new THREE.Group();
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.13 * scale, 0.2 * scale, 3.1 * scale, 7), material(0x806044));
    trunk.position.y = 1.55 * scale;
    tree.add(trunk);
    for (let i = 0; i < 7; i++) {
      const angle = (i / 7) * Math.PI * 2;
      const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.22 * scale, 2.1 * scale, 5), material(0x315f3c));
      leaf.position.set(Math.cos(angle) * 0.65 * scale, 3.05 * scale, Math.sin(angle) * 0.65 * scale);
      leaf.rotation.z = Math.cos(angle) * 0.9;
      leaf.rotation.x = Math.sin(angle) * 0.9;
      tree.add(leaf);
    }
    tree.position.set(x, 0, z);
    scene.add(tree);
    scenery.push(tree);
  }
  function addRoadSign(x, z, title, subtitle, side) {
    const sign = new THREE.Group();
    const pole = new THREE.Mesh(new THREE.BoxGeometry(0.16, 3.1, 0.16), material(0xb7b9b1));
    pole.position.y = 1.55;
    sign.add(pole);
    const canvas = document.createElement("canvas");
    canvas.width = 512; canvas.height = 220;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#12613f"; ctx.fillRect(0, 0, 512, 220);
    ctx.strokeStyle = "#f0d77d"; ctx.lineWidth = 9; ctx.strokeRect(7, 7, 498, 206);
    ctx.fillStyle = "#fff"; ctx.textAlign = "center"; ctx.font = "bold 48px Tahoma";
    ctx.fillText(title, 256, 92);
    ctx.font = "bold 30px Arial"; ctx.fillText(subtitle, 256, 155);
    const texture = new THREE.CanvasTexture(canvas);
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 1.8), new THREE.MeshStandardMaterial({ map: texture, roughness: 0.7 }));
    panel.position.y = 3.0;
    panel.rotation.y = side < 0 ? Math.PI : 0;
    sign.add(panel);
    sign.position.set(x, 0, z);
    scene.add(sign);
    scenery.push(sign);
  }
  for (let z = 38, i = 0; z > -420; z -= 34, i++) {
    addPalm(-13.5 - (i % 2) * 2.5, z, 0.85 + (i % 3) * 0.12);
    addPalm(13.5 + (i % 2) * 2.5, z - 15, 0.8 + (i % 4) * 0.1);
  }
  addRoadSign(-12.4, -62, "الجزائر", "ALGER", -1);
  addRoadSign(12.4, -180, "وهران", "ORAN", 1);
  addRoadSign(-12.4, -310, "الطريق السيار", "AUTOROUTE", -1);

  const lanes = [-5.4, 0, 5.4];
  function makeCar(color, isPlayer = false, modelIndex = 0) {
    const car = new THREE.Group();
    const profiles = [
      { name: "Renault Symbol", width: 1.9, length: 3.9, cabinW: 1.48, cabinH: 0.67, cabinL: 1.85, cabinY: 1.34, hoodL: 1.12 },
      { name: "Peugeot 208", width: 1.84, length: 3.65, cabinW: 1.48, cabinH: 0.69, cabinL: 1.72, cabinY: 1.34, hoodL: 0.9 },
      { name: "Dacia Logan", width: 1.92, length: 4.05, cabinW: 1.5, cabinH: 0.69, cabinL: 1.9, cabinY: 1.34, hoodL: 1.2 },
      { name: "Hyundai Accent", width: 1.88, length: 3.95, cabinW: 1.48, cabinH: 0.68, cabinL: 1.86, cabinY: 1.34, hoodL: 1.12 },
      { name: "Volkswagen Golf", width: 1.88, length: 3.7, cabinW: 1.52, cabinH: 0.76, cabinL: 2.05, cabinY: 1.39, hoodL: 0.88 },
      { name: "Peugeot 301", width: 1.92, length: 4.08, cabinW: 1.48, cabinH: 0.67, cabinL: 1.86, cabinY: 1.34, hoodL: 1.18 },
      { name: "Renault Clio", width: 1.84, length: 3.62, cabinW: 1.5, cabinH: 0.72, cabinL: 1.95, cabinY: 1.37, hoodL: 0.82 },
      { name: "Dacia Sandero", width: 1.9, length: 3.8, cabinW: 1.52, cabinH: 0.77, cabinL: 2.05, cabinY: 1.4, hoodL: 0.88 },
      { name: "SUV", width: 2.02, length: 4.05, cabinW: 1.62, cabinH: 0.88, cabinL: 2.12, cabinY: 1.48, hoodL: 1.0 },
      { name: "Compact hatchback", width: 1.82, length: 3.55, cabinW: 1.48, cabinH: 0.76, cabinL: 2.08, cabinY: 1.39, hoodL: 0.76 }
    ];
    const profile = profiles[modelIndex % profiles.length];
    car.userData.modelName = profile.name;
    // Beveled body shell: rounded corners catch highlights more naturally than a box.
    const shellShape = new THREE.Shape();
    const halfW = profile.width / 2;
    const bodyH = 0.64;
    const radius = 0.18;
    shellShape.moveTo(-halfW + radius, 0);
    shellShape.lineTo(halfW - radius, 0);
    shellShape.quadraticCurveTo(halfW, 0, halfW, radius);
    shellShape.lineTo(halfW, bodyH - radius);
    shellShape.quadraticCurveTo(halfW, bodyH, halfW - radius, bodyH);
    shellShape.lineTo(-halfW + radius, bodyH);
    shellShape.quadraticCurveTo(-halfW, bodyH, -halfW, bodyH - radius);
    shellShape.lineTo(-halfW, radius);
    shellShape.quadraticCurveTo(-halfW, 0, -halfW + radius, 0);
    const shellGeometry = new THREE.ExtrudeGeometry(shellShape, {
      depth: profile.length - 0.24, bevelEnabled: true, bevelSegments: 3,
      steps: 1, bevelSize: 0.055, bevelThickness: 0.055, curveSegments: 5
    });
    shellGeometry.translate(0, 0.42, -(profile.length - 0.24) / 2);
    const body = new THREE.Mesh(shellGeometry, new THREE.MeshStandardMaterial({
      color, roughness: 0.28, metalness: 0.24
    }));
    body.castShadow = true;
    body.receiveShadow = true;
    car.add(body);

    const hood = new THREE.Mesh(new THREE.BoxGeometry(profile.width * 0.94, 0.2, profile.hoodL), material(color, 0.32));
    hood.position.set(0, 1.05, profile.length * 0.34);
    car.add(hood);

    const cabin = new THREE.Mesh(new THREE.BoxGeometry(profile.cabinW, profile.cabinH, profile.cabinL), glass);
    cabin.position.set(0, profile.cabinY, -0.12);
    cabin.castShadow = true;
    car.add(cabin);

    // Side window strips and mirrors make each silhouette read more clearly.
    for (const side of [-1, 1]) {
      const sideWindow = new THREE.Mesh(new THREE.BoxGeometry(0.045, profile.cabinH * 0.72, profile.cabinL * 0.82), glass);
      sideWindow.position.set(side * (profile.cabinW / 2 + 0.012), profile.cabinY + 0.015, -0.12);
      car.add(sideWindow);
      const mirrorStem = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.09, 0.12), material(color, 0.4));
      mirrorStem.position.set(side * (profile.width / 2 + 0.12), 1.13, 0.62);
      car.add(mirrorStem);
      const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.16, 0.22), material(color, 0.35));
      mirror.position.set(side * (profile.width / 2 + 0.2), 1.18, 0.62);
      car.add(mirror);
    }

    // Distinct front fascia: grille, lower intake and a strong bumper.
    const grille = new THREE.Mesh(new THREE.BoxGeometry(profile.width * 0.43, 0.2, 0.07), material(0x111719, 0.48));
    grille.position.set(0, 0.72, profile.length / 2 + 0.025);
    car.add(grille);
    const bumper = new THREE.Mesh(new THREE.BoxGeometry(profile.width * 0.94, 0.2, 0.16), material(0x202728, 0.5));
    bumper.position.set(0, 0.48, profile.length / 2 + 0.04);
    car.add(bumper);
    const rearBumper = new THREE.Mesh(new THREE.BoxGeometry(profile.width * 0.94, 0.18, 0.14), material(0x202728, 0.5));
    rearBumper.position.set(0, 0.48, -profile.length / 2 - 0.03);
    car.add(rearBumper);

    const wheelX = profile.width * 0.51;
    const wheelZ = profile.length * 0.32;
    for (const x of [-wheelX, wheelX]) {
      for (const z of [-wheelZ, wheelZ]) {
        const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.37, 0.37, 0.24, 20), dark);
        tire.rotation.z = Math.PI / 2;
        tire.position.set(x, 0.43, z);
        tire.castShadow = true;
        car.add(tire);
        const rim = new THREE.Mesh(
          new THREE.CylinderGeometry(0.205, 0.205, 0.252, 16),
          new THREE.MeshStandardMaterial({ color: 0xaeb6b8, metalness: 0.82, roughness: 0.25 })
        );
        rim.rotation.z = Math.PI / 2;
        rim.position.set(x * 1.012, 0.43, z);
        car.add(rim);
        const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.258, 12), material(0x343b3d, 0.35));
        hub.rotation.z = Math.PI / 2;
        hub.position.set(x * 1.02, 0.43, z);
        car.add(hub);
      }
    }

    const lampMaterial = new THREE.MeshStandardMaterial({
      color: isPlayer ? 0xfff0b0 : 0xffe4b0,
      emissive: isPlayer ? 0x332000 : 0x211000
    });
    for (const x of [-profile.width * 0.34, profile.width * 0.34]) {
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.17, 0.07), lampMaterial);
      lamp.position.set(x, 0.88, profile.length / 2 + 0.045);
      car.add(lamp);
      const tail = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.17, 0.06), material(0x9d1f1b, 0.4));
      tail.position.set(x, 0.84, -profile.length / 2 - 0.04);
      car.add(tail);
    }
    return car;
  }

  const player = makeCar(0x16734c, true, 0);
  player.position.set(0, 0, 5);
  scene.add(player);

  const traffic = [];
  const colors = [0xd8d8d0, 0x253d79, 0xb52f25, 0xd3ad35, 0x25282a, 0xeeeeea, 0x6c7778, 0x174f3a, 0x8d8f91, 0x6b3027, 0xc4c7c5, 0x273b4d];
  const algerianModels = ["Renault Symbol", "Peugeot 208", "Dacia Logan", "Hyundai Accent", "Volkswagen Golf", "Peugeot 301", "Renault Clio", "Dacia Sandero", "SUV", "Compact hatchback"];
  for (let i = 0; i < 24; i++) {
    const lane = i % 3;
    const modelIndex = i % algerianModels.length;
    const car = makeCar(colors[i % colors.length], false, modelIndex);
    car.position.set(lanes[lane], 0, -34 - Math.floor(i / 3) * 38 - (i % 3) * 13);
    car.userData.displayName = algerianModels[modelIndex];
    car.userData.lane = lane;
    car.userData.targetLane = lane;
    car.userData.cruiseSpeed = 17 + (i % 5) * 2.2;
    car.userData.speed = car.userData.cruiseSpeed;
    car.userData.changeCooldown = 1.5 + (i % 4) * 1.1;
    car.userData.phase = i * 0.7;
    scene.add(car);
    traffic.push(car);
  }

  // Load a genuine textured CC0 vehicle mesh. Procedural cars remain as a safe fallback
  // if the external asset cannot be reached or the browser is offline.
  const REAL_CAR_MODEL_URL = "https://cdn.mint.gg/owned-artifacts/a60a5a2cef62fb81063937cdadca51d8dce06bd6f2336c466f22bbfd9282a922";
  const realCarLoader = new GLTFLoader();
  function installRealModel(template, car, paintColor) {
    const model = template.clone(true);
    const bounds = new THREE.Box3().setFromObject(model);
    const size = new THREE.Vector3();
    bounds.getSize(size);
    // Normalize the longest horizontal axis to the game's forward Z axis.
    if (size.x > size.z) model.rotation.y = Math.PI / 2;
    model.updateMatrixWorld(true);
    const normalizedBounds = new THREE.Box3().setFromObject(model);
    const normalizedSize = new THREE.Vector3();
    normalizedBounds.getSize(normalizedSize);
    const scale = 4.05 / Math.max(normalizedSize.z, 0.001);
    model.scale.setScalar(scale);
    model.updateMatrixWorld(true);
    const scaledBounds = new THREE.Box3().setFromObject(model);
    const center = new THREE.Vector3();
    scaledBounds.getCenter(center);
    model.position.x -= center.x;
    model.position.z -= center.z;
    model.position.y -= scaledBounds.min.y;
    model.traverse((node) => {
      if (!node.isMesh) return;
      node.castShadow = true;
      node.receiveShadow = true;
      if (node.material) {
        const sourceMaterials = Array.isArray(node.material) ? node.material : [node.material];
        const tinted = sourceMaterials.map((sourceMaterial) => {
          const copy = sourceMaterial.clone();
          if (copy.color) copy.color.multiply(new THREE.Color(paintColor));
          copy.roughness = Math.min(copy.roughness ?? 0.5, 0.48);
          return copy;
        });
        node.material = Array.isArray(node.material) ? tinted : tinted[0];
      }
    });
    while (car.children.length) car.remove(car.children[0]);
    car.add(model);
    car.userData.usingRealModel = true;
  }
  realCarLoader.load(
    REAL_CAR_MODEL_URL,
    (gltf) => {
      const template = gltf.scene;
      installRealModel(template, player, 0xffffff);
      for (const car of traffic) {
        const color = colors[traffic.indexOf(car) % colors.length];
        installRealModel(template, car, color);
      }
      console.info("DZ DRIVE: CC0 realistic vehicle model loaded.");
    },
    undefined,
    (error) => console.warn("DZ DRIVE: realistic model unavailable; using procedural fallback.", error)
  );

  const keys = new Set();
  addEventListener("keydown", (event) => {
    const key = event.key.toLowerCase();
    if (["arrowleft", "arrowright", "arrowup", "arrowdown", " "].includes(key)) event.preventDefault();
    keys.add(key);
  });
  addEventListener("keyup", (event) => keys.delete(event.key.toLowerCase()));
  addEventListener("blur", () => keys.clear());

  let speed = 0;
  let elapsed = 0;
  let collisionCooldown = 0;
  document.querySelector("#reset").addEventListener("click", () => {
    player.position.x = 0;
    player.rotation.z = 0;
    speed = 0;
    for (let i = 0; i < traffic.length; i++) {
      const car = traffic[i];
      const lane = i % 3;
      car.userData.lane = lane;
      car.userData.targetLane = lane;
      car.userData.speed = car.userData.cruiseSpeed;
      car.userData.changeCooldown = 1.5 + (i % 4);
      car.position.set(lanes[lane], 0, -34 - Math.floor(i / 3) * 38 - (i % 3) * 13);
    }
    statusLabel.textContent = "جاهز للانطلاق";
  });

  // A lane change is allowed only when the destination lane has safe space
  // both ahead and behind. Cars return to their lane after passing slower traffic.
  function laneIsClear(car, laneIndex) {
    const x = lanes[laneIndex];
    return traffic.every((other) => {
      if (other === car || Math.abs(other.position.x - x) > 1.65) return true;
      return Math.abs(other.position.z - car.position.z) > 17;
    }) && !(Math.abs(player.position.x - x) < 1.65 && Math.abs(player.position.z - car.position.z) < 19);
  }

  function chooseLane(car) {
    const current = car.userData.lane;
    let blocker = null;
    for (const other of traffic) {
      if (other === car || Math.abs(other.position.x - lanes[current]) > 1.65) continue;
      const gap = car.position.z - other.position.z;
      if (gap > 0 && gap < 24 && other.userData.speed < car.userData.cruiseSpeed - 1.5) {
        if (!blocker || gap < blocker.gap) blocker = { other, gap };
      }
    }

    if (blocker) {
      const choices = [current - 1, current + 1]
        .filter((index) => index >= 0 && index < lanes.length && laneIsClear(car, index))
        .sort((a, b) => Math.abs(a - 1) - Math.abs(b - 1));
      if (choices.length) {
        car.userData.targetLane = choices[0];
        car.userData.speed = Math.min(car.userData.cruiseSpeed + 2.5, blocker.other.userData.speed + 5);
        car.userData.changeCooldown = 3.2;
      } else {
        car.userData.speed = Math.max(10, blocker.other.userData.speed + 1);
      }
    } else if (current !== car.userData.targetLane && laneIsClear(car, current)) {
      car.userData.targetLane = current;
    } else if (current === car.userData.targetLane) {
      car.userData.speed = THREE.MathUtils.damp(car.userData.speed, car.userData.cruiseSpeed, 1.4, 0.1);
    }
  }

  const clock = new THREE.Clock();
  function animate() {
    requestAnimationFrame(animate);
    const dt = Math.min(clock.getDelta(), 0.04);
    elapsed += dt;
    collisionCooldown = Math.max(0, collisionCooldown - dt);

    const accelerating = keys.has("arrowup") || keys.has("w");
    const braking = keys.has("arrowdown") || keys.has("s");
    const left = keys.has("arrowleft") || keys.has("a");
    const right = keys.has("arrowright") || keys.has("d");
    speed += (accelerating ? 38 : -12) * dt;
    if (braking) speed -= 55 * dt;
    speed = THREE.MathUtils.clamp(speed, 0, 190);

    const steering = (left ? 1 : 0) - (right ? 1 : 0);
    player.position.x = THREE.MathUtils.clamp(player.position.x + steering * (4.2 + speed * 0.035) * dt, -6.4, 6.4);
    player.rotation.z = THREE.MathUtils.damp(player.rotation.z, -steering * 0.1, 7, dt);
    const playerSpeed = speed / 3.6;

    for (const mark of laneMarks) {
      mark.position.z += playerSpeed * dt;
      if (mark.position.z > 32) mark.position.z -= 490;
    }
    for (const post of roadside) {
      post.position.z += playerSpeed * dt;
      if (post.position.z > 32) post.position.z -= 490;
    }
    for (const item of scenery) {
      item.position.z += playerSpeed * dt;
      if (item.position.z > 42) item.position.z -= 490;
    }

    for (const car of traffic) {
      car.userData.changeCooldown -= dt;
      if (car.userData.changeCooldown <= 0) {
        chooseLane(car);
        car.userData.changeCooldown = 1.2;
      }
      const targetX = lanes[car.userData.targetLane];
      car.position.x = THREE.MathUtils.damp(car.position.x, targetX, 1.9, dt);
      if (Math.abs(car.position.x - targetX) < 0.12) car.userData.lane = car.userData.targetLane;

      const relativeSpeed = playerSpeed - car.userData.speed;
      car.position.z += relativeSpeed * dt;
      if (car.position.z > 28) {
        const farthest = Math.min(...traffic.map((item) => item.position.z));
        const lane = Math.floor(Math.random() * lanes.length);
        car.position.set(lanes[lane], 0, farthest - 48 - Math.random() * 25);
        car.userData.lane = lane;
        car.userData.targetLane = lane;
        car.userData.speed = car.userData.cruiseSpeed;
        car.userData.changeCooldown = 2 + Math.random() * 2;
      }

      if (collisionCooldown === 0 &&
          Math.abs(car.position.z - player.position.z) < 2.9 &&
          Math.abs(car.position.x - player.position.x) < 1.75) {
        speed = Math.max(0, speed - 48);
        collisionCooldown = 1.1;
        statusLabel.textContent = "انتبه! اصطدام — خفّف السرعة";
      }
    }

    if (collisionCooldown === 0) {
      if (speed < 1) statusLabel.textContent = "جاهز للانطلاق";
      else if (speed > 130) statusLabel.textContent = "سرعة مرتفعة — انتبه للطريق";
      else statusLabel.textContent = "الطريق السريع الجزائري";
    }

    speedLabel.textContent = Math.round(speed);
    camera.position.x = THREE.MathUtils.damp(camera.position.x, player.position.x * 0.35, 3, dt);
    camera.lookAt(player.position.x * 0.2, 0.8, -8);
    renderer.render(scene, camera);
  }

  requestAnimationFrame(animate);
  addEventListener("resize", () => {
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight);
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  });
} catch (error) {
  errorLabel.textContent = "تعذر تشغيل اللعبة: " + error.message;
  console.error(error);
}
