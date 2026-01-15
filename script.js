const c = document.getElementById("c");
const ctx = c.getContext("2d");

const baseHpEl = document.getElementById("baseHp");
const goldEl = document.getElementById("gold");
const waveEl = document.getElementById("wave");
const toast = document.getElementById("toast");
const startBtn = document.getElementById("start");
const pauseBtn = document.getElementById("pause");
const resetBtn = document.getElementById("reset");

const selEl = document.getElementById("sel");
const upgradeBtn = document.getElementById("upgrade");
const sellBtn = document.getElementById("sell");
const shopBtns = document.querySelectorAll(".shopBtn");

const W = c.width;
const H = c.height;

/* ===== CHEMIN DES ENNEMIS ===== */
const path = [
  { x: 20, y: 210 },
  { x: 180, y: 210 },
  { x: 180, y: 90 },
  { x: 410, y: 90 },
  { x: 410, y: 310 },
  { x: 660, y: 310 },
  { x: 700, y: 210 }
];

/* ===== TYPES DE TOURS ===== */
const towerTypes = {
  basic:  { cost: 60, range: 110, dmg: 8,  fire: 0.6 },
  sniper: { cost: 90, range: 170, dmg: 16, fire: 1.1 },
  rapid:  { cost: 80, range: 85,  dmg: 5,  fire: 0.25 }
};

let state;

