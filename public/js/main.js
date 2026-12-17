import { GameEngine, DEFAULT_MAP } from './game.js';

let apiMod = {};
try {
  apiMod = await import('./api.js');
} catch (_) {}

let editorMod = {};
try {
  editorMod = await import('./editor.js');
} catch (_) {}

const {
  register,
  login,
  logout,
  getCurrentUser,
  fetchMaps,
  deleteMap,
  fetchScores,
  submitScore
} = apiMod;

const {
  drawGrid,
  bindMapEditor,
  setAuthView,
  setUserDisplay
} = editorMod;

const screens = {
  menuScreen: document.getElementById('menuScreen'),
  'view-auth': document.getElementById('view-auth'),
  levelsScreen: document.getElementById('levelsScreen'),
  gameScreen: document.getElementById('gameScreen'),
  editorScreen: document.getElementById('editorScreen'),
  scoresScreen: document.getElementById('scoresScreen'),
  helpScreen: document.getElementById('helpScreen')
};

const battlefield = document.getElementById('battlefield');
const levelNameEl = document.getElementById('levelName');
const livesEl = document.getElementById('lives');
const scoreEl = document.getElementById('score');
const enemiesLeftEl = document.getElementById('enemiesLeft');
const gameTimeEl = document.getElementById('gameTime');

const openLoginBtn = document.getElementById('open-login-btn');
const openRegisterBtn = document.getElementById('open-register-btn');
const loginForm = document.getElementById('login-form');
const registerForm = document.getElementById('register-form');
const logoutBtn = document.getElementById('logout-btn');
const authMessageEl = document.getElementById('authMessage');

const difficultyFilter = document.getElementById('difficultyFilter');
const mapSelect = document.getElementById('mapSelect');
const mapPreview = document.getElementById('mapPreview');
const mapAuthorEl = document.getElementById('mapAuthor');
const mapDifficultyEl = document.getElementById('mapDifficulty');
const mapEnemiesEl = document.getElementById('mapEnemies');
const playMapBtn = document.getElementById('playMapBtn');
const editMapBtn = document.getElementById('editMapBtn');
const deleteMapBtn = document.getElementById('deleteMapBtn');

const scoreRowsEl = document.getElementById('scoreRows');
const resultDialog = document.getElementById('result-dialog');
const resultMapNameEl = document.getElementById('result-map-name');
const resultSummaryEl = document.getElementById('result-summary');
const submitScoreBtn = document.getElementById('submitScoreBtn');
const resultMessageEl = document.getElementById('result-message');

let currentUser = null;
let mapsList = [];
let currentMap = null;
let lastResult = null;
let editorBound = false;

const DIFFICULTY_LABELS = {
  easy: '簡單',
  medium: '普通',
  hard: '困難'
};

const engine = new GameEngine(battlefield, {
  onHudUpdate({ lives, score, enemiesLeft, timeSeconds }) {
    if (livesEl) livesEl.textContent = String(lives);
    if (scoreEl) scoreEl.textContent = String(score);
    if (enemiesLeftEl) enemiesLeftEl.textContent = String(enemiesLeft);
    if (gameTimeEl) gameTimeEl.textContent = String(timeSeconds);
  },
  onPauseChange(paused) {
    if (paused && resultDialog) {
      resultDialog.hidden = false;
      if (resultMapNameEl) resultMapNameEl.textContent = currentMap?.name || '預設關卡';
      if (resultSummaryEl) resultSummaryEl.textContent = '遊戲已暫停';
      if (submitScoreBtn) submitScoreBtn.hidden = true;
    }
  },
  onGameOver({ win, score, timeSeconds }) {
    lastResult = { win, score, timeSeconds };
    if (resultDialog) {
      resultDialog.hidden = false;
      if (resultMapNameEl) resultMapNameEl.textContent = currentMap?.name || '預設關卡';
      if (resultSummaryEl) {
        resultSummaryEl.textContent = `${win ? '勝利' : '失敗'}｜得分：${score}｜時間：${timeSeconds}s`;
      }
      if (submitScoreBtn) submitScoreBtn.hidden = false;
      if (resultMessageEl) resultMessageEl.textContent = '';
    }
  }
});

function showScreen(name) {
  Object.entries(screens).forEach(([key, el]) => {
    if (el) {
      el.hidden = key !== name;
    }
  });
}

function closeResultDialog() {
  if (resultDialog) {
    resultDialog.hidden = true;
  }
  if (resultMessageEl) {
    resultMessageEl.textContent = '';
  }
}

async function refreshUser() {
  if (typeof getCurrentUser === 'function') {
    try {
      currentUser = await getCurrentUser();
    } catch (_) {
      currentUser = null;
    }
  } else {
    currentUser = null;
  }
  if (typeof setUserDisplay === 'function') {
    setUserDisplay(currentUser?.username || '');
  }
  updateAuthorActions();
}

