// CYBER M'AID — Main Game Controller: Campaign Flow, VN, Safehouse, Menus, Physics Loop & HUD
(function (global) {
  'use strict';

  const CM = (global.CyberMaid = global.CyberMaid || {});

  const VIEW_W = 960;
  const VIEW_H = 540;
  const FIXED_DT = 1 / 60;

  const CHAPTER_META = [
    { index: 0, label: 'ACT I',   name: 'Neon Rooftops',       thumb: 'assets/bg_streets_sunset.jpeg?v=3',   intro: 'prologue',  outro: 'ch1_outro', startCodec: 's1_start' },
    { index: 1, label: 'ACT II',  name: 'Lower Streets',       thumb: 'assets/bg_streets_midnight.jpeg?v=3', intro: 'ch2_intro', outro: 'ch2_outro', startCodec: 's2_start' },
    { index: 2, label: 'ACT III', name: 'Dreadnought Valiant', thumb: 'assets/bg_ship_bridge.jpeg?v=3',     intro: 'ch3_intro', outro: null,        startCodec: 's3_start' },
  ];

  class InputManager {
    constructor(canvas) {
      this.keys = new Set();
      this.prevKeys = new Set();
      this.mouseFire = false;
      this.prevMouseFire = false;
      this.mouseX = VIEW_W * 0.65;
      this.mouseY = VIEW_H * 0.5;
      this.hasMouse = false;
      this.canvas = canvas;

      window.addEventListener('keydown', (e) => {
        const tag = (e.target && e.target.tagName) || '';
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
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

      canvas.addEventListener('mousemove', (e) => {
        const rect = canvas.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) return;
        this.mouseX = ((e.clientX - rect.left) / rect.width) * VIEW_W;
        this.mouseY = ((e.clientY - rect.top) / rect.height) * VIEW_H;
        this.hasMouse = true;
      });

      canvas.addEventListener('mousedown', (e) => {
        if (e.button === 0) this.mouseFire = true;
      });
      window.addEventListener('mouseup', (e) => {
        if (e.button === 0) this.mouseFire = false;
      });
      canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    }

    isDown(code) { return this.keys.has(code); }
    wasPressed(code) { return this.keys.has(code) && !this.prevKeys.has(code); }

    clear() {
      this.keys.clear();
      this.prevKeys.clear();
      this.mouseFire = false;
      this.prevMouseFire = false;
    }

    snapshot() {
      const left = this.isDown('KeyA') || this.isDown('ArrowLeft');
      const right = this.isDown('KeyD') || this.isDown('ArrowRight');
      const up = this.isDown('KeyW') || this.isDown('ArrowUp');
      const upPressed = this.wasPressed('KeyW') || this.wasPressed('ArrowUp');
      const down = this.isDown('KeyS') || this.isDown('ArrowDown');
      const spaceJump = this.isDown('Space');
      const spaceJumpPressed = this.wasPressed('Space');
      const dashHeld = this.isDown('ShiftLeft') || this.isDown('ShiftRight') || this.isDown('KeyK') || this.isDown('KeyX');
      const dashPressed = this.wasPressed('ShiftLeft') || this.wasPressed('ShiftRight') || this.wasPressed('KeyK') || this.wasPressed('KeyX');
      const fire = this.isDown('KeyJ') || this.isDown('KeyZ') || this.mouseFire;
      const firePressed = this.wasPressed('KeyJ') || this.wasPressed('KeyZ') || (this.mouseFire && !this.prevMouseFire);
      const teaPressed = this.wasPressed('KeyQ');

      return {
        left, right, up, upPressed, down,
        spaceJump, spaceJumpPressed,
        jump: spaceJump || up,
        jumpPressed: spaceJumpPressed || upPressed,
        dashHeld, dashPressed,
        fire, firePressed,
        teaPressed,
        mouseX: this.mouseX,
        mouseY: this.mouseY,
        hasMouse: this.hasMouse,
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

      this.save = new CM.SaveManager();
      this.assets = new CM.AssetManager();
      this.audio = new CM.SoundEngine();
      this.input = new InputManager(this.canvas);
      this.vn = new CM.VNController(this);
      this.codec = new CM.CodecHUD(this);

      // Apply persisted audio/scanline settings immediately
      this._applySettings();

      // Core states: 'loading' | 'menu' | 'vn' | 'safehouse' | 'playing' | 'paused' | 'clear' | 'gameover'
      this.state = 'loading';
      this.settingsReturnState = 'menu';
      this.campaignMode = true;
      this.pendingDeployStage = 0;
      this.stageIndex = 0;
      this.level = null;
      this.player = null;
      this.checkpoint = null;
      this.diffMult = this.save.getDifficultyMult();

      // World entity containers & projectile pool
      this.enemies = [];
      this.pendingSpawns = [];
      this.projectiles = Array.from({ length: 140 }, () => new CM.Projectile());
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
      this.stageClearDelay = 0;
      this._reactorVNPlayed = false;

      // Score & Rank Stats
      this.score = 0;
      this.stageStartScore = 0;
      this.combo = 0;
      this.maxCombo = 0;
      this.comboTimer = 0;
      this.stageTime = 0;
      this.kills = 0;
      this.totalKills = 0;
      this.damageTaken = 0;
      this.stageDataLogFound = false;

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

    _applySettings() {
      const s = this.save.data.settings;
      this.audio.setVolumes(s.bgmVol, s.sfxVol);
      this.audio.setMuted(s.muted);
      const scan = document.getElementById('scanlines');
      if (scan) scan.classList.toggle('off', !s.scanlines);
      this.diffMult = this.save.getDifficultyMult();
      this._updateAudioBadge();
      this._updateFooterControls();
    }

    _updateAudioBadge() {
      const el = document.getElementById('audio-badge');
      if (!el) return;
      const muted = this.audio.muted;
      el.textContent = muted ? 'AUDIO: OFF [M]' : 'AUDIO: ON [M]';
      el.style.color = muted ? '#ff4757' : '#48e5ff';
    }

    _updateFooterControls() {
      const el = document.getElementById('footer-controls');
      if (!el) return;
      const aimText = this.save.data.settings.aimMode === 'mouse' ? 'Mouse Aim + Click Fire' : 'W/S 8-Way Aim + J/Z/Click Fire';
      el.innerHTML = `<strong>CYBER M'AID</strong> — A/D Move · W/S Ladder · Space Jump · ${aimText} · Shift Dash · Q Tea Heal`;
    }

    _bindUI() {
      this.overlays = {
        loading:   document.getElementById('overlay-loading'),
        menu:      document.getElementById('overlay-menu'),
        paused:    document.getElementById('overlay-pause'),
        clear:     document.getElementById('overlay-clear'),
        gameover:  document.getElementById('overlay-gameover'),
        safehouse: document.getElementById('overlay-safehouse'),
      };
      this.modals = {
        callsign: document.getElementById('overlay-callsign'),
        chapters: document.getElementById('overlay-chapters'),
        gallery:  document.getElementById('overlay-gallery'),
        settings: document.getElementById('overlay-settings'),
        lightbox: document.getElementById('cg-lightbox'),
      };
      this.loadingBar = document.getElementById('loading-bar');
      this.loadingStatus = document.getElementById('loading-status');

      // Unlock Web Audio on first user interaction anywhere
      const unlockAudio = () => this.audio.ensure();
      window.addEventListener('pointerdown', unlockAudio, { once: true });
      window.addEventListener('keydown', unlockAudio, { once: true });

      // Main Menu Buttons
      document.getElementById('btn-continue').addEventListener('click', () => {
        this.audio.ensure();
        this.audio.playMenuConfirm();
        this.campaignMode = true;
        const ch = this.save.data.currentChapter;
        if (ch >= 3) {
          this.openChaptersModal();
        } else if (ch === 0) {
          this.playVN('prologue', () => this.startStage(0));
        } else {
          this.openSafehouse(ch);
        }
      });

      document.getElementById('btn-new-campaign').addEventListener('click', () => {
        this.audio.ensure();
        this.audio.playMenuConfirm();
        document.getElementById('input-callsign').value = this.save.data.operatorName || 'Master';
        this._openModal('callsign');
        setTimeout(() => document.getElementById('input-callsign').focus(), 40);
      });

      document.getElementById('btn-callsign-cancel').addEventListener('click', () => {
        this.audio.playMenuMove();
        this._closeModals();
      });

      const launchNew = () => {
        this.audio.ensure();
        this.audio.playMenuConfirm();
        const raw = document.getElementById('input-callsign').value;
        this.save.startNewCampaign(raw);
        this.campaignMode = true;
        this.score = 0;
        this.totalKills = 0;
        this._closeModals();
        this.playVN('prologue', () => this.startStage(0));
      };
      document.getElementById('btn-callsign-go').addEventListener('click', launchNew);
      document.getElementById('input-callsign').addEventListener('keydown', (e) => {
        if (e.code === 'Enter') launchNew();
      });

      document.getElementById('btn-chapters').addEventListener('click', () => {
        this.audio.ensure();
        this.audio.playMenuConfirm();
        this.openChaptersModal();
      });
      document.getElementById('btn-chapters-back').addEventListener('click', () => {
        this.audio.playMenuMove();
        this._closeModals();
      });
      document.getElementById('chk-arcade-unlock').addEventListener('change', (e) => {
        this.save.data.arcadeUnlockAll = !!e.target.checked;
        this.save.save();
        this._renderChapterCards();
      });

      document.getElementById('btn-gallery').addEventListener('click', () => {
        this.audio.ensure();
        this.audio.playMenuConfirm();
        this.openGalleryModal();
      });
      document.getElementById('btn-gallery-back').addEventListener('click', () => {
        this.audio.playMenuMove();
        this._closeModals();
        this.audio.playTrack('menu');
      });
      document.getElementById('lightbox-close').addEventListener('click', () => {
        this.modals.lightbox.classList.remove('visible');
      });

      document.querySelectorAll('.tab-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          this.audio.playMenuMove();
          document.querySelectorAll('.tab-btn').forEach((b) => b.classList.remove('active'));
          document.querySelectorAll('.tab-pane').forEach((p) => p.classList.remove('active'));
          btn.classList.add('active');
          document.getElementById('tab-' + btn.dataset.tab).classList.add('active');
        });
      });

      // Settings Modal
      document.getElementById('btn-settings').addEventListener('click', () => {
        this.audio.ensure();
        this.audio.playMenuConfirm();
        this.settingsReturnState = 'menu';
        this.openSettingsModal();
      });
      document.getElementById('btn-pause-settings').addEventListener('click', () => {
        this.audio.playMenuConfirm();
        this.settingsReturnState = 'paused';
        this.openSettingsModal();
      });
      document.getElementById('btn-settings-back').addEventListener('click', () => {
        this.audio.playMenuMove();
        this._closeModals();
      });
      this._bindSettingsControls();

      // Safehouse Buttons
      document.getElementById('btn-safe-menu').addEventListener('click', () => {
        this.audio.playMenuMove();
        this.goToMenu();
      });
      document.getElementById('btn-safe-deploy').addEventListener('click', () => {
        this.audio.playMenuConfirm();
        const stIdx = this.pendingDeployStage;
        const meta = CHAPTER_META[stIdx];
        if (meta && meta.intro && this.campaignMode) {
          this.playVN(meta.intro, () => this.startStage(stIdx));
        } else {
          this.startStage(stIdx);
        }
      });

      // Pause Buttons
      document.getElementById('btn-resume').addEventListener('click', () => this.resumeGame());
      document.getElementById('btn-pause-checkpoint').addEventListener('click', () => {
        this.startStage(this.stageIndex, { fromCheckpoint: !!this.checkpoint });
      });
      document.getElementById('btn-restart-stage').addEventListener('click', () => {
        this.score = this.stageStartScore;
        this.startStage(this.stageIndex);
      });
      document.getElementById('btn-to-title').addEventListener('click', () => this.goToMenu());

      // Clear Buttons
      document.getElementById('btn-next-stage').addEventListener('click', () => this._advanceAfterClear());
      document.getElementById('btn-clear-title').addEventListener('click', () => this.goToMenu());

      // Game Over Buttons
      document.getElementById('btn-retry-cp').addEventListener('click', () => {
        this.startStage(this.stageIndex, { fromCheckpoint: !!this.checkpoint });
      });
      document.getElementById('btn-retry').addEventListener('click', () => {
        this.score = this.stageStartScore;
        this.startStage(this.stageIndex);
      });
      document.getElementById('btn-gameover-title').addEventListener('click', () => this.goToMenu());

      document.getElementById('audio-badge').addEventListener('click', () => this._toggleMute());

      // Global shortcut keys
      window.addEventListener('keydown', (e) => {
        const tag = (e.target && e.target.tagName) || '';
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

        if (e.code === 'F1') {
          this.debug = !this.debug;
          return;
        }
        if (e.code === 'KeyM') {
          this._toggleMute();
          return;
        }
        if ((e.code === 'KeyP' || e.code === 'Escape') && !this._anyModalOpen()) {
          if (this.state === 'playing') this.pauseGame();
          else if (this.state === 'paused') this.resumeGame();
          return;
        }
        if (e.code === 'Escape' && this._anyModalOpen()) {
          this._closeModals();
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
            this.player.teaFlasks = this.player.maxTeaFlasks;
            this.spawnFloatingText(this.player.x, this.player.y - 80, 'DEBUG HEAL', '#5effa8');
          } else if (e.code === 'KeyB') {
            if (this.stageIndex !== 2) this.startStage(2);
            this.player.x = 3695;
            this.player.y = this.level.bossArena.floorY;
            this.camX = 3560;
          } else if (e.code === 'KeyN' && this.level.miniBossArena) {
            this.player.x = this.level.miniBossArena.triggerX + 20;
            this.camX = this.level.miniBossArena.minX;
          } else if (e.code === 'KeyL' && this.level.vnTrigger) {
            this.player.x = this.level.vnTrigger.x + 4;
          }
        }
      });
    }

    _bindSettingsControls() {
      const bgm = document.getElementById('set-bgm');
      const sfx = document.getElementById('set-sfx');
      const diff = document.getElementById('set-diff');
      const aim = document.getElementById('set-aim');
      const txt = document.getElementById('set-text');
      const scan = document.getElementById('set-scanlines');
      const note = document.getElementById('settings-note');

      bgm.addEventListener('input', () => {
        const v = Number(bgm.value) / 100;
        document.getElementById('set-bgm-val').textContent = `${bgm.value}%`;
        this.save.updateSetting('bgmVol', v);
        this.audio.setVolumes(v, this.save.data.settings.sfxVol);
      });
      sfx.addEventListener('input', () => {
        const v = Number(sfx.value) / 100;
        document.getElementById('set-sfx-val').textContent = `${sfx.value}%`;
        this.save.updateSetting('sfxVol', v);
        this.audio.setVolumes(this.save.data.settings.bgmVol, v);
      });
      diff.addEventListener('change', () => {
        this.save.updateSetting('difficulty', diff.value);
        this.diffMult = this.save.getDifficultyMult();
      });
      aim.addEventListener('change', () => {
        this.save.updateSetting('aimMode', aim.value);
        this._updateFooterControls();
      });
      txt.addEventListener('change', () => {
        this.save.updateSetting('textSpeed', txt.value);
      });
      scan.addEventListener('change', () => {
        this.save.updateSetting('scanlines', !!scan.checked);
        document.getElementById('scanlines').classList.toggle('off', !scan.checked);
      });
      document.getElementById('btn-reset-save').addEventListener('click', () => {
        if (note.dataset.armed !== '1') {
          note.dataset.armed = '1';
          note.textContent = 'Click RESET again to wipe all progress!';
          setTimeout(() => { note.dataset.armed = '0'; note.textContent = 'Changes save automatically.'; }, 4000);
          return;
        }
        this.save.resetAll();
        this._applySettings();
        this._refreshMenu();
        this.openSettingsModal();
        note.dataset.armed = '0';
        note.textContent = 'All save data cleared.';
      });
    }

    _anyModalOpen() {
      return Object.values(this.modals).some((el) => el.classList.contains('visible'));
    }

    _openModal(name) {
      Object.entries(this.modals).forEach(([k, el]) => {
        el.classList.toggle('visible', k === name);
      });
    }

    _closeModals() {
      Object.values(this.modals).forEach((el) => el.classList.remove('visible'));
    }

    _toggleMute() {
      const muted = this.audio.toggleMute();
      this.save.updateSetting('muted', muted);
      this._updateAudioBadge();
    }

    setState(next) {
      this.state = next;
      Object.entries(this.overlays).forEach(([k, el]) => {
        el.classList.toggle('visible', k === next);
      });
      if (next !== 'playing') {
        this.audio.stopChargeHum();
        if (next !== 'paused') this.codec.reset();
      }
      if (next !== 'vn') {
        document.getElementById('overlay-vn').classList.remove('visible');
      }
    }

    pauseGame() {
      this.audio.pauseMusic();
      this.setState('paused');
    }

    resumeGame() {
      this.input.clear();
      this.setState('playing');
      this.audio.resumeMusic();
    }

    _refreshMenu() {
      const d = this.save.data;
      const contBtn = document.getElementById('btn-continue');
      const contMeta = document.getElementById('continue-meta');
      if (d.hasStartedCampaign) {
        contBtn.classList.remove('hidden');
        const label = d.currentChapter >= 3 ? 'CAMPAIGN COMPLETE — REPLAY' : `${CHAPTER_META[d.currentChapter].label}: ${CHAPTER_META[d.currentChapter].name.toUpperCase()}`;
        contMeta.textContent = `${label} // ${d.operatorName.toUpperCase()}`;
      } else {
        contBtn.classList.add('hidden');
      }
      document.getElementById('menu-credits-badge').textContent = `CREDITS: ${d.credits}¢`;
      document.getElementById('menu-endings-badge').textContent = `ENDINGS: ${d.endingsSeen.length}/2`;
    }

    goToMenu() {
      this._closeModals();
      this.vn.active = false;
      this.stageClearDelay = 0;
      this.input.clear();
      this.codec.reset();
      this._refreshMenu();
      this.setState('menu');
      this.audio.playTrack('menu');
    }

    openChaptersModal() {
      document.getElementById('chk-arcade-unlock').checked = !!this.save.data.arcadeUnlockAll;
      this._renderChapterCards();
      this._openModal('chapters');
    }

    _renderChapterCards() {
      const grid = document.getElementById('chapter-grid');
      const d = this.save.data;
      grid.innerHTML = '';
      CHAPTER_META.forEach((meta) => {
        const rec = d.stageRecords[meta.index];
        const unlocked = d.arcadeUnlockAll || meta.index === 0 || meta.index <= d.currentChapter || (d.stageRecords[meta.index - 1] && d.stageRecords[meta.index - 1].cleared);
        const card = document.createElement('div');
        card.className = 'chapter-card' + (unlocked ? '' : ' locked');
        card.innerHTML = `
          <div class="chapter-thumb" style="background-image:url('${meta.thumb}')">
            ${rec.bestRank ? `<div class="chapter-rank-badge">${rec.bestRank}</div>` : ''}
          </div>
          <div class="chapter-info">
            <div class="chapter-title">${meta.label} — ${meta.name}</div>
            <div class="chapter-stats">
              BEST SCORE: ${rec.bestScore.toLocaleString()}<br>
              BEST TIME: ${rec.bestTime !== null ? rec.bestTime.toFixed(1) + 's' : '--'}<br>
              DATA LOG: ${rec.dataLog ? '★ DECRYPTED' : '○ MISSING'}
            </div>
            <div class="chapter-actions">
              <button class="btn-primary js-play" ${unlocked ? '' : 'disabled'}>${unlocked ? 'PLAY' : 'LOCKED'}</button>
              <button class="btn-secondary js-shop" ${unlocked ? '' : 'disabled'}>PARLOR</button>
            </div>
          </div>`;
        if (unlocked) {
          card.querySelector('.js-play').addEventListener('click', () => {
            this.audio.playMenuConfirm();
            this.campaignMode = false;
            this._closeModals();
            this.startStage(meta.index);
          });
          card.querySelector('.js-shop').addEventListener('click', () => {
            this.audio.playMenuConfirm();
            this.campaignMode = false;
            this._closeModals();
            this.openSafehouse(meta.index);
          });
        }
        grid.appendChild(card);
      });
    }

    openGalleryModal() {
      this._renderCodex();
      this._renderGalleryCGs();
      this._renderSoundTest();
      this._openModal('gallery');
    }

    _renderCodex() {
      const list = document.getElementById('codex-list');
      const detail = document.getElementById('codex-detail');
      const unlocked = this.save.data.unlockedCodex;
      const op = this.save.data.operatorName;
      list.innerHTML = '';

      const showEntry = (entry) => {
        detail.innerHTML = `
          <div class="eyebrow">${entry.tag}</div>
          <h3>${entry.title.replace(/\{OPERATOR\}/g, op)}</h3>
          <p>${entry.text.replace(/\{OPERATOR\}/g, op)}</p>`;
      };

      let firstShown = false;
      CM.STORY.CODEX.forEach((entry) => {
        const ok = unlocked.includes(entry.id);
        const btn = document.createElement('button');
        btn.className = 'codex-item' + (ok ? '' : ' locked');
        btn.innerHTML = `<small>${entry.tag}</small>${ok ? entry.title.replace(/\{OPERATOR\}/g, op) : '??? LOCKED DATA LOG'}`;
        if (ok) {
          btn.addEventListener('click', () => {
            this.audio.playMenuMove();
            list.querySelectorAll('.codex-item').forEach((b) => b.classList.remove('active'));
            btn.classList.add('active');
            showEntry(entry);
          });
          if (!firstShown) {
            firstShown = true;
            btn.classList.add('active');
            showEntry(entry);
          }
        }
        list.appendChild(btn);
      });
    }

    _renderGalleryCGs() {
      const grid = document.getElementById('cg-grid');
      const unlocked = this.save.data.unlockedCGs;
      grid.innerHTML = '';
      CM.STORY.GALLERY_ITEMS.forEach((item) => {
        const ok = unlocked.includes(item.id);
        const card = document.createElement('div');
        card.className = 'cg-card' + (ok ? '' : ' locked');
        card.innerHTML = `
          <div class="cg-card-img" style="${ok ? `background-image:url('${item.src}')` : ''}">
            ${ok ? '' : `LOCKED — ${item.hint}`}
          </div>
          <div class="cg-card-label">${ok ? item.title : 'ENCRYPTED MEMORY'}</div>`;
        if (ok) {
          card.addEventListener('click', () => {
            this.audio.playMenuConfirm();
            document.getElementById('lightbox-img').src = item.src;
            document.getElementById('lightbox-title').textContent = item.title;
            this.modals.lightbox.classList.add('visible');
          });
        }
        grid.appendChild(card);
      });
    }

    _renderSoundTest() {
      const list = document.getElementById('sound-list');
      list.innerHTML = '';
      Object.entries(CM.TRACKS).forEach(([id, track]) => {
        const btn = document.createElement('button');
        btn.className = 'sound-btn' + (this.audio.currentTrack === id ? ' playing' : '');
        btn.innerHTML = `<span>${track.title}</span><span class="track-tag">▶ PLAY</span>`;
        btn.addEventListener('click', () => {
          this.audio.ensure();
          this.audio.playTrack(id);
          list.querySelectorAll('.sound-btn').forEach((b) => b.classList.remove('playing'));
          btn.classList.add('playing');
        });
        list.appendChild(btn);
      });
    }

    openSettingsModal() {
      const s = this.save.data.settings;
      document.getElementById('set-bgm').value = Math.round(s.bgmVol * 100);
      document.getElementById('set-bgm-val').textContent = `${Math.round(s.bgmVol * 100)}%`;
      document.getElementById('set-sfx').value = Math.round(s.sfxVol * 100);
      document.getElementById('set-sfx-val').textContent = `${Math.round(s.sfxVol * 100)}%`;
      document.getElementById('set-diff').value = s.difficulty;
      document.getElementById('set-aim').value = s.aimMode;
      document.getElementById('set-text').value = s.textSpeed;
      document.getElementById('set-scanlines').checked = !!s.scanlines;
      this._openModal('settings');
    }

    playVN(sceneId, onComplete) {
      this.input.clear();
      this.codec.reset();
      this.setState('vn');
      this.vn.play(sceneId, () => {
        if (onComplete) onComplete();
      });
    }

    openSafehouse(nextStageIdx) {
      this.pendingDeployStage = nextStageIdx;
      const meta = CHAPTER_META[nextStageIdx] || CHAPTER_META[0];
      document.getElementById('safehouse-title').textContent = `PREPARING FOR ${meta.label}: ${meta.name.toUpperCase()}`;
      this.setState('safehouse');
      this.audio.playTrack('vn_cozy');
      this._renderSafehouse();
    }

    _renderSafehouse() {
      const d = this.save.data;
      const op = d.operatorName;
      document.getElementById('safehouse-credits-val').textContent = `${d.credits}¢`;

      // Teas
      const teaList = document.getElementById('tea-list');
      teaList.innerHTML = '';
      CM.STORY.TEAS.forEach((tea) => {
        const btn = document.createElement('button');
        btn.className = 'tea-card' + (d.teaBuff === tea.id ? ' active' : '');
        btn.innerHTML = `<strong>${tea.name}</strong><span>${tea.buff}</span><small>${tea.notes}</small>`;
        btn.addEventListener('click', () => {
          this.audio.playTeaPour();
          this.save.setTeaBuff(tea.id);
          document.getElementById('safehouse-maid').src = CM.STORY.PORTRAITS.maid_smug;
          document.getElementById('safehouse-quote').textContent = `"${tea.maidQuote.replace(/\{OPERATOR\}/g, op)}"`;
          this._renderSafehouse();
        });
        teaList.appendChild(btn);
      });

      // Upgrades
      const upgList = document.getElementById('upgrade-list');
      upgList.innerHTML = '';
      CM.UPGRADE_CATALOG.forEach((info) => {
        const lvl = d.upgrades[info.key] || 0;
        const cost = this.save.getUpgradeCost(info.key);
        const card = document.createElement('div');
        card.className = 'upg-card';
        const pips = Array.from({ length: info.maxLevel }, (_, i) => `<span class="upg-pip ${i < lvl ? 'filled' : ''}"></span>`).join('');
        card.innerHTML = `
          <div class="upg-top"><span>${info.name}</span><span>LV ${lvl}/${info.maxLevel}</span></div>
          <div class="upg-pips">${pips}</div>
          <div class="upg-short">${info.short}</div>
          <div class="upg-desc">${info.desc}</div>
          <button class="upg-buy" ${cost === null || d.credits < cost ? 'disabled' : ''}>
            ${cost === null ? 'MAXED' : `INSTALL — ${cost}¢`}
          </button>`;
        if (cost !== null && d.credits >= cost) {
          card.querySelector('.upg-buy').addEventListener('click', () => {
            if (this.save.buyUpgrade(info.key)) {
              this.audio.playUpgradeBuy();
              document.getElementById('safehouse-maid').src = CM.STORY.PORTRAITS.maid_calm;
              document.getElementById('safehouse-quote').textContent = `"${info.maidLine}"`;
              this._renderSafehouse();
            }
          });
        }
        upgList.appendChild(card);
      });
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
          this._refreshMenu();
          this.setState('menu');
          this.audio.playTrack('menu');
          this._lastTime = performance.now();
          requestAnimationFrame((t) => this._loop(t));
        })
        .catch((err) => {
          this.loadingStatus.textContent = 'Asset Error: ' + err.message;
        });
    }

    loadStage(idx, previewOnly = false, opts = {}) {
      const fromCp = !!opts.fromCheckpoint && this.checkpoint;
      this.stageIndex = idx;
      this.diffMult = this.save.getDifficultyMult();
      this.level = CM.createStage(idx);

      const spawnPos = fromCp ? { x: this.checkpoint.x, y: this.checkpoint.y } : this.level.spawn;
      this.player = new CM.Player(spawnPos.x, spawnPos.y);
      this.player.applyStats(this.save.getEffectiveStats());

      this.enemies = [];
      this.pendingSpawns = this.level.spawns
        .map((s) => ({ ...s, spawned: fromCp && s.x < spawnPos.x - 160 }))
        .filter((s) => !s.spawned);
      this.projectiles.forEach((p) => (p.active = false));
      this.impacts = [];
      this.particles = [];
      this.pickups = [];
      this.floatingTexts = [];
      this.stageClearDelay = 0;

      // Mark already-collected Data Logs & activated checkpoint when retrying from checkpoint
      if (this.level.dataLogs) {
        this.level.dataLogs.forEach((dl) => {
          if (this.save.data.stageRecords[idx].dataLog) dl.collected = true;
        });
      }
      if (fromCp && this.level.checkpoints) {
        this.level.checkpoints.forEach((cp) => {
          if (cp.x <= spawnPos.x + 20) cp.activated = true;
        });
      } else if (!previewOnly) {
        this.checkpoint = null;
        this.stageTime = 0;
        this.kills = 0;
        this.damageTaken = 0;
        this.maxCombo = 0;
        this.stageDataLogFound = false;
      }

      if (!fromCp && !previewOnly) {
        this._reactorVNPlayed = false;
      }
      if (this.level.vnTrigger && (this._reactorVNPlayed || (fromCp && spawnPos.x > this.level.vnTrigger.x))) {
        this.level.vnTrigger.triggered = true;
      }

      this.camX = Math.max(0, Math.min(this.level.width - VIEW_W, spawnPos.x - VIEW_W * 0.4));
      this.camY = 0;
      this.lookAheadX = 60;
      this.shakeMag = 0;
      this.hitstopTimer = 0;
      this.combo = 0;
      this.comboTimer = 0;
      this.lastZoneLabel = this.level.subZones[0] ? this.level.subZones[0].label : '';

      if (!previewOnly) {
        if (!fromCp) this.stageStartScore = this.score;
        this.showBanner(
          fromCp ? 'CHECKPOINT RESTORED' : this.level.name,
          this.lastZoneLabel,
          2.2
        );
      }
    }

    startStage(idx, opts = {}) {
      this._closeModals();
      this.input.clear();
      this.codec.reset();
      this.loadStage(idx, false, opts);
      this.setState('playing');
      this.audio.startMusic(idx);
      const meta = CHAPTER_META[idx];
      if (!opts.fromCheckpoint && meta && meta.startCodec) {
        this.codec.trigger(meta.startCodec);
      }
    }

    showBanner(title, sub = '', dur = 2.0) {
      this.bannerText = title;
      this.bannerSub = sub;
      this.bannerTimer = dur;
    }

    // -------------------------------------------------------------------------
    // Combat & FX Helpers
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
      this.floatingTexts.push({ x, y, text, color, vy: -46, life: 0.9, maxLife: 0.9 });
    }

    addShake(amount) { this.shakeMag = Math.min(18, Math.max(this.shakeMag, amount)); }
    triggerHitstop(seconds) { this.hitstopTimer = Math.max(this.hitstopTimer, seconds); }

    addScore(points, x, y, isKill = false) {
      this.combo++;
      if (this.combo > this.maxCombo) this.maxCombo = this.combo;
      this.comboTimer = 4.2;
      const mult = Math.min(4, 1 + Math.floor((this.combo - 1) / 3) * 0.5);
      const gained = Math.round(points * mult);
      this.score += gained;
      if (isKill) {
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

    onMiniBossDefeated(mb) {
      const arena = this.level.miniBossArena;
      if (arena) {
        arena.cleared = true;
        arena.active = false;
        arena.boss = null;
        this.level.bounds.minX = 0;
        this.level.bounds.maxX = this.level.width;
        if (this.level.goal) this.level.goal.locked = false;
        if (arena.codecClear) this.codec.trigger(arena.codecClear);
      }
      this.audio.startMusic(this.stageIndex);
      this.showBanner(`${mb.name} DESTROYED!`, this.level.goal ? `${this.level.goal.label} UNLOCKED!` : 'ZONE CLEARED', 2.6);
      this.pickups.push(new CM.Pickup(mb.x, mb.y - 20, 'hp'));
    }

    onBossDefeated() {
      this.audio.playStageClear();
      this.showBanner('DREADNOUGHT DESTROYED!', 'ORBITAL SECTOR LIBERATED', 3.0);
      this.stageClearDelay = 1.5; // Ticked safely inside _step (no uncancellable setTimeout!)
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

      if (this.state === 'vn') {
        this.vn.update(rawDt);
      } else if (this.state === 'playing') {
        this.codec.update(rawDt);
        this._accumulator += rawDt;
        while (this._accumulator >= FIXED_DT) {
          this._step(FIXED_DT);
          this._accumulator -= FIXED_DT;
          if (this.state !== 'playing') break;
        }
      } else if (this.state === 'menu') {
        this.camX = (this.camX + rawDt * 24) % Math.max(1, (this.level ? this.level.width : 1920) - VIEW_W);
      }

      this._render();
      requestAnimationFrame((t) => this._loop(t));
    }

    _step(dt) {
      const snap = this.input.snapshot();
      this.input.endFrame();

      if (this.stageClearDelay > 0) {
        this.stageClearDelay -= dt;
        if (this.stageClearDelay <= 0) {
          this._triggerStageClear();
          return;
        }
      }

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

      for (let i = 0; i < this.level.movingPlatforms.length; i++) this.level.movingPlatforms[i].update(dt);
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
      for (let i = 0; i < this.level.destructibles.length; i++) this.level.destructibles[i].update(dt);

      // Checkpoints, Data Logs & One-Shot Codec Events
      if (this.level.checkpoints) {
        for (let i = 0; i < this.level.checkpoints.length; i++) this.level.checkpoints[i].update(dt, this.player, this);
      }
      if (this.level.dataLogs) {
        for (let i = 0; i < this.level.dataLogs.length; i++) this.level.dataLogs[i].update(dt, this.player, this);
      }
      if (this.level.codecEvents) {
        for (let i = 0; i < this.level.codecEvents.length; i++) {
          const ev = this.level.codecEvents[i];
          if (!ev.triggered && this.player.x >= ev.x) {
            ev.triggered = true;
            this.codec.trigger(ev.codecId);
          }
        }
      }

      // Stage 3 Mid-Stage Reactor Reveal VN Cutscene!
      const vt = this.level.vnTrigger;
      if (vt && !vt.triggered && this.player.x >= vt.x) {
        vt.triggered = true;
        this._reactorVNPlayed = true;
        this.playVN(vt.sceneId, () => {
          this.input.clear();
          this.setState('playing');
          this.audio.startMusic(this.stageIndex);
        });
        return;
      }

      // Spawn approaching enemies ahead of camera
      const spawnEdge = this.camX + VIEW_W + 170;
      for (let i = 0; i < this.pendingSpawns.length; i++) {
        const sp = this.pendingSpawns[i];
        if (!sp.spawned && sp.x <= spawnEdge) {
          sp.spawned = true;
          this._spawnEnemy(sp);
        }
      }

      this.player.update(dt, snap, this.level, this);

      for (let i = this.enemies.length - 1; i >= 0; i--) {
        const e = this.enemies[i];
        e.update(dt, this.level, this.player, this);
        if (!e.alive) this.enemies.splice(i, 1);
      }

      for (let i = 0; i < this.projectiles.length; i++) {
        if (this.projectiles[i].active) this.projectiles[i].update(dt, this.level, this);
      }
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
        pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.vy += pt.gravity * dt; pt.life -= dt;
        if (pt.life <= 0) this.particles.splice(i, 1);
      }
      for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
        const ft = this.floatingTexts[i];
        ft.y += ft.vy * dt; ft.life -= dt;
        if (ft.life <= 0) this.floatingTexts.splice(i, 1);
      }

      // Zone banner announcements
      let currentZone = this.lastZoneLabel;
      for (let i = 0; i < this.level.subZones.length; i++) {
        if (this.player.x >= this.level.subZones[i].x) currentZone = this.level.subZones[i].label;
      }
      if (currentZone && currentZone !== this.lastZoneLabel) {
        this.lastZoneLabel = currentZone;
        this.showBanner(currentZone, this.level.name, 1.9);
      }

      this._updateMiniBossArena();
      this._updateBossArena();

      // Goal beacon check (must defeat Mini-Boss first!)
      if (this.level.goal && this.player.alive && !this.level.goal.locked) {
        const g = this.level.goal;
        const gBox = { x: g.x - g.w * 0.5, y: g.y - g.h, w: g.w, h: g.h };
        if (CM.aabbOverlap(this.player.getHitbox(), gBox)) {
          this.audio.playStageClear();
          this._triggerStageClear();
          return;
        }
      }

      // Game Over
      if (!this.player.alive) {
        this.audio.pauseMusic();
        document.getElementById('btn-retry-cp').style.display = this.checkpoint ? 'inline-block' : 'none';
        document.getElementById('gameover-stats').innerHTML =
          `STAGE: ${this.level.name}<br>SCORE: ${this.score.toLocaleString()}<br>TARGETS CLEARED: ${this.kills}` +
          (this.checkpoint ? '<br>CHECKPOINT READY' : '');
        this.setState('gameover');
        return;
      }

      // Follow camera
      const targetLook = this.player.facing * 95;
      this.lookAheadX += (targetLook - this.lookAheadX) * Math.min(1, dt * 5.2);
      let desiredCamX = this.player.x + this.lookAheadX - VIEW_W * 0.48;
      const minCam = this.level.bounds.minX;
      const maxCam = Math.max(minCam, this.level.bounds.maxX - VIEW_W);
      desiredCamX = Math.max(minCam, Math.min(maxCam, desiredCamX));
      this.camX += (desiredCamX - this.camX) * Math.min(1, dt * 8.5);
    }

    _spawnEnemy(sp) {
      let e = null;
      if (sp.type === 'light') e = new CM.LightTrooper(sp);
      else if (sp.type === 'heavy') e = new CM.HeavyTrooper(sp);
      else if (sp.type === 'drone') e = new CM.HoverDrone(sp);
      else if (sp.type === 'boss') e = new CM.BossCommander(sp);
      if (e) {
        e.hp = Math.round(e.hp * this.diffMult.enemyHp);
        e.maxHp = e.hp;
        this.enemies.push(e);
      }
    }

    _updateMiniBossArena() {
      const arena = this.level.miniBossArena;
      if (!arena || arena.cleared) return;
      if (!arena.active && this.player.x >= arena.triggerX) {
        arena.active = true;
        this.level.bounds.minX = arena.minX;
        this.level.bounds.maxX = arena.maxX;
        this.audio.playBossWarning();
        this.audio.playTrack('boss');
        const mb = arena.type === 'valkyrie'
          ? new CM.ValkyrieAce({ x: arena.spawnX, y: arena.spawnY, minX: arena.minX, maxX: arena.maxX })
          : new CM.IroncladBastion({ x: arena.spawnX, y: arena.spawnY });
        mb.hp = Math.round(mb.hp * this.diffMult.enemyHp);
        mb.maxHp = mb.hp;
        arena.boss = mb;
        this.enemies.push(mb);
        this.showBanner(`ALERT // ${mb.name}`, 'DEFEAT TO UNLOCK EXTRACTION', 2.6);
        if (arena.codecStart) this.codec.trigger(arena.codecStart);
      }
    }

    _updateBossArena() {
      const arena = this.level.bossArena;
      if (!arena) return;

      if (!arena.active && this.player.x >= arena.triggerX) {
        arena.active = true;
        arena.wave = 1;
        this.level.bounds.minX = arena.minX;
        this.level.bounds.maxX = arena.maxX;
        this.audio.playBossWarning();
        this.audio.playTrack('boss');
        this.codec.trigger('s3_bridge_wave');
        this.showBanner('ALERT // COMMAND BRIDGE LOCKED', 'WAVE 1 — BRIDGE VANGUARD', 2.4);
        this._spawnEnemy({ type: 'drone', x: arena.minX + 240, y: 185, patrolDist: 140 });
        this._spawnEnemy({ type: 'drone', x: arena.maxX - 220, y: 195, patrolDist: 140 });
        this._spawnEnemy({ type: 'light', x: arena.maxX - 160, y: arena.floorY, patrolDist: 160 });
        this._spawnEnemy({ type: 'light', x: arena.maxX - 280, y: arena.floorY, patrolDist: 160 });
        return;
      }

      if (arena.active && arena.wave === 1) {
        const liveInArena = this.enemies.some((e) => e.alive && e.x >= arena.minX - 60);
        if (!liveInArena) {
          arena.wave = 2;
          this.audio.playBossWarning();
          this.addShake(8);
          this.codec.trigger('s3_boss_start');
          this.showBanner('WARNING // BOSS ENGAGED', 'DREADNOUGHT VALIANT — CHARGED BEAM BREAKS SHIELD', 3.0);
          const boss = new CM.BossCommander({ x: arena.maxX - 170, y: 120 });
          boss.hp = Math.round(boss.hp * this.diffMult.enemyHp);
          boss.maxHp = boss.hp;
          arena.boss = boss;
          this.enemies.push(boss);
          this.pickups.push(new CM.Pickup((arena.minX + arena.maxX) * 0.5, arena.floorY - 40, 'hp'));
        }
      }
    }

    _computeRank() {
      let pts = 0;
      if (this.stageTime <= 85) pts += 3;
      else if (this.stageTime <= 130) pts += 2;
      else if (this.stageTime <= 180) pts += 1;

      if (this.damageTaken <= 45) pts += 3;
      else if (this.damageTaken <= 110) pts += 2;
      else if (this.damageTaken <= 190) pts += 1;

      if (this.maxCombo >= 8) pts += 2;
      else if (this.maxCombo >= 4) pts += 1;

      if (this.stageDataLogFound) pts += 1;

      if (pts >= 7) return 'S';
      if (pts >= 5) return 'A';
      if (pts >= 3) return 'B';
      return 'C';
    }

    _triggerStageClear() {
      this.audio.playTrack('victory');
      const timeBonus = Math.max(0, Math.round((180 - this.stageTime) * 15));
      this.score += timeBonus;
      const rank = this._computeRank();
      const rankBonus = rank === 'S' ? 250 : rank === 'A' ? 160 : rank === 'B' ? 100 : 50;
      const creditsEarned = Math.round(140 + this.kills * 12 + rankBonus);

      // Consume one-mission tea buff after clear
      this.save.setTeaBuff(null);
      this.save.recordStageClear(this.stageIndex, {
        score: this.score,
        time: this.stageTime,
        rank,
        creditsEarned,
        isCampaign: this.campaignMode,
      });

      const isFinal = this.stageIndex + 1 >= CM.STAGE_COUNT;
      const stamp = document.getElementById('clear-rank-stamp');
      stamp.textContent = rank;
      stamp.className = `rank-stamp ${rank}`;

      document.getElementById('clear-eyebrow').textContent = isFinal ? 'FINAL OPERATION COMPLETE' : 'ZONE SECURED';
      document.getElementById('clear-title').textContent = isFinal ? 'DREADNOUGHT CLEARED!' : 'MISSION COMPLETE';
      document.getElementById('btn-next-stage').textContent = this.campaignMode
        ? (isFinal ? 'VIEW ENDING' : 'NEXT SCENE & PARLOR')
        : 'CHAPTER SELECT';

      document.getElementById('clear-stats').innerHTML =
        `TIME: ${this.stageTime.toFixed(1)}s (+${timeBonus})<br>` +
        `DAMAGE TAKEN: ${this.damageTaken}<br>` +
        `MAX COMBO: ${this.maxCombo}x · KILLS: ${this.kills}<br>` +
        `EARNED: <strong>+${creditsEarned}¢</strong> (RANK ${rank})`;
      this.setState('clear');
    }

    _advanceAfterClear() {
      this.audio.playMenuConfirm();
      if (!this.campaignMode) {
        this.goToMenu();
        this.openChaptersModal();
        return;
      }
      if (this.stageIndex === 0) {
        this.playVN('ch1_outro', () => this.openSafehouse(1));
      } else if (this.stageIndex === 1) {
        this.playVN('ch2_outro', () => this.openSafehouse(2));
      } else {
        const endingId = this.save.data.trust >= 3 ? 'epilogue_true' : 'epilogue_phantom';
        this.save.markEnding(endingId);
        this.playVN(endingId, () => this.goToMenu());
      }
    }

    // -------------------------------------------------------------------------
    // Renderer
    // -------------------------------------------------------------------------
    _render() {
      const ctx = this.ctx;
      ctx.imageSmoothingEnabled = false;
      ctx.clearRect(0, 0, VIEW_W, VIEW_H);

      if (!this.level) return;
      this._renderBackground(ctx);

      const sx = this.shakeMag > 0.2 ? (Math.random() - 0.5) * this.shakeMag * 2 : 0;
      const sy = this.shakeMag > 0.2 ? (Math.random() - 0.5) * this.shakeMag * 2 : 0;

      ctx.save();
      ctx.translate(-Math.round(this.camX + sx), -Math.round(this.camY + sy));

      for (let i = 0; i < this.level.decor.length; i++) {
        const d = this.level.decor[i];
        if (d.x + d.w < this.camX - 100 || d.x > this.camX + VIEW_W + 100) continue;
        this.assets.drawTile(ctx, d.set, d.slice, d.x, d.y, d.w, d.h);
      }

      this._renderSolids(ctx);
      this._renderOneWays(ctx);

      for (let i = 0; i < this.level.ladders.length; i++) {
        const lad = this.level.ladders[i];
        this.assets.drawTile(ctx, lad.setName, lad.sliceName, lad.x, lad.y, lad.w, lad.h);
        if (this.debug) { ctx.strokeStyle = '#c56cf0'; ctx.strokeRect(lad.x, lad.y, lad.w, lad.h); }
      }
      for (let i = 0; i < this.level.movingPlatforms.length; i++) {
        this.level.movingPlatforms[i].draw(ctx, this.assets, this.debug);
      }
      this._renderJumpPads(ctx);

      for (let i = 0; i < this.level.covers.length; i++) {
        const c = this.level.covers[i];
        if (c.x + c.w < this.camX - 80 || c.x > this.camX + VIEW_W + 80) continue;
        this.assets.drawTile(ctx, c.setName, c.sliceName, c.x, c.y, c.w, c.h);
        if (this.debug) { ctx.strokeStyle = '#ffd32a'; ctx.strokeRect(c.x, c.y, c.w, c.h); }
      }

      if (this.level.checkpoints) {
        for (let i = 0; i < this.level.checkpoints.length; i++) this.level.checkpoints[i].draw(ctx, this.debug);
      }
      if (this.level.dataLogs) {
        for (let i = 0; i < this.level.dataLogs.length; i++) this.level.dataLogs[i].draw(ctx, this.debug);
      }
      for (let i = 0; i < this.level.destructibles.length; i++) {
        this.level.destructibles[i].draw(ctx, this.assets, this.debug);
      }
      for (let i = 0; i < this.pickups.length; i++) this.pickups[i].draw(ctx);

      if (this.level.goal) this._renderGoal(ctx, this.level.goal);
      if (this.level.miniBossArena && this.level.miniBossArena.active) this._renderArenaWalls(ctx, this.level.miniBossArena);
      if (this.level.bossArena && this.level.bossArena.active) this._renderArenaWalls(ctx, this.level.bossArena);

      for (let i = 0; i < this.enemies.length; i++) {
        const e = this.enemies[i];
        if (e.alive && e.grounded) this._drawShadow(ctx, e.x, e.y, e.w * 0.65);
        e.draw(ctx, this.assets, this.debug);
      }
      if (this.state === 'playing' || this.state === 'paused' || this.state === 'clear' || this.state === 'gameover') {
        if (this.player.alive && this.player.grounded) this._drawShadow(ctx, this.player.x, this.player.y, 24);
        this.player.draw(ctx, this.assets, this.debug);
      }

      for (let i = 0; i < this.projectiles.length; i++) {
        if (this.projectiles[i].active) this.projectiles[i].draw(ctx, this.assets, this.debug);
      }
      for (let i = 0; i < this.impacts.length; i++) this.impacts[i].draw(ctx, this.assets);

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

      // Mouse Aim Reticle (when enabled)
      if (this.state === 'playing' && this.save.data.settings.aimMode === 'mouse' && this.input.hasMouse) {
        const mx = Math.round(this.input.mouseX);
        const my = Math.round(this.input.mouseY);
        ctx.save();
        ctx.strokeStyle = '#ff3db8';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(mx, my, 9, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = '#48e5ff';
        ctx.fillRect(mx - 1.5, my - 1.5, 3, 3);
        ctx.restore();
      }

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
        const focusX = this.state === 'menu' ? this.camX + VIEW_W * 0.5 : this.player.x;
        let idx = 0;
        for (let i = 0; i < bg.roomZones.length; i++) if (focusX >= bg.roomZones[i].minX) idx = i;
        const cur = bg.roomZones[idx];
        const drawRoom = (room, alpha = 1) => {
          if (room.fixed) this.assets.drawBackdropFixed(ctx, room.bg, VIEW_W, VIEW_H, { alpha });
          else this.assets.drawParallaxBand(ctx, room.bg, 0, this.camX, VIEW_W, VIEW_H, 0.28, { alpha });
        };
        drawRoom(cur, 1);
        if (idx + 1 < bg.roomZones.length) {
          const next = bg.roomZones[idx + 1];
          const blend = (focusX - (cur.maxX - 240)) / 240;
          if (blend > 0 && blend < 1) drawRoom(next, blend);
        }
        const grad = ctx.createLinearGradient(0, 0, 0, VIEW_H);
        grad.addColorStop(0, 'rgba(6, 10, 22, 0.22)');
        grad.addColorStop(0.55, 'rgba(10, 18, 34, 0.12)');
        grad.addColorStop(1, 'rgba(8, 14, 28, 0.18)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, VIEW_W, VIEW_H);
      } else if (bg.mode === 'dual_fullres') {
        const t = Math.max(0, Math.min(1, (this.camX - (bg.transitionX - 420)) / 840));
        this.assets.drawParallaxBand(ctx, bg.first, 0, this.camX, VIEW_W, VIEW_H, 0.24);
        if (t > 0.01) this.assets.drawParallaxBand(ctx, bg.second, 0, this.camX, VIEW_W, VIEW_H, 0.24, { alpha: t });
        const grad = ctx.createLinearGradient(0, 0, 0, VIEW_H);
        grad.addColorStop(0, 'rgba(10, 12, 26, 0.12)');
        grad.addColorStop(0.7, 'rgba(16, 22, 42, 0.18)');
        grad.addColorStop(1, 'rgba(10, 14, 28, 0.34)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, VIEW_W, VIEW_H);
      } else {
        const t = Math.max(0, Math.min(1, (this.camX - (bg.transitionX - 420)) / 840));
        this.assets.drawParallaxBand(ctx, bg.name, bg.startBand, this.camX, VIEW_W, VIEW_H, 0.22);
        if (t > 0.01) this.assets.drawParallaxBand(ctx, bg.name, bg.endBand, this.camX, VIEW_W, VIEW_H, 0.22, { alpha: t });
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
          const segW = 96, topH = 74, count = Math.ceil(s.w / segW);
          for (let k = 0; k < count; k++) {
            const tx = s.x + k * segW, tw = Math.min(segW, s.x + s.w - tx);
            let slice = k % 2 === 0 ? 'roof_grate' : 'roof_solar';
            if (k === 0) slice = 'roof_left'; else if (k === count - 1) slice = 'roof_right';
            this.assets.drawTile(ctx, 'rooftop', slice, tx, s.y - 8, tw + 1, topH);
            for (let wy = s.y + topH - 12; wy < s.y + s.h; wy += 48) {
              this.assets.drawTile(ctx, 'rooftop', (k % 2 === 0 ? 'wall_brick' : 'wall_metal'), tx, wy, tw + 1, 48);
            }
          }
        } else if (s.tile === 'street_road') {
          const segW = 84, topH = 62, count = Math.ceil(s.w / segW);
          for (let k = 0; k < count; k++) {
            const tx = s.x + k * segW, tw = Math.min(segW, s.x + s.w - tx);
            let slice = k % 3 === 1 ? 'road_drain' : 'road_mid';
            if (k === 0 && s.x > 0) slice = 'road_left'; else if (k === count - 1 && s.x + s.w < this.level.width) slice = 'road_right';
            this.assets.drawTile(ctx, 'streets', slice, tx, s.y - 4, tw + 1, topH);
            for (let wy = s.y + topH - 5; wy < s.y + s.h; wy += 52) {
              this.assets.drawTile(ctx, 'streets', 'sub_wall', tx, wy, tw + 1, 52);
            }
          }
        } else if (s.tile === 'ship_deck') {
          const segW = 96, topH = 54, count = Math.ceil(s.w / segW);
          const decks = ['deck_solid', 'deck_grate', 'deck_steel', 'deck_solid'];
          for (let k = 0; k < count; k++) {
            const tx = s.x + k * segW, tw = Math.min(segW, s.x + s.w - tx);
            let slice = decks[k % decks.length];
            if ((k === 0 && s.leftPit) || (k === count - 1 && s.rightPit)) slice = 'deck_hazard';
            this.assets.drawTile(ctx, 'ship', slice, tx, s.y - 3, tw + 1, topH);
            ctx.fillStyle = '#192434'; ctx.fillRect(tx, s.y + topH - 4, tw + 1, Math.max(0, s.h - topH + 10));
            ctx.fillStyle = '#2d3f58'; ctx.fillRect(tx, s.y + topH - 4, tw + 1, 3);
          }
          if (s.leftPit) this.assets.drawTile(ctx, 'ship', 'pillar', s.x, s.y + 44, 34, 60);
          if (s.rightPit) this.assets.drawTile(ctx, 'ship', 'pillar', s.x + s.w - 34, s.y + 44, 34, 60);
        }
        if (this.debug) { ctx.strokeStyle = '#5effa8'; ctx.lineWidth = 1.5; ctx.strokeRect(s.x, s.y, s.w, s.h); }
      }
    }

    _renderOneWays(ctx) {
      const list = this.level.oneWays;
      for (let i = 0; i < list.length; i++) {
        const p = list[i];
        if (p.x + p.w < this.camX - 100 || p.x > this.camX + VIEW_W + 100) continue;
        if (p.style === 'catwalk') {
          if (p.supportBottomY) {
            const colH = Math.max(0, p.supportBottomY - (p.y + 24));
            for (const sx of [p.x + 12, p.x + p.w - 20]) {
              ctx.fillStyle = '#1a2233'; ctx.fillRect(sx, p.y + 24, 9, colH);
              ctx.fillStyle = '#485873'; ctx.fillRect(sx + 2, p.y + 24, 3, colH);
              ctx.fillStyle = '#6c7f9e'; ctx.fillRect(sx + 2, p.y + 24, 1, colH);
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
          if (p.supportBottomY) {
            const pilH = Math.max(24, p.supportBottomY - (p.y + 34));
            this.assets.drawTile(ctx, 'streets', 'pillar', p.x + 8, p.y + 34, 34, pilH);
            this.assets.drawTile(ctx, 'streets', 'pillar', p.x + p.w - 42, p.y + 34, 34, pilH);
          }
          const endW = 86, deckH = 42;
          this.assets.drawTile(ctx, 'streets', 'overpass_l', p.x, p.y - 3, endW, deckH);
          this.assets.drawTile(ctx, 'streets', 'overpass_r', p.x + p.w - endW, p.y - 3, endW, deckH);
          for (let mx = p.x + endW; mx < p.x + p.w - endW; mx += 72) {
            const mw = Math.min(72, p.x + p.w - endW - mx);
            this.assets.drawTile(ctx, 'streets', 'overpass_m', mx, p.y - 3, mw + 1, deckH);
          }
        } else if (p.style === 'ship_catwalk') {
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
          if (p.supportBottomY) {
            const stH = Math.max(24, p.supportBottomY - (p.y - 16));
            this.assets.drawTile(ctx, 'ship', 'pillar', p.x - 14, p.y - 16, 26, stH);
            this.assets.drawTile(ctx, 'ship', 'pillar', p.x + p.w - 12, p.y - 16, 26, stH);
          }
          const pulse = 0.82 + Math.sin(performance.now() * 0.008) * 0.18;
          const emW = 30;
          ctx.save(); ctx.globalAlpha = pulse;
          this.assets.drawTile(ctx, 'ship', 'energy_beam', p.x + emW - 6, p.y - 3, p.w - emW * 2 + 12, 22);
          ctx.restore();
          this.assets.drawTile(ctx, 'ship', 'emit_l', p.x - 2, p.y - 15, emW, 42);
          this.assets.drawTile(ctx, 'ship', 'emit_r', p.x + p.w - emW + 2, p.y - 15, emW, 42);
        } else if (p.style === 'hover_deck_static') {
          const bob = Math.sin(performance.now() * 0.005 + p.x * 0.01) * 2.5;
          this.assets.drawTile(ctx, 'ship', 'hover_deck', p.x - 6, p.y - 4 + bob, p.w + 12, 54);
        }
        if (this.debug) { ctx.strokeStyle = '#48e5ff'; ctx.strokeRect(p.x, p.y, p.w, p.h); }
      }
    }

    _renderJumpPads(ctx) {
      for (let i = 0; i < this.level.jumpPads.length; i++) {
        const pad = this.level.jumpPads[i];
        if (pad.style === 'vent') {
          this.assets.drawTile(ctx, 'streets', 'steam_vent', pad.x, pad.y + 2, pad.w, 62);
          const phase = (performance.now() * 0.06) % 28;
          ctx.save(); ctx.strokeStyle = 'rgba(185, 238, 255, 0.58)'; ctx.lineWidth = 2;
          for (let k = 0; k < 3; k++) {
            const lx = pad.x + 18 + k * 24, ly = pad.y - ((phase + k * 9) % 28);
            ctx.beginPath(); ctx.moveTo(lx, ly); ctx.lineTo(lx, ly - 14); ctx.stroke();
          }
          ctx.restore();
        } else {
          const glow = 0.45 + Math.sin(performance.now() * 0.01) * 0.2 + pad.pulse * 1.5;
          ctx.save(); ctx.fillStyle = `rgba(72, 229, 255, ${Math.min(0.85, glow * 0.4)})`;
          ctx.fillRect(pad.x + 4, pad.y - 12, pad.w - 8, 14); ctx.restore();
          this.assets.drawTile(ctx, 'ship', 'jump_pad', pad.x, pad.y - 2, pad.w, 20);
        }
        if (this.debug) { ctx.strokeStyle = '#00f5d4'; ctx.strokeRect(pad.x, pad.y, pad.w, pad.h); }
      }
    }

    _renderGoal(ctx, g) {
      const locked = !!g.locked;
      const pulse = 0.5 + Math.sin(performance.now() * 0.006) * 0.35;
      ctx.save();
      const grad = ctx.createLinearGradient(g.x, g.y - 180, g.x, g.y);
      if (locked) {
        grad.addColorStop(0, 'rgba(255, 71, 87, 0)');
        grad.addColorStop(1, `rgba(255, 71, 87, ${0.42 * pulse})`);
      } else {
        grad.addColorStop(0, 'rgba(72, 229, 255, 0)');
        grad.addColorStop(0.5, `rgba(255, 61, 184, ${0.24 * pulse})`);
        grad.addColorStop(1, `rgba(72, 229, 255, ${0.62 * pulse})`);
      }
      ctx.fillStyle = grad;
      ctx.fillRect(g.x - 28, g.y - 180, 56, 180);

      ctx.fillStyle = '#182440'; ctx.fillRect(g.x - 32, g.y - 10, 64, 10);
      ctx.fillStyle = locked ? '#ff4757' : '#48e5ff'; ctx.fillRect(g.x - 26, g.y - 12, 52, 4);

      ctx.font = 'bold 11px Consolas, monospace'; ctx.textAlign = 'center';
      ctx.fillStyle = locked ? '#ff4757' : '#48e5ff';
      ctx.fillText(locked ? `${g.label} [SEALED]` : (g.label || 'EXIT'), g.x, g.y - 124 + Math.sin(performance.now() * 0.005) * 4);
      ctx.fillStyle = locked ? '#ffae3b' : '#ff3db8';
      ctx.fillText(locked ? '✖' : '▼', g.x, g.y - 108 + Math.sin(performance.now() * 0.005) * 4);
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

    _renderHUD(ctx) {
      const p = this.player;
      ctx.save();

      // Top-left Telemetry Card
      ctx.fillStyle = 'rgba(10, 14, 30, 0.86)';
      ctx.fillRect(14, 12, 260, 84);
      ctx.strokeStyle = '#3a4b82'; ctx.lineWidth = 2;
      ctx.strokeRect(14, 12, 260, 84);

      ctx.font = 'bold 11px Consolas, monospace'; ctx.textAlign = 'left'; ctx.fillStyle = '#eef3ff';
      ctx.fillText(`HP  ${Math.ceil(p.hp)}/${p.maxHp}`, 24, 29);

      const hpPct = Math.max(0, p.hp / p.maxHp);
      ctx.fillStyle = '#151b34'; ctx.fillRect(24, 34, 174, 12);
      ctx.fillStyle = hpPct > 0.35 ? '#5effa8' : '#ff4757';
      ctx.fillRect(25, 35, Math.round(172 * hpPct), 10);
      ctx.fillStyle = 'rgba(10, 14, 30, 0.45)';
      for (let sx = 40; sx < 196; sx += 16) ctx.fillRect(sx, 35, 2, 10);

      const dashReady = p.dashCooldown <= 0;
      ctx.fillStyle = dashReady ? '#48e5ff' : '#4a5578';
      ctx.fillRect(206, 34, 56, 12);
      ctx.fillStyle = '#070a18'; ctx.font = 'bold 9px Consolas, monospace'; ctx.textAlign = 'center';
      ctx.fillText(dashReady ? 'DASH OK' : 'COOL', 234, 43);

      // Heat & Charge Gauge
      ctx.textAlign = 'left'; ctx.font = 'bold 10px Consolas, monospace';
      const chargeRatio = p.overheated ? 0 : Math.max(0, Math.min(1, (p.chargeTime - 0.12) / 0.8));
      const barLabel = p.overheated ? 'OVERHEAT — VENTING!'
        : p.overchargeTimer > 0 ? `COOLANT (${p.overchargeTimer.toFixed(1)}s)`
        : chargeRatio >= 0.98 ? 'BEAM MAX CHARGE!'
        : chargeRatio >= 0.32 ? 'SPIRAL CHARGING...'
        : 'CANNON HEAT / CHARGE';
      ctx.fillStyle = p.overheated ? '#ff4757' : (chargeRatio > 0.3 ? '#ff74ef' : '#9fb0de');
      ctx.fillText(barLabel, 24, 59);

      ctx.fillStyle = '#151b34'; ctx.fillRect(24, 63, 238, 10);
      ctx.fillStyle = p.overheated ? '#ff4757' : (p.heat > 72 ? '#ffae3b' : '#48e5ff');
      ctx.fillRect(25, 64, Math.round(236 * (p.heat / 100)), 4);
      ctx.fillStyle = chargeRatio >= 0.98 ? '#ffffff' : '#ff3db8';
      ctx.fillRect(25, 68, Math.round(236 * chargeRatio), 4);

      // Emergency Tea Flask + Aim Mode micro-badges
      ctx.font = 'bold 9px Consolas, monospace';
      ctx.fillStyle = p.teaFlasks > 0 ? '#5effa8' : '#586487';
      ctx.fillText(`[Q] TEA: ${p.teaFlasks}/${p.maxTeaFlasks}`, 24, 88);
      ctx.fillStyle = '#48e5ff';
      ctx.textAlign = 'right';
      const aimLabel = this.save.data.settings.aimMode === 'mouse' ? 'AIM: MOUSE' : 'AIM: 8-WAY';
      ctx.fillText(`${aimLabel}${this.checkpoint ? ' · CP OK' : ''}`, 262, 88);

      // Top-right Score, Combo & Stage
      ctx.fillStyle = 'rgba(10, 14, 30, 0.86)';
      ctx.fillRect(VIEW_W - 252, 12, 238, 56);
      ctx.strokeStyle = '#3a4b82'; ctx.strokeRect(VIEW_W - 252, 12, 238, 56);
      ctx.textAlign = 'right'; ctx.font = 'bold 11px Consolas, monospace'; ctx.fillStyle = '#48e5ff';
      ctx.fillText(this.level.name, VIEW_W - 24, 29);
      ctx.font = 'bold 16px Consolas, monospace'; ctx.fillStyle = '#ffffff';
      ctx.fillText(`SCORE ${String(this.score).padStart(7, '0')}`, VIEW_W - 24, 49);
      if (this.combo >= 2) {
        ctx.font = 'bold 11px Consolas, monospace'; ctx.fillStyle = '#ffae3b';
        ctx.fillText(`${this.combo}x COMBO`, VIEW_W - 24, 62);
      } else {
        ctx.font = '10px Consolas, monospace'; ctx.fillStyle = '#93a2cc';
        ctx.fillText(this.lastZoneLabel, VIEW_W - 24, 62);
      }

      // Active Boss / Mini-Boss HP Bar
      const boss = (this.level.bossArena && this.level.bossArena.boss) ||
                   (this.level.miniBossArena && this.level.miniBossArena.boss);
      if (boss && boss.alive) {
        const bw = 440, bx = (VIEW_W - bw) * 0.5, by = VIEW_H - 42;
        ctx.fillStyle = 'rgba(10, 12, 26, 0.92)';
        ctx.fillRect(bx - 8, by - 18, bw + 16, 36);
        ctx.strokeStyle = boss.shieldActive ? '#48e5ff' : (boss.isMiniBoss ? '#ffae3b' : '#ff4757');
        ctx.lineWidth = 2; ctx.strokeRect(bx - 8, by - 18, bw + 16, 36);

        ctx.textAlign = 'left'; ctx.font = 'bold 11px Consolas, monospace';
        ctx.fillStyle = boss.shieldActive ? '#48e5ff' : '#ffae3b';
        ctx.fillText(
          boss.shieldActive ? `${boss.name}  [HEX SHIELD — USE CHARGE BEAM]` : boss.name,
          bx, by - 5
        );
        ctx.fillStyle = '#1b1024'; ctx.fillRect(bx, by, bw, 11);
        const bpct = Math.max(0, boss.hp / boss.maxHp);
        const bGrad = ctx.createLinearGradient(bx, 0, bx + bw, 0);
        bGrad.addColorStop(0, boss.isMiniBoss ? '#48e5ff' : '#ff3db8');
        bGrad.addColorStop(1, '#ff9f43');
        ctx.fillStyle = bGrad; ctx.fillRect(bx + 1, by + 1, Math.round((bw - 2) * bpct), 9);
      }

      // Zone / Alert Banner (positioned below top-left HUD to prevent overlap!)
      if (this.bannerTimer > 0) {
        const alpha = Math.min(1, this.bannerTimer * 1.6);
        ctx.globalAlpha = alpha;
        ctx.fillStyle = 'rgba(9, 13, 28, 0.88)';
        ctx.fillRect(VIEW_W * 0.5 - 220, 108, 440, 50);
        ctx.strokeStyle = '#ff3db8'; ctx.lineWidth = 2;
        ctx.strokeRect(VIEW_W * 0.5 - 220, 108, 440, 50);
        ctx.textAlign = 'center'; ctx.font = 'bold 15px Consolas, monospace'; ctx.fillStyle = '#ffffff';
        ctx.fillText(this.bannerText, VIEW_W * 0.5, 130);
        if (this.bannerSub) {
          ctx.font = 'bold 10.5px Consolas, monospace'; ctx.fillStyle = '#48e5ff';
          ctx.fillText(this.bannerSub, VIEW_W * 0.5, 148);
        }
      }

      ctx.restore();
    }

    _renderDebugOverlay(ctx) {
      const p = this.player;
      const activeProj = this.projectiles.reduce((n, pr) => n + (pr.active ? 1 : 0), 0);
      ctx.save();
      ctx.fillStyle = 'rgba(5, 8, 18, 0.88)';
      ctx.fillRect(14, 104, 360, 144);
      ctx.strokeStyle = '#5effa8'; ctx.lineWidth = 1;
      ctx.strokeRect(14, 104, 360, 144);
      ctx.font = '11px Consolas, monospace'; ctx.textAlign = 'left'; ctx.fillStyle = '#5effa8';
      const lines = [
        `DEBUG [F1] FPS:${this.fps} STG:${this.stageIndex + 1}/3 TRUST:${this.save.data.trust}`,
        `POS:(${Math.round(p.x)},${Math.round(p.y)}) VEL:(${Math.round(p.vx)},${Math.round(p.vy)})`,
        `GRND:${p.grounded} 1WAY:${p.standingOnOneWay} LAD:${p.onLadder} CRCH:${p.crouching}`,
        `AIM:${((p.aimAngle * 180) / Math.PI).toFixed(0)}deg DASH_IF:${p.dashInvuln} HEAT:${Math.round(p.heat)}%`,
        `ENT: e=${this.enemies.length} p=${activeProj} fx=${this.impacts.length} pt=${this.particles.length}`,
        `KEYS:[1-3]Stg [N]Mini [L]VN [B]Boss [H]Heal`,
        `CREDITS: ${this.save.data.credits}¢  DMG TAKEN: ${this.damageTaken}`,
      ];
      lines.forEach((ln, i) => ctx.fillText(ln, 22, 121 + i * 17));
      ctx.restore();
    }
  }

  window.addEventListener('DOMContentLoaded', () => {
    CM.game = new Game();
  });
})(window);
