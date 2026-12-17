import { createMap, updateMap } from './api.js';

const preview = document.body.hasAttribute('data-preview');
const byId = id => document.getElementById(id);
const terrain = { 0: '空地', 1: '磚牆', 2: '鋼牆', 3: '水池', 4: '草叢', 9: '基地' };
const size = 13;
const emptyGrid = () => Array.from({ length: size }, () => Array(size).fill(0));

// 地圖使用 grid[列][欄]，畫面上的格子依序由左至右排列。
export function drawGrid(container, grid) {
  const cells = document.createDocumentFragment();
  grid.flat().forEach((value, index) => {
    const cell = document.createElement('span');
    cell.className = 'tile';
    cell.dataset.tile = value;
    cell.dataset.index = index;
    cells.append(cell);
  });
  container.replaceChildren(cells);
}

const board = byId('editorGrid');
const status = byId('editorStatus');
let grid = emptyGrid();
let editingId = null;
let saving = false;
let editorVersion = 0;
const draftKey = 'tank-battle-preview-draft';
let brush = 1;
let stroke = null;
const undo = [];
const redo = [];

function refreshEditor() {
  drawGrid(board, grid);
  byId('undoBtn').disabled = !undo.length;
  byId('redoBtn').disabled = !redo.length;
}

function remember(previous) {
  undo.push(previous);
  if (undo.length > 100) undo.shift();
  redo.length = 0;
  refreshEditor();
}

function restore(from, to) {
  if (!from.length) return;
  to.push(grid);
  grid = from.pop();
  refreshEditor();
}

byId('undoBtn').onclick = () => restore(undo, redo);
byId('redoBtn').onclick = () => restore(redo, undo);
byId('clearBtn').onclick = () => {
  const previous = grid;
  grid = emptyGrid();
  remember(previous);
};

for (const [number, label] of Object.entries(terrain)) {
  const tool = document.createElement('button');
  tool.type = 'button';
  tool.innerHTML = `<span class="tile" data-tile="${number}"></span>${label}`;
  tool.setAttribute('aria-pressed', Number(number) === brush);
  tool.onclick = () => {
    brush = Number(number);
    for (const button of byId('palette').children) {
      button.setAttribute('aria-pressed', button === tool);
    }
  };
  byId('palette').append(tool);
}

// 一次拖曳只記錄一筆復原資料，觸控離開格子時也能結束。
function paint(event) {
  if (stroke?.pointer !== event.pointerId) return;
  const cell = document.elementFromPoint(event.clientX, event.clientY);
  if (cell?.parentElement !== board) return;
  const index = Number(cell.dataset.index);
  const row = grid[Math.floor(index / size)];
  if (row[index % size] === brush) return;
  row[index % size] = brush;
  cell.dataset.tile = brush;
  stroke.changed = true;
}

board.onpointerdown = event => {
  if (stroke || event.button !== 0) return;
  board.setPointerCapture(event.pointerId);
  stroke = { pointer: event.pointerId, previous: structuredClone(grid) };
  paint(event);
};
board.onpointermove = paint;
board.onlostpointercapture = () => {
  if (stroke?.changed) remember(stroke.previous);
  stroke = null;
};
refreshEditor();

export function getMapData() {
  return {
    name: byId('editorName').value.trim(),
    difficulty: byId('editorDifficulty').value,
    enemyCount: byId('enemyCount').valueAsNumber,
    grid: structuredClone(grid)
  };
}

function isGridValid(data) {
  return Array.isArray(data) && data.length === size &&
    Array.from(data).every(row => Array.isArray(row) && row.length === size &&
      Array.from(row).every(value => Number.isInteger(value) && Object.hasOwn(terrain, value)));
}

function message(text, state = '') {
  status.dataset.state = state;
  status.textContent = text;
}

function setMode(id) {
  editingId = id;
  byId('editor-title').textContent = id === null ? '新增關卡' : '修改關卡';
  byId('saveBtn').textContent = id === null ? '儲存' : '儲存修改';
}

