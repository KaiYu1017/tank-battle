const canvas = document.getElementById('battlefieldCanvas') || document.querySelector('#battlefield canvas');
const screens = {
  menu: document.getElementById('menuScreen'),
  level: document.getElementById('levelScreen'),
  game: document.getElementById('gameScreen'),
  editor: document.getElementById('editorScreen'),
  scores: document.getElementById('scoreScreen'),
  help: document.getElementById('helpScreen')
};

let currentMapId = 'default-1';
let currentMapData = null;
let lastResult = null;
const keysPressed = new Set();

function showScreen(name) {
  Object.entries(screens).forEach(([key, el]) => {
    if (!el) return;
    el.classList.toggle('hidden', key !== name);
  });
}

function updateHud({ score, hp, enemiesRemaining, elapsedSec }) {
  const scoreEl = document.getElementById('hudScore') || document.getElementById('scoreValue');
  const hpEl = document.getElementById('hudHp') || document.getElementById('hpValue');
  const enemyEl = document.getElementById('hudEnemies') || document.getElementById('enemyValue');
  const timeEl = document.getElementById('hudTime') || document.getElementById('timeValue');
  if (scoreEl) scoreEl.textContent = score;
  if (hpEl) hpEl.textContent = hp;
  if (enemyEl) enemyEl.textContent = enemiesRemaining;
  if (timeEl) timeEl.textContent = `${elapsedSec}s`;
}

async function submitScore({ mapId, score, timeSeconds }) {
  const token = localStorage.getItem('token');
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch('/api/scores', {
    method: 'POST',
    headers,
    body: JSON.stringify({ mapId, score, timeSeconds })
  });
  return res.json();
}

function openResultDialog({ won, score, elapsedSec }) {
  lastResult = { mapId: currentMapId, score, timeSeconds: elapsedSec };
  const dialog = document.getElementById('result-dialog');
  const titleEl = document.getElementById('resultTitle');
  const mapEl = document.getElementById('result-map-name');
  const scoreEl = document.getElementById('resultScore');
  const timeEl = document.getElementById('resultTime');
  if (titleEl) titleEl.textContent = won ? '戰鬥勝利' : '戰鬥失敗';
  if (mapEl) mapEl.textContent = currentMapId;
  if (scoreEl) scoreEl.textContent = score;
  if (timeEl) timeEl.textContent = `${elapsedSec}s`;
  if (dialog && typeof dialog.showModal === 'function' && !dialog.open) {
    dialog.showModal();
  }
}

const engine = canvas
  ? new GameEngine(canvas, {
      onHudUpdate: updateHud,
      onGameOver: ({ won, score, elapsedSec }) => {
        openResultDialog({ won, score, elapsedSec });
      }
    })
  : null;

function syncMovementInput() {
  if (!engine) return;
  engine.setPlayerInput({
    up: keysPressed.has('ArrowUp') || keysPressed.has('KeyW'),
    down: keysPressed.has('ArrowDown') || keysPressed.has('KeyS'),
    left: keysPressed.has('ArrowLeft') || keysPressed.has('KeyA'),
    right: keysPressed.has('ArrowRight') || keysPressed.has('KeyD')
  });
}

window.addEventListener('keydown', e => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
    e.preventDefault();
  }
  keysPressed.add(e.code);
  syncMovementInput();
  if (e.code === 'Space') {
    engine?.triggerPlayerFire();
  } else if (e.code === 'Escape') {
    const pauseDialog = document.getElementById('pauseDialog');
    if (engine?.running && !engine.paused) {
      engine.pause();
      pauseDialog?.showModal?.();
    } else if (engine?.running && engine.paused) {
      pauseDialog?.close?.();
      engine.resume();
    }
  }
});

window.addEventListener('keyup', e => {
  keysPressed.delete(e.code);
  syncMovementInput();
});

document.getElementById('startGameBtn')?.addEventListener('click', () => {
  showScreen('game');
  engine?.start(currentMapData, 6);
});

document.getElementById('levelBtn')?.addEventListener('click', () => showScreen('level'));
document.getElementById('editorBtn')?.addEventListener('click', () => showScreen('editor'));
document.getElementById('scoresBtn')?.addEventListener('click', () => showScreen('scores'));
document.getElementById('helpBtn')?.addEventListener('click', () => showScreen('help'));

document.querySelectorAll('[data-back-menu], #levelBackBtn, #editorBackBtn, #scoresBackBtn, #helpBackBtn').forEach(btn => {
  btn.addEventListener('click', () => {
    engine?.stop();
    showScreen('menu');
  });
});

document.getElementById('pauseBtn')?.addEventListener('click', () => {
  if (!engine?.running) return;
  engine.pause();
  document.getElementById('pauseDialog')?.showModal?.();
});

document.getElementById('resumeBtn')?.addEventListener('click', () => {
  document.getElementById('pauseDialog')?.close?.();
  engine?.resume();
});

document.getElementById('pauseBackBtn')?.addEventListener('click', () => {
  document.getElementById('pauseDialog')?.close?.();
  engine?.stop();
  showScreen('menu');
});

document.getElementById('retryBtn')?.addEventListener('click', () => {
  document.getElementById('result-dialog')?.close?.();
  engine?.start(currentMapData, 6);
});

document.getElementById('resultBackBtn')?.addEventListener('click', () => {
  document.getElementById('result-dialog')?.close?.();
  showScreen('menu');
});

document.getElementById('submit-score-btn')?.addEventListener('click', async () => {
  if (!lastResult) return;
  await submitScore(lastResult);
});