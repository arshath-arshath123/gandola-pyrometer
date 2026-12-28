(() => {
  "use strict";

  // Canvas & Rendering Context
  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");

  const CANVAS_WIDTH = 960;
  const CANVAS_HEIGHT = 600;
  canvas.width = CANVAS_WIDTH;
  canvas.height = CANVAS_HEIGHT;

  // Game States
  const GAME_STATES = Object.freeze({
    MENU: "MENU",
    PLAYING: "PLAYING",
    PAUSED: "PAUSED",
    LEVEL_COMPLETE: "LEVEL_COMPLETE",
    GAME_OVER: "GAME_OVER",
  });

  // Filament Color States for Cable-Sheave Pyrometer
  const FILAMENT_ORDER = ["red", "yellow", "green", "blue"];
  const FILAMENT_CONFIG = Object.freeze({
    red: { label: "RED", color: "#ef4444", glow: "rgba(239, 68, 68, 0.7)", targetTemp: 1050 },
    yellow: { label: "YLW", color: "#facc15", glow: "rgba(250, 204, 21, 0.7)", targetTemp: 820 },
    green: { label: "GRN", color: "#22c55e", glow: "rgba(34, 197, 94, 0.7)", targetTemp: 580 },
    blue: { label: "BLU", color: "#38bdf8", glow: "rgba(56, 189, 248, 0.7)", targetTemp: 380 },
  });

  // Custom State Variables
  const state = {
    gameState: GAME_STATES.MENU,
    level: 1,
    stageGoal: 6,
    crosswind: 0, // Disabled in Level 1
    swayAngle: 0,
    swaySpeed: 2.2,
    windPhase: 0,
    tutorial: {
      active: true,
      step: 0,
      stepTimer: 0,
    },
    score: 0,
    highScore: 0,
    activationCount: 0,
    reversalNoticeTimer: 0,
    elapsedTime: 0,
    envTime: 0,
    temperature: 320, // Kelvin baseline for pyrometer
    maxTemperature: 1200,
    gondola: {
      x: CANVAS_WIDTH / 2,
      y: 120,
      width: 68,
      height: 38,
      speed: 280,
      vx: 0,
      vy: 0,
    },
    player: {
      x: CANVAS_WIDTH / 2,
      y: 530,
      width: 28,
      height: 46,
      speed: 240,
      vx: 0,
      vy: 0,
      facing: 1,
      animState: "idle", // "idle" | "walk" | "interact"
      animTime: 0,
    },
    pyrometer: {
      aimX: CANVAS_WIDTH / 2,
      aimY: CANVAS_HEIGHT / 2,
      active: false,
      reading: 320,
    },
    clouds: [
      { x: 110, y: 78, scale: 1.0, speed: 14, alpha: 0.72 },
      { x: 370, y: 118, scale: 0.75, speed: 9, alpha: 0.55 },
      { x: 640, y: 66, scale: 1.2, speed: 18, alpha: 0.68 },
      { x: 860, y: 134, scale: 0.85, speed: 11, alpha: 0.5 },
    ],
    ambientCabins: [
      { progress: 0.15, speed: 0.045, lane: 0, color: "#3b82f6" },
      { progress: 0.68, speed: 0.045, lane: 0, color: "#e11d48" },
      { progress: 0.42, speed: -0.035, lane: 1, color: "#10b981" },
    ],
    kilnStations: [
      { x: 58, y: 405, side: "left", glowPhase: 0 },
      { x: CANVAS_WIDTH - 58, y: 375, side: "right", glowPhase: 2.1 },
    ],
    sheaves: [
      { id: 1, x: 150, y: 0, radius: 18, rotation: 0, filament: "blue", targetFilament: "red", regulatedTimer: 0, temperature: 520, targetTemp: 620, heatingRate: 26, coolingRate: 65, cooldown: 0, core: { toleranceTemp: 900, meltingThreshold: 1150, integrity: 100 } },
      { id: 2, x: 370, y: 0, radius: 18, rotation: 0, filament: "green", targetFilament: "yellow", regulatedTimer: 0, temperature: 560, targetTemp: 620, heatingRate: 28, coolingRate: 65, cooldown: 0, core: { toleranceTemp: 900, meltingThreshold: 1150, integrity: 100 } },
      { id: 3, x: 590, y: 0, radius: 18, rotation: 0, filament: "red", targetFilament: "green", regulatedTimer: 0, temperature: 610, targetTemp: 620, heatingRate: 30, coolingRate: 65, cooldown: 0, core: { toleranceTemp: 900, meltingThreshold: 1150, integrity: 100 } },
      { id: 4, x: 810, y: 0, radius: 18, rotation: 0, filament: "yellow", targetFilament: "blue", regulatedTimer: 0, temperature: 490, targetTemp: 620, heatingRate: 24, coolingRate: 65, cooldown: 0, core: { toleranceTemp: 900, meltingThreshold: 1150, integrity: 100 } },
    ],
    platforms: [
      { x: 240, y: 460, w: 180, h: 18, type: "conveyor", beltSpeed: 70, targetBeltSpeed: 70 },
      { x: 540, y: 460, w: 180, h: 18, type: "conveyor", beltSpeed: -70, targetBeltSpeed: -70 },
      { x: 390, y: 370, w: 180, h: 16, type: "platform", beltSpeed: 0, targetBeltSpeed: 0 },
    ],
    conveyorCrates: [
      { platformIndex: 0, x: 290, w: 18, h: 14 },
      { platformIndex: 1, x: 640, w: 18, h: 14 },
    ],
    obstacles: [
      { x: 30, y: 381, w: 56, h: 44, type: "kiln" },
      { x: CANVAS_WIDTH - 86, y: 351, w: 56, h: 44, type: "kiln" },
      { x: 0, y: 425, w: 135, h: 175, type: "cliff" },
      { x: CANVAS_WIDTH - 145, y: 425, w: 145, h: 175, type: "cliff" },
    ],
  };

  // Input State (Keyboard & Mouse)
  const input = {
    keys: new Set(),
    mouse: {
      x: CANVAS_WIDTH / 2,
      y: CANVAS_HEIGHT / 2,
      isDown: false,
    },
  };

  function toCanvasCoords(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const scaleX = CANVAS_WIDTH / rect.width;
    const scaleY = CANVAS_HEIGHT / rect.height;
    return {
      x: Math.max(0, Math.min(CANVAS_WIDTH, (clientX - rect.left) * scaleX)),
      y: Math.max(0, Math.min(CANVAS_HEIGHT, (clientY - rect.top) * scaleY)),
    };
  }

  const UI_BUTTONS = {
    retry: { x: CANVAS_WIDTH / 2 - 140, y: CANVAS_HEIGHT / 2 + 56, w: 120, h: 40, label: "RETRY" },
    nextLevel: { x: CANVAS_WIDTH / 2 + 20, y: CANVAS_HEIGHT / 2 + 56, w: 120, h: 40, label: "LEVEL 2" },
    retryCenter: { x: CANVAS_WIDTH / 2 - 65, y: CANVAS_HEIGHT / 2 + 56, w: 130, h: 40, label: "RETRY" },
  };

  function isPointInRect(px, py, r) {
    return px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h;
  }

  // Keyboard Controls
  window.addEventListener("keydown", (event) => {
    const code = event.code;
    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(code)) {
      event.preventDefault();
    }
    input.keys.add(code);

    if (code === "Enter" || code === "Space") {
      if (state.gameState === GAME_STATES.MENU || state.gameState === GAME_STATES.GAME_OVER) {
        startGame();
      }
    } else if (code === "KeyP" || code === "Escape") {
      togglePause();
    } else if (code === "KeyE" && state.gameState === GAME_STATES.PLAYING) {
      interactNearestSheave();
    } else if (code === "KeyT" && state.gameState === GAME_STATES.PLAYING) {
      state.tutorial.active = !state.tutorial.active;
    } else if (state.gameState === GAME_STATES.PLAYING) {
      const colorMap = { Digit1: "red", Digit2: "yellow", Digit3: "green", Digit4: "blue" };
      if (colorMap[code]) {
        setNearestSheaveFilament(colorMap[code]);
      }
    }
  });

  window.addEventListener("keyup", (event) => {
    input.keys.delete(event.code);
  });

  // Mouse Controls
  canvas.addEventListener("mousemove", (event) => {
    const pos = toCanvasCoords(event.clientX, event.clientY);
    input.mouse.x = pos.x;
    input.mouse.y = pos.y;
    state.pyrometer.aimX = pos.x;
    state.pyrometer.aimY = pos.y;
  });

  canvas.addEventListener("mousedown", (event) => {
    if (event.button !== 0) return;
    const pos = toCanvasCoords(event.clientX, event.clientY);
    input.mouse.x = pos.x;
    input.mouse.y = pos.y;
    input.mouse.isDown = true;

    if (state.gameState === GAME_STATES.MENU) {
      startGame();
    } else if (state.gameState === GAME_STATES.LEVEL_COMPLETE) {
      if (isPointInRect(pos.x, pos.y, UI_BUTTONS.retry)) {
        startLevel(state.level);
      } else if (isPointInRect(pos.x, pos.y, UI_BUTTONS.nextLevel)) {
        startLevel(state.level + 1);
      }
    } else if (state.gameState === GAME_STATES.GAME_OVER) {
      if (isPointInRect(pos.x, pos.y, UI_BUTTONS.retryCenter)) {
        startLevel(state.level);
      }
    } else if (state.gameState === GAME_STATES.PLAYING) {
      for (const sheave of state.sheaves) {
        const dx = pos.x - sheave.x;
        const dy = pos.y - sheave.y;
        if (Math.hypot(dx, dy) <= sheave.radius + 16) {
          cycleSheaveFilament(sheave);
          break;
        }
      }
    }
  });

  window.addEventListener("mouseup", (event) => {
    if (event.button === 0) {
      input.mouse.isDown = false;
    }
  });

  function loadLevel(levelNum) {
    state.level = levelNum;
    state.tutorial.active = levelNum === 1;
    state.tutorial.step = 0;
    state.tutorial.stepTimer = 0;
    if (levelNum === 1) {
      state.stageGoal = 6;
      state.crosswind = 0; // Calm mountain tramway
      state.sheaves = [
        { id: 1, x: 280, y: 0, radius: 18, rotation: 0, filament: "yellow", targetFilament: "red", regulatedTimer: 0, temperature: 480, targetTemp: 600, heatingRate: 16, coolingRate: 70, cooldown: 0, core: { toleranceTemp: 900, meltingThreshold: 1150, integrity: 100 } },
        { id: 2, x: 680, y: 0, radius: 18, rotation: 0, filament: "red", targetFilament: "yellow", regulatedTimer: 0, temperature: 460, targetTemp: 600, heatingRate: 18, coolingRate: 70, cooldown: 0, core: { toleranceTemp: 900, meltingThreshold: 1150, integrity: 100 } },
      ];
      state.platforms = [
        { x: 240, y: 460, w: 180, h: 18, type: "conveyor", beltSpeed: 70, targetBeltSpeed: 70 },
        { x: 540, y: 460, w: 180, h: 18, type: "conveyor", beltSpeed: -70, targetBeltSpeed: -70 },
        { x: 390, y: 370, w: 180, h: 16, type: "platform", beltSpeed: 0, targetBeltSpeed: 0 },
      ];
      state.conveyorCrates = [
        { platformIndex: 0, x: 290, w: 18, h: 14 },
        { platformIndex: 1, x: 640, w: 18, h: 14 },
      ];
      state.ambientCabins = [
        { progress: 0.15, speed: 0.045, lane: 0, color: "#3b82f6" },
        { progress: 0.68, speed: 0.045, lane: 0, color: "#e11d48" },
        { progress: 0.42, speed: -0.035, lane: 1, color: "#10b981" },
      ];
    } else {
      state.stageGoal = 12;
      state.crosswind = 34;
      state.sheaves = [
        { id: 1, x: 165, y: 0, radius: 18, rotation: 0, filament: "blue", targetFilament: "red", regulatedTimer: 0, temperature: 540, targetTemp: 620, heatingRate: 28, coolingRate: 65, cooldown: 0, core: { toleranceTemp: 900, meltingThreshold: 1150, integrity: 100 } },
        { id: 2, x: 375, y: 0, radius: 18, rotation: 0, filament: "green", targetFilament: "yellow", regulatedTimer: 0, temperature: 560, targetTemp: 620, heatingRate: 30, coolingRate: 65, cooldown: 0, core: { toleranceTemp: 900, meltingThreshold: 1150, integrity: 100 } },
        { id: 3, x: 585, y: 0, radius: 18, rotation: 0, filament: "red", targetFilament: "green", regulatedTimer: 0, temperature: 530, targetTemp: 620, heatingRate: 30, coolingRate: 65, cooldown: 0, core: { toleranceTemp: 900, meltingThreshold: 1150, integrity: 100 } },
        { id: 4, x: 795, y: 0, radius: 18, rotation: 0, filament: "yellow", targetFilament: "blue", regulatedTimer: 0, temperature: 550, targetTemp: 620, heatingRate: 32, coolingRate: 65, cooldown: 0, core: { toleranceTemp: 900, meltingThreshold: 1150, integrity: 100 } },
      ];
      state.platforms = [
        { x: 170, y: 470, w: 150, h: 16, type: "conveyor", beltSpeed: 95, targetBeltSpeed: 95 },
        { x: 405, y: 440, w: 150, h: 16, type: "conveyor", beltSpeed: -95, targetBeltSpeed: -95 },
        { x: 640, y: 470, w: 150, h: 16, type: "conveyor", beltSpeed: 95, targetBeltSpeed: 95 },
        { x: 260, y: 360, w: 100, h: 14, type: "platform", beltSpeed: 0, targetBeltSpeed: 0 },
        { x: 430, y: 315, w: 100, h: 14, type: "platform", beltSpeed: 0, targetBeltSpeed: 0 },
        { x: 600, y: 360, w: 100, h: 14, type: "platform", beltSpeed: 0, targetBeltSpeed: 0 },
      ];
      state.conveyorCrates = [
        { platformIndex: 0, x: 210, w: 18, h: 14 },
        { platformIndex: 1, x: 470, w: 18, h: 14 },
        { platformIndex: 2, x: 690, w: 18, h: 14 },
      ];
      state.ambientCabins = [
        { progress: 0.1, speed: 0.06, lane: 0, color: "#3b82f6" },
        { progress: 0.45, speed: 0.06, lane: 0, color: "#e11d48" },
        { progress: 0.8, speed: 0.06, lane: 0, color: "#f59e0b" },
        { progress: 0.25, speed: -0.05, lane: 1, color: "#10b981" },
        { progress: 0.7, speed: -0.05, lane: 1, color: "#8b5cf6" },
      ];
    }
  }

  function startLevel(levelNum) {
    resetGameState();
    loadLevel(levelNum);
    state.gameState = GAME_STATES.PLAYING;
  }

  // State Transitions
  function resetGameState() {
    state.score = 0;
    state.activationCount = 0;
    state.reversalNoticeTimer = 0;
    state.elapsedTime = 0;
    state.temperature = 320;
    loadLevel(1);
    state.gondola.x = CANVAS_WIDTH / 2;
    state.gondola.y = 120;
    state.gondola.vx = 0;
    state.gondola.vy = 0;
    state.player.x = CANVAS_WIDTH / 2;
    state.player.y = 530;
    state.player.vx = 0;
    state.player.vy = 0;
    state.player.facing = 1;
    state.player.animState = "idle";
    state.player.animTime = 0;
    state.pyrometer.active = false;
    state.pyrometer.reading = 320;
  }

  function startGame() {
    resetGameState();
    state.gameState = GAME_STATES.PLAYING;
  }

  function togglePause() {
    if (state.gameState === GAME_STATES.PLAYING) {
      state.gameState = GAME_STATES.PAUSED;
    } else if (state.gameState === GAME_STATES.PAUSED) {
      state.gameState = GAME_STATES.PLAYING;
    }
  }

  function triggerLevelComplete() {
    state.highScore = Math.max(state.highScore, Math.floor(state.score));
    state.gameState = GAME_STATES.LEVEL_COMPLETE;
  }

  function triggerGameOver() {
    state.highScore = Math.max(state.highScore, Math.floor(state.score));
    state.gameState = GAME_STATES.GAME_OVER;
  }

  function getPlayerBox() {
    const p = state.player;
    return {
      x: p.x - p.width / 2,
      y: p.y - p.height / 2,
      w: p.width,
      h: p.height,
    };
  }

  function resolveAABB(box, solid) {
    const overlapX = Math.min(box.x + box.w, solid.x + solid.w) - Math.max(box.x, solid.x);
    const overlapY = Math.min(box.y + box.h, solid.y + solid.h) - Math.max(box.y, solid.y);
    if (overlapX <= 0 || overlapY <= 0) return false;

    const p = state.player;
    if (overlapX < overlapY) {
      const boxCenterX = box.x + box.w / 2;
      const solidCenterX = solid.x + solid.w / 2;
      p.x += boxCenterX < solidCenterX ? -overlapX : overlapX;
    } else {
      const boxCenterY = box.y + box.h / 2;
      const solidCenterY = solid.y + solid.h / 2;
      p.y += boxCenterY < solidCenterY ? -overlapY : overlapY;
    }
    return true;
  }

  function resolveCollisions(dt) {
    const p = state.player;

    // Solid obstacles (kiln stations, rocky cliffs)
    for (const obs of state.obstacles) {
      resolveAABB(getPlayerBox(), obs);
    }

    // Gondola platform & conveyor belts
    for (const plat of state.platforms) {
      const box = getPlayerBox();
      if (resolveAABB(box, plat)) {
        // Apply conveyor belt push when standing on top
        if (plat.type === "conveyor" && p.y < plat.y) {
          p.x += plat.beltSpeed * dt;
        }
      }
    }

    // Gondola cabin collision
    const g = state.gondola;
    resolveAABB(getPlayerBox(), {
      x: g.x - g.width / 2,
      y: g.y - g.height / 2,
      w: g.width,
      h: g.height,
    });
  }

  function assignNewTargetFilament(sheave) {
    const others = FILAMENT_ORDER.filter((c) => c !== sheave.filament);
    sheave.targetFilament = others[Math.floor(Math.random() * others.length)];
    sheave.regulatedTimer = 0;
  }

  function reverseConveyors() {
    for (const plat of state.platforms) {
      if (plat.type === "conveyor") {
        plat.targetBeltSpeed *= -1;
      }
    }
    state.reversalNoticeTimer = 1.6;
  }

  function setSheaveFilament(sheave, color) {
    if (sheave.filament === color) return;
    sheave.filament = color;
    sheave.cooldown = 0.25;
    if (sheave.filament === sheave.targetFilament) {
      state.score += 100;
      sheave.regulatedTimer = 1.6;
      state.activationCount += 1;

      // Interconnected node stabilization boost for adjacent nodes
      const idx = state.sheaves.indexOf(sheave);
      const neighbor = state.sheaves[(idx + 1) % state.sheaves.length];
      if (neighbor && neighbor !== sheave) {
        neighbor.temperature = Math.max(320, neighbor.temperature - 20);
      }

      if (state.activationCount % 3 === 0) {
        reverseConveyors();
      }
    } else {
      state.score += 10;
    }
  }

  function cycleSheaveFilament(sheave) {
    const idx = FILAMENT_ORDER.indexOf(sheave.filament);
    const next = FILAMENT_ORDER[(idx + 1) % FILAMENT_ORDER.length];
    setSheaveFilament(sheave, next);
  }

  function setNearestSheaveFilament(color) {
    let nearest = null;
    let bestDist = Infinity;
    for (const sheave of state.sheaves) {
      const dist = Math.hypot(state.player.x - sheave.x, state.player.y - sheave.y);
      if (dist < bestDist) {
        bestDist = dist;
        nearest = sheave;
      }
    }
    if (nearest) {
      setSheaveFilament(nearest, color);
    }
  }

  function interactNearestSheave() {
    let nearest = null;
    let bestDist = Infinity;
    for (const sheave of state.sheaves) {
      const dist = Math.hypot(state.player.x - sheave.x, state.player.y - sheave.y);
      if (dist < bestDist) {
        bestDist = dist;
        nearest = sheave;
      }
    }
    if (nearest) {
      cycleSheaveFilament(nearest);
    }
  }

  // Update Logic
  function updateEnvironment(dt) {
    state.envTime += dt;

    for (const cloud of state.clouds) {
      cloud.x += cloud.speed * dt;
      if (cloud.x - 90 * cloud.scale > CANVAS_WIDTH) {
        cloud.x = -90 * cloud.scale;
      }
    }

    for (const cabin of state.ambientCabins) {
      cabin.progress += cabin.speed * dt;
      if (cabin.progress > 1.08) cabin.progress = -0.08;
      if (cabin.progress < -0.08) cabin.progress = 1.08;
    }
  }

  function updateTutorial(dt) {
    const tut = state.tutorial;
    if (!tut.active) return;

    tut.stepTimer += dt;
    if (tut.step === 0 && (Math.abs(state.player.vx) > 0 || Math.abs(state.player.vy) > 0)) {
      tut.step = 1;
      tut.stepTimer = 0;
    } else if (tut.step === 1 && state.pyrometer.active) {
      tut.step = 2;
      tut.stepTimer = 0;
    } else if (tut.step === 2 && state.activationCount >= 1) {
      tut.step = 3;
      tut.stepTimer = 0;
    } else if (tut.step === 3 && tut.stepTimer >= 3.0) {
      tut.step = 4;
      tut.stepTimer = 0;
    } else if (tut.step === 4 && tut.stepTimer >= 4.0) {
      tut.active = false;
    }
  }

  function update(dt) {
    if (state.gameState !== GAME_STATES.PAUSED) {
      updateEnvironment(dt);
    }

    if (state.gameState !== GAME_STATES.PLAYING) {
      return;
    }

    state.elapsedTime += dt;
    if (state.reversalNoticeTimer > 0) {
      state.reversalNoticeTimer = Math.max(0, state.reversalNoticeTimer - dt);
    }

    // Smoothly animate conveyor belt speed & move conveyor crates
    for (const plat of state.platforms) {
      if (plat.type === "conveyor") {
        plat.beltSpeed += (plat.targetBeltSpeed - plat.beltSpeed) * Math.min(1, dt * 6);
      }
    }
    for (const crate of state.conveyorCrates) {
      const plat = state.platforms[crate.platformIndex];
      crate.x += plat.beltSpeed * dt;
      if (crate.x < plat.x + 4) crate.x = plat.x + plat.w - crate.w - 4;
      if (crate.x + crate.w > plat.x + plat.w - 4) crate.x = plat.x + 4;
    }

    // Player movement (WASD / Arrow keys)
    let moveX = 0;
    let moveY = 0;
    if (input.keys.has("ArrowLeft") || input.keys.has("KeyA")) moveX -= 1;
    if (input.keys.has("ArrowRight") || input.keys.has("KeyD")) moveX += 1;
    if (input.keys.has("ArrowUp") || input.keys.has("KeyW")) moveY -= 1;
    if (input.keys.has("ArrowDown") || input.keys.has("KeyS")) moveY += 1;

    if (moveX !== 0 && moveY !== 0) {
      const inv = 1 / Math.SQRT2;
      moveX *= inv;
      moveY *= inv;
    }

    const p = state.player;
    p.vx = moveX * p.speed;
    p.vy = moveY * p.speed;
    p.x += p.vx * dt;
    p.y += p.vy * dt;

    // Active crosswind cable sway (Level 2+)
    if (state.crosswind > 0) {
      state.windPhase += state.swaySpeed * dt;
      state.swayAngle = Math.sin(state.windPhase) * (state.crosswind * 0.0045);
      p.x += Math.sin(state.windPhase * 0.8) * (state.crosswind * 0.5) * dt;
    } else {
      state.swayAngle = 0;
    }

    resolveCollisions(dt);

    if (moveX !== 0) {
      p.facing = moveX > 0 ? 1 : -1;
    }

    // Clamp player inside playable screen
    const pHalfW = p.width / 2 + 4;
    const pHalfH = p.height / 2 + 4;
    p.x = Math.max(pHalfW, Math.min(CANVAS_WIDTH - pHalfW, p.x));
    p.y = Math.max(pHalfH + 40, Math.min(CANVAS_HEIGHT - pHalfH - 12, p.y));

    // Pyrometer activation (Mouse button or Space)
    state.pyrometer.active = input.mouse.isDown || input.keys.has("Space");
    state.pyrometer.reading = state.pyrometer.active
      ? Math.min(state.maxTemperature, state.temperature + 180)
      : state.temperature;

    // Player animation state
    p.animTime += dt;
    if (state.pyrometer.active) {
      p.animState = "interact";
      p.facing = state.pyrometer.aimX >= p.x ? 1 : -1;
    } else if (moveX !== 0 || moveY !== 0) {
      p.animState = "walk";
    } else {
      p.animState = "idle";
    }

    // Gondola follows player X smoothly along the cable
    const targetGondolaX = p.x;
    state.gondola.x += (targetGondolaX - state.gondola.x) * Math.min(1, dt * 5);
    state.gondola.y = getCableY(state.gondola.x, 0) + 56;

    // Update cable-sheave pyrometer mechanisms
    for (const sheave of state.sheaves) {
      sheave.y = getCableY(sheave.x, 0);
      sheave.rotation += dt * 2.4;
      if (sheave.cooldown > 0) sheave.cooldown = Math.max(0, sheave.cooldown - dt);

      if (sheave.filament === sheave.targetFilament && sheave.regulatedTimer > 0) {
        sheave.regulatedTimer -= dt;
        if (sheave.regulatedTimer <= 0) {
          assignNewTargetFilament(sheave);
        }
      }

      const isMatched = sheave.filament === sheave.targetFilament;
      const targeted =
        state.pyrometer.active &&
        Math.hypot(state.pyrometer.aimX - sheave.x, state.pyrometer.aimY - sheave.y) <= sheave.radius + 18;

      if (isMatched) {
        // Regulate temperature toward safe target
        const diff = sheave.targetTemp - sheave.temperature;
        const step = sheave.coolingRate * dt;
        sheave.temperature += Math.abs(diff) <= step ? diff : Math.sign(diff) * step;
      } else {
        // Unregulated kiln heats up
        sheave.temperature = Math.min(state.maxTemperature, sheave.temperature + sheave.heatingRate * dt);
      }

      if (targeted) {
        state.pyrometer.reading = sheave.temperature;
      }

      // Fragile core tolerance & melting threshold check
      if (sheave.temperature > sheave.core.toleranceTemp) {
        const excess = (sheave.temperature - sheave.core.toleranceTemp) / (sheave.core.meltingThreshold - sheave.core.toleranceTemp);
        sheave.core.integrity = Math.max(0, sheave.core.integrity - (12 + excess * 28) * dt);
      } else {
        // Award points for maintaining safe kiln temperatures
        if (isMatched) {
          state.score += 12 * dt;
        }
        if (isMatched && sheave.core.integrity < 100) {
          sheave.core.integrity = Math.min(100, sheave.core.integrity + 10 * dt);
        }
      }

      if (sheave.temperature >= sheave.core.meltingThreshold || sheave.core.integrity <= 0) {
        triggerGameOver();
        return;
      }
    }

    if (state.activationCount >= state.stageGoal) {
      triggerLevelComplete();
      return;
    }

    updateTutorial(dt);
  }

  // Rendering System
  function getCableY(x, lane) {
    const t = x / CANVAS_WIDTH;
    const sag = Math.sin(t * Math.PI) * (lane === 0 ? 22 : 16);
    const base = lane === 0 ? 48 : 94;
    const slope = lane === 0 ? -10 * (t - 0.5) : 14 * (t - 0.5);
    return base + sag + slope;
  }

  function renderSkyAndMountains() {
    const skyGrad = ctx.createLinearGradient(0, 0, 0, CANVAS_HEIGHT);
    skyGrad.addColorStop(0, "#0b192c");
    skyGrad.addColorStop(0.45, "#1b3b5f");
    skyGrad.addColorStop(0.78, "#3e6282");
    skyGrad.addColorStop(1, "#1e2736");
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

    // Distant alpine sun/moon glow
    const sunGrad = ctx.createRadialGradient(740, 110, 8, 740, 110, 140);
    sunGrad.addColorStop(0, "rgba(255, 232, 190, 0.85)");
    sunGrad.addColorStop(0.3, "rgba(255, 190, 130, 0.25)");
    sunGrad.addColorStop(1, "rgba(255, 190, 130, 0)");
    ctx.fillStyle = sunGrad;
    ctx.fillRect(600, 0, 280, 250);

    // Far snowy mountain range
    ctx.fillStyle = "#2b425c";
    ctx.beginPath();
    ctx.moveTo(0, 440);
    ctx.lineTo(130, 240);
    ctx.lineTo(260, 340);
    ctx.lineTo(410, 195);
    ctx.lineTo(560, 315);
    ctx.lineTo(710, 210);
    ctx.lineTo(850, 305);
    ctx.lineTo(CANVAS_WIDTH, 235);
    ctx.lineTo(CANVAS_WIDTH, CANVAS_HEIGHT);
    ctx.lineTo(0, CANVAS_HEIGHT);
    ctx.closePath();
    ctx.fill();

    // Snow caps on far peaks
    ctx.fillStyle = "#d8e9f7";
    const farPeaks = [
      [130, 240, 85, 295, 175, 295],
      [410, 195, 355, 260, 465, 260],
      [710, 210, 655, 270, 765, 270],
    ];
    for (const [px, py, lx, ly, rx, ry] of farPeaks) {
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(lx, ly);
      ctx.lineTo(px - 10, ly - 10);
      ctx.lineTo(px + 12, ly + 4);
      ctx.lineTo(rx, ry);
      ctx.closePath();
      ctx.fill();
    }

    // Midground snowy ridge
    ctx.fillStyle = "#1f3045";
    ctx.beginPath();
    ctx.moveTo(0, 480);
    ctx.lineTo(95, 350);
    ctx.lineTo(230, 420);
    ctx.lineTo(350, 320);
    ctx.lineTo(500, 430);
    ctx.lineTo(645, 330);
    ctx.lineTo(800, 415);
    ctx.lineTo(CANVAS_WIDTH, 345);
    ctx.lineTo(CANVAS_WIDTH, CANVAS_HEIGHT);
    ctx.lineTo(0, CANVAS_HEIGHT);
    ctx.closePath();
    ctx.fill();

    // Snow highlights on midground ridge
    ctx.fillStyle = "rgba(220, 238, 255, 0.72)";
    const midPeaks = [
      [350, 320, 310, 360, 390, 360],
      [645, 330, 605, 370, 685, 370],
    ];
    for (const [px, py, lx, ly, rx, ry] of midPeaks) {
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(lx, ly);
      ctx.lineTo(px, ly - 8);
      ctx.lineTo(rx, ry);
      ctx.closePath();
      ctx.fill();
    }
  }

  function renderClouds() {
    for (const cloud of state.clouds) {
      ctx.save();
      ctx.translate(cloud.x, cloud.y);
      ctx.scale(cloud.scale, cloud.scale);
      ctx.fillStyle = `rgba(225, 238, 252, ${cloud.alpha})`;

      ctx.beginPath();
      ctx.arc(0, 0, 22, 0, Math.PI * 2);
      ctx.arc(24, -6, 26, 0, Math.PI * 2);
      ctx.arc(52, 0, 20, 0, Math.PI * 2);
      ctx.arc(26, 10, 22, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Render objects riding on conveyor belts
    for (const crate of state.conveyorCrates) {
      const plat = state.platforms[crate.platformIndex];
      ctx.fillStyle = "#b45309";
      ctx.strokeStyle = "#fbbf24";
      ctx.lineWidth = 1.5;
      ctx.fillRect(crate.x, plat.y - crate.h, crate.w, crate.h);
      ctx.strokeRect(crate.x, plat.y - crate.h, crate.w, crate.h);
    }
  }

  function renderTramwayCablesAndPylons() {
    // Support pylons
    const pylonXs = [150, CANVAS_WIDTH - 150];
    ctx.strokeStyle = "#334155";
    ctx.lineWidth = 4;
    for (const px of pylonXs) {
      const topY = getCableY(px, 0) - 6;
      ctx.beginPath();
      ctx.moveTo(px - 18, CANVAS_HEIGHT);
      ctx.lineTo(px - 4, topY);
      ctx.lineTo(px + 4, topY);
      ctx.lineTo(px + 18, CANVAS_HEIGHT);
      ctx.stroke();

      // Crossbar
      ctx.beginPath();
      ctx.moveTo(px - 20, topY + 6);
      ctx.lineTo(px + 20, topY + 6);
      ctx.stroke();
    }

    // Background tramway cables (lane 0 & lane 1)
    for (let lane = 0; lane < 2; lane++) {
      ctx.strokeStyle = lane === 0 ? "#64748b" : "#475569";
      ctx.lineWidth = lane === 0 ? 2.5 : 1.8;
      ctx.beginPath();
      for (let x = 0; x <= CANVAS_WIDTH; x += 24) {
        const y = getCableY(x, lane);
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }

    // Ambient background gondola cabins
    for (const cabin of state.ambientCabins) {
      const cx = cabin.progress * CANVAS_WIDTH;
      const cy = getCableY(cx, cabin.lane);
      const scale = cabin.lane === 0 ? 0.85 : 0.65;

      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(scale, scale);

      // Hanger arm
      ctx.strokeStyle = "#94a3b8";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, 16);
      ctx.stroke();

      // Cabin body
      ctx.fillStyle = cabin.color;
      ctx.strokeStyle = "#e2e8f0";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(-16, 16, 32, 20, 5);
      ctx.fill();
      ctx.stroke();

      // Cabin windows
      ctx.fillStyle = "#bae6fd";
      ctx.fillRect(-11, 20, 9, 7);
      ctx.fillRect(2, 20, 9, 7);

      ctx.restore();
    }

    // Render objects riding on conveyor belts
    for (const crate of state.conveyorCrates) {
      const plat = state.platforms[crate.platformIndex];
      ctx.fillStyle = "#b45309";
      ctx.strokeStyle = "#fbbf24";
      ctx.lineWidth = 1.5;
      ctx.fillRect(crate.x, plat.y - crate.h, crate.w, crate.h);
      ctx.strokeRect(crate.x, plat.y - crate.h, crate.w, crate.h);
    }
  }

  function renderRockyCliffsAndKilns() {
    // Left rocky cliff
    ctx.fillStyle = "#262b38";
    ctx.beginPath();
    ctx.moveTo(0, 320);
    ctx.lineTo(95, 365);
    ctx.lineTo(135, 445);
    ctx.lineTo(185, 530);
    ctx.lineTo(220, CANVAS_HEIGHT);
    ctx.lineTo(0, CANVAS_HEIGHT);
    ctx.closePath();
    ctx.fill();

    // Right rocky cliff
    ctx.fillStyle = "#222733";
    ctx.beginPath();
    ctx.moveTo(CANVAS_WIDTH, 295);
    ctx.lineTo(CANVAS_WIDTH - 105, 345);
    ctx.lineTo(CANVAS_WIDTH - 145, 435);
    ctx.lineTo(CANVAS_WIDTH - 200, 535);
    ctx.lineTo(CANVAS_WIDTH - 235, CANVAS_HEIGHT);
    ctx.lineTo(CANVAS_WIDTH, CANVAS_HEIGHT);
    ctx.closePath();
    ctx.fill();

    // Valley floor
    ctx.fillStyle = "#161b24";
    ctx.fillRect(0, CANVAS_HEIGHT - 26, CANVAS_WIDTH, 26);

    // Industrial kiln stations
    for (const kiln of state.kilnStations) {
      const pulse = 0.65 + 0.35 * Math.sin(state.envTime * 4.2 + kiln.glowPhase);

      ctx.save();
      ctx.translate(kiln.x, kiln.y);

      // Smokestack
      ctx.fillStyle = "#3b4252";
      ctx.fillRect(-14, -56, 12, 34);

      // Rising animated smoke puffs
      for (let i = 0; i < 3; i++) {
        const puffT = ((state.envTime * 0.45 + i * 0.33 + kiln.glowPhase) % 1);
        const puffY = -62 - puffT * 46;
        const puffX = -8 + Math.sin(state.envTime * 2 + i) * 6;
        const puffR = 5 + puffT * 9;
        ctx.fillStyle = `rgba(180, 192, 210, ${(1 - puffT) * 0.32})`;
        ctx.beginPath();
        ctx.arc(puffX, puffY, puffR, 0, Math.PI * 2);
        ctx.fill();
      }

      // Kiln housing
      ctx.fillStyle = "#475569";
      ctx.strokeStyle = "#94a3b8";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-28, -24, 56, 44, 6);
      ctx.fill();
      ctx.stroke();

      // Glowing furnace vent
      ctx.fillStyle = `rgba(255, 115, 36, ${pulse})`;
      ctx.beginPath();
      ctx.roundRect(-14, -8, 28, 18, 4);
      ctx.fill();

      ctx.restore();
    }

    // Render objects riding on conveyor belts
    for (const crate of state.conveyorCrates) {
      const plat = state.platforms[crate.platformIndex];
      ctx.fillStyle = "#b45309";
      ctx.strokeStyle = "#fbbf24";
      ctx.lineWidth = 1.5;
      ctx.fillRect(crate.x, plat.y - crate.h, crate.w, crate.h);
      ctx.strokeRect(crate.x, plat.y - crate.h, crate.w, crate.h);
    }
  }

  function renderPlatforms() {
    for (const plat of state.platforms) {
      ctx.save();
      ctx.fillStyle = plat.type === "conveyor" ? "#334155" : "#475569";
      ctx.strokeStyle = "#94a3b8";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(plat.x, plat.y, plat.w, plat.h, 4);
      ctx.fill();
      ctx.stroke();

      if (plat.type === "conveyor") {
        // Animated conveyor belt chevrons
        const dir = plat.beltSpeed >= 0 ? 1 : -1;
        const offset = ((state.envTime * Math.abs(plat.beltSpeed)) % 24) * dir;
        ctx.strokeStyle = "#f59e0b";
        ctx.lineWidth = 2;
        for (let x = plat.x + 12 + (offset % 24); x < plat.x + plat.w - 8; x += 24) {
          ctx.beginPath();
          ctx.moveTo(x - 4 * dir, plat.y + 4);
          ctx.lineTo(x + 3 * dir, plat.y + plat.h / 2);
          ctx.lineTo(x - 4 * dir, plat.y + plat.h - 4);
          ctx.stroke();
        }
      }
      ctx.restore();
    }

    // Render objects riding on conveyor belts
    for (const crate of state.conveyorCrates) {
      const plat = state.platforms[crate.platformIndex];
      ctx.fillStyle = "#b45309";
      ctx.strokeStyle = "#fbbf24";
      ctx.lineWidth = 1.5;
      ctx.fillRect(crate.x, plat.y - crate.h, crate.w, crate.h);
      ctx.strokeRect(crate.x, plat.y - crate.h, crate.w, crate.h);
    }
  }

  function renderBackground() {
    renderSkyAndMountains();
    renderClouds();
    renderTramwayCablesAndPylons();
    renderRockyCliffsAndKilns();
    renderPlatforms();
  }

  function renderGondola() {
    const { x, y, width, height } = state.gondola;
    const cableY = getCableY(x, 0);

    ctx.save();
    ctx.translate(x, cableY);
    ctx.rotate(state.swayAngle);
    ctx.translate(-x, -cableY);

    // Suspension arm to main cable
    ctx.strokeStyle = "#cbd5e1";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x, cableY);
    ctx.lineTo(x, y - height / 2);
    ctx.stroke();

    // Trolley wheel on cable
    ctx.fillStyle = "#f8fafc";
    ctx.beginPath();
    ctx.arc(x, cableY, 5, 0, Math.PI * 2);
    ctx.fill();

    // Gondola cabin body
    ctx.fillStyle = "#ff7a33";
    ctx.strokeStyle = "#ffd1a8";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(x - width / 2, y - height / 2, width, height, 8);
    ctx.fill();
    ctx.stroke();

    // Cabin windows
    ctx.fillStyle = "#bae6fd";
    ctx.fillRect(x - 22, y - 10, 18, 12);
    ctx.fillRect(x + 4, y - 10, 18, 12);

    // Pyrometer turret mount underneath
    ctx.fillStyle = "#334155";
    ctx.fillRect(x - 8, y + height / 2 - 2, 16, 7);

    ctx.restore();
  }

  function renderPlayer() {
    const p = state.player;
    const t = p.animTime;

    let bobY = 0;
    let legSwing = 0;
    let armAngle = 0;

    if (p.animState === "idle") {
      bobY = Math.sin(t * 3.2) * 1.5;
    } else if (p.animState === "walk") {
      bobY = Math.abs(Math.sin(t * 12)) * -3;
      legSwing = Math.sin(t * 12) * 7;
      armAngle = Math.sin(t * 12) * 0.4;
    } else if (p.animState === "interact") {
      bobY = 1;
      armAngle = -0.65;
    }

    ctx.save();
    ctx.translate(p.x, p.y + bobY);
    ctx.scale(p.facing, 1);

    // Legs
    ctx.strokeStyle = "#1e293b";
    ctx.lineWidth = 5;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(-4, 8);
    ctx.lineTo(-4 - legSwing, 22);
    ctx.moveTo(4, 8);
    ctx.lineTo(4 + legSwing, 22);
    ctx.stroke();

    // Torso (insulated industrial jacket)
    ctx.fillStyle = "#eab308";
    ctx.strokeStyle = "#fef08a";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(-10, -10, 20, 20, 5);
    ctx.fill();
    ctx.stroke();

    // Head
    ctx.fillStyle = "#fde68a";
    ctx.beginPath();
    ctx.arc(0, -17, 7, 0, Math.PI * 2);
    ctx.fill();

    // Safety helmet & visor
    ctx.fillStyle = "#f97316";
    ctx.beginPath();
    ctx.arc(0, -19, 8, Math.PI, 0);
    ctx.fill();
    ctx.fillStyle = "#38bdf8";
    ctx.fillRect(2, -19, 6, 4);

    // Arm & handheld pyrometer controller
    ctx.save();
    ctx.translate(4, -4);
    ctx.rotate(armAngle);
    ctx.strokeStyle = "#facc15";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(12, 2);
    ctx.stroke();

    // Pyrometer device
    ctx.fillStyle = p.animState === "interact" ? "#ff5722" : "#475569";
    ctx.fillRect(10, -2, 8, 6);
    ctx.restore();

    ctx.restore();
  }

  function renderSheaves() {
    // Render interconnected node links
    if (state.sheaves.length > 1) {
      ctx.save();
      ctx.strokeStyle = "rgba(56, 189, 248, 0.35)";
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      for (let i = 0; i < state.sheaves.length; i++) {
        const s = state.sheaves[i];
        const sy = s.y || getCableY(s.x, 0);
        if (i === 0) ctx.moveTo(s.x, sy);
        else ctx.lineTo(s.x, sy);
      }
      ctx.stroke();
      ctx.restore();
    }

    for (const sheave of state.sheaves) {
      const cfg = FILAMENT_CONFIG[sheave.filament];
      const y = sheave.y || getCableY(sheave.x, 0);

      ctx.save();
      ctx.translate(sheave.x, y);

      // Filament glow halo
      const glowGrad = ctx.createRadialGradient(0, 0, 4, 0, 0, sheave.radius + 12);
      glowGrad.addColorStop(0, cfg.glow);
      glowGrad.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = glowGrad;
      ctx.beginPath();
      ctx.arc(0, 0, sheave.radius + 12, 0, Math.PI * 2);
      ctx.fill();

      // Sheave wheel
      ctx.fillStyle = "#1e293b";
      ctx.strokeStyle = "#94a3b8";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(0, 0, sheave.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Rotating spokes
      ctx.save();
      ctx.rotate(sheave.rotation);
      ctx.strokeStyle = "#64748b";
      ctx.lineWidth = 2;
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(a) * (sheave.radius - 3), Math.sin(a) * (sheave.radius - 3));
        ctx.stroke();
      }
      ctx.restore();

      // Filament core indicator (Red / Yellow / Green / Blue)
      ctx.fillStyle = cfg.color;
      ctx.beginPath();
      ctx.arc(0, 0, 7, 0, Math.PI * 2);
      ctx.fill();

      // Temperature indicator bar & Kelvin readout
      const barW = 54;
      const barH = 6;
      const fillRatio = Math.max(0, Math.min(1, (sheave.temperature - 300) / (state.maxTemperature - 300)));

      ctx.fillStyle = "rgba(15, 23, 42, 0.85)";
      ctx.fillRect(-barW / 2, -sheave.radius - 22, barW, barH);

      ctx.fillStyle = cfg.color;
      ctx.fillRect(-barW / 2, -sheave.radius - 22, barW * fillRatio, barH);

      ctx.strokeStyle = "#cbd5e1";
      ctx.lineWidth = 1;
      ctx.strokeRect(-barW / 2, -sheave.radius - 22, barW, barH);

      ctx.fillStyle = "#f8fafc";
      ctx.font = "bold 11px monospace";
      ctx.textAlign = "center";
      ctx.textBaseline = "bottom";
      ctx.fillText(`${cfg.label} ${Math.round(sheave.temperature)}K`, 0, -sheave.radius - 24);

      // Target color badge for kiln zone regulation
      const targetCfg = FILAMENT_CONFIG[sheave.targetFilament];
      const isMatched = sheave.filament === sheave.targetFilament;

      ctx.fillStyle = "rgba(15, 23, 42, 0.88)";
      ctx.strokeStyle = isMatched ? "#22c55e" : targetCfg.color;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(-34, sheave.radius + 6, 68, 18, 4);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = isMatched ? "#4ade80" : targetCfg.color;
      ctx.font = "bold 10px monospace";
      ctx.textBaseline = "middle";
      ctx.fillText(isMatched ? "REGULATED" : `TGT: ${targetCfg.label}`, 0, sheave.radius + 15);

      // Fragile core overheat warning effect
      if (sheave.temperature > sheave.core.toleranceTemp) {
        const warnPulse = 0.5 + 0.5 * Math.sin(state.envTime * 14);
        ctx.strokeStyle = `rgba(239, 68, 68, ${0.45 + warnPulse * 0.55})`;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, 0, sheave.radius + 7 + warnPulse * 4, 0, Math.PI * 2);
        ctx.stroke();

        ctx.fillStyle = `rgba(248, 113, 113, ${0.65 + warnPulse * 0.35})`;
        ctx.font = "bold 10px monospace";
        ctx.fillText(`CORE ${Math.round(sheave.core.integrity)}%`, 0, sheave.radius + 34);
      }

      ctx.restore();
    }

    // Render objects riding on conveyor belts
    for (const crate of state.conveyorCrates) {
      const plat = state.platforms[crate.platformIndex];
      ctx.fillStyle = "#b45309";
      ctx.strokeStyle = "#fbbf24";
      ctx.lineWidth = 1.5;
      ctx.fillRect(crate.x, plat.y - crate.h, crate.w, crate.h);
      ctx.strokeRect(crate.x, plat.y - crate.h, crate.w, crate.h);
    }
  }

  function renderPyrometerBeamAndReticle() {
    const { x, y } = state.gondola;
    const { aimX, aimY, active } = state.pyrometer;

    if (active) {
      ctx.strokeStyle = "rgba(255, 110, 48, 0.85)";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(x, y + state.gondola.height / 2);
      ctx.lineTo(aimX, aimY);
      ctx.stroke();
    }

    // Reticle
    ctx.strokeStyle = active ? "#ffae42" : "#70d6ff";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(aimX, aimY, 12, 0, Math.PI * 2);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(aimX - 18, aimY);
    ctx.lineTo(aimX + 18, aimY);
    ctx.moveTo(aimX, aimY - 18);
    ctx.lineTo(aimX, aimY + 18);
    ctx.stroke();
  }

  function renderHUD() {
    const beltDir = state.platforms[0].targetBeltSpeed >= 0 ? "R/L" : "L/R";
    const progressPct = Math.min(100, Math.round((state.activationCount / state.stageGoal) * 100));
    const nextRev = 3 - (state.activationCount % 3);

    ctx.fillStyle = "rgba(10, 14, 23, 0.8)";
    ctx.strokeStyle = "#334155";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(12, 10, 480, 42, 6);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#f3f6ff";
    ctx.font = "13px monospace";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(
      `LVL: ${state.level}   SCORE: ${Math.floor(state.score)}   ACTS: ${state.activationCount}/${state.stageGoal} (${progressPct}%)`,
      22,
      23
    );

    ctx.fillStyle = "#94a3b8";
    ctx.font = "12px monospace";
    ctx.fillText(
      `BELTS: ${beltDir} (REV IN: ${nextRev})   PYRO: ${Math.round(state.pyrometer.reading)}K   WIND: ${state.crosswind}kt`,
      22,
      41
    );

    if (state.reversalNoticeTimer > 0) {
      ctx.fillStyle = "rgba(245, 158, 11, 0.95)";
      ctx.font = "bold 16px monospace";
      ctx.textAlign = "center";
      ctx.fillText("CONVEYOR DIRECTION REVERSED!", CANVAS_WIDTH / 2, 24);
    }

    renderZoneStatusPanel();
  }

  function renderZoneStatusPanel() {
    const panelW = 300;
    const rowH = 22;
    const panelH = 14 + state.sheaves.length * rowH;
    const panelX = CANVAS_WIDTH - panelW - 12;
    const panelY = 10;

    ctx.fillStyle = "rgba(10, 14, 23, 0.8)";
    ctx.strokeStyle = "#334155";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(panelX, panelY, panelW, panelH, 6);
    ctx.fill();
    ctx.stroke();

    ctx.font = "11px monospace";
    ctx.textBaseline = "middle";

    state.sheaves.forEach((sheave, i) => {
      const y = panelY + 18 + i * rowH;
      const curCfg = FILAMENT_CONFIG[sheave.filament];
      const tgtCfg = FILAMENT_CONFIG[sheave.targetFilament];
      const matched = sheave.filament === sheave.targetFilament;
      const coreStatus =
        sheave.temperature > sheave.core.toleranceTemp
          ? "CRIT"
          : sheave.temperature > sheave.core.toleranceTemp - 120
            ? "WARN"
            : "SAFE";

      ctx.textAlign = "left";
      ctx.fillStyle = "#cbd5e1";
      ctx.fillText(`Z${sheave.id}`, panelX + 10, y);

      ctx.fillStyle = curCfg.color;
      ctx.fillText(`FIL:${curCfg.label}`, panelX + 34, y);

      ctx.fillStyle = tgtCfg.color;
      ctx.fillText(`TGT:${tgtCfg.label}`, panelX + 96, y);

      ctx.fillStyle = matched ? "#4ade80" : "#fbbf24";
      ctx.fillText(`${Math.round(sheave.temperature)}K`, panelX + 162, y);

      ctx.textAlign = "right";
      ctx.fillStyle = coreStatus === "CRIT" ? "#f87171" : coreStatus === "WARN" ? "#fbbf24" : "#4ade80";
      ctx.fillText(`CORE:${coreStatus}`, panelX + panelW - 10, y);
    });
  }

  function renderTutorial() {
    if (!state.tutorial.active) return;

    const steps = [
      {
        title: "1/5: PLAYER MOVEMENT",
        text: "Use WASD or Arrow Keys to move the operator across the tramway.",
      },
      {
        title: "2/5: PYROMETER INTERACTION",
        text: "Aim with Mouse and Hold Left-Click or SPACE to scan a sheave.",
      },
      {
        title: "3/5: FILAMENT COLOR MATCHING",
        text: "Click a sheave (or press E / 1-4) to match its TGT color.",
      },
      {
        title: "4/5: KILN TEMPERATURE REGULATION",
        text: "Matched filaments cool the kiln toward its safe 600K target.",
      },
      {
        title: "5/5: FRAGILE CORE PROTECTION",
        text: "Keep cores below 900K! Overheating melts the fragile core.",
      },
    ];

    const current = steps[state.tutorial.step];
    if (!current) return;

    const boxW = 620;
    const boxH = 54;
    const boxX = (CANVAS_WIDTH - boxW) / 2;
    const boxY = CANVAS_HEIGHT - boxH - 12;

    ctx.fillStyle = "rgba(10, 15, 28, 0.88)";
    ctx.strokeStyle = "#38bdf8";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(boxX, boxY, boxW, boxH, 8);
    ctx.fill();
    ctx.stroke();

    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillStyle = "#38bdf8";
    ctx.font = "bold 12px monospace";
    ctx.fillText(current.title, boxX + 14, boxY + 9);

    ctx.textAlign = "right";
    ctx.fillStyle = "#94a3b8";
    ctx.font = "11px monospace";
    ctx.fillText("[T] Skip Tutorial  |  [P] Pause", boxX + boxW - 14, boxY + 10);

    ctx.textAlign = "left";
    ctx.fillStyle = "#f1f5f9";
    ctx.font = "13px Segoe UI, sans-serif";
    ctx.fillText(current.text, boxX + 14, boxY + 28);
  }

  function renderOverlay(title, subtitle) {
    ctx.fillStyle = "rgba(7, 10, 16, 0.72)";
    ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    ctx.fillStyle = "#ff8c42";
    ctx.font = "bold 46px Segoe UI, sans-serif";
    ctx.fillText(title, CANVAS_WIDTH / 2, CANVAS_HEIGHT / 2 - 36);

    ctx.fillStyle = "#dce6ff";
    ctx.font = "18px Segoe UI, sans-serif";
    ctx.fillText(subtitle, CANVAS_WIDTH / 2, CANVAS_HEIGHT / 2 + 18);
  }

  function renderButton(btn, fillColor) {
    const hovered = isPointInRect(input.mouse.x, input.mouse.y, btn);
    ctx.fillStyle = hovered ? "#fb923c" : fillColor;
    ctx.strokeStyle = "#f8fafc";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(btn.x, btn.y, btn.w, btn.h, 6);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 15px Segoe UI, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(btn.label, btn.x + btn.w / 2, btn.y + btn.h / 2);
  }

  function render() {
    renderBackground();

    if (state.gameState === GAME_STATES.PLAYING || state.gameState === GAME_STATES.PAUSED) {
      renderSheaves();
      renderGondola();
      renderPlayer();
      renderPyrometerBeamAndReticle();
      renderHUD();
      if (state.gameState === GAME_STATES.PLAYING) {
        renderTutorial();
      }
    }

    if (state.gameState === GAME_STATES.MENU) {
      renderOverlay("GONDOLA PYROMETER", "Press ENTER, SPACE, or Click to Start");
    } else if (state.gameState === GAME_STATES.PAUSED) {
      renderOverlay("PAUSED", "Press P or ESC to Resume");
    } else if (state.gameState === GAME_STATES.LEVEL_COMPLETE) {
      renderOverlay(
        `LEVEL ${state.level} COMPLETE!`,
        `Score: ${Math.floor(state.score)}  |  High Score: ${state.highScore}  |  All Fragile Cores Protected`
      );
      renderButton(UI_BUTTONS.retry, "#475569");
      renderButton(UI_BUTTONS.nextLevel, "#16a34a");
    } else if (state.gameState === GAME_STATES.GAME_OVER) {
      renderOverlay(
        "GAME OVER",
        `Score: ${Math.floor(state.score)}  |  High Score: ${state.highScore}  |  Fragile Core Melted`
      );
      renderButton(UI_BUTTONS.retryCenter, "#dc2626");
    }
  }

  // Main Game Loop
  let lastTimestamp = 0;
  function gameLoop(timestamp) {
    const dt = lastTimestamp ? Math.min(0.05, (timestamp - lastTimestamp) / 1000) : 0;
    lastTimestamp = timestamp;

    update(dt);
    render();

    requestAnimationFrame(gameLoop);
  }

  requestAnimationFrame(gameLoop);
})();
