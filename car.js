/**
 * DZ DRIVE - سيارة الجزائرية
 * Models: Renault Symbol, Clio, Sandero, Dacia Logan, Peugeot 206, 208, 301
 *         Hyundai Accent, Volkswagen Golf, Chery QQ
 *
 * كل سيارة لها تفاصيل مرئية مميزة وجزء مني
 */

// سيارة الجزائرية - الموديلات المتاحة
const CAR_MODELS = {
  // رينو (Renault)
  renaultSymbol: {
    name: 'رينو سيمبول',
    width: 60,
    height: 90,
    frontColor: '#ff6b35',      // لون المقدمة
    rearColor: '#c0392b',       // لون المؤخرة
    roofColor: '#2c3e50',       // لون السقف
    glassColor: '#3498db',      // لون الزجاج
    stripeColor: '#f1c40f',     // شريط زخرفي
    detailsColor: '#2c3e50',    // تفاصيل
  },
  renaultClio: {
    name: 'رينو كليو',
    width: 55,
    height: 85,
    frontColor: '#e74c3c',
    rearColor: '#a93226',
    roofColor: '#2c3e50',
    glassColor: '#3498db',
    stripeColor: '#f1c40f',
    detailsColor: '#2c3e50',
  },
  renaultSandero: {
    name: 'رينو سانديرو',
    width: 62,
    height: 92,
    frontColor: '#f1c40f',
    rearColor: '#d48a6a',
    roofColor: '#2c3e50',
    glassColor: '#3498db',
    stripeColor: '#bdc3c7',
    detailsColor: '#2c3e50',
  },

  // بيجو (Peugeot)
  peugeot206: {
    name: 'بيجو 206',
    width: 58,
    height: 88,
    frontColor: '#e67e22',
    rearColor: '#d35400',
    roofColor: '#2c3e50',
    glassColor: '#3498db',
    stripeColor: '#f1c40f',
    detailsColor: '#2c3e50',
  },
  peugeot208: {
    name: 'بيجو 208',
    width: 56,
    height: 86,
    frontColor: '#9b59b6',
    rearColor: '#7d3c98',
    roofColor: '#2c3e50',
    glassColor: '#3498db',
    stripeColor: '#f1c40f',
    detailsColor: '#2c3e50',
  },
  peugeot301: {
    name: 'بيجو 301',
    width: 65,
    height: 95,
    frontColor: '#3498db',
    rearColor: '#2980b9',
    roofColor: '#2c3e50',
    glassColor: '#3498db',
    stripeColor: '#f1c40f',
    detailsColor: '#2c3e50',
  },

  // هيونداي (Hyundai)
  hyundaiAccent: {
    name: 'هيونداي اكزنت',
    width: 57,
    height: 87,
    frontColor: '#2c3e50',
    rearColor: '#34495e',
    roofColor: '#2c3e50',
    glassColor: '#3498db',
    stripeColor: '#f1c40f',
    detailsColor: '#2c3e50',
  },

  // فولكس فاجن (Volkswagen)
  volkswagenGolf: {
    name: 'فولكس فاجن جولف',
    width: 60,
    height: 90,
    frontColor: '#bdc3c7',
    rearColor: '#95a5a6',
    roofColor: '#2c3e50',
    glassColor: '#3498db',
    stripeColor: '#f1c40f',
    detailsColor: '#2c3e50',
  },

  // شيري (Chery)
  cheryQQ: {
    name: 'شيري QQ',
    width: 50,
    height: 75,
    frontColor: '#e74c3c',
    rearColor: '#a94442',
    roofColor: '#2c3e50',
    glassColor: '#3498db',
    stripeColor: '#f1c40f',
    detailsColor: '#2c3e50',
  },
};

/**
 * إنشاء السيارة
 * @param {string} modelName - اسم نموذج السيارة
 * @param {number} canvasWidth - عرض القماش
 * @param {number} canvasHeight - ارتفاع القماش
 * @returns {object} كائن السيارة
 */
