# TANK BATTLE ｜ 坦克大戰

使用原生 HTML / CSS / JavaScript（ES Modules）搭配 Node.js、Express 5 與 MongoDB Atlas（Mongoose）製作的網頁版單人《坦克大戰》。

- **線上展示**：https://tank-battle-sby1.onrender.com/

## 主要功能

- **會員系統**：註冊、登入與登出。
- **單人遊玩**：簡單／普通／困難三種難度、固定 `60 ticks/s` 更新、轉角自動對齊、玩家子彈不傷己方基地、暫停與結算重玩。
- **關卡管理與編輯器**：內建預設關卡「經典第一關」（無系統關卡時自動建立），支援 `13 × 13` 繪製、復原／重做與難度篩選；僅原作者可修改或刪除自訂關卡。
- **線上排行榜**：依分數高至低、時間短至長取前 20 名（含玩家、關卡、分數、時間與日期）。

## 操作方式

- **移動 / 轉向**：方向鍵 或 `WASD`
- **射擊**：`Space`
- **暫停 / 繼續**：`Esc`
- **編輯器**：點擊或拖曳繪製地形（`0` 空地、`1` 磚牆、`2` 鋼牆、`3` 水池、`4` 草叢、`9` 基地）

## 系統架構圖

```mermaid
flowchart LR
    Browser["瀏覽器（Frontend）<br/>HTML / CSS / JS<br/>Canvas 2D / Fetch API"]
    Server["Render（Backend）<br/>Node.js / Express 5<br/>RESTful API / JWT / bcryptjs"]
    DB["MongoDB Atlas（Database）<br/>Mongoose<br/>User / Map / Score"]

    Browser <-->|"HTTP / JSON (Bearer JWT)"| Server
    Server <-->|"CRUD 讀寫"| DB
```

**資料庫 Collections 關聯：**
- **`User`**：會員帳號、信箱與加密密碼
- **`Map`**：關卡名稱、難度、敵人數量與 `13 × 13` 地形陣列（`creator` 關聯至 `User`）
- **`Score`**：分數與通關秒數（`user` 關聯至 `User`、`map` 關聯至 `Map`）

## 環境設定與啟動步驟

需安裝 **Node.js 20.11 以上**，並準備 MongoDB Atlas 連線字串。

1. 安裝套件：
   ```bash
   npm install
   ```
2. 複製 `.env.example` 為 `.env`，填入實際環境變數：
   ```env
   PORT=3000
   MONGODB_URI=<MongoDB Atlas 連線字串>
   JWT_SECRET=<高強度隨機金鑰字串>
   ```
3. 啟動伺服器後開啟 `http://localhost:3000`：
   ```bash
   npm start
   ```

## API 文件摘要

標記需登入的路由，請於 HTTP Header 帶上 `Authorization: Bearer <token>`。

| Method | 路徑 | 需登入 | 說明 |
| :--- | :--- | :---: | :--- |
| `POST` | `/api/auth/register` | 否 | 註冊帳號 |
| `POST` | `/api/auth/login` | 否 | 登入並取得 JWT Token |
| `GET` | `/api/maps` | 否 | 取得關卡列表（支援 `?difficulty=`） |
| `POST` | `/api/maps` | 是 | 新增自訂關卡 |
| `PUT` | `/api/maps/:id` | 是 | 修改關卡（限非系統關卡之原作者） |
| `DELETE` | `/api/maps/:id` | 是 | 刪除關卡（限非系統關卡之原作者） |
| `GET` | `/api/scores` | 否 | 取得排行榜前 20 名 |
| `POST` | `/api/scores` | 是 | 登錄成績 |

## AI 工具使用說明

開發過程中運用 AI 作為輔助工具，實際應用項目如下：

- **除錯與遊戲手感調整**：協助排查高更新率螢幕加速問題（改為固定 `60 ticks/s` 更新）、坦克轉彎卡牆（縮小至 `28px` 並加入轉角自動對齊）及玩家子彈誤傷基地問題。
- **介面串接與頁面清理**：協助對齊結算／暫停對話框 DOM ID、時間（`MM:SS`）與分數格式、排行榜日期欄位，以及移除未使用的按鈕與提示。
- **部署檢查與文件整理**：協助核對 Render 與 MongoDB Atlas 環境設定，並草擬 `.env.example`、`README.md` 與報告簡報大綱。
- **驗證與整合**：所有修改皆由組員於本機與 Render 正式網址實際測試確認後，再經 GitHub Pull Request 與組員 Review 合併。
