// FACES – Hall of Mirrors (v2)
//
// HTML5 endless runner tuned more closely to the brief:
// - Third‑person from behind
// - Hall of mirrors corridor
// - Fire + ghouls emerging from mirrors
// - Pink rotary phone at the end
// - Visual direction influenced by the Faces artwork reference.

const canvas = document.getElementById('game-canvas');
const ctx = canvas.getContext('2d');

const WIDTH = canvas.width;
const HEIGHT = canvas.height;

// --- Core state ---
let lastTime = 0;
let running = false;
let gameOver = false;
let reachedPhone = false;

let distance = 0;          // world distance
let phase = 'Intro';
let speed = 420;           // forward speed in px/sec
const distanceToPhone = 4800;

let playerLaneIndex = 1;   // 0,1,2
const laneCount = 3;
const laneWorldWidth = 270; // width of play corridor
const laneSpacing = laneWorldWidth / (laneCount - 1);

let playerHeight = 120;
let playerYBase = HEIGHT * 0.72;
let playerY = playerYBase;
let playerVy = 0;
const gravity = 1900;
const jumpVelocity = -950;

// Obstacles
const obstacles = []; // { laneIndex, z, type, mirrorSide }
let fireTimer = 0;
let ghoulTimer = 0;
let fireInterval = 1.4;
let ghoulInterval = 2.4;

// Phone
let phoneZ = null;
let phoneLaneIndex = 1;

// FX
const particles = [];

// Background reference image (Faces hall of mirrors still)
let bgImage = new Image();
let bgLoaded = false;
bgImage.onload = () => bgLoaded = true;
bgImage.src = 'assets/background.png';

// UI
const distanceEl = document.getElementById('distance-value');
const phaseEl = document.getElementById('phase-value');
const titleOverlay = document.getElementById('title-overlay');
const endOverlay = document.getElementById('end-overlay');
const endTitleEl = document.getElementById('end-title');
const endTextEl = document.getElementById('end-text');
const startButton = document.getElementById('start-button');
const restartButton = document.getElementById('restart-button');

// --- Utility helpers ---
function showOverlay(overlay) { overlay.classList.add('visible'); }
function hideOverlay(overlay) { overlay.classList.remove('visible'); }

function resetGame() {
  running = false;
  gameOver = false;
  reachedPhone = false;
  distance = 0;
  phase = 'Intro';
  speed = 420;
  playerLaneIndex = 1;
  playerY = playerYBase;
  playerVy = 0;
  fireTimer = 0;
  ghoulTimer = 0;
  fireInterval = 1.4;
  ghoulInterval = 2.4;
  phoneZ = null;

  obstacles.length = 0;
  particles.length = 0;

  updateHUD();
  hideOverlay(endOverlay);
  showOverlay(titleOverlay);
}

function startGame() {
  if (running) return;
  running = true;
  hideOverlay(titleOverlay);
  hideOverlay(endOverlay);
}

function endRun(success) {
  if (!running) return;
  running = false;
  gameOver = !success;
  reachedPhone = !!success;

  if (success) {
    endTitleEl.textContent = 'CALL CONNECTED';
    endTextEl.innerHTML = 'Every face in the glass was you.<br>But which one picked up?';
  } else {
    endTitleEl.textContent = 'CALL DROPPED';
    endTextEl.textContent = 'You didn\u2019t make it to the phone.';
  }
  showOverlay(endOverlay);
}

function updateHUD() {
  distanceEl.textContent = Math.floor(distance / 10) + ' m';

  if (distance < distanceToPhone * 0.2) phase = 'Intro';
  else if (distance < distanceToPhone * 0.55) phase = 'Heat';
  else if (distance < distanceToPhone * 0.9) phase = 'Faces';
  else phase = 'The Call';

  phaseEl.textContent = phase;
}

// --- Lane/world mapping ---
// We fake 3D by mapping (lane, depth) to screen X/Y with perspective.
function laneIndexToWorldX(idx) {
  const startX = -laneWorldWidth / 2;
  return startX + idx * laneSpacing;
}

