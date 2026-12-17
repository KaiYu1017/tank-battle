import { GameEngine, DEFAULT_MAP } from './game.js';
import { register, login, logout, getCurrentUser, fetchMaps, deleteMap, fetchScores, submitScore } from './api.js';
import { drawGrid, bindMapEditor, setAuthView, setUserDisplay, resetEditor } from './editor.js';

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
const pauseBtn = document.getElementById('pauseBtn');

const openLoginBtn = document.getElementById('open-login-btn');
const openRegisterBtn = document.getElementById('open-register-btn');
const loginForm = document.getElementById('login-form');
const registerForm = document.getElementById('register-form');
const logoutBtn = document.getElementById('logout-btn');
const authErrorEl = document.getElementById('auth-error');
const authSuccessEl = document.getElementById('auth-success');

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

const pauseDialog = document.getElementById('pauseDialog');
const resumeBtn = document.getElementById('resumeBtn');

const resultDialog = document.getElementById('result-dialog');
const resultDialogContent = document.getElementById('resultDialog');
const resultTitleEl = document.getElementById('resultTitle');
const resultMapNameEl = document.getElementById('result-map-name');
const resultScoreEl = document.getElementById('resultScore');
const resultTimeEl = document.getElementById('resultTime');
const submitScoreBtn = document.getElementById('submit-score-btn');
const recordBtnEl = document.getElementById('recordBtn');
const retryBtn = document.getElementById('retryBtn');

let resultMessageEl = document.getElementById('result-message');
if (!resultMessageEl && resultDialogContent && submitScoreBtn) {
  resultMessageEl = document.createElement('p');
  resultMessageEl.id = 'result-message';
  resultMessageEl.setAttribute('role', 'status');
  resultMessageEl.style.margin = '0';
  resultMessageEl.style.textAlign = 'center';
  resultMessageEl.style.fontSize = '0.9rem';
  submitScoreBtn.insertAdjacentElement('afterend', resultMessageEl);
}

let currentUser = null;
let mapsList = [];
let currentMap = null;
let lastResult = null;

const DIFFICULTY_LABELS = {
  easy: '簡單',
  normal: '普通',
  medium: '普通',
  hard: '困難'
};

function formatScore(score) {
  const val = Math.max(0, Math.floor(Number(score) || 0));
  return String(val).padStart(6, '0');
}

