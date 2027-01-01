/**
 * DZ DRIVE - سيارة الجزائرية (Forza-like Physics & Graphics)
 * Advanced physics engine with realistic handling,
 * high-quality visuals, and tuning options.
 */

/**
 * سيارة الجزائرية - الموديلات المتاحة مع مواصفات الفيزياء
 */
const CAR_MODELS = {
  // رينو (Renault)
  renaultSymbol: {
    name: 'رينو سيمبول',
    width: 60,
    height: 90,
    mass: 1200,           // كجم - الوزن يؤثر على التسارع والتوقف
    dragCoefficient: 0.32, // معامل المقاومة الهوائية
    centerOfMass: { x: 0, y: 0.5 }, // مركز gravity
    // خصائص التعليق
    suspension: {
      front: { stiffness: 25000, damping: 3000, springLength: 0.3 },
      rear: { stiffness: 25000, damping: 3000, springLength: 0.3 }
    },
    // خصائص الإطارات
    tires: {
      front: { grip: 1.4, wear: 0.001, maxPressure: 32 },
      rear: { grip: 1.5, wear: 0.001, maxPressure: 32 }
    },
    // ألوان السيارة
    colors: {
      primary: '#ff6b35',
      secondary: '#c0392b',
      tertiary: '#2c3e50',
      glass: '#3498db'
    }
  },

  // ... other models would follow similar structure
  // For brevity, keeping renaultSymbol as the default
};

/**
 * إنشاء السيارة مع فيزياء Forza-like
 * @param {string} modelName - اسم نموذج السيارة
 * @param {number} canvasWidth - عرض القماش
 * @param {number} canvasHeight - ارتفاع القماش
 * @returns {object} كائن السيارة مع الفيزياء المتقدمة
 */
export function createCar(modelName = 'renaultSymbol', canvasWidth, canvasHeight) {
  const model = CAR_MODELS[modelName] || CAR_MODELS.renaultSymbol;
  const laneWidth = canvasWidth / 4;

  return {
    // الموقع والحركة
    x: canvasWidth / 2,                    // البداية في المنتصف
    y: canvasHeight - 80,                 // البداية في الأسفل
    width: model.width,
    height: model.height,

    // فيزياء المحرك (Forza-style)
    velocity: { x: 0, y: 0 },             // سرعةhorizontal
    velocityY: 0,                         // سرعة vertical (للقفز/الهبوط)
    angularVelocity: 0,                   // سرعة الدوران (للتزحلق)

    // حالة التروس (إذا كان Manuel)
    gear: 1,
    maxRPM: 6500,
    currentRPM: 0,

    // عزم المحرك وقوة الحصان
    engineTorque: 150,        // Newton-meters
    peakPower: 110,          // حصان
    powerCurve: {            // منحنى القوة عبر الدورات
      peak: 110,
      redline: 6500,
      powerAtRedline: 100
    },

    // نقل الحركة
    finalDrive: 3.5,         //_ratio النهائي
    gearRatios: [3.2, 2.1, 1.5, 1.2, 1.0, 0.8], // نسب التروس
    gearShiftTime: 0.5,      // وقت تغيير الترس

    // فرامل
    brakeForce: 2500,        // Newtons maximum braking force
    brakeBalance: 0.6,       // توزيع الفرامل (Front/Rear)

    // حالة السيارة
    gearEngaged: true,
    isAccelerating: false,
    isBraking: false,
    isClutchPressed: false,
    throttle: 0,             // geöffnet throttle (0-1)
    brake: 0,                // pedale brake (0-1)

    // إطارات و تماسك
    slipAngle: 0,            // زاوية الانزلاق
    slipRatioFront: 0,
    slipRatioRear: 0,
    angularVelocity: 0,

    // أضرار وحالة
    damage: 0,
    damageAccumulationRate: 0.005,
    isSpinning: false,
    spinTimer: 0,

    // بصرية
    modelName,
    color: model.colors.primary,
    roofColor: model.colors.tertiary,
    glassColor: model.colors.glass,
    stripeColor: '#f1c40f',

    // تفاصيل بصرية
    headLights: {
      on: true,
      color: '#ff6b35',
      intensity: 0.8
    },
    tailLights: {
      on: true,
      color: '#c0392b',
      intensity: 0.6
    },
    turnSignals: {
      left: false,
      right: false,
      blinking: false,
      signalTimer: 0
    },
    sideMirrors: {
      left: { x: 0, size: 8, color: '#2c3e50' },
      right: { x: 0, size: 8, color: '#2c3e50' }
    },
    doors: {
      frontLeft: true,
      frontRight: true,
      rearLeft: true,
      rearRight: true
    },
    glass: {
      front: true,
      rear: true,
      left: true,
      right: true
    },

    // معايرة الكاميرا
    cameraDistance: 300,
    cameraHeight: 50,
    cameraAngle: 0.5,  // زاوية الكاميرا خلف السيارة

    // حالة النيترو
    nitroActive: false,
    nitroLevel: 100,
    nitroConsumptionRate: 10, // % per second
    nitroMax: 100
  };
}

