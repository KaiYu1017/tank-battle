const GRID_SIZE = 13;
const TILE_SIZE = 40;

const TILE = {
  EMPTY: 0,
  BRICK: 1,
  STEEL: 2,
  WATER: 3,
  GRASS: 4,
  BASE: 5
};

const DEFAULT_MAP = [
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
  [0, 0, 0, 0, 0, 1, 5, 1, 0, 0, 0, 0, 0]
];

class GameEngine {
  constructor(canvas, callbacks = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.canvas.width = GRID_SIZE * TILE_SIZE;
    this.canvas.height = GRID_SIZE * TILE_SIZE;
    this.canvas.style.cssText = 'grid-column: 1 / -1; grid-row: 1 / -1; width: 100%; height: 100%; display: block;';

    this.callbacks = callbacks;
    this.spawnCols = [0, 6, 12];
    this.grid = [];
    this.player = null;
    this.enemies = [];
    this.bullets = [];
    this.score = 0;
    this.enemiesRemaining = 0;
    this.enemyQueue = 0;
    this.spawnTimer = 0;
    this.elapsedSec = 0;
    this.running = false;
    this.paused = false;
    this.rafId = null;
    this.lastTime = 0;
  }

  loadMap(mapData) {
    const source = Array.isArray(mapData) && mapData.length === GRID_SIZE ? mapData : DEFAULT_MAP;
    this.grid = source.map(row =>
      Array.isArray(row) && row.length === GRID_SIZE
        ? row.map(cell => Number(cell) || 0)
        : Array(GRID_SIZE).fill(0)
    );
  }

  start(mapData = null, totalEnemies = 6) {
    this.stop();
    this.loadMap(mapData);
    this.score = 0;
    this.enemiesRemaining = totalEnemies;
    this.enemyQueue = totalEnemies;
    this.spawnTimer = 0;
    this.elapsedSec = 0;
    this.bullets = [];
    this.enemies = [];

    this.player = new Tank({
      x: 4 * TILE_SIZE + TILE_SIZE / 2,
      y: 12 * TILE_SIZE + TILE_SIZE / 2,
      dir: 'UP',
      isPlayer: true,
      hp: 3,
      speed: 140
    });

    this.spawnEnemy();
    this.running = true;
    this.paused = false;
    this.lastTime = performance.now();
    this.emitHud();
    this.rafId = requestAnimationFrame(ts => this.loop(ts));
  }

  pause() {
    if (!this.running || this.paused) return;
    this.paused = true;
    if (this.rafId) cancelAnimationFrame(this.rafId);
  }

  resume() {
    if (!this.running || !this.paused) return;
    this.paused = false;
    this.lastTime = performance.now();
    this.rafId = requestAnimationFrame(ts => this.loop(ts));
  }

  stop() {
    this.running = false;
    this.paused = false;
    if (this.rafId) cancelAnimationFrame(this.rafId);
    this.rafId = null;
  }

  setPlayerInput(input) {
    if (!this.player) return;
    this.player.input = input;
  }

  triggerPlayerFire() {
    if (!this.running || this.paused || !this.player || this.player.hp <= 0) return;
    const bullet = this.player.fire();
    if (bullet) this.bullets.push(bullet);
  }

  spawnEnemy() {
    if (this.enemyQueue <= 0 || this.enemies.length >= 3) return;
    for (const col of this.spawnCols) {
      const x = col * TILE_SIZE + TILE_SIZE / 2;
      const y = TILE_SIZE / 2;
      if (!this.isAreaOccupied(x, y, TILE_SIZE * 0.8)) {
        this.enemies.push(
          new Tank({
            x,
            y,
            dir: 'DOWN',
            isPlayer: false,
            hp: 1,
            speed: 95
          })
        );
        this.enemyQueue -= 1;
        break;
      }
    }
  }

  isAreaOccupied(cx, cy, size, ignoreTank = null) {
    const half = size / 2;
    const list = [this.player, ...this.enemies].filter(t => t && t !== ignoreTank && t.hp > 0);
    for (const t of list) {
      const th = (t.size || TILE_SIZE * 0.8) / 2;
      if (Math.abs(cx - t.x) < half + th && Math.abs(cy - t.y) < half + th) {
        return true;
      }
    }
    return false;
  }

