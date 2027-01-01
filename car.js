export function createCar(canvasWidth, canvasHeight) {
  // Start in middle lane
  const startLane = canvasWidth / 2;
  return {
    x: startLane,
    y: canvasHeight - 80,
    width: 60,
    height: 90,
    velocity: { x: 0, y: 0 },
    targetX: startLane,
    speed: 4,
  };
}

export function updateCar(car, keys, deltaTime, canvasWidth, canvasHeight) {
  // Calculate target position based on input
  if (keys.ArrowLeft || keys.a) {
    car.targetX = canvasWidth * 0.25; // Left lane
  } else if (keys.ArrowRight || keys.d) {
    car.targetX = canvasWidth * 0.75; // Right lane
  } else {
    // Return to middle lane when no input
    car.targetX = canvasWidth / 2;
  }

  // Smooth movement toward target lane
  const laneWidth = canvasWidth / 4;
  const desiredX = car.targetX - laneWidth / 2; // Center of the lane
  const smoothFactor = 0.1;
  car.x += (desiredX - car.x) * smoothFactor * (deltaTime / 16.67);

  // Keep car within canvas bounds
  const minX = car.width / 2;
  const maxX = canvasWidth - car.width / 2;
  car.x = Math.max(minX, Math.min(maxX, car.x));

  // Apply forward movement
  car.y -= car.velocity.y * (deltaTime / 16.67);

  // Keep car within canvas bounds vertically
  car.y = Math.max(car.height / 2, Math.min(canvasHeight - car.height / 2, car.y));

  return car;
}

export function resetCar(canvasWidth, canvasHeight) {
  return createCar(canvasWidth, canvasHeight);
}
