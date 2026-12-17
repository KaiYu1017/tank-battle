import { Tank, DIRS } from './tank.js';

const GRID_SIZE = 16;
const TILE_SIZE = 32;
const CANVAS_SIZE = GRID_SIZE * TILE_SIZE;

const TILE = {
  EMPTY: 0,
  BRICK: 1,
  STEEL: 2,
  BASE: 9
};

function createDefaultGrid() {
  const grid = Array.from({ length: GRID_SIZE }, () =>
    Array.from({ length: GRID_SIZE }, () => TILE.EMPTY)
  );

  for (let r = 3; r <= 10; r += 2) {
    for (let c = 2; c <= 13; c += 3) {
      if (c === 7 || c === 8) continue;
      grid[r][c] = TILE.BRICK;
      if (r + 1 < GRID_SIZE - 2) {
        grid[r + 1][c] = TILE.BRICK;
      }
    }
  }

  grid[6][5] = TILE.STEEL;
  grid[6][10] = TILE.STEEL;

  grid[14][7] = TILE.BRICK;
  grid[14][8] = TILE.BRICK;
  grid[14][9] = TILE.BRICK;
  grid[15][7] = TILE.BRICK;
  grid[15][9] = TILE.BRICK;
  grid[15][8] = TILE.BASE;

  return grid;
}

function rectsOverlap(a, b) {
  return (
    a.left < b.right &&
    a.right > b.left &&
    a.top < b.bottom &&
    a.bottom > b.top
  );
}

export class GameEngine {
  constructor(container, callbacks = {}) {
    this.container = container;
    this.callbacks = callbacks;

    this.canvas = document.createElement('canvas');
    this.canvas.width = CANVAS_SIZE;
    this.canvas.height = CANVAS_SIZE;
    this.ctx = this.canvas.getContext('2d');

    this.container.innerHTML = '';
    this.container.appendChild(this.canvas);

    this.rafId = null;
    this.lastTime = 0;
    this.paused = false;
    this.running = false;
    this.state = 'idle';

    this.resetState();
  }

  resetState(mapData = null) {
    this.grid = this.parseGrid(mapData);
    this.score = 0;
    this.elapsedSec = 0;
    this.baseAlive = true;

    const totalEnemies =
      mapData && Number(mapData.enemyCount) > 0
        ? Number(mapData.enemyCount)
        : 6;

    this.totalEnemiesToSpawn = totalEnemies;
    this.spawnedEnemies = 0;
    this.spawnTimer = 0;

    this.player = new Tank({
      x: 5 * TILE_SIZE + TILE_SIZE / 2,
      y: 14 * TILE_SIZE + TILE_SIZE / 2,
      size: 26,
      dir: 'up',
      speed: 2.6,
      hp: 3,
      isPlayer: true
    });

    this.enemies = [];
    this.bullets = [];
    this.spawnEnemy();

    this.emitHud();
  }

  parseGrid(mapData) {
    if (!mapData || !Array.isArray(mapData.grid) || mapData.grid.length === 0) {
      return createDefaultGrid();
    }

    const grid = Array.from({ length: GRID_SIZE }, () =>
      Array.from({ length: GRID_SIZE }, () => TILE.EMPTY)
    );

    for (let r = 0; r < Math.min(GRID_SIZE, mapData.grid.length); r += 1) {
      const row = mapData.grid[r];
      if (!Array.isArray(row)) continue;
      for (let c = 0; c < Math.min(GRID_SIZE, row.length); c += 1) {
        const val = Number(row[c]);
        grid[r][c] = Number.isFinite(val) ? val : TILE.EMPTY;
      }
    }

    return grid;
  }

  start(mapData = null) {
    this.stopLoop();
    this.resetState(mapData);
    this.running = true;
    this.paused = false;
    this.state = 'playing';
    this.lastTime = performance.now();
    this.loop(this.lastTime);
  }

  pause() {
    if (!this.running || this.paused) return;
    this.paused = true;
    this.state = 'paused';
    this.stopLoop();
  }

  resume() {
    if (!this.running || !this.paused) return;
    this.paused = false;
    this.state = 'playing';
    this.lastTime = performance.now();
    this.loop(this.lastTime);
  }

  stop() {
    this.running = false;
    this.paused = false;
    this.state = 'idle';
    this.stopLoop();
  }