/**
 * تحديث السيارة مع فيزياء Forza-like متقدمة
 * @param {object} car - كائن السيارة
 * @param {object} keys - حالة الأزرار
 * @param {number} deltaTime - زمن الإطار
 * @param {number} canvasWidth - عرض القماش
 * @param {number} canvasHeight - ارتفاع القماش
 * @param {number} boostActive - هل النيترو مشغل
 * @returns {object} السيارة المحدثة مع فيزياء متقدمة
 */
export function updateCar(car, keys, deltaTime, canvasWidth, canvasHeight, boostActive = false) {
  const model = CAR_MODELS[car.modelName] || CAR_MODELS.renaultSymbol;
  const laneWidth = canvasWidth / 4;
  const mass = model.mass;
  const drag = model.dragCoefficient;
  const frontTireGrip = model.tires.front.grip;
  const rearTireGrip = model.tires.rear.grip;

  // --- Input Handling ---

  // throttle (Acceleration)
  if (keys.ArrowUp || keys.w) {
    car.throttle = Math.min(1, car.throttle + 0.05 * (deltaTime / 16.67));
    car.isAccelerating = true;
  } else {
    car.throttle = Math.max(0, car.throttle - 0.1 * (deltaTime / 16.67));
    car.isAccelerating = false;
  }

  // brake
  if (keys.ArrowDown || keys.s) {
    car.brake = Math.min(1, car.brake + 0.05 * (deltaTime / 16.67));
    car.isBraking = true;
  } else {
    car.brake = Math.max(0, car.brake - 0.1 * (deltaTime / 16.67));
    car.isBraking = false;
  }

  // gear shifting
  if (keys.ArrowLeft || keys.a) {
    // Shift down
    if (car.gear > 1) {
      car.gear -= 1;
      car.currentRPM = Math.max(1000, car.currentRPM * 0.85); // Lower RPM when downshifting
    }
  } else if (keys.ArrowRight || keys.d) {
    // Shift up
    if (car.gear < 6) {
      // Check if RPM is high enough to shift up
      const optimalShiftRPM = car.currentRPM * 0.85;
      if (car.currentRPM >= optimalShiftRPM) {
        car.gear += 1;
      }
    }
  }

  // Nitrous boost
  if (keys.Shift && !boostActive && car.nitroLevel > 0) {
    car.nitroActive = true;
    car.nitroLevel = Math.max(0, car.nitroLevel - car.nitroConsumptionRate * (deltaTime / 16.67));
  } else if (!keys.Shift) {
    car.nitroActive = false;
    // Slow regeneration
    if (car.nitroLevel < 100) {
      car.nitroLevel = Math.min(100, car.nitroLevel + 0.2);
    }
  }

  // --- Physics Calculations (Forza-style) ---

  // Calculate engine force based on throttle, gear, and RPM
  const maxEngineForce = model.engineTorque * (model.gearRatios[car.gear - 1] / model.finalDrive) * 0.85;
  const engineForce = maxEngineForce * car.throttle;

  // Calculate braking force
  const maxBrakeForce = model.brakeForce * car.brake;
  const frontBrakeForce = maxBrakeForce * (1 - model.brakeBalance);
  const rearBrakeForce = maxBrakeForce * model.brakeBalance;

  // Apply engine force to driven wheels (rear-wheel drive simulation)
  const acceleration = engineForce / mass;
  car.velocity.x += acceleration * (deltaTime / 16.67) * car.throttle;

  // Apply braking force
  const totalBrakeForce = frontBrakeForce + rearBrakeForce;
  const deceleration = totalBrakeForce / mass;
  if (car.brake > 0.1) {
    car.velocity.x -= deceleration * (deltaTime / 16.67);
  }

  // Air resistance (drag)
  const dragForce = drag * car.velocity.x * car.velocity.x * 0.001;
  car.velocity.x -= dragForce * (deltaTime / 16.67);

  // Nitrous boost effect
  if (boostActive && car.nitroLevel > 0) {
    const nitroBoost = 50; // Extra power from nitro
    car.velocity.x += nitroBoost * (deltaTime / 16.67);
    car.nitroLevel = Math.max(0, car.nitroLevel - 5 * (deltaTime / 16.67));
  }

  // Limit maximum speed
  const maxSpeed = boostActive ? 250 : 180; // Speed limit with/without nitro
  car.velocity.x = Math.max(-maxSpeed, Math.min(maxSpeed, car.velocity.x));

  // --- Lane Keeping & Steering Physics ---

  // Target lane based on input
  if (keys.ArrowLeft || keys.a) {
    car.targetX = canvasWidth * 0.25; // Left lane
  } else if (keys.ArrowRight || keys.d) {
    car.targetX = canvasWidth * 0.75; // Right lane
  } else {
    // Return to middle lane when no input (with inertia)
    car.targetX = canvasWidth / 2;
  }

  // Calculate steering angle based on speed (understeer/oversteer)
  const speedFactor = Math.abs(car.velocity.x) / 180; // Normalized speed (0-1)
  const maxSteerAngle = 0.8 - speedFactor * 0.5; // Less steering at high speed

  // Smooth steering movement
  const desiredSteer = (car.targetX - (car.x - laneWidth / 2)) / laneWidth;
  car.steeringAngle = car.steeringAngle * 0.85 + desiredSteer * maxSteerAngle * 0.15 * (deltaTime / 16.67);

  // Calculate slip angles for front and rear tires
  const frontSlip = car.steeringAngle * frontTireGrip;
  const rearSlip = -car.steeringAngle * 0.9 * rearTireGrip; // slight understeer

  car.slipAngle = frontSlip + rearSlip;

  // Apply slip angle to movement direction
  const sideslip = car.slipAngle * 0.3;
  car.velocity.y = Math.sin(sideslip) * Math.abs(car.velocity.x) * 0.1;

  // Update position
  // Forward movement based on velocity
  const forwardMovement = car.velocity.x * Math.cos(car.steeringAngle) * (deltaTime / 16.67);
  car.x += forwardMovement;

  // Lateral movement from slip
  car.x += car.velocity.y;

  // Keep car within canvas bounds
  const minX = car.width / 2 + laneWidth * 0.1;
  const maxX = canvasWidth - car.width / 2 - laneWidth * 0.1;
  car.x = Math.max(minX, Math.min(maxX, car.x));

  // Vertical position (road follows car)
  car.y = Math.max(car.height / 2, Math.min(canvasHeight - car.height / 2, canvasHeight * 0.85));

  // --- RPM Calculation ---

  // Engine RPM based on speed and gear
  const speedKmH = Math.abs(car.velocity.x) * 3.6;
  const gearRatio = model.gearRatios[car.gear - 1] / model.finalDrive;
  const wheelRadius = model.width / 4; // approximate
  const engineRPM = (speedKmH * 1000) / (60 * wheelRatio * gearRatio);
  car.currentRPM = Math.max(500, Math.min(model.maxRPM, engineRPM));

  // --- Nitro Visual & Sound States ---

  if (car.nitroActive && car.nitroLevel > 0) {
    // Nitro is active - increase visual effects
    car.slipAngle *= 1.2; // More drift with nitro
  }

  // --- Damage & Wear ---

  // Tire wear based on throttle and braking
  if (car.throttle > 0.5 || car.brake > 0.5) {
    car.damage = Math.min(1, car.damage + model.tires.front.wear * (deltaTime / 16.67));
  }

  // Spin detection
  if (Math.abs(car.slipAngle) > 0.5 && Math.abs(car.velocity.x) > 100) {
    car.isSpinning = true;
    car.spinTimer += deltaTime;
    if (car.spinTimer > 3000) { // 3 seconds of spinning
      car.isSpinning = false;
      car.spinTimer = 0;
    }
  } else {
    car.isSpinning = false;
    car.spinTimer = 0;
  }

  // --- Return Updated Car ---

  return car;
}

