# TANK BATTLE ｜ 坦克大戰

使用原生 HTML5 / CSS / JavaScript（ES Modules）搭配 Node.js、Express 5 與 MongoDB（Mongoose）打造的單人網頁版《坦克大戰》，支援會員登入註冊、自訂 `13 × 13` 關卡編輯器、三種難度切換與線上排行榜。

## 線上展示

- **Demo 網址**：https://tank-battle-sby1.onrender.com/

## 主要功能

- **會員驗證系統**：支援帳號註冊、登入與登出，後端以 `bcryptjs` 雜湊密碼並核發 `7 天` 有效的 JWT Token；登入後可建立、管理自己的關卡與登錄排行榜成績。
- **單人遊玩體驗**
  - 採用固定 `60 ticks/s` 物理更新機制，避免高更新率螢幕造成遊戲加速。
  - 支援 **簡單 / 普通 / 困難** 三種難度，動態調整敵軍移速、子彈速度、射擊間隔與場上敵軍上限。
  - 玩家子彈不會破壞己方基地；坦克尺寸調整為 `28px` 並加入轉角自動對齊，降低過彎卡牆機率。
  - 即時顯示生命值、分數、剩餘敵人與經過時間（`MM:SS`），支援暫停／繼續、勝敗結算與再玩一次。
- **關卡管理與權限控管**：首次啟動且資料庫無系統關卡時會自動建立「經典第一關」；可依難度篩選並預覽縮圖，且僅限原建立者本人可編輯或刪除自訂關卡（系統關卡不可修改或刪除）。
- **關卡編輯器**（`13 × 13` 網格）
  - 支援點擊與拖曳繪製地形、選擇空地擦除。
  - 提供復原（最多 100 步）、重做、清空與新增空白關卡功能。
  - 前端驗證關卡名稱（1～20 字元）、敵人數量（3～20 隻）與合法地形碼。
- **線上排行榜**：依分數由高至低（同分以時間由短至長）取前 `20` 名，顯示排名、玩家名稱、關卡名稱、分數、遊戲時間與日期（小螢幕可橫向捲動）。
- **介面功能**：內建操作說明頁、Web Audio API 按鍵音效開關與全螢幕切換。

## 操作方式

| 按鍵 / 操作 | 功能 |
| :--- | :--- |
| 方向鍵 / `WASD` | 移動與轉向 |
| `Space`（空白鍵） | 射擊 |
| `Esc` | 暫停 / 繼續遊戲 |
| 編輯器內點擊 / 拖曳 | 繪製地形 |

## 地形代碼對照

| 代碼 | 地形 | 說明 |
| :---: | :--- | :--- |
| `0` | 空地 | 可通行、可射穿 |
| `1` | 磚牆 | 阻擋移動，可被子彈破壞 |
| `2` | 鋼牆 | 阻擋移動與子彈，無法破壞 |
| `3` | 水池 | 阻擋坦克移動，子彈可飛過 |
| `4` | 草叢 | 可通行與掩護 |
| `9` | 基地 | 防守目標，遭敵軍摧毀即戰鬥失敗 |

## 專案結構

```text
tank-battle/
├── models/
│   ├── User.js           # 會員資料模型
│   ├── Map.js            # 關卡資料模型
│   └── Score.js          # 排行榜成績模型
├── public/
│   ├── index.html        # 主頁面與各功能畫面（選單、會員、關卡、遊戲、編輯器、排行榜、說明）
│   ├── css/
│   │   └── style.css     # 樣式與響應式排版
│   └── js/
│       ├── main.js       # 頁面切換、API 串接、暫停與結算流程控制
│       ├── game.js       # 遊戲引擎、固定幀率迴圈、難度設定、碰撞與 AI
│       ├── tank.js       # 坦克與子彈類別
│       ├── editor.js     # 關卡編輯器、地圖縮圖繪製、會員介面切換與音效裝飾
│       └── api.js        # 前端 API 呼叫封裝
├── server.js             # Express 伺服器、JWT 驗證、預設關卡初始化與 RESTful API
├── package.json
├── .env.example          # 環境變數範本
└── README.md
```

## 本機安裝與啟動

### 1. 取得專案並安裝套件

```bash
git clone <填入 GitHub Repository 網址>
cd tank-battle
npm install
```

### 2. 設定環境變數

複製 `.env.example` 為 `.env` 並填入實際值（請勿將 `.env` 提交至 Git）：

```env
PORT=3000
MONGODB_URI=mongodb+srv://<username>:<password>@<cluster>.mongodb.net/tank-battle?retryWrites=true&w=majority
JWT_SECRET=<請填入一組高強度隨機字串>
```

### 3. 啟動伺服器

```bash
npm start
```

啟動成功後會先連接 MongoDB Atlas，若尚無系統關卡則自動建立「經典第一關」。開啟瀏覽器前往 `http://localhost:3000` 即可遊玩。

## API 路由一覽

需要驗證的路由須在 HTTP Header 帶上：`Authorization: Bearer <token>`。

| Method | 路徑 | 需登入 | 說明 |
| :--- | :--- | :---: | :--- |
| `POST` | `/api/auth/register` | 否 | 註冊帳號（`username`, `email`, `password`），成功回傳 `201` 與使用者資訊 |
| `POST` | `/api/auth/login` | 否 | 登入（`email`, `password`），回傳 `token`（效期 7 天）與使用者資訊 |
| `GET` | `/api/maps` | 否 | 取得關卡列表（可選查詢參數 `?difficulty=`），系統關卡優先排序 |
| `POST` | `/api/maps` | 是 | 新增自訂 `13 × 13` 關卡（`name`, `difficulty`, `enemyCount`, `grid`） |
| `PUT` | `/api/maps/:id` | 是 | 修改關卡（僅限非系統關卡之原作者） |
| `DELETE` | `/api/maps/:id` | 是 | 刪除關卡（僅限非系統關卡之原作者） |
| `GET` | `/api/scores` | 否 | 取得排行榜前 20 名（依分數由高至低、時間由短至長排序） |
| `POST` | `/api/scores` | 是 | 登錄成績（`mapId`, `score`, `timeSeconds`） |

## 部署說明（Render）

1. 將合併確認後的程式碼推送至 GitHub `main` 分支。
2. 於 Render 建立 **Web Service** 並連結此 Repository。
3. 設定指令與環境：
   - **Build Command**：`npm install`
   - **Start Command**：`npm start`
   - 確認執行環境為 **Node.js 20.11 以上**
4. 在 Render 後台的 **Environment** 新增環境變數：
   - `MONGODB_URI`：MongoDB Atlas 連線字串
   - `JWT_SECRET`：自行產生的高強度隨機字串
   - `PORT` 由 Render 自動注入，無需手動填寫
5. 在 MongoDB Atlas 的 **Network Access** 允許外部連線（例如 `0.0.0.0/0`），部署完成後實測註冊、建圖、遊玩與排行榜登錄。