  stopLoop() {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  loop(now) {
    if (!this.running || this.paused) return;
    const dt = Math.min(0.05, (now - this.lastTime) / 1000);
    this.lastTime = now;

    this.update(dt);
    this.render();

    if (this.running && !this.paused) {
      this.rafId = requestAnimationFrame((ts) => this.loop(ts));
    }
  }

  getRemainingEnemies() {
    const unspawned = Math.max(0, this.totalEnemiesToSpawn - this.spawnedEnemies);
    return unspawned + this.enemies.length;
  }

  emitHud() {
    if (typeof this.callbacks.onHudUpdate === 'function') {
      this.callbacks.onHudUpdate({
        lives: Math.max(0, this.player ? this.player.hp : 0),
        score: this.score,
        enemiesLeft: this.getRemainingEnemies(),
        elapsedSec: Math.floor(this.elapsedSec)
      });
    }
  }

  finishGame(won) {
    if (!this.running) return;
    this.running = false;
    this.paused = false;
    this.state = won ? 'won' : 'lost';
    this.stopLoop();
    this.emitHud();

    if (typeof this.callbacks.onGameOver === 'function') {
      this.callbacks.onGameOver({
        won,
        score: this.score,
        elapsedSec: Math.floor(this.elapsedSec)
      });
    }
  }

  spawnEnemy() {
    if (this.spawnedEnemies >= this.totalEnemiesToSpawn) return;
    if (this.enemies.length >= 3) return;

    const spawnCols = [0, 7, 15];
    const col = spawnCols[this.spawnedEnemies % spawnCols.length];
    const tank = new Tank({
      x: col * TILE_SIZE + TILE_SIZE / 2,
      y: TILE_SIZE / 2,
      size: 26,
      dir: 'down',
      speed: 1.5,
      hp: 1,
      isPlayer: false
    });
    tank.aiDirTimer = 40;

    this.enemies.push(tank);
    this.spawnedEnemies += 1;
  }

  update(dt) {
    this.elapsedSec += dt;

    this.spawnTimer += dt;
    if (this.spawnTimer >= 3.5) {
      this.spawnTimer = 0;
      this.spawnEnemy();
    }

    if (this.player && this.player.alive) {
      this.player.tick();
      const input =
        typeof this.callbacks.getInput === 'function'
          ? this.callbacks.getInput()
          : { dir: null, fire: false };

      if (input.dir) {
        this.player.dir = input.dir;
        this.moveTank(this.player);
      }

      if (input.fire) {
        const bullet = this.player.shoot();
        if (bullet) {
          this.bullets.push(bullet);
        }
      }
    }

    const dirs = ['up', 'down', 'left', 'right'];
    for (const enemy of this.enemies) {
      if (!enemy.alive) continue;
      enemy.tick();
      enemy.aiDirTimer = (enemy.aiDirTimer || 0) - 1;
      if (enemy.aiDirTimer <= 0) {
        enemy.dir = dirs[Math.floor(Math.random() * dirs.length)];
        enemy.aiDirTimer = 35 + Math.floor(Math.random() * 45);
      }

      const moved = this.moveTank(enemy);
      if (!moved) {
        enemy.dir = dirs[Math.floor(Math.random() * dirs.length)];
        enemy.aiDirTimer = 25;
      }

      if (Math.random() < 0.025) {
        const b = enemy.shoot();
        if (b) {
          this.bullets.push(b);
        }
      }
    }

    this.updateBullets();

    if (!this.baseAlive || !this.player || !this.player.alive || this.player.hp <= 0) {
      this.finishGame(false);
      return;
    }

    if (this.getRemainingEnemies() === 0) {
      this.finishGame(true);
      return;
    }

    this.emitHud();
  }

  moveTank(tank) {
    const vec = DIRS[tank.dir] || DIRS.up;
    const nextX = tank.x + vec.x * tank.speed;
    const nextY = tank.y + vec.y * tank.speed;
    const half = tank.size / 2;

    const nextRect = {
      left: nextX - half,
      right: nextX + half,
      top: nextY - half,
      bottom: nextY + half
    };

    if (
      nextRect.left < 0 ||
      nextRect.right > CANVAS_SIZE ||
      nextRect.top < 0 ||
      nextRect.bottom > CANVAS_SIZE
    ) {
      return false;
    }

    if (this.hitsSolidTile(nextRect)) {
      return false;
    }

    tank.x = nextX;
    tank.y = nextY;
    return true;
  }

  hitsSolidTile(rect) {
    const minCol = Math.max(0, Math.floor(rect.left / TILE_SIZE));
    const maxCol = Math.min(GRID_SIZE - 1, Math.floor((rect.right - 0.01) / TILE_SIZE));
    const minRow = Math.max(0, Math.floor(rect.top / TILE_SIZE));
    const maxRow = Math.min(GRID_SIZE - 1, Math.floor((rect.bottom - 0.01) / TILE_SIZE));

    for (let r = minRow; r <= maxRow; r += 1) {
      for (let c = minCol; c <= maxCol; c += 1) {
        const t = this.grid[r][c];
        if (t === TILE.BRICK || t === TILE.STEEL || t === TILE.BASE) {
          return true;
        }
      }
    }
    return false;
  }

  updateBullets() {
    for (const bullet of this.bullets) {
      if (!bullet.active) continue;
      bullet.update();

      if (
        bullet.x < 0 ||
        bullet.x > CANVAS_SIZE ||
        bullet.y < 0 ||
        bullet.y > CANVAS_SIZE
      ) {
        bullet.active = false;
        continue;
      }

      const col = Math.floor(bullet.x / TILE_SIZE);
      const row = Math.floor(bullet.y / TILE_SIZE);
      if (row >= 0 && row < GRID_SIZE && col >= 0 && col < GRID_SIZE) {
        const tile = this.grid[row][col];
        if (tile === TILE.BRICK) {
          this.grid[row][col] = TILE.EMPTY;
          bullet.active = false;
          continue;
        }
        if (tile === TILE.STEEL) {
          bullet.active = false;
          continue;
        }
        if (tile === TILE.BASE) {
          this.grid[row][col] = TILE.EMPTY;
          this.baseAlive = false;
          bullet.active = false;
          continue;
        }
      }

      const bRect = {
        left: bullet.x - bullet.radius,
        right: bullet.x + bullet.radius,
        top: bullet.y - bullet.radius,
        bottom: bullet.y + bullet.radius
      };

      if (bullet.isPlayer) {
        for (const enemy of this.enemies) {
          if (!enemy.alive) continue;
          if (rectsOverlap(bRect, enemy.getRect())) {
            enemy.hp -= 1;
            bullet.active = false;
            if (enemy.hp <= 0) {
              enemy.alive = false;
              this.score += 100;
            }
            break;
          }
        }
      } else if (this.player && this.player.alive && rectsOverlap(bRect, this.player.getRect())) {
        bullet.active = false;
        this.player.hp -= 1;
        if (this.player.hp <= 0) {
          this.player.alive = false;
        }
      }
    }

    this.enemies = this.enemies.filter((e) => e.alive);
    this.bullets = this.bullets.filter((b) => b.active);
  }

  render() {
    this.ctx.fillStyle = '#0f1312';
    this.ctx.fillRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);

    for (let r = 0; r < GRID_SIZE; r += 1) {
      for (let c = 0; c < GRID_SIZE; c += 1) {
        const tile = this.grid[r][c];
        const x = c * TILE_SIZE;
        const y = r * TILE_SIZE;

        if (tile === TILE.BRICK) {
          this.ctx.fillStyle = '#b85d2b';
          this.ctx.fillRect(x + 1, y + 1, TILE_SIZE - 2, TILE_SIZE - 2);
        } else if (tile === TILE.STEEL) {
          this.ctx.fillStyle = '#868e96';
          this.ctx.fillRect(x + 1, y + 1, TILE_SIZE - 2, TILE_SIZE - 2);
        } else if (tile === TILE.BASE) {
          this.ctx.fillStyle = '#ffd43b';
          this.ctx.fillRect(x + 4, y + 4, TILE_SIZE - 8, TILE_SIZE - 8);
        }
      }
    }

    if (this.player && this.player.alive) {
      this.player.draw(this.ctx);
    }

    for (const enemy of this.enemies) {
      if (enemy.alive) {
        enemy.draw(this.ctx);
      }
    }

    for (const bullet of this.bullets) {
      if (bullet.active) {
        bullet.draw(this.ctx);
      }
    }
  }
}