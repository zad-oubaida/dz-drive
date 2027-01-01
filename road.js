/**
 * DZ DRIVE - Advanced Road System with Bumps, Potholes & Curves
 * Realistic road surface features for Forza-like driving experience.
 */

/**
 * Road object structure with surface features
 * @typedef {Object} Road
 * @property {number} laneWidth - Width of each lane
 * @property {Array<number>} xPositions - X positions of lane centers
 * @property {Array<Object>} segments - Road segments with positioning
 * @property {number} speed - Scrolling speed of road segments
 * @property {number} height - Total road height
 * @property {Array<Object>} bumps - Array of bump objects
 * @property {Array<Object>} potholes - Array of pothole objects
 * @property {number} curveAngle - Current road curve (-1 to 1)
 */

/**
 * Create a new road with surface features
 * @param {number} width - Canvas width
 * @param {number} height - Canvas height
 * @returns {Road} Road object with all properties including features
 */
export function createRoad(width, height) {
  return {
    // Lane configuration
    laneWidth: width / 4,
    xPositions: getLanePositions(width),

    // Road segments array
    segments: [],

    // Scrolling speed
    speed: 3,

    // Total road height
    height: height + 200,

    // Surface properties
    surfaceTexture: 'asphalt',
    textureDetail: 0.03,

    // Road features arrays
    bumps: [],
    potholes: [],

    // Curvature state
    curveAngle: 0,
    curveSpeed: 0.0001,
    maxCurve: 0.3,

    // Road variations
    surfaceVariation: 0,
    wearZones: [],

    // Lighting
    ambientLight: 0.8,
    highlightColor: 'rgba(255, 255, 255, 0.2)',

    // Suspension simulation parameters
    suspensionTravel: 0,
    suspensionCompression: 0,
    lastYPosition: 0
  };
}

/**
 * Get lane center positions based on canvas width
 * @param {number} width - Canvas width
 * @returns {Array<number>} X positions of lane centers
 */
export function getLanePositions(width) {
  return [
    width * 0.15,
    width * 0.35,
    width * 0.65,
    width * 0.85
  ];
}

/**
 * Add a bump to the road at specified position
 * @param {Road} road - Road object
 * @param {number} x - X position (lane center)
 * @param {number} y - Y position (when bump starts)
 * @param {number} width - Bump width
 * @param {number} height - Bump height
 * @param {number} severity - Severity (0-1, 1 being most severe)
 */
export function addBump(road, x, y, width, height, severity = 0.5) {
  road.bumps.push({
    x: typeof x === 'number' ? x : road.xPositions[1],
    y: typeof y === 'number' ? y : 0,
    width: typeof width === 'number' ? width : 100,
    height: typeof height === 'number' ? height : 20,
    severity: typeof severity === 'number' ? severity : 0.5,
    type: 'speed_bump'
  });
}

/**
 * Add a pothole to the road at specified position
 * @param {Road} road - Road object
 * @param {number} x - X position (lane center)
 * @param {number} y - Y position (when pothole starts)
 * @param {number} width - Pothole width
 * @param {number} depth - Pothole depth
 * @param {number} severity - Severity (0-1, 1 being most severe)
 */
export function addPothole(road, x, y, width, depth, severity = 0.7) {
  road.potholes.push({
    x: typeof x === 'number' ? x : road.xPositions[1],
    y: typeof y === 'number' ? y : 0,
    width: typeof width === 'number' ? width : 80,
    depth: typeof depth === 'number' ? depth : 15,
    severity: typeof severity === 'number' ? severity : 0.7,
    type: 'pothole'
  });
}

/**
 * Set road curve (for bends/turns with banking)
 * @param {Road} road - Road object
 * @param {number} angle - Curve angle (-1 to 1, negative = left, positive = right)
 * @param {number} banking - Road banking angle (-0.5 to 0.5, negative = outer lower)
 */
export function setRoadCurve(road, angle, banking = 0) {
  road.curveAngle = Math.max(-road.maxCurve, Math.min(road.maxCurve, angle));
  road.banking = Math.max(-0.5, Math.min(0.5, banking));
  // Reset surface variation when setting curve
  road.surfaceVariation = Math.abs(angle) * 0.5;
}

/**
 * Update road segments - called each frame
 * @param {Road} road - Road object to update
 * @param {number} deltaTime - Time since last frame (ms)
 * @param {number} width - Canvas width
 * @returns {Road} Updated road object with features applied
 */