function formatTime(totalSeconds) {
  const sec = Math.max(0, Math.floor(Number(totalSeconds) || 0));
  const mins = Math.floor(sec / 60);
  const rem = sec % 60;
  return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

function openDialog(dialog) {
  if (!dialog) return;
  if (typeof dialog.showModal === 'function') {
    if (!dialog.open) {
      dialog.showModal();
    }
  } else {
    dialog.hidden = false;
  }
}

function closeDialog(dialog) {
  if (!dialog) return;
  if (typeof dialog.close === 'function') {
    if (dialog.open) {
      dialog.close();
    }
  } else {
    dialog.hidden = true;
  }
}

function closeAllDialogs() {
  closeDialog(pauseDialog);
  closeDialog(resultDialog);
  if (resultMessageEl) {
    resultMessageEl.textContent = '';
  }
}

function clearAuthMessages() {
  if (authErrorEl) authErrorEl.textContent = '';
  if (authSuccessEl) authSuccessEl.textContent = '';
}

const engine = new GameEngine(battlefield, {
  onHudUpdate({ lives, score, enemiesLeft, timeSeconds }) {
    if (livesEl) livesEl.textContent = String(lives);
    if (scoreEl) scoreEl.textContent = formatScore(score);
    if (enemiesLeftEl) enemiesLeftEl.textContent = String(enemiesLeft);
    if (gameTimeEl) gameTimeEl.textContent = formatTime(timeSeconds);
  },
  onPauseChange(paused) {
    if (paused) {
      engine.pressedKeys?.clear();
      openDialog(pauseDialog);
    } else {
      closeDialog(pauseDialog);
    }
  },
  onGameOver({ win, score, timeSeconds }) {
    lastResult = { win, score, timeSeconds };
    if (resultTitleEl) {
      resultTitleEl.textContent = win ? '戰鬥勝利' : '戰鬥失敗';
    }
    if (resultMapNameEl) {
      resultMapNameEl.textContent = currentMap?.name || '預設關卡';
    }
    if (resultScoreEl) {
      resultScoreEl.textContent = formatScore(score);
    }
    if (resultTimeEl) {
      resultTimeEl.textContent = formatTime(timeSeconds);
    }
    if (submitScoreBtn) {
      submitScoreBtn.hidden = false;
      submitScoreBtn.disabled = false;
    }
    if (recordBtnEl) {
      recordBtnEl.textContent = '登錄成績';
    }
    if (resultMessageEl) {
      resultMessageEl.textContent = '';
    }
    closeDialog(pauseDialog);
    openDialog(resultDialog);
  }
});

function showScreen(name) {
  Object.entries(screens).forEach(([key, el]) => {
    if (el) {
      el.hidden = key !== name;
    }
  });
}

async function refreshUser() {
  try {
    currentUser = await getCurrentUser();
  } catch (_) {
    currentUser = null;
  }
  setUserDisplay(currentUser?.username || '');
  updateAuthorActions();
}

function updateAuthorActions() {
  const isOwner = Boolean(
    currentUser &&
    currentMap &&
    !currentMap.isSystem &&
    currentMap.creatorId &&
    currentUser.id === currentMap.creatorId
  );
  if (editMapBtn) editMapBtn.hidden = !isOwner;
  if (deleteMapBtn) deleteMapBtn.hidden = !isOwner;
}

function renderMapDetail(map) {
  currentMap = map || null;
  if (!currentMap) {
    if (mapPreview) drawGrid(mapPreview, DEFAULT_MAP);
    if (mapAuthorEl) mapAuthorEl.textContent = '-';
    if (mapDifficultyEl) mapDifficultyEl.textContent = '-';
    if (mapEnemiesEl) mapEnemiesEl.textContent = '-';
    updateAuthorActions();
    return;
  }

  if (mapPreview) {
    drawGrid(mapPreview, currentMap.grid || DEFAULT_MAP);
  }
  if (mapAuthorEl) {
    mapAuthorEl.textContent = currentMap.author || currentMap.authorName || currentMap.creatorName || '未知';
  }
  if (mapDifficultyEl) {
    mapDifficultyEl.textContent = DIFFICULTY_LABELS[currentMap.difficulty] || currentMap.difficulty || '普通';
  }
  if (mapEnemiesEl) {
    mapEnemiesEl.textContent = String(currentMap.enemyCount ?? 6);
  }
  updateAuthorActions();
}

function populateMapSelect() {
  if (!mapSelect) return;
  const filterVal = difficultyFilter ? difficultyFilter.value : '';
  const filtered = filterVal && filterVal !== 'all'
    ? mapsList.filter((m) => {
        if (filterVal === 'medium') {
          return m.difficulty === 'medium' || m.difficulty === 'normal';
        }
        return m.difficulty === filterVal;
      })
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
  try {
    const res = await fetchMaps();
    mapsList = Array.isArray(res) ? res : Array.isArray(res?.maps) ? res.maps : [];
  } catch (_) {
    mapsList = [];
  }
  populateMapSelect();
}

async function loadScores() {
  if (!scoreRowsEl) return;
  scoreRowsEl.innerHTML = '';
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
      const dateTd = document.createElement('td');

      rankTd.textContent = String(idx + 1);
      userTd.textContent = item.playerName || item.username || '-';
      mapTd.textContent = item.mapName || item.mapId || '-';
      scoreTd.textContent = String(item.score ?? 0);
      timeTd.textContent = formatTime(item.timeSeconds ?? 0);
      dateTd.textContent = item.createdAt ? String(item.createdAt).slice(0, 10) : '-';

      tr.append(rankTd, userTd, mapTd, scoreTd, timeTd, dateTd);
      scoreRowsEl.appendChild(tr);
    });
  } catch (_) {
    const tr = document.createElement('tr');
    const td = document.createElement('td');
    td.colSpan = 6;
    td.textContent = '無法載入排行榜';
    tr.appendChild(td);
    scoreRowsEl.appendChild(tr);
  }
}

function startGameplay(mapObj) {
  closeAllDialogs();
  lastResult = null;
  currentMap = mapObj || mapsList[0] || { id: null, name: '預設關卡', difficulty: 'easy', grid: DEFAULT_MAP, enemyCount: 6 };
  if (levelNameEl) levelNameEl.textContent = currentMap.name || '預設關卡';
  showScreen('gameScreen');
  engine.start(currentMap.grid || DEFAULT_MAP, currentMap.enemyCount ?? 6, currentMap.difficulty || 'normal');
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
  if (typeof resetEditor === 'function') {
    resetEditor();
  }
  showScreen('editorScreen');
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
    closeAllDialogs();
    showScreen('menuScreen');
  });
});