function projectToScreen(wx, wz) {
  // Simple perspective projection along corridor.
  const cameraZ = -200;
  const depth = wz - cameraZ;
  const scale = 550 / depth;

  const sx = WIDTH / 2 + wx * scale;
  const sy = HEIGHT * 0.22 + (HEIGHT * 0.7) * scale;

  return { x: sx, y: sy, scale };
}

// --- Input ---
window.addEventListener('keydown', (e) => {
  if (e.code === 'Enter' && !running && !reachedPhone && !gameOver) {
    startGame();
  }

  if (!running) return;

  if (e.code === 'ArrowLeft' || e.code === 'KeyA') changeLane(-1);
  if (e.code === 'ArrowRight' || e.code === 'KeyD') changeLane(1);
  if (e.code === 'Space' || e.code === 'ArrowUp') jump();
});

// touch: left/right to move, top third to jump
let lastTapTime = 0;
canvas.addEventListener('pointerdown', (e) => {
  const rect = canvas.getBoundingClientRect();
  const x = (e.clientX - rect.left) * (WIDTH / rect.width);
  const y = (e.clientY - rect.top) * (HEIGHT / rect.height);
  const now = performance.now();

  if (!running) {
    startGame();
    return;
  }

  const delta = now - lastTapTime;
  lastTapTime = now;

  if (y < HEIGHT * 0.35 || delta < 250) {
    jump();
  } else {
    if (x < WIDTH / 2) changeLane(-1);
    else changeLane(1);
  }
});

function changeLane(dir) {
  playerLaneIndex = Math.max(0, Math.min(laneCount - 1, playerLaneIndex + dir));
}

function jump() {
  if (Math.abs(playerY - playerYBase) < 3) {
    playerVy = jumpVelocity;
  }
}

// --- Spawning ---
function spawnObstacle(type) {
  const laneIndex = Math.floor(Math.random() * laneCount);
  const mirrorSide = Math.random() < 0.5 ? 'left' : 'right';
  const z = distance + 900 + Math.random() * 600; // spawn ahead in depth
  obstacles.push({ laneIndex, z, type, mirrorSide });
}

function ensurePhoneSpawned() {
  if (phoneZ !== null) return;
  phoneZ = distanceToPhone + 800;
  phoneLaneIndex = 1; // centre lane
}

// --- FX ---
function addParticle(x, y, baseColor) {
  particles.push({
    x,
    y,
    vx: (Math.random() - 0.5) * 80,
    vy: -120 - Math.random() * 80,
    life: 0.6 + Math.random() * 0.3,
    age: 0,
    baseColor
  });
}

function explodeAt(x, y, baseColor) {
  for (let i = 0; i < 26; i++) addParticle(x, y, baseColor);
}

// --- Update loop ---
function update(dt) {
  if (!running) return;

  distance += speed * dt;
  updateHUD();

  // Gradual acceleration
  speed = Math.min(820, speed + dt * 22);

  // Phase-based spawn tuning
  if (phase === 'Heat') {
    fireInterval = 1.1;
    ghoulInterval = 2.0;
  } else if (phase === 'Faces') {
    fireInterval = 0.8;
    ghoulInterval = 1.7;
  }

  // Player vertical motion
  playerVy += gravity * dt;
  playerY += playerVy * dt;
  if (playerY > playerYBase) {
    playerY = playerYBase;
    playerVy = 0;
  }

  // Spawn hazards while phone not yet in sight
  if (distance < distanceToPhone * 0.95) {
    fireTimer += dt;
    ghoulTimer += dt;

    if (fireTimer >= fireInterval) {
      fireTimer = 0;
      if (Math.random() < 0.85) spawnObstacle('fire');
    }
    if (ghoulTimer >= ghoulInterval) {
      ghoulTimer = 0;
      if (Math.random() < 0.75) spawnObstacle('ghoul');
    }
  } else {
    ensurePhoneSpawned();
  }

  // Collision checks
  const playerWorldX = laneIndexToWorldX(playerLaneIndex);
  const playerZ = distance + 220;
  const airborne = playerY < playerYBase - 40;

  // Obstacles
  for (let i = obstacles.length - 1; i >= 0; i--) {
    const o = obstacles[i];

    // Remove if far behind player
    if (o.z < distance - 300) {
      obstacles.splice(i, 1);
      continue;
    }

    // Collision in "depth" space
    const dz = o.z - playerZ;
    if (Math.abs(dz) < 120 && o.laneIndex === playerLaneIndex) {
      if (o.type === 'fire') {
        if (!airborne) {
          const proj = projectToScreen(playerWorldX, playerZ);
          explodeAt(proj.x, proj.y + 10, 'fire');
          endRun(false);
        }
      } else if (o.type === 'ghoul') {
        const proj = projectToScreen(playerWorldX, playerZ);
        explodeAt(proj.x, proj.y - 40, 'ghoul');
        endRun(false);
      }
    }
  }

  // Phone
  if (phoneZ !== null) {
    const dz = phoneZ - playerZ;
    if (Math.abs(dz) < 120 && playerLaneIndex === phoneLaneIndex) {
      const proj = projectToScreen(laneIndexToWorldX(phoneLaneIndex), phoneZ);
      explodeAt(proj.x, proj.y - 40, 'phone');
      endRun(true);
    }
  }

  // Particles
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.age += dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    if (p.age >= p.life) particles.splice(i, 1);
  }
}

