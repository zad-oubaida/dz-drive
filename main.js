import { createRoad, updateRoad, getLanePositions, setRoadCurve, populateRoadFeatures, drawRoad as drawEnhancedRoad } from './road.js';
import { createCar, updateCar, resetCar, checkCollision, drawCar, CAR_MODELS, getCarSpecs, shakeDamage } from './car.js';
import { updateSpeed, updateStatus, updateScore, updateHighScore } from './ui.js';

// Initialize game state
const state = {
  speed: 0,
  score: 0,
  highScore: parseInt(localStorage.getItem('dzDriveHighScore') || '0'),
  gameOver: false,
  level: 1,
  particles: [],

  // Forza-like state
  distance: 0.00,
  overtakes: 0,
  gear: 1,
  currentRPM: 0,
  maxRPM: 6500,

  // Boost/Nitro state
  boostActive: false,
  boostLevel: 100,
  nitroConsumption: 0,

  // Car selection
  carModel: 'renaultSymbol',

  // Pause & toggles
  isPaused: false,
  isNightMode: false,
  hornActive: false,

  // Suspension system - smooth driver experience
  suspension: {
    yOffset: 0,
    velocity: 0,
    acceleration: 0,
    stiffness: 15000,
    damping: 2000,
    gravity: 9.8,
    targetY: 0,
    currentY: 0,
    speedY: 0
  },

  // Road features state
  featureCount: 0,
  bumpWarning: false,
  potholeWarning: false,

  // Active features tracking
  activeBumps: [],
  activePotholes: [],

  // Suspension compression from road features
  suspensionCompression: 0,
  lastRoadY: 0
};

// DOM elements
const gameDiv = document.getElementById('game');
const speedEl = document.getElementById('speed');
const statusEl = document.getElementById('status');
const resetBtn = document.getElementById('reset');
const errorEl = document.getElementById('error');
const scoreEl = document.createElement('div');
scoreEl.id = 'score';
scoreEl.style.cssText = `
  position: absolute;
  top: 80px;
  right: 20px;
  background: #0d0c1a;
  padding: 8px 16px;
  border-radius: 20px;
  font-size: 0.85rem;
  color: #888;
`;
gameDiv.appendChild(scoreEl);

// Create canvas for rendering
const canvas = document.createElement('canvas');
canvas.width = gameDiv.clientWidth;
canvas.height = gameDiv.clientHeight - 100;
gameDiv.appendChild(canvas);
const ctx = canvas.getContext('2d');

// Resize canvas when window resizes
window.addEventListener('resize', () => {
  canvas.width = gameDiv.clientWidth;
  canvas.height = gameDiv.clientHeight - 100;
  road = createRoad(canvas.width, canvas.height);
  car = resetCar(state.carModel, canvas.width, canvas.height);
  state.suspension = {
    yOffset: 0,
    velocity: 0,
    acceleration: 0,
    stiffness: 15000,
    damping: 2000,
    gravity: 9.8,
    targetY: 0,
    currentY: 0,
    speedY: 0
  };
  state.activeBumps = [];
  state.activePotholes = [];
  state.suspensionCompression = 0;
  state.lastRoadY = 0;
  scoreEl.style.right = '20px';
});

// Initialize game objects
let road = createRoad(canvas.width, canvas.height);
let car = resetCar(state.carModel, canvas.width, canvas.height);
let trafficCars = [];
let particles = [];
let gameLoopId = 0;

// Game settings
const MAX_SPEED = 180;
const GEAR_RATIOS = [3.2, 2.1, 1.5, 1.2, 1.0, 0.8];
const FINAL_DRIVE = 3.5;

// Input handling
const keys = {
  ArrowUp: false,
  ArrowDown: false,
  ArrowLeft: false,
  ArrowRight: false,
  w: false,
  a: false,
  s: false,
  d: false,
  Shift: false
};

document.addEventListener('keydown', (e) => {
  if (keys.hasOwnProperty(e.key)) {
    keys[e.key] = true;
    if (e.key === 'Shift') {
      keys.Shift = true;
    }
    e.preventDefault();
  }
});

