import * as THREE from "three";
import { GLTFLoader } from "https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/loaders/GLTFLoader.js";

const root = document.querySelector("#game");
const speedLabel = document.querySelector("#speed");
const speedNeedle = document.querySelector("#speed-needle");
const statusLabel = document.querySelector("#status");
const errorLabel = document.querySelector("#error");
const distanceLabel = document.querySelector("#distance");
const overtakesLabel = document.querySelector("#overtakes");
const boostFill = document.querySelector("#boost-fill");
const boostValue = document.querySelector("#boost-value");
const pauseButton = document.querySelector("#pause");
const cameraButton = document.querySelector("#camera-toggle");
const weatherButton = document.querySelector("#weather-toggle");
const hornButton = document.querySelector("#horn");
const routeMapElement = document.querySelector("#route-map");
let routeMap = null;
let routePlayerMarker = null;

try {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x9bb6c0);
  scene.fog = new THREE.Fog(0x9bb6c0, 85, 260);
  let nightMode = false;
  let hoodCamera = false;

  const camera = new THREE.PerspectiveCamera(58, innerWidth / innerHeight, 0.2, 420);
  camera.position.set(0, 6.5, 12);
  camera.lookAt(0, 0.8, -8);
  const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: "high-performance", stencil: false, depth: true });
  // Adaptive internal resolution for integrated GPUs (e.g. Radeon Vega).
  // CSS size stays native; only the render buffer scales to protect frame time.
  let renderScale = Math.min(devicePixelRatio || 1, 0.88);
  let fpsSampleTime = 0;
  let fpsSampleFrames = 0;
  let lastResolutionChange = 0;
  renderer.setPixelRatio(renderScale);
  renderer.setSize(innerWidth, innerHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  renderer.shadowMap.enabled = false;
  renderer.shadowMap.type = THREE.BasicShadowMap;
  root.prepend(renderer.domElement);
  // Stable direct renderer: external post-processing modules are intentionally
  // disabled until the base scene is confirmed visible on the target browser.
  function renderFrame() {
    renderer.render(scene, camera);
  }

  // Full lighting matrix: hemisphere base, warm key, cool fill and subtle rim.
  const ambientFill = new THREE.AmbientLight(0xb9d8ff, 0.12);
  scene.add(ambientFill);
  const skyHemisphere = new THREE.HemisphereLight(0x9fc9f2, 0x536273, 0.92);
  scene.add(skyHemisphere);
  const coolFill = new THREE.DirectionalLight(0x9fcaff, 0.48);
  coolFill.position.set(38, 22, 34);
  scene.add(coolFill);
  const warmRim = new THREE.DirectionalLight(0xffb878, 0.24);
  warmRim.position.set(-28, 15, -38);
  scene.add(warmRim);
  const sun = new THREE.DirectionalLight(0xffd1a0, 0.35);
  sun.position.set(38, -12, -310);
  sun.castShadow = false;
  sun.shadow.mapSize.set(512, 512);
  sun.shadow.radius = 3.2;
  sun.shadow.camera.left = -90; sun.shadow.camera.right = 90;
  sun.shadow.camera.top = 90; sun.shadow.camera.bottom = -90;
  sun.shadow.bias = -0.00018;
  sun.shadow.normalBias = 0.025;
  scene.add(sun);

  // Physically-inspired Rayleigh + Mie sky scattering. The sun begins just
  // below the forward horizon and rises gradually as race time advances.
  const skyUniforms = {
    sunDirection: { value: new THREE.Vector3(0.08, -0.035, -1).normalize() },
    sunElevation: { value: -0.035 },
    sunAzimuth: { value: 0.08 },
    timeOfDay: { value: 0 }
  };
  const skyMaterial = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: skyUniforms,
    vertexShader: `
      varying vec3 vWorldDirection;
      void main() {
        vec4 worldPosition = modelMatrix * vec4(position, 1.0);
        vWorldDirection = normalize(worldPosition.xyz - cameraPosition);
        gl_Position = projectionMatrix * viewMatrix * worldPosition;
      }
    `,
    fragmentShader: `
      varying vec3 vWorldDirection;
      uniform vec3 sunDirection;
      uniform float sunElevation;
      uniform float sunAzimuth;
      uniform float timeOfDay;
      const float PI = 3.14159265359;
      void main() {
        vec3 ray = normalize(vWorldDirection);
        float mu = clamp(dot(ray, sunDirection), -1.0, 1.0);
        float rayleighPhase = 0.75 * (1.0 + mu * mu);
        float g = 0.78;
        float miePhase = (1.0 - g*g) / (4.0*PI*pow(max(1.0 + g*g - 2.0*g*mu, 0.001), 1.5));
        float height = max(ray.y, 0.0);
        float horizon = exp(-abs(ray.y) * 5.2);
        vec3 betaR = vec3(0.0058, 0.0135, 0.0331);
        vec3 betaM = vec3(0.021, 0.018, 0.014);
        float opticalDepth = 1.0 / max(height + 0.035, 0.035);
        vec3 transmittance = exp(-(betaR * opticalDepth * 0.72 + betaM * opticalDepth * 0.16));
        vec3 blueSky = vec3(0.20, 0.43, 0.72) * rayleighPhase * (1.0 - exp(-height * 3.4));
        vec3 warmSun = vec3(1.0, 0.47, 0.19) * (rayleighPhase * 0.34 + miePhase * 2.2);
        float sunGlow = exp(-pow(1.0 - max(mu, 0.0), 2.0) * 180.0);
        // Align the warm horizon with the sun's actual horizontal direction.
        float sunHorizontalAlignment = ray.x * sin(sunAzimuth) - ray.z * cos(sunAzimuth);
        float warmBand = horizon * exp(-pow(1.0 - sunHorizontalAlignment, 2.0) * 8.0);
        vec3 horizonWarm = vec3(1.0, 0.43, 0.20) * warmBand * (0.18 + 0.72 * (1.0 - smoothstep(-0.12, 0.22, sunElevation)));
        vec3 colour = blueSky * transmittance + vec3(0.36,0.52,0.72) * horizon * 0.22;
        colour += warmSun * sunGlow * (0.22 + 0.72 * horizon);
        colour += horizonWarm;
        colour += vec3(1.0,0.72,0.43) * sunGlow * 1.25;
        // Soft high-altitude cloud streaks: low-cost directional procedural layer.
        float cloudWaveA = sin(ray.x * 17.0 + ray.z * 8.0 + sin(ray.z * 4.0) * 1.4);
        float cloudWaveB = sin(ray.x * 31.0 - ray.z * 13.0 + ray.y * 5.0);
        float cloudField = cloudWaveA * 0.58 + cloudWaveB * 0.22 + sin(ray.z * 23.0 + ray.x * 9.0) * 0.20;
        float cloudHorizon = exp(-abs(ray.y - 0.16) * 4.0);
        float cloudCoverage = smoothstep(0.46, 0.88, cloudField) * cloudHorizon * 0.24;
        colour = mix(colour, vec3(0.82,0.86,0.90), cloudCoverage);
        colour = pow(max(colour, vec3(0.0)), vec3(0.96));
        gl_FragColor = vec4(colour, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  });
  const skyDome = new THREE.Mesh(new THREE.SphereGeometry(480, 48, 24), skyMaterial);
  scene.add(skyDome);
  const sunDiscMaterial = new THREE.MeshBasicMaterial({ color: 0xffd5a1, fog: false });
  const sunDisc = new THREE.Mesh(new THREE.SphereGeometry(5.5, 24, 16), sunDiscMaterial);
  sunDisc.position.set(38, -12, -310);
  scene.add(sunDisc);
  // Lightweight studio-like environment map: gives PBR clearcoat real highlights
  // without a costly real-time cube-camera render.
  const envCanvas=document.createElement("canvas");
  envCanvas.width=512; envCanvas.height=256;
  const envCtx=envCanvas.getContext("2d");
  const envGradient=envCtx.createLinearGradient(0,0,0,256);
  envGradient.addColorStop(0,"#6d8295");
  envGradient.addColorStop(0.34,"#b9c9d1");
  envGradient.addColorStop(0.48,"#f4e6cf");
  envGradient.addColorStop(0.56,"#ffffff");
  envGradient.addColorStop(0.64,"#b6c3c7");
  envGradient.addColorStop(1,"#35434d");
  envCtx.fillStyle=envGradient; envCtx.fillRect(0,0,512,256);
  envCtx.fillStyle="rgba(255,255,255,0.92)"; envCtx.fillRect(0,104,512,9);
  envCtx.fillStyle="rgba(255,232,195,0.7)"; envCtx.fillRect(0,118,512,5);
  const environmentTexture=new THREE.CanvasTexture(envCanvas);
  environmentTexture.mapping=THREE.EquirectangularReflectionMapping;
  environmentTexture.colorSpace=THREE.SRGBColorSpace;
  scene.environment=environmentTexture;
  scene.environmentIntensity=1.15;
  const nightAmbient = new THREE.HemisphereLight(0x253b68, 0x11151a, 0.45);
  nightAmbient.visible = false;
  scene.add(nightAmbient);

  const material = (color, roughness = 0.82) => new THREE.MeshStandardMaterial({ color, roughness });
  const asphalt = new THREE.MeshStandardMaterial({color:0x343a3a,roughness:0.96,metalness:0.025});
  const lanePaint = material(0xe8e4d5);
  const grass = material(0x687c52);
  const dark = material(0x15191a);
  const glass = new THREE.MeshStandardMaterial({ color: 0x263b40, roughness: 0.28, metalness: 0.12 });
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(700, 700), grass);
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.14;
  ground.receiveShadow = true;
  scene.add(ground);

  // Layered asphalt: fine aggregate, compacted dark patches and faint longitudinal tyre wear.
  // The texture is generated locally and stays lightweight for integrated GPUs.
  const roadCanvas = document.createElement("canvas");
  roadCanvas.width = 512; roadCanvas.height = 512;
  const roadCtx = roadCanvas.getContext("2d", { alpha: false });
  roadCtx.fillStyle = "#292e2e";
  roadCtx.fillRect(0, 0, 512, 512);
  let grain = 9137;
  const roadRand = () => {
    grain = (grain * 1664525 + 1013904223) >>> 0;
    return grain / 4294967296;
  };
  // Broad, low-contrast aggregate variation.
  for (let i = 0; i < 70; i++) {
    const x = roadRand() * 512, y = roadRand() * 512;
    const radius = 8 + roadRand() * 34;
    const shade = 35 + Math.floor(roadRand() * 17);
    roadCtx.fillStyle = `rgba(${shade},${shade + 3},${shade + 3},0.10)`;
    roadCtx.beginPath(); roadCtx.ellipse(x, y, radius * 1.8, radius, roadRand() * Math.PI, 0, Math.PI * 2); roadCtx.fill();
  }
  // Fine stone aggregate: restrained contrast avoids a noisy or gravel-like appearance.
  for (let i = 0; i < 42000; i++) {
    const x = Math.floor(roadRand() * 512), y = Math.floor(roadRand() * 512);
    const shade = 62 + Math.floor(roadRand() * 64);
    const alpha = 0.08 + roadRand() * 0.20;
    roadCtx.fillStyle = `rgba(${shade},${shade + 2},${shade + 2},${alpha})`;
    roadCtx.fillRect(x, y, roadRand() > 0.82 ? 2 : 1, 1);
  }
  // Faint wheel-track polish and old repair seams, not bright painted stripes.
  for (const x of [176, 336]) {
    const gradient = roadCtx.createLinearGradient(x - 22, 0, x + 22, 0);
    gradient.addColorStop(0, "rgba(8,12,12,0)");
    gradient.addColorStop(0.5, "rgba(8,12,12,0.13)");
    gradient.addColorStop(1, "rgba(8,12,12,0)");
    roadCtx.fillStyle = gradient; roadCtx.fillRect(x - 22, 0, 44, 512);
  }
  for (let i = 0; i < 7; i++) {
    const y = roadRand() * 512;
    roadCtx.strokeStyle = "rgba(12,15,15,0.12)";
    roadCtx.lineWidth = 1 + roadRand() * 2;
    roadCtx.beginPath(); roadCtx.moveTo(0, y); roadCtx.lineTo(512, y + (roadRand() - 0.5) * 8); roadCtx.stroke();
  }
  const roadTexture = new THREE.CanvasTexture(roadCanvas);
  roadTexture.wrapS = roadTexture.wrapT = THREE.RepeatWrapping;
  roadTexture.repeat.set(2, 24);
  roadTexture.colorSpace = THREE.SRGBColorSpace;
  roadTexture.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
  asphalt.map = roadTexture;
  asphalt.color.setHex(0x8b8f8d);
  asphalt.roughness = 0.91;
  asphalt.metalness = 0.015;

  // Subtle micro-relief and varied roughness make the road read as asphalt rather than plastic.
  const surfaceCanvas = document.createElement("canvas");
  surfaceCanvas.width = 256; surfaceCanvas.height = 256;
  const surfaceCtx = surfaceCanvas.getContext("2d");
  const surfacePixels = surfaceCtx.createImageData(256, 256);
  let surfaceSeed = 481516;
  const surfaceRand = () => {
    surfaceSeed = (surfaceSeed * 1664525 + 1013904223) >>> 0;
    return surfaceSeed / 4294967296;
  };
  const heightValues = new Float32Array(256 * 256);
  for (let i = 0; i < heightValues.length; i++) {
    const coarse = surfaceRand();
    const fine = surfaceRand();
    const valueNoise = 0.47 + coarse * 0.16 + fine * 0.12;
    heightValues[i] = valueNoise;
    const value = Math.round(valueNoise * 255);
    const p = i * 4;
    surfacePixels.data[p] = value;
    surfacePixels.data[p + 1] = value;
    surfacePixels.data[p + 2] = value;
    surfacePixels.data[p + 3] = 255;
  }
  surfaceCtx.putImageData(surfacePixels, 0, 0);
  const heightTexture = new THREE.CanvasTexture(surfaceCanvas);
  heightTexture.wrapS = heightTexture.wrapT = THREE.RepeatWrapping;
  heightTexture.repeat.set(2, 24);
  heightTexture.generateMipmaps = true;
  heightTexture.minFilter = THREE.LinearMipmapLinearFilter;
  heightTexture.magFilter = THREE.LinearFilter;
  const roughnessTexture = heightTexture.clone();
  roughnessTexture.needsUpdate = true;
  const normalCanvas = document.createElement("canvas");
  normalCanvas.width = 256; normalCanvas.height = 256;
  const normalCtx = normalCanvas.getContext("2d");
  const normalPixels = normalCtx.createImageData(256, 256);
  for (let y = 0; y < 256; y++) {
    for (let x = 0; x < 256; x++) {
      const left = heightValues[y * 256 + ((x + 255) % 256)];
      const right = heightValues[y * 256 + ((x + 1) % 256)];
      const up = heightValues[((y + 255) % 256) * 256 + x];
      const down = heightValues[((y + 1) % 256) * 256 + x];
      const nx = (left - right) * 0.8;
      const ny = (up - down) * 0.8;
      const length = Math.hypot(nx, ny, 1) || 1;
      const p = (y * 256 + x) * 4;
      normalPixels.data[p] = Math.round((nx / length * 0.5 + 0.5) * 255);
      normalPixels.data[p + 1] = Math.round((ny / length * 0.5 + 0.5) * 255);
      normalPixels.data[p + 2] = Math.round((1 / length * 0.5 + 0.5) * 255);
      normalPixels.data[p + 3] = 255;
    }
  }
  normalCtx.putImageData(normalPixels, 0, 0);
  const roadNormalTexture = new THREE.CanvasTexture(normalCanvas);
  roadNormalTexture.wrapS = roadNormalTexture.wrapT = THREE.RepeatWrapping;
  roadNormalTexture.repeat.set(2, 24);
  const metalnessTexture = heightTexture.clone();
  metalnessTexture.needsUpdate = true;
  metalnessTexture.repeat.set(2, 24);
  metalnessTexture.colorSpace = THREE.NoColorSpace;
  asphalt.bumpMap = heightTexture;
  asphalt.bumpScale = 0.012;
  asphalt.roughnessMap = roughnessTexture;
  asphalt.normalMap = roadNormalTexture;
  asphalt.normalScale.set(0.12, 0.12);
  asphalt.metalnessMap = metalnessTexture;
  asphalt.metalness = 0.015;
  asphalt.envMapIntensity = 0.32;
  // A gently winding highway, built as a subdivided mesh so the bend is real geometry.
  // Curved highway centerline; roadYaw aligns markings and barriers to its tangent.
  // Wider S-bends: a stronger primary curve plus a shorter secondary wave creates visible, smooth highway turns.
  const roadCenterX = (z) => 13.5 * Math.sin((z + 28) * (Math.PI * 2 / 390)) + 5.2 * Math.sin((z - 12) * (Math.PI * 4 / 390));
  const roadYaw = (z) => Math.atan2(roadCenterX(z + 1) - roadCenterX(z - 1), 2);
  const roadPositions = [];
  const roadUvs = [];
  const roadIndices = [];
  const roadStart = 82, roadEnd = -1800, roadStep = 4;
  let roadRow = 0;
  for (let z = roadStart; z >= roadEnd; z -= roadStep, roadRow++) {
    const center = roadCenterX(z);
    roadPositions.push(center - 8.5, 0, z, center + 8.5, 0, z);
    const v = (roadStart - z) / 18;
    roadUvs.push(0, v, 1, v);
    if (roadRow > 0) {
      const a = (roadRow - 1) * 2, b = a + 1, c = roadRow * 2, d = c + 1;
      roadIndices.push(a, b, c, b, d, c);
    }
  }
  const roadGeometry = new THREE.BufferGeometry();
  roadGeometry.setAttribute("position", new THREE.Float32BufferAttribute(roadPositions, 3));
  roadGeometry.setAttribute("uv", new THREE.Float32BufferAttribute(roadUvs, 2));
  roadGeometry.setIndex(roadIndices);
  roadGeometry.computeVertexNormals();
  roadGeometry.computeBoundingSphere();
  asphalt.side = THREE.DoubleSide;
  const road = new THREE.Mesh(roadGeometry, asphalt);
  road.frustumCulled = false;
  road.receiveShadow = true;
  scene.add(road);
  // Lightweight wet-road patches. Keep the base renderer independent of Reflector addons.
  const puddleReflectors = [];
  for (const [x,z,w,h] of [[-11.8,-118,3.4,5.8],[11.5,-286,2.8,4.6]]) {
    const puddle = new THREE.Mesh(
      new THREE.PlaneGeometry(w,h),
      new THREE.MeshStandardMaterial({color:0x536a70,roughness:0.22,metalness:0.16,transparent:true,opacity:0.72})
    );
    puddle.rotation.set(-Math.PI/2,roadYaw(z),0);
    puddle.position.set(roadCenterX(z)+x,0.024,z);
    puddle.visible=false;
    scene.add(puddle);
    puddleReflectors.push(puddle);
  }

  // GPU-friendly rain: one dynamic line-segment buffer, not hundreds of Mesh objects.
  const rainCount = 320;
  const rainPositions = new Float32Array(rainCount * 2 * 3);
  let rainSeed = 73021;
  const rainRandom = () => {
    rainSeed = (rainSeed * 1664525 + 1013904223) >>> 0;
    return rainSeed / 4294967296;
  };
  for (let i = 0; i < rainCount; i++) {
    const x = (rainRandom() - 0.5) * 46;
    const y = 5 + rainRandom() * 19;
    const z = -48 + rainRandom() * 62;
    const k = i * 6;
    rainPositions[k] = x; rainPositions[k + 1] = y; rainPositions[k + 2] = z;
    rainPositions[k + 3] = x - 0.10; rainPositions[k + 4] = y + 0.72; rainPositions[k + 5] = z - 0.08;
  }
  const rainGeometry = new THREE.BufferGeometry();
  rainGeometry.setAttribute("position", new THREE.BufferAttribute(rainPositions, 3).setUsage(THREE.DynamicDrawUsage));
  const rainMaterial = new THREE.LineBasicMaterial({ color: 0xc9e5f2, transparent: true, opacity: 0.52, depthWrite: false });
  const rainStreaks = new THREE.LineSegments(rainGeometry, rainMaterial);
  rainStreaks.frustumCulled = false;
  rainStreaks.visible = false;
  scene.add(rainStreaks);
  let rainActive = false;
  function updateRain(dt) {
    if (!rainActive) return;
    const positions = rainGeometry.attributes.position.array;
    for (let i = 0; i < rainCount; i++) {
      const k = i * 6;
      let y = positions[k + 1] - 26 * dt;
      let z = positions[k + 2] + 7 * dt;
      if (y < 0.25 || z > player.position.z + 16) {
        positions[k] = player.position.x + (rainRandom() - 0.5) * 46;
        y = 9 + rainRandom() * 17;
        z = player.position.z - 50 + rainRandom() * 52;
      }
      positions[k] = positions[k] + (player.position.x - positions[k]) * Math.min(dt * 0.12, 0.02);
      positions[k + 1] = y; positions[k + 2] = z;
      positions[k + 3] = positions[k] - 0.10;
      positions[k + 4] = y + 0.72;
      positions[k + 5] = z - 0.08;
    }
    rainGeometry.attributes.position.needsUpdate = true;
  }

  // Two curved exit/merge ramps create a highway interchange silhouette.
  function addRamp(points, width = 5.2) {
    const curve = new THREE.CatmullRomCurve3(points.map(point => new THREE.Vector3(point[0], 0.035, point[1])));
    const positions = [], indices = [];
    const samples = 54;
    for (let i = 0; i <= samples; i++) {
      const t = i / samples;
      const point = curve.getPoint(t);
      const tangent = curve.getTangent(t).normalize();
      const nx = tangent.z, nz = -tangent.x;
      positions.push(point.x - nx * width / 2, point.y, point.z - nz * width / 2);
      positions.push(point.x + nx * width / 2, point.y, point.z + nz * width / 2);
      if (i > 0) {
        const a = (i - 1) * 2, b = a + 1, c = i * 2, d = c + 1;
        indices.push(a, c, b, b, c, d);
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    const ramp = new THREE.Mesh(geometry, asphalt);
    ramp.receiveShadow = true;
    scene.add(ramp);
    const edgeMat = material(0xe6e0ce, 0.8);
    const edgePoints = [[], []];
    for (let i = 0; i <= samples; i++) {
      const point = curve.getPoint(i / samples);
      const tangent = curve.getTangent(i / samples).normalize();
      const nx = tangent.z, nz = -tangent.x;
      edgePoints[0].push(new THREE.Vector3(point.x - nx * (width / 2 - 0.18), 0.055, point.z - nz * (width / 2 - 0.18)));
      edgePoints[1].push(new THREE.Vector3(point.x + nx * (width / 2 - 0.18), 0.055, point.z + nz * (width / 2 - 0.18)));
    }
    for (const pointsList of edgePoints) {
      const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pointsList), new THREE.LineBasicMaterial({ color: 0xe6e0ce }));
      scene.add(line);
    }
    return ramp;
  }
  addRamp([
    [roadCenterX(-92) + 7.8, -92],
    [roadCenterX(-100) + 12, -100],
    [roadCenterX(-112) + 19, -112],
    [roadCenterX(-132) + 27, -132],
    [roadCenterX(-158) + 34, -158],
    [roadCenterX(-186) + 38, -186]
  ], 5.4);
  addRamp([
    [roadCenterX(-258) - 7.8, -258],
    [roadCenterX(-268) - 12, -268],
    [roadCenterX(-282) - 19, -282],
    [roadCenterX(-302) - 27, -302],
    [roadCenterX(-326) - 34, -326],
    [roadCenterX(-352) - 38, -352]
  ], 5.4);
  // placed on the road surface and recycled with the highway.
  const potholes = [];
  const potholeMat = new THREE.MeshStandardMaterial({ color: 0x171b1b, roughness: 1, metalness: 0 });
  const potholeRimMat = new THREE.MeshStandardMaterial({ color: 0x555653, roughness: 1 });
  for (let i = 0; i < 13; i++) {
    const pit = new THREE.Group();
    const rim = new THREE.Mesh(new THREE.CircleGeometry(0.82 + (i % 3) * 0.12, 11), potholeRimMat);
    rim.rotation.x = -Math.PI / 2;
    rim.scale.set(1.35, 0.72, 1);
    rim.position.y = 0.012;
    const dark = new THREE.Mesh(new THREE.CircleGeometry(0.68 + (i % 2) * 0.12, 11), potholeMat);
    dark.rotation.x = -Math.PI / 2;
    dark.scale.set(1.35, 0.72, 1);
    dark.position.y = 0.018;
    pit.add(rim, dark);
    const z = 38 - i * 37;
    const offset = [-4.2, 3.6, -1.8, 5.2, -5.1][i % 5];
    pit.position.set(roadCenterX(z) + offset, 0, z);
    pit.userData.roadOffset = offset;
    scene.add(pit);
    potholes.push(pit);
  }


  // Highway markings: crisp edge lines plus two broken separators for three lanes.
  const laneMarks = [];
  const laneDashMat = new THREE.MeshStandardMaterial({color:0xf2eedf,roughness:0.78,emissive:0x24221a,emissiveIntensity:0.08});
  for (let z = 78; z > -1800; z -= 10) {
    for (const offset of [-17/6, 17/6]) {
      const dash = new THREE.Mesh(new THREE.BoxGeometry(0.13,0.025,4.6),laneDashMat);
      dash.position.set(roadCenterX(z)+offset,0.025,z-2.3);
      dash.rotation.y=roadYaw(z);
      dash.userData.roadOffset=offset;
      dash.userData.roadZ=z-2.3;
      scene.add(dash);
      laneMarks.push(dash);
    }
  }

  const roadside = [];
  const railSegments = [];
  const roadEdges = [];
  const sidewalks = [];
  const curbs = [];
  const sidewalkMat = new THREE.MeshStandardMaterial({color:0xaaa99f,roughness:0.96});
  const curbMat = new THREE.MeshStandardMaterial({color:0xd2cfc3,roughness:0.88});
  const jointMat = new THREE.MeshStandardMaterial({color:0x777870,roughness:1});
  for (let z = 78; z > -1800; z -= 8) {
    for (const side of [-1, 1]) {
      // Continuous white road-edge marking follows the highway curvature.
      const edge = new THREE.Mesh(new THREE.BoxGeometry(0.18,0.035,8.2),lanePaint);
      edge.position.set(roadCenterX(z)+side*8.32,0.028,z-4);
      edge.rotation.y=roadYaw(z);
      edge.userData.roadOffset=side*8.32;
      edge.userData.roadZ=z-4;
      scene.add(edge);roadEdges.push(edge);

      // Raised curb and modular concrete pedestrian sidewalk outside the shoulder.
      const curb = new THREE.Mesh(new THREE.BoxGeometry(0.24,0.22,8.0),curbMat);
      curb.position.set(roadCenterX(z)+side*9.78,0.11,z-4);
      curb.rotation.y=roadYaw(z);
      curb.userData.roadOffset=side*9.78;curb.userData.roadZ=z-4;
      scene.add(curb);curbs.push(curb);
      const walk = new THREE.Mesh(new THREE.BoxGeometry(2.65,0.16,8.0),sidewalkMat);
      walk.position.set(roadCenterX(z)+side*11.22,0.035,z-4);
      walk.rotation.y=roadYaw(z);
      walk.userData.roadOffset=side*11.22;walk.userData.roadZ=z-4;
      walk.receiveShadow=true;scene.add(walk);sidewalks.push(walk);
      // Short transverse joints make the sidewalk read as individual paving slabs.
      const joint = new THREE.Mesh(new THREE.BoxGeometry(2.58,0.012,0.045),jointMat);
      joint.position.set(roadCenterX(z)+side*11.22,0.12,z-0.12);
      joint.rotation.y=roadYaw(z);
      joint.userData.roadOffset=side*11.22;joint.userData.roadZ=z-0.12;
      scene.add(joint);sidewalks.push(joint);

      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.16,0.42,8.2),material(0x9a9c96,0.55));
      rail.position.set(roadCenterX(z)+side*13.1,0.52,z-4);
      rail.rotation.y=roadYaw(z);
      rail.userData.roadOffset=side*13.1;rail.userData.roadZ=z-4;
      scene.add(rail);
      railSegments.push({mesh:rail,side,z:z-4});
    }
  }
  // Curved-shoulder delineator posts with reflective faces for readable road edges.
  const reflectorWhite = new THREE.MeshStandardMaterial({color:0xf1eee0,emissive:0x77736a,emissiveIntensity:0.22,roughness:0.28,metalness:0.08});
  const reflectorRed = new THREE.MeshStandardMaterial({color:0xb52d24,emissive:0x5a100c,emissiveIntensity:0.2,roughness:0.3});
  for (const side of [-1, 1]) {
    for (let z = 45; z > -1800; z -= 24) {
      const post = new THREE.Group();
      const stem = new THREE.Mesh(new THREE.BoxGeometry(0.13,0.9,0.13),material(0xd2d0c4,0.72));
      stem.position.y=0.45;post.add(stem);
      const reflector = new THREE.Mesh(new THREE.BoxGeometry(0.035,0.2,0.11),side<0?reflectorWhite:reflectorRed);
      reflector.position.set(side<0?0.075:-0.075,0.68,0);
      post.add(reflector);
      post.position.set(roadCenterX(z) + side * 13.85, 0, z);
      post.rotation.y = roadYaw(z);
      post.userData.roadOffset = side * 13.85;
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
    tree.position.set(roadCenterX(z) + x, 0, z);
    tree.rotation.y = roadYaw(z);
    tree.userData.roadOffset = x;
    tree.userData.roadZ = z;
    scene.add(tree);
    scenery.push(tree);
  }

  // Shared low-poly botanical assets: Aleppo pine, olive and cypress silhouettes.
  // Shared geometry/materials keep the added vegetation inexpensive on integrated GPUs.
  const barkMat = new THREE.MeshStandardMaterial({color:0x66503b,roughness:0.98});
  const pineMats = [0x244b36,0x2e5b3d,0x3b6845].map(color=>new THREE.MeshStandardMaterial({color,roughness:0.94}));
  const oliveMats = [0x536b3c,0x687c45,0x87905a].map(color=>new THREE.MeshStandardMaterial({color,roughness:0.96}));
  const cypressMat = new THREE.MeshStandardMaterial({color:0x28513d,roughness:0.95});
  const treeTrunkGeo = new THREE.CylinderGeometry(0.13,0.23,3.4,7);
  const pineTierGeo = [new THREE.ConeGeometry(1.45,2.65,7),new THREE.ConeGeometry(1.12,2.25,7),new THREE.ConeGeometry(0.78,1.8,7)];
  const oliveCrownGeo = new THREE.SphereGeometry(1,9,7);
  const cypressGeo = new THREE.ConeGeometry(0.82,5.8,8);
  const branchGeo = new THREE.CylinderGeometry(0.055,0.09,1.05,5);

  function addNaturalTree(x,z,scale=1,type="pine") {
    const tree = new THREE.Group();
    const trunk = new THREE.Mesh(treeTrunkGeo,barkMat);
    trunk.scale.set(scale,scale,scale);
    trunk.position.y=1.7*scale;
    trunk.castShadow=true;
    tree.add(trunk);

    if(type==="pine") {
      for(let tier=0;tier<3;tier++) {
        const crown=new THREE.Mesh(pineTierGeo[tier],pineMats[(tier+Math.round(z))%pineMats.length<0?0:(tier+Math.abs(Math.round(z)))%pineMats.length]);
        crown.position.y=(3.05+tier*1.28)*scale;
        crown.scale.set(scale,scale,scale);
        crown.castShadow=true;
        tree.add(crown);
      }
      for(let b=0;b<3;b++) {
        const branch=new THREE.Mesh(branchGeo,barkMat);
        branch.position.set((b%2?1:-1)*0.48*scale,2.2*scale,0);
        branch.rotation.z=(b%2?1:-1)*0.78;
        tree.add(branch);
      }
    } else if(type==="olive") {
      for(let c=0;c<7;c++) {
        const angle=c*Math.PI*2/7;
        const crown=new THREE.Mesh(oliveCrownGeo,oliveMats[c%oliveMats.length]);
        crown.position.set(Math.cos(angle)*0.82*scale,(3.25+(c%3)*0.42)*scale,Math.sin(angle)*0.72*scale);
        crown.scale.set(0.92*scale,0.82*scale,0.88*scale);
        crown.castShadow=true;
        tree.add(crown);
      }
      const crownTop=new THREE.Mesh(oliveCrownGeo,oliveMats[1]);
      crownTop.position.y=4.0*scale;
      crownTop.scale.set(0.9*scale,0.75*scale,0.9*scale);
      tree.add(crownTop);
    } else {
      const crown=new THREE.Mesh(cypressGeo,cypressMat);
      crown.position.y=3.75*scale;
      crown.scale.set(scale,scale,scale);
      crown.castShadow=true;
      tree.add(crown);
    }
    tree.position.set(roadCenterX(z)+x,0,z);
    tree.rotation.y=roadYaw(z);
    tree.userData.roadOffset=x;
    tree.userData.roadZ=z;
    tree.userData.naturalTree=true;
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
    sign.position.set(roadCenterX(z) + x, 0, z);
    sign.userData.roadOffset = x;
    scene.add(sign);
    scenery.push(sign);
  }
  for (let z = 38, i = 0; z > -420; z -= 34, i++) {
    addPalm(-13.5 - (i % 2) * 2.5, z, 0.85 + (i % 3) * 0.12);
    addPalm(13.5 + (i % 2) * 2.5, z - 15, 0.8 + (i % 4) * 0.1);
  }
  // Mixed native-looking tree belts along both shoulders, set beyond the safety barrier.
  const treeTypes=["pine","olive","cypress"];
  for(let i=0;i<64;i++) {
    const z=66-i*27;
    const type=treeTypes[i%treeTypes.length];
    const scale=0.82+(i%5)*0.11;
    const stagger=(i%2)*3.4;
    addNaturalTree(-17.5-stagger,z,scale,type);
    if(i%2===0) addNaturalTree(18.2+stagger,z-11,scale*0.94,treeTypes[(i+1)%treeTypes.length]);
  }
  addRoadSign(-12.4, -62, "الجزائر", "ALGER", -1);
  addRoadSign(12.4, -180, "وهران", "ORAN", 1);
  addRoadSign(-12.4, -310, "الطريق السيار", "AUTOROUTE", -1);
  addRoadSign(12.4, -245, "محطة وقود", "STATION-SERVICE", 1);
  // Simple roadside fuel-service forecourt and canopy; visible landmark, not a branded real station.
  const fuelStation = new THREE.Group();
  const stationBase = new THREE.Mesh(new THREE.BoxGeometry(8.5, 0.22, 7.2), material(0x777b76, 0.9));
  stationBase.position.y = 0.08; fuelStation.add(stationBase);
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.28, 4.4), material(0xe6e0cf, 0.65));
  canopy.position.set(0, 3.35, 0); canopy.castShadow = true; fuelStation.add(canopy);
  const canopyStripe = new THREE.Mesh(new THREE.BoxGeometry(7.25, 0.22, 0.18), material(0x14744d, 0.55));
  canopyStripe.position.set(0, 3.12, 2.12); fuelStation.add(canopyStripe);
  for (const sx of [-2.1, 2.1]) for (const sz of [-1.05, 1.05]) {
    const column = new THREE.Mesh(new THREE.BoxGeometry(0.22, 3.0, 0.22), material(0xd8d5c9));
    column.position.set(sx, 1.65, sz); fuelStation.add(column);
  }
  for (const px of [-1.7, 0, 1.7]) {
    const pump = new THREE.Mesh(new THREE.BoxGeometry(0.62, 1.35, 0.5), material(0xf0eee6));
    pump.position.set(px, 0.86, 0.15); fuelStation.add(pump);
    const pumpFace = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.24, 0.035), material(0x173f35));
    pumpFace.position.set(px, 1.12, 0.41); fuelStation.add(pumpFace);
  }
  fuelStation.position.set(roadCenterX(-245) + 17, 0, -245);
  fuelStation.userData.roadOffset = 17;
  fuelStation.rotation.y = roadYaw(-245);
  scene.add(fuelStation); scenery.push(fuelStation);

  // Warm architectural lighting: staged facade strips followed by lanterns and domes.
  const buildingLightSystems = [];
  let buildingLightProgress = 0;
  let buildingLightsEnabled = false;
  const warm2700K = new THREE.Color(0xffc58a);
  function addBuildingLightSystem(group, width, height, depth, frontSign = 1) {
    const strips = [];
    for (let level = 0; level < 3; level++) {
      const strip = new THREE.Mesh(
        new THREE.BoxGeometry(width * 0.78, 0.075, 0.055),
        new THREE.MeshStandardMaterial({ color: 0x3b2b1c, emissive: warm2700K, emissiveIntensity: 0 })
      );
      strip.position.set(0, 0.55 + (height - 1.05) * level / 2, frontSign * (depth / 2 + 0.075));
      group.add(strip);
      strips.push(strip);
    }
    const spill = new THREE.PointLight(warm2700K, 0, Math.max(5, width * 1.5), 2);
    spill.position.set(0, height * 0.48, frontSign * (depth / 2 + 0.8));
    group.add(spill);
    const system = { strips, spill, height };
    buildingLightSystems.push(system);
    return system;
  }
  function updateBuildingLights(dt) {
    if (!buildingLightsEnabled) {
      for (const system of buildingLightSystems) {
        for (const strip of system.strips) strip.material.emissiveIntensity = 0;
        system.spill.intensity = 0;
      }
      return;
    }
    buildingLightProgress = Math.min(2.0, buildingLightProgress + dt);
    for (const system of buildingLightSystems) {
      system.strips.forEach((strip, index) => {
        const start = index * 0.4;
        const t = THREE.MathUtils.clamp((buildingLightProgress - start) / 0.4, 0, 1);
        strip.material.emissiveIntensity = 2.2 * t;
      });
      system.spill.intensity = buildingLightProgress > 0.15 ? 0.7 * THREE.MathUtils.clamp(buildingLightProgress / 1.2, 0, 1) : 0;
    }
  }

  function addRoadsideBuilding(side, z, variant = 0) {
    const building = new THREE.Group();
    const width = 6.5 + (variant % 3) * 1.1;
    const height = 3.8 + (variant % 2) * 1.25;
    const depth = 5.2 + (variant % 2) * 0.8;
    const wallColors = [0xd2c1a2, 0xc8b79b, 0xb9b5a7, 0xd8cdb9];
    const wall = new THREE.Mesh(
      new THREE.BoxGeometry(width, height, depth),
      material(wallColors[variant % wallColors.length], 0.92)
    );
    wall.position.y = height / 2;
    wall.castShadow = true;
    wall.receiveShadow = true;
    building.add(wall);

    const roof = new THREE.Mesh(
      new THREE.BoxGeometry(width + 0.35, 0.28, depth + 0.35),
      material(0x8a5140, 0.86)
    );
    roof.position.y = height + 0.12;
    building.add(roof);

    const windowMat = new THREE.MeshStandardMaterial({
      color: 0x52717a, roughness: 0.32, metalness: 0.12
    });
    for (const wx of [-width * 0.28, width * 0.28]) {
      const windowMesh = new THREE.Mesh(new THREE.BoxGeometry(1.05, 1.15, 0.07), windowMat);
      windowMesh.position.set(wx, height * 0.62, side < 0 ? depth / 2 + 0.04 : -depth / 2 - 0.04);
      building.add(windowMesh);
      const frame = new THREE.Mesh(
        new THREE.BoxGeometry(1.18, 1.28, 0.09),
        material(0xe7dfcf, 0.75)
      );
      frame.position.copy(windowMesh.position);
      frame.position.z += side < 0 ? 0.035 : -0.035;
      building.add(frame);
    }
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.9, 2.05, 0.1), material(0x59483a, 0.8));
    door.position.set(0, 1.03, side < 0 ? depth / 2 + 0.06 : -depth / 2 - 0.06);
    building.add(door);

    const signCanvas = document.createElement("canvas");
    signCanvas.width = 384; signCanvas.height = 96;
    const signCtx = signCanvas.getContext("2d");
    signCtx.fillStyle = "#146343"; signCtx.fillRect(0, 0, 384, 96);
    signCtx.strokeStyle = "#e5d18b"; signCtx.lineWidth = 5; signCtx.strokeRect(3, 3, 378, 90);
    signCtx.fillStyle = "#fff"; signCtx.font = "bold 34px Tahoma"; signCtx.textAlign = "center";
    signCtx.fillText(variant % 2 ? "استراحة الطريق" : "خدمات الطريق", 192, 61);
    const signTexture = new THREE.CanvasTexture(signCanvas);
    const shopSign = new THREE.Mesh(
      new THREE.PlaneGeometry(3.4, 0.85),
      new THREE.MeshStandardMaterial({ map: signTexture, roughness: 0.7 })
    );
    shopSign.position.set(0, height - 0.75, side < 0 ? depth / 2 + 0.11 : -depth / 2 - 0.11);
    if (side > 0) shopSign.rotation.y = Math.PI;
    building.add(shopSign);

    const localX = side * (18.5 + (variant % 2) * 3.2);
    building.position.set(roadCenterX(z) + localX, 0, z);
    building.userData.roadOffset = localX;
    building.userData.isBuilding = true;
    addBuildingLightSystem(building, width, height, depth, side < 0 ? 1 : -1);
    scene.add(building);
    scenery.push(building);
  }
  // Extended roadside neighbourhoods follow the curved highway through the full streamed route.
  // Alternating setbacks leave clear sightlines and avoid a repetitive wall of buildings.
  for (let i = 0, z = 24; z > -1740; z -= 42, i++) {
    addRoadsideBuilding(-1, z, i);
    if (i % 3 !== 1) addRoadsideBuilding(1, z - 18, i + 1);
    if (i % 4 === 0) {
      addRoadsideBuilding(i % 2 ? 1 : -1, z - 21, i + 3);
    }
  }

  // Detailed Algerian urban frontage: varied mid-rise buildings with real facade
  // articulation instead of repeated featureless cube silhouettes.
  // Lightweight plaster/albedo texture: subtle grain and weathering prevent
  // the facades from reading as flat untextured primitives at driving distance.
  const facadeCanvas = document.createElement("canvas");
  facadeCanvas.width = 512; facadeCanvas.height = 512;
  const facadeCtx = facadeCanvas.getContext("2d");
  facadeCtx.fillStyle = "#d2c8b8"; facadeCtx.fillRect(0,0,512,512);
  let facadeSeed = 78123;
  const facadeRand = () => { facadeSeed = (facadeSeed * 1664525 + 1013904223) >>> 0; return facadeSeed / 4294967296; };
  for (let i=0;i<18000;i++) {
    const v = Math.floor(105 + facadeRand()*95);
    facadeCtx.fillStyle = `rgba(${v},${Math.floor(v*0.97)},${Math.floor(v*0.91)},0.10)`;
    const x=facadeRand()*512,y=facadeRand()*512;
    facadeCtx.fillRect(x,y,1+facadeRand()*2,1+facadeRand()*2);
  }
  for (let i=0;i<22;i++) {
    const x=facadeRand()*512,y=facadeRand()*512;
    const g=facadeCtx.createLinearGradient(x,y,x+70,y+100);
    g.addColorStop(0,"rgba(92,83,68,0.025)"); g.addColorStop(1,"rgba(92,83,68,0)");
    facadeCtx.fillStyle=g; facadeCtx.fillRect(x,y,70,100);
  }
  const facadeTexture = new THREE.CanvasTexture(facadeCanvas);
  facadeTexture.colorSpace = THREE.SRGBColorSpace;
  facadeTexture.wrapS = facadeTexture.wrapT = THREE.RepeatWrapping;
  facadeTexture.repeat.set(2,2);
  const cityBuildingMaterials = [0xd8c9b1,0xc6bba8,0xe0d5c2,0xb9b6aa,0xd2c1a8].map(color =>
    new THREE.MeshStandardMaterial({map:facadeTexture,color,roughness:0.94,metalness:0.0})
  );
  const cityWindowMat = new THREE.MeshStandardMaterial({
    color:0x38545f,roughness:0.24,metalness:0.12,
    emissive:0x17272e,emissiveIntensity:0.12
  });
  const balconyMat = material(0x777b78,0.72);
  const cityRoofMat = material(0x8b8172,0.88);
  function addDetailedCityBuilding(index) {
    const side = index % 2 ? 1 : -1;
    const z = 34 - Math.floor(index / 2) * 4.65;
    const offset = 25 + ((index * 17) % 42);
    const width = 7.2 + ((index * 7) % 6);
    const depth = 7.0 + ((index * 11) % 5);
    const floors = 2 + (index * 3 % 5);
    const floorHeight = 2.75;
    const height = floors * floorHeight + 0.45;
    const building = new THREE.Group();
    const wall = new THREE.Mesh(
      new THREE.BoxGeometry(width,height,depth),
      cityBuildingMaterials[index % cityBuildingMaterials.length]
    );
    wall.position.y = height / 2;
    wall.castShadow = true; wall.receiveShadow = true;
    building.add(wall);
    // Recessed-looking window panels, lintels and balcony slabs on each storey.
    for (let floor = 0; floor < floors; floor++) {
      const y = 1.05 + floor * floorHeight;
      for (const x of [-width * 0.29, 0, width * 0.29]) {
        const win = new THREE.Mesh(new THREE.BoxGeometry(1.12,1.42,0.075),cityWindowMat);
        win.position.set(x,y,depth/2+0.045); building.add(win);
        const sill = new THREE.Mesh(new THREE.BoxGeometry(1.28,0.10,0.16),cityRoofMat);
        sill.position.set(x,y-0.78,depth/2+0.08); building.add(sill);
        if ((index + floor + Math.round((x+width)*3)) % 3 === 0) {
          const slab = new THREE.Mesh(new THREE.BoxGeometry(1.65,0.13,0.72),balconyMat);
          slab.position.set(x,y-0.82,depth/2+0.36); building.add(slab);
          const rail = new THREE.Mesh(new THREE.BoxGeometry(1.65,0.42,0.055),balconyMat);
          rail.position.set(x,y-0.53,depth/2+0.69); building.add(rail);
        }
      }
      // Side windows make the blocks read as complete buildings from oblique views.
      for (const sideZ of [-1,1]) {
        const sideWindow = new THREE.Mesh(new THREE.BoxGeometry(0.075,1.2,0.95),cityWindowMat);
        sideWindow.position.set(sideZ*(width/2+0.045),y,0);
        building.add(sideWindow);
      }
    }
    const parapet = new THREE.Mesh(new THREE.BoxGeometry(width+0.34,0.34,depth+0.34),cityRoofMat);
    parapet.position.y = height+0.12; building.add(parapet);
    const rooftopRoom = new THREE.Mesh(new THREE.BoxGeometry(width*0.34,1.0,depth*0.38),cityBuildingMaterials[(index+2)%cityBuildingMaterials.length]);
    rooftopRoom.position.set(width*0.18,height+0.78,-depth*0.12); building.add(rooftopRoom);
    // Ground-floor shopfront, entrance and sign band.
    const shop = new THREE.Mesh(new THREE.BoxGeometry(width*0.72,1.75,0.09),cityWindowMat);
    shop.position.set(0,0.98,depth/2+0.06); building.add(shop);
    const sign = new THREE.Mesh(new THREE.BoxGeometry(width*0.76,0.42,0.13),material(index%2?0x17614b:0x8c4f32,0.7));
    sign.position.set(0,2.02,depth/2+0.12); building.add(sign);
    building.position.set(roadCenterX(z)+side*offset,0,z);
    building.rotation.y = roadYaw(z) + ((index%5)-2)*0.045;
    building.userData.isBuilding = true;
    scene.add(building);
    scenery.push(building);
  }
  for (let i=0;i<180;i++) addDetailedCityBuilding(i);

  const lanes = [-5.4, 0, 5.4];
  function makeCar(color, isPlayer = false, modelIndex = 0) {
    const car = new THREE.Group();
    // Soft contact shadow anchors the player chassis visually to the road surface.
    if (isPlayer) {
      const contactShadow = new THREE.Mesh(
        new THREE.CircleGeometry(1,32),
        new THREE.MeshBasicMaterial({color:0x090d0e,transparent:true,opacity:0.24,depthWrite:false})
      );
      contactShadow.rotation.x=-Math.PI/2;
      contactShadow.scale.set(1.05,1.92,1);
      contactShadow.position.set(0,0.014,0);
      contactShadow.renderOrder=1;
      car.add(contactShadow);
    }
    const indicatorLights = [];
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
      depth: profile.length - 0.24, bevelEnabled: true, bevelSegments: 6,
      steps: 1, bevelSize: 0.055, bevelThickness: 0.055, curveSegments: 12
    });
    shellGeometry.translate(0, 0.42, -(profile.length - 0.24) / 2);
    const body = new THREE.Mesh(shellGeometry, new THREE.MeshPhysicalMaterial({
      color, roughness: 0.24, metalness: 0.32, clearcoat: 0.92, clearcoatRoughness: 0.18,
      roughnessMap: roughnessTexture, metalnessMap: metalnessTexture,
      bumpMap: heightTexture, bumpScale: 0.012, envMapIntensity: 1.15
    }));
    body.castShadow = true;
    body.receiveShadow = true;
    car.add(body);

    const hood = new THREE.Mesh(new THREE.BoxGeometry(profile.width * 0.94, 0.2, profile.hoodL),
      new THREE.MeshPhysicalMaterial({color,roughness:0.25,metalness:0.3,clearcoat:1,clearcoatRoughness:0.12,envMapIntensity:1.15}));
    hood.position.set(0, 1.05, profile.length * 0.34);
    hood.castShadow = true; hood.receiveShadow = true;
    car.add(hood);

    // Sculpted roof and dark glass: separate surfaces create a more legible
    // production-car silhouette than a single opaque cabin block.
    const cabin = new THREE.Mesh(
      new THREE.BoxGeometry(profile.cabinW, profile.cabinH, profile.cabinL),
      new THREE.MeshPhysicalMaterial({color:0x14252c,roughness:0.16,metalness:0.12,clearcoat:0.9,clearcoatRoughness:0.1,transmission:0,transparent:true,opacity:0.88,depthWrite:true,side:THREE.DoubleSide})
    );
    cabin.position.set(0, profile.cabinY, -0.12);
    cabin.castShadow = true;
    car.add(cabin);
    const roof = new THREE.Mesh(
      new THREE.BoxGeometry(profile.cabinW * 0.91, 0.075, profile.cabinL * 0.76),
      new THREE.MeshPhysicalMaterial({ color, roughness: 0.27, metalness: 0.38, clearcoat: 0.9 })
    );
    roof.position.set(0, profile.cabinY + profile.cabinH * 0.51, -0.12);
    car.add(roof);
    // Front/rear glass inserts and visible rubber seals.
    const glassPanel = new THREE.MeshStandardMaterial({ color: 0x17272d, roughness: 0.16, metalness: 0.12 });
    const frontScreen = new THREE.Mesh(new THREE.PlaneGeometry(profile.cabinW * 0.83, profile.cabinH * 0.68), glassPanel);
    frontScreen.position.set(0, profile.cabinY - 0.015, -0.12 + profile.cabinL * 0.505);
    frontScreen.rotation.x = -0.2;
    car.add(frontScreen);
    const rearScreen = new THREE.Mesh(new THREE.PlaneGeometry(profile.cabinW * 0.8, profile.cabinH * 0.62), glassPanel);
    rearScreen.position.set(0, profile.cabinY - 0.01, -0.12 - profile.cabinL * 0.505);
    rearScreen.rotation.y = Math.PI;
    rearScreen.rotation.x = 0.2;
    car.add(rearScreen);

    // Windscreen panels, rubber seals and a subtle dashboard silhouette.
    const windshieldMat = new THREE.MeshStandardMaterial({color:0x29434b,roughness:0.22,metalness:0.08});
    const frontGlass = new THREE.Mesh(new THREE.PlaneGeometry(profile.cabinW*0.86,profile.cabinH*0.72),windshieldMat);
    frontGlass.position.set(0,profile.cabinY, -0.12+profile.cabinL/2+0.018);
    frontGlass.rotation.x=-0.12;car.add(frontGlass);
    const rearGlass = new THREE.Mesh(new THREE.PlaneGeometry(profile.cabinW*0.82,profile.cabinH*0.68),windshieldMat);
    rearGlass.position.set(0,profile.cabinY,-0.12-profile.cabinL/2-0.018);
    rearGlass.rotation.y=Math.PI;rearGlass.rotation.x=0.12;car.add(rearGlass);
    const interiorGroup = new THREE.Group();
    interiorGroup.name = "Dacia Logan visible cabin interior";
    car.add(interiorGroup);
    const upperDashboardTrim = new THREE.Mesh(new THREE.BoxGeometry(profile.cabinW*0.82,0.12,0.32),material(0x30383a,0.7));
    upperDashboardTrim.position.set(0,1.12,0.52);interiorGroup.add(upperDashboardTrim);

    // Side window strips and mirrors make each silhouette read more clearly.
    for (const side of [-1, 1]) {
      const sideWindow = new THREE.Mesh(new THREE.BoxGeometry(0.035, profile.cabinH * 0.69, profile.cabinL * 0.78), glassPanel);
      sideWindow.position.set(side * (profile.cabinW / 2 + 0.012), profile.cabinY + 0.015, -0.12);
      car.add(sideWindow);
      // B-pillars, door shut-lines and handles add recognisable body detailing.
      const pillarMat = material(0x101719, 0.42);
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.055, profile.cabinH * 0.76, 0.075), pillarMat);
      pillar.position.set(side * (profile.cabinW / 2 + 0.035), profile.cabinY, -0.18);
      car.add(pillar);
      for (const doorZ of [-0.72, 0.48]) {
        const seam = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.43, 0.018), material(0x252b2c, 0.8));
        seam.position.set(side * (profile.width * 0.493), 0.76, doorZ);
        car.add(seam);
        const handle = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.045, 0.19), material(0xb8bfc0, 0.35));
        handle.position.set(side * (profile.width * 0.505), 0.91, doorZ + 0.1);
        car.add(handle);
      }
      const mirrorStem = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.075, 0.13), material(color, 0.4));
      mirrorStem.position.set(side * (profile.width / 2 + 0.1), 1.13, 0.62);
      car.add(mirrorStem);
      const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.14, 0.23), material(color, 0.32));
      mirror.position.set(side * (profile.width / 2 + 0.18), 1.18, 0.62);
      car.add(mirror);
      const mirrorGlass = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.09, 0.16), glassPanel);
      mirrorGlass.position.set(side * (profile.width / 2 + 0.285), 1.18, 0.62);
      car.add(mirrorGlass);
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
    car.userData.wheels = [];
    // Wheel-arch lips add definition around each tyre.
    for (const x of [-wheelX, wheelX]) {
      for (const z of [-wheelZ, wheelZ]) {
        const arch = new THREE.Mesh(new THREE.TorusGeometry(0.43,0.055,12,32,Math.PI),material(0x202729,0.48));
        arch.rotation.y=Math.PI/2;
        arch.position.set(x*0.94,0.49,z);
        car.add(arch);
      }
    }
    for (const x of [-wheelX, wheelX]) {
      for (const z of [-wheelZ, wheelZ]) {
        const wheel = new THREE.Group();
        wheel.position.set(x, 0.37, z);
        const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.37, 0.37, 0.24, 40), dark);
        tire.rotation.z = Math.PI / 2;
        tire.castShadow = true;
        wheel.add(tire);
        const rimMetal = new THREE.MeshStandardMaterial({ color: 0xb8c1c3, metalness: 0.88, roughness: 0.2 });
        const rimDark = material(0x30383b, 0.38);
        const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.215, 0.215, 0.255, 40), rimMetal);
        rim.rotation.z = Math.PI / 2;
        rim.position.x = x * 0.012;
        wheel.add(rim);
        const brakeDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.155, 0.155, 0.26, 32), material(0x697174, 0.48));
        brakeDisc.rotation.z = Math.PI / 2;
        brakeDisc.position.x = x * 0.018;
        wheel.add(brakeDisc);
        // Five radial alloy spokes on the visible outer face.
        for (let spokeIndex = 0; spokeIndex < 5; spokeIndex++) {
          const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.045, 0.285), rimDark);
          spoke.position.set(x * 0.56, 0, 0);
          spoke.rotation.x = spokeIndex * Math.PI * 2 / 5;
          wheel.add(spoke);
        }
        const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.072, 0.275, 16), material(0x343b3d, 0.32));
        hub.rotation.z = Math.PI / 2;
        hub.position.x = x * 0.03;
        wheel.add(hub);
        car.add(wheel);
        car.userData.wheels.push({ mesh: wheel, front: z > 0 });
      }
    }

    const lampMaterial = new THREE.MeshPhysicalMaterial({
      color: isPlayer ? 0xfff0b0 : 0xffe4b0,
      emissive: isPlayer ? 0x332000 : 0x211000,
      roughness: 0.18, clearcoat: 1
    });
    const tailMaterial = new THREE.MeshStandardMaterial({ color: 0x9d1f1b, emissive: 0x360604, emissiveIntensity: 0.45, roughness: 0.25 });
    const brakeLightMaterials = [];
    const reverseLightMaterials = [];
    for (const x of [-profile.width * 0.34, profile.width * 0.34]) {
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.15, 0.075), lampMaterial);
      lamp.position.set(x, 0.88, profile.length / 2 + 0.045);
      car.add(lamp);
      const tail = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.18, 0.065), tailMaterial);
      tail.position.set(x, 0.84, -profile.length / 2 - 0.04);
      car.add(tail);
      brakeLightMaterials.push(tailMaterial);
      const reverseMaterial = new THREE.MeshStandardMaterial({ color: 0xeaf4f5, emissive: 0xd7f0ff, emissiveIntensity: 0, roughness: 0.22 });
      const reverseLamp = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.075, 0.07), reverseMaterial);
      reverseLamp.position.set(x * 0.72, 0.84, -profile.length / 2 - 0.078);
      car.add(reverseLamp);
      reverseLightMaterials.push(reverseMaterial);
      const indicator = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.12, 0.08), new THREE.MeshStandardMaterial({color:0xffa52d,emissive:0xff7a00,emissiveIntensity:0,roughness:0.25}));
      indicator.position.set(x + Math.sign(x) * 0.2, 0.88, profile.length / 2 + 0.05);
      car.add(indicator);
      indicatorLights.push(indicator);
    }
    // Front/rear registration plates and grille slats.
    const plateMat = material(0xd9dedb, 0.48);
    for (const zSign of [-1, 1]) {
      const plate = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.16, 0.025), plateMat);
      plate.position.set(0, 0.58, zSign * (profile.length / 2 + 0.125));
      if (zSign < 0) plate.rotation.y = Math.PI;
      car.add(plate);
    }
    for (let slat = 0; slat < 3; slat++) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(profile.width * 0.34, 0.018, 0.035), material(0x8c999b, 0.35));
      bar.position.set(0, 0.68 + slat * 0.045, profile.length / 2 + 0.07);
      car.add(bar);
    }

    // Visible cabin interior: dashboard, instrument display, steering wheel and front seats.
    const cabinDark = new THREE.MeshStandardMaterial({color:0x171d20,roughness:0.82});
    const seatMat = new THREE.MeshStandardMaterial({color:0x30383a,roughness:0.94});
    const dashboard = new THREE.Mesh(new THREE.BoxGeometry(profile.cabinW*0.94,0.24,0.48),cabinDark);
    dashboard.position.set(0,1.02,profile.cabinL*0.34);
    interiorGroup.add(dashboard);
    const console = new THREE.Mesh(new THREE.BoxGeometry(0.32,0.36,0.58),cabinDark);
    console.position.set(0,0.91,-0.02);interiorGroup.add(console);
    const wheelGroup = new THREE.Group();
    const steeringRing = new THREE.Mesh(new THREE.TorusGeometry(0.23,0.035,8,24),new THREE.MeshStandardMaterial({color:0x202729,metalness:0.25,roughness:0.55}));
    steeringRing.position.set(-0.38,1.18,0.58);
    steeringRing.rotation.x=0.28;
    wheelGroup.add(steeringRing);
    const steeringHub = new THREE.Mesh(new THREE.CylinderGeometry(0.065,0.065,0.08,12),material(0x687174,0.42));
    steeringHub.rotation.x=Math.PI/2;steeringHub.position.set(-0.38,1.18,0.58);wheelGroup.add(steeringHub);
    interiorGroup.add(wheelGroup);
    car.userData.cabinSteeringWheel = wheelGroup;
    for(const seatX of [-0.43,0.43]){
      const seatBase=new THREE.Mesh(new THREE.BoxGeometry(0.48,0.18,0.52),seatMat);
      seatBase.position.set(seatX,0.94,-0.42);interiorGroup.add(seatBase);
      const seatBack=new THREE.Mesh(new THREE.BoxGeometry(0.48,0.68,0.18),seatMat);
      seatBack.position.set(seatX,1.28,-0.65);seatBack.rotation.x=-0.08;interiorGroup.add(seatBack);
      const headrest=new THREE.Mesh(new THREE.BoxGeometry(0.3,0.2,0.16),seatMat);
      headrest.position.set(seatX,1.7,-0.68);interiorGroup.add(headrest);
    }
    const clusterCanvas=document.createElement("canvas");
    clusterCanvas.width=256;clusterCanvas.height=96;
    const clusterCtx=clusterCanvas.getContext("2d");
    clusterCtx.fillStyle="#11191d";clusterCtx.fillRect(0,0,256,96);
    clusterCtx.strokeStyle="#62d6ad";clusterCtx.lineWidth=5;
    clusterCtx.beginPath();clusterCtx.arc(55,48,29,Math.PI*1.1,Math.PI*1.9);clusterCtx.stroke();
    clusterCtx.beginPath();clusterCtx.arc(190,48,29,Math.PI*1.1,Math.PI*1.9);clusterCtx.stroke();
    clusterCtx.fillStyle="#e8f5ed";clusterCtx.font="bold 18px Arial";clusterCtx.fillText("km/h",35,85);clusterCtx.fillText("RPM",174,85);
    const clusterTexture=new THREE.CanvasTexture(clusterCanvas);
    const cluster=new THREE.Mesh(new THREE.PlaneGeometry(0.72,0.27),new THREE.MeshBasicMaterial({map:clusterTexture}));
    cluster.position.set(-0.38,1.17,0.78);interiorGroup.add(cluster);

    // Fine exterior details: wipers, antenna, fuel door, exhaust, brake calipers,
    // tyre tread, side repeaters, rear reflectors and window demister lines.
    const rubberMat=new THREE.MeshStandardMaterial({color:0x101516,roughness:0.94});
    const metalDetail=new THREE.MeshStandardMaterial({color:0x879092,metalness:0.82,roughness:0.28});
    const amberLens=new THREE.MeshPhysicalMaterial({color:0xffa52c,emissive:0x6b2800,roughness:0.22,clearcoat:0.8});
    const redReflector=new THREE.MeshStandardMaterial({color:0x9e2521,emissive:0x260504,roughness:0.28});
    for(const side of [-1,1]){
      const wiper=new THREE.Mesh(new THREE.BoxGeometry(profile.cabinW*0.34,0.018,0.045),rubberMat);
      wiper.position.set(side*profile.cabinW*0.19,1.105,profile.cabinL*0.36);wiper.rotation.y=side*0.12;car.add(wiper);
      const repeater=new THREE.Mesh(new THREE.BoxGeometry(0.035,0.075,0.16),new THREE.MeshStandardMaterial({color:0xffa52c,emissive:0xff7a00,emissiveIntensity:0,roughness:0.25}));
      repeater.position.set(side*profile.width*0.505,0.91,0.78);car.add(repeater);indicatorLights.push(repeater);
      const sill=new THREE.Mesh(new THREE.BoxGeometry(0.055,0.075,profile.length*0.48),rubberMat);
      sill.position.set(side*profile.width*0.49,0.48,-0.08);car.add(sill);
      const reflector=new THREE.Mesh(new THREE.BoxGeometry(0.045,0.12,0.055),redReflector);
      reflector.position.set(side*profile.width*0.47,0.64,-profile.length*0.49);car.add(reflector);
      const exhaust=new THREE.Mesh(new THREE.CylinderGeometry(0.055,0.065,0.12,12),metalDetail);
      exhaust.rotation.x=Math.PI/2;exhaust.position.set(side*0.48,0.39,-profile.length/2-0.105);car.add(exhaust);
    }
    const antennaBase=new THREE.Mesh(new THREE.BoxGeometry(0.16,0.045,0.22),rubberMat);
    antennaBase.position.set(0,profile.cabinY+profile.cabinH*0.55,-0.82);car.add(antennaBase);
    const antenna=new THREE.Mesh(new THREE.ConeGeometry(0.035,0.22,8),rubberMat);
    antenna.position.set(0,profile.cabinY+profile.cabinH*0.55+0.12,-0.82);car.add(antenna);
    const fuelDoor=new THREE.Mesh(new THREE.CircleGeometry(0.095,16),material(0x30383a,0.72));
    fuelDoor.position.set(profile.width*0.502,0.91,-profile.length*0.34);fuelDoor.rotation.y=Math.PI/2;car.add(fuelDoor);
    for(const wheelData of car.userData.wheels){
      const wheel=wheelData.mesh;
      const caliper=new THREE.Mesh(new THREE.BoxGeometry(0.075,0.19,0.12),new THREE.MeshStandardMaterial({color:0x9b392b,metalness:0.25,roughness:0.55}));
      caliper.position.set(wheel.position.x*0.56,0.02,0.15);wheel.add(caliper);
      for(let tread=0;tread<12;tread++){
        const groove=new THREE.Mesh(new THREE.BoxGeometry(0.245,0.012,0.018),rubberMat);
        groove.position.set(0,0.375,0);groove.rotation.y=tread*Math.PI/6;wheel.add(groove);
      }
    }
    for(let line=0;line<7;line++){
      const demister=new THREE.Mesh(new THREE.BoxGeometry(profile.cabinW*0.72,0.009,0.012),metalDetail);
      demister.position.set(0,profile.cabinY+0.08,-0.12-profile.cabinL*0.47+line*0.035);
      demister.rotation.x=0.18;car.add(demister);
    }
    // Rear amber indicators are separate from the red brake/tail lamps.
    for (const side of [-1,1]) {
      const rearIndicator = new THREE.Mesh(new THREE.BoxGeometry(0.12,0.11,0.07),new THREE.MeshStandardMaterial({color:0xffa52c,emissive:0xff7a00,emissiveIntensity:0,roughness:0.24}));
      rearIndicator.position.set(side*profile.width*0.39,0.87,-profile.length/2-0.055);
      car.add(rearIndicator);indicatorLights.push(rearIndicator);
    }
    car.userData.indicatorLights=indicatorLights;
    car.userData.brakeLightMaterials = brakeLightMaterials;
    car.userData.reverseLightMaterials = reverseLightMaterials;
    car.userData.interiorGroup = interiorGroup;
    car.userData.signalDirection=0;
    car.userData.signalUntil=0;
    return car;
  }

  const player = makeCar(0x16734c, true, 0);
  player.visible = true; // Show the complete exterior car while the imported asset is being replaced.
  // Driver cockpit silhouette with animated head and steering wheel.
  const driverRig = new THREE.Group();
  const driverJacket = new THREE.Mesh(new THREE.CapsuleGeometry(0.24,0.42,5,10),new THREE.MeshStandardMaterial({color:0x202c35,roughness:0.82}));
  driverJacket.position.set(-0.43,1.12,0.03);
  const driverHead = new THREE.Mesh(new THREE.SphereGeometry(0.19,20,16),new THREE.MeshStandardMaterial({color:0xb9825e,roughness:0.78}));
  driverHead.position.set(-0.43,1.48,0.10);
  const driverHair = new THREE.Mesh(new THREE.SphereGeometry(0.192,20,12,0,Math.PI*2,0,Math.PI*0.48),new THREE.MeshStandardMaterial({color:0x202020,roughness:0.95}));
  driverHair.position.set(-0.43,1.51,0.10);
  const steeringWheel = new THREE.Mesh(new THREE.TorusGeometry(0.22,0.027,10,28),new THREE.MeshStandardMaterial({color:0x171b1c,metalness:0.35,roughness:0.45}));
  steeringWheel.position.set(-0.43,1.12,0.68);
  steeringWheel.rotation.x=0.28;
  driverRig.add(driverJacket,driverHead,driverHair,steeringWheel);
  player.add(driverRig);
  player.userData.driverRig=driverRig;
  player.userData.driverHead=driverHead;
  player.userData.steeringWheel=steeringWheel;
  // Functional LED headlamps and soft road illumination for night driving.
  const headlampMat = new THREE.MeshStandardMaterial({color:0xffffff,emissive:0xffedc4,emissiveIntensity:1.4});
  const headlamps=[];
  for(const x of [-0.58,0.58]){
    const lens=new THREE.Mesh(new THREE.BoxGeometry(0.34,0.14,0.045),headlampMat);
    lens.position.set(x,0.9,2.02);player.add(lens);
    const beam=new THREE.SpotLight(0xdcecff,0,58,Math.PI/7,0.55,1.3);
    beam.position.set(x,0.92,2.05);beam.target.position.set(x,0.15,24);
    player.add(beam,beam.target);headlamps.push(beam);
  }
  const cabinGlow=new THREE.PointLight(0xffd99a,0,4,2);
  cabinGlow.position.set(0,1.7,0);player.add(cabinGlow);
  player.userData.headlamps=headlamps;
  player.userData.cabinGlow=cabinGlow;
  player.userData.laneOffset = 0;
  player.position.set(roadCenterX(5), 0, 5);
  scene.add(player);

  // Showroom preview and selected vehicle model.
  const vehicleNames = ["Dacia Logan"];
  const vehicleColors = [0x243f79];
  let selectedModelIndex = 0; // Dacia Logan is the only selectable player vehicle.
  let garageOpen = false;
  let previewCar = makeCar(vehicleColors[0], false, 0);
  previewCar.position.set(0,0,0);
  previewCar.rotation.y = -0.62;
  previewCar.visible = false;
  scene.add(previewCar);
  const garageElement = document.querySelector("#garage");
  const garageName = document.querySelector("#garage-car-name");
  const garageInfo = {
    index: document.querySelector("#garage-info-index"),
    title: document.querySelector("#garage-info-title"),
    maker: document.querySelector("#garage-info-maker"),
    vehicleClass: document.querySelector("#garage-info-class"),
    use: document.querySelector("#garage-info-use"),
    model: document.querySelector("#garage-info-model")
  };
  const vehicleProfiles = [{ maker: "Dacia", vehicleClass: "سيدان", use: "عائلية / يومية", model: "معاينة ثلاثية الأبعاد" }];
  const garageCount = document.querySelector("#garage-count");
  const garageOpenButton = document.querySelector("#garage-open");
  const wikiImage=document.querySelector("#garage-wiki-image");
  const wikiStatus=document.querySelector("#garage-wiki-status");
  const wikiSource=document.querySelector("#garage-wiki-source");
  let wikiRequestToken=0;
  // Studio showroom: a raised plinth, metallic trim and dedicated soft lights.
  const showroom=new THREE.Group();
  const showroomFloor=new THREE.Mesh(new THREE.CircleGeometry(18,64),new THREE.MeshPhysicalMaterial({color:0x14221f,roughness:0.24,metalness:0.42,clearcoat:0.9}));
  showroomFloor.rotation.x=-Math.PI/2;showroomFloor.position.y=-0.16;showroomFloor.receiveShadow=true;showroom.add(showroomFloor);
  const showroomDeck=new THREE.Mesh(new THREE.CylinderGeometry(4.7,4.9,0.22,72),new THREE.MeshStandardMaterial({color:0x263a34,roughness:0.3,metalness:0.58}));
  showroomDeck.position.y=-0.02;showroomDeck.receiveShadow=true;showroom.add(showroomDeck);
  const showroomRing=new THREE.Mesh(new THREE.TorusGeometry(4.55,0.035,10,100),new THREE.MeshBasicMaterial({color:0xd8bd78}));
  showroomRing.rotation.x=Math.PI/2;showroomRing.position.y=0.1;showroom.add(showroomRing);
  const studioKey=new THREE.SpotLight(0xffe5c1,110,34,Math.PI/4,0.55,1.3);
  studioKey.position.set(-5,11,7);studioKey.target.position.set(0,0,0);showroom.add(studioKey,studioKey.target);
  const studioFill=new THREE.PointLight(0x8bc8ff,30,24,2);studioFill.position.set(6,5,-5);showroom.add(studioFill);
  // Two softbox panels add broad, readable specular highlights to the paint.
  // Their geometry is intentionally simple to keep the showroom GPU-friendly.
  const softboxMaterial=new THREE.MeshBasicMaterial({color:0xd9f2ff});
  const warmStripMaterial=new THREE.MeshBasicMaterial({color:0xffd7a5});
  const leftSoftbox=new THREE.Mesh(new THREE.BoxGeometry(0.12,4.8,1.35),softboxMaterial);
  leftSoftbox.position.set(-5.6,3.15,1.4);leftSoftbox.rotation.z=-0.12;leftSoftbox.rotation.y=-0.22;showroom.add(leftSoftbox);
  const rightSoftbox=new THREE.Mesh(new THREE.BoxGeometry(0.12,4.2,1.1),warmStripMaterial);
  rightSoftbox.position.set(5.4,3.0,-1.8);rightSoftbox.rotation.z=0.1;rightSoftbox.rotation.y=0.28;showroom.add(rightSoftbox);
  const leftPaintLight=new THREE.PointLight(0xb8e8ff,26,22,2);
  leftPaintLight.position.set(-5.1,3.8,1.5);showroom.add(leftPaintLight);
  const rightPaintLight=new THREE.PointLight(0xffd2a0,22,20,2);
  rightPaintLight.position.set(5.0,3.5,-1.8);showroom.add(rightPaintLight);
  showroom.visible=false;scene.add(showroom);
  async function loadWikipediaCarImage(name){
    const token=++wikiRequestToken;
    wikiImage.hidden=true;wikiSource.hidden=true;wikiStatus.hidden=false;
    wikiStatus.textContent="جاري البحث عن صورة السيارة...";
    const query=name+" automobile";
    const endpoint="https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrsearch="+encodeURIComponent("filetype:bitmap "+query)+"&gsrnamespace=6&gsrlimit=10&prop=imageinfo&iiprop=url|extmetadata&iiurlwidth=640&format=json&origin=*";
    try{
      const response=await fetch(endpoint);if(!response.ok)throw new Error("Wikimedia unavailable");
      const data=await response.json();
      const pages=Object.values(data.query?.pages||{});
      const page=pages.find(p=>p.imageinfo?.[0]?.thumburl||p.imageinfo?.[0]?.url);
      if(!page)throw new Error("No matching image");
      const info=page.imageinfo[0],url=info.thumburl||info.url;
      if(token!==wikiRequestToken)return;
      wikiImage.src=url;wikiImage.alt="صورة مرجعية لـ "+name+" من Wikimedia Commons";
      wikiImage.hidden=false;wikiStatus.textContent="صورة من Wikimedia Commons — "+(info.extmetadata?.LicenseShortName?.value||"راجع الترخيص");
      wikiSource.href=info.descriptionurl||url;wikiSource.hidden=false;
    }catch(error){
      if(token!==wikiRequestToken)return;
      wikiStatus.textContent="تعذر تحميل صورة مناسبة حالياً؛ نموذج 3D متاح.";
    }
  }
  const garageSavedVisibility = new Map();
  let previewImportedModel = null;
  let previewModelRequest = 0;
  function prepareLoganModel(source) {
    const model = source.clone(true);
    // Upgrade imported Logan materials to physically based finishes while preserving
    // all authored GLB maps (including any baked ambient-occlusion maps).
    model.traverse((node) => {
      if (!node.isMesh) return;
      // Every authored exterior component must remain renderable, including small
      // trim, mirrors, lamps, handles and wheel details in the GLB.
      node.visible = true;
      node.frustumCulled = false;
      node.castShadow = true;
      node.receiveShadow = true;
      const sourceMaterials = Array.isArray(node.material) ? node.material : [node.material];
      const upgraded = sourceMaterials.map((sourceMaterial) => {
        if (!sourceMaterial) return sourceMaterial;
        const mat = new THREE.MeshPhysicalMaterial();
        mat.copy(sourceMaterial);
        // Prevent opaque body panels from disappearing due to one-sided source faces.
        mat.side = THREE.DoubleSide;
        const label = String(sourceMaterial.name || node.name || "").toLowerCase();
        const isGlass = /glass|window|windshield|windscreen|glazing/.test(label);
        const isRubber = /rubber|tyre|tire/.test(label);
        const isMetal = /chrome|steel|metal|rim|grille|exhaust/.test(label);
        const isCarbon = /carbon|fiber|fibre/.test(label);
        if (isGlass) {
          mat.color.set(0x9eb9c4);
          mat.roughness = 0.16;
          mat.metalness = 0.08;
          mat.clearcoat = 0.85;
          mat.clearcoatRoughness = 0.08;
        } else if (isRubber) {
          mat.color.set(0x17191a);
          mat.roughness = 0.88;
          mat.metalness = 0.02;
          mat.clearcoat = 0.02;
        } else if (isMetal) {
          mat.metalness = 0.82;
          mat.roughness = 0.24;
          mat.clearcoat = 0.32;
        } else if (isCarbon) {
          mat.metalness = 0.42;
          mat.roughness = 0.34;
          mat.clearcoat = 0.48;
          mat.clearcoatRoughness = 0.2;
        } else {
          // Automotive clear-coated paint: retain the GLB's base colour and maps.
          mat.metalness = Math.max(mat.metalness || 0, 0.28);
          mat.roughness = THREE.MathUtils.clamp(mat.roughness ?? 0.42, 0.2, 0.48);
          mat.clearcoat = 0.9;
          mat.clearcoatRoughness = 0.16;
          mat.envMapIntensity = Math.max(mat.envMapIntensity || 0, 1.35);
        }
        mat.needsUpdate = true;
        return mat;
      });
      node.material = Array.isArray(node.material) ? upgraded : upgraded[0];
    });
    model.updateMatrixWorld(true);
    let bounds = new THREE.Box3().setFromObject(model);
    let size = bounds.getSize(new THREE.Vector3());
    // GLB assets may be authored along X or Z. Rotate the longest horizontal
    // axis into the game's forward (+Z) direction before fitting the vehicle.
    if (size.x > size.z) model.rotation.y = Math.PI / 2;
    model.updateMatrixWorld(true);
    bounds = new THREE.Box3().setFromObject(model);
    size = bounds.getSize(new THREE.Vector3());
    const fitScale = Math.min(4.05 / Math.max(size.z,0.001),1.92 / Math.max(size.x,0.001),1.8 / Math.max(size.y,0.001));
    // Slightly enlarge the imported Logan while keeping it within a safe road footprint.
    const scale = fitScale * 1.18;
    model.scale.setScalar(scale);
    model.updateMatrixWorld(true);
    bounds = new THREE.Box3().setFromObject(model);
    const center = bounds.getCenter(new THREE.Vector3());
    model.position.x -= center.x;
    // Keep the lowest tyre/body point just above the road plane (Y=0).
    // A tiny physical clearance avoids z-fighting without making the car appear airborne.
    model.position.y -= bounds.min.y - 0.025;
    model.position.z -= center.z;
    return model;
  }
  function refreshGarage() {
    if (previewCar) scene.remove(previewCar);
    if (previewImportedModel) { scene.remove(previewImportedModel); previewImportedModel = null; }
    const request = ++previewModelRequest;
    previewCar = makeCar(vehicleColors[selectedModelIndex], false, selectedModelIndex);
    previewCar.position.set(0,0,0);
    previewCar.rotation.y = -0.62;
    previewCar.visible = true;
    scene.add(previewCar);
    garageName.textContent = vehicleNames[selectedModelIndex];
    garageCount.textContent = String(selectedModelIndex + 1).padStart(2,"0") + " / " + String(vehicleNames.length).padStart(2,"0");
    const profile = vehicleProfiles[selectedModelIndex] || { maker: "—", vehicleClass: "—", use: "—", model: "قيد التجهيز" };
    const profileIndex = String(selectedModelIndex + 1).padStart(2,"0") + " / " + String(vehicleNames.length).padStart(2,"0");
    garageInfo.index.textContent = profileIndex;
    garageInfo.title.textContent = vehicleNames[selectedModelIndex];
    garageInfo.maker.textContent = profile.maker;
    garageInfo.vehicleClass.textContent = profile.vehicleClass;
    garageInfo.use.textContent = profile.use;
    garageInfo.model.textContent = profile.model;
    loadWikipediaCarImage(vehicleNames[selectedModelIndex]);
    if (selectedModelIndex === 0) {
      wikiStatus.textContent = "تحميل المجسم ثلاثي الأبعاد...";
      loadDaciaLoganScene().then((source) => {
        if (!garageOpen || request !== previewModelRequest || selectedModelIndex !== 0) return;
        // Keep the complete showroom exterior visible; the source GLB currently
        // contains an exposed chassis and is not suitable as the visible vehicle.
        if (previewCar.userData.interiorGroup) {
          previewCar.remove(previewCar.userData.interiorGroup);
        }
        previewCar.visible = true;
        wikiStatus.textContent = "معاينة Dacia Logan — هيكل خارجي كامل";
      }).catch((error) => {
        console.error("Garage Dacia Logan preview failed:", error);
        if (request === previewModelRequest) {
          previewCar.visible = true;
          wikiStatus.textContent = "تعذر تحميل المجسم الأصلي؛ تظهر سيارة المعاينة الاحتياطية";
        }
      });
    }
  }
  function openGarage() {
    if (garageOpen) return;
    garageOpen = true;
    paused = true;
    garageSavedVisibility.clear();
    for (const object of scene.children) {
      garageSavedVisibility.set(object, object.visible);
      object.visible = object === previewCar || object === sun || object.isHemisphereLight || object === showroom;
    }
    garageElement.hidden = false;
    garageOpenButton.hidden = true;
    camera.position.set(7.2,4.1,7.5);
    camera.lookAt(0,0.85,0);
    showroom.visible=true;
    refreshGarage();
    camera.position.set(7.2,4.1,7.5);
    camera.lookAt(0,0.85,0);
  }
  function closeGarage() {
    if (!garageOpen) return;
    garageOpen = false;
    showroom.visible=false;
    // The preview is temporary: remove it before restoring the driving world.
    // This prevents a newly-created showroom car from remaining at the road origin.
    if (previewCar) {
      scene.remove(previewCar);
      previewCar = null;
    }
    for (const [object, visible] of garageSavedVisibility) {
      if (object !== previewCar) object.visible = visible;
    }
    garageSavedVisibility.clear();
    garageElement.hidden = true;
    garageOpenButton.hidden = false;
    paused = false;
    pauseButton.textContent = "إيقاف مؤقت";
    camera.position.set(player.position.x,6.5,12);
    statusLabel.textContent = "تم اختيار " + vehicleNames[selectedModelIndex];
  }
  let importedPlayerModel = null;
  let importedModelRequest = 0;
  const vehicleLoader = new GLTFLoader();
  // Resolve the asset relative to this module so GitHub Pages subpaths cannot break it.
  const daciaLoganUrl = new URL("../dacia_logan.glb", import.meta.url).href;
  let daciaLoganLoadPromise = null;
  function loadDaciaLoganScene() {
    if (!daciaLoganLoadPromise) {
      daciaLoganLoadPromise = new Promise((resolve, reject) => {
        vehicleLoader.load(daciaLoganUrl, (gltf) => resolve(gltf.scene), undefined, reject);
      });
    }
    // Each consumer receives its own scene graph while the 4.3 MB GLB downloads once.
    return daciaLoganLoadPromise.then((source) => source.clone(true));
  }
  function applySelectedVehicle() {
    const replacement = makeCar(vehicleColors[selectedModelIndex], true, selectedModelIndex);
    // Keep a snapshot: adding children to player removes them from replacement.children.
    // The old loop ran after re-parenting, so it hid nothing and left box-built geometry
    // overlapping the imported GLB body.
    const replacementParts = [...replacement.children];
    player.clear();
    const useImportedLogan = selectedModelIndex === 0;
    // Do not add the procedural placeholder at all for the Logan. This prevents
    // blue box-like body, roof, cabin and wheel meshes from showing through/around the GLB.
    if (!useImportedLogan) {
      for (const child of replacementParts) player.add(child);
    } else {
      // The current external GLB is an exposed chassis rather than a complete
      // road-ready body. Until a complete Logan asset is supplied, use the
      // complete sculpted exterior generated below; never display the stripped chassis.
      for (const child of replacementParts) {
        if (child !== replacement.userData.interiorGroup) player.add(child);
      }
    }
    // Keep the procedural wheel assemblies active for steering and rotation.
    player.userData.wheels = replacement.userData.wheels || [];
    player.userData.indicatorLights = replacement.userData.indicatorLights;
    // Preserve rear lamp material references when the procedural shell is replaced by the Logan GLB.
    player.userData.brakeLightMaterials = replacement.userData.brakeLightMaterials || [];
    player.userData.reverseLightMaterials = replacement.userData.reverseLightMaterials || [];
    player.userData.headlamps = headlamps;
    player.userData.cabinGlow = cabinGlow;
    // player.clear() removes the startup cockpit rig as well as the old car body.
    // Reattach it so the driver remains present after the imported vehicle is applied.
    if (!useImportedLogan && driverRig && driverRig.parent !== player) player.add(driverRig);
    if (useImportedLogan && driverRig && driverRig.parent === player) player.remove(driverRig);
    player.add(...headlamps, cabinGlow);
    if (importedPlayerModel) {
      player.remove(importedPlayerModel);
      importedPlayerModel = null;
    }
    if (selectedModelIndex === 0) {
      // Use the complete exterior model instead of the incomplete chassis GLB.
      // The imported asset remains available for later replacement after validation.
      player.visible = true;
      statusLabel.textContent = "Dacia Logan — هيكل خارجي كامل";
    }
  }
  // Apply the selected real vehicle on initial game load, not only after opening the garage.
  applySelectedVehicle();
  garageOpenButton.addEventListener("click", openGarage);
  document.querySelector("#garage-close").addEventListener("click", closeGarage);
  document.querySelector("#garage-prev").addEventListener("click", () => {
    selectedModelIndex = (selectedModelIndex + vehicleNames.length - 1) % vehicleNames.length;
    refreshGarage();
  });
  document.querySelector("#garage-next").addEventListener("click", () => {
    selectedModelIndex = (selectedModelIndex + 1) % vehicleNames.length;
    refreshGarage();
  });
  document.querySelector("#garage-start").addEventListener("click", () => {
    applySelectedVehicle();
    closeGarage();
    player.position.set(roadCenterX(5),0,5);
    player.userData.laneOffset = 0;
    speed = 0;
  });

  const traffic = [];
  const algerianModels = ["Dacia Logan"];
  for (let i = 0; i < 12; i++) {
    const lane = i % 3;
    const modelIndex = 0;
    // Empty transform group until the real Dacia GLB is ready: no primitive traffic cars.
    const car = new THREE.Group();
    car.name = "Dacia Logan traffic (GLB pending)";
    car.visible = false;
    car.userData.wheels = [];
    car.userData.indicatorLights = [];
    const trafficZ = -42 - Math.floor(i / 3) * 58 - (i % 3) * 9;
    car.position.set(roadCenterX(trafficZ) + lanes[lane], 0, trafficZ);
    car.userData.laneOffset = lanes[lane];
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

  // Use the same real Dacia Logan GLB for every traffic vehicle.
  // Procedural placeholder cars are removed instead of being left as toy-like boxes.
  loadDaciaLoganScene().then((source) => {
    const daciaTrafficTemplate = prepareLoganModel(source);
    daciaTrafficTemplate.traverse((node) => {
      if (!node.isMesh) return;
      node.frustumCulled = false;
      node.castShadow = false;
      node.receiveShadow = true;
      if (Array.isArray(node.material)) {
        node.material.forEach((mat) => { if (mat) mat.needsUpdate = true; });
      } else if (node.material) {
        node.material.needsUpdate = true;
      }
    });
    for (const car of traffic) {
      const realDacia = daciaTrafficTemplate.clone(true);
      realDacia.name = "Dacia Logan traffic vehicle";
      car.clear();
      car.add(realDacia);
      car.userData.wheels = [];
      car.userData.indicatorLights = [];
      car.userData.displayName = "Dacia Logan";
      car.visible = true;
    }
  }).catch((error) => {
    console.error("Traffic Dacia Logan GLB load failed:", error);
    // Traffic remains hidden if its shared source asset is unavailable.
    for (const car of traffic) car.visible = false;
  });


  // First open-world district: a compact Algerian coastal town with connected streets.
  const freeWorld = new THREE.Group();
  scene.add(freeWorld);
  // Cinematic environment details: distant atmospheric haze and roadside light poles.
  const streetLights = [];
  const poleMat = material(0x4b5557,0.48);
  const lampGlowMat = new THREE.MeshStandardMaterial({color:0xffe7ba,emissive:0xffbf72,emissiveIntensity:0.15});
  for(let i=0;i<12;i++){
    const x=(i%2===0?-1:1)*(12.5+(i%3)*1.5), z=-12-Math.floor(i/2)*20;
    const pole=new THREE.Group();
    const stem=new THREE.Mesh(new THREE.CylinderGeometry(0.09,0.13,5.8,8),poleMat);
    stem.position.y=2.9;pole.add(stem);
    const arm=new THREE.Mesh(new THREE.BoxGeometry(1.5,0.1,0.12),poleMat);
    arm.position.set(x<0?0.65:-0.65,5.55,0);pole.add(arm);
    const lamp=new THREE.Mesh(new THREE.BoxGeometry(0.52,0.16,0.38),lampGlowMat);
    lamp.position.set(x<0?1.3:-1.3,5.48,0);pole.add(lamp);
    const glow=new THREE.PointLight(0xffd49a,0,15,2);
    glow.position.copy(lamp.position);glow.position.y+=0.05;pole.add(glow);
    pole.position.set(roadCenterX(z)+x,0,z);freeWorld.add(pole);streetLights.push(glow);
  }
  const worldRoadMat = new THREE.MeshStandardMaterial({ color: 0x343a3b, roughness: 0.94 });
  const sidewalkMat = material(0xb9b5a9, 0.95);
  const houseMats = [0xd8c7aa, 0xcbb89c, 0xe0d6c3, 0xbcae98].map(c => material(c, 0.9));

  // Physically coherent Algiers coastal relief (stylized, not a surveyed DEM):
  // Mediterranean low coast to the north (-Z), a narrow coastal urban terrace,
  // rolling Sahel hills inland, and the Mitidja-side lowland beyond the ridge.
  const terrainGeometry = new THREE.BufferGeometry();
  const terrainPositions = [], terrainColors = [], terrainIndices = [];
  const terrainSize = 440, terrainSegments = 176;
  const gaussian = (x,z,cx,cz,rx,rz) =>
    Math.exp(-(((x-cx)/rx)**2 + ((z-cz)/rz)**2));
  const terrainHeight = (x,z) => {
    // Keep the built-up Mohammadia / mosque / boulevard corridor level.
    const urban = Math.abs(x) < 82 && z < 38 && z > -166;
    if (urban) return 0.02;
    // Broad low coastal shelf, then a gradual rise inland from the Mediterranean.
    const inland = THREE.MathUtils.smoothstep(z,-178,92);
    let h = 0.25 + 5.5 * inland;
    // Sahel coastal ridge system: elongated, rounded hills rather than random noise.
    h += 17 * gaussian(x,z,-132,72,72,142);
    h += 13 * gaussian(x,z,118,112,78,126);
    h += 8 * gaussian(x,z,-8,178,155,82);
    // Valleys cut through the hills toward the coast (wadi drainage).
    const wadiX = 96 + 0.16 * (z-20) + 10*Math.sin(z*0.012);
    const wadi = Math.exp(-(((x-wadiX)/13)**2));
    h -= wadi * 5.2 * THREE.MathUtils.smoothstep(z,-150,90);
    // Smoothly blend the terrain back to the flat developed corridor.
    const urbanBlend = THREE.MathUtils.smoothstep(Math.abs(x),68,92)
      * (1-THREE.MathUtils.smoothstep(z,22,55))
      * (1-THREE.MathUtils.smoothstep(z,-180,-160));
    h = THREE.MathUtils.lerp(0.02,h,urbanBlend);
    return Math.max(0.02,h);
  };
  for (let iz=0; iz<=terrainSegments; iz++) {
    const z = -terrainSize/2 + terrainSize * iz/terrainSegments;
    for (let ix=0; ix<=terrainSegments; ix++) {
      const x = -terrainSize/2 + terrainSize * ix/terrainSegments;
      const y = terrainHeight(x,z);
      terrainPositions.push(x,y,z);
      const tint = THREE.MathUtils.clamp(y / 24, 0, 1);
      const low = new THREE.Color(0xb0a17d), mid = new THREE.Color(0x8b9a68), high = new THREE.Color(0x526b4d);
      const color = tint < 0.45 ? low.clone().lerp(mid,tint/0.45) : mid.clone().lerp(high,(tint-0.45)/0.55);
      terrainColors.push(color.r,color.g,color.b);
      if (ix<terrainSegments && iz<terrainSegments) {
        const a=iz*(terrainSegments+1)+ix, b=a+1, c=a+terrainSegments+1, d=c+1;
        terrainIndices.push(a,c,b,b,c,d);
      }
    }
  }
  terrainGeometry.setAttribute("position",new THREE.Float32BufferAttribute(terrainPositions,3));
  terrainGeometry.setAttribute("color",new THREE.Float32BufferAttribute(terrainColors,3));
  terrainGeometry.setIndex(terrainIndices);
  terrainGeometry.computeVertexNormals();
  const terrainMesh = new THREE.Mesh(terrainGeometry,new THREE.MeshStandardMaterial({vertexColors:true,roughness:1}));
  terrainMesh.name = "Algiers coastal heightmap terrain";
  terrainMesh.receiveShadow = true;
  freeWorld.add(terrainMesh);

  const roadRects = [
    [0, -38, 18, 150], [0, 20, 150, 16], [-48, -58, 16, 100],
    [48, -58, 16, 100], [0, -112, 150, 16]
  ];
  for (const [x,z,w,d] of roadRects) {
    const street = new THREE.Mesh(new THREE.PlaneGeometry(w,d), worldRoadMat);
    street.rotation.x = -Math.PI/2; street.position.set(x,0.015,z); freeWorld.add(street);
    const centerLine = new THREE.Mesh(new THREE.PlaneGeometry(0.16,d-5), lanePaint);
    centerLine.rotation.x = -Math.PI/2; centerLine.position.set(x,0.03,z); freeWorld.add(centerLine);
  }
  // Town blocks and varied building silhouettes.
  for (let row=0; row<5; row++) {
    for (let col=0; col<6; col++) {
      if ((row===2 && col>=2 && col<=3) || (row===4 && col===2)) continue;
      const x = -66 + col*26;
      const z = -5 - row*27;
      const w = 10 + ((row+col)%3)*2;
      const h = 5 + ((row*3+col)%4)*2.2;
      const d = 11 + ((row+col*2)%3)*2;
      const building = new THREE.Group();
      const body = new THREE.Mesh(new THREE.BoxGeometry(w,h,d), houseMats[(row+col)%houseMats.length]);
      body.position.y=h/2; body.castShadow=true; body.receiveShadow=true; building.add(body);
      const roof = new THREE.Mesh(new THREE.BoxGeometry(w+0.5,0.35,d+0.5), material(0x8d5946,0.9));
      roof.position.y=h+0.16; building.add(roof);
      const windowMat = new THREE.MeshStandardMaterial({color:0x385663,roughness:0.3,metalness:0.12});
      for (const wx of [-w*0.25,w*0.25]) {
        const win = new THREE.Mesh(new THREE.BoxGeometry(1.4,1.45,0.08),windowMat);
        win.position.set(wx,Math.min(h*0.65,h-1),d/2+0.05); building.add(win);
      }
      addBuildingLightSystem(building, w, h, d, 1);
      building.position.set(x,0,z); freeWorld.add(building);
    }
  }
  // Great Mosque of Algiers-inspired landmark and access boulevard.
  const mosque = new THREE.Group();
  mosque.name = "Great Mosque of Algiers landmark";
  const mosqueStone = material(0xe7e1d2,0.82);
  const mosqueTrim = material(0xb69a69,0.58);
  const mosqueGlass = new THREE.MeshStandardMaterial({color:0x527987,roughness:0.2,metalness:0.18});
  const plaza = new THREE.Mesh(new THREE.BoxGeometry(62,0.22,52),material(0xb8b6aa,0.92));
  plaza.position.y=0.14; mosque.add(plaza);
  const prayerHall = new THREE.Mesh(new THREE.BoxGeometry(34,12,25),mosqueStone);
  prayerHall.position.set(0,6.2,0); prayerHall.castShadow=true; prayerHall.receiveShadow=true; mosque.add(prayerHall);
  const roof = new THREE.Mesh(new THREE.BoxGeometry(36,0.7,27),mosqueTrim);
  roof.position.set(0,12.55,0); mosque.add(roof);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(8,24,16,0,Math.PI*2,0,Math.PI/2),
    new THREE.MeshStandardMaterial({ color: 0xe7e1d2, roughness: 0.82, emissive: warm2700K, emissiveIntensity: 0 }));
  dome.scale.y=0.82; dome.position.set(0,12.8,0); mosque.add(dome);
  const mosqueStrips = [];
  for (let level=0; level<3; level++) {
    const strip = new THREE.Mesh(new THREE.BoxGeometry(30,0.11,0.09),
      new THREE.MeshStandardMaterial({ color: 0x3b2b1c, emissive: warm2700K, emissiveIntensity: 0 }));
    strip.position.set(0,2.0+level*4.3,12.62);
    mosque.add(strip); mosqueStrips.push(strip);
  }
  const domeCrescent = new THREE.Mesh(new THREE.ConeGeometry(0.45,2.4,8),mosqueTrim);
  domeCrescent.position.set(0,20.1,0); mosque.add(domeCrescent);
  for(let side=-1;side<=1;side+=2){
    for(let col=-2;col<=2;col++){
      const window = new THREE.Mesh(new THREE.BoxGeometry(2.1,4.2,0.16),mosqueGlass);
      window.position.set(col*5.8,7,side*12.62); mosque.add(window);
      const arch = new THREE.Mesh(new THREE.CylinderGeometry(1.05,1.05,0.18,16,1,false,0,Math.PI),mosqueTrim);
      arch.rotation.x= Math.PI/2; arch.position.set(col*5.8,9.15,side*12.7); mosque.add(arch);
    }
  }
  const minaret = new THREE.Group();
  const tower = new THREE.Mesh(new THREE.BoxGeometry(5.2,36,5.2),mosqueStone);
  tower.position.y=18; minaret.add(tower);
  for(let level=1;level<=4;level++){
    const balcony = new THREE.Mesh(new THREE.BoxGeometry(6.1,0.55,6.1),mosqueTrim);
    balcony.position.y=level*7.2; minaret.add(balcony);
  }
  const spire = new THREE.Mesh(new THREE.ConeGeometry(2.5,7,4),mosqueTrim);
  spire.position.y=39.5; minaret.add(spire);
  const mosqueLantern = new THREE.Mesh(new THREE.SphereGeometry(0.48,12,8),
    new THREE.MeshStandardMaterial({ color: 0xffd9a6, emissive: warm2700K, emissiveIntensity: 0 }));
  mosqueLantern.position.set(0,40.1,0); minaret.add(mosqueLantern);
  const mosqueLanternLight = new THREE.PointLight(warm2700K,0,12,2);
  mosqueLanternLight.position.copy(mosqueLantern.position); minaret.add(mosqueLanternLight);
  const mosqueDomeLight = new THREE.PointLight(warm2700K,0,19,2);
  mosqueDomeLight.position.set(0,15.0,0); mosque.add(mosqueDomeLight);
  minaret.position.set(23,0,-146); mosque.add(minaret);
  mosque.position.set(0,terrainHeight(0,-146),-146);
  freeWorld.add(mosque);
  const mosqueLighting = { strips: mosqueStrips, lantern: mosqueLantern, lanternLight: mosqueLanternLight, dome, domeLight: mosqueDomeLight };
  // Wide access boulevard, dashed centre markings and pale Algerian-style kerbs.
  const accessRoad = new THREE.Mesh(new THREE.PlaneGeometry(15,42),worldRoadMat);
  accessRoad.rotation.x=-Math.PI/2; accessRoad.position.set(0,0.035,-133); freeWorld.add(accessRoad);
  for(const side of [-1,1]){
    const kerb = new THREE.Mesh(new THREE.BoxGeometry(0.35,0.18,42),sidewalkMat);
    kerb.position.set(side*7.8,0.11,-133); freeWorld.add(kerb);
  }

  // Mediterranean shoreline north of the coastal city; beach/shelf and water
  // replace the former misplaced sea plane and decorative spherical "hills".
  const beach = new THREE.Mesh(new THREE.PlaneGeometry(440,24),material(0xc9b88e,0.98));
  beach.rotation.x=-Math.PI/2; beach.position.set(0,0.025,-190); freeWorld.add(beach);
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(520,100), new THREE.MeshStandardMaterial({color:0x287f9b,roughness:0.28,metalness:0.12}));
  sea.rotation.x=-Math.PI/2; sea.position.set(0,-0.08,-252); freeWorld.add(sea);
  const landmarkCanvas=document.createElement("canvas");
  landmarkCanvas.width=512; landmarkCanvas.height=128;
  const landmarkCtx=landmarkCanvas.getContext("2d");
  landmarkCtx.fillStyle="#12613f"; landmarkCtx.fillRect(0,0,512,128);
  landmarkCtx.strokeStyle="#f0d77d"; landmarkCtx.lineWidth=7; landmarkCtx.strokeRect(5,5,502,118);
  landmarkCtx.fillStyle="#fff"; landmarkCtx.font="bold 48px Tahoma"; landmarkCtx.textAlign="center";
  landmarkCtx.fillText("DZ DRIVE  •  الساحل الجزائري",256,82);
  const landmark=new THREE.Mesh(new THREE.PlaneGeometry(16,4),new THREE.MeshStandardMaterial({map:new THREE.CanvasTexture(landmarkCanvas),roughness:0.8}));
  landmark.position.set(0,8,-132); freeWorld.add(landmark);
  let freeRoam = false;
  let heading = 0;
  let lateralVelocity = 0;
  const freeWorldButton = document.querySelector("#free-roam");
  const lampPosts = streetLights;
  function setFreeRoam(enabled) {
    freeRoam = enabled;
    road.visible = !enabled;
    potholes.forEach(o => o.visible = !enabled);
    ground.visible = !enabled;
    laneMarks.forEach(o=>o.visible=!enabled);
    roadEdges.forEach(o=>o.visible=!enabled);
    sidewalks.forEach(o=>o.visible=!enabled);
    curbs.forEach(o=>o.visible=!enabled);
    roadside.forEach(o=>o.visible=!enabled);
    railSegments.forEach(o=>o.mesh.visible=!enabled);
    scenery.forEach(o=>o.visible=!enabled);
    traffic.forEach(o=>o.visible=!enabled);
    freeWorld.visible = enabled;
    player.position.set(0,0,5);
    player.userData.laneOffset=0;
    heading=0; lateralVelocity=0; player.rotation.y=0; speed=0;
    freeWorldButton.textContent = enabled ? "وضع الطريق السريع" : "استكشاف العالم";
    statusLabel.textContent = enabled ? "استكشاف حر — الساحل الجزائري" : "الطريق السريع الجزائري";
  }

  // Expanded connected terrain: mountain road to the west and an arid plateau to the east.
  const mountainMat = material(0x53684d, 1);
  const sandMat = material(0xb89a68, 1);
  const rockMat = material(0x77766d, 1);
  const mountainZone = new THREE.Group();
  const desertZone = new THREE.Group();
  freeWorld.add(mountainZone, desertZone);
  for (let i=0;i<12;i++) {
    const peak = new THREE.Mesh(new THREE.ConeGeometry(17+(i%4)*5, 22+(i%5)*6, 7), i%3===0?rockMat:mountainMat);
    peak.position.set(-125-(i%3)*18, 5, -155+(i%4)*42);
    peak.rotation.z=(i%2?1:-1)*0.12;
    mountainZone.add(peak);
  }
  const plateau = new THREE.Mesh(new THREE.PlaneGeometry(115,205),sandMat);
  plateau.rotation.x=-Math.PI/2; plateau.position.set(120,-0.1,-55); desertZone.add(plateau);
  // A winding asphalt connector joins the coastal town to the mountain and plateau districts.
  function addWindingRoad(points,width=10) {
    const positions=[], indices=[];
    for(let i=0;i<points.length;i++) {
      const p=points[i], prev=points[Math.max(0,i-1)], next=points[Math.min(points.length-1,i+1)];
      const dx=next[0]-prev[0], dz=next[1]-prev[1], len=Math.hypot(dx,dz)||1;
      const nx=-dz/len, nz=dx/len;
      positions.push(p[0]+nx*width/2,0.04,p[1]+nz*width/2,p[0]-nx*width/2,0.04,p[1]-nz*width/2);
      if(i>0){const a=(i-1)*2,b=a+1,c=i*2,d=c+1;indices.push(a,b,c,b,d,c);}
    }
    const geo=new THREE.BufferGeometry();
    geo.setAttribute("position",new THREE.Float32BufferAttribute(positions,3));
    geo.setIndex(indices);geo.computeVertexNormals();
    const mesh=new THREE.Mesh(geo,worldRoadMat);mesh.receiveShadow=true;freeWorld.add(mesh);
    for(let i=0;i<points.length-1;i+=2){
      const p=points[i],q=points[i+1];
      const dash=new THREE.Mesh(new THREE.BoxGeometry(0.14,0.025,Math.hypot(q[0]-p[0],q[1]-p[1])*0.55),lanePaint);
      dash.position.set((p[0]+q[0])/2,0.07,(p[1]+q[1])/2);
      dash.rotation.y=-Math.atan2(q[0]-p[0],q[1]-p[1]);freeWorld.add(dash);
    }
  }
  addWindingRoad([[45,-38],[62,-55],[75,-78],[92,-92],[108,-118],[126,-138],[145,-158],[160,-178]],11);
  addWindingRoad([[-48,-58],[-66,-76],[-82,-92],[-92,-115],[-112,-130],[-130,-151],[-145,-174]],10);
  // Landmark clusters distinguish the new districts.
  for(let i=0;i<16;i++){
    const x=78+(i%4)*15, z=-12-Math.floor(i/4)*28;
    const rock=new THREE.Mesh(new THREE.DodecahedronGeometry(2.2+(i%3)),rockMat);
    rock.position.set(x,1.4,z);rock.scale.y=0.7;desertZone.add(rock);
  }
  for(let i=0;i<8;i++){
    const tree=new THREE.Group();
    const trunk=new THREE.Mesh(new THREE.CylinderGeometry(0.22,0.34,3.6,7),material(0x77543a));
    trunk.position.y=1.8;tree.add(trunk);
    const crown=new THREE.Mesh(new THREE.SphereGeometry(2.2,9,7),material(0x426b42));
    crown.position.y=4.0;tree.add(crown);
    tree.position.set(-105+(i%3)*12,0,-25-Math.floor(i/3)*38);mountainZone.add(tree);
  }
  freeWorld.visible=false;
  freeWorldButton.addEventListener("click",()=>setFreeRoam(!freeRoam));

  const keys=new Set();
  // Manual indicators: J = left, L = right, K = cancel. Steering input
  // still flashes the corresponding side automatically when no manual signal is set.
  let manualSignalDirection=0;
  let hazardLights=false;
  // H toggles both hazard indicators; J/L select a side and K cancels it.
  // Manual clutch and five-speed transmission: hold C, tap E/Q to shift.
  let clutchPedal=0,currentGear=1,engineRpm=950,gearLock=false;
  const gearRatios=[0,3.25,2.05,1.42,1.0,0.78];
  addEventListener("keydown", (event) => {
    const key = event.key.toLowerCase();
    if (["arrowleft", "arrowright", "arrowup", "arrowdown", " "].includes(key)) event.preventDefault();
    keys.add(key);
    if (key === "j") { hazardLights=false; manualSignalDirection = -1; }
    else if (key === "l") { hazardLights=false; manualSignalDirection = 1; }
    else if (key === "k") { hazardLights=false; manualSignalDirection = 0; }
    else if (key === "h" && !event.repeat) hazardLights = !hazardLights;
  });
  addEventListener("keyup", (event) => keys.delete(event.key.toLowerCase()));
  addEventListener("blur", () => keys.clear());
  // Pointer controls share the same input state as the keyboard.
  const touchButtons = document.querySelectorAll(".control-btn[data-key]");
  for (const button of touchButtons) {
    const key = button.dataset.key;
    const release = () => {
      keys.delete(key);
      button.classList.remove("is-pressed");
    };
    button.addEventListener("pointerdown", (event) => {
      event.preventDefault();
      keys.add(key);
      button.classList.add("is-pressed");
      button.setPointerCapture?.(event.pointerId);
    });
    button.addEventListener("pointerup", release);
    button.addEventListener("pointercancel", release);
    button.addEventListener("lostpointercapture", release);
    button.addEventListener("contextmenu", (event) => event.preventDefault());
  }


  let speed = 0;
  let elapsed = 0;
  let sunriseProgress = 0;
  const sunriseDuration = 210; // seconds of active race time from pre-dawn to sunrise
  const sunriseStartElevation = -0.035;
  const sunriseEndElevation = 0.24;
  function updateSunrise(dt) {
    if (nightMode || paused) return;
    sunriseProgress = Math.min(1, sunriseProgress + dt / sunriseDuration);
    const eased = sunriseProgress * sunriseProgress * (3 - 2 * sunriseProgress);
    const elevation = THREE.MathUtils.lerp(sunriseStartElevation, sunriseEndElevation, eased);
    const azimuth = 0.08 + Math.sin(sunriseProgress * Math.PI) * 0.035;
    const horizontal = Math.sqrt(Math.max(0, 1 - elevation * elevation));
    const direction = new THREE.Vector3(Math.sin(azimuth) * horizontal, elevation, -Math.cos(azimuth) * horizontal).normalize();
    skyUniforms.sunDirection.value.copy(direction);
    skyUniforms.sunElevation.value = elevation;
    skyUniforms.sunAzimuth.value = azimuth;
    sun.position.copy(direction).multiplyScalar(310);
    sun.intensity = THREE.MathUtils.lerp(0.28, 2.05, eased);
    sun.color.setHSL(0.095 - eased * 0.012, 0.72, 0.68 + eased * 0.08);
    sunDisc.position.copy(direction).multiplyScalar(310);
    sunDisc.scale.setScalar(0.78 + eased * 0.22);
    const haze = new THREE.Color(0x9ab9cb).lerp(new THREE.Color(0x84a9c4), eased);
    const warmHorizon = new THREE.Color(0xd28a62).lerp(new THREE.Color(0x9bbbd0), eased);
    scene.fog.color.copy(haze.clone().lerp(warmHorizon, 0.12 * (1 - eased)));
    skyHemisphere.color.set(0x86b9ee).lerp(new THREE.Color(0xb9d9f4), eased);
    skyHemisphere.groundColor.set(0x394b5a).lerp(new THREE.Color(0x687b80), eased);
    coolFill.color.set(0x91c5ff).lerp(new THREE.Color(0xb5d8ff), eased);
    warmRim.color.set(0xffa56d).lerp(new THREE.Color(0xffd0a0), eased);
  }

  let collisionCooldown = 0;
  let distanceKm = 0;
  let overtakes = 0;
  let boost = 100;
  let paused = false;
  cameraButton.addEventListener("click", () => {
    hoodCamera = !hoodCamera;
    cameraButton.textContent = hoodCamera ? "كاميرا خلفية" : "كاميرا أمامية";
  });
  weatherButton.addEventListener("click", () => {
    nightMode = !nightMode;
    buildingLightsEnabled = nightMode;
    buildingLightProgress = 0;
    player.userData.headlamps.forEach(light=>light.intensity=nightMode?3.2:0);
    player.userData.cabinGlow.intensity=nightMode?0.35:0;
    sun.intensity=nightMode?0.28:Math.max(0.18, 0.35 + skyUniforms.sunElevation.value * 3.2);
    nightAmbient.visible=nightMode;
    lampPosts.forEach(light=>light.intensity=nightMode?1.6:0);
    skyDome.visible=!nightMode;
    sunDisc.visible=!nightMode;
    scene.background.set(nightMode ? 0x101a32 : 0x5e87a8);
    scene.fog.color.set(nightMode ? 0x101a32 : 0x91b4c8);
    weatherButton.textContent = nightMode ? "وضع النهار" : "ليل / نهار";
  });

  const rainButton = document.querySelector("#rain-toggle");
  rainButton?.addEventListener("click", () => {
    rainActive = !rainActive;
    rainStreaks.visible = rainActive;
    puddleReflectors.forEach(reflector => reflector.visible = rainActive);
    asphalt.roughness = rainActive ? 0.34 : 0.96;
    asphalt.metalness = rainActive ? 0.16 : 0.025;
    asphalt.needsUpdate = true;
    rainButton.textContent = rainActive ? "إيقاف المطر" : "تشغيل المطر";
    statusLabel.textContent = rainActive ? "طقس ممطر — سطح الطريق مبلل" : "توقف المطر — سطح الطريق جاف";
  });
  function playHorn() {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) { statusLabel.textContent = "الصوت غير مدعوم في هذا المتصفح"; return; }
    const audio = new AudioContextClass();
    const oscillator = audio.createOscillator();
    const gain = audio.createGain();
    oscillator.type = "sawtooth";
    oscillator.frequency.setValueAtTime(390, audio.currentTime);
    oscillator.frequency.setValueAtTime(330, audio.currentTime + 0.18);
    gain.gain.setValueAtTime(0.0001, audio.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.12, audio.currentTime + 0.025);
    gain.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + 0.48);
    oscillator.connect(gain); gain.connect(audio.destination);
    oscillator.start(); oscillator.stop(audio.currentTime + 0.5);
    oscillator.onended = () => audio.close();
  }
  hornButton.addEventListener("click", playHorn);
  const countedTraffic = new WeakSet();
  pauseButton.addEventListener("click", () => {
    paused = !paused;
    pauseButton.textContent = paused ? "متابعة" : "إيقاف مؤقت";
    statusLabel.textContent = paused ? "اللعبة متوقفة مؤقتاً" : "استأنفت القيادة";
  });
  document.querySelector("#reset").addEventListener("click", () => {
    player.userData.laneOffset = 0;
    player.position.x = roadCenterX(player.position.z);
    player.rotation.z = 0;
    speed = 0;
    for (let i = 0; i < traffic.length; i++) {
      const car = traffic[i];
      const lane = i % 3;
      car.userData.lane = lane;
      car.userData.targetLane = lane;
      car.userData.speed = car.userData.cruiseSpeed;
      car.userData.changeCooldown = 1.5 + (i % 4);
      const resetZ = -42 - Math.floor(i / 3) * 58 - (i % 3) * 9;
      car.userData.laneOffset = lanes[lane];
      car.position.set(roadCenterX(resetZ) + lanes[lane], 0, resetZ);
    }
    statusLabel.textContent = "جاهز للانطلاق";
  });

  // A lane change is allowed only when the destination lane has safe space
  // both ahead and behind. Cars return to their lane after passing slower traffic.
  function laneIsClear(car, laneIndex) {
    const x = lanes[laneIndex];
    return traffic.every((other) => {
      if (other === car || Math.abs(other.userData.laneOffset - x) > 1.65) return true;
      return Math.abs(other.position.z - car.position.z) > 17;
    }) && !(Math.abs(player.userData.laneOffset - x) < 1.65 && Math.abs(player.position.z - car.position.z) < 19);
  }

  function chooseLane(car) {
    const current = car.userData.lane;
    let blocker = null;
    for (const other of traffic) {
      if (other === car || Math.abs(other.userData.laneOffset - lanes[current]) > 1.65) continue;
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
        car.userData.signalDirection = Math.sign(choices[0] - current);
        car.userData.signalUntil = elapsed + 2.8;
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

  const playerSpeedSafe = (kmh) => kmh / 3.6 / 0.37;

  const clock = new THREE.Clock();
  // Real local street map for Mohammadia / El Harrach. Roads and fuel POIs are fetched from OpenStreetMap data.
  if (routeMapElement && typeof L !== "undefined") {
    routeMap = L.map(routeMapElement, { zoomControl: true, attributionControl: true, scrollWheelZoom: true, dragging: true })
      .setView([36.7558, 3.1452], 15);
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
    }).addTo(routeMap);
    const osmRoads = L.layerGroup().addTo(routeMap);
    const fuelLayer = L.layerGroup().addTo(routeMap);
    const localQuery = '[out:json][timeout:20];(way["highway"~"motorway|trunk|primary|secondary|tertiary"](36.73,3.08,36.79,3.21);node["amenity"="fuel"](36.73,3.08,36.79,3.21);way["amenity"="fuel"](36.73,3.08,36.79,3.21););out geom center tags;';
    fetch("https://overpass-api.de/api/interpreter", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8" },
      body: "data=" + encodeURIComponent(localQuery)
    }).then(response => {
      if (!response.ok) throw new Error("OpenStreetMap data request failed: " + response.status);
      return response.json();
    }).then(data => {
      for (const element of (data.elements || [])) {
        const tags = element.tags || {};
        if (tags.highway && Array.isArray(element.geometry) && element.geometry.length > 1) {
          const coords = element.geometry.map(point => [point.lat, point.lon]);
          const major = ["motorway","trunk","primary"].includes(tags.highway);
          L.polyline(coords, {
            color: major ? "#d6a83e" : "#527a9b",
            weight: major ? 4 : 2.4,
            opacity: major ? 0.82 : 0.62,
            lineCap: "round",
            lineJoin: "round"
          }).bindTooltip(tags.name || tags.ref || "طريق").addTo(osmRoads);
        }
        if (tags.amenity === "fuel") {
          const lat = element.lat ?? element.center?.lat;
          const lon = element.lon ?? element.center?.lon;
          if (Number.isFinite(lat) && Number.isFinite(lon)) {
            const label = tags.name || tags.brand || tags.operator || "محطة وقود";
            L.circleMarker([lat, lon], {
              radius: 7, color: "#fff", weight: 2,
              fillColor: "#16834f", fillOpacity: 1
            }).bindPopup("<strong>" + String(label).replace(/[&<>"]/g, ch => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[ch])) + "</strong><br>محطة وقود — بيانات OpenStreetMap")
              .addTo(fuelLayer);
          }
        }
      }
      statusLabel.textContent = "خريطة المحمدية والحرّاش: تم تحميل الطرق ومحطات الوقود";
    }).catch(error => {
      console.warn("Local OSM overlay unavailable:", error);
      statusLabel.textContent = "الخريطة الأساسية متاحة؛ تعذر تحميل طبقة تفاصيل الطرق الآن";
    });
    setTimeout(() => routeMap?.invalidateSize(), 300);
  }

  // Distance-based LOD over recycled roadside and traffic pools.
  const STREAM_NEAR = 95;
  const STREAM_FAR = 225;
  const TRAFFIC_FAR = 285;
  function applyDistanceLod(object, distance, farLimit, shadowLimit = 85) {
    const shouldBeVisible = distance <= farLimit;
    if (object.visible !== shouldBeVisible) object.visible = shouldBeVisible;
    const shadowsEnabled = distance <= shadowLimit;
    if (object.userData.lodShadowsEnabled !== shadowsEnabled) {
      object.userData.lodShadowsEnabled = shadowsEnabled;
      object.traverse(child => {
        if (!child.isMesh) return;
        if (child.userData.lodOriginalCastShadow === undefined) child.userData.lodOriginalCastShadow = child.castShadow;
        child.castShadow = shadowsEnabled && child.userData.lodOriginalCastShadow;
      });
    }
  }

  function animate() {
    requestAnimationFrame(animate);
    const dt = Math.min(clock.getDelta(), 0.04);
    // Smoothly trade pixel count for stable frame pacing; never resize every frame.
    fpsSampleTime += dt;
    fpsSampleFrames++;
    if (fpsSampleTime >= 1.25) {
      const sampledFps = fpsSampleFrames / fpsSampleTime;
      const now = elapsed;
      if (now - lastResolutionChange > 2.5) {
        let nextScale = renderScale;
        if (sampledFps < 42) nextScale = Math.max(0.62, renderScale - 0.08);
        else if (sampledFps > 57) nextScale = Math.min(Math.min(devicePixelRatio || 1, 1), 0.96, renderScale + 0.04);
        if (Math.abs(nextScale - renderScale) >= 0.035) {
          renderScale = nextScale;
          renderer.setPixelRatio(renderScale);
          renderer.setSize(innerWidth, innerHeight);
          lastResolutionChange = now;
        }
      }
      fpsSampleTime = 0;
      fpsSampleFrames = 0;
    }
    if (garageOpen) {
      if(previewCar)previewCar.rotation.y+=dt*0.12;
        renderFrame();
      return;
    }
    if (paused) {
      renderFrame();
      return;
    }
    elapsed += dt;
    updateSunrise(dt);
    updateBuildingLights(dt);
    const facadeT = buildingLightsEnabled ? buildingLightProgress : 0;
    mosqueLighting.strips.forEach((strip,index) => {
      strip.material.emissiveIntensity = 2.4 * THREE.MathUtils.clamp((facadeT-index*0.4)/0.4,0,1);
    });
    mosqueLighting.lantern.material.emissiveIntensity = buildingLightsEnabled ? 2.8 * THREE.MathUtils.clamp((facadeT-1.2)/0.25,0,1) : 0;
    mosqueLighting.lanternLight.intensity = buildingLightsEnabled ? 1.1 * THREE.MathUtils.clamp((facadeT-1.2)/0.25,0,1) : 0;
    mosqueLighting.dome.material.emissiveIntensity = buildingLightsEnabled ? 0.55 * THREE.MathUtils.clamp((facadeT-1.5)/0.35,0,1) : 0;
    mosqueLighting.domeLight.intensity = buildingLightsEnabled ? 1.5 * THREE.MathUtils.clamp((facadeT-1.5)/0.35,0,1) : 0;
    collisionCooldown = Math.max(0, collisionCooldown - dt);

    const accelerating = keys.has("arrowup") || keys.has("w");
    const braking = keys.has("arrowdown") || keys.has("s");
    const nitroActive=(keys.has("shift")||keys.has(" "))&&boost>0&&!braking;
    clutchPedal=keys.has("c")?1:0;
    const coupledRpm=(speed*33.6)*(gearRatios[currentGear]||0)*3.65/60;
    engineRpm=THREE.MathUtils.clamp(
      THREE.MathUtils.damp(engineRpm,clutchPedal?(accelerating?3800:900):Math.max(850,coupledRpm),clutchPedal?2.8:5.2,dt),
      800,6800
    );
    // Logan-like naturally aspirated petrol torque curve: strongest in the mid-range,
    // progressively weaker near idle and the rev limit.
    const rpmFraction=THREE.MathUtils.clamp((engineRpm-850)/5000,0,1);
    const torqueCurve=0.48+0.52*Math.sin(rpmFraction*Math.PI*0.72);
    const gearEfficiency=clutchPedal?0:THREE.MathUtils.clamp(1-Math.abs(engineRpm-coupledRpm)/9000,0.72,1);
    if(!keys.has("e")&&!keys.has("q"))gearLock=false;
    if(!gearLock&&keys.has("e")){gearLock=true;if(clutchPedal)currentGear=Math.min(5,currentGear+1);else statusLabel.textContent="اضغط C لفصل الكلتش قبل تبديل السرعة";}
    if(!gearLock&&keys.has("q")){gearLock=true;if(clutchPedal)currentGear=Math.max(1,currentGear-1);else statusLabel.textContent="اضغط C لفصل الكلتش قبل تبديل السرعة";}
    boost = THREE.MathUtils.clamp(boost + (nitroActive ? -30 : 12) * dt, 0, 100);
    const left = keys.has("arrowleft") || keys.has("a");
    const right = keys.has("arrowright") || keys.has("d");
    // Convert approximate wheel force to km/h/s. Lower gears pull harder, while
    // aerodynamic drag and rolling resistance naturally limit acceleration at speed.
    const gearPull=[0,12.0,8.0,5.8,4.3,3.3][currentGear]||0;
    const engineAcceleration=accelerating&&!clutchPedal?gearPull*torqueCurve*gearEfficiency:0;
    const rollingResistance=speed>0.5?0.65:0;
    const aerodynamicDrag=0.000085*speed*speed;
    const engineBraking=accelerating?0:(speed>0.5?1.15:0);
    speed+=(engineAcceleration-rollingResistance-aerodynamicDrag-engineBraking)*dt;
    if(nitroActive&&!clutchPedal)speed+=10*dt;
    if (braking) speed -= 48 * dt;
    speed = THREE.MathUtils.clamp(speed, 0, nitroActive ? 235 : 190);
    distanceKm += (speed / 3.6) * dt / 1000;
    distanceLabel.textContent = distanceKm.toFixed(2);
    boostFill.style.width = `${boost}%`;
    boostValue.textContent = `${Math.round(boost)}%`;

    // World +X is screen-right from the chase camera, so left input must move toward -X.
    const steering = (right ? 1 : 0) - (left ? 1 : 0);
    if (freeRoam) {
      const forwardSpeed = speed / 3.6;
      const turnAuthority = THREE.MathUtils.clamp(forwardSpeed / 8, 0.18, 1.45);
      heading += steering * (0.42 + turnAuthority * 0.72) * dt;
      const driftInput = braking && Math.abs(steering) > 0.12;
      const lateralTarget = steering * forwardSpeed * (driftInput ? 0.62 : 0.2);
      lateralVelocity = THREE.MathUtils.damp(lateralVelocity, lateralTarget, driftInput ? 1.05 : 5.8, dt);
      if (driftInput) lateralVelocity += steering * forwardSpeed * 0.34 * dt;
      const forwardX = Math.sin(heading) * forwardSpeed;
      const forwardZ = -Math.cos(heading) * forwardSpeed;
      const sideX = Math.cos(heading) * lateralVelocity;
      const sideZ = Math.sin(heading) * lateralVelocity;
      player.position.x += (forwardX + sideX) * dt;
      player.position.z += (forwardZ + sideZ) * dt;
      player.position.x = THREE.MathUtils.clamp(player.position.x, -160, 175);
      player.position.z = THREE.MathUtils.clamp(player.position.z, -195, 55);
      player.rotation.y = heading;
      const slipAngle = Math.atan2(lateralVelocity, Math.max(2, forwardSpeed));
      player.rotation.z = THREE.MathUtils.damp(player.rotation.z, -steering * 0.025 - slipAngle * 0.13, 4.5, dt);
    } else {
      // Highway vehicle dynamics: steering builds lateral velocity instead of teleporting the car sideways.
      const speedMps = speed / 3.6;
      // Speed-sensitive steering: reduce front-wheel angle as speed rises, then
      // limit lateral acceleration to a plausible tyre-grip envelope.
      const steeringLimit = THREE.MathUtils.clamp(0.42 - speedMps * 0.008, 0.10, 0.42);
      const steeringAngle = steering * steeringLimit;
      player.userData.steeringAngle = THREE.MathUtils.damp(
        player.userData.steeringAngle || 0, steeringAngle, 6.2, dt
      );
      const grip = braking ? 4.2 : 7.4;
      const rawLateralAcceleration =
        speedMps * speedMps * Math.tan(player.userData.steeringAngle) / 2.75;
      const lateralAcceleration = THREE.MathUtils.clamp(rawLateralAcceleration, -7.2, 7.2);
      player.userData.lateralAcceleration = lateralAcceleration;
      lateralVelocity += lateralAcceleration * dt;
      lateralVelocity *= Math.exp(-grip * dt);
      if (Math.abs(steering) < 0.01 && Math.abs(lateralVelocity) < 0.025) lateralVelocity = 0;
      player.userData.laneOffset = THREE.MathUtils.clamp(
        player.userData.laneOffset + lateralVelocity * dt, -6.2, 6.2
      );
      // Move the actual player car down the fixed road; roadside buildings remain world-static.
      player.position.z -= speedMps * dt;
      player.position.x = roadCenterX(player.position.z) + player.userData.laneOffset;
      const roadHeading = roadYaw(player.position.z);
      const slipAngle = Math.atan2(lateralVelocity, Math.max(3, speedMps));
      player.rotation.y = roadHeading - slipAngle * 0.72;
      const lateralLoad = player.userData.lateralAcceleration || 0;
      const bodyRoll = THREE.MathUtils.clamp(-lateralLoad / 9.81 * 0.055, -0.055, 0.055);
      player.rotation.z = THREE.MathUtils.damp(player.rotation.z, bodyRoll, 4.4, dt);
    }
    const driverSteer = player.userData.steeringAngle || 0;
    // Turn signals blink on the side the driver is steering toward.
    const playerSignal = hazardLights ? 0 : (manualSignalDirection || (Math.abs(steering) > 0.035 ? Math.sign(steering) : 0));
    player.userData.signalDirection = playerSignal;
    player.userData.signalUntil = playerSignal ? elapsed + 0.18 : 0;
    const blinkOn = Math.floor(elapsed * 2.8) % 2 === 0;
    const updateIndicators = (vehicle, direction, active, hazards=false) => {
      for (const lamp of vehicle.userData.indicatorLights || []) {
        const side = Math.sign(lamp.position.x);
        const selected = hazards || (direction !== 0 && side === direction);
        const lit = active && selected && blinkOn;
        lamp.material.emissiveIntensity = lit ? 2.6 : 0;
        lamp.material.color.setHex(lit ? 0xffc15b : 0x6f4a20);
      }
    };
    updateIndicators(player, playerSignal, true, hazardLights);
    if(player.userData.driverHead) player.userData.driverHead.rotation.y=THREE.MathUtils.damp(player.userData.driverHead.rotation.y,-driverSteer*0.16,7,dt);
    if(player.userData.steeringWheel) player.userData.steeringWheel.rotation.z=THREE.MathUtils.damp(player.userData.steeringWheel.rotation.z,-driverSteer*0.48,9,dt);
    if(player.userData.cabinSteeringWheel) player.userData.cabinSteeringWheel.rotation.z=THREE.MathUtils.damp(player.userData.cabinSteeringWheel.rotation.z,-driverSteer*0.52,9,dt);
    const brakeLampLevel = braking ? 3.2 : (nightMode ? 0.75 : 0.45);
    for(const lampMaterial of player.userData.brakeLightMaterials || []) lampMaterial.emissiveIntensity=brakeLampLevel;
    for(const lampMaterial of player.userData.reverseLightMaterials || []) lampMaterial.emissiveIntensity=0;
    // Damped collision yaw impulse; steering gradually regains authority after impact.
    player.userData.collisionYawVelocity = player.userData.collisionYawVelocity || 0;
    if (!freeRoam && Math.abs(player.userData.collisionYawVelocity) > 0.001) {
      player.rotation.y += player.userData.collisionYawVelocity * dt;
      player.userData.collisionYawVelocity *= Math.exp(-3.8 * dt);
    }
    // Spring-damper response when a wheel crosses a pothole.
    player.userData.suspensionOffset = player.userData.suspensionOffset || 0;
    player.userData.suspensionVelocity = player.userData.suspensionVelocity || 0;
    player.userData.suspensionVelocity += (-player.userData.suspensionOffset * 54 - player.userData.suspensionVelocity * 15.5) * dt;
    player.userData.suspensionOffset += player.userData.suspensionVelocity * dt;
    // Limit suspension travel so the chassis stays planted over the road surface.
    player.userData.suspensionOffset = THREE.MathUtils.clamp(player.userData.suspensionOffset, -0.012, 0.022);
    player.position.y = player.userData.suspensionOffset;
    player.userData.potholeShake = Math.max(0, (player.userData.potholeShake || 0) - dt);
    // Longitudinal weight transfer: nose dips under braking and lifts slightly under power.
    const pitchTarget = braking ? 0.032 : (accelerating && !clutchPedal ? -0.012 : 0);
    player.rotation.x = THREE.MathUtils.damp(player.rotation.x, pitchTarget, 5.5, dt);
    for (const wheel of player.userData.wheels) {
      wheel.mesh.rotation.x -= playerSpeedSafe(speed) * dt;
      wheel.mesh.rotation.y = wheel.front ? -(player.userData.steeringAngle || 0) * 0.72 : 0;
    }
    const playerSpeed = speed / 3.6;

    if (!freeRoam) {
    // Fixed-world driving: road mesh, lane markings, potholes, barriers and buildings
    // stay at their world coordinates while the player advances along the road.
    // Only visibility/LOD changes with distance; never scroll the road underneath the car.
    for (const mark of laneMarks) {
      mark.visible = Math.abs(mark.userData.roadZ - player.position.z) <= STREAM_NEAR;
    }
    // Keep curved-road markings, sidewalks and raised curbs aligned to the local road tangent.
    for (const item of [...roadEdges,...sidewalks,...curbs]) {
      item.position.x = roadCenterX(item.userData.roadZ) + item.userData.roadOffset;
      item.rotation.y = roadYaw(item.userData.roadZ);
      item.visible = Math.abs(item.userData.roadZ-player.position.z) <= STREAM_FAR;
    }
    for (const mark of laneMarks) {
      mark.position.x = roadCenterX(mark.userData.roadZ) + mark.userData.roadOffset;
      mark.rotation.y = roadYaw(mark.userData.roadZ);
    }
    for (const pit of potholes) {
      pit.visible = Math.abs(pit.position.z - player.position.z) <= STREAM_NEAR;
      pit.userData.hitCooldown = Math.max(0, (pit.userData.hitCooldown || 0) - dt);
      const longitudinalHit = Math.abs(pit.position.z - player.position.z) < 1.65;
      const lateralHit = Math.abs(pit.position.x - player.position.x) < 1.05;
      if (longitudinalHit && lateralHit && pit.userData.hitCooldown <= 0) {
        pit.userData.hitCooldown = 1.1;
        // A pothole gives a short, damped suspension kick rather than launching the car.
        player.userData.suspensionVelocity = (player.userData.suspensionVelocity || 0) + 0.72;
        player.userData.potholeShake = 0.22;
        speed = Math.max(0, speed - 5.5);
        lateralVelocity += (Math.random() - 0.5) * 1.3;
      }
    }
    for (const edge of roadEdges) {
      edge.visible = Math.abs(edge.position.z - player.position.z) <= STREAM_FAR;
    }
    for (const post of roadside) {
      post.visible = Math.abs(post.position.z - player.position.z) <= STREAM_FAR;
    }
    for (const rail of railSegments) {
      rail.mesh.visible = Math.abs(rail.z - player.position.z) <= STREAM_FAR;
    }
    // Buildings, palms, signs and all road furniture remain fixed in world space.
    for (const item of scenery) {
      if (item.userData.roadZ !== undefined) {
        item.position.x = roadCenterX(item.userData.roadZ) + item.userData.roadOffset;
        item.rotation.y = roadYaw(item.userData.roadZ);
      }
      applyDistanceLod(item, Math.abs(item.position.z - player.position.z), STREAM_FAR, STREAM_NEAR);
    }

    for (const car of traffic) {
      car.userData.changeCooldown -= dt;
      if (car.userData.signalUntil < elapsed) car.userData.signalDirection = 0;
      updateIndicators(car, car.userData.signalDirection || 0, true);
      if (car.userData.changeCooldown <= 0) {
        chooseLane(car);
        car.userData.changeCooldown = 1.2;
      }
      const targetOffset = lanes[car.userData.targetLane];
      car.userData.laneOffset = THREE.MathUtils.damp(car.userData.laneOffset, targetOffset, 1.9, dt);
      if (car.userData.impactKick) {
        car.userData.laneOffset += car.userData.impactKick * dt;
        car.userData.impactKick = THREE.MathUtils.damp(car.userData.impactKick, 0, 3.8, dt);
        if (Math.abs(car.userData.impactKick) < 0.08) car.userData.impactKick = 0;
      }
      car.position.x = roadCenterX(car.position.z) + car.userData.laneOffset;
      car.rotation.y = roadYaw(car.position.z);
      applyDistanceLod(car, Math.abs(car.position.z - player.position.z), TRAFFIC_FAR, STREAM_NEAR);
      if (Math.abs(car.userData.laneOffset - targetOffset) < 0.12) car.userData.lane = car.userData.targetLane;

      // Traffic vehicles move in world space independently of the player.
      car.position.z -= (car.userData.speed / 3.6) * dt;
      if (car.position.z > player.position.z + 34) {
        const farthest = Math.min(...traffic.map((item) => item.position.z));
        const lane = Math.floor(Math.random() * lanes.length);
        const spawnZ = player.position.z - 95 - Math.random() * 45;
        car.userData.laneOffset = lanes[lane];
        car.position.set(roadCenterX(spawnZ) + lanes[lane], 0, spawnZ);
        car.userData.lane = lane;
        car.userData.targetLane = lane;
        car.userData.speed = car.userData.cruiseSpeed;
        car.userData.changeCooldown = 2 + Math.random() * 2;
      }

      // Physical traffic collision: detect overlapping vehicle bounds and
      // apply an impact response instead of allowing cars to pass through.
      const dx = player.position.x - car.position.x;
      const dz = player.position.z - car.position.z;
      const overlapX = 1.85 - Math.abs(dx);
      const overlapZ = 3.65 - Math.abs(dz);
      if (overlapX > 0 && overlapZ > 0 && collisionCooldown <= 0) {
        const impactSide = Math.abs(dx) > 0.08 ? Math.sign(dx) : (Math.random() < 0.5 ? -1 : 1);
        const impactStrength = THREE.MathUtils.clamp(speed / 175, 0.18, 1);
        const impactSpeed = speed / 3.6;
        speed = Math.max(0, speed * (1 - 0.48 * impactStrength) - 8 - impactStrength * 16);
        lateralVelocity += impactSide * (1.6 + impactSpeed * 0.11);
        player.userData.collisionYawVelocity = (player.userData.collisionYawVelocity || 0) - impactSide * (0.55 + impactStrength * 0.9);
        player.userData.suspensionVelocity = (player.userData.suspensionVelocity || 0) + 1.8 + impactStrength * 2.2;
        const separation = Math.min(1.55, overlapX * 0.82 + 0.22);
        player.userData.laneOffset = THREE.MathUtils.clamp(player.userData.laneOffset + impactSide * separation, -7.2, 7.2);
        car.userData.laneOffset = THREE.MathUtils.clamp(car.userData.laneOffset - impactSide * separation * 0.72, -7.4, 7.4);
        car.userData.targetLane = car.userData.lane;
        car.userData.changeCooldown = 2.2;
        car.userData.impactKick = -impactSide * (2.2 + impactStrength * 3.2);
        player.rotation.z = impactSide * (0.12 + impactStrength * 0.12);
        collisionCooldown = 1.05;
        statusLabel.textContent = "اصطدام قوي — فقدان توازن السيارة";
        statusLabel.classList.add("over");
        camera.position.x += impactSide * (0.45 + impactStrength * 0.6);
        camera.position.y += 0.2 + impactStrength * 0.25;
      }
    }

    }

    if (collisionCooldown === 0) {
      if (freeRoam) statusLabel.textContent = "استكشاف حر — الساحل الجزائري";
      else if (speed < 1) statusLabel.textContent = "جاهز للانطلاق";
      else if (speed > 130) statusLabel.textContent = "سرعة مرتفعة — انتبه للطريق";
      else statusLabel.textContent = "الطريق السريع الجزائري";
    }

    speedLabel.textContent = Math.round(speed);
    if (speedNeedle) speedNeedle.style.transform = `translateX(-50%) rotate(${-90 + THREE.MathUtils.clamp(speed / 220, 0, 1) * 180}deg)`;
    const cameraRoadX = roadCenterX(player.position.z - 13);
    if (freeRoam) {
      const behindX = player.position.x - Math.sin(heading) * 10;
      const behindZ = player.position.z + Math.cos(heading) * 10;
      camera.position.x = THREE.MathUtils.damp(camera.position.x, behindX, 4, dt);
      camera.position.y = THREE.MathUtils.damp(camera.position.y, 6, 4, dt);
      camera.position.z = THREE.MathUtils.damp(camera.position.z, behindZ, 4, dt);
      camera.lookAt(player.position.x + Math.sin(heading)*8, 1.2, player.position.z - Math.cos(heading)*8);
    } else if (hoodCamera) {
      camera.position.set(player.position.x, 2.15, player.position.z + 0.25);
      camera.lookAt(player.position.x, 1.65, player.position.z - 22);
    } else {
      const chaseYaw = freeRoam ? heading : roadYaw(player.position.z);
      const forwardX = Math.sin(chaseYaw);
      const forwardZ = -Math.cos(chaseYaw);
      const chaseTarget = new THREE.Vector3(
        player.position.x - forwardX * 11.5,
        player.position.y + 4.8,
        player.position.z - forwardZ * 11.5
      );
      camera.position.x = THREE.MathUtils.damp(camera.position.x, chaseTarget.x, 5.2, dt);
      camera.position.y = THREE.MathUtils.damp(camera.position.y, chaseTarget.y, 5.2, dt);
      camera.position.z = THREE.MathUtils.damp(camera.position.z, chaseTarget.z, 5.2, dt);
      camera.lookAt(
        player.position.x + forwardX * 10,
        player.position.y + 1.15,
        player.position.z + forwardZ * 10
      );
    }
    statusLabel.dataset.drivetrain="D"+currentGear+" | "+Math.round(engineRpm)+" RPM | CL "+Math.round(clutchPedal*100)+"%";
    updateRain(dt);
    // Increase temporal blur gently with speed; keep it almost off at low speed.
    renderFrame();
  }

  requestAnimationFrame(animate);
  addEventListener("resize", () => {
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(renderScale);
    renderer.setSize(innerWidth, innerHeight);
  });
  addEventListener("error", event => {
    errorLabel.textContent = "خطأ أثناء تشغيل اللعبة: " + (event.message || "خطأ JavaScript غير معروف");
    errorLabel.style.display = "block";
  });
  addEventListener("unhandledrejection", event => {
    errorLabel.textContent = "تعذر تحميل مورد: " + String(event.reason?.message || event.reason || "خطأ شبكة");
    errorLabel.style.display = "block";
  });
} catch (error) {
  errorLabel.textContent = "تعذر تشغيل اللعبة: " + error.message;
  errorLabel.style.display = "block";
  console.error("DZ DRIVE startup error:", error);
}