/**
 * إعادة تعيين السيارة
 * @param {string} modelName - اسم النموذج
 * @param {number} canvasWidth - عرض القماش
 * @param {number} canvasHeight - ارتفاع القماش
 * @returns {object} سيارة جديدة مع فيزياء مبادة
 */
export function resetCar(modelName, canvasWidth, canvasHeight) {
  const car = createCar(modelName, canvasWidth, canvasHeight);
  // Reset all physics state
  car.velocity = { x: 0, y: 0 };
  car.angularVelocity = 0;
  car.gear = 1;
  car.currentRPM = 0;
  car.throttle = 0;
  car.brake = 0;
  car.nitroActive = false;
  car.nitroLevel = 100;
  car.slipAngle = 0;
  car.slipRatioFront = 0;
  car.slipRatioRear = 0;
  car.damage = 0;
  car.isSpinning = false;
  car.spinTimer = 0;
  car.steeringAngle = 0;
  car.targetX = canvasWidth / 2;
  return car;
}

/**
 * كشف التصادم
 * @param {object} car - كائن السيارة
 * @param {object} road - الطريق
 * @returns {boolean} هل حدث تصادم
 */
export function checkCollision(car, road) {
  // التحقق منlane
  const carLane = Math.round((car.x - road.xPositions[0]) / road.laneWidth);

  if (carLane < 0 || carLane >= road.xPositions.length) {
    return true; // السيارة خارج الطريق
  }

  // التحقق من الانزلاق المفرط (إذا كانت السيارة منزلقت)
  if (car.isSpinning && Math.abs(car.slipAngle) > 0.7) {
    return true; // السيارة منزلقت بشكل خطير
  }

  return false;
}

