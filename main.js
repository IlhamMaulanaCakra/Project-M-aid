// CYBER M'AID — Main game loop (fixed timestep 60Hz), camera, parallax, tile renderer, HUD & F1 debug
(function (global) {
  'use strict';

  const CM = (global.CyberMaid = global.CyberMaid || {});

  const VIEW_W = 960;
  const VIEW_H = 540;
  const FIXED_DT = 1 / 60;

  class InputManager {
    constructor(canvas) {
      this.keys = new Set();
      this.prevKeys = new Set();
      this.mouseFire = false;
      this.prevMouseFire = false;
      this.canvas = canvas;

      window.addEventListener('keydown', (e) => {
        if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'F1'].includes(e.code)) {
          e.preventDefault();
        }
        this.keys.add(e.code);
      });

      window.addEventListener('keyup', (e) => {
        this.keys.delete(e.code);
      });

      window.addEventListener('blur', () => {
        this.keys.clear();
        this.mouseFire = false;
      });

      canvas.addEventListener('mousedown', (e) => {
        if (e.button === 0) this.mouseFire = true;
      });
      window.addEventListener('mouseup', (e) => {
        if (e.button === 0) this.mouseFire = false;
      });
      canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    }

    isDown(code) {
      return this.keys.has(code);
    }

    wasPressed(code) {
      return this.keys.has(code) && !this.prevKeys.has(code);
    }

    snapshot() {
      const left = this.isDown('KeyA') || this.isDown('ArrowLeft');
      const right = this.isDown('KeyD') || this.isDown('ArrowRight');
      const up = this.isDown('KeyW') || this.isDown('ArrowUp');
      const down = this.isDown('KeyS') || this.isDown('ArrowDown');
      const jump = this.isDown('Space') || this.isDown('KeyW') || this.isDown('ArrowUp');
      const jumpPressed = this.wasPressed('Space') || this.wasPressed('KeyW') || this.wasPressed('ArrowUp');
      const dashHeld = this.isDown('ShiftLeft') || this.isDown('ShiftRight') || this.isDown('KeyK') || this.isDown('KeyX');
      const dashPressed = this.wasPressed('ShiftLeft') || this.wasPressed('ShiftRight') || this.wasPressed('KeyK') || this.wasPressed('KeyX');
      const fire = this.isDown('KeyJ') || this.isDown('KeyZ') || this.mouseFire;
      const firePressed = this.wasPressed('KeyJ') || this.wasPressed('KeyZ') || (this.mouseFire && !this.prevMouseFire);

      return {
        left, right, up, down,
        jump, jumpPressed,
        dashHeld, dashPressed,
        fire, firePressed,
      };
    }

    endFrame() {
      this.prevKeys = new Set(this.keys);
      this.prevMouseFire = this.mouseFire;
    }
  }

  class Game {
    constructor() {
      this.canvas = document.getElementById('game-canvas');
      this.ctx = this.canvas.getContext('2d');
      this.ctx.imageSmoothingEnabled = false;

      this.assets = new CM.AssetManager();
      this.audio = new CM.SoundEngine();
      this.input = new InputManager(this.canvas);

      // Game states: 'loading' | 'title' | 'playing' | 'paused' | 'clear' | 'gameover'
      this.state = 'loading';
      this.selectedStage = 0;
      this.stageIndex = 0;
      this.level = null;
      this.player = null;

      // World entity containers & projectile pool
      this.enemies = [];
      this.pendingSpawns = [];
      this.projectiles = Array.from({ length: 120 }, () => new CM.Projectile());
      this.impacts = [];
      this.particles = [];
      this.pickups = [];
      this.floatingTexts = [];

      // Camera & Feel
      this.camX = 0;
      this.camY = 0;
      this.lookAheadX = 0;
      this.shakeMag = 0;
      this.hitstopTimer = 0;
      this.bannerText = '';
      this.bannerSub = '';
      this.bannerTimer = 0;
      this.lastZoneLabel = '';

      // Score & Stats
      this.score = 0;
      this.stageStartScore = 0;
      this.combo = 0;
      this.comboTimer = 0;
      this.stageTime = 0;
      this.kills = 0;
      this.totalKills = 0;

      // Debug & FPS
      this.debug = false;
      this.fps = 60;
      this._fpsFrames = 0;
      this._fpsAccum = 0;
      this._lastTime = 0;
      this._accumulator = 0;

      this._bindUI();
      this._boot();
    }

    _bindUI() {
      this.overlays = {
        loading:  document.getElementById('overlay-loading'),
        title:    document.getElementById('overlay-start'),
        paused:   document.getElementById('overlay-pause'),
        clear:    document.getElementById('overlay-clear'),
        gameover: document.getElementById('overlay-gameover'),
      };
      this.loadingBar = document.getElementById('loading-bar');
      this.loadingStatus = document.getElementById('loading-status');
      this.audioBadge = document.getElementById('audio-badge');

      // Stage selector buttons
      const chips = document.querySelectorAll('.stage-chip');
      chips.forEach((btn) => {
        btn.addEventListener('click', () => {
          chips.forEach((b) => b.classList.remove('active'));
          btn.classList.add('active');
          this.selectedStage = parseInt(btn.dataset.stage, 10) || 0;
          if (this.state === 'title') {
            this.loadStage(this.selectedStage, true);
          }
        });
      });

      document.getElementById('btn-start').addEventListener('click', () => {
        this.audio.ensure();
        this.score = 0;
        this.totalKills = 0;
        this.startStage(this.selectedStage);
      });

      document.getElementById('btn-resume').addEventListener('click', () => this.setState('playing'));
      document.getElementById('btn-restart-stage').addEventListener('click', () => {
        this.score = this.stageStartScore;
        this.startStage(this.stageIndex);
      });
      document.getElementById('btn-to-title').addEventListener('click', () => this.goToTitle());

      document.getElementById('btn-next-stage').addEventListener('click', () => {
        if (this.stageIndex + 1 < CM.STAGE_COUNT) {
          this.startStage(this.stageIndex + 1);
        } else {
          this.score = 0;
          this.totalKills = 0;
          this.startStage(0);
        }
      });
      document.getElementById('btn-clear-title').addEventListener('click', () => this.goToTitle());

      document.getElementById('btn-retry').addEventListener('click', () => {
        this.score = this.stageStartScore;
        this.startStage(this.stageIndex);
      });
      document.getElementById('btn-gameover-title').addEventListener('click', () => this.goToTitle());

      this.audioBadge.addEventListener('click', () => this._toggleMute());

      // Global shortcut keys (F1 debug, M mute, P/Esc pause, Enter start, debug warps)
      window.addEventListener('keydown', (e) => {
        if (e.code === 'F1') {
          this.debug = !this.debug;
          return;
        }
        if (e.code === 'KeyM') {
          this._toggleMute();
          return;
        }
        if ((e.code === 'KeyP' || e.code === 'Escape') && (this.state === 'playing' || this.state === 'paused')) {
          this.setState(this.state === 'playing' ? 'paused' : 'playing');
          return;
        }
        if (e.code === 'Enter' && this.state === 'title') {
          this.audio.ensure();
          this.score = 0;
          this.totalKills = 0;
          this.startStage(this.selectedStage);
          return;
        }
        // Debug convenience shortcuts when F1 overlay is open
        if (this.debug && this.state === 'playing') {
          if (e.code === 'Digit1') this.startStage(0);
          else if (e.code === 'Digit2') this.startStage(1);
          else if (e.code === 'Digit3') this.startStage(2);
          else if (e.code === 'KeyH' && this.player) {
            this.player.hp = this.player.maxHp;
            this.player.heat = 0;
            this.player.overheated = false;
            this.spawnFloatingText(this.player.x, this.player.y - 80, 'DEBUG HEAL', '#5effa8');
          } else if (e.code === 'KeyB') {
            if (this.stageIndex !== 2) this.startStage(2);
            this.player.x = 3695;
            this.player.y = this.level.bossArena.floorY;
            this.camX = 3560;
          }
        }
      });
    }

    _toggleMute() {
      const muted = this.audio.toggleMute();
      this.audioBadge.textContent = muted ? 'AUDIO: OFF [M]' : 'AUDIO: ON [M]';
      this.audioBadge.style.color = muted ? '#ff4757' : '#48e5ff';
    }

    setState(next) {
      this.state = next;
      Object.entries(this.overlays).forEach(([k, el]) => {
        el.classList.toggle('visible', k === next);
      });
      if (next !== 'playing') {
        this.audio.stopChargeHum();
      }
    }

    goToTitle() {
      this.audio.stopMusic();
      this.loadStage(this.selectedStage, true);
      this.setState('title');
    }

    _boot() {
      this.setState('loading');
      this.assets
        .loadAll((done, total, key) => {
          const pct = Math.round((done / total) * 100);
          this.loadingBar.style.width = pct + '%';
          this.loadingStatus.textContent = `Loaded ${key} (${done}/${total})`;
        })
        .then(() => {
          this.loadStage(0, true);
          this.setState('title');
          this._lastTime = performance.now();
          requestAnimationFrame((t) => this._loop(t));
        })
        .catch((err) => {
          this.loadingStatus.textContent = 'Asset Error: ' + err.message;
        });
    }

    loadStage(idx, previewOnly = false) {
      this.stageIndex = idx;
      this.level = CM.createStage(idx);
      this.player = new CM.Player(this.level.spawn.x, this.level.spawn.y);
      this.enemies = [];
      this.pendingSpawns = this.level.spawns.map((s) => ({ ...s, spawned: false }));
      this.projectiles.forEach((p) => (p.active = false));
      this.impacts = [];
      this.particles = [];
      this.pickups = [];
      this.floatingTexts = [];

      this.camX = 0;
      this.camY = 0;
      this.lookAheadX = 60;
      this.shakeMag = 0;
      this.hitstopTimer = 0;
      this.stageTime = 0;
      this.kills = 0;
      this.combo = 0;
      this.comboTimer = 0;
      this.lastZoneLabel = this.level.subZones[0] ? this.level.subZones[0].label : '';

      if (!previewOnly) {
        this.stageStartScore = this.score;
        this.showBanner(this.level.name, this.lastZoneLabel, 2.5);
      }
    }

    startStage(idx) {
      this.loadStage(idx, false);
      this.setState('playing');
      this.audio.startMusic(idx);
    }

    showBanner(title, sub = '', dur = 2.0) {
      this.bannerText = title;
      this.bannerSub = sub;
      this.bannerTimer = dur;
    }

    // -------------------------------------------------------------------------
    // Combat & FX Helpers called by Entities
    // -------------------------------------------------------------------------
    spawnProjectile(cfg) {
      for (let i = 0; i < this.projectiles.length; i++) {
        if (!this.projectiles[i].active) {
          this.projectiles[i].init(cfg);
          return this.projectiles[i];
        }
      }
      return null;
    }

    spawnImpact(row, x, y, scale = 0.35, kind = 'impact', facing = 1) {
      this.impacts.push(new CM.ImpactFX(row, x, y, scale, kind, facing));
    }

    spawnParticles(x, y, color, count = 8, life = 0.35) {
      for (let i = 0; i < count; i++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = 45 + Math.random() * 190;
        this.particles.push({
          x, y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 50,
          size: 2 + Math.random() * 3,
          color,
          life: life * (0.65 + Math.random() * 0.5),
          maxLife: life,
          gravity: 420,
        });
      }
    }

    spawnSmoke(x, y) {
      this.particles.push({
        x: x + (Math.random() - 0.5) * 6,
        y: y + (Math.random() - 0.5) * 4,
        vx: (Math.random() - 0.5) * 26,
        vy: -38 - Math.random() * 32,
        size: 4 + Math.random() * 4,
        color: '#cdd8f5',
        life: 0.45 + Math.random() * 0.25,
        maxLife: 0.7,
        gravity: -18,
      });
    }

    spawnFloatingText(x, y, text, color = '#ffffff') {
      this.floatingTexts.push({
        x, y, text, color,
        vy: -46,
        life: 0.85,
        maxLife: 0.85,
      });
    }

    addShake(amount) {
      this.shakeMag = Math.min(18, Math.max(this.shakeMag, amount));
    }

    triggerHitstop(seconds) {
      this.hitstopTimer = Math.max(this.hitstopTimer, seconds);
    }

    addScore(points, x, y) {
      this.combo++;
      this.comboTimer = 4.2;
      const mult = Math.min(4, 1 + Math.floor((this.combo - 1) / 3) * 0.5);
      const gained = Math.round(points * mult);
      this.score += gained;
      if (points >= 150) {
        this.kills++;
        this.totalKills++;
      }
      if (x !== undefined && y !== undefined) {
        const tag = mult > 1 ? `+${gained} x${mult.toFixed(1)}` : `+${gained}`;
        this.spawnFloatingText(x, y, tag, '#ffae3b');
      }
    }

    resetCombo() {
      this.combo = 0;
      this.comboTimer = 0;
    }

    damageEnemiesInRadius(cx, cy, radius, dmg) {
      for (let i = 0; i < this.enemies.length; i++) {
        const e = this.enemies[i];
        if (!e.alive || e.dying) continue;
        const hb = e.getHitbox();
        const ex = hb.x + hb.w * 0.5;
        const ey = hb.y + hb.h * 0.5;
        if (Math.hypot(ex - cx, ey - cy) <= radius) {
          e.takeDamage(dmg, (ex >= cx ? 1 : -1) * 260, { tier: 2, canBreakShield: true }, this);
        }
      }
    }

    onBossDefeated() {
      this.audio.playStageClear();
      this.showBanner('DREADNOUGHT DESTROYED!', 'ORBITAL SECTOR LIBERATED', 3.0);
      setTimeout(() => {
        if (this.state === 'playing' && this.stageIndex === 2) {
          this._triggerStageClear();
        }
      }, 1500);
    }

    // -------------------------------------------------------------------------
    // Fixed-Timestep Main Loop
    // -------------------------------------------------------------------------
    _loop(now) {
      const rawDt = Math.min(0.05, (now - this._lastTime) / 1000);
      this._lastTime = now;

      this._fpsFrames++;
      this._fpsAccum += rawDt;
      if (this._fpsAccum >= 0.4) {
        this.fps = Math.round(this._fpsFrames / this._fpsAccum);
        this._fpsFrames = 0;
        this._fpsAccum = 0;
      }

      if (this.state === 'playing') {
        this._accumulator += rawDt;
        while (this._accumulator >= FIXED_DT) {
          this._step(FIXED_DT);
          this._accumulator -= FIXED_DT;
        }
      } else if (this.state === 'title') {
        // Gentle scenic pan on Title Screen!
        this.camX = (this.camX + rawDt * 42) % Math.max(1, this.level.width - VIEW_W);
        this.level.movingPlatforms.forEach((mp) => mp.update(rawDt));
      }

      this._render();
      requestAnimationFrame((t) => this._loop(t));
    }

    _step(dt) {
      const snap = this.input.snapshot();
      this.input.endFrame();

      if (this.hitstopTimer > 0) {
        this.hitstopTimer -= dt;
        this.shakeMag = Math.max(0, this.shakeMag - 26 * dt);
        return;
      }

      this.stageTime += dt;
      if (this.bannerTimer > 0) this.bannerTimer -= dt;
      if (this.shakeMag > 0) this.shakeMag = Math.max(0, this.shakeMag - 28 * dt);
      if (this.comboTimer > 0) {
        this.comboTimer -= dt;
        if (this.comboTimer <= 0) this.combo = 0;
      }

      // Moving platforms & ambient jump-pad steam
      for (let i = 0; i < this.level.movingPlatforms.length; i++) {
        this.level.movingPlatforms[i].update(dt);
      }
      for (let i = 0; i < this.level.jumpPads.length; i++) {
        const pad = this.level.jumpPads[i];
        if (pad.pulse > 0) pad.pulse = Math.max(0, pad.pulse - dt);
        if (pad.style === 'vent' && Math.random() < 0.35) {
          this.particles.push({
            x: pad.x + 12 + Math.random() * (pad.w - 24),
            y: pad.y,
            vx: (Math.random() - 0.5) * 18,
            vy: -90 - Math.random() * 65,
            size: 3 + Math.random() * 4,
            color: 'rgba(220, 240, 255, 0.85)',
            life: 0.45, maxLife: 0.45, gravity: -30,
          });
        }
      }
      for (let i = 0; i < this.level.destructibles.length; i++) {
        this.level.destructibles[i].update(dt);
      }

      // Trigger approaching enemy spawns cleanly ahead of the camera
      const spawnEdge = this.camX + VIEW_W + 170;
      for (let i = 0; i < this.pendingSpawns.length; i++) {
        const sp = this.pendingSpawns[i];
        if (!sp.spawned && sp.x <= spawnEdge) {
          sp.spawned = true;
          this._spawnEnemy(sp);
        }
      }

      // Player update
      this.player.update(dt, snap, this.level, this);

      // Update enemies
      for (let i = this.enemies.length - 1; i >= 0; i--) {
        const e = this.enemies[i];
        e.update(dt, this.level, this.player, this);
        if (!e.alive) this.enemies.splice(i, 1);
      }

      // Update projectiles
      for (let i = 0; i < this.projectiles.length; i++) {
        if (this.projectiles[i].active) {
          this.projectiles[i].update(dt, this.level, this);
        }
      }

      // Update impact bursts, pickups, particles, floating texts
      for (let i = this.impacts.length - 1; i >= 0; i--) {
        this.impacts[i].update(dt);
        if (!this.impacts[i].alive) this.impacts.splice(i, 1);
      }
      for (let i = this.pickups.length - 1; i >= 0; i--) {
        this.pickups[i].update(dt, this.level, this.player, this);
        if (!this.pickups[i].alive) this.pickups.splice(i, 1);
      }
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const pt = this.particles[i];
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        pt.vy += pt.gravity * dt;
        pt.life -= dt;
        if (pt.life <= 0) this.particles.splice(i, 1);
      }
      for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
        const ft = this.floatingTexts[i];
        ft.y += ft.vy * dt;
        ft.life -= dt;
        if (ft.life <= 0) this.floatingTexts.splice(i, 1);
      }

      // Zone banner announcements as player crosses sub-zone thresholds
      let currentZone = this.lastZoneLabel;
      for (let i = 0; i < this.level.subZones.length; i++) {
        if (this.player.x >= this.level.subZones[i].x) {
          currentZone = this.level.subZones[i].label;
        }
      }
      if (currentZone && currentZone !== this.lastZoneLabel) {
        this.lastZoneLabel = currentZone;
        this.showBanner(currentZone, this.level.name, 1.9);
      }

      // Stage 3 Command Bridge Multi-Wave + Boss Arena choreography
      this._updateBossArena();

      // Goal beacon check for Stages 1 & 2
      if (this.level.goal && this.player.alive) {
        const g = this.level.goal;
        const gBox = { x: g.x - g.w * 0.5, y: g.y - g.h, w: g.w, h: g.h };
        if (CM.aabbOverlap(this.player.getHitbox(), gBox)) {
          this.audio.playStageClear();
          this._triggerStageClear();
          return;
        }
      }

      // Game Over check
      if (!this.player.alive) {
        this.audio.stopMusic();
        document.getElementById('gameover-stats').innerHTML =
          `STAGE: ${this.level.name}<br>SCORE: ${this.score.toLocaleString()}<br>TARGETS CLEARED: ${this.kills}`;
        this.setState('gameover');
        return;
      }

      // Smooth follow camera with horizontal look-ahead bias
      const targetLook = this.player.facing * 95;
      this.lookAheadX += (targetLook - this.lookAheadX) * Math.min(1, dt * 5.2);
      let desiredCamX = this.player.x + this.lookAheadX - VIEW_W * 0.48;
      const minCam = this.level.bounds.minX;
      const maxCam = Math.max(minCam, this.level.bounds.maxX - VIEW_W);
      desiredCamX = Math.max(minCam, Math.min(maxCam, desiredCamX));
      this.camX += (desiredCamX - this.camX) * Math.min(1, dt * 8.5);
    }

    _spawnEnemy(sp) {
      if (sp.type === 'light') this.enemies.push(new CM.LightTrooper(sp));
      else if (sp.type === 'heavy') this.enemies.push(new CM.HeavyTrooper(sp));
      else if (sp.type === 'drone') this.enemies.push(new CM.HoverDrone(sp));
      else if (sp.type === 'boss') this.enemies.push(new CM.BossCommander(sp));
    }

    _updateBossArena() {
      const arena = this.level.bossArena;
      if (!arena) return;

      if (!arena.active && this.player.x >= arena.triggerX) {
        arena.active = true;
        arena.wave = 1;
        // Lock arena horizontal boundaries so the Bridge showdown stays framed tightly!
        this.level.bounds.minX = arena.minX;
        this.level.bounds.maxX = arena.maxX;
        this.audio.playBossWarning();
        this.showBanner('ALERT // COMMAND BRIDGE LOCKED', 'WAVE 1 — BRIDGE VANGUARD', 2.4);
        // Spawn Wave 1: 2 Drones + 2 Light Troopers
        this._spawnEnemy({ type: 'drone', x: arena.minX + 240, y: 185, patrolDist: 140 });
        this._spawnEnemy({ type: 'drone', x: arena.maxX - 220, y: 195, patrolDist: 140 });
        this._spawnEnemy({ type: 'light', x: arena.maxX - 160, y: arena.floorY, patrolDist: 160 });
        this._spawnEnemy({ type: 'light', x: arena.maxX - 280, y: arena.floorY, patrolDist: 160 });
        return;
      }

      if (arena.active && arena.wave === 1) {
        // Wait until vanguard wave is cleared, then drop in DREADNOUGHT VALIANT!
        const liveInArena = this.enemies.some((e) => e.alive && e.x >= arena.minX - 60);
        if (!liveInArena) {
          arena.wave = 2;
          this.audio.playBossWarning();
          this.addShake(8);
          this.showBanner('WARNING // BOSS ENGAGED', 'DREADNOUGHT VALIANT — USE CHARGED BEAM TO BREAK SHIELD', 3.0);
          const boss = new CM.BossCommander({ x: arena.maxX - 170, y: 120 });
          arena.boss = boss;
          this.enemies.push(boss);
          // Drop a helpful coolant & HP supply right in the center before boss lands!
          this.pickups.push(new CM.Pickup((arena.minX + arena.maxX) * 0.5, arena.floorY - 40, 'hp'));
        }
      }
    }

    _triggerStageClear() {
      this.audio.stopMusic();
      const timeBonus = Math.max(0, Math.round((180 - this.stageTime) * 15));
      this.score += timeBonus;
      const isFinal = this.stageIndex + 1 >= CM.STAGE_COUNT;
      document.getElementById('clear-eyebrow').textContent = isFinal ? 'MISSION COMPLETE' : 'ZONE SECURED';
      document.getElementById('clear-title').textContent = isFinal ? 'ORBITAL VICTORY!' : 'STAGE CLEAR';
      document.getElementById('btn-next-stage').textContent = isFinal ? 'PLAY AGAIN' : 'NEXT ZONE';
      document.getElementById('clear-stats').innerHTML =
        `ZONE: ${this.level.name}<br>` +
        `CLEAR TIME: ${this.stageTime.toFixed(1)}s (+${timeBonus} BONUS)<br>` +
        `ENEMIES DEFEATED: ${this.kills} (TOTAL: ${this.totalKills})<br>` +
        `TOTAL SCORE: ${this.score.toLocaleString()}`;
      this.setState('clear');
    }

    // -------------------------------------------------------------------------
    // Renderer
    // -------------------------------------------------------------------------
    _render() {
      const ctx = this.ctx;
      ctx.imageSmoothingEnabled = false;
      ctx.clearRect(0, 0, VIEW_W, VIEW_H);

      if (!this.level) return;

      // 1. Multi-layer seamless parallax background
      this._renderBackground(ctx);

      // Camera transform with decaying impact screen shake
      const sx = this.shakeMag > 0.2 ? (Math.random() - 0.5) * this.shakeMag * 2 : 0;
      const sy = this.shakeMag > 0.2 ? (Math.random() - 0.5) * this.shakeMag * 2 : 0;

      ctx.save();
      ctx.translate(-Math.round(this.camX + sx), -Math.round(this.camY + sy));

      // 2. Background decorative props
      for (let i = 0; i < this.level.decor.length; i++) {
        const d = this.level.decor[i];
        if (d.x + d.w < this.camX - 100 || d.x > this.camX + VIEW_W + 100) continue;
        this.assets.drawTile(ctx, d.set, d.slice, d.x, d.y, d.w, d.h);
      }

      // 3. Solid platforms & walls
      this._renderSolids(ctx);

      // 4. Jump-through one-way catwalks, bridges & cyan hard-light energy bridges
      this._renderOneWays(ctx);

      // 5. Ladders
      for (let i = 0; i < this.level.ladders.length; i++) {
        const lad = this.level.ladders[i];
        this.assets.drawTile(ctx, lad.setName, lad.sliceName, lad.x, lad.y, lad.w, lad.h);
        if (this.debug) {
          ctx.strokeStyle = '#c56cf0';
          ctx.strokeRect(lad.x, lad.y, lad.w, lad.h);
        }
      }

      // 6. Moving hover platforms
      for (let i = 0; i < this.level.movingPlatforms.length; i++) {
        this.level.movingPlatforms[i].draw(ctx, this.assets, this.debug);
      }

      // 7. Jump pads & steaming vents
      this._renderJumpPads(ctx);

      // 8. Crouch-cover barriers
      for (let i = 0; i < this.level.covers.length; i++) {
        const c = this.level.covers[i];
        if (c.x + c.w < this.camX - 80 || c.x > this.camX + VIEW_W + 80) continue;
        this.assets.drawTile(ctx, c.setName, c.sliceName, c.x, c.y, c.w, c.h);
        if (this.debug) {
          ctx.strokeStyle = '#ffd32a';
          ctx.strokeRect(c.x, c.y, c.w, c.h);
        }
      }

      // 9. Destructibles & Pickups
      for (let i = 0; i < this.level.destructibles.length; i++) {
        this.level.destructibles[i].draw(ctx, this.assets, this.debug);
      }
      for (let i = 0; i < this.pickups.length; i++) {
        this.pickups[i].draw(ctx);
      }

      // 10. Stage Goal Extraction Beacon (Stages 1 & 2)
      if (this.level.goal) this._renderGoal(ctx, this.level.goal);

      // 11. Stage 3 Arena Laser Walls when locked
      if (this.level.bossArena && this.level.bossArena.active) {
        this._renderArenaWalls(ctx, this.level.bossArena);
      }

      // 12. Ground contact shadows + Enemies, Boss & Player (crisp groundedness & silhouette pop!)
      for (let i = 0; i < this.enemies.length; i++) {
        const e = this.enemies[i];
        if (e.alive && e.grounded) this._drawShadow(ctx, e.x, e.y, e.w * 0.65);
        e.draw(ctx, this.assets, this.debug);
      }
      if (this.state !== 'title') {
        if (this.player.alive && this.player.grounded) {
          this._drawShadow(ctx, this.player.x, this.player.y, 24);
        }
        this.player.draw(ctx, this.assets, this.debug);
      }

      // 13. Projectiles & Impact FX
      for (let i = 0; i < this.projectiles.length; i++) {
        if (this.projectiles[i].active) {
          this.projectiles[i].draw(ctx, this.assets, this.debug);
        }
      }
      for (let i = 0; i < this.impacts.length; i++) {
        this.impacts[i].draw(ctx, this.assets);
      }

      // 14. Crisp pixel particles & floating damage/score numbers
      for (let i = 0; i < this.particles.length; i++) {
        const pt = this.particles[i];
        ctx.save();
        ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
        ctx.fillStyle = pt.color;
        ctx.fillRect(Math.round(pt.x - pt.size * 0.5), Math.round(pt.y - pt.size * 0.5), Math.round(pt.size), Math.round(pt.size));
        ctx.restore();
      }
      ctx.font = 'bold 13px Consolas, monospace';
      ctx.textAlign = 'center';
      for (let i = 0; i < this.floatingTexts.length; i++) {
        const ft = this.floatingTexts[i];
        ctx.save();
        ctx.globalAlpha = Math.max(0, ft.life / ft.maxLife);
        ctx.fillStyle = '#070914';
        ctx.fillText(ft.text, Math.round(ft.x) + 1, Math.round(ft.y) + 1);
        ctx.fillStyle = ft.color;
        ctx.fillText(ft.text, Math.round(ft.x), Math.round(ft.y));
        ctx.restore();
      }

      ctx.restore();

      // 15. Screen-space HUD, Zone Banner & F1 Debug Telemetry
      if (this.state === 'playing' || this.state === 'paused') {
        this._renderHUD(ctx);
      }
      if (this.debug) {
        this._renderDebugOverlay(ctx);
      }
    }

    _drawShadow(ctx, x, y, rx) {
      ctx.save();
      ctx.fillStyle = 'rgba(5, 8, 18, 0.48)';
      ctx.beginPath();
      ctx.ellipse(Math.round(x), Math.round(y), rx, 4.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    _renderBackground(ctx) {
      const bg = this.level.bg;
      if (bg.mode === 'ship_rooms') {
        const focusX = this.state === 'title' ? this.camX + VIEW_W * 0.5 : this.player.x;
        let idx = 0;
        for (let i = 0; i < bg.roomZones.length; i++) {
          if (focusX >= bg.roomZones[i].minX) idx = i;
        }
        const cur = bg.roomZones[idx];
        const drawRoom = (room, alpha = 1) => {
          if (room.fixed) {
            this.assets.drawBackdropFixed(ctx, room.bg, VIEW_W, VIEW_H, { alpha });
          } else {
            this.assets.drawParallaxBand(ctx, room.bg, 0, this.camX, VIEW_W, VIEW_H, 0.28, { alpha });
          }
        };
        drawRoom(cur, 1);
        if (idx + 1 < bg.roomZones.length) {
          const next = bg.roomZones[idx + 1];
          const blend = (focusX - (cur.maxX - 240)) / 240;
          if (blend > 0 && blend < 1) {
            drawRoom(next, blend);
          }
        }
        // Subtle atmospheric depth vignette (keeps glowing reactor chasm completely open below pits!)
        const grad = ctx.createLinearGradient(0, 0, 0, VIEW_H);
        grad.addColorStop(0, 'rgba(6, 10, 22, 0.22)');
        grad.addColorStop(0.55, 'rgba(10, 18, 34, 0.12)');
        grad.addColorStop(1, 'rgba(8, 14, 28, 0.18)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, VIEW_W, VIEW_H);
      } else if (bg.mode === 'dual_fullres') {
        // Stage 2: Full-resolution Sunset -> Midnight smooth atmospheric crossfade!
        const t = Math.max(0, Math.min(1, (this.camX - (bg.transitionX - 420)) / 840));
        this.assets.drawParallaxBand(ctx, bg.first, 0, this.camX, VIEW_W, VIEW_H, 0.24);
        if (t > 0.01) {
          this.assets.drawParallaxBand(ctx, bg.second, 0, this.camX, VIEW_W, VIEW_H, 0.24, { alpha: t });
        }
        // Subtle misty horizon wash so foreground flat road, dark troopers & magenta beams POP cleanly!
        const grad = ctx.createLinearGradient(0, 0, 0, VIEW_H);
        grad.addColorStop(0, 'rgba(10, 12, 26, 0.12)');
        grad.addColorStop(0.7, 'rgba(16, 22, 42, 0.18)');
        grad.addColorStop(1, 'rgba(10, 14, 28, 0.34)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, VIEW_W, VIEW_H);
      } else {
        // Stage 1: Seamless multi-band time-of-day crossfade parallax
        const t = Math.max(0, Math.min(1, (this.camX - (bg.transitionX - 420)) / 840));
        this.assets.drawParallaxBand(ctx, bg.name, bg.startBand, this.camX, VIEW_W, VIEW_H, 0.22);
        if (t > 0.01) {
          this.assets.drawParallaxBand(ctx, bg.name, bg.endBand, this.camX, VIEW_W, VIEW_H, 0.22, { alpha: t });
        }
        const grad = ctx.createLinearGradient(0, 0, 0, VIEW_H);
        grad.addColorStop(0, 'rgba(10, 12, 28, 0.06)');
        grad.addColorStop(0.75, 'rgba(10, 12, 28, 0.14)');
        grad.addColorStop(1, 'rgba(8, 10, 22, 0.36)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, VIEW_W, VIEW_H);
      }
    }

    _renderSolids(ctx) {
      const solids = this.level.solids;
      for (let i = 0; i < solids.length; i++) {
        const s = solids[i];
        if (s.x + s.w < this.camX - 100 || s.x > this.camX + VIEW_W + 100) continue;

        if (s.tile === 'roof_deck') {
          // Seamless Stage 1 Rooftop: left/right parapet caps ONLY at building edges, flat-edged interior tiles!
          const segW = 96;
          const topH = 74;
          const count = Math.ceil(s.w / segW);
          for (let k = 0; k < count; k++) {
            const tx = s.x + k * segW;
            const tw = Math.min(segW, s.x + s.w - tx);
            let slice = k % 2 === 0 ? 'roof_grate' : 'roof_solar';
            if (k === 0) slice = 'roof_left';
            else if (k === count - 1) slice = 'roof_right';
            this.assets.drawTile(ctx, 'rooftop', slice, tx, s.y - 8, tw + 1, topH);
            for (let wy = s.y + topH - 12; wy < s.y + s.h; wy += 48) {
              this.assets.drawTile(ctx, 'rooftop', (k % 2 === 0 ? 'wall_brick' : 'wall_metal'), tx, wy, tw + 1, 48);
            }
          }
        } else if (s.tile === 'street_road') {
          // Seamless flat side-view Stage 2 street slabs (ZERO V-notches!) + flush substructure
          const segW = 84;
          const topH = 62;
          const count = Math.ceil(s.w / segW);
          for (let k = 0; k < count; k++) {
            const tx = s.x + k * segW;
            const tw = Math.min(segW, s.x + s.w - tx);
            let slice = k % 3 === 1 ? 'road_drain' : 'road_mid';
            if (k === 0 && s.x > 0) slice = 'road_left';
            else if (k === count - 1 && s.x + s.w < this.level.width) slice = 'road_right';
            this.assets.drawTile(ctx, 'streets', slice, tx, s.y - 4, tw + 1, topH);
            for (let wy = s.y + topH - 5; wy < s.y + s.h; wy += 52) {
              this.assets.drawTile(ctx, 'streets', 'sub_wall', tx, wy, tw + 1, 52);
            }
          }
        } else if (s.tile === 'ship_deck') {
          // Seamless Stage 3 armored steel decks + enclosed armored pit-shaft edge walls!
          const segW = 96;
          const topH = 54;
          const count = Math.ceil(s.w / segW);
          const decks = ['deck_solid', 'deck_grate', 'deck_steel', 'deck_solid'];
          for (let k = 0; k < count; k++) {
            const tx = s.x + k * segW;
            const tw = Math.min(segW, s.x + s.w - tx);
            let slice = decks[k % decks.length];
            if ((k === 0 && s.leftPit) || (k === count - 1 && s.rightPit)) {
              slice = 'deck_hazard';
            }
            this.assets.drawTile(ctx, 'ship', slice, tx, s.y - 3, tw + 1, topH);
            ctx.fillStyle = '#192434';
            ctx.fillRect(tx, s.y + topH - 4, tw + 1, Math.max(0, s.h - topH + 10));
            ctx.fillStyle = '#2d3f58';
            ctx.fillRect(tx, s.y + topH - 4, tw + 1, 3);
          }
          // Armored vertical shaft edge trim lining pit chasms cleanly!
          if (s.leftPit) {
            this.assets.drawTile(ctx, 'ship', 'pillar', s.x, s.y + 44, 34, 60);
          }
          if (s.rightPit) {
            this.assets.drawTile(ctx, 'ship', 'pillar', s.x + s.w - 34, s.y + 44, 34, 60);
          }
        }

        if (this.debug) {
          ctx.strokeStyle = '#5effa8';
          ctx.lineWidth = 1.5;
          ctx.strokeRect(s.x, s.y, s.w, s.h);
        }
      }
    }

    _renderOneWays(ctx) {
      const list = this.level.oneWays;
      for (let i = 0; i < list.length; i++) {
        const p = list[i];
        if (p.x + p.w < this.camX - 100 || p.x > this.camX + VIEW_W + 100) continue;

        if (p.style === 'catwalk') {
          // Vertical steel support struts down to roof below so catwalks NEVER hang unsupported!
          if (p.supportBottomY) {
            const colH = Math.max(0, p.supportBottomY - (p.y + 24));
            for (const sx of [p.x + 12, p.x + p.w - 20]) {
              ctx.fillStyle = '#1a2233';
              ctx.fillRect(sx, p.y + 24, 9, colH);
              ctx.fillStyle = '#485873';
              ctx.fillRect(sx + 2, p.y + 24, 3, colH);
              ctx.fillStyle = '#6c7f9e';
              ctx.fillRect(sx + 2, p.y + 24, 1, colH);
            }
          }
          const endW = 64;
          this.assets.drawTile(ctx, 'rooftop', 'catwalk_l', p.x, p.y - 4, endW, 56);
          this.assets.drawTile(ctx, 'rooftop', 'catwalk_r', p.x + p.w - endW, p.y - 4, endW, 56);
          for (let mx = p.x + endW; mx < p.x + p.w - endW; mx += 64) {
            const mw = Math.min(64, p.x + p.w - endW - mx);
            this.assets.drawTile(ctx, 'rooftop', 'catwalk_m', mx, p.y - 4, mw + 1, 50);
          }
        } else if (p.style === 'overpass') {
          // Grounded Stage 2 steel I-beam overpass with real vertical support pillars reaching roadY!
          if (p.supportBottomY) {
            const pilH = Math.max(24, p.supportBottomY - (p.y + 34));
            this.assets.drawTile(ctx, 'streets', 'pillar', p.x + 8, p.y + 34, 34, pilH);
            this.assets.drawTile(ctx, 'streets', 'pillar', p.x + p.w - 42, p.y + 34, 34, pilH);
          }
          const endW = 86;
          const deckH = 42;
          this.assets.drawTile(ctx, 'streets', 'overpass_l', p.x, p.y - 3, endW, deckH);
          this.assets.drawTile(ctx, 'streets', 'overpass_r', p.x + p.w - endW, p.y - 3, endW, deckH);
          for (let mx = p.x + endW; mx < p.x + p.w - endW; mx += 72) {
            const mw = Math.min(72, p.x + p.w - endW - mx);
            this.assets.drawTile(ctx, 'streets', 'overpass_m', mx, p.y - 3, mw + 1, deckH);
          }
        } else if (p.style === 'ship_catwalk') {
          // Grounded Stage 3 industrial catwalk anchored by armored steel columns down to deckY!
          if (p.supportBottomY) {
            const colH = Math.max(20, p.supportBottomY - (p.y + 18));
            this.assets.drawTile(ctx, 'ship', 'pillar', p.x + 6, p.y + 18, 28, colH);
            this.assets.drawTile(ctx, 'ship', 'pillar', p.x + p.w - 34, p.y + 18, 28, colH);
          }
          const endW = 54;
          this.assets.drawTile(ctx, 'ship', 'catwalk_l', p.x, p.y - 3, endW, 44);
          this.assets.drawTile(ctx, 'ship', 'catwalk_r', p.x + p.w - endW, p.y - 3, endW, 44);
          for (let mx = p.x + endW; mx < p.x + p.w - endW; mx += 64) {
            const mw = Math.min(64, p.x + p.w - endW - mx);
            this.assets.drawTile(ctx, 'ship', 'catwalk_m', mx, p.y - 3, mw + 1, 26);
          }
        } else if (p.style === 'energy_bridge') {
          // Hard-light emitters mounted solidly onto vertical deck stanchions (NEVER floating in mid-air!)
          if (p.supportBottomY) {
            const stH = Math.max(24, p.supportBottomY - (p.y - 16));
            this.assets.drawTile(ctx, 'ship', 'pillar', p.x - 14, p.y - 16, 26, stH);
            this.assets.drawTile(ctx, 'ship', 'pillar', p.x + p.w - 12, p.y - 16, 26, stH);
          }
          const pulse = 0.82 + Math.sin(performance.now() * 0.008) * 0.18;
          const emW = 30;
          ctx.save();
          ctx.globalAlpha = pulse;
          this.assets.drawTile(ctx, 'ship', 'energy_beam', p.x + emW - 6, p.y - 3, p.w - emW * 2 + 12, 22);
          ctx.restore();
          this.assets.drawTile(ctx, 'ship', 'emit_l', p.x - 2, p.y - 15, emW, 42);
          this.assets.drawTile(ctx, 'ship', 'emit_r', p.x + p.w - emW + 2, p.y - 15, emW, 42);
        } else if (p.style === 'hover_deck_static') {
          // Self-contained anti-gravity hover platform with bobbing thruster glow!
          const bob = Math.sin(performance.now() * 0.005 + p.x * 0.01) * 2.5;
          this.assets.drawTile(ctx, 'ship', 'hover_deck', p.x - 6, p.y - 4 + bob, p.w + 12, 54);
        }

        if (this.debug) {
          ctx.strokeStyle = '#48e5ff';
          ctx.strokeRect(p.x, p.y, p.w, p.h);
        }
      }
    }

    _renderJumpPads(ctx) {
      for (let i = 0; i < this.level.jumpPads.length; i++) {
        const pad = this.level.jumpPads[i];
        if (pad.style === 'vent') {
          // Flush recessed sidewalk subway steam vent aligned seamlessly with road surface!
          this.assets.drawTile(ctx, 'streets', 'steam_vent', pad.x, pad.y + 2, pad.w, 62);
          const phase = (performance.now() * 0.06) % 28;
          ctx.save();
          ctx.strokeStyle = 'rgba(185, 238, 255, 0.58)';
          ctx.lineWidth = 2;
          for (let k = 0; k < 3; k++) {
            const lx = pad.x + 18 + k * 24;
            const ly = pad.y - ((phase + k * 9) % 28);
            ctx.beginPath();
            ctx.moveTo(lx, ly);
            ctx.lineTo(lx, ly - 14);
            ctx.stroke();
          }
          ctx.restore();
        } else {
          const glow = 0.45 + Math.sin(performance.now() * 0.01) * 0.2 + pad.pulse * 1.5;
          ctx.save();
          ctx.fillStyle = `rgba(72, 229, 255, ${Math.min(0.85, glow * 0.4)})`;
          ctx.fillRect(pad.x + 4, pad.y - 12, pad.w - 8, 14);
          ctx.restore();
          this.assets.drawTile(ctx, 'ship', 'jump_pad', pad.x, pad.y - 2, pad.w, 20);
        }
        if (this.debug) {
          ctx.strokeStyle = '#00f5d4';
          ctx.strokeRect(pad.x, pad.y, pad.w, pad.h);
        }
      }
    }

    _renderGoal(ctx, g) {
      const pulse = 0.5 + Math.sin(performance.now() * 0.006) * 0.35;
      ctx.save();
      // Glowing vertical extraction beam
      const grad = ctx.createLinearGradient(g.x, g.y - 180, g.x, g.y);
      grad.addColorStop(0, 'rgba(72, 229, 255, 0)');
      grad.addColorStop(0.5, `rgba(255, 61, 184, ${0.24 * pulse})`);
      grad.addColorStop(1, `rgba(72, 229, 255, ${0.62 * pulse})`);
      ctx.fillStyle = grad;
      ctx.fillRect(g.x - 28, g.y - 180, 56, 180);

      // Base pad
      ctx.fillStyle = '#182440';
      ctx.fillRect(g.x - 32, g.y - 10, 64, 10);
      ctx.fillStyle = '#48e5ff';
      ctx.fillRect(g.x - 26, g.y - 12, 52, 4);

      // Label
      ctx.font = 'bold 11px Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#48e5ff';
      ctx.fillText(g.label || 'EXIT', g.x, g.y - 124 + Math.sin(performance.now() * 0.005) * 4);
      ctx.fillStyle = '#ff3db8';
      ctx.fillText('▼', g.x, g.y - 108 + Math.sin(performance.now() * 0.005) * 4);
      ctx.restore();
    }

    _renderArenaWalls(ctx, arena) {
      const pulse = 0.45 + Math.sin(performance.now() * 0.012) * 0.25;
      ctx.save();
      for (const wx of [arena.minX + 2, arena.maxX - 8]) {
        ctx.fillStyle = `rgba(255, 61, 184, ${pulse})`;
        ctx.fillRect(wx, 0, 6, VIEW_H);
        ctx.fillStyle = '#fff';
        ctx.fillRect(wx + 2, 0, 2, VIEW_H);
      }
      ctx.restore();
    }

    // -------------------------------------------------------------------------
    // Pixel-Crisp HUD & Boss Health Bar & Debug Overlay
    // -------------------------------------------------------------------------
    _renderHUD(ctx) {
      const p = this.player;
      ctx.save();

      // Top-left Player Telemetry Card
      ctx.fillStyle = 'rgba(10, 14, 30, 0.84)';
      ctx.fillRect(14, 12, 248, 72);
      ctx.strokeStyle = '#3a4b82';
      ctx.lineWidth = 2;
      ctx.strokeRect(14, 12, 248, 72);

      // HP Label & Segmented Bar
      ctx.font = 'bold 11px Consolas, monospace';
      ctx.textAlign = 'left';
      ctx.fillStyle = '#eef3ff';
      ctx.fillText(`HP  ${Math.ceil(p.hp)}/${p.maxHp}`, 24, 29);

      const hpPct = Math.max(0, p.hp / p.maxHp);
      ctx.fillStyle = '#151b34';
      ctx.fillRect(24, 34, 166, 12);
      ctx.fillStyle = hpPct > 0.35 ? '#5effa8' : '#ff4757';
      ctx.fillRect(25, 35, Math.round(164 * hpPct), 10);
      // Pixel segments
      ctx.fillStyle = 'rgba(10, 14, 30, 0.45)';
      for (let sx = 40; sx < 188; sx += 16) ctx.fillRect(sx, 35, 2, 10);

      // Dash ready badge
      const dashReady = p.dashCooldown <= 0;
      ctx.fillStyle = dashReady ? '#48e5ff' : '#4a5578';
      ctx.fillRect(198, 34, 54, 12);
      ctx.fillStyle = '#070a18';
      ctx.font = 'bold 9px Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(dashReady ? 'DASH OK' : 'COOL', 225, 43);

      // Weapon Charge & Heat Gauge
      ctx.textAlign = 'left';
      ctx.font = 'bold 10px Consolas, monospace';
      const chargeRatio = p.overheated ? 0 : Math.max(0, Math.min(1, (p.chargeTime - 0.12) / 0.8));
      const barLabel = p.overheated
        ? 'CANNON OVERHEAT — VENTING!'
        : p.overchargeTimer > 0
          ? `COOLANT ACTIVE (${p.overchargeTimer.toFixed(1)}s)`
          : chargeRatio >= 0.98
            ? 'BEAM MAX CHARGE!'
            : chargeRatio >= 0.32
              ? 'SPIRAL CHARGING...'
              : 'CANNON HEAT / CHARGE';
      ctx.fillStyle = p.overheated ? '#ff4757' : (chargeRatio > 0.3 ? '#ff74ef' : '#9fb0de');
      ctx.fillText(barLabel, 24, 60);

      // Heat bar track
      ctx.fillStyle = '#151b34';
      ctx.fillRect(24, 65, 228, 10);
      // Heat fill
      const heatW = Math.round(226 * (p.heat / 100));
      ctx.fillStyle = p.overheated ? '#ff4757' : (p.heat > 72 ? '#ffae3b' : '#48e5ff');
      ctx.fillRect(25, 66, heatW, 4);
      // Charge fill underneath
      const chgW = Math.round(226 * chargeRatio);
      ctx.fillStyle = chargeRatio >= 0.98 ? '#ffffff' : '#ff3db8';
      ctx.fillRect(25, 70, chgW, 4);

      // Top-right Score, Combo & Stage Label
      ctx.fillStyle = 'rgba(10, 14, 30, 0.84)';
      ctx.fillRect(VIEW_W - 252, 12, 238, 56);
      ctx.strokeStyle = '#3a4b82';
      ctx.strokeRect(VIEW_W - 252, 12, 238, 56);

      ctx.textAlign = 'right';
      ctx.font = 'bold 11px Consolas, monospace';
      ctx.fillStyle = '#48e5ff';
      ctx.fillText(this.level.name, VIEW_W - 24, 29);

      ctx.font = 'bold 16px Consolas, monospace';
      ctx.fillStyle = '#ffffff';
      ctx.fillText(`SCORE ${String(this.score).padStart(7, '0')}`, VIEW_W - 24, 49);

      if (this.combo >= 2) {
        ctx.font = 'bold 11px Consolas, monospace';
        ctx.fillStyle = '#ffae3b';
        ctx.fillText(`${this.combo}x COMBO`, VIEW_W - 24, 62);
      } else {
        ctx.font = '10px Consolas, monospace';
        ctx.fillStyle = '#93a2cc';
        ctx.fillText(this.lastZoneLabel, VIEW_W - 24, 62);
      }

      // Boss Health Bar (Stage 3 Bridge)
      const boss = this.level.bossArena && this.level.bossArena.boss;
      if (boss && boss.alive) {
        const bw = 440;
        const bx = (VIEW_W - bw) * 0.5;
        const by = VIEW_H - 42;
        ctx.fillStyle = 'rgba(10, 12, 26, 0.9)';
        ctx.fillRect(bx - 8, by - 18, bw + 16, 36);
        ctx.strokeStyle = boss.shieldActive ? '#48e5ff' : '#ff4757';
        ctx.lineWidth = 2;
        ctx.strokeRect(bx - 8, by - 18, bw + 16, 36);

        ctx.textAlign = 'left';
        ctx.font = 'bold 11px Consolas, monospace';
        ctx.fillStyle = boss.shieldActive ? '#48e5ff' : '#ffae3b';
        ctx.fillText(
          boss.shieldActive ? `${boss.name}  [HEX SHIELD ACTIVE — USE CHARGE BEAM]` : boss.name,
          bx, by - 5
        );

        ctx.fillStyle = '#1b1024';
        ctx.fillRect(bx, by, bw, 11);
        const bpct = Math.max(0, boss.hp / boss.maxHp);
        const bGrad = ctx.createLinearGradient(bx, 0, bx + bw, 0);
        bGrad.addColorStop(0, '#ff3db8');
        bGrad.addColorStop(1, '#ff9f43');
        ctx.fillStyle = bGrad;
        ctx.fillRect(bx + 1, by + 1, Math.round((bw - 2) * bpct), 9);
      }

      // Zone / Alert Banner
      if (this.bannerTimer > 0) {
        const alpha = Math.min(1, this.bannerTimer * 1.6);
        ctx.globalAlpha = alpha;
        ctx.fillStyle = 'rgba(9, 13, 28, 0.85)';
        ctx.fillRect(VIEW_W * 0.5 - 240, 88, 480, 50);
        ctx.strokeStyle = '#ff3db8';
        ctx.lineWidth = 2;
        ctx.strokeRect(VIEW_W * 0.5 - 240, 88, 480, 50);
        ctx.textAlign = 'center';
        ctx.font = 'bold 17px Consolas, monospace';
        ctx.fillStyle = '#ffffff';
        ctx.fillText(this.bannerText, VIEW_W * 0.5, 111);
        if (this.bannerSub) {
          ctx.font = 'bold 11px Consolas, monospace';
          ctx.fillStyle = '#48e5ff';
          ctx.fillText(this.bannerSub, VIEW_W * 0.5, 129);
        }
      }

      ctx.restore();
    }

    _renderDebugOverlay(ctx) {
      const p = this.player;
      const activeProj = this.projectiles.reduce((n, pr) => n + (pr.active ? 1 : 0), 0);
      ctx.save();
      ctx.fillStyle = 'rgba(5, 8, 18, 0.86)';
      ctx.fillRect(14, 92, 305, 136);
      ctx.strokeStyle = '#5effa8';
      ctx.lineWidth = 1;
      ctx.strokeRect(14, 92, 305, 136);

      ctx.font = '11px Consolas, monospace';
      ctx.textAlign = 'left';
      ctx.fillStyle = '#5effa8';
      const lines = [
        `DEBUG [F1]  FPS: ${this.fps}  STAGE: ${this.stageIndex + 1}/3`,
        `POS: (${Math.round(p.x)}, ${Math.round(p.y)})  VEL: (${Math.round(p.vx)}, ${Math.round(p.vy)})`,
        `CAM: (${Math.round(this.camX)}, ${Math.round(this.camY)})  GROUNDED: ${p.grounded}  CROUCH: ${p.crouching}`,
        `SPRITE: row=${p.animRow} col=${p.animCol}  HEAT=${Math.round(p.heat)}%  CHG=${p.chargeTime.toFixed(2)}s`,
        `ENTITIES: enemies=${this.enemies.length} proj=${activeProj} fx=${this.impacts.length} pt=${this.particles.length}`,
        `BOXES: Solid=Grn OneWay=Cyn Cover=Ylw Enemy=Red`,
        `HOTKEYS: [1][2][3] Stage  [B] Boss  [H] Heal`,
      ];
      lines.forEach((ln, i) => ctx.fillText(ln, 22, 109 + i * 17));
      ctx.restore();
    }
  }

  window.addEventListener('DOMContentLoaded', () => {
    CM.game = new Game();
  });
})(window);