pauseBtn?.addEventListener('click', () => {
  pauseBtn.blur();
  engine.togglePause();
});

resumeBtn?.addEventListener('click', () => {
  if (engine.running && engine.paused) {
    engine.togglePause();
  } else {
    closeDialog(pauseDialog);
  }
});

pauseDialog?.addEventListener('cancel', (e) => {
  e.preventDefault();
  if (engine.running && engine.paused) {
    engine.togglePause();
  } else {
    closeDialog(pauseDialog);
  }
});

retryBtn?.addEventListener('click', () => {
  startGameplay(currentMap);
});

openLoginBtn?.addEventListener('click', () => {
  setAuthView('login');
  clearAuthMessages();
  showScreen('view-auth');
});

openRegisterBtn?.addEventListener('click', () => {
  setAuthView('register');
  clearAuthMessages();
  showScreen('view-auth');
});

loginForm?.addEventListener('submit', async (e) => {
  e.preventDefault();
  clearAuthMessages();
  const email = document.getElementById('login-email')?.value.trim() || '';
  const password = document.getElementById('login-password')?.value || '';
  try {
    await login(email, password);
    await refreshUser();
    if (authSuccessEl) authSuccessEl.textContent = '登入成功';
    showScreen('menuScreen');
  } catch (err) {
    if (authErrorEl) authErrorEl.textContent = err?.message || '登入失敗';
  }
});

registerForm?.addEventListener('submit', async (e) => {
  e.preventDefault();
  clearAuthMessages();
  const username = document.getElementById('register-username')?.value.trim() || '';
  const email = document.getElementById('register-email')?.value.trim() || '';
  const password = document.getElementById('register-password')?.value || '';
  try {
    await register(username, email, password);
    await login(email, password);
    await refreshUser();
    if (authSuccessEl) authSuccessEl.textContent = '註冊成功';
    showScreen('menuScreen');
  } catch (err) {
    if (authErrorEl) authErrorEl.textContent = err?.message || '註冊失敗';
  }
});

logoutBtn?.addEventListener('click', async () => {
  try {
    await logout();
  } catch (_) {}
  currentUser = null;
  setUserDisplay('');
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

deleteMapBtn?.addEventListener('click', async () => {
  if (!currentMap?.id) return;
  if (!window.confirm(`確定要刪除關卡「${currentMap.name}」嗎？`)) return;
  try {
    await deleteMap(currentMap.id);
    await loadLevels();
  } catch (err) {
    window.alert(err?.message || '刪除關卡失敗');
  }
});

submitScoreBtn?.addEventListener('click', async () => {
  if (!currentUser) {
    if (resultMessageEl) resultMessageEl.textContent = '請先登入後再登錄成績';
    return;
  }
  if (!currentMap?.id) {
    if (resultMessageEl) resultMessageEl.textContent = '目前為預設關卡，請選擇關卡後再登錄成績';
    return;
  }
  if (!lastResult) {
    if (resultMessageEl) resultMessageEl.textContent = '缺少結算資料';
    return;
  }

  submitScoreBtn.disabled = true;
  if (resultMessageEl) resultMessageEl.textContent = '送出中...';
  try {
    await submitScore({
      mapId: currentMap.id,
      score: lastResult.score,
      timeSeconds: lastResult.timeSeconds
    });
    if (recordBtnEl) recordBtnEl.textContent = '已登錄成績';
    if (resultMessageEl) resultMessageEl.textContent = '成績已登錄至排行榜';
  } catch (err) {
    submitScoreBtn.disabled = false;
    if (resultMessageEl) resultMessageEl.textContent = err?.message || '送出成績失敗';
  }
});

window.addEventListener('keydown', (e) => {
  const isGameScreenOpen = screens.gameScreen && !screens.gameScreen.hidden;
  if (!isGameScreenOpen || !engine.running) return;

  if (e.code === 'Escape') {
    e.preventDefault();
    engine.togglePause();
    return;
  }

  if (engine.paused) return;

  const intercepted = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'KeyW', 'KeyA', 'KeyS', 'KeyD'];
  if (intercepted.includes(e.code)) {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
      e.preventDefault();
    }
    engine.setKey(e.code, true);
  }
});

window.addEventListener('keyup', (e) => {
  engine.setKey(e.code, false);
});

(async function init() {
  bindMapEditor(() => currentMap, () => showScreen('editorScreen'));
  showScreen('menuScreen');
  await refreshUser();
  await loadLevels();
})();