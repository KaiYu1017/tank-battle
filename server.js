import 'dotenv/config';
import express from 'express';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import path from 'node:path';

import User from './models/User.js';
import MapModel from './models/Map.js';
import Score from './models/Score.js';

const app = express();
const port = process.env.PORT || 3000;
const JWT_SECRET = process.env.JWT_SECRET || 'fallback_secret_key';
const publicDir = path.join(import.meta.dirname, 'public');

app.use(express.json());
app.use(express.static(publicDir));

// 請求紀錄 Middleware
app.use((req, res, next) => {
  console.log(`[${new Date().toLocaleTimeString()}] ${req.method} ${req.url}`);
  next();
});

// 驗證 JWT Token 的 Middleware（保護需要登入才能操作的路由）
function authMiddleware(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: '請先登入後再執行此操作' });
  }

  const token = authHeader.split(' ')[1];
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    req.user = decoded; // 內含 userId 與 username
    next();
  } catch {
    return res.status(401).json({ error: '登入憑證無效或已過期，請重新登入' });
  }
}

// 自動初始化系統預設關卡（確保資料庫第一次啟動就有關卡可玩）
async function seedDefaultMap() {
  const count = await MapModel.countDocuments({ isSystem: true });
  if (count === 0) {
    await MapModel.create({
      name: '經典第一關',
      difficulty: 'easy',
      enemyCount: 6,
      isSystem: true,
      grid: [
        [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
        [0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0],
        [0, 1, 0, 1, 0, 2, 0, 2, 0, 1, 0, 1, 0],
        [0, 1, 0, 1, 0, 0, 0, 0, 0, 1, 0, 1, 0],
        [0, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, 0, 0],
        [4, 4, 0, 2, 0, 0, 0, 0, 0, 2, 0, 4, 4],
        [3, 3, 0, 0, 0, 1, 2, 1, 0, 0, 0, 3, 3],
        [0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0, 0, 0],
        [0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0],
        [0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0],
        [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
        [0, 0, 0, 0, 0, 1, 1, 1, 0, 0, 0, 0, 0],
        [0, 0, 0, 0, 0, 1, 9, 1, 0, 0, 0, 0, 0]
      ]
    });
    console.log('已自動建立系統預設關卡：經典第一關');
  }
}

// ================= 1. 身份驗證 API (/api/auth) =================

// 註冊帳號
app.post('/api/auth/register', async (req, res) => {
  const { username, email, password } = req.body;
  if (!username || !email || !password) {
    return res.status(400).json({ error: '請填寫完整的帳號、信箱與密碼' });
  }

  const existing = await User.findOne({ $or: [{ username }, { email }] });
  if (existing) {
    return res.status(400).json({ error: '使用者名稱或信箱已被註冊' });
  }

  const hashedPassword = await bcrypt.hash(password, 10);
  const newUser = await User.create({
    username: username.trim().slice(0, 20),
    email: email.trim(),
    password: hashedPassword
  });

  res.status(201).json({
    message: '註冊成功',
    user: { id: newUser._id, username: newUser.username }
  });
});

// 登入取得 JWT Token
app.post('/api/auth/login', async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) {
    return res.status(400).json({ error: '請輸入信箱與密碼' });
  }

  const user = await User.findOne({ email: email.trim() });
  if (!user || !(await bcrypt.compare(password, user.password))) {
    return res.status(401).json({ error: '信箱或密碼錯誤' });
  }

  const token = jwt.sign(
    { userId: user._id.toString(), username: user.username },
    JWT_SECRET,
    { expiresIn: '7d' }
  );

  res.json({
    token,
    user: { id: user._id.toString(), username: user.username, email: user.email }
  });
});

// ================= 2. 關卡完整 CRUD API (/api/maps) =================

// [Read] 取得所有關卡（關聯帶出作者名稱）
app.get('/api/maps', async (req, res) => {
  const filter = req.query.difficulty ? { difficulty: req.query.difficulty } : {};
  const maps = await MapModel.find(filter)
    .populate('creator', 'username')
    .sort({ isSystem: -1, createdAt: -1 });

  // 整理回傳格式，讓前端直接拿到 id 與 author 名稱
  const formatted = maps.map((m) => ({
    id: m._id.toString(),
    name: m.name,
    author: m.isSystem ? 'System' : (m.creator?.username || '未知玩家'),
    creatorId: m.creator?._id?.toString() || null,
    isSystem: m.isSystem,
    difficulty: m.difficulty,
    enemyCount: m.enemyCount,
    grid: m.grid
  }));

  res.json(formatted);
});

