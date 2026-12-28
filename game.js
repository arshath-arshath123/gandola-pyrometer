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
    GAME_OVER: "GAME_OVER",
  });

  // Custom State Variables
  const state = {
    gameState: GAME_STATES.MENU,
    score: 0,
    highScore: 0,
    elapsedTime: 0,
    temperature: 320, // Kelvin baseline for pyrometer
    maxTemperature: 1200,
    gondola: {
      x: CANVAS_WIDTH / 2,
      y: 120,
      width: 64,
      height: 36,
      speed: 280,
      vx: 0,
      vy: 0,
    },
    pyrometer: {
      aimX: CANVAS_WIDTH / 2,
      aimY: CANVAS_HEIGHT / 2,
      active: false,
      reading: 320,
    },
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

    if (state.gameState === GAME_STATES.MENU || state.gameState === GAME_STATES.GAME_OVER) {
      startGame();
    }
  });

  window.addEventListener("mouseup", (event) => {
    if (event.button === 0) {
      input.mouse.isDown = false;
    }
  });

  // State Transitions
  function resetGameState() {
    state.score = 0;
    state.elapsedTime = 0;
    state.temperature = 320;
    state.gondola.x = CANVAS_WIDTH / 2;
    state.gondola.y = 120;
    state.gondola.vx = 0;
    state.gondola.vy = 0;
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

  function triggerGameOver() {
    state.highScore = Math.max(state.highScore, Math.floor(state.score));
    state.gameState = GAME_STATES.GAME_OVER;
  }

  // Update Logic
  function update(dt) {
    if (state.gameState !== GAME_STATES.PLAYING) {
      return;
    }

    state.elapsedTime += dt;

    // Gondola movement (WASD / Arrow keys)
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

    state.gondola.vx = moveX * state.gondola.speed;
    state.gondola.vy = moveY * state.gondola.speed;

    state.gondola.x += state.gondola.vx * dt;
    state.gondola.y += state.gondola.vy * dt;

    // Clamp gondola within canvas bounds
    const halfW = state.gondola.width / 2;
    const halfH = state.gondola.height / 2;
    state.gondola.x = Math.max(halfW, Math.min(CANVAS_WIDTH - halfW, state.gondola.x));
    state.gondola.y = Math.max(halfH + 40, Math.min(CANVAS_HEIGHT - halfH - 20, state.gondola.y));

    // Pyrometer activation (Mouse button or Space)
    state.pyrometer.active = input.mouse.isDown || input.keys.has("Space");
    state.pyrometer.reading = state.pyrometer.active
      ? Math.min(state.maxTemperature, state.temperature + 180)
      : state.temperature;
  }

  // Rendering System
  function renderBackground() {
    const grad = ctx.createLinearGradient(0, 0, 0, CANVAS_HEIGHT);
    grad.addColorStop(0, "#0b101b");
    grad.addColorStop(1, "#181d2c");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

    // Subtle arcade grid
    ctx.strokeStyle = "rgba(255, 255, 255, 0.04)";
    ctx.lineWidth = 1;
    for (let x = 0; x <= CANVAS_WIDTH; x += 48) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, CANVAS_HEIGHT);
      ctx.stroke();
    }
    for (let y = 0; y <= CANVAS_HEIGHT; y += 48) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(CANVAS_WIDTH, y);
      ctx.stroke();
    }
  }

  function renderGondola() {
    const { x, y, width, height } = state.gondola;

    // Suspension cable
    ctx.strokeStyle = "#5b6b8c";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, 42);
    ctx.lineTo(CANVAS_WIDTH, 42);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(x, 42);
    ctx.lineTo(x, y - height / 2);
    ctx.stroke();

    // Gondola body
    ctx.fillStyle = "#ff7a33";
    ctx.strokeStyle = "#ffd1a8";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(x - width / 2, y - height / 2, width, height, 8);
    ctx.fill();
    ctx.stroke();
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
    ctx.fillStyle = "rgba(10, 14, 23, 0.75)";
    ctx.fillRect(12, 10, 260, 26);

    ctx.fillStyle = "#f3f6ff";
    ctx.font = "14px monospace";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(
      `SCORE: ${Math.floor(state.score)}   TEMP: ${Math.round(state.pyrometer.reading)}K`,
      22,
      23
    );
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

  function render() {
    renderBackground();

    if (state.gameState === GAME_STATES.PLAYING || state.gameState === GAME_STATES.PAUSED) {
      renderGondola();
      renderPyrometerBeamAndReticle();
      renderHUD();
    }

    if (state.gameState === GAME_STATES.MENU) {
      renderOverlay("GONDOLA PYROMETER", "Press ENTER, SPACE, or Click to Start");
    } else if (state.gameState === GAME_STATES.PAUSED) {
      renderOverlay("PAUSED", "Press P or ESC to Resume");
    } else if (state.gameState === GAME_STATES.GAME_OVER) {
      renderOverlay(
        "GAME OVER",
        `Score: ${Math.floor(state.score)}  |  High Score: ${state.highScore}  |  Press ENTER or Click to Restart`
      );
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
