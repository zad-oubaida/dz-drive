import { createRoad, updateRoad, getLanePositions } from './road.js';
import { createCar, updateCar, resetCar, checkCollision, CAR_MODELS, drawCar } from './car.js';
import { updateSpeed, updateStatus, updateScore } from './ui.js';

// Initialize game state
const state = {
  speed: 0,
  score: 0,
  highScore: parseInt(localStorage.getItem('dzDriveHighScore') || '0'),
  gameOver: false,
  level: 1,
  particles: [],

  // New HUD state
  distance: 0.00,           // مسافة مقطوعة (KM)
  overtakes: 0,            // عدد عمليات التجاوز
  boostActive: false,      // هل النيترو مشغل
  boostLevel: 100,         // مستوى النيترو (0-100%)
  isPaused: false,         // هل اللعبة موقفة
  isNightMode: false,      // وضع النهار/الليل
  hornActive: false,       // هل البوق مشغل

  // Car model
  carModel: 'renaultSymbol',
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
  // Recreate road with new dimensions
  road = createRoad(canvas.width, canvas.height);
  car = resetCar(canvas.width, canvas.height);
  state.carModel = 'renaultSymbol'; // Reset to default model
  scoreEl.style.right = '20px';
});

// Initialize game objects
let road = createRoad(canvas.width, canvas.height);
let car = resetCar(canvas.width, canvas.height, state.carModel);
let trafficCars = [];
let particles = [];
let gameLoopId = 0;

// Power and friction settings
const CAR_POWER = 0.8;
const FRICTION = 0.99;
const MAX_SPEED = 180;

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
  Shift: false,     // لنيترو
};

// Handle keyboard input
document.addEventListener('keydown', (e) => {
  if (keys.hasOwnProperty(e.key)) {
    keys[e.key] = true;
    e.preventDefault();
  }
  // nitro with Shift
  if (e.key === 'Shift') {
    keys.Shift = true;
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
    const laneIndex = Math.floor(Math.random() * 3);
    const laneX = getLanePositions(canvas.width)[laneIndex];
    cars.push({
      x: laneX,
      y: i * 200 - canvas.height,
      width: 50,
      height: 80,
      color: ['#e74c3c', '#3498db', '#2ecc71'][laneIndex],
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

  // Update boost/ nitro state
  if (keys.Shift) {
    state.boostLevel = Math.max(0, state.boostLevel - 1); // استهلاك النيترو
    state.boostActive = state.boostLevel > 0;
    if (state.boostLevel <= 0) {
      state.boostActive = false;
    }
  } else {
    // regenerating nitro slowly when not used
    if (state.boostLevel < 100) {
      state.boostLevel = Math.min(100, state.boostLevel + 0.5);
    }
  }

  // Update car physics
  car = updateCar(car, keys, deltaTime, canvas.width, canvas.height, CAR_POWER, FRICTION, MAX_SPEED, state.boostActive);

  // Update speed display
  state.speed = Math.round(car.velocity.x * 3.6);
  state.speed = Math.max(0, Math.min(MAX_SPEED, state.speed));
  updateSpeed(state.speed);

  // Update distance (based on speed and time)
  state.distance += (state.speed * deltaTime / 3600) / 10; // Convert to KM
  document.getElementById('distance').textContent = state.distance.toFixed(2);

  // Update overtakes count (simplified - check if we pass traffic cars)
  // Check for overtakes against traffic
  for (const tc of trafficCars) {
    if (
      car.x + car.width / 2 > tc.x - tc.width / 2 &&
      car.x - car.width / 2 < tc.x + tc.width / 2 &&
      car.y < tc.y && // We're behind the traffic car
      state.lastOvertakeY === undefined || car.y < state.lastOvertakeY
    ) {
      state.overtakes++;
      state.lastOvertakeY = car.y + car.height;
      document.getElementById('overtakes').textContent = state.overtakes;
    }
  }

  // Update road
  road = updateRoad(road, deltaTime, canvas.width);

  // Update traffic cars
  trafficCars = trafficCars.map(tc => ({
    ...tc,
    y: tc.y + tc.speed * (deltaTime / 16.67),
  }));

  // Spawn new traffic cars
  if (trafficCars.length < 5 && Math.random() < 0.02) {
    trafficCars = [...trafficCars, ...createTrafficCars(1, road)];
  }

  // Remove off-screen traffic cars
  trafficCars = trafficCars.filter(tc => tc.y < canvas.height + 100);

  // Check collisions with traffic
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
      // Add particles
      spawnParticles(car.x, car.y, '#e74c3c');
      // Update high score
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

  // Draw road
  drawRoad(ctx, road, canvas.width);

  // Draw everything else
  drawGame();

  // Update score
  state.score += deltaTime / 1000;
  updateStatus(`السرعة: ${state.speed} KM/H | مستوى: ${state.level}`);
  scoreEl.textContent = `النقاط: ${Math.floor(state.score)}`;

  // Continue game loop
  gameLoopId = requestAnimationFrame(gameLoop);
}

// Draw game function
function drawGame() {
  // Clear canvas (keep the clear, but draw road first via separate function)
  ctx.fillStyle = '#0a0a1a';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Draw road using dedicated function
  drawRoad(ctx, road, canvas.width);

  // Draw traffic cars
  for (const tc of trafficCars) {
    ctx.fillStyle = tc.color;
    ctx.fillRect(tc.x - tc.width / 2, tc.y - tc.height / 2, tc.width, tc.height);
    ctx.fillStyle = 'white';
    ctx.font = '14px Arial';
    ctx.textAlign = 'center';
    ctx.fillText('🚙', tc.x, tc.y + 12);
  }

  // Draw car using the enhanced drawCar function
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
    // Dashed line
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
  state.isPaused = false;
  state.isNightMode = false;
  state.hornActive = false;
  state.lastOvertakeY = undefined;
  car = resetCar(state.carModel, canvas.width, canvas.height);
  road = createRoad(canvas.width, canvas.height);
  trafficCars = createTrafficCars(3, road);
  particles = [];
  updateSpeed(0);
  updateStatus('جاهز للانطلاق');
  errorEl.textContent = '';
  scoreEl.textContent = 'النقاط: 0';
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
  }

  .stat-box {
    display: flex;
    align-items: center;
    gap: 8px;
    background: #0d0c1a;
    padding: 8px 16px;
    border-radius: 20px;
    border: 1px solid #1e1e3a;
    font-size: 0.85rem;
    min-width: 80px;
    text-align: center;
  }

  /* Boost Panel */
  .boost-panel {
    background: linear-gradient(135deg, #1a0a2e 0%, #0d0c1a 100%);
    padding: 15px 20px;
    border-top: 2px solid #1e1e3a;
    border-radius: 0 0 8px 8px;
    display: flex;
    justify-content: space-between;
    align-items: center;
  }

  .boost-panel .boost-track {
    width: 150px;
    height: 8px;
    background: #1e1e3a;
    border-radius: 4px;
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
    border-top: 2px solid #1e1e3a;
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

  .control-btn:active {
    transform: scale(0.95);
  }

  /* Buttons in boost panel */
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
