import { Tank } from './tank.js';

export const GRID_SIZE = 13;
export const TILE_SIZE = 40;
export const TANK_SIZE = 28;

export const TILE = {
  EMPTY: 0,
  BRICK: 1,
  STEEL: 2,
  WATER: 3,
  GRASS: 4,
  BASE: 9
};

export const DEFAULT_MAP = [
  [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0],
  [0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0],
  [0, 1, 0, 1, 0, 2, 0, 2, 0, 1, 0, 1, 0],
  [0, 0, 0, 0, 0, 0, 4, 0, 0, 0, 0, 0, 0],
  [1, 0, 1, 1, 0, 3, 3, 3, 0, 1, 1, 0, 1],
  [0, 0, 0, 0, 0, 3, 4, 3, 0, 0, 0, 0, 0],
  [0, 1, 0, 1, 0, 3, 3, 3, 0, 1, 0, 1, 0],
  [0, 1, 0, 1, 0, 0, 0, 0, 0, 1, 0, 1, 0],
  [0, 1, 0, 1, 4, 1, 0, 1, 4, 1, 0, 1, 0],
  [0, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, 0, 0],
  [0, 1, 1, 0, 0, 1, 1, 1, 0, 0, 1, 1, 0],
  [0, 0, 0, 0, 0, 1, 9, 1, 0, 0, 0, 0, 0]
];

const DIRS = {
  up: { dx: 0, dy: -1 },
  down: { dx: 0, dy: 1 },
  left: { dx: -1, dy: 0 },
  right: { dx: 1, dy: 0 }
};

const FIXED_STEP = 1000 / 60;

const DIFFICULTY_CONFIG = {
  easy: {
    enemySpeed: 0.9,
    enemyBulletSpeed: 2.8,
    enemyFireInterval: 120,
    spawnInterval: 300,
    maxActiveEnemies: 3,
    turnMin: 60,
    turnMax: 120
  },
  normal: {
    enemySpeed: 1.2,
    enemyBulletSpeed: 3.8,
    enemyFireInterval: 90,
    spawnInterval: 240,
    maxActiveEnemies: 4,
    turnMin: 45,
    turnMax: 95
  },
  medium: {
    enemySpeed: 1.2,
    enemyBulletSpeed: 3.8,
    enemyFireInterval: 90,
    spawnInterval: 240,
    maxActiveEnemies: 4,
    turnMin: 45,
    turnMax: 95
  },
  hard: {
    enemySpeed: 1.6,
    enemyBulletSpeed: 4.8,
    enemyFireInterval: 65,
    spawnInterval: 180,
    maxActiveEnemies: 4,
    turnMin: 35,
    turnMax: 75
  }
};

export class GameEngine {
  constructor(container, callbacks = {}) {
    this.container = container;
    this.canvas = document.createElement('canvas');
    this.ctx = this.canvas.getContext('2d');
    this.canvas.width = GRID_SIZE * TILE_SIZE;
    this.canvas.height = GRID_SIZE * TILE_SIZE;
    this.canvas.style.cssText = 'grid-column: 1 / -1; grid-row: 1 / -1; width: 100%; height: 100%; display: block;';

    if (this.container) {
      this.container.innerHTML = '';
      this.container.appendChild(this.canvas);
    }

    this.callbacks = callbacks;
    this.difficultyConfig = DIFFICULTY_CONFIG.normal;
    this.spawnCols = [0, 6, 12];
    this.spawnIndex = 0;
    this.grid = [];
    this.player = null;
    this.enemies = [];
    this.bullets = [];
    this.score = 0;
    this.lives = 3;
    this.enemiesRemaining = 0;
    this.enemyQueue = 0;
    this.spawnTimer = 0;
    this.elapsedSec = 0;
    this.frameCount = 0;
    this.running = false;
    this.paused = false;
    this.rafId = null;
    this.lastTimestamp = 0;
    this.accumulator = 0;
    this.baseAlive = true;
    this.pressedKeys = new Set();
  }