export function updateRoad(road, deltaTime, width) {
  const dt = deltaTime / 16.67; // Normalize to 60fps

  // --- Update Bumps ---
  road.bumps = road.bumps.map(bump => {
    bump.y += road.speed * dt;

    // Remove bumps that went off-screen
    if (bump.y > road.height + 200) {
      // Recycle bump to top with new random position
      const laneIndex = Math.floor(Math.random() * 4);
      const xPos = road.xPositions[laneIndex];
      addBump(road, xPos, -100, 80, 20 + Math.random() * 30, 0.3 + Math.random() * 0.4);
      return road.bumps[road.bumps.length - 1]; // Return the recycled bump
    }

    // Apply curve effect to bump position
    if (Math.abs(road.curveAngle) > 0.01) {
      const curveFactor = road.curveAngle * 3;
      bump.x += curveFactor * dt;
    }

    return bump;
  });

  // Filter out very old bumps
  road.bumps = road.bumps.filter(bump => bump.y > -bump.width * 3);

  // --- Update Potholes ---
  road.potholes = road.potholes.map(pothole => {
    pothole.y += road.speed * dt;

    // Apply curve effect
    if (Math.abs(road.curveAngle) > 0.01) {
      const curveFactor = road.curveAngle * 3;
      pothole.x += curveFactor * dt;
    }

    // Remove potholes that went off-screen
    if (pothole.y > road.height + 200) {
      // Recycle pothole to top
      const laneIndex = Math.floor(Math.random() * 4);
      const xPos = road.xPositions[laneIndex];
      addPothole(road, xPos, -80, 60, 20 + Math.random() * 25, 0.6 + Math.random() * 0.3);
      return road.potholes[road.potholes.length - 1];
    }

    return pothole;
  });

  // Filter out very old potholes
  road.potholes = road.potholes.filter(p => p.y > -p.width * 3);

  // --- Update Curve ---
  // Gradual curve change for realism
  road.curveAngle += road.curveSpeed * dt;
  road.curveAngle = Math.max(-road.maxCurve, Math.min(road.maxCurve, road.curveAngle));

  // Update banking based on curve
  if (Math.abs(road.curveAngle) > 0.05) {
    // Positive curve = right turn, positive banking (outer higher)
    // Negative curve = left turn, negative banking (outer lower)
    road.banking = road.curveAngle * 0.2;
  } else {
    // Straight road, flat banking
    road.banking = 0;
  }

  // Update surface variation
  road.surfaceVariation = Math.abs(road.curveAngle) * 0.5;

  // Update wear zones
  road.wearZones = road.wearZones.filter(wz => wz.y > -50);

  return road;
}

/**
 * Apply curve to X position for lane positioning
 * @param {number} baseX - Base X position
 * @param {number} curveAngle - Current curve angle
 * @param {number} laneWidth - Width of lane
 * @returns {number} Curved X position
 */
function applyCurveToPosition(baseX, curveAngle, laneWidth) {
  const curveDistance = baseX - (laneWidth * 2); // Distance from center
  const curveMultiplier = 1 + Math.abs(curveDistance) / 300;
  const shift = curveAngle * curveMultiplier * laneWidth * 0.5;
  return baseX + shift;
}

/**
 * Draw the road with bumps, potholes, and curved banking
 * @param {CanvasRenderingContext2D} ctx - Canvas 2D context
 * @param {Road} road - Road object with all features
 * @param {number} width - Canvas width
 */
