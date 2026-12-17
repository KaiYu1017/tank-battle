export const GRID_SIZE = 13;
export const TILE_SIZE = 40;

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
  [0, 1, 1, 0, 0, 0, 1, 0, 0, 0, 1, 1, 0],
  [0, 0, 0, 0, 1, 9, 1, 0, 0, 0, 0, 0, 0]
];

const DIRS = {
  up: { dx: 0, dy: -1 },
  down: { dx: 0, dy: 1 },
  left: { dx: -1, dy: 0 },
  right: { dx: 1, dy: 0 }
};

class FallbackBullet {
  constructor({ x, y, dir, speed = 6, fromPlayer = false }) {
    this.x = x;
    this.y = y;
    this.dir = dir;
    this.speed = speed;
    this.size = 6;
    this.fromPlayer = fromPlayer;
  }

  update() {
    const step = DIRS[this.dir] || DIRS.up;
    this.x += step.dx * this.speed;
    this.y += step.dy * this.speed;
  }
}

class FallbackTank {
  constructor({ x, y, size = 36, speed = 2, dir = 'up', isPlayer = false }) {
    this.x = x;
    this.y = y;
    this.size = size;
    this.speed = speed;
    this.dir = dir;
    this.isPlayer = isPlayer;
    this.cooldown = 0;
  }

  tick() {
    if (this.cooldown > 0) {
      this.cooldown -= 1;
    }
  }

  shoot() {
    if (this.cooldown > 0) return null;
    this.cooldown = this.isPlayer ? 18 : 45;
    const step = DIRS[this.dir] || DIRS.up;
    const bx = this.x + this.size / 2 - 3 + step.dx * (this.size / 2 + 4);
    const by = this.y + this.size / 2 - 3 + step.dy * (this.size / 2 + 4);
    return new FallbackBullet({
      x: bx,
      y: by,
      dir: this.dir,
      speed: this.isPlayer ? 7 : 5,
      fromPlayer: this.isPlayer
    });
  }
}