document.addEventListener('keyup', (e) => {
  if (keys.hasOwnProperty(e.key)) {
    keys[e.key] = false;
  }
  if (e.key === 'Shift') {
    keys.Shift = false;
  }
});

// Create traffic cars
function createTrafficCars(count, road) {
  const cars = [];
  for (let i = 0; i < count; i++) {
    const laneIndex = Math.floor(Math.random() * 4);
    const laneX = getLanePositions(canvas.width)[laneIndex];
    cars.push({
      x: laneX,
      y: i * 200 - canvas.height,
      width: 50,
      height: 80,
      color: ['#e74c3c', '#3498db', '#2ecc71', '#f1c40f'][laneIndex],
      speed: 2 + Math.random() * 2,
    });
  }
  return cars;
}

// Spawn particles
function spawnParticles(x, y, color) {
  const particleCount = 15;
  for (let i = 0; i < particleCount; i++) {
    particles.push({
      x: x,
      y: y,
      vx: (Math.random() - 0.5) * 8,
      vy: (Math.random() - 0.5) * 8,
      color: color || '#e74c3c',
      size: 2 + Math.random() * 4,
      life: 1,
      decay: 0.02 + Math.random() * 0.02,
    });
  }
}

// Game loop
let lastTime = 0;
function gameLoop(timestamp) {
  if (state.gameOver) {
    // Still render game over screen
    ctx.fillStyle = 'rgba(0, 0, 0, 0.7)';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = 'white';
    ctx.font = '40px Arial';
    ctx.textAlign = 'center';
    ctx.fillText('لعبة منتهية', canvas.width / 2, canvas.height / 2 - 20);
    ctx.font = '20px Arial';
    ctx.fillText(`النقطة: ${Math.floor(state.score)}`, canvas.width / 2, canvas.height / 2 + 20);
    ctx.fillText(`سجل: ${Math.floor(state.highScore)}`, canvas.width / 2, canvas.height / 2 + 50);
    ctx.fillText('اضغط لإعادة التشغيل', canvas.width / 2, canvas.height / 2 + 80);
    return;
  }

  const deltaTime = timestamp - lastTime;
  lastTime = timestamp;

  // Populate road features periodically
  if (state.featureCount % 100 === 0) {
    populateRoadFeatures(road, 0.02, 0.01, 0.4);
  }
  state.featureCount++;

  // Update boost/nitro state
  if (keys.Shift) {
    state.boostLevel = Math.max(0, state.boostLevel - 2);
    state.boostActive = state.boostLevel > 0;
  } else {
    if (state.boostLevel < 100) {
      state.boostLevel = Math.min(100, state.boostLevel + 1);
    }
    state.boostActive = false;
  }

  // Update car physics with Forza-like system
  car = updateCar(car, keys, deltaTime, canvas.width, canvas.height, state.boostActive);

  // Update RPM and gear
  const speedKmH = Math.abs(car.velocity.x) * 3.6;
  state.currentRPM = Math.max(1000, Math.min(6500, Math.round(speedKmH * 100 / (car.gear * 10))));

  // Gear shifting logic
  if (keys.ArrowUp && state.currentRPM > state.maxRPM * 0.85 && car.gear < 6) {
    car.gear += 1;
    state.currentRPM = 1000;
  }
  if (keys.ArrowDown && car.currentRPM < 2000 && car.gear > 1) {
    car.gear -= 1;
    state.currentRPM = 5000;
  }

  // Update speed display
  state.speed = Math.round(car.velocity.x * 3.6);
  state.speed = Math.max(0, Math.min(MAX_SPEED, state.speed));
  updateSpeed(state.speed);

  // Update distance
  state.distance += (state.speed * deltaTime / 3600) / 10;
  document.getElementById('distance').textContent = state.distance.toFixed(2);

  // Update overtakes
  for (const tc of trafficCars) {
    if (
      car.x + car.width / 2 > tc.x - tc.width / 2 &&
      car.x - car.width / 2 < tc.x + tc.width / 2 &&
      car.y < tc.y
    ) {
      state.overtakes++;
      document.getElementById('overtakes').textContent = state.overtakes;
    }
  }

  // Update road with bumps, potholes, and curves
  road = updateRoad(road, deltaTime, canvas.width);

  // Handle suspension compression from road features
  // Check for bumps/potholes under the car
  const carLaneIndex = Math.round((car.x - getLanePositions(canvas.width)[0]) / (canvas.width / 4));
  carLaneIndex = Math.max(0, Math.min(3, carLaneIndex));
  const carLaneX = getLanePositions(canvas.width)[carLaneIndex];

  // Check bumps in car's lane
  for (const bump of road.bumps) {
    if (
      Math.abs(bump.x - carLaneX) < canvas.width / 4 &&
      bump.y > canvas.height - 200 &&
      bump.y < canvas.height - 50
    ) {
      // Calculate suspension compression
      const impactSeverity = bump.severity;
      state.suspensionCompression = Math.max(0, state.suspensionCompression + impactSeverity * 0.1);
      state.activeBumps.push({
        x: bump.x,
        severity: bump.severity,
        timestamp: timestamp
      });

      // Limit active bumps array
      if (state.activeBumps.length > 5) {
        state.activeBumps.shift();
      }

      // Visual warning
      state.bumpWarning = true;
      setTimeout(() => { state.bumpWarning = false; }, 200);
    }
  }

  // Check potholes in car's lane
  for (const pothole of road.potholes) {
    if (
      Math.abs(pothole.x - carLaneX) < canvas.width / 4 &&
      pothole.y > canvas.height - 200 &&
      pothole.y < canvas.height - 50
    ) {
      // Calculate suspension compression
      const impactSeverity = pothole.severity;
      state.suspensionCompression = Math.max(0, state.suspensionCompression + impactSeverity * 0.15);
      state.activePotholes.push({
        x: pothole.x,
        severity: pothole.severity,
        timestamp: timestamp
      });

      // Limit active potholes array
      if (state.activePotholes.length > 5) {
        state.activePotholes.shift();
      }

      // Visual warning
      state.potholeWarning = true;
      setTimeout(() => { state.potholeWarning = false; }, 300);
    }
  }

  // Update road features count
  state.featureCount = road.bumps.length + road.potholes.length;

  // Update traffic cars
  trafficCars = trafficCars.map(tc => ({
    ...tc,
    y: tc.y + tc.speed * (deltaTime / 16.67),
  }));

  // Spawn new traffic cars
  if (trafficCars.length < 6 && Math.random() < 0.02) {
    trafficCars = [...trafficCars, ...createTrafficCars(1, road)];
  }

  // Remove off-screen traffic cars
  trafficCars = trafficCars.filter(tc => tc.y < canvas.height + 100);

  // Check collisions
  for (const tc of trafficCars) {
    if (
      Math.abs(car.x - tc.x) < (car.width + tc.width) / 2 &&
      Math.abs(car.y - tc.y) < (car.height + tc.height) / 2
    ) {
      state.gameOver = true;
      updateStatus('اصطدمت بسيارة!');
      errorEl.textContent = 'حادثة مرورية!';
      ctx.fillStyle = 'red';
      ctx.font = '30px Arial';
      ctx.textAlign = 'center';
      ctx.fillText('اصطدمت بسيارة', canvas.width / 2, canvas.height / 2);
      spawnParticles(car.x, car.y, '#e74c3c');
      if (state.score > state.highScore) {
        state.highScore = state.score;
        localStorage.setItem('dzDriveHighScore', state.highScore.toString());
        updateStatus('رقم قياسي جديد!');
      }
      return;
    }
  }

  // Update particles
  particles = particles.filter(p => {
    p.x += p.vx * (deltaTime / 16.67);
    p.y += p.vy * (deltaTime / 16.67);
    p.life -= p.decay;
    return p.life > 0;
  });

  // Draw road with enhanced features
  drawEnhancedRoad(ctx, road, canvas.width);

  // Draw everything else
  drawGame();

  // Update score
  state.score += deltaTime / 1000;
  updateStatus(`السرعة: ${state.speed} KM/H | مستوى: ${state.level} | Features: ${state.featureCount}`);
  scoreEl.textContent = `النقاط: ${Math.floor(state.score)}`;

  // Continue game loop
  gameLoopId = requestAnimationFrame(gameLoop);
}