  randomTurnDelay() {
    const { turnMin, turnMax } = this.difficultyConfig;
    return Math.floor(turnMin + Math.random() * (turnMax - turnMin));
  }

  loadMap(mapData) {
    const source = Array.isArray(mapData) && mapData.length === GRID_SIZE ? mapData : DEFAULT_MAP;
    this.grid = source.map((row) =>
      Array.from({ length: GRID_SIZE }, (_, col) => {
        const val = Number(row?.[col] ?? 0);
        return val === 5 ? TILE.BASE : val;
      })
    );
  }

  start(mapData, enemyCount = 6, difficulty = 'normal') {
    this.stop();
    this.difficultyConfig = DIFFICULTY_CONFIG[difficulty] || DIFFICULTY_CONFIG.normal;
    this.loadMap(mapData);
    this.score = 0;
    this.lives = 3;
    this.enemyQueue = Math.max(1, Number(enemyCount) || 6);
    this.enemiesRemaining = this.enemyQueue;
    this.spawnTimer = 0;
    this.elapsedSec = 0;
    this.frameCount = 0;
    this.spawnIndex = 0;
    this.lastTimestamp = 0;
    this.accumulator = 0;
    this.baseAlive = true;
    this.enemies = [];
    this.bullets = [];
    this.pressedKeys.clear();
    this.running = true;
    this.paused = false;

    this.spawnPlayer();
    this.spawnEnemy();
    this.emitHud();
    this.render();
    this.rafId = requestAnimationFrame((ts) => this.loop(ts));
  }