function updateAuthorActions() {
  const isOwner = Boolean(currentUser && currentMap && currentUser.id === currentMap.creatorId);
  if (editMapBtn) editMapBtn.hidden = !isOwner;
  if (deleteMapBtn) deleteMapBtn.hidden = !isOwner;
}

function renderMapDetail(map) {
  currentMap = map || null;
  if (!currentMap) {
    if (mapPreview && typeof drawGrid === 'function') drawGrid(mapPreview, DEFAULT_MAP);
    if (mapAuthorEl) mapAuthorEl.textContent = '-';
    if (mapDifficultyEl) mapDifficultyEl.textContent = '-';
    if (mapEnemiesEl) mapEnemiesEl.textContent = '-';
    updateAuthorActions();
    return;
  }

  if (mapPreview && typeof drawGrid === 'function') {
    drawGrid(mapPreview, currentMap.grid || DEFAULT_MAP);
  }
  if (mapAuthorEl) mapAuthorEl.textContent = currentMap.authorName || currentMap.creatorName || currentMap.creatorId || '未知';
  if (mapDifficultyEl) mapDifficultyEl.textContent = DIFFICULTY_LABELS[currentMap.difficulty] || currentMap.difficulty || '普通';
  if (mapEnemiesEl) mapEnemiesEl.textContent = String(currentMap.enemyCount ?? 6);
  updateAuthorActions();
}

function populateMapSelect() {
  if (!mapSelect) return;
  const filterVal = difficultyFilter ? difficultyFilter.value : 'all';
  const filtered = filterVal && filterVal !== 'all'
    ? mapsList.filter((m) => m.difficulty === filterVal)
    : mapsList;

  mapSelect.innerHTML = '';
  filtered.forEach((m) => {
    const opt = document.createElement('option');
    opt.value = String(m.id);
    opt.textContent = m.name || `關卡 ${m.id}`;
    mapSelect.appendChild(opt);
  });

  const selectedMap = filtered[0] || null;
  renderMapDetail(selectedMap);
}

async function loadLevels() {
  if (typeof fetchMaps === 'function') {
    try {
      const res = await fetchMaps();
      mapsList = Array.isArray(res) ? res : Array.isArray(res?.maps) ? res.maps : [];
    } catch (_) {
      mapsList = [];
    }
  } else {
    mapsList = [];
  }
  populateMapSelect();
}

async function loadScores() {
  if (!scoreRowsEl) return;
  scoreRowsEl.innerHTML = '';
  if (typeof fetchScores !== 'function') return;
  try {
    const res = await fetchScores();
    const list = Array.isArray(res) ? res : Array.isArray(res?.scores) ? res.scores : [];
    list.forEach((item, idx) => {
      const tr = document.createElement('tr');
      const rankTd = document.createElement('td');
      const userTd = document.createElement('td');
      const mapTd = document.createElement('td');
      const scoreTd = document.createElement('td');
      const timeTd = document.createElement('td');

      rankTd.textContent = String(idx + 1);
      userTd.textContent = item.username || item.playerName || '-';
      mapTd.textContent = item.mapName || item.mapId || '-';
      scoreTd.textContent = String(item.score ?? 0);
      timeTd.textContent = `${item.timeSeconds ?? 0}s`;

      tr.append(rankTd, userTd, mapTd, scoreTd, timeTd);
      scoreRowsEl.appendChild(tr);
    });
  } catch (_) {
    const tr = document.createElement('tr');
    const td = document.createElement('td');
    td.colSpan = 5;
    td.textContent = '無法載入排行榜';
    tr.appendChild(td);
    scoreRowsEl.appendChild(tr);
  }
}

function startGameplay(mapObj) {
  closeResultDialog();
  currentMap = mapObj || mapsList[0] || { id: null, name: '預設關卡', grid: DEFAULT_MAP, enemyCount: 6 };
  if (levelNameEl) levelNameEl.textContent = currentMap.name || '預設關卡';
  showScreen('gameScreen');
  engine.start(currentMap.grid || DEFAULT_MAP, currentMap.enemyCount ?? 6);
}

document.getElementById('startBtn')?.addEventListener('click', async () => {
  if (!mapsList.length) {
    await loadLevels();
  }
  startGameplay(currentMap || mapsList[0]);
});

document.getElementById('levelsBtn')?.addEventListener('click', async () => {
  showScreen('levelsScreen');
  await loadLevels();
});

document.getElementById('editorBtn')?.addEventListener('click', () => {
  showScreen('editorScreen');
  if (!editorBound && typeof bindMapEditor === 'function') {
    bindMapEditor({
      onSaved: async () => {
        await loadLevels();
        showScreen('levelsScreen');
      }
    });
    editorBound = true;
  }
});