  hitsSolidTile(x, y, size, isBullet = false) {
    const half = size / 2;
    const left = Math.floor((x - half) / TILE_SIZE);
    const right = Math.floor((x + half - 0.01) / TILE_SIZE);
    const top = Math.floor((y - half) / TILE_SIZE);
    const bottom = Math.floor((y + half - 0.01) / TILE_SIZE);

    if (left < 0 || right >= GRID_SIZE || top < 0 || bottom >= GRID_SIZE) {
      return { hit: true, tiles: [] };
    }

    const hitTiles = [];
    for (let r = top; r <= bottom; r++) {
      for (let c = left; c <= right; c++) {
        const t = this.grid[r][c];
        const solid = isBullet
          ? t === TILE.BRICK || t === TILE.STEEL || t === TILE.BASE
          : t === TILE.BRICK || t === TILE.STEEL || t === TILE.WATER || t === TILE.BASE;
        if (solid) {
          hitTiles.push({ r, c, type: t });
        }
      }
    }
    return { hit: hitTiles.length > 0, tiles: hitTiles };
  }

  loop(now) {
    if (!this.running || this.paused) return;
    const dt = Math.min((now - this.lastTime) / 1000, 0.05);
    this.lastTime = now;
    this.update(dt);
    this.render();
    this.rafId = requestAnimationFrame(ts => this.loop(ts));
  }

  update(dt) {
    this.elapsedSec += dt;
    this.spawnTimer += dt;
    if (this.spawnTimer >= 3.5) {
      this.spawnTimer = 0;
      this.spawnEnemy();
    }

    if (this.player && this.player.hp > 0) {
      this.updateTank(this.player, dt, true);
    }

    for (const enemy of this.enemies) {
      if (enemy.hp > 0) {
        this.updateEnemyAi(enemy, dt);
        this.updateTank(enemy, dt, false);
      }
    }

    this.updateBullets(dt);
    this.emitHud();
    this.checkEndCondition();
  }

  updateEnemyAi(enemy, dt) {
    enemy.aiTimer = (enemy.aiTimer || 0) - dt;
    if (enemy.aiTimer <= 0) {
      const dirs = ['UP', 'DOWN', 'LEFT', 'RIGHT'];
      enemy.dir = dirs[Math.floor(Math.random() * dirs.length)];
      enemy.aiTimer = 1 + Math.random() * 1.5;
    }
    enemy.input = { up: enemy.dir === 'UP', down: enemy.dir === 'DOWN', left: enemy.dir === 'LEFT', right: enemy.dir === 'RIGHT' };
    const b = enemy.fire();
    if (b) this.bullets.push(b);
  }

  updateTank(tank, dt, isPlayer) {
    tank.cooldown = Math.max(0, (tank.cooldown || 0) - dt);
    const inp = tank.input || {};
    let dx = 0;
    let dy = 0;

    if (inp.up) {
      tank.dir = 'UP';
      dy = -tank.speed * dt;
    } else if (inp.down) {
      tank.dir = 'DOWN';
      dy = tank.speed * dt;
    } else if (inp.left) {
      tank.dir = 'LEFT';
      dx = -tank.speed * dt;
    } else if (inp.right) {
      tank.dir = 'RIGHT';
      dx = tank.speed * dt;
    }

    const size = tank.size || TILE_SIZE * 0.8;
    const nx = tank.x + dx;
    const ny = tank.y + dy;

    if (!this.hitsSolidTile(nx, ny, size, false).hit && !this.isAreaOccupied(nx, ny, size, tank)) {
      tank.x = nx;
      tank.y = ny;
    } else if (!isPlayer) {
      const dirs = ['UP', 'DOWN', 'LEFT', 'RIGHT'];
      tank.dir = dirs[Math.floor(Math.random() * dirs.length)];
      tank.aiTimer = 0.6;
    }
  }