export function createCar(modelName = 'renaultSymbol', canvasWidth, canvasHeight) {
  const model = CAR_MODELS[modelName] || CAR_MODELS.renaultSymbol;

  return {
    // الموقع والحركة
    x: canvasWidth / 2,                    // البداية في المنتصف
    y: canvasHeight - 80,                 // البداية في الأسفل
    width: model.width,
    height: model.height,
    velocity: { x: 0, y: 0 },             // سرعةhorizontal
    velocityY: 0,                         // سرعة vertical
    targetX: canvasWidth / 2,             // الهدف الأفقي (للتغيير للمسار)

    // الخصائص البصرية
    modelName,
    color: model.frontColor,
    roofColor: model.roofColor,
    glassColor: model.glassColor,
    stripeColor: model.stripeColor,
    detailsColor: model.detailsColor,

    // تفاصيل السيارة
    // مصابيح أمامية
    headLights: {
      on: true,
      color: '#ff6b35',
      brightness: 0.8,
    },
    // مصابيح خلفية
    tailLights: {
      on: true,
      color: '#c0392b',
      brightness: 0.6,
    },
    // إشارات انعطاف
    turnSignals: {
      left: false,
      right: false,
      blinking: false,
    },
    // مرايا جانبية
    sideMirrors: {
      left: { x: 0, size: 8, color: '#2c3e50' },
      right: { x: 0, size: 8, color: '#2c3e50' },
    },
    // أبواب
    doors: {
      frontLeft: true,
      frontRight: true,
      rearLeft: true,
      rearRight: true,
    },
    // زجاج
    glass: {
      front: true,
      rear: true,
      left: true,
      right: true,
    },

    // الحالة
    isAccelerating: false,
    isBraking: false,
    isTurningLeft: false,
    isTurningRight: false,
    damage: 0,                          // أضرار (0-1)
  };
}

/**
 * تحديث السيارة
 * @param {object} car - كائن السيارة
 * @param {object} keys - حالة الأزرار
 * @param {number} deltaTime - زمن الإطار
 * @param {number} canvasWidth - عرض القماش
 * @param {number} canvasHeight - ارتفاع القماش
 * @returns {object} السيارة المحدثة
 */
export function updateCar(car, keys, deltaTime, canvasWidth, canvasHeight) {
  const laneWidth = canvasWidth / 4;

  // تغيير المسار بناءً على المدخلات
  if (keys.ArrowLeft || keys.a) {
    car.targetX = canvasWidth * 0.25; // يسار
  } else if (keys.ArrowRight || keys.d) {
    car.targetX = canvasWidth * 0.75; // يمين
  } else {
    // العودة للمسار الأوسط عند عدم الضغط
    car.targetX = canvasWidth / 2;
  }

  // الحركة السلسة نحو الهدف
  const desiredX = car.targetX - laneWidth / 2;
  car.x += (desiredX - car.x) * 0.12 * (deltaTime / 16.67);

  // تقييد الحدود
  const minX = car.width / 2;
  const maxX = canvasWidth - car.width / 2;
  car.x = Math.max(minX, Math.min(maxX, car.x));

  // فيزياء التسارع
  if (keys.ArrowUp || keys.w) {
    car.isAccelerating = true;
    car.velocity.x += 0.6 * (deltaTime / 16.67); // تسارع تدريجي
  } else {
    car.isAccelerating = false;
    // احتكاك طبيعي
    car.velocity.x *= 0.98;
  }

  // فApplied friction
  car.velocity.x *= 0.99;

  // تقييد السرعة القصوى
  const maxSpeed = 180;
  car.velocity.x = Math.max(-maxSpeed, Math.min(maxSpeed, car.velocity.x));

  // الحركة للأمام
  // السيارة تتحرك للأمام بناءً على السرعة
  car.y -= car.velocity.x * 0.25 * (deltaTime / 16.67) || 3; // حركة للأمام بشكل مستمر

  // تقييد vertical
  car.y = Math.max(car.height / 2, Math.min(canvasHeight - car.height / 2, car.y));

  // حالة المنعطفات
  if (keys.ArrowLeft || keys.a) {
    car.isTurningLeft = true;
    car.isTurningRight = false;
  } else if (keys.ArrowRight || keys.d) {
    car.isTurningRight = true;
    car.isTurningLeft = false;
  } else {
    car.isTurningLeft = false;
    car.isTurningRight = false;
  }

  // حالة الفرملة
  if (keys.ArrowDown || keys.s) {
    car.isBraking = true;
    car.velocity.x *= 0.9; // تباطؤ أسرع عند الفرملة
  } else {
    car.isBraking = false;
  }

  // تلف السيارة (يمكن زيادة مع الاصطدامات)
  if (car.damage < 1) {
    car.damage += 0.001 * (deltaTime / 16.67);
  }

  return car;
}

