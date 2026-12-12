import express from 'express';
import fs from 'node:fs/promises';
import path from 'node:path';

const app = express();
const port = 3000;

// 取得資料夾與 JSON 檔案的絕對路徑
const publicDir = path.join(import.meta.dirname, 'public');
const mapsFile = path.join(import.meta.dirname, 'data', 'maps.json');
const scoresFile = path.join(import.meta.dirname, 'data', 'scores.json');

// 讓 Express 看得懂前端傳來的 JSON，並自動開放 public 資料夾給瀏覽器讀取
app.use(express.json());
app.use(express.static(publicDir));

// 1. 取得所有關卡（支援 ?difficulty=easy 篩選）
app.get('/api/maps', async (req, res) => {
  const raw = await fs.readFile(mapsFile, 'utf-8');
  let maps = JSON.parse(raw);

  if (req.query.difficulty) {
    maps = maps.filter((m) => m.difficulty === req.query.difficulty);
  }
  res.json(maps);
});

// 2. 新增自訂關卡
app.post('/api/maps', async (req, res) => {
  const { name, author, difficulty, enemyCount, grid } = req.body;

  if (!name || !author || !Array.isArray(grid) || grid.length !== 13) {
    return res.status(400).json({ error: '缺少必填欄位或地圖不是 13x13 格式' });
  }

  const raw = await fs.readFile(mapsFile, 'utf-8');
  const maps = JSON.parse(raw);

  const newMap = {
    id: `map-${Date.now()}`,
    name,
    author,
    difficulty: difficulty || 'normal',
    enemyCount: Number(enemyCount) || 6,
    grid
  };

  maps.push(newMap);
  await fs.writeFile(mapsFile, JSON.stringify(maps, null, 2));
  res.status(201).json(newMap);
});

// 3. 刪除指定關卡（保護內建的第一關不被刪除）
app.delete('/api/maps/:id', async (req, res) => {
  if (req.params.id === 'map-01') {
    return res.status(400).json({ error: '系統預設關卡不可刪除' });
  }

  const raw = await fs.readFile(mapsFile, 'utf-8');
  const maps = JSON.parse(raw);
  const filtered = maps.filter((m) => m.id !== req.params.id);

  if (filtered.length === maps.length) {
    return res.status(404).json({ error: '找不到該關卡' });
  }

  await fs.writeFile(mapsFile, JSON.stringify(filtered, null, 2));
  res.json({ message: '關卡已刪除', id: req.params.id });
});

// 4. 取得排行榜（依分數由高到低排序）
app.get('/api/scores', async (req, res) => {
  const raw = await fs.readFile(scoresFile, 'utf-8');
  const scores = JSON.parse(raw);
  const sorted = scores.toSorted((a, b) => b.score - a.score);
  res.json(sorted);
});

// 5. 登錄新成績
app.post('/api/scores', async (req, res) => {
  const { playerName, mapName, score, timeSeconds } = req.body;

  if (!playerName || typeof score !== 'number') {
    return res.status(400).json({ error: '玩家名稱或分數格式錯誤' });
  }

  const raw = await fs.readFile(scoresFile, 'utf-8');
  const scores = JSON.parse(raw);

  const newScore = {
    id: Date.now(),
    playerName,
    mapName: mapName || '經典第一關',
    score,
    timeSeconds: Number(timeSeconds) || 0,
    createdAt: new Date().toISOString().slice(0, 10)
  };

  scores.push(newScore);
  await fs.writeFile(scoresFile, JSON.stringify(scores, null, 2));
  res.status(201).json(newScore);
});

// 找不到網址時的 404 處理
app.use((req, res) => {
  res.status(404).json({ error: 'Not Found' });
});

// 伺服器發生錯誤時的統一處理（必須保留這四個參數）
app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: 'Internal Server Error' });
});

app.listen(port, () => {
  console.log(`伺服器已啟動：http://localhost:${port}`);
});