// Draw game function
function drawGame() {
  // Clear canvas
  ctx.fillStyle = '#0a0a1a';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Draw road
  drawEnhancedRoad(ctx, road, canvas.width);

  // Draw traffic cars
  for (const tc of trafficCars) {
    ctx.fillStyle = tc.color;
    ctx.fillRect(tc.x - tc.width / 2, tc.y - tc.height / 2, tc.width, tc.height);
    ctx.fillStyle = 'white';
    ctx.font = '14px Arial';
    ctx.textAlign = 'center';
    ctx.fillText('🚙', tc.x, tc.y + 12);
  }

  // Draw car with Forza-like graphics
  drawCar(ctx, car, canvas.width, canvas.height);

  // Draw particles
  for (const p of particles) {
    ctx.fillStyle = p.color;
    ctx.globalAlpha = p.life;
    ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
  }
  ctx.globalAlpha = 1;

  // Draw lane markers
  const laneWidth = canvas.width / 4;
  for (let i = 1; i <= 3; i++) {
    const x = canvas.width * i / 4;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.3)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let j = -canvas.height; j < canvas.height * 2; j += 30) {
      ctx.moveTo(x, j);
      ctx.lineTo(x, j + 15);
    }
    ctx.stroke();
  }
}

// Start game
function startGame() {
  state.gameOver = false;
  state.speed = 0;
  state.score = 0;
  state.distance = 0.00;
  state.overtakes = 0;
  state.boostLevel = 100;
  state.boostActive = false;
  car = resetCar(state.carModel, canvas.width, canvas.height);
  road = createRoad(canvas.width, canvas.height);
  trafficCars = createTrafficCars(3, road);
  particles = [];
  state.featureCount = 0;
  state.activeBumps = [];
  state.activePotholes = [];
  state.suspensionCompression = 0;
  state.lastRoadY = 0;
  updateSpeed(0);
  updateStatus('جاهز للانطلاق');
  errorEl.textContent = '';
  document.getElementById('distance').textContent = '0.00';
  document.getElementById('overtakes').textContent = '0';
  document.getElementById('boost-value').textContent = '100%';
  document.getElementById('boost-fill').style.width = '100%';

  lastTime = 0;
  if (gameLoopId) cancelAnimationFrame(gameLoopId);
  requestAnimationFrame(gameLoop);
}