// [Create] 新增自訂關卡（需登入）
app.post('/api/maps', authMiddleware, async (req, res) => {
  const { name, difficulty, enemyCount, grid } = req.body;
  if (!name || !Array.isArray(grid) || grid.length !== 13) {
    return res.status(400).json({ error: '缺少關卡名稱或地圖不是 13x13 格式' });
  }

  const created = await MapModel.create({
    name: name.trim().slice(0, 20),
    difficulty: difficulty || 'easy',
    enemyCount: Number(enemyCount) || 6,
    grid,
    creator: req.user.userId
  });

  res.status(201).json({
    id: created._id.toString(),
    name: created.name,
    author: req.user.username,
    creatorId: req.user.userId,
    difficulty: created.difficulty,
    enemyCount: created.enemyCount,
    grid: created.grid
  });
});

// [Update] 修改自訂關卡（需登入且限原作者本人）
app.put('/api/maps/:id', authMiddleware, async (req, res) => {
  const targetMap = await MapModel.findById(req.params.id);
  if (!targetMap) {
    return res.status(404).json({ error: '找不到該關卡' });
  }
  if (targetMap.isSystem || targetMap.creator?.toString() !== req.user.userId) {
    return res.status(403).json({ error: '權限不足：只能修改自己建立的關卡' });
  }

  const { name, difficulty, enemyCount, grid } = req.body;
  if (name) targetMap.name = name.trim().slice(0, 20);
  if (difficulty) targetMap.difficulty = difficulty;
  if (enemyCount) targetMap.enemyCount = Number(enemyCount);
  if (Array.isArray(grid) && grid.length === 13) targetMap.grid = grid;

  await targetMap.save();
  res.json({ message: '關卡更新成功', id: targetMap._id.toString() });
});

// [Delete] 刪除自訂關卡（需登入且限原作者本人）
app.delete('/api/maps/:id', authMiddleware, async (req, res) => {
  const targetMap = await MapModel.findById(req.params.id);
  if (!targetMap) {
    return res.status(404).json({ error: '找不到該關卡' });
  }
  if (targetMap.isSystem || targetMap.creator?.toString() !== req.user.userId) {
    return res.status(403).json({ error: '權限不足：只能刪除自己建立的關卡' });
  }

  await targetMap.deleteOne();
  res.json({ message: '關卡已刪除', id: req.params.id });
});

// ================= 3. 排行榜 API (/api/scores) =================

// [Read] 取得排行榜（關聯帶出玩家名稱與關卡名稱，依分數由高到低排序）
app.get('/api/scores', async (req, res) => {
  const scores = await Score.find()
    .populate('user', 'username')
    .populate('map', 'name')
    .sort({ score: -1, timeSeconds: 1 })
    .limit(20);

  const formatted = scores.map((s) => ({
    id: s._id.toString(),
    playerName: s.user?.username || '已刪除帳號',
    mapName: s.map?.name || '已刪除關卡',
    score: s.score,
    timeSeconds: s.timeSeconds,
    createdAt: s.createdAt.toISOString().slice(0, 10)
  }));

  res.json(formatted);
});

// [Create] 登錄新成績（需登入）
app.post('/api/scores', authMiddleware, async (req, res) => {
  const { mapId, score, timeSeconds } = req.body;
  if (!mapId || typeof score !== 'number') {
    return res.status(400).json({ error: '關卡 ID 或分數格式錯誤' });
  }

  const created = await Score.create({
    user: req.user.userId,
    map: mapId,
    score,
    timeSeconds: Number(timeSeconds) || 0
  });

  res.status(201).json({
    id: created._id.toString(),
    playerName: req.user.username,
    score: created.score,
    timeSeconds: created.timeSeconds
  });
});

// 404 與統一錯誤處理
app.use((req, res) => {
  res.status(404).json({ error: 'Not Found' });
});

app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: 'Internal Server Error' });
});

// 先連上 MongoDB Atlas 再啟動伺服器
mongoose.connect(process.env.MONGODB_URI)
  .then(async () => {
    console.log('成功連接 MongoDB Atlas 雲端資料庫');
    await seedDefaultMap();
    app.listen(port, () => {
      console.log(`伺服器已啟動：http://localhost:${port}`);
    });
  })
  .catch((err) => {
    console.error('MongoDB 連線失敗，請檢查 .env 的 MONGODB_URI：', err.message);
  });