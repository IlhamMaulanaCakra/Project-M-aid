// Entities: Player (CyberMaid), LightTrooper, HeavyTrooper, HoverDrone, BossCommander,
// Projectiles, ImpactFX, Particles, Destructibles, Pickups, Moving Platforms, Jump Pads
(function (global) {
  'use strict';

  const CM = (global.CyberMaid = global.CyberMaid || {});

  const GRAVITY = 1520;
  const MAX_FALL = 760;

  function aabbOverlap(a, b) {
    return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  }

  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  // ---------------------------------------------------------------------------
  // Physics solver shared by grounded humanoids (Player, Enemies, Boss)
  // ---------------------------------------------------------------------------
  function moveAndCollide(ent, dt, level, opts = {}) {
    const prevBottom = ent.y;
    const dropThrough = !!opts.dropThrough;

    // Horizontal motion
    ent.x += ent.vx * dt;
    ent.x = clamp(ent.x, level.bounds.minX + ent.w * 0.5, level.bounds.maxX - ent.w * 0.5);

    let box = ent.getHitbox();
    for (let i = 0; i < level.solids.length; i++) {
      const s = level.solids[i];
      if (!aabbOverlap(box, s)) continue;
      if (ent.vx > 0) {
        ent.x = s.x - ent.w * 0.5;
        ent.vx = 0;
        ent.hitWall = 1;
      } else if (ent.vx < 0) {
        ent.x = s.x + s.w + ent.w * 0.5;
        ent.vx = 0;
        ent.hitWall = -1;
      }
      box = ent.getHitbox();
    }

    // Vertical motion
    ent.wasGrounded = ent.grounded;
    ent.grounded = false;
    ent.standingPlatform = null;

    ent.y += ent.vy * dt;
    box = ent.getHitbox();

    // Solid platforms & walls
    for (let i = 0; i < level.solids.length; i++) {
      const s = level.solids[i];
      if (!aabbOverlap(box, s)) continue;
      if (ent.vy >= 0 && prevBottom <= s.y + 14) {
        ent.y = s.y;
        ent.vy = 0;
        ent.grounded = true;
      } else if (ent.vy < 0 && prevBottom - ent.h >= s.y + s.h - 14) {
        ent.y = s.y + s.h + ent.h;
        ent.vy = 0;
      } else if (ent.vy >= 0) {
        ent.y = s.y;
        ent.vy = 0;
        ent.grounded = true;
      }
      box = ent.getHitbox();
    }

    // One-way catwalks / energy bridges
    if (!dropThrough && ent.vy >= 0) {
      for (let i = 0; i < level.oneWays.length; i++) {
        const p = level.oneWays[i];
        if (box.x + box.w <= p.x + 2 || box.x >= p.x + p.w - 2) continue;
        if (prevBottom <= p.y + 10 && ent.y >= p.y) {
          ent.y = p.y;
          ent.vy = 0;
          ent.grounded = true;
          box = ent.getHitbox();
        }
      }
    }

    // Moving hover platforms (one-way top)
    if (!dropThrough && ent.vy >= 0) {
      for (let i = 0; i < level.movingPlatforms.length; i++) {
        const mp = level.movingPlatforms[i];
        if (box.x + box.w <= mp.x + 2 || box.x >= mp.x + mp.w - 2) continue;
        if (prevBottom <= mp.prevY + 12 && ent.y >= mp.y - 2) {
          ent.y = mp.y;
          ent.vy = 0;
          ent.grounded = true;
          ent.standingPlatform = mp;
          box = ent.getHitbox();
        }
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Moving Hover Platform
  // ---------------------------------------------------------------------------
  class MovingPlatform {
    constructor(cfg) {
      this.baseX = cfg.x;
      this.baseY = cfg.y;
      this.x = cfg.x;
      this.y = cfg.y;
      this.prevX = cfg.x;
      this.prevY = cfg.y;
      this.dx = 0;
      this.dy = 0;
      this.w = cfg.w || 112;
      this.h = cfg.h || 24;
      this.rangeX = cfg.rangeX || 0;
      this.rangeY = cfg.rangeY || 0;
      this.speed = cfg.speed || 1.2;
      this.phase = cfg.phase || 0;
      this.t = this.phase;
      this.setName = cfg.setName || 'rooftop';
      this.sliceName = cfg.sliceName || 'hover_plat';
    }

    update(dt) {
      this.prevX = this.x;
      this.prevY = this.y;
      this.t += dt * this.speed;
      this.x = this.baseX + Math.sin(this.t) * this.rangeX;
      this.y = this.baseY + Math.cos(this.t) * this.rangeY + Math.sin(this.t * 3.1) * 1.5;
      this.dx = this.x - this.prevX;
      this.dy = this.y - this.prevY;
    }

    draw(ctx, assets, debug) {
      const drawH = this.setName === 'ship' ? 48 : 54;
      assets.drawTile(ctx, this.setName, this.sliceName, this.x - 4, this.y - 4, this.w + 8, drawH);
      if (debug) {
        ctx.strokeStyle = '#48e5ff';
        ctx.strokeRect(this.x, this.y, this.w, this.h);
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Destructible Prop (Crates, Barrels, Vending Machines, Explosive Energy Cells)
  // ---------------------------------------------------------------------------
  class Destructible {
    constructor(cfg) {
      this.x = cfg.x;
      this.y = cfg.y; // bottom Y
      this.w = cfg.w || 46;
      this.h = cfg.h || 46;
      this.hp = cfg.hp || 28;
      this.maxHp = this.hp;
      this.setName = cfg.setName;
      this.sliceName = cfg.sliceName;
      this.explosive = !!cfg.explosive;
      this.drop = cfg.drop || 'random'; // 'hp', 'coolant', 'score', 'random'
      this.alive = true;
      this.flashTimer = 0;
    }

    getHitbox() {
      return { x: this.x, y: this.y - this.h, w: this.w, h: this.h };
    }

    takeDamage(dmg, game) {
      if (!this.alive) return;
      this.hp -= dmg;
      this.flashTimer = 0.08;
      game.audio.playHit(false);
      game.spawnParticles(this.x + this.w * 0.5, this.y - this.h * 0.5, this.explosive ? '#48e5ff' : '#ffbe55', 6);
      if (this.hp <= 0) {
        this.alive = false;
        const cx = this.x + this.w * 0.5;
        const cy = this.y - this.h * 0.5;
        game.addScore(this.explosive ? 150 : 75, cx, cy - 16);
        if (this.explosive) {
          game.audio.playExplosion(true);
          game.addShake(9);
          game.spawnImpact(2, cx, cy, 0.72);
          game.spawnParticles(cx, cy, '#48e5ff', 20);
          game.spawnParticles(cx, cy, '#ffae3b', 14);
          // Splash damage to nearby enemies!
          game.damageEnemiesInRadius(cx, cy, 130, 85);
        } else {
          game.audio.playExplosion(false);
          game.addShake(3.5);
          game.spawnParticles(cx, cy, '#c7a477', 12);
          game.spawnParticles(cx, cy, '#ff8e3c', 8);
        }
        // Spawn pickup
        let dropType = this.drop;
        if (dropType === 'random') {
          const r = Math.random();
          if (game.player.hp < game.player.maxHp * 0.75 && r < 0.55) dropType = 'hp';
          else if (r < 0.75) dropType = 'coolant';
          else dropType = 'hp';
        }
        if (dropType !== 'none') {
          game.pickups.push(new Pickup(cx, cy, dropType));
        }
      }
    }

    update(dt) {
      if (this.flashTimer > 0) this.flashTimer -= dt;
    }

    draw(ctx, assets, debug) {
      if (!this.alive) return;
      ctx.save();
      if (this.flashTimer > 0) ctx.filter = 'brightness(1.9)';
      assets.drawTile(ctx, this.setName, this.sliceName, this.x, this.y - this.h, this.w, this.h);
      ctx.restore();
      if (this.explosive) {
        const pulse = 0.25 + Math.sin(performance.now() * 0.008) * 0.15;
        ctx.save();
        ctx.fillStyle = `rgba(72, 229, 255, ${pulse})`;
        ctx.fillRect(this.x + 6, this.y - this.h + 10, this.w - 12, this.h - 20);
        ctx.restore();
      }
      if (debug) {
        const b = this.getHitbox();
        ctx.strokeStyle = '#ffae3b';
        ctx.strokeRect(b.x, b.y, b.w, b.h);
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Collectible Pickup (Cyber-Tea HP / Overcharge Coolant / Energy Core)
  // ---------------------------------------------------------------------------
  class Pickup {
    constructor(x, y, kind = 'hp') {
      this.x = x;
      this.y = y;
      this.vx = (Math.random() - 0.5) * 90;
      this.vy = -240;
      this.w = 20;
      this.h = 20;
      this.kind = kind; // 'hp' | 'coolant' | 'score'
      this.life = 14;
      this.t = Math.random() * 6;
      this.alive = true;
    }

    getHitbox() {
      return { x: this.x - 10, y: this.y - 20, w: 20, h: 20 };
    }

    update(dt, level, player, game) {
      this.t += dt;
      this.life -= dt;
      if (this.life <= 0) {
        this.alive = false;
        return;
      }
      this.vy = Math.min(MAX_FALL, this.vy + GRAVITY * 0.7 * dt);
      this.vx *= 0.96;
      moveAndCollide(this, dt, level);
      if (this.grounded) this.vx *= 0.8;

      if (aabbOverlap(this.getHitbox(), player.getHitbox())) {
        this.alive = false;
        game.audio.playPickup();
        if (this.kind === 'hp') {
          const heal = 30;
          player.hp = Math.min(player.maxHp, player.hp + heal);
          game.spawnFloatingText(this.x, this.y - 24, '+30 HP', '#5effa8');
        } else if (this.kind === 'coolant') {
          player.heat = 0;
          player.overheated = false;
          player.overheatTimer = 0;
          player.overchargeTimer = 6.0;
          game.spawnFloatingText(this.x, this.y - 24, 'COOLANT OVERCHARGE!', '#48e5ff');
        } else {
          game.addScore(250, this.x, this.y - 24);
        }
        game.spawnParticles(this.x, this.y - 10, this.kind === 'hp' ? '#5effa8' : '#48e5ff', 10);
      }
    }

    draw(ctx) {
      const bob = Math.sin(this.t * 6) * 3;
      const cx = Math.round(this.x);
      const cy = Math.round(this.y - 11 + bob);
      const blink = this.life < 3 && Math.floor(this.life * 10) % 2 === 0;
      if (blink) return;

      ctx.save();
      if (this.kind === 'hp') {
        // Glowing emerald Cyber-Tea / Med-Cell canister
        ctx.fillStyle = 'rgba(94, 255, 168, 0.25)';
        ctx.beginPath();
        ctx.arc(cx, cy, 13, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#182436';
        ctx.fillRect(cx - 8, cy - 8, 16, 16);
        ctx.strokeStyle = '#5effa8';
        ctx.lineWidth = 2;
        ctx.strokeRect(cx - 7, cy - 7, 14, 14);
        ctx.fillStyle = '#5effa8';
        ctx.fillRect(cx - 2, cy - 5, 4, 10);
        ctx.fillRect(cx - 5, cy - 2, 10, 4);
      } else {
        // Cyan Coolant / Overcharge Battery
        ctx.fillStyle = 'rgba(72, 229, 255, 0.28)';
        ctx.beginPath();
        ctx.arc(cx, cy, 13, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#13203a';
        ctx.fillRect(cx - 7, cy - 9, 14, 18);
        ctx.strokeStyle = '#48e5ff';
        ctx.lineWidth = 2;
        ctx.strokeRect(cx - 6, cy - 8, 12, 16);
        ctx.fillStyle = '#ff3db8';
        ctx.fillRect(cx - 3, cy - 4, 6, 8);
      }
      ctx.restore();
    }
  }

  // ---------------------------------------------------------------------------
  // Projectile & Impact Pool
  // ---------------------------------------------------------------------------
  class Projectile {
    constructor() {
      this.active = false;
    }

    init(cfg) {
      this.active = true;
      this.owner = cfg.owner; // 'player' | 'enemy'
      this.x = cfg.x;
      this.y = cfg.y;
      this.vx = cfg.vx;
      this.vy = cfg.vy || 0;
      this.facing = cfg.vx >= 0 ? 1 : -1;
      this.row = cfg.row; // bullets.png row: 0=player, 1=light, 2=heavy, 3=drone
      this.frames = cfg.frames; // array of frame indices in bullets[row]
      this.scale = cfg.scale || 0.28;
      this.scaleX = cfg.scaleX || this.scale;
      this.scaleY = cfg.scaleY || this.scale;
      this.w = cfg.w || 22;
      this.h = cfg.h || 12;
      this.damage = cfg.damage || 15;
      this.pierce = cfg.pierce || 0;
      this.splash = cfg.splash || 0;
      this.knockback = cfg.knockback || 120;
      this.life = cfg.life || 1.6;
      this.animTime = 0;
      this.hitIds = new Set();
      this.tier = cfg.tier || 0; // 0 normal, 1 spiral, 2 beam
      this.rotation = cfg.rotation || 0;
      this.canBreakShield = !!cfg.canBreakShield;
    }

    getHitbox() {
      return { x: this.x - this.w * 0.5, y: this.y - this.h * 0.5, w: this.w, h: this.h };
    }

    update(dt, level, game) {
      if (!this.active) return;
      this.x += this.vx * dt;
      this.y += this.vy * dt;
      this.life -= dt;
      this.animTime += dt;
      if (this.life <= 0) {
        this.active = false;
        return;
      }

      // Beam leaves glowing trail particles
      if (this.owner === 'player' && this.tier >= 1 && Math.random() < 0.7) {
        game.spawnParticles(this.x, this.y, this.tier === 2 ? '#ff6ee0' : '#d24dff', 1, 0.2);
      }

      const hb = this.getHitbox();

      // Solid wall collision
      for (let i = 0; i < level.solids.length; i++) {
        if (aabbOverlap(hb, level.solids[i])) {
          this.detonate(game);
          return;
        }
      }

      // Crouch-cover barriers block enemy horizontal shots and player low shots when hitting the cover box directly
      for (let i = 0; i < level.covers.length; i++) {
        const c = level.covers[i];
        if (aabbOverlap(hb, c)) {
          // Charged piercing beams punch straight through cover!
          if (this.owner === 'player' && this.tier === 2) continue;
          this.detonate(game);
          return;
        }
      }

      if (this.owner === 'player') {
        // Destructibles
        for (let i = 0; i < level.destructibles.length; i++) {
          const d = level.destructibles[i];
          if (!d.alive || this.hitIds.has(d)) continue;
          if (aabbOverlap(hb, d.getHitbox())) {
            this.hitIds.add(d);
            d.takeDamage(this.damage, game);
            if (this.pierce > 0) {
              this.pierce--;
              game.spawnImpact(this.row, this.x, this.y, this.scale * 1.15);
            } else {
              this.detonate(game);
              return;
            }
          }
        }

        // Enemies & Boss
        for (let i = 0; i < game.enemies.length; i++) {
          const e = game.enemies[i];
          if (!e.alive || e.dying || this.hitIds.has(e)) continue;
          if (aabbOverlap(hb, e.getHitbox())) {
            this.hitIds.add(e);
            const hitResult = e.takeDamage(this.damage, this.facing * this.knockback, this, game);
            if (hitResult === 'blocked') {
              game.spawnImpact(0, this.x, this.y, 0.22);
              game.spawnParticles(this.x, this.y, '#48e5ff', 6);
              this.active = false;
              return;
            }
            if (this.tier === 2) {
              game.triggerHitstop(0.055);
              game.addShake(6.5);
            } else if (this.tier === 1) {
              game.triggerHitstop(0.025);
              game.addShake(3.2);
            }
            if (this.pierce > 0) {
              this.pierce--;
              game.spawnImpact(this.row, this.x, this.y, this.scale * 1.25);
            } else {
              this.detonate(game);
              return;
            }
          }
        }
      } else {
        // Enemy projectile vs Player
        const p = game.player;
        if (p.alive && aabbOverlap(hb, p.getHitbox())) {
          p.takeDamage(this.damage, this.facing * this.knockback, game);
          this.detonate(game);
          return;
        }
      }
    }

    detonate(game) {
      this.active = false;
      const fxScale = this.row === 2 ? 0.45 : (this.tier === 2 ? 0.46 : this.scale * 1.2);
      game.spawnImpact(this.row, this.x, this.y, fxScale);
      if (this.splash > 0) {
        game.audio.playExplosion(false);
        game.addShake(5);
        game.spawnParticles(this.x, this.y, '#ff9a3c', 12);
        const p = game.player;
        if (p.alive) {
          const pb = p.getHitbox();
          const px = pb.x + pb.w * 0.5;
          const py = pb.y + pb.h * 0.5;
          const dist = Math.hypot(px - this.x, py - this.y);
          if (dist < this.splash) {
            p.takeDamage(Math.round(this.damage * 0.75), (px >= this.x ? 1 : -1) * 200, game);
          }
        }
      }
    }

    draw(ctx, assets, debug) {
      if (!this.active) return;
      const idx = this.frames[Math.floor(this.animTime * 16) % this.frames.length];
      assets.drawBullet(ctx, this.row, idx, this.x, this.y, this.scale, this.facing, {
        scaleX: this.scaleX,
        scaleY: this.scaleY,
        rotation: this.rotation,
      });
      if (debug) {
        const hb = this.getHitbox();
        ctx.strokeStyle = this.owner === 'player' ? '#ff3db8' : '#ff9f43';
        ctx.strokeRect(hb.x, hb.y, hb.w, hb.h);
      }
    }
  }

  class ImpactFX {
    constructor(row, x, y, scale, kind = 'impact', facing = 1) {
      this.row = row;
      this.x = x;
      this.y = y;
      this.scale = scale;
      this.facing = facing;
      this.t = 0;
      this.alive = true;
      // Map each row's muzzle flash and impact frame indices from bullets.png
      const map = {
        0: { muzzle: [0, 1, 2], impact: [7, 8, 9, 10] },
        1: { muzzle: [0, 1],    impact: [6, 7, 8, 9] },
        2: { muzzle: [0, 1, 2], impact: [7, 8, 9, 10] },
        3: { muzzle: [0, 1],    impact: [6, 7, 8] },
      };
      this.frames = (map[row] && map[row][kind]) || [0];
      this.fps = kind === 'muzzle' ? 24 : 18;
    }

    update(dt) {
      this.t += dt;
      if (Math.floor(this.t * this.fps) >= this.frames.length) {
        this.alive = false;
      }
    }

    draw(ctx, assets) {
      if (!this.alive) return;
      const idx = this.frames[Math.min(this.frames.length - 1, Math.floor(this.t * this.fps))];
      assets.drawBullet(ctx, this.row, idx, this.x, this.y, this.scale, this.facing, {
        additive: true,
      });
    }
  }

  // ---------------------------------------------------------------------------
  // Player: Victorian Cybermaid ("CYBER M'AID")
  // ---------------------------------------------------------------------------
  class Player {
    constructor(x, y) {
      this.x = x;
      this.y = y; // foot bottom Y
      this.vx = 0;
      this.vy = 0;
      this.w = 34;
      this.standH = 74;
      this.crouchH = 44;
      this.h = this.standH;
      this.facing = 1;

      this.maxHp = 100;
      this.hp = 100;
      this.alive = true;

      // Grounding, jump & ladder
      this.grounded = false;
      this.wasGrounded = false;
      this.coyoteTimer = 0;
      this.jumpBuffer = 0;
      this.dropThroughTimer = 0;
      this.onLadder = false;
      this.landTimer = 0;
      this.standingPlatform = null;

      // Dash (Mega Man X feel)
      this.dashTimer = 0;
      this.dashCooldown = 0;
      this.dashAirUsed = false;
      this.dashDir = 1;
      this.afterimages = [];

      // Crouch & Combat
      this.crouching = false;
      this.fireCooldown = 0;
      this.fireAnimTimer = 0;
      this.fireAnimTier = 0;
      this.chargeTime = 0;
      this.wasFireHeld = false;

      // Barrel Heat & Smoke Venting
      this.heat = 0;
      this.overheated = false;
      this.overheatTimer = 0;
      this.ventSmokeTimer = 0;
      this.overchargeTimer = 0;

      // Hurt / I-Frames
      this.invulnTimer = 0;
      this.hurtTimer = 0;
      this.hitFlash = 0;

      // Animation state
      this.animRow = 0;
      this.animCol = 0;
      this.animTime = 0;
      this.stridePhase = 0;
      this.runRampTimer = 0;
      this.lastFootCol = -1;
      this.scale = 0.86;
      this.muzzle = { x: x + 36, y: y - 42 };
    }

    getHitbox() {
      return {
        x: this.x - this.w * 0.5,
        y: this.y - this.h,
        w: this.w,
        h: this.h,
      };
    }

    computeMuzzle() {
      const mx = this.x + this.facing * (this.crouching ? 44 : 48);
      const my = this.y - (this.crouching ? 27 : 44);
      this.muzzle.x = mx;
      this.muzzle.y = my;
      return this.muzzle;
    }

    takeDamage(dmg, knockX, game) {
      if (!this.alive || this.invulnTimer > 0) return;
      this.hp = Math.max(0, this.hp - dmg);
      this.invulnTimer = 1.05;
      this.hurtTimer = 0.28;
      this.hitFlash = 0.14;
      this.dashTimer = 0;
      this.onLadder = false;
      this.vx = knockX || -this.facing * 230;
      this.vy = -270;
      this.grounded = false;
      game.audio.playPlayerHurt();
      game.addShake(7);
      game.triggerHitstop(0.045);
      game.spawnParticles(this.x, this.y - this.h * 0.5, '#ff4757', 12);
      game.resetCombo();

      if (this.hp <= 0) {
        this.alive = false;
        game.audio.playExplosion(true);
        game.spawnImpact(0, this.x, this.y - 36, 0.55);
      }
    }

    update(dt, input, level, game) {
      if (!this.alive) return;

      // Ride moving platform cleanly
      if (this.standingPlatform) {
        this.x += this.standingPlatform.dx;
        this.y += this.standingPlatform.dy;
      }

      // Timers
      if (this.invulnTimer > 0) this.invulnTimer -= dt;
      if (this.hurtTimer > 0) this.hurtTimer -= dt;
      if (this.hitFlash > 0) this.hitFlash -= dt;
      if (this.fireCooldown > 0) this.fireCooldown -= dt;
      if (this.fireAnimTimer > 0) this.fireAnimTimer -= dt;
      if (this.dashCooldown > 0) this.dashCooldown -= dt;
      if (this.dropThroughTimer > 0) this.dropThroughTimer -= dt;
      if (this.landTimer > 0) this.landTimer -= dt;
      if (this.overchargeTimer > 0) this.overchargeTimer -= dt;
      if (this.ventSmokeTimer > 0) this.ventSmokeTimer -= dt;

      // Update dash afterimages
      for (let i = this.afterimages.length - 1; i >= 0; i--) {
        this.afterimages[i].life -= dt;
        if (this.afterimages[i].life <= 0) this.afterimages.splice(i, 1);
      }

      // Heat cooling & overheat recovery
      if (this.overheated) {
        this.overheatTimer -= dt;
        this.heat = Math.max(0, (this.overheatTimer / 1.05) * 100);
        if (Math.random() < 0.45) {
          const m = this.computeMuzzle();
          game.spawnSmoke(m.x, m.y - 4);
        }
        if (this.overheatTimer <= 0) {
          this.overheated = false;
          this.heat = 0;
        }
      } else if (!input.fire && this.fireCooldown <= 0) {
        const coolRate = this.overchargeTimer > 0 ? 75 : 38;
        if (this.heat > 58 && this.ventSmokeTimer <= 0) {
          this.ventSmokeTimer = 0.28;
        }
        this.heat = Math.max(0, this.heat - coolRate * dt);
      }

      if (this.ventSmokeTimer > 0 && Math.random() < 0.35) {
        const m = this.computeMuzzle();
        game.spawnSmoke(m.x, m.y - 4);
      }

      // Jump buffer & coyote time
      if (input.jumpPressed) this.jumpBuffer = 0.12;
      else if (this.jumpBuffer > 0) this.jumpBuffer -= dt;

      if (this.grounded) {
        this.coyoteTimer = 0.11;
        this.dashAirUsed = false;
      } else if (this.coyoteTimer > 0) {
        this.coyoteTimer -= dt;
      }

      // Ladder detection
      const hb = this.getHitbox();
      let touchingLadder = null;
      for (let i = 0; i < level.ladders.length; i++) {
        const lad = level.ladders[i];
        if (aabbOverlap(hb, lad)) {
          touchingLadder = lad;
          break;
        }
      }

      if (this.hurtTimer <= 0) {
        // Enter ladder
        if (touchingLadder && !this.onLadder && (input.up || (input.down && !this.grounded))) {
          this.onLadder = true;
          this.dashTimer = 0;
          this.vx = 0;
          this.vy = 0;
          this.x = touchingLadder.x + touchingLadder.w * 0.5;
        }

        if (this.onLadder) {
          if (!touchingLadder || input.jumpPressed) {
            this.onLadder = false;
            if (input.jumpPressed) {
              this.vy = -510;
              game.audio.playJump();
            }
          } else {
            this.crouching = false;
            this.h = this.standH;
            this.vx = (input.right ? 1 : 0) * 110 - (input.left ? 1 : 0) * 110;
            this.vy = (input.down ? 1 : 0) * 210 - (input.up ? 1 : 0) * 210;
            if (input.left) this.facing = -1;
            if (input.right) this.facing = 1;
            this.x += this.vx * dt;
            this.y += this.vy * dt;
            this.grounded = false;
          }
        } else {
          // Normal & Dash platforming controls
          const moveDir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
          if (moveDir !== 0 && this.dashTimer <= 0) {
            this.facing = moveDir;
          }

          // Trigger Cyber-Dash (Shift or K press)
          if (input.dashPressed && this.dashCooldown <= 0 && (this.grounded || !this.dashAirUsed)) {
            this.dashTimer = 0.21;
            this.dashCooldown = 0.34;
            this.dashDir = moveDir !== 0 ? moveDir : this.facing;
            this.facing = this.dashDir;
            if (!this.grounded) this.dashAirUsed = true;
            this.vy = Math.min(0, this.vy);
            this.crouching = false;
            this.h = this.standH;
            game.audio.playDash();
            game.spawnParticles(this.x - this.facing * 12, this.y - 18, '#ff3db8', 8);
          }

          // Crouch state (grounded & not dashing)
          this.crouching = this.grounded && input.down && this.dashTimer <= 0;
          this.h = this.crouching ? this.crouchH : this.standH;

          // Drop through one-way platforms (Down + Jump)
          if (this.crouching && input.jumpPressed) {
            this.dropThroughTimer = 0.22;
            this.jumpBuffer = 0;
            this.y += 4;
            this.grounded = false;
            this.crouching = false;
            this.h = this.standH;
          }

          // Horizontal velocity
          if (this.dashTimer > 0) {
            this.dashTimer -= dt;
            this.vx = this.dashDir * 560;
            this.vy = 0;
            if (Math.random() < 0.7) {
              this.afterimages.push({
                x: this.x, y: this.y, row: 2, col: this.animCol,
                facing: this.facing, life: 0.14, maxLife: 0.14,
              });
            }
          } else {
            const sprinting = input.dashHeld && !this.crouching;
            const maxSpeed = this.crouching ? 0 : (sprinting ? 355 : 250);
            const targetVx = moveDir * maxSpeed;
            const accel = this.grounded ? 2600 : 1750;
            if (this.vx < targetVx) this.vx = Math.min(targetVx, this.vx + accel * dt);
            else if (this.vx > targetVx) this.vx = Math.max(targetVx, this.vx - accel * dt);
          }

          // Execute buffered Jump (including Dash-Jump momentum carry!)
          if (this.jumpBuffer > 0 && this.coyoteTimer > 0) {
            this.vy = -595;
            if (this.dashTimer > 0) {
              this.dashTimer = 0;
              this.vx = this.dashDir * 440;
            }
            this.grounded = false;
            this.coyoteTimer = 0;
            this.jumpBuffer = 0;
            this.crouching = false;
            this.h = this.standH;
            game.audio.playJump();
            game.spawnParticles(this.x, this.y, '#c8d6ff', 5);
          }

          // Variable jump height cut on early release
          if (!input.jump && this.vy < -200) {
            this.vy *= 0.56;
          }

          // Gravity
          if (this.dashTimer <= 0) {
            this.vy = Math.min(MAX_FALL, this.vy + GRAVITY * dt);
          }

          moveAndCollide(this, dt, level, { dropThrough: this.dropThroughTimer > 0 });

          // Landing dust & squat recovery
          if (!this.wasGrounded && this.grounded) {
            this.landTimer = 0.1;
            game.audio.playLand();
            game.spawnParticles(this.x, this.y, '#aeb8d8', 5);
          }
        }

        // Jump Pads & Steaming Subway Vents!
        const curBox = this.getHitbox();
        for (let i = 0; i < level.jumpPads.length; i++) {
          const pad = level.jumpPads[i];
          if (aabbOverlap(curBox, pad) && this.vy >= -80) {
            this.vy = -(pad.power || 790);
            this.grounded = false;
            this.coyoteTimer = 0;
            this.onLadder = false;
            this.dashAirUsed = false;
            pad.pulse = 0.25;
            game.audio.playBouncePad();
            game.spawnParticles(pad.x + pad.w * 0.5, pad.y, pad.color || '#d8f3ff', 12);
          }
        }

        // Laser Cannon Fire + Charge System
        this._updateWeapon(dt, input, game);
      } else {
        // Knockback during hurt state
        this.vy = Math.min(MAX_FALL, this.vy + GRAVITY * dt);
        this.vx *= 0.94;
        moveAndCollide(this, dt, level);
        this.chargeTime = 0;
        game.audio.stopChargeHum();
      }

      // Pit fall safety
      if (this.y > level.height + 110) {
        this.takeDamage(25, 0, game);
        if (this.alive) {
          this.x = level.lastSafeX || level.spawn.x;
          this.y = level.lastSafeY || level.spawn.y;
          this.vx = 0;
          this.vy = 0;
        }
      } else if (this.grounded && !this.standingPlatform) {
        level.lastSafeX = this.x;
        level.lastSafeY = this.y;
      }

      this.computeMuzzle();
      this._updateAnimation(dt, input, game);
    }

    _updateWeapon(dt, input, game) {
      if (this.overheated) {
        this.chargeTime = 0;
        game.audio.stopChargeHum();
        return;
      }

      const fireDown = input.fire;
      if (input.firePressed && this.fireCooldown <= 0) {
        // Immediate snappy tap shot!
        this._fireShot(0, game);
        this.chargeTime = 0;
      } else if (fireDown) {
        this.chargeTime += dt * (this.overchargeTimer > 0 ? 1.55 : 1.0);
        const ratio = clamp((this.chargeTime - 0.14) / 0.82, 0, 1);
        game.audio.updateChargeHum(ratio);
        if (ratio > 0.2 && Math.random() < 0.55) {
          const m = this.computeMuzzle();
          const ang = Math.random() * Math.PI * 2;
          const dist = 16 + Math.random() * 14;
          game.particles.push({
            x: m.x + Math.cos(ang) * dist,
            y: m.y + Math.sin(ang) * dist,
            vx: -Math.cos(ang) * 90,
            vy: -Math.sin(ang) * 90,
            size: ratio >= 1 ? 3.5 : 2.5,
            color: ratio >= 1 ? '#ff74df' : '#ff3db8',
            life: 0.16, maxLife: 0.16, gravity: 0,
          });
        }
      } else if (this.wasFireHeld && !fireDown) {
        // Release charged shot!
        game.audio.stopChargeHum();
        if (this.chargeTime >= 0.92) {
          this._fireShot(2, game);
        } else if (this.chargeTime >= 0.38) {
          this._fireShot(1, game);
        }
        this.chargeTime = 0;
      }
      this.wasFireHeld = fireDown;
    }

    _fireShot(tier, game) {
      const m = this.computeMuzzle();
      this.fireAnimTier = tier;
      this.fireAnimTimer = tier === 2 ? 0.38 : tier === 1 ? 0.28 : 0.18;
      this.fireCooldown = tier === 2 ? 0.28 : tier === 1 ? 0.18 : 0.13;

      const heatMul = this.overchargeTimer > 0 ? 0.35 : 1.0;
      const heatAdd = (tier === 2 ? 34 : tier === 1 ? 20 : 8) * heatMul;
      this.heat = Math.min(100, this.heat + heatAdd);
      if (this.heat >= 100) {
        this.overheated = true;
        this.overheatTimer = 1.05;
        game.audio.playOverheat();
        game.spawnFloatingText(this.x, this.y - this.h - 14, 'VENTING!', '#ff9f43');
      }

      game.audio.playLaser(tier);
      game.spawnImpact(0, m.x + this.facing * 8, m.y, tier === 2 ? 0.42 : tier === 1 ? 0.32 : 0.24, 'muzzle', this.facing);

      if (tier === 0) {
        game.spawnProjectile({
          owner: 'player',
          x: m.x + this.facing * 10,
          y: m.y,
          vx: this.facing * 790,
          row: 0,
          frames: [3],
          scale: 0.27,
          w: 36, h: 16,
          damage: 18,
          pierce: 0,
          knockback: 110,
          tier: 0,
        });
      } else if (tier === 1) {
        // Spiral Charge Pulse
        game.addShake(3);
        if (!this.grounded) this.vx -= this.facing * 65;
        game.spawnProjectile({
          owner: 'player',
          x: m.x + this.facing * 14,
          y: m.y,
          vx: this.facing * 860,
          row: 0,
          frames: [4],
          scale: 0.36,
          w: 52, h: 26,
          damage: 44,
          pierce: 1,
          knockback: 210,
          tier: 1,
          canBreakShield: true,
        });
      } else {
        // Overdrive Piercing Magenta Laser Beam!
        game.addShake(6.5);
        game.triggerHitstop(0.032);
        this.vx -= this.facing * (this.grounded ? 155 : 120);
        game.spawnProjectile({
          owner: 'player',
          x: m.x + this.facing * 28,
          y: m.y,
          vx: this.facing * 1050,
          row: 0,
          frames: [6, 5],
          scaleX: 0.72,
          scaleY: 0.44,
          w: 110, h: 36,
          damage: 90,
          pierce: 6,
          knockback: 310,
          tier: 2,
          life: 1.1,
          canBreakShield: true,
        });
      }
    }

    _updateAnimation(dt, input, game) {
      this.animTime += dt;

      if (this.hurtTimer > 0) {
        this.animRow = 5;
        this.animCol = this.hurtTimer > 0.16 ? 3 : 4;
        this.runRampTimer = 0;
        return;
      }

      if (this.crouching) {
        this.animRow = 5;
        this.animCol = this.fireAnimTimer > 0 ? 2 : (Math.floor(this.animTime * 4) % 2);
        this.runRampTimer = 0;
        return;
      }

      if (this.overheated || (this.ventSmokeTimer > 0 && Math.abs(this.vx) < 20 && this.grounded && this.fireAnimTimer <= 0)) {
        // Use the smoking-barrel sprite in Row 4 Frame 4!
        this.animRow = 4;
        this.animCol = 4;
        return;
      }

      if (this.fireAnimTimer > 0 && (this.grounded || this.fireAnimTier >= 1)) {
        // Row 4: Firing laser cannon + magenta recoil/muzzle flash!
        const total = this.fireAnimTier === 2 ? 0.38 : this.fireAnimTier === 1 ? 0.28 : 0.18;
        const p = 1 - this.fireAnimTimer / total;
        this.animRow = 4;
        if (p < 0.22) this.animCol = 1;
        else if (p < 0.46) this.animCol = 2;
        else if (p < 0.72) this.animCol = 3;
        else if (p < 0.88) this.animCol = 4;
        else this.animCol = 5;
        return;
      }

      if (this.onLadder) {
        this.animRow = 3;
        this.animCol = Math.abs(this.vy) > 5 ? (Math.floor(this.animTime * 8) % 2) : 0;
        return;
      }

      if (!this.grounded) {
        this.animRow = 3;
        if (this.vy < -140) this.animCol = 1;
        else if (this.vy < 80) this.animCol = 2;
        else this.animCol = 3;
        return;
      }

      if (this.landTimer > 0) {
        this.animRow = 3;
        this.animCol = 4;
        return;
      }

      if (this.dashTimer > 0) {
        this.animRow = 2;
        this.animCol = Math.floor(this.animTime * 18) % 6;
        return;
      }

      const speed = Math.abs(this.vx);
      if (speed > 18) {
        // Track continuous movement time so start-up / deceleration smoothly uses the bouncy Walk cycle (Row 1),
        // then smoothly shifts into the expressive Run cycle (Row 2) at brisk cruise/sprint speeds!
        this.runRampTimer = Math.min(1, this.runRampTimer + dt);
        // Distance-synced stride phase (prevents feet from ever sliding/ice-skating!)
        this.stridePhase += (speed / 23.5) * dt;
        const col = Math.floor(this.stridePhase) % 6;

        const useRun = input.dashHeld || (speed > 205 && this.runRampTimer > 0.14);
        this.animRow = useRun ? 2 : 1;
        this.animCol = col;

        // Crisp micro footstep dust puff on stride plant frames while running
        if (useRun && game && col !== this.lastFootCol && (col === 0 || col === 3)) {
          game.particles.push({
            x: this.x - this.facing * 8,
            y: this.y - 2,
            vx: -this.facing * (28 + Math.random() * 25),
            vy: -14 - Math.random() * 18,
            size: 2.5,
            color: 'rgba(205, 218, 245, 0.72)',
            life: 0.22,
            maxLife: 0.22,
            gravity: 30,
          });
        }
        this.lastFootCol = col;
      } else {
        this.runRampTimer = 0;
        this.lastFootCol = -1;
        this.animRow = 0; // Idle breathing
        this.animCol = Math.floor(this.animTime * 5.5) % 6;
      }
    }

    draw(ctx, assets, debug) {
      if (!this.alive) return;

      // Dash magenta silhouette afterimages
      for (let i = 0; i < this.afterimages.length; i++) {
        const g = this.afterimages[i];
        assets.drawSprite(ctx, 'player_maid', g.row, g.col, g.x, g.y, this.scale, g.facing, {
          alpha: (g.life / g.maxLife) * 0.35,
          flashWhite: true,
        });
      }

      // Crisp translucent/white damage pulse on invulnerability (never vanishes completely!)
      const invulnPulse = this.invulnTimer > 0 && Math.floor(this.invulnTimer * 18) % 2 === 0;
      const spriteAlpha = invulnPulse ? 0.52 : 1.0;
      const spriteFlash = this.hitFlash > 0 || invulnPulse;
      assets.drawSprite(ctx, 'player_maid', this.animRow, this.animCol, this.x, this.y, this.scale, this.facing, {
        alpha: spriteAlpha,
        flashWhite: spriteFlash,
        debug,
      });

      // Cannon Charge Aura glow around muzzle
      if (this.chargeTime > 0.16 && !this.overheated) {
        const ratio = clamp((this.chargeTime - 0.16) / 0.78, 0, 1);
        const m = this.computeMuzzle();
        const r = 7 + ratio * 15 + Math.sin(performance.now() * 0.035) * 2.5;
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const grad = ctx.createRadialGradient(m.x, m.y, 1, m.x, m.y, r);
        grad.addColorStop(0, '#ffffff');
        grad.addColorStop(0.45, ratio >= 1 ? '#ff74ef' : '#ff3db8');
        grad.addColorStop(1, 'rgba(255, 61, 184, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(m.x, m.y, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      if (debug) {
        const hb = this.getHitbox();
        ctx.strokeStyle = '#5effa8';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(hb.x, hb.y, hb.w, hb.h);
        // Active muzzle reticle
        const m = this.computeMuzzle();
        ctx.fillStyle = '#ff3db8';
        ctx.fillRect(m.x - 3, m.y - 3, 6, 6);
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Base Enemy Class
  // ---------------------------------------------------------------------------
  class Enemy {
    constructor(cfg) {
      this.x = cfg.x;
      this.y = cfg.y;
      this.spawnX = cfg.x;
      this.spawnY = cfg.y;
      this.vx = 0;
      this.vy = 0;
      this.w = cfg.w || 38;
      this.h = cfg.h || 74;
      this.facing = cfg.facing || -1;
      this.hp = cfg.hp || 50;
      this.maxHp = this.hp;
      this.scoreValue = cfg.scoreValue || 200;
      this.sheetKey = cfg.sheetKey;
      this.scale = cfg.scale || 0.4;
      this.knockResist = cfg.knockResist || 1.0;
      this.patrolDist = cfg.patrolDist || 140;

      this.alive = true;
      this.dying = false;
      this.deathTimer = 0;
      this.hitFlash = 0;
      this.hurtTimer = 0;
      this.grounded = false;
      this.wasGrounded = false;
      this.hitWall = 0;
      this.animRow = 0;
      this.animCol = 0;
      this.animTime = Math.random() * 4;
      this.isBoss = false;
    }

    getHitbox() {
      return { x: this.x - this.w * 0.5, y: this.y - this.h, w: this.w, h: this.h };
    }

    takeDamage(dmg, knockX, proj, game) {
      if (!this.alive || this.dying) return 'ignored';
      this.hp -= dmg;
      this.hitFlash = 0.1;
      this.hurtTimer = 0.14;
      this.vx += (knockX || 0) * this.knockResist;
      game.audio.playHit(this.knockResist < 0.5);
      game.spawnParticles(this.x, this.y - this.h * 0.55, '#ffae3b', 6);
      game.spawnFloatingText(this.x, this.y - this.h - 6, String(dmg), proj && proj.tier >= 1 ? '#ff74ef' : '#ffffff');

      if (this.hp <= 0) {
        this.hp = 0;
        this.dying = true;
        this.deathTimer = this.isBoss ? 1.5 : 0.42;
        this.vx = (knockX || 0) * 0.35;
        game.addScore(this.scoreValue, this.x, this.y - this.h - 16);
        game.audio.playExplosion(this.isBoss || this.maxHp >= 140);
        game.addShake(this.isBoss ? 14 : this.maxHp >= 140 ? 7 : 3.5);
        game.spawnImpact(this.maxHp >= 140 ? 2 : 1, this.x, this.y - this.h * 0.5, this.isBoss ? 0.85 : 0.44);
        game.spawnParticles(this.x, this.y - this.h * 0.5, '#ff8e3c', this.isBoss ? 36 : 14);
        if (!this.isBoss && Math.random() < 0.32) {
          game.pickups.push(new Pickup(this.x, this.y - 16, Math.random() < 0.65 ? 'hp' : 'coolant'));
        }
      }
      return 'hit';
    }

    drawHealthBar(ctx) {
      if (this.isBoss || this.dying || this.hp >= this.maxHp) return;
      const bw = 38;
      const bx = Math.round(this.x - bw * 0.5);
      const by = Math.round(this.y - this.h - 10);
      ctx.fillStyle = 'rgba(10, 12, 24, 0.85)';
      ctx.fillRect(bx - 1, by - 1, bw + 2, 6);
      ctx.fillStyle = '#ff4757';
      ctx.fillRect(bx, by, Math.round(bw * (this.hp / this.maxHp)), 4);
    }

    draw(ctx, assets, debug) {
      if (!this.alive) return;
      assets.drawSprite(ctx, this.sheetKey, this.animRow, this.animCol, this.x, this.y, this.scale, this.facing, {
        flashWhite: this.hitFlash > 0,
        alpha: this.dying ? Math.max(0.2, this.deathTimer / 0.42) : 1,
        debug,
      });
      this.drawHealthBar(ctx);
      if (debug) {
        const hb = this.getHitbox();
        ctx.strokeStyle = '#ff4757';
        ctx.strokeRect(hb.x, hb.y, hb.w, hb.h);
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Light Tactical Power Armor (Jetpack hopping + crouch-cover + 2-round bursts)
  // ---------------------------------------------------------------------------
  class LightTrooper extends Enemy {
    constructor(cfg) {
      super({
        ...cfg,
        w: 36, h: 76, hp: 56, scoreValue: 200,
        sheetKey: 'enemy_light', scale: 0.40, knockResist: 0.9,
      });
      this.state = 'patrol'; // patrol | alert | crouch | fire | jethop
      this.stateTimer = 0.8 + Math.random() * 0.8;
      this.fireCooldown = 1.0 + Math.random() * 0.6;
      this.burstLeft = 0;
      this.burstTimer = 0;
      this.jumpCooldown = 1.8;
      this.fireAnim = 0;
      this.crouching = false;
    }

    getHitbox() {
      const ch = this.crouching ? 48 : this.h;
      return { x: this.x - this.w * 0.5, y: this.y - ch, w: this.w, h: ch };
    }

    update(dt, level, player, game) {
      this.animTime += dt;
      if (this.hitFlash > 0) this.hitFlash -= dt;
      if (this.hurtTimer > 0) this.hurtTimer -= dt;
      if (this.fireAnim > 0) this.fireAnim -= dt;
      if (this.fireCooldown > 0) this.fireCooldown -= dt;
      if (this.jumpCooldown > 0) this.jumpCooldown -= dt;

      if (this.dying) {
        this.deathTimer -= dt;
        this.animRow = 5;
        this.animCol = this.deathTimer > 0.2 ? 3 : 4;
        this.vy = Math.min(MAX_FALL, this.vy + GRAVITY * dt);
        moveAndCollide(this, dt, level);
        if (this.deathTimer <= 0) this.alive = false;
        return;
      }

      const dx = player.x - this.x;
      const dy = player.y - this.y;
      const dist = Math.hypot(dx, dy);
      this.hitWall = 0;

      if (this.hurtTimer <= 0) {
        if (dist < 460 && Math.abs(dy) < 220 && player.alive) {
          this.facing = dx >= 0 ? 1 : -1;

          // Jetpack hop if player is elevated or trooper gets flanked closely!
          if (this.grounded && this.jumpCooldown <= 0 && (dy < -70 || Math.abs(dx) < 110)) {
            this.vy = -520;
            this.vx = (Math.abs(dx) < 110 ? -this.facing : this.facing) * 180;
            this.jumpCooldown = 2.6 + Math.random();
            this.crouching = false;
            game.spawnParticles(this.x, this.y - 12, '#ffae3b', 8);
          } else if (this.grounded) {
            // Check if near a cover barrier to take crouch cover between bursts!
            let nearCover = false;
            for (let i = 0; i < level.covers.length; i++) {
              const c = level.covers[i];
              if (Math.abs((c.x + c.w * 0.5) - this.x) < 58 && Math.abs(c.y + c.h - this.y) < 18) {
                nearCover = true;
                break;
              }
            }

            if (this.burstLeft > 0) {
              this.crouching = false;
              this.vx *= 0.82;
              this.burstTimer -= dt;
              if (this.burstTimer <= 0) {
                this._shoot(game);
                this.burstLeft--;
                this.burstTimer = 0.22;
              }
            } else if (this.fireCooldown <= 0 && Math.abs(dx) > 75) {
              this.burstLeft = 2;
              this.burstTimer = 0.08;
              this.fireCooldown = 1.65 + Math.random() * 0.65;
            } else if (nearCover && this.fireCooldown > 0.45) {
              this.crouching = true;
              this.vx = 0;
            } else {
              this.crouching = false;
              // Strafe/advance into comfortable mid-range
              if (Math.abs(dx) > 290) this.vx = this.facing * 145;
              else if (Math.abs(dx) < 165) this.vx = -this.facing * 120;
              else this.vx *= 0.85;
            }
          }
        } else {
          // Patrol back and forth
          this.crouching = false;
          this.vx = this.facing * 95;
          if (Math.abs(this.x - this.spawnX) > this.patrolDist) {
            this.facing = this.x > this.spawnX ? -1 : 1;
          }
        }
      } else {
        this.vx *= 0.9;
      }

      this.vy = Math.min(MAX_FALL, this.vy + GRAVITY * dt);
      moveAndCollide(this, dt, level);
      if (this.hitWall !== 0) this.facing = -this.hitWall;

      // Contact damage
      if (player.alive && aabbOverlap(this.getHitbox(), player.getHitbox())) {
        player.takeDamage(14, (player.x >= this.x ? 1 : -1) * 210, game);
      }

      // Animation selection
      if (this.hurtTimer > 0) {
        this.animRow = 5; this.animCol = 3;
      } else if (this.fireAnim > 0) {
        this.animRow = 4;
        this.animCol = this.fireAnim > 0.14 ? 1 : this.fireAnim > 0.07 ? 2 : 3;
      } else if (!this.grounded) {
        this.animRow = 3;
        this.animCol = this.vy < 0 ? 1 : 3;
      } else if (this.crouching) {
        this.animRow = 5;
        this.animCol = Math.floor(this.animTime * 4) % 3;
      } else if (Math.abs(this.vx) > 130) {
        this.animRow = 2;
        this.animCol = Math.floor(this.animTime * 11) % 6;
      } else if (Math.abs(this.vx) > 15) {
        this.animRow = 1;
        this.animCol = Math.floor(this.animTime * 8) % 6;
      } else {
        this.animRow = 0;
        this.animCol = Math.floor(this.animTime * 5) % 6;
      }
    }

    _shoot(game) {
      this.fireAnim = 0.22;
      const mx = this.x + this.facing * 32;
      const my = this.y - 47;
      game.audio.playEnemyShot('light');
      game.spawnImpact(1, mx, my, 0.22, 'muzzle', this.facing);
      game.spawnProjectile({
        owner: 'enemy',
        x: mx + this.facing * 6,
        y: my,
        vx: this.facing * 440,
        row: 1,
        frames: [2, 3, 4, 5],
        scale: 0.24,
        w: 24, h: 10,
        damage: 14,
        knockback: 140,
      });
    }
  }

  // ---------------------------------------------------------------------------
  // Heavy Power Armor (Tanky, low knockback, telegraphed exploding plasma fireballs)
  // ---------------------------------------------------------------------------
  class HeavyTrooper extends Enemy {
    constructor(cfg) {
      super({
        ...cfg,
        w: 50, h: 88, hp: 145, scoreValue: 450,
        sheetKey: 'enemy_heavy', scale: 0.45, knockResist: 0.22,
      });
      this.fireCooldown = 1.4 + Math.random() * 0.6;
      this.windupTimer = 0;
      this.fireAnim = 0;
    }

    update(dt, level, player, game) {
      this.animTime += dt;
      if (this.hitFlash > 0) this.hitFlash -= dt;
      if (this.hurtTimer > 0) this.hurtTimer -= dt;
      if (this.fireAnim > 0) this.fireAnim -= dt;
      if (this.fireCooldown > 0) this.fireCooldown -= dt;

      if (this.dying) {
        this.deathTimer -= dt;
        this.animRow = 5;
        this.animCol = this.deathTimer > 0.2 ? 3 : 5;
        this.vy = Math.min(MAX_FALL, this.vy + GRAVITY * dt);
        moveAndCollide(this, dt, level);
        if (this.deathTimer <= 0) this.alive = false;
        return;
      }

      const dx = player.x - this.x;
      const dy = player.y - this.y;
      const dist = Math.hypot(dx, dy);
      this.hitWall = 0;

      if (this.windupTimer > 0) {
        this.vx *= 0.8;
        this.windupTimer -= dt;
        if (this.windupTimer <= 0) {
          this._shootHeavy(game);
          this.fireCooldown = 2.1 + Math.random() * 0.6;
        }
      } else if (dist < 510 && Math.abs(dy) < 200 && player.alive) {
        this.facing = dx >= 0 ? 1 : -1;
        if (this.fireCooldown <= 0) {
          this.windupTimer = 0.48; // Readable orange telegraph before launching plasma fireball!
        } else if (Math.abs(dx) > 220) {
          this.vx = this.facing * 64;
        } else {
          this.vx *= 0.82;
        }
      } else {
        this.vx = this.facing * 52;
        if (Math.abs(this.x - this.spawnX) > this.patrolDist) {
          this.facing = this.x > this.spawnX ? -1 : 1;
        }
      }

      this.vy = Math.min(MAX_FALL, this.vy + GRAVITY * dt);
      moveAndCollide(this, dt, level);
      if (this.hitWall !== 0) this.facing = -this.hitWall;

      if (player.alive && aabbOverlap(this.getHitbox(), player.getHitbox())) {
        player.takeDamage(20, (player.x >= this.x ? 1 : -1) * 260, game);
      }

      if (this.hurtTimer > 0 && this.windupTimer <= 0) {
        this.animRow = 5; this.animCol = 3;
      } else if (this.windupTimer > 0) {
        this.animRow = 4; this.animCol = 0;
      } else if (this.fireAnim > 0) {
        this.animRow = 4;
        this.animCol = this.fireAnim > 0.24 ? 1 : this.fireAnim > 0.14 ? 2 : this.fireAnim > 0.06 ? 4 : 5;
      } else if (Math.abs(this.vx) > 12) {
        this.animRow = 1;
        this.animCol = Math.floor(this.animTime * 6.5) % 6;
      } else {
        this.animRow = 0;
        this.animCol = Math.floor(this.animTime * 4) % 6;
      }
    }

    _shootHeavy(game) {
      this.fireAnim = 0.36;
      const mx = this.x + this.facing * 42;
      const my = this.y - 50;
      game.audio.playEnemyShot('heavy');
      game.addShake(2.5);
      game.spawnImpact(2, mx, my, 0.3, 'muzzle', this.facing);
      game.spawnProjectile({
        owner: 'enemy',
        x: mx + this.facing * 8,
        y: my,
        vx: this.facing * 320,
        row: 2,
        frames: [3, 4, 5, 6],
        scale: 0.31,
        w: 36, h: 28,
        damage: 24,
        splash: 62,
        knockback: 260,
        life: 2.2,
      });
    }

    draw(ctx, assets, debug) {
      super.draw(ctx, assets, debug);
      if (this.windupTimer > 0 && !this.dying) {
        const mx = this.x + this.facing * 38;
        const my = this.y - 50;
        const r = 6 + (1 - this.windupTimer / 0.48) * 14;
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = 'rgba(255, 148, 46, 0.72)';
        ctx.beginPath();
        ctx.arc(mx, my, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Hover Drone (Sine-wave patrol, laser-sight lock-on, aimed blaster & rocket boost!)
  // ---------------------------------------------------------------------------
  class HoverDrone extends Enemy {
    constructor(cfg) {
      super({
        ...cfg,
        w: 44, h: 36, hp: 38, scoreValue: 175,
        sheetKey: 'enemy_drone', scale: 0.34, knockResist: 1.1,
      });
      this.baseY = cfg.y;
      this.ampY = cfg.ampY || 28;
      this.freq = cfg.freq || 2.3;
      this.state = 'patrol'; // patrol | lock | boost
      this.lockTimer = 0;
      this.boostTimer = 0;
      this.cooldown = 1.2 + Math.random() * 0.8;
      this.fireAnim = 0;
      this.targetX = cfg.x;
      this.targetY = cfg.y;
      this.boostVx = 0;
    }

    getHitbox() {
      return { x: this.x - this.w * 0.5, y: this.y - this.h * 0.5, w: this.w, h: this.h };
    }

    update(dt, level, player, game) {
      this.animTime += dt;
      if (this.hitFlash > 0) this.hitFlash -= dt;
      if (this.hurtTimer > 0) this.hurtTimer -= dt;
      if (this.fireAnim > 0) this.fireAnim -= dt;
      if (this.cooldown > 0) this.cooldown -= dt;

      if (this.dying) {
        this.deathTimer -= dt;
        this.animRow = 5;
        if (this.deathTimer > 0.28) this.animCol = 2;
        else if (this.deathTimer > 0.14) this.animCol = 3;
        else this.animCol = 4;
        this.y += 65 * dt;
        if (this.deathTimer <= 0) this.alive = false;
        return;
      }

      const px = player.x;
      const py = player.y - player.h * 0.55;
      const dx = px - this.x;
      const dy = py - this.y;
      const dist = Math.hypot(dx, dy);

      if (this.state === 'lock') {
        this.vx *= 0.88;
        this.y = this.baseY + Math.sin(this.animTime * this.freq) * (this.ampY * 0.45);
        this.facing = dx >= 0 ? 1 : -1;
        this.targetX = px;
        this.targetY = py;
        this.lockTimer -= dt;
        if (this.lockTimer <= 0) {
          this._fireDrone(game);
          this.state = 'patrol';
          this.cooldown = 1.7 + Math.random() * 0.7;
        }
      } else if (this.state === 'boost') {
        this.boostTimer -= dt;
        this.x += this.boostVx * dt;
        this.y += Math.sin(this.animTime * 8) * 18 * dt;
        if (Math.random() < 0.6) {
          game.spawnParticles(this.x - this.facing * 26, this.y, '#ff9f43', 1, 0.2);
        }
        if (this.boostTimer <= 0 || this.x < level.bounds.minX + 40 || this.x > level.bounds.maxX - 40) {
          this.state = 'patrol';
          this.spawnX = this.x;
          this.cooldown = 1.5;
        }
      } else {
        // Sine-wave aerial patrol
        this.vx = this.facing * 115;
        this.x += this.vx * dt;
        this.y = this.baseY + Math.sin(this.animTime * this.freq) * this.ampY;
        if (Math.abs(this.x - this.spawnX) > this.patrolDist) {
          this.facing = this.x > this.spawnX ? -1 : 1;
        }
        if (dist < 420 && player.alive && this.cooldown <= 0) {
          this.facing = dx >= 0 ? 1 : -1;
          if (Math.abs(dy) < 55 && Math.random() < 0.35) {
            // Rocket boost rush!
            this.state = 'boost';
            this.boostTimer = 0.72;
            this.boostVx = this.facing * 390;
            game.audio.playDash();
          } else {
            // Lock-on laser sight telegraph!
            this.state = 'lock';
            this.lockTimer = 0.56;
            this.targetX = px;
            this.targetY = py;
            game.audio.playLockOn();
          }
        }
      }

      if (player.alive && aabbOverlap(this.getHitbox(), player.getHitbox())) {
        player.takeDamage(14, (player.x >= this.x ? 1 : -1) * 190, game);
      }

      // Animation selection
      if (this.hurtTimer > 0) {
        this.animRow = 5; this.animCol = 0;
      } else if (this.fireAnim > 0) {
        this.animRow = 4; this.animCol = this.fireAnim > 0.1 ? 2 : 3;
      } else if (this.state === 'lock') {
        this.animRow = 4; this.animCol = 1;
      } else if (this.state === 'boost') {
        this.animRow = 2; this.animCol = Math.floor(this.animTime * 14) % 6;
      } else {
        this.animRow = Math.abs(this.vx) > 60 ? 1 : 0;
        this.animCol = Math.floor(this.animTime * 10) % 6;
      }
    }

    _fireDrone(game) {
      this.fireAnim = 0.22;
      const mx = this.x + this.facing * 24;
      const my = this.y + 10;
      const ang = Math.atan2(this.targetY - my, this.targetX - mx);
      const spd = 420;
      game.audio.playEnemyShot('drone');
      game.spawnImpact(3, mx, my, 0.25, 'muzzle', this.facing);
      game.spawnProjectile({
        owner: 'enemy',
        x: mx,
        y: my,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        row: 3,
        frames: [2, 3, 4, 5],
        scale: 0.26,
        w: 18, h: 10,
        damage: 11,
        knockback: 110,
        rotation: this.facing >= 0 ? ang : ang - Math.PI,
      });
    }

    draw(ctx, assets, debug) {
      if (!this.alive) return;
      // Draw laser-sight lock-on beam during telegraph!
      if (this.state === 'lock' && !this.dying) {
        const mx = this.x + this.facing * 18;
        const my = this.y + 8;
        ctx.save();
        ctx.strokeStyle = this.lockTimer < 0.16 ? 'rgba(255, 71, 87, 0.92)' : 'rgba(255, 174, 59, 0.65)';
        ctx.lineWidth = this.lockTimer < 0.16 ? 2 : 1.2;
        ctx.setLineDash([6, 4]);
        ctx.beginPath();
        ctx.moveTo(mx, my);
        ctx.lineTo(this.targetX, this.targetY);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.strokeRect(this.targetX - 8, this.targetY - 8, 16, 16);
        ctx.restore();
      }
      super.draw(ctx, assets, debug);
    }

    drawHealthBar(ctx) {
      if (this.dying || this.hp >= this.maxHp) return;
      const bw = 32;
      const bx = Math.round(this.x - bw * 0.5);
      const by = Math.round(this.y - this.h * 0.5 - 10);
      ctx.fillStyle = 'rgba(10, 12, 24, 0.85)';
      ctx.fillRect(bx - 1, by - 1, bw + 2, 5);
      ctx.fillStyle = '#ff9f43';
      ctx.fillRect(bx, by, Math.round(bw * (this.hp / this.maxHp)), 3);
    }
  }

  // ---------------------------------------------------------------------------
  // Stage 3 Bridge Boss: DREADNOUGHT VALIANT (boss_commander.png, 5-pattern AI!)
  // ---------------------------------------------------------------------------
  class BossCommander extends Enemy {
    constructor(cfg) {
      super({
        ...cfg,
        w: 66, h: 116, hp: 620, scoreValue: 5000,
        sheetKey: 'boss_commander', scale: 1.04, knockResist: 0.08,
      });
      this.isBoss = true;
      this.name = 'DREADNOUGHT VALIANT';
      this.state = 'intro'; // intro | idle | march | dash | jump_slam | barrage | shield | vent
      this.stateTimer = 1.2;
      this.patternIndex = 0;
      this.shieldActive = false;
      this.barrageCount = 0;
      this.barrageShotTimer = 0;
      this.slamTargetX = cfg.x;
      this.slamHasSlammed = false;
      this.explosionTimer = 0;
    }

    takeDamage(dmg, knockX, proj, game) {
      if (!this.alive || this.dying) return 'ignored';
      // Frontal Cyan Hex Shield blocks uncharged bolts!
      if (this.shieldActive && proj && !proj.canBreakShield) {
        const hitFromFront = (this.facing > 0 && proj.x > this.x) || (this.facing < 0 && proj.x < this.x);
        if (hitFromFront) {
          game.audio.playHit(false);
          game.spawnFloatingText(this.x + this.facing * 32, this.y - 75, 'SHIELDED!', '#48e5ff');
          return 'blocked';
        }
      }
      if (this.shieldActive && proj && proj.canBreakShield) {
        // Charged Spiral/Beam SHATTERS the hex shield!
        this.shieldActive = false;
        this.state = 'vent';
        this.stateTimer = 1.05;
        game.audio.playExplosion(false);
        game.addShake(8);
        game.spawnParticles(this.x + this.facing * 35, this.y - 62, '#48e5ff', 22);
        game.spawnFloatingText(this.x, this.y - this.h - 20, 'SHIELD BREAK!', '#48e5ff');
      }
      return super.takeDamage(dmg, knockX, proj, game);
    }

    update(dt, level, player, game) {
      this.animTime += dt;
      if (this.hitFlash > 0) this.hitFlash -= dt;
      if (this.hurtTimer > 0) this.hurtTimer -= dt;

      if (this.dying) {
        this.deathTimer -= dt;
        this.explosionTimer -= dt;
        this.shieldActive = false;
        this.vx *= 0.88;
        this.vy = Math.min(MAX_FALL, this.vy + GRAVITY * dt);
        moveAndCollide(this, dt, level);
        this.animRow = 5;
        this.animCol = this.deathTimer > 0.45 ? 4 : 5;
        if (this.explosionTimer <= 0) {
          this.explosionTimer = 0.22;
          const rx = this.x + (Math.random() - 0.5) * 90;
          const ry = this.y - 20 - Math.random() * 90;
          game.spawnImpact(2, rx, ry, 0.58);
          game.spawnParticles(rx, ry, '#ffae3b', 10);
          game.audio.playExplosion(false);
          game.addShake(6);
        }
        if (this.deathTimer <= 0) {
          this.alive = false;
          game.onBossDefeated();
        }
        return;
      }

      const phase2 = this.hp < this.maxHp * 0.52;
      const dx = player.x - this.x;
      this.hitWall = 0;

      if (this.state === 'intro') {
        this.facing = -1;
        this.vx = 0;
        this.vy = Math.min(MAX_FALL, this.vy + GRAVITY * dt);
        moveAndCollide(this, dt, level);
        this.animRow = this.grounded ? 0 : 3;
        this.animCol = this.grounded ? (Math.floor(this.animTime * 6) % 6) : 3;
        this.stateTimer -= dt;
        if (this.stateTimer <= 0 && this.grounded) {
          this.state = 'march';
          this.stateTimer = 1.2;
        }
        return;
      }

      this.stateTimer -= dt;

      if (this.state === 'march') {
        this.shieldActive = false;
        this.facing = dx >= 0 ? 1 : -1;
        this.vx = this.facing * (phase2 ? 128 : 96);
        this.animRow = 1;
        this.animCol = Math.floor(this.animTime * 8) % 6;
        if (this.stateTimer <= 0) {
          this._chooseNextPattern(phase2, player, game);
        }
      } else if (this.state === 'shield') {
        this.shieldActive = true;
        this.facing = dx >= 0 ? 1 : -1;
        this.vx *= 0.8;
        this.animRow = 5;
        this.animCol = Math.floor(this.animTime * 6) % 2;
        if (this.stateTimer <= 0) {
          this.shieldActive = false;
          this.state = 'barrage';
          this.barrageCount = phase2 ? 4 : 3;
          this.barrageShotTimer = 0.25;
          this.stateTimer = 2.6;
        }
      } else if (this.state === 'dash') {
        this.shieldActive = false;
        this.vx = this.facing * (phase2 ? 520 : 420);
        this.animRow = 2;
        this.animCol = Math.floor(this.animTime * 15) % 6;
        if (Math.random() < 0.7) {
          game.spawnParticles(this.x - this.facing * 45, this.y - 52, '#ffae3b', 2, 0.25);
        }
        if (this.stateTimer <= 0 || this.hitWall !== 0) {
          this.vx = 0;
          this.state = 'vent';
          this.stateTimer = phase2 ? 0.65 : 0.9;
        }
      } else if (this.state === 'jump_slam') {
        this.shieldActive = false;
        if (!this.slamHasSlammed) {
          if (this.vy < 0) {
            this.vx = clamp((this.slamTargetX - this.x) * 2.2, -320, 320);
            this.animRow = 3;
            this.animCol = Math.min(2, Math.floor(this.animTime * 9) % 3);
          } else {
            this.vx *= 0.9;
            this.vy += 450 * dt; // Fast dive slam!
            this.animRow = 3;
            this.animCol = 3;
          }
          if (this.grounded && this.vy >= 0 && this.stateTimer < 1.45) {
            this.slamHasSlammed = true;
            this.vx = 0;
            this.stateTimer = 0.65;
            game.audio.playExplosion(true);
            game.addShake(11);
            game.spawnParticles(this.x, this.y, '#48e5ff', 18);
            // Send ground plasma shockwaves left & right!
            for (const dir of [-1, 1]) {
              game.spawnProjectile({
                owner: 'enemy',
                x: this.x + dir * 32,
                y: this.y - 18,
                vx: dir * (phase2 ? 430 : 350),
                row: 2,
                frames: [3, 4, 5, 6],
                scale: 0.28,
                w: 32, h: 24,
                damage: 20,
                knockback: 220,
                life: 1.5,
              });
            }
          }
        } else {
          this.vx = 0;
          this.animRow = 3;
          this.animCol = this.stateTimer > 0.32 ? 4 : 5;
          if (this.stateTimer <= 0) {
            this.state = 'march';
            this.stateTimer = 0.85;
          }
        }
      } else if (this.state === 'barrage') {
        this.shieldActive = false;
        this.facing = dx >= 0 ? 1 : -1;
        this.vx *= 0.82;
        this.barrageShotTimer -= dt;
        this.animRow = 4;
        if (this.barrageShotTimer > 0.16) {
          this.animCol = 0; // Charging cyan glow
        } else if (this.barrageShotTimer > 0) {
          this.animCol = 1;
        } else {
          // Fire alternating high & low plasma rounds!
          const highShot = this.barrageCount % 2 === 0;
          const mx = this.x + this.facing * 56;
          const my = this.y - (highShot ? 62 : 34);
          game.audio.playEnemyShot('boss');
          game.addShake(3.5);
          game.spawnImpact(2, mx, my, 0.34, 'muzzle', this.facing);
          game.spawnProjectile({
            owner: 'enemy',
            x: mx + this.facing * 10,
            y: my,
            vx: this.facing * (phase2 ? 460 : 390),
            row: 2,
            frames: [3, 4, 5, 6],
            scale: 0.32,
            w: 36, h: 26,
            damage: 20,
            splash: 48,
            knockback: 240,
            life: 2.0,
          });
          this.animCol = 2;
          this.barrageCount--;
          this.barrageShotTimer = phase2 ? 0.42 : 0.56;
          if (this.barrageCount <= 0) {
            this.state = 'vent';
            this.stateTimer = phase2 ? 0.8 : 1.05;
          }
        }
      } else if (this.state === 'vent') {
        this.shieldActive = false;
        this.vx *= 0.82;
        this.animRow = 4;
        this.animCol = 4; // Smoking barrel punish window!
        if (Math.random() < 0.35) {
          game.spawnSmoke(this.x + this.facing * 45, this.y - 54);
        }
        if (this.stateTimer <= 0) {
          this.state = 'march';
          this.stateTimer = phase2 ? 0.7 : 1.0;
        }
      }

      this.vy = Math.min(MAX_FALL, this.vy + GRAVITY * dt);
      moveAndCollide(this, dt, level);

      if (player.alive && aabbOverlap(this.getHitbox(), player.getHitbox())) {
        player.takeDamage(22, (player.x >= this.x ? 1 : -1) * 280, game);
      }
    }

    _chooseNextPattern(phase2, player, game) {
      const order = phase2
        ? ['barrage', 'dash', 'jump_slam', 'shield', 'dash']
        : ['barrage', 'shield', 'jump_slam', 'dash'];
      const next = order[this.patternIndex % order.length];
      this.patternIndex++;
      this.facing = player.x >= this.x ? 1 : -1;

      if (next === 'dash') {
        this.state = 'dash';
        this.stateTimer = 0.72;
        game.audio.playDash();
      } else if (next === 'jump_slam') {
        this.state = 'jump_slam';
        this.stateTimer = 1.6;
        this.slamHasSlammed = false;
        this.slamTargetX = player.x;
        this.vy = -720;
        this.grounded = false;
        game.audio.playJump();
      } else if (next === 'shield') {
        this.state = 'shield';
        this.stateTimer = 1.5;
      } else {
        this.state = 'barrage';
        this.barrageCount = phase2 ? 4 : 3;
        this.barrageShotTimer = 0.4;
        this.stateTimer = 3.0;
      }
    }
  }

  CM.aabbOverlap = aabbOverlap;
  CM.MovingPlatform = MovingPlatform;
  CM.Destructible = Destructible;
  CM.Pickup = Pickup;
  CM.Projectile = Projectile;
  CM.ImpactFX = ImpactFX;
  CM.Player = Player;
  CM.Enemy = Enemy;
  CM.LightTrooper = LightTrooper;
  CM.HeavyTrooper = HeavyTrooper;
  CM.HoverDrone = HoverDrone;
  CM.BossCommander = BossCommander;
})(window);