  stop() {
    this.running = false;
    this.paused = false;
    this.lastTimestamp = 0;
    this.accumulator = 0;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  togglePause() {
    if (!this.running) return;
    this.paused = !this.paused;
    if (this.paused) {
      if (this.rafId !== null) {
        cancelAnimationFrame(this.rafId);
        this.rafId = null;
      }
      this.lastTimestamp = 0;
      this.accumulator = 0;
    } else {
      this.lastTimestamp = 0;
      this.accumulator = 0;
      this.rafId = requestAnimationFrame((ts) => this.loop(ts));
    }
    if (typeof this.callbacks.onPauseChange === 'function') {
      this.callbacks.onPauseChange(this.paused);
    }
  }

  setKey(code, isDown) {
    if (isDown) {
      this.pressedKeys.add(code);
    } else {
      this.pressedKeys.delete(code);
    }
  }

  spawnPlayer() {
    const x = 4 * TILE_SIZE + TILE_SIZE / 2;
    const y = 12 * TILE_SIZE + TILE_SIZE / 2;
    this.player = new Tank({
      x,
      y,
      size: TANK_SIZE,
      speed: 2.6,
      dir: 'up',
      isPlayer: true
    });
  }

  isSpawnOccupied(x, y, size) {
    const half = size / 2;
    const candidates = [];
    if (this.player) candidates.push(this.player);
    for (const enemy of this.enemies) {
      candidates.push(enemy);
    }
    for (const tank of candidates) {
      const tHalf = (tank.size || TANK_SIZE) / 2;
      if (Math.abs(x - tank.x) < half + tHalf && Math.abs(y - tank.y) < half + tHalf) {
        return true;
      }
    }
    return false;
  }

  spawnEnemy() {
    if (this.enemyQueue <= 0 || this.enemies.length >= this.difficultyConfig.maxActiveEnemies) return;
    const size = TANK_SIZE;
    for (let i = 0; i < this.spawnCols.length; i += 1) {
      const col = this.spawnCols[(this.spawnIndex + i) % this.spawnCols.length];
      const x = col * TILE_SIZE + TILE_SIZE / 2;
      const y = TILE_SIZE / 2;
      if (!this.collidesWithGrid(x, y, size, true) && !this.isSpawnOccupied(x, y, size)) {
        this.spawnIndex = (this.spawnIndex + i + 1) % this.spawnCols.length;
        const enemy = new Tank({
          x,
          y,
          size,
          speed: this.difficultyConfig.enemySpeed,
          dir: 'down',
          isPlayer: false
        });
        enemy.cooldown = Math.floor(this.difficultyConfig.enemyFireInterval * 0.6);
        enemy.turnTimer = this.randomTurnDelay();
        this.enemies.push(enemy);
        this.enemyQueue -= 1;
        return;
      }
    }
  }

  loop(timestamp) {
    if (!this.running || this.paused) return;
    if (this.lastTimestamp === 0) {
      this.lastTimestamp = timestamp;
    }

    const delta = Math.min(timestamp - this.lastTimestamp, 100);
    this.lastTimestamp = timestamp;
    this.accumulator += delta;

    while (this.accumulator >= FIXED_STEP && this.running && !this.paused) {
      this.update();
      this.accumulator -= FIXED_STEP;
    }

    if (this.running && !this.paused) {
      this.render();
      this.rafId = requestAnimationFrame((ts) => this.loop(ts));
    }
  }

  update() {
    this.frameCount += 1;
    if (this.frameCount % 60 === 0) {
      this.elapsedSec += 1;
      this.emitHud();
    }

    this.spawnTimer += 1;
    if (this.spawnTimer >= this.difficultyConfig.spawnInterval && this.enemyQueue > 0) {
      this.spawnTimer = 0;
      this.spawnEnemy();
    }

    this.handlePlayerInput();

    if (this.player) {
      this.player.tick();
    }

    for (const enemy of this.enemies) {
      enemy.tick();
      this.updateEnemyAi(enemy);
    }

    this.updateBullets();
    this.checkGameEnd();
  }

  handlePlayerInput() {
    if (!this.player) return;
    let dir = null;
    if (this.pressedKeys.has('ArrowUp') || this.pressedKeys.has('KeyW')) dir = 'up';
    else if (this.pressedKeys.has('ArrowDown') || this.pressedKeys.has('KeyS')) dir = 'down';
    else if (this.pressedKeys.has('ArrowLeft') || this.pressedKeys.has('KeyA')) dir = 'left';
    else if (this.pressedKeys.has('ArrowRight') || this.pressedKeys.has('KeyD')) dir = 'right';

    if (dir) {
      this.player.dir = dir;
      this.moveTank(this.player);
    }

    if (this.pressedKeys.has('Space')) {
      this.fireTank(this.player);
    }
  }

  updateEnemyAi(enemy) {
    enemy.turnTimer -= 1;
    const moved = this.moveTank(enemy);
    if (!moved || enemy.turnTimer <= 0) {
      const dirs = ['up', 'down', 'left', 'right'];
      enemy.dir = dirs[Math.floor(Math.random() * dirs.length)];
      enemy.turnTimer = this.randomTurnDelay();
    }
    if (enemy.canShoot() && Math.random() < 0.04) {
      this.fireTank(enemy);
    }
  }

  moveTank(tank) {
    const step = DIRS[tank.dir] || DIRS.up;
    const nextX = tank.x + step.dx * tank.speed;
    const nextY = tank.y + step.dy * tank.speed;
    const size = tank.size || TANK_SIZE;
    const half = size / 2;
    const maxPos = GRID_SIZE * TILE_SIZE - half;

    if (nextX < half || nextY < half || nextX > maxPos || nextY > maxPos) {
      return false;
    }

    if (this.collidesWithGrid(nextX, nextY, size, true)) {
      if (tank.isPlayer && this.tryCornerAssist(tank, nextX, nextY, size)) {
        return true;
      }
      return false;
    }

    if (this.collidesWithOtherTanks(tank, nextX, nextY, size)) {
      return false;
    }

    tank.x = nextX;
    tank.y = nextY;
    return true;
  }

  tryCornerAssist(tank, nextX, nextY, size) {
    const threshold = 14;
    const halfTile = TILE_SIZE / 2;

    if (tank.dir === 'up' || tank.dir === 'down') {
      const alignedX = Math.round((tank.x - halfTile) / TILE_SIZE) * TILE_SIZE + halfTile;
      const diff = alignedX - tank.x;
      if (Math.abs(diff) === 0 || Math.abs(diff) > threshold) return false;
      if (this.collidesWithGrid(alignedX, nextY, size, true)) return false;

      const step = Math.sign(diff) * Math.min(Math.abs(diff), tank.speed);
      const slideX = tank.x + step;
      if (
        !this.collidesWithGrid(slideX, tank.y, size, true) &&
        !this.collidesWithOtherTanks(tank, slideX, tank.y, size)
      ) {
        tank.x = slideX;
        return true;
      }
    } else {
      const alignedY = Math.round((tank.y - halfTile) / TILE_SIZE) * TILE_SIZE + halfTile;
      const diff = alignedY - tank.y;
      if (Math.abs(diff) === 0 || Math.abs(diff) > threshold) return false;
      if (this.collidesWithGrid(nextX, alignedY, size, true)) return false;

      const step = Math.sign(diff) * Math.min(Math.abs(diff), tank.speed);
      const slideY = tank.y + step;
      if (
        !this.collidesWithGrid(tank.x, slideY, size, true) &&
        !this.collidesWithOtherTanks(tank, tank.x, slideY, size)
      ) {
        tank.y = slideY;
        return true;
      }
    }
    return false;
  }

  fireTank(tank) {
    const bullet = tank.shoot();
    if (bullet) {
      if (!tank.isPlayer) {
        bullet.speed = this.difficultyConfig.enemyBulletSpeed;
        tank.cooldown = this.difficultyConfig.enemyFireInterval;
      }
      this.bullets.push(bullet);
    }
  }

  collidesWithGrid(x, y, size, blocksTank) {
    const half = size / 2;
    const left = Math.floor((x - half) / TILE_SIZE);
    const right = Math.floor((x + half - 0.01) / TILE_SIZE);
    const top = Math.floor((y - half) / TILE_SIZE);
    const bottom = Math.floor((y + half - 0.01) / TILE_SIZE);

    for (let r = top; r <= bottom; r += 1) {
      for (let c = left; c <= right; c += 1) {
        if (r < 0 || r >= GRID_SIZE || c < 0 || c >= GRID_SIZE) return true;
        const tile = this.grid[r][c];
        if (blocksTank) {
          if (tile === TILE.BRICK || tile === TILE.STEEL || tile === TILE.WATER || tile === TILE.BASE) {
            return true;
          }
        }
      }
    }
    return false;
  }

  collidesWithOtherTanks(currentTank, x, y, size) {
    const half = size / 2;
    const candidates = [];
    if (this.player && this.player !== currentTank) candidates.push(this.player);
    for (const e of this.enemies) {
      if (e !== currentTank) candidates.push(e);
    }
    for (const other of candidates) {
      const oHalf = (other.size || TANK_SIZE) / 2;
      if (Math.abs(x - other.x) < half + oHalf && Math.abs(y - other.y) < half + oHalf) {
        return true;
      }
    }
    return false;
  }

  updateBullets() {
    const nextBullets = [];
    for (const b of this.bullets) {
      b.update();
      const r = b.radius ?? 4;
      if (b.x - r < 0 || b.y - r < 0 || b.x + r > this.canvas.width || b.y + r > this.canvas.height) {
        continue;
      }

      if (this.handleBulletGridHit(b)) {
        continue;
      }

      if (this.handleBulletTankHit(b)) {
        continue;
      }

      nextBullets.push(b);
    }
    this.bullets = nextBullets;
  }

  handleBulletGridHit(bullet) {
    const col = Math.floor(bullet.x / TILE_SIZE);
    const row = Math.floor(bullet.y / TILE_SIZE);
    if (row < 0 || row >= GRID_SIZE || col < 0 || col >= GRID_SIZE) return true;

    const tile = this.grid[row][col];
    if (tile === TILE.EMPTY || tile === TILE.WATER || tile === TILE.GRASS) {
      return false;
    }
    if (tile === TILE.BRICK) {
      this.grid[row][col] = TILE.EMPTY;
      return true;
    }
    if (tile === TILE.STEEL) {
      return true;
    }
    if (tile === TILE.BASE) {
      if (!bullet.isPlayer) {
        this.grid[row][col] = TILE.EMPTY;
        this.baseAlive = false;
      }
      return true;
    }
    return false;
  }

  handleBulletTankHit(bullet) {
    const r = bullet.radius ?? 4;
    if (bullet.isPlayer) {
      for (let i = this.enemies.length - 1; i >= 0; i -= 1) {
        const enemy = this.enemies[i];
        const eHalf = (enemy.size || TANK_SIZE) / 2;
        if (
          bullet.x + r > enemy.x - eHalf &&
          bullet.x - r < enemy.x + eHalf &&
          bullet.y + r > enemy.y - eHalf &&
          bullet.y - r < enemy.y + eHalf
        ) {
          this.enemies.splice(i, 1);
          this.enemiesRemaining = Math.max(0, this.enemiesRemaining - 1);
          this.score += 100;
          this.emitHud();
          return true;
        }
      }
    } else if (this.player) {
      const pHalf = (this.player.size || TANK_SIZE) / 2;
      if (
        bullet.x + r > this.player.x - pHalf &&
        bullet.x - r < this.player.x + pHalf &&
        bullet.y + r > this.player.y - pHalf &&
        bullet.y - r < this.player.y + pHalf
      ) {
        this.lives -= 1;
        this.emitHud();
        if (this.lives > 0) {
          this.spawnPlayer();
        } else {
          this.player = null;
        }
        return true;
      }
    }
    return false;
  }

  checkGameEnd() {
    if (!this.baseAlive || this.lives <= 0) {
      this.stop();
      if (typeof this.callbacks.onGameOver === 'function') {
        this.callbacks.onGameOver({
          win: false,
          score: this.score,
          timeSeconds: this.elapsedSec
        });
      }
      return;
    }

    if (this.enemiesRemaining <= 0 && this.enemies.length === 0) {
      this.stop();
      if (typeof this.callbacks.onGameOver === 'function') {
        this.callbacks.onGameOver({
          win: true,
          score: this.score,
          timeSeconds: this.elapsedSec
        });
      }
    }
  }

  emitHud() {
    if (typeof this.callbacks.onHudUpdate === 'function') {
      this.callbacks.onHudUpdate({
        lives: Math.max(0, this.lives),
        score: this.score,
        enemiesLeft: Math.max(0, this.enemiesRemaining),
        timeSeconds: this.elapsedSec
      });
    }
  }

  render() {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.fillStyle = '#111317';
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);

    for (let r = 0; r < GRID_SIZE; r += 1) {
      for (let c = 0; c < GRID_SIZE; c += 1) {
        const tile = this.grid[r][c];
        const x = c * TILE_SIZE;
        const y = r * TILE_SIZE;

        if (tile === TILE.BRICK) {
          ctx.fillStyle = '#b85d3b';
          ctx.fillRect(x + 1, y + 1, TILE_SIZE - 2, TILE_SIZE - 2);
        } else if (tile === TILE.STEEL) {
          ctx.fillStyle = '#8d99ae';
          ctx.fillRect(x + 1, y + 1, TILE_SIZE - 2, TILE_SIZE - 2);
        } else if (tile === TILE.WATER) {
          ctx.fillStyle = '#1e6091';
          ctx.fillRect(x, y, TILE_SIZE, TILE_SIZE);
        } else if (tile === TILE.BASE) {
          ctx.fillStyle = '#f4a261';
          ctx.fillRect(x + 4, y + 4, TILE_SIZE - 8, TILE_SIZE - 8);
        }
      }
    }

    if (this.player) {
      this.player.draw(ctx);
    }

    for (const enemy of this.enemies) {
      enemy.draw(ctx);
    }

    for (const b of this.bullets) {
      b.draw(ctx);
    }

    for (let r = 0; r < GRID_SIZE; r += 1) {
      for (let c = 0; c < GRID_SIZE; c += 1) {
        if (this.grid[r][c] === TILE.GRASS) {
          ctx.fillStyle = 'rgba(71, 110, 46, 0.75)';
          ctx.fillRect(c * TILE_SIZE, r * TILE_SIZE, TILE_SIZE, TILE_SIZE);
        }
      }
    }
  }
}