// 沒有 ID 的地圖當成新關卡範本，避免沿用前一張的 ID。
export function loadMap(map) {
  if (!isGridValid(map?.grid)) throw new Error('地圖必須為 13 × 13，且使用有效地形');
  editorVersion++;
  stroke = null;
  setMode(null);
  byId('editorName').value = map.name ?? '';
  // 舊版草稿用 normal，新版資料庫的普通難度為 medium。
  byId('editorDifficulty').value = !map.difficulty || map.difficulty === 'normal' ? 'medium' : map.difficulty;
  byId('enemyCount').value = map.enemyCount ?? 6;
  grid = structuredClone(map.grid);
  undo.length = redo.length = 0;
  refreshEditor();
  message(preview ? '展示模式 · 僅存一份本機草稿' : '拖曳繪製，選空地可擦除');
}

export function loadMapForEdit(mapData) {
  const id = mapData?._id ?? mapData?.id;
  if (id == null || !String(id).trim()) throw new Error('修改關卡需要關卡 ID');
  loadMap(mapData);
  setMode(id);
}

// 選中的關卡及切頁方式由呼叫端提供，避免另存一份關卡狀態。
export function bindMapEditor(getSelectedMap, showEditor) {
  byId('editMapBtn').onclick = () => {
    const map = getSelectedMap();
    if (!map) return;
    loadMapForEdit(map);
    showEditor();
  };
}

export function resetEditor() {
  loadMap({ grid: emptyGrid() });
}
byId('new-map-btn').onclick = resetEditor;

function saveError(error) {
  const code = Number(error?.status ?? error?.statusCode ?? error?.response?.status);
  const detail = error?.message ?? '';
  if (code === 403 || /權限|禁止|forbidden/i.test(detail)) return '權限不足，無法儲存此關卡';
  if (/過期|失效|expired/i.test(detail)) return '登入已過期，請重新登入';
  if (code === 401 || /登入|unauthorized/i.test(detail)) return '請先登入或重新登入後再儲存';
  return preview ? '本機草稿儲存失敗，請檢查瀏覽器權限' : '儲存失敗，請稍後再試';
}

byId('editor-form').onsubmit = async event => {
  event.preventDefault();
  if (saving) return;
  const data = getMapData();
  if (!data.name) return message('請填寫關卡名稱', 'error');
  if (data.name.length > 20) return message('關卡名稱最多 20 個字元', 'error');
  if (!data.difficulty) return message('請選擇難度', 'error');
  if (!Number.isSafeInteger(data.enemyCount) || data.enemyCount < 3 || data.enemyCount > 20) {
    return message('敵人數量必須是 3 到 20 的整數', 'error');
  }
  if (!isGridValid(data.grid)) return message('地圖必須為有效的 13 × 13 格式', 'error');

  const id = editingId;
  const version = editorVersion;
  saving = true;
  byId('saveBtn').disabled = true;
  message('儲存中…');
  try {
    if (preview) {
      localStorage.setItem(draftKey, JSON.stringify(data));
      message('已儲存本機草稿，未上傳', 'success');
      return;
    }
    const saved = id === null ? await createMap(data) : await updateMap(id, data);
    // 等待回應期間可能已開啟別張地圖。
    if (version !== editorVersion) return;
    const savedId = saved?._id ?? saved?.id;
    if (id === null && savedId != null) setMode(savedId);
    message(id === null ? '關卡新增成功' : '關卡修改成功', 'success');
  } catch (error) {
    if (version === editorVersion) message(saveError(error), 'error');
  } finally {
    saving = false;
    byId('saveBtn').disabled = false;
  }
};

// 只切換表單與會員顯示狀態，身分驗證及頁面切換由 main.js 處理。
export function setAuthView(mode) {
  for (const tab of ['login', 'register']) {
    byId(tab + '-form').hidden = tab !== mode;
    byId(tab + '-tab').setAttribute('aria-pressed', tab === mode);
  }
  byId('auth-error').textContent = '';
  byId('auth-success').textContent = '';
}

export function setUserDisplay(username = '') {
  byId('auth-guest').hidden = Boolean(username);
  byId('auth-member').hidden = !username;
  byId('current-username').textContent = username;
}
for (const tab of ['login', 'register']) {
  byId(tab + '-tab').onclick = () => setAuthView(tab);
  // 未串接時也不讓瀏覽器提交帳密到預設網址。
  byId(tab + '-form').addEventListener('submit', event => event.preventDefault());
}