let TankClass = FallbackTank;
try {
  const tankMod = await import('./tank.js');
  if (tankMod?.Tank) {
    TankClass = tankMod.Tank;
  }
} catch (_) {}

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
    this.baseAlive = true;
    this.pressedKeys = new Set();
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

  start(mapData, enemyCount = 6) {
    this.stop();
    this.loadMap(mapData);
    this.score = 0;
    this.lives = 3;
    this.enemyQueue = Math.max(1, Number(enemyCount) || 6);
    this.enemiesRemaining = this.enemyQueue;
    this.spawnTimer = 0;
    this.elapsedSec = 0;
    this.frameCount = 0;
    this.spawnIndex = 0;
    this.baseAlive = true;
    this.enemies = [];
    this.bullets = [];
    this.pressedKeys.clear();
    this.running = true;
    this.paused = false;

    this.spawnPlayer();
    this.spawnEnemy();
    this.emitHud();
    this.loop();
  }

  stop() {
    this.running = false;
    this.paused = false;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  togglePause() {
    if (!this.running) return;
    this.paused = !this.paused;
    if (!this.paused) {
      this.loop();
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
    const x = 4 * TILE_SIZE;
    const y = 12 * TILE_SIZE;
    this.player = new TankClass({
      x,
      y,
      size: TILE_SIZE - 4,
      speed: 2.6,
      dir: 'up',
      isPlayer: true
    });
  }

  spawnEnemy() {
    if (this.enemyQueue <= 0 || this.enemies.length >= 4) return;
    const col = this.spawnCols[this.spawnIndex % this.spawnCols.length];
    this.spawnIndex += 1;
    const x = col * TILE_SIZE;
    const y = 0;
    const enemy = new TankClass({
      x,
      y,
      size: TILE_SIZE - 4,
      speed: 1.5,
      dir: 'down',
      isPlayer: false
    });
    this.enemies.push(enemy);
    this.enemyQueue -= 1;
  }

  loop() {
    if (!this.running || this.paused) return;
    this.update();
    this.render();
    this.rafId = requestAnimationFrame(() => this.loop());
  }

  update() {
    this.frameCount += 1;
    if (this.frameCount % 60 === 0) {
      this.elapsedSec += 1;
      this.emitHud();
    }

    this.spawnTimer += 1;
    if (this.spawnTimer >= 240 && this.enemyQueue > 0) {
      this.spawnTimer = 0;
      this.spawnEnemy();
    }

    this.handlePlayerInput();

    if (this.player && typeof this.player.tick === 'function') {
      this.player.tick();
    }

    for (const enemy of this.enemies) {
      if (typeof enemy.tick === 'function') {
        enemy.tick();
      }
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
    if (this.frameCount % 45 === 0) {
      const dirs = ['up', 'down', 'left', 'right'];
      enemy.dir = dirs[Math.floor(Math.random() * dirs.length)];
    }
    const moved = this.moveTank(enemy);
    if (!moved) {
      const dirs = ['up', 'down', 'left', 'right'];
      enemy.dir = dirs[Math.floor(Math.random() * dirs.length)];
    }
    if (this.frameCount % 50 === 0) {
      this.fireTank(enemy);
    }
  }

  moveTank(tank) {
    const step = DIRS[tank.dir] || DIRS.up;
    const nextX = tank.x + step.dx * tank.speed;
    const nextY = tank.y + step.dy * tank.speed;
    const size = tank.size || TILE_SIZE - 4;
    const maxPos = GRID_SIZE * TILE_SIZE - size;

    if (nextX < 0 || nextY < 0 || nextX > maxPos || nextY > maxPos) {
      return false;
    }

    if (this.collidesWithGrid(nextX, nextY, size, true)) {
      return false;
    }

    if (this.collidesWithOtherTanks(tank, nextX, nextY, size)) {
      return false;
    }

    tank.x = nextX;
    tank.y = nextY;
    return true;
  }

  fireTank(tank) {
    const bullet = typeof tank.shoot === 'function' ? tank.shoot() : null;
    if (bullet) {
      this.bullets.push(bullet);
    }
  }

  collidesWithGrid(x, y, size, blocksTank) {
    const left = Math.floor(x / TILE_SIZE);
    const right = Math.floor((x + size - 0.01) / TILE_SIZE);
    const top = Math.floor(y / TILE_SIZE);
    const bottom = Math.floor((y + size - 0.01) / TILE_SIZE);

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
    const candidates = [];
    if (this.player && this.player !== currentTank) candidates.push(this.player);
    for (const e of this.enemies) {
      if (e !== currentTank) candidates.push(e);
    }
    for (const other of candidates) {
      const oSize = other.size || TILE_SIZE - 4;
      if (x < other.x + oSize && x + size > other.x && y < other.y + oSize && y + size > other.y) {
        return true;
      }
    }
    return false;
  }

  updateBullets() {
    const nextBullets = [];
    for (const b of this.bullets) {
      if (typeof b.update === 'function') {
        b.update();
      }
      const bSize = b.size || 6;
      if (b.x < 0 || b.y < 0 || b.x + bSize > this.canvas.width || b.y + bSize > this.canvas.height) {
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
    const bSize = bullet.size || 6;
    const centerX = bullet.x + bSize / 2;
    const centerY = bullet.y + bSize / 2;
    const col = Math.floor(centerX / TILE_SIZE);
    const row = Math.floor(centerY / TILE_SIZE);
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
      this.grid[row][col] = TILE.EMPTY;
      this.baseAlive = false;
      return true;
    }
    return false;
  }

  handleBulletTankHit(bullet) {
    const bSize = bullet.size || 6;
    if (bullet.fromPlayer) {
      for (let i = this.enemies.length - 1; i >= 0; i -= 1) {
        const enemy = this.enemies[i];
        const eSize = enemy.size || TILE_SIZE - 4;
        if (
          bullet.x < enemy.x + eSize &&
          bullet.x + bSize > enemy.x &&
          bullet.y < enemy.y + eSize &&
          bullet.y + bSize > enemy.y
        ) {
          this.enemies.splice(i, 1);
          this.enemiesRemaining = Math.max(0, this.enemiesRemaining - 1);
          this.score += 100;
          this.emitHud();
          return true;
        }
      }
    } else if (this.player) {
      const pSize = this.player.size || TILE_SIZE - 4;
      if (
        bullet.x < this.player.x + pSize &&
        bullet.x + bSize > this.player.x &&
        bullet.y < this.player.y + pSize &&
        bullet.y + bSize > this.player.y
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
      this.drawTank(this.player, '#52b788');
    }

    for (const enemy of this.enemies) {
      this.drawTank(enemy, '#e63946');
    }

    for (const b of this.bullets) {
      ctx.fillStyle = '#ffd166';
      ctx.fillRect(b.x, b.y, b.size || 6, b.size || 6);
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

  drawTank(tank, color) {
    const ctx = this.ctx;
    const size = tank.size || TILE_SIZE - 4;
    ctx.fillStyle = color;
    ctx.fillRect(tank.x, tank.y, size, size);

    ctx.fillStyle = '#ffffff';
    const cx = tank.x + size / 2;
    const cy = tank.y + size / 2;
    const barrelLen = size * 0.6;
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    if (tank.dir === 'up') ctx.lineTo(cx, cy - barrelLen);
    else if (tank.dir === 'down') ctx.lineTo(cx, cy + barrelLen);
    else if (tank.dir === 'left') ctx.lineTo(cx - barrelLen, cy);
    else if (tank.dir === 'right') ctx.lineTo(cx + barrelLen, cy);
    ctx.stroke();
  }
}