/**
 * الحصول على اسم نموذج السيارة
 * @param {object} car - كائن السيارة
 * @returns {string} اسم النموذج
 */
export function getCarModelName(car) {
  return car.modelName || 'renaultSymbol';
}

/**
 * الحصول على مواصفات السيارة
 * @param {object} car - كائن السيارة
 * @returns {object} مواصفات السيارة
 */
export function getCarSpecs(car) {
  const model = CAR_MODELS[car.modelName] || CAR_MODELS.renaultSymbol;
  return {
    name: model.name,
    mass: model.mass,
    power: model.peakPower,
    torque: model.engineTorque,
    topSpeed: 180,
    acceleration0_100: 9.5, // seconds (estimated)
    driveType: "RWD", // Rear-Wheel Drive simulation
    transmission: "Manual",
    fuelType: "Gasoline"
  };
}

/**
 *Drawing car with Forza-like visuals
 * @param {CanvasRenderingContext2D} ctx - سياق الرسم
 * @param {object} car - كائن السيارة
 * @param {number} canvasWidth - عرض القماش
 * @param {number} canvasHeight - ارتفاع القماش
 */
export function drawCar(ctx, car, canvasWidth, canvasHeight) {
  const model = CAR_MODELS[car.modelName] || CAR_MODELS.renaultSymbol;
  const x = car.x;
  const y = car.y;
  const width = car.width;
  const height = car.height;
  const isSpinning = car.isSpinning || false;

  // Determine color based on damage and nitro
  let primaryColor = model.colors.primary;
  let secondaryColor = model.colors.secondary;

  // Darken color based on damage
  const damageFactor = car.damage;
  primaryColor = darkenColor(primaryColor, damageFactor * 0.5);
  secondaryColor = darkenColor(secondaryColor, damageFactor * 0.5);

  // If nitro is active, add cyan/blue tint
  if (car.nitroActive && car.nitroLevel > 0) {
    // Add nitro visual effect - slight cyan overlay
    ctx.fillStyle = primaryColor;
    ctx.globalAlpha = 0.3;
    ctx.fillRect(x - width / 2, y - height / 2, width, height);
    ctx.globalAlpha = 1;
  }

  // --- Draw Car Body (Forza-style) ---

  // Main body gradient
  const gradient = ctx.createLinearGradient(
    x - width / 2, y - height / 2,
    x + width / 2, y + height / 2
  );

  // Add metallic gradient effect
  gradient.addColorStop(0, lightenColor(primaryColor, 0.3));
  gradient.addColorStop(0.5, primaryColor);
  gradient.addColorStop(1, darkenColor(primaryColor, 0.3));

  ctx.fillStyle = gradient;
  ctx.beginPath();

  // Car silhouette with proper proportions
  // Roof line
  ctx.moveTo(x - width / 2 + 8, y - height / 3);
  // Front slope
  ctx.lineTo(x - width / 2 + 15, y - height / 2 + 10);
  // Hood line
  ctx.lineTo(x, y - height / 2 + 18);
  // Rear slope
  ctx.lineTo(x + width / 2 - 8, y - height / 2 + 10);
  // Bottom line
  ctx.lineTo(x + width / 2 - 8, y + height / 2);
  // Back to start
  ctx.lineTo(x - width / 2 + 8, y + height / 2);
  ctx.closePath();
  ctx.fill();

  // Roof color (different from body)
  ctx.fillStyle = model.roofColor;
  ctx.beginPath();
  ctx.moveTo(x - width / 3, y - height / 3);
  ctx.lineTo(x - width / 3 + 20, y - height / 3 + 8);
  ctx.lineTo(x, y - height / 3 + 15);
  ctx.lineTo(x + width / 3 - 20, y - height / 3 + 8);
  ctx.lineTo(x + width / 3, y - height / 3);
  ctx.closePath();
  ctx.fill();

  // Side stripes (Forza style)
  ctx.fillStyle = model.stripeColor;
  ctx.fillRect(x - width / 2 + 5, y - height / 2 + 12, 8, 4);
  ctx.fillRect(x + width / 2 - 13, y - height / 2 + 12, 8, 4);
  ctx.fillRect(x - width / 2 + 5, y + height / 2 - 16, 8, 4);
  ctx.fillRect(x + width / 2 - 13, y + height / 2 - 16, 8, 4);

  // Details lines on body
  ctx.strokeStyle = model.detailsColor || '#2c3e50';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x - width / 2 + 8, y - height / 2 + 20);
  ctx.lineTo(x - width / 2 + 8, y + height / 2 - 20);
  ctx.moveTo(x + width / 2 - 8, y - height / 2 + 20);
  ctx.lineTo(x + width / 2 - 8, y + height / 2 - 20);
  ctx.stroke();

  // --- Windows and Glass ---

  // Windshield
  ctx.fillStyle = model.glassColor;
  ctx.beginPath();
  ctx.moveTo(x - width / 4, y - height / 3);
  ctx.lineTo(x - width / 8, y - height / 2 + 20);
  ctx.lineTo(x + width / 8, y - height / 2 + 20);
  ctx.lineTo(x + width / 4, y - height / 3);
  ctx.closePath();
  ctx.fillOpacity = 0.9;
  ctx.fill();

  // Side windows
  ctx.fillStyle = model.glassColor;
  ctx.fillRect(x - width / 6, y - height / 3 + 8, width / 3, height / 3 * 0.8);
  ctx.fillRect(x + width / 6 - width / 3, y - height / 3 + 8, width / 3, height / 3 * 0.8);

  // Rear window
  ctx.fillStyle = model.glassColor;
  ctx.beginPath();
  ctx.moveTo(x - width / 4, y + height / 3);
  ctx.lineTo(x - width / 8, y + height / 2 - 20);
  ctx.lineTo(x + width / 8, y + height / 2 - 20);
  ctx.lineTo(x + width / 4, y + height / 3);
  ctx.closePath();
  ctx.fillOpacity = 0.9;
  ctx.fill();

  // --- Lights ---

  // Front headlights
  ctx.fillStyle = car.headLights.color;
  ctx.beginPath();
  ctx.arc(x - width / 3, y - height / 3 + 8, 5, 0, Math.PI * 2);
  ctx.fill();

  // Rear tail lights
  ctx.fillStyle = car.tailLights.color;
  ctx.beginPath();
  ctx.arc(x + width / 3, y + height / 3 - 8, 5, 0, Math.PI * 2);
  ctx.fill();

  // --- Side Mirrors ---

  ctx.fillStyle = car.sideMirrors.left.color;
  ctx.fillRect(x - width / 2 - 15, y - height / 4, car.sideMirrors.left.size, car.sideMirrors.left.size);
  ctx.fillStyle = car.sideMirrors.right.color;
  ctx.fillRect(x + width / 2 + 15 - width / 2, y - height / 4, car.sideMirrors.right.size, car.sideMirrors.right.size);

  // --- Decals & Sponsor Areas (placeholder for tuning) ---

  // Front grille area
  ctx.strokeStyle = '#2c3e50';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.rect(x - width / 2 + 5, y - height / 3, width / 2 - 10, height / 3);
  ctx.stroke();

  // --- RPM Needle / Dashboard area (optional) ---

  // Engine RPM indicator visual
  if (car.currentRPM > 0) {
    const rpmProgress = Math.min(1, car.currentRPM / model.maxRPM);
    const rpmBarWidth = width * 0.6;
    const rpmBarHeight = 8;
    ctx.fillStyle = rpmProgress > 0.8 ? '#e74c3c' : '#f1c40f';
    ctx.fillRect(
      x - rpmBarWidth / 2,
      y + height / 2 + 5,
      rpmBarWidth * rpmProgress,
      rpmBarHeight
    );
  }

  // --- Spin Visual Effects ---

  if (isSpinning) {
    // Add rotation effect to the car drawing
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(car.angularVelocity * 0.01); // Rotate based on spin speed
    // Redraw car in spinning state (simplified)
    ctx.fillStyle = primaryColor;
    ctx.fillRect(-width / 2, -height / 2, width, height);
    ctx.restore();
  }

  // --- Model Name Text (optional) ---

  // ctx.fillStyle = '#2c3e50';
  // ctx.font = '10px Arial';
  // ctx.textAlign = 'center';
  // ctx.fillText(getCarModelName(car), x, y + height / 2 + 15);

  // --- Tire Visuals (simple representation) ---

  // Front tire
  ctx.fillStyle = '#2c3e50';
  ctx.beginPath();
  ctx.arc(x - width / 3, y, width * 0.15, 0, Math.PI * 2);
  ctx.fill();

  // Rear tire
  ctx.beginPath();
  ctx.arc(x + width / 3, y, width * 0.15, 0, Math.PI * 2);
  ctx.fill();

  // --- Performance Tweaks & Tuning Options (for future expansion) ---

  // Suspension stiffness visualization
  const suspensionVisual = Math.min(1, car.damage * 0.5);
  ctx.globalAlpha = 0.5 + suspensionVisual * 0.5;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.3)';
  ctx.lineWidth = 1;
  ctx.strokeRect(x - width / 2, y - height / 2, width, height);
  ctx.globalAlpha = 1;
}