/**
 * إعادة تعيين السيارة
 * @param {string} modelName - اسم النموذج
 * @param {number} canvasWidth - عرض القماش
 * @param {number} canvasHeight - ارتفاع القماش
 * @returns {object} سيارة جديدة
 */
export function resetCar(modelName, canvasWidth, canvasHeight) {
  return createCar(modelName, canvasWidth, canvasHeight);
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

  // التحقق من السيارات الأخرى
  // (يمكن توسيع هذا لاحقاً)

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
 * الحصول على لون السيارة
 * @param {object} car - كائن السيارة
 * @returns {string} اللون الأساسي
 */
export function getCarColor(car) {
  return car.color || '#e74c3c';
}

/**
 * رسم السيارة على السياق
 * @param {CanvasRenderingContext2D} ctx - سياق الرسم
 * @param {object} car - كائن السيارة
 * @param {number} canvasWidth - عرض القماش
 * @param {number} canvasHeight - ارتفاع القماش
 */
export function drawCar(ctx, car, canvasWidth, canvasHeight) {
  const model = CAR_MODELS[car.modelName] || CAR_MODELS.renaultSymbol;
  const x = car.x;
  const y = car.y;

  // خلفية السيارة الرئيسية
  // جسم السيارة - تدرج لوني
  const gradient = ctx.createLinearGradient(x - car.width / 2, y - car.height / 2,
                                          x + car.width / 2, y + car.height / 2);
  gradient.addColorStop(0, lightenColor(model.frontColor, 0.2));
  gradient.addColorStop(0.5, model.frontColor);
  gradient.addColorStop(1, darkenColor(model.frontColor, 0.2));

  ctx.fillStyle = gradient;
  ctx.beginPath();

  // شكل السيارة (بسيط ولكن واقعي)
  // الجزء الأمامي (مائل قليلاً للأمام)
  ctx.moveTo(x - car.width / 2 + 5, y - car.height / 2);
  ctx.lineTo(x - car.width / 2 + 15, y - car.height / 2 + 8);
  ctx.lineTo(x, y - car.height / 2 + 15); // نقطة العلوية الوسطى
  ctx.lineTo(x + car.width / 2 - 5, y - car.height / 2);
  ctx.lineTo(x + car.width / 2 - 15, y - car.height / 2 + 8);
  ctx.lineTo(x, y); // مركز السيارة
  ctx.closePath();
  ctx.fill();

  // إضافة شريط زخرفي على الجانبين
  ctx.fillStyle = model.stripeColor;
  ctx.fillRect(x - car.width / 2 + 5, y - car.height / 2 + 10, 10, 4);
  ctx.fillRect(x + car.width / 2 - 15, y - car.height / 2 + 10, 10, 4);

  // سقف السيارة بلون مختلف
  ctx.fillStyle = model.roofColor;
  ctx.beginPath();
  ctx.moveTo(x - car.width / 3, y - car.height / 3);
  ctx.lineTo(x - car.width / 3 + 20, y - car.height / 3 + 5);
  ctx.lineTo(x, y - car.height / 3 + 12);
  ctx.lineTo(x + car.width / 3 - 20, y - car.height / 3 + 5);
  ctx.lineTo(x + car.width / 3, y - car.height / 3);
  ctx.closePath();
  ctx.fill();

  // Details on the car sides
  ctx.fillStyle = model.detailsColor;
  // خطوط along the car body
  ctx.fillRect(x - car.width / 2 + 8, y - car.height / 2 + 20, car.width - 16, 2);
  ctx.fillRect(x - car.width / 2 + 8, y + car.height / 2 - 22, car.width - 16, 2);

  // مصباح أمامي (أحمر/أبيض)
  ctx.fillStyle = car.headLights.color;
  ctx.beginPath();
  ctx.arc(x - car.width / 3, y - car.height / 3 + 5, 4, 0, Math.PI * 2);
  ctx.fill();

  // نافذة أمامية
  ctx.fillStyle = car.glassColor;
  ctx.beginPath();
  ctx.moveTo(x - car.width / 4, y - car.height / 3);
  ctx.lineTo(x - car.width / 8, y - car.height / 2 + 15);
  ctx.lineTo(x + car.width / 8, y - car.height / 2 + 15);
  ctx.lineTo(x + car.width / 4, y - car.height / 3);
  ctx.closePath();
  ctx.fill();

  // النوافذ الجانبية
  ctx.fillStyle = car.glassColor;
  ctx.fillRect(x - car.width / 6, y - car.height / 3 + 5, car.width / 3, car.height / 3);
  ctx.fillRect(x + car.width / 6 - car.width / 3, y - car.height / 3 + 5, car.width / 3, car.height / 3);

  // مؤخرة السيارة
  // الخلفية
  ctx.fillStyle = model.rearColor;
  ctx.beginPath();
  ctx.moveTo(x - car.width / 2 + 5, y + car.height / 2);
  ctx.lineTo(x - car.width / 2 + 15, y + car.height / 2 - 8);
  ctx.lineTo(x, y + car.height / 2 - 15);
  ctx.lineTo(x + car.width / 2 - 5, y + car.height / 2);
  ctx.lineTo(x + car.width / 2 - 15, y + car.height / 2 - 8);
  ctx.lineTo(x, y);
  ctx.closePath();
  ctx.fill();

  // مصباح خلفي
  ctx.fillStyle = car.tailLights.color;
  ctx.beginPath();
  ctx.arc(x + car.width / 3, y + car.height / 3 - 5, 4, 0, Math.PI * 2);
  ctx.fill();

  // خطوط尾部 (خطوط العادم أو decorative)
  ctx.strokeStyle = '#5d4037';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x - car.width / 2 + 8, y + car.height / 2 - 10);
  ctx.lineTo(x - car.width / 2 + 15, y + car.height / 2 - 18);
  ctx.moveTo(x + car.width / 2 - 8, y + car.height / 2 - 10);
  ctx.lineTo(x + car.width / 2 - 15, y + car.height / 2 - 18);
  ctx.stroke();

  // مرايا جانبية
  ctx.fillStyle = car.sideMirrors.left.color;
  ctx.fillRect(x - car.width / 2 - 12, y - car.height / 4, car.sideMirrors.left.size, car.sideMirrors.left.size);
  ctx.fillStyle = car.sideMirrors.right.color;
  ctx.fillRect(x + car.width / 2 + 12 - car.width / 2, y - car.height / 4, car.sideMirrors.right.size, car.sideMirrors.right.size);

  // Zeichen/text under car (optional)
  // ctx.fillStyle = '#2c3e50';
  // ctx.font = '10px Arial';
  // ctx.fillText(getCarModelName(car), x - car.width / 2, y + car.height / 2 + 15);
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
  getCarColor,
  drawCar,
  CAR_MODELS,
};