// Reset button
resetBtn.addEventListener('click', startGame);

// Initialize CSS for new UI elements
const style = document.createElement('style');
style.textContent `
  canvas {
    display: block;
    background: linear-gradient(90deg, #1a1a2e 0%, #16213e 100%);
  }

  /* HUD Stats */
  .hud-stats {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 15px 20px;
    background: linear-gradient(135deg, #1a0a2e 0%, #0d0c1a 100%);
    border-bottom: 2px solid #1e1e3a;
    border-radius: 8px 8px 0 0;
  }

  .speed-box {
    display: flex;
    align-items: center;
    gap: 8px;
    background: #0d0c1a;
    padding: 8px 16px;
    border-radius: 20px;
    border: 1px solid #1e1e3a;
    font-size: 1.2rem;
    font-weight: bold;
    color: #e83e8c;
  }

  .stat-box {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 4px;
    background: #0d0c1a;
    padding: 8px 16px;
    border-radius: 20px;
    border: 1px solid #1e1e3a;
    font-size: 0.85rem;
    min-width: 80px;
    text-align: center;
  }

  .stat-box strong {
    color: #e83e8c;
    font-size: 1.5rem;
  }

  .stat-box span {
    font-size: 0.7rem;
    color: #666;
    text-transform: uppercase;
    letter-spacing: 1px;
  }

  /* Boost Panel */
  .boost-panel {
    background: linear-gradient(135deg, #1a0a2e 0%, #0d0c1a 100%);
    padding: 15px 20px;
    border-top: 2px solid #3e0e45;
    border-radius: 0 0 8px 8x;
    display: flex;
    justify-content: space-between;
    align-items: center;
  }

  .boost-panel .boost-label {
    color: #aaa;
    font-size: 0.85rem;
  }

  .boost-panel .boost-value {
    color: #fff;
    font-size: 1.2rem;
    min-width: 40px;
    text-align: right;
  }

  .boost-panel .boost-track {
    width: 200px;
    height: 12px;
    background: #1e1e3a;
    border-radius: 6px;
    overflow: hidden;
    margin: 0 10px;
  }

  .boost-panel .boost-track div {
    height: 100%;
    width: 100%;
    background: linear-gradient(90deg, #e74c3c, #f1c40f);
    transition: width 0.3s ease;
  }

  .boost-panel strong {
    font-size: 1rem;
    min-width: 40px;
    text-align: right;
  }

  /* Touch Controls */
  .touch-controls {
    padding: 15px 20px;
    background: linear-gradient(135deg, #1a0a2e 0%, #0d0c1a 100%);
    border-top: 2px solid #3e0e45;
    margin-top: 10px;
  }

  .steering-controls {
    display: flex;
    justify-content: center;
    gap: 10px;
    margin-bottom: 10px;
  }

  .pedal-controls {
    display: flex;
    justify-content: center;
    gap: 15px;
  }

  .control-btn {
    background: #e83e8c;
    color: white;
    border: none;
    padding: 8px 16px;
    border-radius: 4px;
    cursor: pointer;
    font-size: 0.85rem;
    min-width: 40px;
    text-align: center;
    transition: background 0.3s;
  }

  .control-btn:hover {
    background: #d62a7a;
  }

  .control-btn:active {
    transform: scale(0.95);
  }

  .brake-btn {
    background: #e74c3c;
  }

  .accelerate-btn {
    background: #f1c40f;
    color: #000;
  }

  .nitro-btn {
    background: #e67e22;
  }

  .boost-panel button {
    background: #3e0e45;
    color: white;
    border: 1px solid #1e1e3a;
    padding: 6px 12px;
    border-radius: 4px;
    font-size: 0.75rem;
    min-width: 50px;
  }

  /* Error message */
  #error {
    background: rgba(255, 0, 0, 0.2);
    border: 1px solid #ff5555;
    padding: 10px 15px;
    border-radius: 4px;
    margin: 10px 0;
    display: none;
    font-size: 0.85rem;
    color: #ff8888;
    background: rgba(255, 0, 0, 0.15);
    border-color: #ff6b35;
  }
`;

// Add touch control handlers
document.querySelectorAll('.control-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    const key = btn.getAttribute('data-key');
    if (key === 'arrowleft') {
      keys.ArrowLeft = true;
    } else if (key === 'arrowright') {
      keys.ArrowRight = true;
    } else if (key === 'arrowdown') {
      keys.ArrowDown = true;
    } else if (key === 'arrowup') {
      keys.ArrowUp = true;
    } else if (key === 'shift') {
      keys.Shift = true;
    }
  });
});

document.querySelectorAll('.control-btn').forEach(btn => {
  btn.addEventListener('mouseup', () => {
    const key = btn.getAttribute('data-key');
    if (key === 'arrowleft') {
      keys.ArrowLeft = false;
    } else if (key === 'arrowright') {
      keys.ArrowRight = false;
    } else if (key === 'arrowdown') {
      keys.ArrowDown = false;
    } else if (key === 'arrowup') {
      keys.ArrowUp = false;
    } else if (key === 'shift') {
      keys.Shift = false;
    }
  });
});

// Start game
startGame();
