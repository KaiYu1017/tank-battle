# TANK BATTLE ｜ 坦克大戰

使用原生 HTML / CSS / JavaScript 搭配 Node.js、Express 5 與 MongoDB（Mongoose）製作的網頁版單人《坦克大戰》。

- **線上展示**：https://tank-battle-sby1.onrender.com/

## 主要功能

- **會員系統**：註冊、登入與登出（`bcryptjs` + JWT，效期 7 天）。
- **單人遊玩**：支援簡單／普通／困難三種難度、固定 `60 ticks/s` 更新、轉角自動對齊、玩家子彈不傷己方基地、暫停與結算重玩。
- **關卡管理與編輯器**：內建預設關卡「經典第一關」，支援 `13 × 13` 繪製、復原／重做與難度篩選；僅原作者可修改或刪除自訂關卡。
- **線上排行榜**：依分數高至低、時間短至長取前 20 名（含玩家、關卡、分數、時間與日期）。

## 操作方式

- **移動 / 轉向**：方向鍵 或 `WASD`
- **射擊**：`Space`
- **暫停 / 繼續**：`Esc`
- **編輯器**：點擊或拖曳繪製地形（`0` 空地、`1` 磚牆、`2` 鋼牆、`3` 水池、`4` 草叢、`9` 基地）

## 本機啟動

需使用 **Node.js 20.11 以上** 並準備 MongoDB Atlas 連線字串。

1. 安裝套件：
   ```bash
   npm install
   ```
2. 複製 `.env.example` 為 `.env`，填入實際設定：
   ```env
   PORT=3000
   MONGODB_URI=<MongoDB 連線字串>
   JWT_SECRET=<隨機金鑰字串>
   ```
3. 啟動伺服器後開啟 `http://localhost:3000`：
   ```bash
   npm start
   ```

## API 路由

需登入的路由請於 Header 帶上 `Authorization: Bearer <token>`。

| Method | 路徑 | 需登入 | 說明 |
| :--- | :--- | :---: | :--- |
| `POST` | `/api/auth/register` | 否 | 註冊帳號 |
| `POST` | `/api/auth/login` | 否 | 登入並取得 Token |
| `GET` | `/api/maps` | 否 | 取得關卡列表（支援 `?difficulty=`） |
| `POST` | `/api/maps` | 是 | 新增自訂關卡 |
| `PUT` | `/api/maps/:id` | 是 | 修改關卡（限原作者） |
| `DELETE` | `/api/maps/:id` | 是 | 刪除關卡（限原作者） |
| `GET` | `/api/scores` | 否 | 取得排行榜前 20 名 |
| `POST` | `/api/scores` | 是 | 登錄成績 |