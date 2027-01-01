import { initGameState } from './state.js';
import { startGameLoop } from './gameLoop.js';
import { resetGame } from './reset.js';
import { createRoad } from '../world/roads.js';
import { createCar, updateCar, resetCar, checkCollision, drawCar, CAR_MODELS, getCarModelName, getCarColor } from '../vehicles/car.js';
import { createTrafficCars } from '../traffic/traffic.js';
import { setupKeyboardControls } from '../controls/input.js';
import { updateSpeed, updateStatus, updateScore, updateHighScore } from '../ui/hud.js';
import { drawRoad } from '../world/roads.js';

// Initialize when DOM is ready
document.addEventListener('DOMContentLoaded', () => {
  // Create canvas
  const gameDiv = document.getElementById('game');
  const canvas = document.createElement('canvas');
  canvas.id = 'game-canvas';
  canvas.width = gameDiv.clientWidth;
  canvas.height = gameDiv.clientHeight - 100;
  canvas.style.display = 'block';
  gameDiv.appendChild(canvas);

  // Initialize game state
  const state = initGameState();
  state.canvasWidth = canvas.width;
  state.canvasHeight = canvas.height;

  // Select default car model
  state.carModel = 'renaultSymbol';
  state.car = createCar(state.carModel, canvas.width, canvas.height);

  // Create road
  state.road = createRoad(canvas.width, canvas.height);

  // Create traffic cars
  state.trafficCars = createTrafficCars(3, state.road, canvas.width);

  // Setup controls
  setupKeyboardControls(state.keys);

  // Start game loop
  startGameLoop(state);

  // Add reset handler
  window.resetGame = () => {
    state = resetGame(state);
    startGameLoop(state);
  };

  // Car model selection UI (simulated - can be expanded)
  window.selectCarModel = function(modelName) {
    if (CAR_MODELS[modelName]) {
      state.carModel = modelName;
      state.car = resetCar(state.carModel, canvas.width, canvas.height);
      updateStatus(`تم تبديل السيارة إلى: ${getCarModelName(state.car)}`);
    }
  };
});
