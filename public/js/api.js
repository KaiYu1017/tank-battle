export async function fetchMaps(difficulty = '') {
  const url = difficulty ? `/api/maps?difficulty=${difficulty}` : '/api/maps';
  const res = await fetch(url);
  if (!res.ok) throw new Error('讀取關卡失敗');
  return res.json();
}

export async function createMap(mapData) {
  const res = await fetch('/api/maps', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(mapData)
  });
  if (!res.ok) throw new Error('建立關卡失敗');
  return res.json();
}

export async function deleteMap(id) {
  const res = await fetch(`/api/maps/${id}`, {
    method: 'DELETE'
  });
  if (!res.ok) throw new Error('刪除關卡失敗');
  return res.json();
}

export async function fetchScores() {
  const res = await fetch('/api/scores');
  if (!res.ok) throw new Error('讀取排行榜失敗');
  return res.json();
}

export async function submitScore(scoreData) {
  const res = await fetch('/api/scores', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(scoreData)
  });
  if (!res.ok) throw new Error('送出分數失敗');
  return res.json();
}