// --- Drawing ---
function drawBackground() {
  // Dark base
  ctx.fillStyle = '#050109';
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  // Subtle blurred Faces artwork as backdrop at the end of corridor
  if (bgLoaded) {
    const scale = Math.max(WIDTH / bgImage.width, HEIGHT / bgImage.height) * 1.05;
    const w = bgImage.width * scale;
    const h = bgImage.height * scale;
    const x = (WIDTH - w) / 2;
    const y = (HEIGHT - h) / 2 - 40;
    ctx.globalAlpha = 0.32;
    ctx.drawImage(bgImage, x, y, w, h);
    ctx.globalAlpha = 1;
  }

  // Corridor mask: floor + vanishing point
  const horizonY = HEIGHT * 0.24;
  const floorGrad = ctx.createLinearGradient(0, horizonY, 0, HEIGHT);
  floorGrad.addColorStop(0, 'rgba(255, 225, 190, 0.15)');
  floorGrad.addColorStop(0.4, 'rgba(246, 190, 255, 0.22)');
  floorGrad.addColorStop(1, 'rgba(8, 2, 14, 1)');
  ctx.fillStyle = floorGrad;

  ctx.beginPath();
  ctx.moveTo(-80, HEIGHT);
  ctx.lineTo(WIDTH + 80, HEIGHT);
  ctx.lineTo(WIDTH * 0.7, horizonY);
  ctx.lineTo(WIDTH * 0.3, horizonY);
  ctx.closePath();
  ctx.fill();

  // Mirror wall panels (left & right)
  const cameraZ = distance;
  const panelSpacing = 260;
  const panelDepthCount = 10;
  for (let i = 0; i < panelDepthCount; i++) {
    const z = cameraZ + 260 + i * panelSpacing;

    const leftWx = -laneWorldWidth * 0.9;
    const rightWx = laneWorldWidth * 0.9;

    const leftScreen = projectToScreen(leftWx, z);
    const rightScreen = projectToScreen(rightWx, z);

    // Panel height scaled with depth
    const h = 160 * leftScreen.scale;
    const w = 80 * leftScreen.scale;

    // Left panel
    ctx.save();
    ctx.translate(leftScreen.x, leftScreen.y - h * 0.5);
    const gold = ctx.createLinearGradient(-w, 0, w, h);
    gold.addColorStop(0, '#f9c58a');
    gold.addColorStop(0.4, '#fbe8c8');
    gold.addColorStop(1, '#f4b3e8');
    ctx.fillStyle = gold;
    ctx.fillRect(-w * 0.6, 0, w * 0.6, h);

    ctx.fillStyle = 'rgba(5,0,12,0.9)';
    ctx.fillRect(-w * 0.55 + 3, 6, w * 0.55 - 10, h - 14);
    ctx.restore();

    // Right panel
    ctx.save();
    ctx.translate(rightScreen.x, rightScreen.y - h * 0.5);
    const gold2 = ctx.createLinearGradient(-w, 0, w, h);
    gold2.addColorStop(0, '#f4b3e8');
    gold2.addColorStop(0.6, '#fbe8c8');
    gold2.addColorStop(1, '#f9c58a');
    ctx.fillStyle = gold2;
    ctx.fillRect(-w * 0.6, 0, w * 0.6, h);

    ctx.fillStyle = 'rgba(5,0,12,0.92)';
    ctx.fillRect(-w * 0.55 + 3, 6, w * 0.55 - 10, h - 14);
    ctx.restore();
  }

  // Lane guides
  ctx.lineWidth = 1.4;
  ctx.strokeStyle = 'rgba(255, 238, 220, 0.48)';

  for (let i = 0; i < laneCount; i++) {
    const wx = laneIndexToWorldX(i);
    const p1 = projectToScreen(wx, distance + 140);
    const p2 = projectToScreen(wx, distance + 3000);
    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y);
    ctx.lineTo(p2.x, p2.y);
    ctx.stroke();
  }

  // Glowing central axis
  const mid = projectToScreen(0, distance + 2600);
  const grad = ctx.createRadialGradient(mid.x, mid.y, 20, mid.x, mid.y, 260);
  grad.addColorStop(0, 'rgba(252, 214, 255, 0.28)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  // Vignette
  const vignette = ctx.createRadialGradient(
    WIDTH / 2, HEIGHT / 2, WIDTH * 0.3,
    WIDTH / 2, HEIGHT / 2, WIDTH * 0.8
  );
  vignette.addColorStop(0, 'rgba(0,0,0,0)');
  vignette.addColorStop(1, 'rgba(0,0,0,0.78)');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
}