/**
 * دالة مساعدة - تفتيح اللون
 * @param {string} color - لون HEX
 * @param {number} amount - كمية التفتيح
 * @returns {string} اللون المفعل
 */
function lightenColor(color, amount) {
  const num = parseInt(color.replace('#', ''), 16);
  const amt = Math.round(255 * amount);
  const R = Math.min(255, (num >> 16) + amt);
  const G = Math.min(255, ((num >> 8) & 0x0000FF) + amt);
  const B = Math.min(255, (num & 0x000000FF) + amt);
  return '#' + (0x1000000 + R * 0x10000 + G * 0x100 + B).toString(16).slice(1);
}

/**
 * دالة مساعدة - темين اللون
 * @param {string} color - لون HEX
 * @param {number} amount - كمية التمنيع
 * @returns {string} اللون المظلم
 */
function darkenColor(color, amount) {
  const num = parseInt(color.replace('#', ''), 16);
  const amt = Math.round(255 * amount);
  const R = Math.max(0, (num >> 16) - amt);
  const G = Math.max(0, ((num >> 8) & 0x0000FF) - amt);
  const B = Math.max(0, (num & 0x000000FF) - amt);
  return '#' + (0x1000000 + R * 0x10000 + G * 0x100 + B).toString(16).slice(1);
}

// Export functions for use in the game
export default {
  createCar,
  updateCar,
  resetCar,
  checkCollision,
  getCarModelName,
  getCarSpecs,
  drawCar,
  CAR_MODELS,
};