// 主選單的遠景裝飾，固定位置避免重整後改變構圖。
function decorateMenu() {
  let trees = '';
  for (let i = 0; i < 100; i++) {
    const x = i * 4;
    const y = 69 - Math.abs(x - 200) / 9 + (i * 13 % 9);
    const height = 5 + i * 31 % 14;
    trees += `<path transform="translate(${x} ${y}) scale(1 ${height / 14})" d="M0 0h1v3h1v3h1v3h1v3h1v2H-4v-2h1V9h1V6h1V3h1z"/>`;
    trees += `<rect x="${x}" y="${y + height - 1}" width="5" height="34"/>`;
  }
  byId('forest').innerHTML = `<g fill="#262d23">${trees}</g>`;
  for (let i = 0; i < 56; i++) {
    const dot = document.createElement('i');
    const width = 2 + i % 3;
    dot.style.cssText = `left:${i * 37 % 100}%;top:${7 + i * 53 % 82}%;width:${width}px;height:${width}px;animation-delay:-${i * .7}s`;
    byId('sparks').append(dot);
  }
}
decorateMenu();

let audio;
const sound = byId('soundBtn');
sound.onclick = () => sound.setAttribute('aria-pressed', sound.getAttribute('aria-pressed') !== 'true');
document.addEventListener('click', event => {
  if (!event.target.closest('button') || sound.getAttribute('aria-pressed') === 'false' || !window.AudioContext) return;
  audio ??= new AudioContext();
  const tone = audio.createOscillator();
  const volume = audio.createGain();
  tone.type = 'square';
  tone.frequency.value = 550;
  volume.gain.value = .035;
  tone.connect(volume).connect(audio.destination);
  tone.start();
  tone.stop(audio.currentTime + .06);
});
byId('fullscreenBtn').hidden = !document.fullscreenEnabled;
byId('fullscreenBtn').onclick = async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch {
    byId('fullscreenBtn').hidden = true;
  }
};

// 以下為獨立展示用資料及切換事件。移除 body 的 data-preview 即可交由 main.js 接管。
if (preview) setupPreview();