document.getElementById('scoresBtn')?.addEventListener('click', async () => {
  showScreen('scoresScreen');
  await loadScores();
});

document.getElementById('helpBtn')?.addEventListener('click', () => {
  showScreen('helpScreen');
});

document.querySelectorAll('[id$="BackBtn"]').forEach((btn) => {
  btn.addEventListener('click', () => {
    engine.stop();
    closeResultDialog();
    showScreen('menuScreen');
  });
});

openLoginBtn?.addEventListener('click', () => {
  if (typeof setAuthView === 'function') setAuthView('login');
  if (authMessageEl) authMessageEl.textContent = '';
  showScreen('view-auth');
});

openRegisterBtn?.addEventListener('click', () => {
  if (typeof setAuthView === 'function') setAuthView('register');
  if (authMessageEl) authMessageEl.textContent = '';
  showScreen('view-auth');
});

loginForm?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const email = document.getElementById('login-email')?.value.trim() || '';
  const password = document.getElementById('login-password')?.value || '';
  if (typeof login !== 'function') return;
  try {
    await login({ email, password });
    await refreshUser();
    if (authMessageEl) authMessageEl.textContent = '登入成功';
    showScreen('menuScreen');
  } catch (err) {
    if (authMessageEl) authMessageEl.textContent = err?.message || '登入失敗';
  }
});

registerForm?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const username = document.getElementById('register-username')?.value.trim() || '';
  const email = document.getElementById('register-email')?.value.trim() || '';
  const password = document.getElementById('register-password')?.value || '';
  if (typeof register !== 'function') return;
  try {
    await register({ username, email, password });
    await refreshUser();
    if (authMessageEl) authMessageEl.textContent = '註冊成功';
    showScreen('menuScreen');
  } catch (err) {
    if (authMessageEl) authMessageEl.textContent = err?.message || '註冊失敗';
  }
});

logoutBtn?.addEventListener('click', async () => {
  if (typeof logout === 'function') {
    try {
      await logout();
    } catch (_) {}
  }
  currentUser = null;
  if (typeof setUserDisplay === 'function') {
    setUserDisplay('');
  }
  updateAuthorActions();
  showScreen('menuScreen');
});

difficultyFilter?.addEventListener('change', () => {
  populateMapSelect();
});

mapSelect?.addEventListener('change', () => {
  const found = mapsList.find((m) => String(m.id) === String(mapSelect.value));
  renderMapDetail(found || null);
});

playMapBtn?.addEventListener('click', () => {
  if (currentMap) {
    startGameplay(currentMap);
  }
});

editMapBtn?.addEventListener('click', () => {
  if (!currentMap) return;
  showScreen('editorScreen');
  if (!editorBound && typeof bindMapEditor === 'function') {
    bindMapEditor({
      map: currentMap,
      onSaved: async () => {
        await loadLevels();
        showScreen('levelsScreen');
      }
    });
    editorBound = true;
  }
});

deleteMapBtn?.addEventListener('click', async () => {
  if (!currentMap?.id || typeof deleteMap !== 'function') return;
  try {
    await deleteMap(currentMap.id);
    await loadLevels();
  } catch (_) {}
});

submitScoreBtn?.addEventListener('click', async () => {
  if (!currentUser) {
    if (resultMessageEl) resultMessageEl.textContent = '請先登入後再登錄成績';
    return;
  }
  if (!currentMap?.id || !lastResult || typeof submitScore !== 'function') {
    if (resultMessageEl) resultMessageEl.textContent = '缺少關卡或結算資料';
    return;
  }
  try {
    await submitScore({
      mapId: currentMap.id,
      score: lastResult.score,
      timeSeconds: lastResult.timeSeconds
    });
    if (resultMessageEl) resultMessageEl.textContent = '成績已送出';
    if (submitScoreBtn) submitScoreBtn.hidden = true;
  } catch (err) {
    if (resultMessageEl) resultMessageEl.textContent = err?.message || '送出成績失敗';
  }
});

window.addEventListener('keydown', (e) => {
  const isGameActive = screens.gameScreen && !screens.gameScreen.hidden && engine.running;
  if (!isGameActive) return;

  const intercepted = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'KeyW', 'KeyA', 'KeyS', 'KeyD'];
  if (intercepted.includes(e.code)) {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
      e.preventDefault();
    }
    engine.setKey(e.code, true);
  } else if (e.code === 'Escape') {
    e.preventDefault();
    engine.togglePause();
  }
});

window.addEventListener('keyup', (e) => {
  engine.setKey(e.code, false);
});

(async function init() {
  showScreen('menuScreen');
  await refreshUser();
  await loadLevels();
})();