function drawPlayer() {
  const wz = distance + 220;
  const wx = laneIndexToWorldX(playerLaneIndex);
  const proj = projectToScreen(wx, wz);

  const x = proj.x;
  const y = playerY; // use screen-space Y for jump

  ctx.save();
  ctx.translate(x, y);

  // Shadow ellipse
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.beginPath();
  ctx.ellipse(0, 42, 38, 12, 0, 0, Math.PI * 2);
  ctx.fill();

  // Back view: coat
  ctx.fillStyle = '#05020a';
  ctx.beginPath();
  ctx.moveTo(-22, -78);
  ctx.lineTo(22, -78);
  ctx.lineTo(28, 26);
  ctx.lineTo(-28, 26);
  ctx.closePath();
  ctx.fill();

  // Shoulders sheen
  const coatGrad = ctx.createLinearGradient(-26, -78, 28, 18);
  coatGrad.addColorStop(0, 'rgba(255,255,255,0.12)');
  coatGrad.addColorStop(0.5, 'rgba(160,120,210,0.15)');
  coatGrad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = coatGrad;
  ctx.fillRect(-26, -78, 54, 60);

  // Legs (patterned trousers)
  const legGrad = ctx.createLinearGradient(0, -4, 0, 48);
  legGrad.addColorStop(0, '#fce2aa');
  legGrad.addColorStop(0.4, '#f07b4a');
  legGrad.addColorStop(0.7, '#c03258');
  legGrad.addColorStop(1, '#47103b');
  ctx.fillStyle = legGrad;
  ctx.fillRect(-16, 12, 14, 44);
  ctx.fillRect(2, 12, 14, 44);

  // Tie from back as coloured strip
  const tieGrad = ctx.createLinearGradient(0, -78, 0, -20);
  tieGrad.addColorStop(0, '#ffdf9a');
  tieGrad.addColorStop(0.5, '#f15d3b');
  tieGrad.addColorStop(1, '#8b1b5a');
  ctx.fillStyle = tieGrad;
  ctx.fillRect(-4, -66, 8, 40);

  // Collar highlight
  ctx.fillStyle = '#f4e4ff';
  ctx.beginPath();
  ctx.moveTo(-14, -78);
  ctx.lineTo(14, -78);
  ctx.lineTo(6, -70);
  ctx.lineTo(-6, -70);
  ctx.closePath();
  ctx.fill();

  // Head (back)
  ctx.fillStyle = '#f7d9ce';
  ctx.beginPath();
  ctx.ellipse(0, -92, 15, 18, 0, 0, Math.PI * 2);
  ctx.fill();

  // Hair (from the Faces still: red/orange sculpted)
  ctx.fillStyle = '#e93b3f';
  ctx.beginPath();
  ctx.moveTo(-16, -98);
  ctx.bezierCurveTo(-6, -112, 12, -112, 18, -96);
  ctx.bezierCurveTo(10, -94, 4, -86, -4, -84);
  ctx.bezierCurveTo(-12, -84, -15, -88, -16, -98);
  ctx.closePath();
  ctx.fill();

  // Phone receiver hint in hand (back view, small)
  ctx.strokeStyle = 'rgba(255, 192, 222, 0.9)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(18, -66, 10, Math.PI * 0.1, Math.PI * 1.1);
  ctx.stroke();

  ctx.restore();
}

