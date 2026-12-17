export const DIRS = {
  up: { x: 0, y: -1, angle: 0 },
  down: { x: 0, y: 1, angle: Math.PI },
  left: { x: -1, y: 0, angle: -Math.PI / 2 },
  right: { x: 1, y: 0, angle: Math.PI / 2 }
};

export class Bullet {
  constructor({ x, y, dir, speed = 7, isPlayer = true }) {
    this.x = x;
    this.y = y;
    this.dir = dir;
    this.speed = speed;
    this.isPlayer = isPlayer;
    this.radius = 4;
    this.active = true;
  }

  update() {
    const vec = DIRS[this.dir] || DIRS.up;
    this.x += vec.x * this.speed;
    this.y += vec.y * this.speed;
  }

  draw(ctx) {
    ctx.save();
    ctx.fillStyle = this.isPlayer ? '#ffe066' : '#ff6b6b';
    ctx.beginPath();
    ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

export class Tank {
  constructor({ x, y, size = 28, dir = 'up', speed = 2.5, hp = 1, isPlayer = true }) {
    this.x = x;
    this.y = y;
    this.size = size;
    this.dir = dir;
    this.speed = speed;
    this.hp = hp;
    this.isPlayer = isPlayer;
    this.cooldown = 0;
    this.alive = true;
  }

  canShoot() {
    return this.alive && this.cooldown <= 0;
  }

  shoot() {
    if (!this.canShoot()) return null;
    this.cooldown = this.isPlayer ? 18 : 45;
    const vec = DIRS[this.dir] || DIRS.up;
    const muzzleOffset = this.size * 0.6;
    return new Bullet({
      x: this.x + vec.x * muzzleOffset,
      y: this.y + vec.y * muzzleOffset,
      dir: this.dir,
      speed: this.isPlayer ? 7.5 : 5,
      isPlayer: this.isPlayer
    });
  }

  tick() {
    if (this.cooldown > 0) {
      this.cooldown -= 1;
    }
  }

  getRect() {
    const half = this.size / 2;
    return {
      left: this.x - half,
      right: this.x + half,
      top: this.y - half,
      bottom: this.y + half
    };
  }

  draw(ctx) {
    if (!this.alive) return;
    const vec = DIRS[this.dir] || DIRS.up;
    const half = this.size / 2;

    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.rotate(vec.angle);

    ctx.fillStyle = this.isPlayer ? '#74b816' : '#e03131';
    ctx.fillRect(-half, -half, this.size, this.size);

    ctx.fillStyle = this.isPlayer ? '#a9e34b' : '#ff8787';
    ctx.fillRect(-half + 4, -half + 4, this.size - 8, this.size - 8);

    ctx.fillStyle = '#f8f9fa';
    ctx.fillRect(-3, -half - 6, 6, 8);

    ctx.restore();
  }
}