import * as THREE from "https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js";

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

  const lanes = [-5.4, 0, 5.4];
  function makeCar(color, isPlayer = false) {
    const car = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.62, 3.8), material(color, 0.38));
    body.position.y = 0.72;
    body.castShadow = true;
    car.add(body);

    const hood = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.2, 1.05), material(color, 0.36));
    hood.position.set(0, 1.02, 1.12);
    car.add(hood);

    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.68, 1.9), glass);
    cabin.position.set(0, 1.34, -0.12);
    cabin.castShadow = true;
    car.add(cabin);

    for (const x of [-0.98, 0.98]) {
      for (const z of [-1.2, 1.2]) {
        const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.39, 0.39, 0.23, 14), dark);
        wheel.rotation.z = Math.PI / 2;
        wheel.position.set(x, 0.43, z);
        car.add(wheel);
      }
    }

    const lampMaterial = new THREE.MeshStandardMaterial({
      color: isPlayer ? 0xfff0b0 : 0xffe4b0,
      emissive: isPlayer ? 0x332000 : 0x211000
    });
    for (const x of [-0.62, 0.62]) {
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.16, 0.06), lampMaterial);
      lamp.position.set(x, 0.82, 1.93);
      car.add(lamp);
    }
    return car;
  }

  const player = makeCar(0x16734c, true);
  player.position.set(0, 0, 5);
  scene.add(player);

  const traffic = [];
  const colors = [0xd8d8d0, 0x253d79, 0xb52f25, 0xd3ad35, 0x25282a, 0xeeeeea, 0x6c7778];
  for (let i = 0; i < 12; i++) {
    const lane = i % 3;
    const car = makeCar(colors[i % colors.length]);
    car.position.set(lanes[lane], 0, -34 - Math.floor(i / 3) * 48 - (i % 3) * 13);
    car.userData.lane = lane;
    car.userData.targetLane = lane;
    car.userData.cruiseSpeed = 17 + (i % 5) * 2.2;
    car.userData.speed = car.userData.cruiseSpeed;
    car.userData.changeCooldown = 1.5 + (i % 4) * 1.1;
    car.userData.phase = i * 0.7;
    scene.add(car);
    traffic.push(car);
  }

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
      car.position.set(lanes[lane], 0, -34 - Math.floor(i / 3) * 48 - (i % 3) * 13);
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