  updateBullets(dt) {
    const nextBullets = [];
    for (const b of this.bullets) {
      b.x += b.vx * dt;
      b.y += b.vy * dt;

      const check = this.hitsSolidTile(b.x, b.y, b.size || 6, true);
      if (check.hit) {
        let baseDestroyed = false;
        for (const tile of check.tiles) {
          if (tile.type === TILE.BRICK) {
            this.grid[tile.r][tile.c] = TILE.EMPTY;
          } else if (tile.type === TILE.BASE) {
            this.grid[tile.r][tile.c] = TILE.EMPTY;
            baseDestroyed = true;
          }
        }
        if (baseDestroyed) {
          this.finishGame(false);
          return;
        }
        continue;
      }

      if (b.isPlayer) {
        let hitEnemy = false;
        for (const enemy of this.enemies) {
          if (enemy.hp > 0 && Math.hypot(b.x - enemy.x, b.y - enemy.y) < TILE_SIZE * 0.45) {
            enemy.hp -= 1;
            hitEnemy = true;
            if (enemy.hp <= 0) {
              this.score += 100;
              this.enemiesRemaining = Math.max(0, this.enemiesRemaining - 1);
            }
            break;
          }
        }
        if (hitEnemy) continue;
      } else if (this.player && this.player.hp > 0) {
        if (Math.hypot(b.x - this.player.x, b.y - this.player.y) < TILE_SIZE * 0.45) {
          this.player.hp -= 1;
          if (this.player.hp <= 0) {
            this.finishGame(false);
            return;
          }
          continue;
        }
      }

      nextBullets.push(b);
    }

    this.enemies = this.enemies.filter(e => e.hp > 0);
    this.bullets = nextBullets;
  }

  checkEndCondition() {
    if (!this.running) return;
    if (this.enemiesRemaining <= 0 && this.enemyQueue <= 0 && this.enemies.length === 0) {
      this.finishGame(true);
    }
  }

  finishGame(won) {
    this.stop();
    if (typeof this.callbacks.onGameOver === 'function') {
      this.callbacks.onGameOver({
        won,
        score: this.score,
        elapsedSec: Math.round(this.elapsedSec)
      });
    }
  }

  emitHud() {
    if (typeof this.callbacks.onHudUpdate === 'function') {
      this.callbacks.onHudUpdate({
        score: this.score,
        hp: this.player ? Math.max(0, this.player.hp) : 0,
        enemiesRemaining: this.enemiesRemaining,
        elapsedSec: Math.floor(this.elapsedSec)
      });
    }
  }

  render() {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.fillStyle = '#111111';
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);

    for (let r = 0; r < GRID_SIZE; r++) {
      for (let c = 0; c < GRID_SIZE; c++) {
        const t = this.grid[r][c];
        const x = c * TILE_SIZE;
        const y = r * TILE_SIZE;

        if (t === TILE.BRICK) {
          ctx.fillStyle = '#b55239';
          ctx.fillRect(x, y, TILE_SIZE, TILE_SIZE);
        } else if (t === TILE.STEEL) {
          ctx.fillStyle = '#9aa5b1';
          ctx.fillRect(x, y, TILE_SIZE, TILE_SIZE);
        } else if (t === TILE.WATER) {
          ctx.fillStyle = '#2563eb';
          ctx.fillRect(x, y, TILE_SIZE, TILE_SIZE);
        } else if (t === TILE.BASE) {
          ctx.fillStyle = '#eab308';
          ctx.fillRect(x, y, TILE_SIZE, TILE_SIZE);
        }
      }
    }

    if (this.player && this.player.hp > 0 && typeof this.player.draw === 'function') {
      this.player.draw(ctx);
    }
    for (const enemy of this.enemies) {
      if (enemy.hp > 0 && typeof enemy.draw === 'function') {
        enemy.draw(ctx);
      }
    }
    for (const b of this.bullets) {
      if (typeof b.draw === 'function') {
        b.draw(ctx);
      } else {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(b.x - 3, b.y - 3, 6, 6);
      }
    }

    for (let r = 0; r < GRID_SIZE; r++) {
      for (let c = 0; c < GRID_SIZE; c++) {
        if (this.grid[r][c] === TILE.GRASS) {
          ctx.fillStyle = 'rgba(71, 110, 46, 0.75)';
          ctx.fillRect(c * TILE_SIZE, r * TILE_SIZE, TILE_SIZE, TILE_SIZE);
        }
      }
    }
  }
}