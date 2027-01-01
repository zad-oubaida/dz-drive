export function createRoad(width, height) {
  return {
    lanes: [],
    xPositions: getLanePositions(width),
    laneWidth: width / 4,
    segments: [],
    speed: 3,
    height: height,
  };
}

export function getLanePositions(width) {
  return [width * 0.25, width * 0.5, width * 0.75];
}

export function updateRoad(road, deltaTime, width) {
  // Add new segments at the top
  if (road.segments.length === 0 || road.segments[road.segments.length - 1].y < 0) {
    const laneIndex = Math.floor(Math.random() * 3);
    const xPos = getLanePositions(width)[laneIndex];
    road.segments.push({
      x: xPos,
      y: -50 - Math.random() * 100,
      width: road.laneWidth * 0.8,
    });
  }

  // Move all segments down
  road.segments = road.segments.map(segment => {
    segment.y += road.speed * (deltaTime / 16.67);
    return segment;
  });

  // Remove segments that went off-screen
  road.segments = road.segments.filter(segment => segment.y < road.height + 100);

  return road;
}

export function drawRoad(ctx, road, width) {
  // Draw road surface
  ctx.fillStyle = 'rgba(10, 10, 20, 0.8)';
  ctx.fillRect(0, 0, width, road.height + 200);

  // Draw lane dividers
  const laneWidth = width / 4;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.4)';
  ctx.lineWidth = 3;

  for (let i = 1; i <= 3; i++) {
    const x = width * i / 4;

    // Solid center line between lanes
    if (i % 2 === 0) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, road.height + 200);
      ctx.stroke();
    }

    // Lane marking dashes
    ctx.beginPath();
    for (let j = -road.height; j < road.height * 2; j += 40) {
      ctx.moveTo(x + (i === 1 || i === 3 ? -20 : 0), j);
      ctx.lineTo(x + (i === 1 || i === 3 ? 20 : 0), j + 20);
    }
    ctx.stroke();
  }

  // Add road surface texture
  ctx.fillStyle = 'rgba(255, 255, 255, 0.03)';
  for (let i = 0; i < 50; i++) {
    const x = Math.random() * width;
    const y = Math.random() * (road.height + 200);
    ctx.fillRect(x, y, 2, 2);
  }
}