/* ===== OUTILS ===== */
function dist(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/* 🔧 FONCTION CORRIGÉE */
function pointSegmentDist(px, py, x1, y1, x2, y2) {
  const A = px - x1;
  const B = py - y1;
  const C = x2 - x1;
  const D = y2 - y1;

  const dot = A * C + B * D;
  const len = C * C + D * D;
  let t = len ? dot / len : -1;
  t = Math.max(0, Math.min(1, t));

  const xx = x1 + t * C;
  const yy = y1 + t * D;
  return Math.hypot(px - xx, py - yy);
}

function isOnPath(x, y) {
  for (let i = 0; i < path.length - 1; i++) {
    const a = path[i];
    const b = path[i + 1];
    if (pointSegmentDist(x, y, a.x, a.y, b.x, b.y) < 26) {
      return true;
    }
  }
  return false;
}

function show(msg) {
  toast.textContent = msg;
}

/* ===== INITIALISATION ===== */
function init() {
  state = {
    baseHp: 20,
    gold: 120,
    wave: 1,
    paused: false,
    placingType: "basic",
    towers: [],
    enemies: [],
    bullets: [],
    selectedTowerId: null,
    waveInProgress: false,
    spawnLeft: 0,
    spawnCooldown: 0
  };
  syncUI();
  show("Clique sur la map pour placer une tour");
}

function syncUI() {
  baseHpEl.textContent = state.baseHp;
  goldEl.textContent = state.gold;
  waveEl.textContent = state.wave;

  const t = state.towers.find(t => t.id === state.selectedTowerId);
  selEl.textContent = t
    ? `Type ${t.type} • Lvl ${t.lvl} • Dégâts ${t.dmg}`
    : "Aucune";
}

/* ===== TOURS ===== */
function placeTower(x, y) {
  const info = towerTypes[state.placingType];
  if (state.gold < info.cost) return show("❌ Pas assez d’or");
  if (isOnPath(x, y)) return show("🚫 Trop près du chemin");

  const tower = {
    id: crypto.randomUUID(),
    type: state.placingType,
    x, y,
    lvl: 1,
    range: info.range,
    dmg: info.dmg,
    fire: info.fire,
    cd: 0,
    cost: info.cost
  };

  state.gold -= info.cost;
  state.towers.push(tower);
  state.selectedTowerId = tower.id;
  syncUI();
}

/* ===== ENNEMIS ===== */
function spawnEnemy() {
  const hp = 30 + state.wave * 6;
  state.enemies.push({
    x: path[0].x,
    y: path[0].y,
    hp,
    maxHp: hp,
    speed: 50 + state.wave * 2,
    seg: 0,
    t: 0
  });
}

function startWave() {
  if (state.waveInProgress) return;
  state.waveInProgress = true;
  state.spawnLeft = 6 + state.wave * 2;
  state.spawnCooldown = 0;
  show(`🌊 Vague ${state.wave}`);
}

/* ===== UPDATE ===== */
function update(dt) {
  if (state.paused) return;

  /* Spawn */
  if (state.waveInProgress) {
    state.spawnCooldown -= dt;
    if (state.spawnLeft > 0 && state.spawnCooldown <= 0) {
      spawnEnemy();
      state.spawnLeft--;
      state.spawnCooldown = 0.6;
    }
    if (state.spawnLeft === 0 && state.enemies.length === 0) {
      state.waveInProgress = false;
      state.wave++;
      state.gold += 40;
      syncUI();
      show("✅ Vague terminée !");
    }
  }

  /* Ennemis */
  for (const e of state.enemies) {
    const a = path[e.seg];
    const b = path[e.seg + 1];
    if (!b) continue;

    const segLen = dist(a, b);
    e.t += (e.speed * dt) / segLen;

    if (e.t >= 1) {
      e.seg++;
      e.t = 0;
      if (!path[e.seg + 1]) {
        state.baseHp--;
        e.hp = 0;
        syncUI();
      }
    } else {
      e.x = a.x + (b.x - a.x) * e.t;
      e.y = a.y + (b.y - a.y) * e.t;
    }
  }

  state.enemies = state.enemies.filter(e => e.hp > 0);

  /* Tours */
  for (const t of state.towers) {
    t.cd -= dt;
    if (t.cd > 0) continue;

    let target = null;
    let best = Infinity;
    for (const e of state.enemies) {
      const d = dist(t, e);
      if (d <= t.range && d < best) {
        best = d;
        target = e;
      }
    }
    if (!target) continue;

    t.cd = t.fire;
    state.bullets.push({
      x: t.x,
      y: t.y,
      vx: (target.x - t.x) / best,
      vy: (target.y - t.y) / best,
      life: 0.8,
      dmg: t.dmg
    });
  }

  /* Balles */
  state.bullets = state.bullets.filter(b => {
    b.life -= dt;
    b.x += b.vx * 320 * dt;
    b.y += b.vy * 320 * dt;

    for (const e of state.enemies) {
      if (dist(b, e) < 10) {
        e.hp -= b.dmg;
        state.gold += e.hp <= 0 ? 6 : 0;
        syncUI();
        return false;
      }
    }
    return b.life > 0;
  });
}

/* ===== DRAW ===== */
function draw() {
  ctx.clearRect(0, 0, W, H);

  /* Chemin */
  ctx.lineWidth = 26;
  ctx.lineCap = "round";
  ctx.strokeStyle = "rgba(255,255,255,.1)";
  ctx.beginPath();
  ctx.moveTo(path[0].x, path[0].y);
  for (const p of path.slice(1)) ctx.lineTo(p.x, p.y);
  ctx.stroke();

  /* Tours */
  for (const t of state.towers) {
    ctx.fillStyle = t.id === state.selectedTowerId ? "#38bdf8" : "#60a5fa";
    ctx.beginPath();
    ctx.arc(t.x, t.y, 12, 0, Math.PI * 2);
    ctx.fill();
  }

  /* Ennemis */
  for (const e of state.enemies) {
    ctx.fillStyle = "#ef4444";
    ctx.beginPath();
    ctx.arc(e.x, e.y, 10, 0, Math.PI * 2);
    ctx.fill();
  }

  /* Balles */
  ctx.fillStyle = "#fff";
  for (const b of state.bullets) {
    ctx.beginPath();
    ctx.arc(b.x, b.y, 3, 0, Math.PI * 2);
    ctx.fill();
  }
}

/* ===== LOOP ===== */
let last = performance.now();
function loop(now) {
  const dt = Math.min(0.033, (now - last) / 1000);
  last = now;
  update(dt);
  draw();
  requestAnimationFrame(loop);
}

/* ===== EVENTS ===== */
c.addEventListener("click", e => {
  const r = c.getBoundingClientRect();
  const x = (e.clientX - r.left) * (W / r.width);
  const y = (e.clientY - r.top) * (H / r.height);

  const t = state.towers.find(t => Math.hypot(t.x - x, t.y - y) < 14);
  if (t) {
    state.selectedTowerId = t.id;
    syncUI();
    return;
  }
  placeTower(x, y);
});

shopBtns.forEach(b =>
  b.addEventListener("click", () => {
    state.placingType = b.dataset.type;
    show(`Mode : ${state.placingType}`);
  })
);

startBtn.onclick = startWave;
pauseBtn.onclick = () => {
  state.paused = !state.paused;
  pauseBtn.textContent = state.paused ? "▶️ Reprendre" : "⏸ Pause";
};
resetBtn.onclick = () => init();

upgradeBtn.onclick = () => {
  const t = state.towers.find(t => t.id === state.selectedTowerId);
  if (!t) return;
  const cost = 40 + t.lvl * 20;
  if (state.gold < cost) return show("❌ Pas assez d’or");
  state.gold -= cost;
  t.lvl++;
  t.dmg = Math.round(t.dmg * 1.2);
  t.range = Math.round(t.range * 1.08);
  t.fire *= 0.9;
  syncUI();
};

sellBtn.onclick = () => {
  const i = state.towers.findIndex(t => t.id === state.selectedTowerId);
  if (i === -1) return;
  const t = state.towers[i];
  state.gold += Math.round(t.cost * 0.65);
  state.towers.splice(i, 1);
  state.selectedTowerId = null;
  syncUI();
};

init();
requestAnimationFrame(loop);