function setupPreview() {
  const classic = [
    '0000000000000','0101010101010','0101020201010','0101000001010',
    '0000010100000','4402000002044','3300012100033','0001000001000',
    '0101010101010','0100000000010','0000000000000','0000011100000',
    '0000019100000'
  ].map(row => Array.from(row, Number));
  const maps = [
    { id:'map-01', name:'經典第一關', author:'System', difficulty:'easy', enemyCount:6, grid:classic },
    { id:'demo-2', name:'渡河行動', author:'Demo', difficulty:'medium', enemyCount:9,
      grid:classic.map((row, i) => i === 6 ? [3,3,0,3,3,3,0,3,3,3,0,3,3] : row) },
    { id:'demo-3', name:'鋼鐵要塞', author:'Demo', difficulty:'hard', enemyCount:12,
      grid:classic.map((row, i) => row.map(n => i < 10 && n === 1 ? 2 : n)) }
  ];
  const levels = { easy:'簡單', medium:'普通', hard:'困難' };
  let current = maps[0];
  const filter = byId('difficultyFilter');
  const select = byId('mapSelect');
  function previewMap() {
    current = maps.find(map => map.id === select.value);
    drawGrid(byId('mapPreview'), current.grid);
    byId('mapAuthor').textContent = current.author;
    byId('mapDifficulty').textContent = levels[current.difficulty];
    byId('mapEnemies').textContent = current.enemyCount;
  }
  filter.onchange = () => {
    const list = maps.filter(map => !filter.value || filter.value === map.difficulty);
    select.replaceChildren(...list.map(map => new Option(map.name, map.id)));
    previewMap();
  };
  select.onchange = previewMap;
  filter.onchange();

  message('展示模式 · 僅存一份本機草稿');
  bindMapEditor(() => maps.find(map => map.id === select.value), () => show('editor'));
  byId('edit-preview-btn').onclick = () => byId('editMapBtn').click();
  byId('loadBtn').onclick = () => {
    try {
      const draft = localStorage.getItem(draftKey);
      if (draft) loadMapForEdit({ ...JSON.parse(draft), _id: 'local-draft' });
      else loadMapForEdit(maps[0]);
      message(draft ? '已載入本機草稿' : '尚無草稿，已載入經典第一關');
    } catch {
      message('無法讀取本機草稿', 'error');
    }
  };

  for (const tab of ['login', 'register']) {
    byId('open-' + tab + '-btn').onclick = () => {
      setAuthView(tab);
      show('auth');
    };
    byId(tab + '-form').onsubmit = event => {
      event.preventDefault();
      const form = event.currentTarget;
      const username = tab === 'register'
        ? form.elements.username.value.trim()
        : form.elements.email.value.split('@')[0];
      setAuthView(tab);
      if (!username) {
        byId('auth-error').textContent = '帳號不可空白';
        return;
      }
      form.reset();
      setUserDisplay(username);
      byId('auth-success').textContent = '已切換為會員預覽，未送出帳密。';
    };
  }
  byId('logout-btn').onclick = () => {
    setUserDisplay();
    setAuthView('login');
  };

  const examples = [
    ['ACE','鋼鐵要塞',12800,'03:12'],['凱文','渡河行動',9600,'02:45'],
    ['MIA','經典第一關',8050,'01:53'],['小林','渡河行動',7400,'03:10'],
    ['NOVA','經典第一關',6200,'02:28']
  ];
  examples.forEach((entry, index) => {
    const row = byId('scoreRows').insertRow();
    for (const value of [index + 1, ...entry, '2026-06-12']) row.insertCell().textContent = value;
  });

  function show(screen) {
    document.querySelector('dialog[open]')?.close();
    for (const section of document.querySelectorAll('main > section')) {
      section.hidden = section.id !== (screen === 'auth' ? 'view-auth' : screen + 'Screen');
    }
    window.scrollTo(0, 0);
  }
  for (const page of ['levels','editor','scores','help']) {
    byId(page + 'Btn').onclick = () => show(page);
  }
  document.querySelectorAll('[id$="BackBtn"]').forEach(button => {
    button.onclick = () => show('menu');
  });

  function start(map) {
    current = map;
    const field = byId('battlefield');
    drawGrid(field, map.grid);
    for (const index of [0, 6, 12, 160]) {
      const cell = field.children[index];
      if (index !== 160) cell.classList.add('enemy');
      cell.innerHTML = '<svg viewBox="0 0 16 16"><path d="M7 0h2v6h2v8H5V6h2zM1 4h3v11H1zm11 0h3v11h-3z"/></svg>';
    }
    byId('levelName').textContent = map.name;
    byId('enemiesLeft').textContent = map.enemyCount;
    show('game');
  }
  byId('startBtn').onclick = () => start(maps[0]);
  byId('playMapBtn').onclick = () => { previewMap(); start(current); };
  byId('retryBtn').onclick = () => start(current);
  const pause = byId('pauseDialog');
  const result = byId('result-dialog');
  byId('pauseBtn').onclick = () => pause.showModal();
  byId('resumeBtn').onclick = () => pause.close();
  function finish(win) {
    pause.close();
    result.classList.toggle('loss', !win);
    byId('resultTitle').textContent = win ? '戰鬥勝利' : '戰鬥失敗';
    byId('resultScore').textContent = win ? '006000' : '002000';
    byId('resultTime').textContent = '01:24';
    byId('result-map-name').textContent = current.name;
    result.showModal();
  }
  byId('winDemo').onclick = () => finish(true);
  byId('loseDemo').onclick = () => finish(false);
  byId('submit-score-btn').onclick = () => show('scores');
  result.oncancel = event => { event.preventDefault(); result.close(); pause.showModal(); };

  const choices = [...document.querySelectorAll('nav button')];
  document.addEventListener('keydown', event => {
    if (document.querySelector('dialog[open]')) return;
    if (event.key === 'Escape') {
      if (byId('gameScreen').hidden) show('menu');
      else pause.showModal();
    }
    if (byId('menuScreen').hidden) return;
    const index = choices.indexOf(document.activeElement);
    if (['ArrowUp','ArrowDown'].includes(event.key)) {
      event.preventDefault();
      const step = event.key === 'ArrowUp' ? -1 : 1;
      choices[(Math.max(index, 0) + step + choices.length) % choices.length].focus();
    }
    if (event.key === 'Enter' && document.activeElement === document.body) choices[0].click();
  });
}