function drawObstacles() {
  const cameraZ = distance;

  for (const o of obstacles) {
    const wx = laneIndexToWorldX(o.laneIndex);
    const wz = o.z;

    const screen = projectToScreen(wx, wz);
    const x = screen.x;
    const y = screen.y;

    // skip if behind camera
    if (wz < cameraZ) continue;

    if (o.type === 'fire') {
      // Fire burst emerging from floor line
      const h = 90 * screen.scale;
      const w = 50 * screen.scale;

      const grad = ctx.createLinearGradient(x, y - h, x, y + 10);
      grad.addColorStop(0, '#ffe9b0');
      grad.addColorStop(0.5, '#ffb45f');
      grad.addColorStop(1, '#ff3260');
      ctx.fillStyle = grad;

      ctx.beginPath();
      ctx.moveTo(x - w * 0.5, y + 10);
      ctx.lineTo(x, y - h);
      ctx.lineTo(x + w * 0.5, y + 10);
      ctx.closePath();
      ctx.fill();

      // Heat shimmer
      ctx.globalAlpha = 0.5;
      ctx.fillStyle = '#fff6e0';
      ctx.fillRect(x - w * 0.12, y - h * 0.4, w * 0.24, 3 * screen.scale);
      ctx.globalAlpha = 1;
    } else if (o.type === 'ghoul') {
      // Mirror ghoul: tall silhouette with glowing eyes in mirror frame
      const h = 130 * screen.scale;
      const w = 70 * screen.scale;

      ctx.save();
      ctx.translate(x, y - h * 0.5);

      ctx.fillStyle = '#120316';
      ctx.fillRect(-w * 0.45, 0, w * 0.9, h);

      // Outline
      ctx.strokeStyle = 'rgba(255, 180, 255, 0.6)';
      ctx.lineWidth = 2 * screen.scale;
      ctx.strokeRect(-w * 0.47, 0, w * 0.94, h);

      // Head silhouette
      ctx.fillStyle = '#050108';
      ctx.beginPath();
      ctx.ellipse(0, h * 0.18, w * 0.26, h * 0.2, 0, 0, Math.PI * 2);
      ctx.fill();

      // Eyes
      ctx.fillStyle = 'rgba(255, 130, 255, 0.85)';
      ctx.beginPath();
      ctx.ellipse(-w * 0.12, h * 0.18, w * 0.06, h * 0.04, 0, 0, Math.PI * 2);
      ctx.ellipse(w * 0.12, h * 0.18, w * 0.06, h * 0.04, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }
  }
}

function drawPhone() {
  if (phoneZ === null) return;
  const wx = laneIndexToWorldX(phoneLaneIndex);
  const wz = phoneZ;
  const screen = projectToScreen(wx, wz);
  const x = screen.x;
  const y = screen.y;

  const baseScale = screen.scale * 1.2;

  ctx.save();
  ctx.translate(x, y - 60 * baseScale);

  // Pedestal
  ctx.fillStyle = '#f5eafc';
  ctx.fillRect(-26 * baseScale, 32 * baseScale, 52 * baseScale, 6 * baseScale);
  ctx.fillStyle = '#b98ad7';
  ctx.fillRect(-4 * baseScale, 38 * baseScale, 8 * baseScale, 40 * baseScale);

  // Phone body
  const bodyGrad = ctx.createLinearGradient(-32 * baseScale, -10 * baseScale, 32 * baseScale, 16 * baseScale);
  bodyGrad.addColorStop(0, '#d8829f');
  bodyGrad.addColorStop(0.6, '#f2b6ce');
  bodyGrad.addColorStop(1, '#f7dffe');
  ctx.fillStyle = bodyGrad;
  const bw = 64 * baseScale;
  const bh = 30 * baseScale;
  ctx.beginPath();
  ctx.roundRect(-bw / 2, -bh / 2, bw, bh, 8 * baseScale);
  ctx.fill();

  // Dial
  ctx.fillStyle = '#fbeedc';
  ctx.beginPath();
  ctx.ellipse(0, -2 * baseScale, 12 * baseScale, 9 * baseScale, 0, 0, Math.PI * 2);
  ctx.fill();

  // Receiver (simple arc)
  ctx.strokeStyle = '#fbe0f5';
  ctx.lineWidth = 3 * baseScale;
  ctx.beginPath();
  ctx.arc(0, -16 * baseScale, 22 * baseScale, Math.PI * 0.2, Math.PI * 0.8);
  ctx.stroke();

  // Ring glow
  const t = performance.now() * 0.004;
  const pulse = (Math.sin(t) + 1) * 0.5;
  ctx.globalAlpha = 0.25 + pulse * 0.35;
  ctx.strokeStyle = '#ffd1ff';
  ctx.lineWidth = 4 * baseScale;
  ctx.beginPath();
  ctx.arc(0, -4 * baseScale, 38 * baseScale + 12 * pulse * baseScale, 0, Math.PI * 2);
  ctx.stroke();
  ctx.globalAlpha = 1;

  ctx.restore();
}

function drawParticles() {
  for (const p of particles) {
    const t = p.age / p.life;
    const alpha = 1 - t;
    let color;
    if (p.baseColor === 'fire') color = `rgba(255, ${180 + Math.floor(60 * (1 - t))}, 120, ${alpha})`;
    else if (p.baseColor === 'ghoul') color = `rgba(255, 140, 255, ${alpha})`;
    else color = `rgba(255, 210, 255, ${alpha})`;

    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 3 + 2 * (1 - t), 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawScanlinesAndNoise() {
  ctx.globalAlpha = 0.08;
  ctx.fillStyle = '#000000';
  for (let y = 0; y < HEIGHT; y += 4) {
    ctx.fillRect(0, y, WIDTH, 2);
  }
  ctx.globalAlpha = 1;

  const noiseDensity = 70;
  const imgData = ctx.getImageData(0, 0, WIDTH, HEIGHT);
  for (let i = 0; i < noiseDensity; i++) {
    const x = Math.floor(Math.random() * WIDTH);
    const y = Math.floor(Math.random() * HEIGHT);
    const idx = (y * WIDTH + x) * 4;
    imgData.data[idx] += 18;
    imgData.data[idx + 1] += 8;
    imgData.data[idx + 2] += 24;
  }
  ctx.putImageData(imgData, 0, 0);
}

// --- Main render ---
function render() {
  drawBackground();
  drawObstacles();
  drawPhone();
  drawPlayer();
  drawParticles();
  drawScanlinesAndNoise();
}

// --- Main loop ---
function loop(timestamp) {
  if (!lastTime) lastTime = timestamp;
  const dt = (timestamp - lastTime) / 1000;
  lastTime = timestamp;

  update(dt);
  render();

  requestAnimationFrame(loop);
}

requestAnimationFrame(loop);

// --- Buttons ---
startButton.addEventListener('click', () => startGame());
restartButton.addEventListener('click', () => resetGame());

// Init
resetGame();
