import { createRoad, updateRoad, getLanePositions } from './road.js';
import { createCar, updateCar, resetCar, checkCollision } from './car.js';
import { updateSpeed, updateStatus } from './ui.js';

// Initialize game state
const state = {
  speed: 0,
  score: 0,
  highScore: parseInt(localStorage.getItem('dzDriveHighScore') || '0'),
  gameOver: false,
  level: 1,
  particles: [],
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
  scoreEl.style.right = '20px';
});

// Initialize game objects
let road = createRoad(canvas.width, canvas.height);
let car = resetCar(canvas.width, canvas.height);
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
};

document.addEventListener('keydown', (e) => {
  if (keys.hasOwnProperty(e.key)) {
    keys[e.key] = true;
    e.preventDefault();
  }
});

document.addEventListener('keyup', (e) => {
  if (keys.hasOwnProperty(e.key)) {
    keys[e.key] = false;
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

  // Update car physics
  car = updateCar(car, keys, deltaTime, canvas.width, canvas.height, CAR_POWER, FRICTION, MAX_SPEED);

  // Update speed display
  state.speed = Math.round(car.velocity.x * 3.6);
  state.speed = Math.max(0, Math.min(MAX_SPEED, state.speed));
  updateSpeed(state.speed);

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

  // Draw car
  ctx.fillStyle = '#e74c3c';
  ctx.fillRect(car.x - car.width / 2, car.y - car.height / 2, car.width, car.height);
  // Car details
  ctx.fillStyle = 'white';
  ctx.font = '16px Arial';
  ctx.textAlign = 'center';
  ctx.fillText('🚗', car.x, car.y + 15);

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
  car = resetCar(canvas.width, canvas.height);
  road = createRoad(canvas.width, canvas.height);
  trafficCars = createTrafficCars(3, road);
  particles = [];
  updateSpeed(0);
  updateStatus('جاهز للانطلاق');
  errorEl.textContent = '';
  scoreEl.textContent = 'النقاط: 0';

  lastTime = 0;
  if (gameLoopId) cancelAnimationFrame(gameLoopId);
  requestAnimationFrame(gameLoop);
}

// Reset button
resetBtn.addEventListener('click', startGame);

// Initialize CSS
const style = document.createElement('style');
style.textContent `
  canvas {
    display: block;
    background: linear-gradient(90deg, #1a1a2e 0%, #16213e 100%);
  }
`;
document.head.appendChild(style);

// Start the game
startGame();
