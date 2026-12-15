const TOKEN_KEY = 'tank_token';
const USER_KEY = 'tank_user';

// 取得帶入 JWT Token 的請求標頭
function getAuthHeaders() {
  const token = localStorage.getItem(TOKEN_KEY);
  const headers = { 'Content-Type': 'application/json' };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  return headers;
}

// 統一處理錯誤回應
async function handleResponse(res, defaultMsg) {
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || defaultMsg);
  }
  return data;
}

// --- 身份驗證相關 ---
export async function register(username, email, password) {
  const res = await fetch('/api/auth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, email, password })
  });
  return handleResponse(res, '註冊失敗');
}

export async function login(email, password) {
  const res = await fetch('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password })
  });
  const data = await handleResponse(res, '登入失敗');
  localStorage.setItem(TOKEN_KEY, data.token);
  localStorage.setItem(USER_KEY, JSON.stringify(data.user));
  return data.user;
}

export function logout() {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
}

export function getCurrentUser() {
  const raw = localStorage.getItem(USER_KEY);
  return raw ? JSON.parse(raw) : null;
}

// --- 關卡 CRUD 相關 ---
export async function fetchMaps(difficulty = '') {
  const url = difficulty ? `/api/maps?difficulty=${difficulty}` : '/api/maps';
  const res = await fetch(url);
  return handleResponse(res, '讀取關卡失敗');
}

export async function createMap(mapData) {
  const res = await fetch('/api/maps', {
    method: 'POST',
    headers: getAuthHeaders(),
    body: JSON.stringify(mapData)
  });
  return handleResponse(res, '建立關卡失敗');
}

export async function updateMap(id, mapData) {
  const res = await fetch(`/api/maps/${id}`, {
    method: 'PUT',
    headers: getAuthHeaders(),
    body: JSON.stringify(mapData)
  });
  return handleResponse(res, '更新關卡失敗');
}

export async function deleteMap(id) {
  const res = await fetch(`/api/maps/${id}`, {
    method: 'DELETE',
    headers: getAuthHeaders()
  });
  return handleResponse(res, '刪除關卡失敗');
}

// --- 排行榜相關 ---
export async function fetchScores() {
  const res = await fetch('/api/scores');
  return handleResponse(res, '讀取排行榜失敗');
}

export async function submitScore(scoreData) {
  const res = await fetch('/api/scores', {
    method: 'POST',
    headers: getAuthHeaders(),
    body: JSON.stringify(scoreData)
  });
  return handleResponse(res, '送出分數失敗');
}