export function drawRoad(ctx, road, width) {
  const lanePositions = road.xPositions;
  const laneWidth = road.laneWidth;

  // --- Determine road center and banking ---
  const centerX = width / 2;
  const roadWidth = (lanePositions[3] + laneWidth) - (lanePositions[0] - laneWidth);

  // --- Draw Road Surface ---

  // Base road color with asphalt gradient
  const surfaceGradient = ctx.createLinearGradient(0, 0, 0, road.height + 200);
  surfaceGradient.addColorStop(0, '#0d0d1a');
  surfaceGradient.addColorStop(0.3, '#1a1a2e');
  surfaceGradient.addColorStop(0.6, '#151525');
  surfaceGradient.addColorStop(1, '#0a0a14');

  ctx.fillStyle = surfaceGradient;
  ctx.fillRect(0, 0, width, road.height + 200);

  // Road surface texture - asphalt pattern
  ctx.fillStyle = 'rgba(255, 255, 255, 0.015)';
  for (let i = 0; i < 150; i++) {
    const x = (Math.random() * width) + (road.surfaceVariation * 15);
    const y = (Math.random() * (road.height + 200)) + road.surfaceVariation * 10;
    const size = 1 + Math.random();
    ctx.globalAlpha = 0.2 + road.surfaceVariation * 0.1;
    ctx.fillRect(x, y, size, size);
  }
  ctx.globalAlpha = 1;

  --- Draw Road Edges ---

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  // Left edge
  ctx.moveTo(lanePositions[0] - laneWidth * 1.2, 0);
  ctx.lineTo(lanePositions[0] - laneWidth * 1.2, road.height + 200);
  // Right edge
  ctx.moveTo(lanePositions[3] + laneWidth * 1.2, 0);
  ctx.lineTo(lanePositions[3] + laneWidth * 1.2, road.height + 200);
  ctx.stroke();

  --- Draw Lane Markings ---

  for (let i = 0; i < 4; i++) {
    const x = lanePositions[i];

    // Outer lane solid edge marking
    if (i === 0 || i === 3) {
      ctx.strokeStyle = i === 0 ? 'rgba(255, 197, 144, 0.6)' : 'rgba(255, 197, 144, 0.6)';
      ctx.lineWidth = 4;

      ctx.beginPath();
      ctx.moveTo(x - laneWidth * 1.1, 0);
      ctx.lineTo(x - laneWidth * 1.1, road.height + 200);
      ctx.stroke();
    }

    // Center lane dividers - dashed pattern
    if (i === 1 || i === 2) {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.4)';
      ctx.lineWidth = 3;

      ctx.beginPath();
      for (let j = -road.height; j < road.height * 2; j += 40) {
        const dashLen = 20;
        const dashGap = 20;
        const startX = i === 1 ? x - laneWidth * 0.3 : x + laneWidth * 0.3;
        ctx.moveTo(startX, j);
        ctx.lineTo(startX + dashLen, j + dashLen);
      }
      ctx.stroke();
    }
  }

  --- Draw Bumps ---

  for (const bump of road.bumps) {
    // Calculate bump position relative to road
    const bumpY = bump.y;

    // Determine which lane the bump is in
    let bumpLane = 1; // default middle lane
    for (let i = 0; i < 4; i++) {
      if (Math.abs(bump.x - lanePositions[i]) < laneWidth) {
        bumpLane = i;
        break;
      }
    }

    // Bump visual - raised area
    const bumpHeight = bump.height * bump.severity;
    const bumpWidth = bump.width;

    // Bump color (lighter than road)
    ctx.fillStyle = 'rgba(255, 255, 200, 0.4)';
    ctx.globalAlpha = 0.6;

    // Draw bump as raised rectangular area
    const startX = bump.x - bumpWidth / 2;
    const endX = bump.x + bumpWidth / 2;

    // Only draw bumper if within canvas
    if (startX > -50 && startX < width + 50) {
      // Clamp to canvas boundaries
      const clampedStart = Math.max(0, startX);
      const clampedEnd = Math.min(width, endX);

      if (clampedEnd > clampedStart) {
        // Draw bump as a raised platform
        ctx.fillRect(clampedStart, bumpY, clampedEnd - clampedStart, bumpHeight);

        // Bump border highlights
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.3)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(clampedStart, bumpY);
        ctx.lineTo(clampedEnd, bumpY);
        ctx.lineTo(clampedEnd, bumpY + bumpHeight);
        ctx.lineTo(clampedStart, bumpY + bumpHeight);
        ctx.closePath();
        ctx.stroke();
      }
    }

    // Bump warning stripes
    ctx.fillStyle = 'rgba(255, 85, 0, 0.5)';
    ctx.fillRect(startX + 10, bumpY, 8, bumpHeight);
    ctx.fillRect(endX - 18, bumpY, 8, bumpHeight);
  }
  ctx.globalAlpha = 1;

  --- Draw Potholes ---

  for (const pothole of road.potholes) {
    const potholeY = pothole.y;

    // Determine lane
    let potholeLane = 1;
    for (let i = 0; i < 4; i++) {
      if (Math.abs(pothole.x - lanePositions[i]) < laneWidth) {
        potholeLane = i;
        break;
      }
    }

    // Pothole visual - depressed area
    const potholeDepth = pothole.depth * pothole.severity;
    const potholeWidth = pothole.width;

    // Pothole color (darker than road)
    ctx.fillStyle = 'rgba(50, 50, 50, 0.8)';
    ctx.globalAlpha = 0.7;

    // Draw pothole as depressed area
    const startX = pothole.x - potholeWidth / 2;
    const endX = pothole.x + potholeWidth / 2;

    if (startX > -50 && startX < width + 50) {
      const clampedStart = Math.max(0, startX);
      const clampedEnd = Math.min(width, endX);

      if (clampedEnd > clampedStart) {
        // Draw pothole as depressed
        ctx.fillRect(clampedStart, potholeY, clampedEnd - clampedStart, -potholeDepth);

        // Pothole border
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.2)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(clampedStart, potholeY);
        ctx.lineTo(clampedEnd, potholeY);
        ctx.lineTo(clampedEnd, potholeY - potholeDepth);
        ctx.lineTo(clampedStart, potholeY - potholeDepth);
        ctx.closePath();
        ctx.stroke();
      }
    }

    // Pothole warning lines
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.3)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(clampedStart, potholeY);
    ctx.lineTo(clampedEnd, potholeY);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  --- Draw Banking Effect ---

  // Visual indication of banking through road surface shading
  if (Math.abs(road.banking) > 0.01) {
    // Gradient to show banking
    const bankingGradient = ctx.createLinearGradient(0, 0, width, 0);
    bankingGradient.addColorStop(0, road.banking > 0 ? 'rgba(255, 255, 200, 0.3)' : 'rgba(200, 255, 255, 0.3)');
    bankingGradient.addColorStop(1, 'rgba(0, 0, 0, 0)');

    ctx.fillStyle = bankingGradient;
    ctx.fillRect(0, 0, width, 50);
  }

  --- Draw Lane Dividers with Feature Warnings ---

  for (let i = 0; i < 4; i++) {
    const x = lanePositions[i];

    // Feature warning icons near bumps/potholes
    for (const bump of road.bumps) {
      if (Math.abs(bump.x - x) < laneWidth * 0.6 && bump.y < road.height + 50 && bump.y > -50) {
        // Draw small bump warning near lane line
        ctx.fillStyle = 'rgba(255, 85, 0, 0.4)';
        ctx.beginPath();
        ctx.arc(x, bump.y + 5, 3, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    for (const pothole of road.potholes) {
      if (Math.abs(pothole.x - x) < laneWidth * 0.6 && pothole.y < road.height + 50 && pothole.y > -50) {
        // Draw small pothole warning near lane line
        ctx.fillStyle = 'rgba(50, 50, 50, 0.5)';
        ctx.beginPath();
        ctx.arc(x, pothole.y + 5, 3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
}

/**
 * Add random bumps and potholes to road generation
 * @param {Road} road - Road object
 * @param {number} bumpFrequency - How often bumps appear (per 100px)
 * @param {number} potholeFrequency - How often potholes appear (per 200px)
 * @param {number} severity - General severity level (0-1)
 */
export function populateRoadFeatures(road, bumpFrequency = 0.02, potholeFrequency = 0.01, severity = 0.4) {
  // Add periodic bumps
  if (Math.random() < bumpFrequency) {
    const laneIndex = Math.floor(Math.random() * 4);
    const xPos = road.xPositions[laneIndex];
    addBump(road, xPos, -50, 70 + Math.random() * 30, 15 + Math.random() * 15, severity * 0.5 + 0.3);
  }

  // Add periodic potholes
  if (Math.random() < potholeFrequency) {
    const laneIndex = Math.floor(Math.random() * 4);
    const xPos = road.xPositions[laneIndex];
    const depth = 10 + Math.random() * 20;
    addPothole(road, xPos, -40, 50 + Math.random() * 30, depth, severity * 0.7 + 0.3);
  }
}

// Export all functions
export default {
  createRoad,
  getLanePositions,
  updateRoad,
  drawRoad,
  addBump,
  addPothole,
  setRoadCurve,
  populateRoadFeatures,
  // Internal helper
  applyCurveToPosition,
  // Feature types
  featureTypes: {
    bump: 'speed_bump',
    pothole: 'pothole'
  }
};
