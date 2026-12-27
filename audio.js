// Retro-futuristic Multi-Track Web Audio API Synthwave/Lo-Fi OST & SFX Engine (zero external files)
(function (global) {
  'use strict';

  const CM = (global.CyberMaid = global.CyberMaid || {});

  // Helper: MIDI note to Hz
  function hz(m) {
    return m ? 440 * Math.pow(2, (m - 69) / 12) : 0;
  }

  // 8 Distinct Multi-Channel Sequencer Tracks (16-step patterns, lookahead scheduled!)
  const TRACKS = {
    menu: {
      title: 'Sector 09 — Midnight Watch',
      stepSec: 0.24,
      leadWave: 'triangle',
      leadGain: 0.085,
      bassWave: 'sawtooth',
      bassGain: 0.09,
      arpWave: 'sine',
      arpGain: 0.055,
      drums: 'soft',
      // A minor atmospheric synthwave motif
      bass: [45, 0, 45, 0, 41, 0, 41, 0, 43, 0, 43, 0, 40, 0, 40, 43],
      lead: [69, 0, 0, 72, 76, 0, 74, 0, 72, 0, 69, 0, 67, 0, 71, 0],
      arp:  [57, 60, 64, 67, 53, 57, 60, 64, 55, 59, 62, 67, 52, 56, 59, 64],
    },
    vn_cozy: {
      title: 'Parlor 09 — Bergamot Rain',
      stepSec: 0.34,
      leadWave: 'sine',
      leadGain: 0.085,
      bassWave: 'triangle',
      bassGain: 0.09,
      arpWave: 'triangle',
      arpGain: 0.045,
      drums: 'lofi',
      // Warm Maj7 / Min9 lo-fi parlor chords (Fmaj7 - Em7 - Dm9 - Cmaj7)
      bass: [41, 0, 0, 41, 40, 0, 0, 40, 38, 0, 0, 38, 36, 0, 43, 0],
      lead: [69, 0, 72, 0, 71, 0, 67, 0, 69, 0, 64, 65, 67, 0, 0, 64],
      arp:  [60, 64, 69, 64, 59, 62, 67, 62, 57, 60, 64, 69, 55, 59, 64, 67],
    },
    vn_tense: {
      title: 'Encrypted Frequency',
      stepSec: 0.21,
      leadWave: 'square',
      leadGain: 0.042,
      bassWave: 'sawtooth',
      bassGain: 0.085,
      arpWave: 'triangle',
      arpGain: 0.05,
      drums: 'pulse',
      // E minor espionage pulse
      bass: [40, 0, 40, 0, 40, 0, 43, 0, 38, 0, 38, 0, 36, 0, 35, 38],
      lead: [64, 0, 0, 67, 66, 0, 0, 64, 62, 0, 64, 0, 59, 0, 0, 62],
      arp:  [52, 59, 64, 59, 52, 59, 66, 59, 50, 57, 62, 57, 48, 55, 59, 62],
    },
    stage0: {
      title: 'Stage 01 — Neon Rooftops',
      stepSec: 0.145,
      leadWave: 'square',
      leadGain: 0.055,
      bassWave: 'sawtooth',
      bassGain: 0.095,
      arpWave: 'triangle',
      arpGain: 0.042,
      drums: 'drive',
      // Driving 103 BPM A-minor skyline action
      bass: [45, 45, 57, 45, 41, 41, 53, 41, 43, 43, 55, 43, 40, 40, 52, 43],
      lead: [69, 0, 72, 76, 74, 0, 72, 69, 71, 0, 74, 79, 76, 0, 74, 71],
      arp:  [57, 64, 60, 64, 53, 60, 57, 60, 55, 62, 59, 62, 52, 59, 56, 59],
    },
    stage1: {
      title: 'Stage 02 — Lower Streets',
      stepSec: 0.14,
      leadWave: 'sawtooth',
      leadGain: 0.05,
      bassWave: 'square',
      bassGain: 0.075,
      arpWave: 'triangle',
      arpGain: 0.04,
      drums: 'drive',
      // Gritty E-minor arcade night chase
      bass: [40, 40, 52, 40, 43, 43, 55, 43, 38, 38, 50, 38, 36, 36, 48, 35],
      lead: [64, 67, 0, 71, 69, 0, 67, 64, 62, 66, 0, 69, 67, 0, 66, 62],
      arp:  [52, 55, 59, 64, 55, 59, 62, 67, 50, 54, 57, 62, 48, 52, 55, 59],
    },
    stage2: {
      title: 'Stage 03 — Dreadnought Deck',
      stepSec: 0.132,
      leadWave: 'square',
      leadGain: 0.054,
      bassWave: 'sawtooth',
      bassGain: 0.095,
      arpWave: 'triangle',
      arpGain: 0.046,
      drums: 'heavy',
      // F# minor orbital warship infiltration
      bass: [42, 42, 54, 42, 42, 45, 47, 45, 38, 38, 50, 38, 40, 40, 52, 44],
      lead: [66, 0, 69, 73, 71, 0, 69, 66, 62, 66, 69, 0, 68, 71, 73, 76],
      arp:  [54, 57, 61, 66, 54, 57, 61, 64, 50, 54, 57, 62, 52, 56, 59, 64],
    },
    boss: {
      title: 'Dreadnought Valiant',
      stepSec: 0.105,
      leadWave: 'sawtooth',
      leadGain: 0.068,
      bassWave: 'sawtooth',
      bassGain: 0.11,
      arpWave: 'square',
      arpGain: 0.032,
      drums: 'boss',
      // High-octane D-minor/phrygian boss battle (~143 BPM!)
      bass: [38, 38, 50, 38, 39, 39, 51, 39, 41, 41, 53, 41, 40, 43, 42, 40],
      lead: [62, 65, 69, 74, 70, 69, 65, 62, 63, 67, 70, 75, 74, 73, 69, 64],
      arp:  [50, 57, 62, 65, 51, 58, 63, 67, 53, 60, 65, 69, 52, 55, 61, 64],
    },
    victory: {
      title: 'Dawn After the Midnight Bill',
      stepSec: 0.25,
      leadWave: 'triangle',
      leadGain: 0.08,
      bassWave: 'sine',
      bassGain: 0.095,
      arpWave: 'sine',
      arpGain: 0.05,
      drums: 'soft',
      // Warm hopeful A-major sunrise resolution
      bass: [45, 0, 52, 0, 49, 0, 42, 0, 50, 0, 45, 0, 47, 0, 40, 0],
      lead: [69, 0, 73, 76, 81, 0, 78, 76, 74, 0, 73, 71, 73, 0, 76, 0],
      arp:  [57, 61, 64, 69, 61, 64, 68, 73, 54, 59, 62, 69, 56, 59, 64, 68],
    },
  };

  class SoundEngine {
    constructor() {
      this.ctx = null;
      this.muted = false;
      this.bgmVol = 0.65;
      this.sfxVol = 0.85;
      this.master = null;
      this.bgmGain = null;
      this.sfxGain = null;
      this.noiseBuf = null;
      this.chargeOsc = null;
      this.chargeGain = null;

      this.currentTrack = null;
      this.bgmActive = false;
      this.bgmPaused = false;
      this.bgmTimer = null;
      this.nextNoteTime = 0;
      this.stepIndex = 0;
      this._pendingTrack = null;
    }

    ensure() {
      if (!this.ctx) {
        const AC = global.AudioContext || global.webkitAudioContext;
        if (!AC) return null;
        this.ctx = new AC();
        this.master = this.ctx.createGain();
        this.master.gain.value = this.muted ? 0 : 0.45;
        this.master.connect(this.ctx.destination);

        this.bgmGain = this.ctx.createGain();
        this.bgmGain.gain.value = this.bgmVol;
        this.bgmGain.connect(this.master);

        this.sfxGain = this.ctx.createGain();
        this.sfxGain.gain.value = this.sfxVol;
        this.sfxGain.connect(this.master);

        this.noiseBuf = this._createNoiseBuffer(1.0);
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      if (this._pendingTrack && !this.bgmActive) {
        const t = this._pendingTrack;
        this._pendingTrack = null;
        this.playTrack(t);
      }
      return this.ctx;
    }

    _createNoiseBuffer(seconds) {
      const rate = this.ctx.sampleRate;
      const len = Math.floor(rate * seconds);
      const buf = this.ctx.createBuffer(1, len, rate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      return buf;
    }

    setMuted(flag) {
      this.muted = !!flag;
      if (this.master) {
        this.master.gain.setTargetAtTime(this.muted ? 0 : 0.45, this.ctx.currentTime, 0.02);
      }
      if (this.muted) this.stopChargeHum();
      return this.muted;
    }

    toggleMute() {
      return this.setMuted(!this.muted);
    }

    setVolumes(bgm, sfx) {
      if (typeof bgm === 'number') this.bgmVol = Math.max(0, Math.min(1, bgm));
      if (typeof sfx === 'number') this.sfxVol = Math.max(0, Math.min(1, sfx));
      if (this.bgmGain) this.bgmGain.gain.setTargetAtTime(this.bgmVol, this.ctx.currentTime, 0.02);
      if (this.sfxGain) this.sfxGain.gain.setTargetAtTime(this.sfxVol, this.ctx.currentTime, 0.02);
    }

    _toneAt(bus, type, f0, f1, dur, gainPeak, startTime, lpFreq = 0) {
      const ctx = this.ctx;
      if (!ctx || !bus || f0 <= 0) return;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(f0, startTime);
      if (f1 !== f0 && f1 > 0) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, f1), startTime + dur);
      }
      gain.gain.setValueAtTime(0.0001, startTime);
      gain.gain.linearRampToValueAtTime(gainPeak, startTime + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, startTime + dur);

      if (lpFreq > 0) {
        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(lpFreq, startTime);
        osc.connect(filter);
        filter.connect(gain);
      } else {
        osc.connect(gain);
      }
      gain.connect(bus);
      osc.start(startTime);
      osc.stop(startTime + dur + 0.03);
    }

    _noiseAt(bus, dur, filterFreq, gainPeak, filterType, startTime) {
      const ctx = this.ctx;
      if (!ctx || !bus || !this.noiseBuf) return;
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      const filter = ctx.createBiquadFilter();
      filter.type = filterType;
      filter.frequency.setValueAtTime(filterFreq, startTime);
      filter.Q.value = 1.2;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(gainPeak, startTime);
      gain.gain.exponentialRampToValueAtTime(0.0001, startTime + dur);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(bus);
      src.start(startTime);
      src.stop(startTime + dur + 0.02);
    }

    _tone(type, f0, f1, dur, gainPeak, delay = 0) {
      if (this.muted) return;
      const ctx = this.ensure();
      if (!ctx) return;
      this._toneAt(this.sfxGain, type, f0, f1, dur, gainPeak, ctx.currentTime + delay);
    }

    _noise(dur, filterFreq, gainPeak, filterType = 'bandpass', delay = 0) {
      if (this.muted) return;
      const ctx = this.ensure();
      if (!ctx) return;
      this._noiseAt(this.sfxGain, dur, filterFreq, gainPeak, filterType, ctx.currentTime + delay);
    }

    // -----------------------------------------------------------------------
    // Multi-Track Lookahead Sequencer
    // -----------------------------------------------------------------------
    playTrack(trackId) {
      if (!TRACKS[trackId]) return;
      if (this.currentTrack === trackId && this.bgmActive && !this.bgmPaused) return;
      this.currentTrack = trackId;
      this.bgmPaused = false;
      this.bgmActive = true;
      this.stepIndex = 0;

      if (!this.ctx) {
        this._pendingTrack = trackId;
        this.bgmActive = false;
        return;
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      this.nextNoteTime = this.ctx.currentTime + 0.04;
      if (!this.bgmTimer) {
        this.bgmTimer = setInterval(() => this._schedulerTick(), 60);
      }
    }

    _schedulerTick() {
      if (!this.bgmActive || this.bgmPaused || !this.ctx || !this.currentTrack) return;
      if (this.ctx.state !== 'running') return;
      const track = TRACKS[this.currentTrack];
      if (!track) return;

      const lookahead = 0.16;
      if (this.nextNoteTime < this.ctx.currentTime - 0.2) {
        this.nextNoteTime = this.ctx.currentTime + 0.04;
      }
      while (this.nextNoteTime < this.ctx.currentTime + lookahead) {
        this._scheduleStep(track, this.stepIndex, this.nextNoteTime);
        this.nextNoteTime += track.stepSec;
        this.stepIndex = (this.stepIndex + 1) % 16;
      }
    }

    _scheduleStep(track, i, t) {
      const bus = this.bgmGain;
      const bNote = track.bass[i];
      const lNote = track.lead[i];
      const aNote = track.arp[i];

      if (bNote) {
        this._toneAt(bus, track.bassWave, hz(bNote), hz(bNote), track.stepSec * 0.85, track.bassGain, t, 520);
      }
      if (lNote) {
        this._toneAt(bus, track.leadWave, hz(lNote), hz(lNote), track.stepSec * 1.4, track.leadGain, t, 2200);
      }
      if (aNote) {
        this._toneAt(bus, track.arpWave, hz(aNote), hz(aNote), track.stepSec * 0.72, track.arpGain, t, 1800);
      }

      // Synthesized percussion by track intensity
      const dm = track.drums;
      if (dm === 'lofi') {
        if (i === 0 || i === 10) this._toneAt(bus, 'sine', 105, 38, 0.14, 0.14, t);
        if (i === 4 || i === 12) this._noiseAt(bus, 0.09, 1200, 0.055, 'bandpass', t);
        if (i % 2 === 0) this._noiseAt(bus, 0.03, 6200, 0.02, 'highpass', t);
      } else if (dm === 'soft') {
        if (i % 4 === 0) this._toneAt(bus, 'sine', 120, 42, 0.12, 0.12, t);
        if (i % 4 === 2) this._noiseAt(bus, 0.035, 5800, 0.025, 'highpass', t);
      } else if (dm === 'pulse') {
        if (i % 4 === 0) this._toneAt(bus, 'sine', 130, 40, 0.12, 0.16, t);
        if (i % 4 === 2) this._noiseAt(bus, 0.04, 4800, 0.035, 'highpass', t);
        if (i === 12) this._noiseAt(bus, 0.08, 1600, 0.06, 'bandpass', t);
      } else if (dm === 'drive' || dm === 'heavy') {
        if (i % 4 === 0 || (dm === 'heavy' && i === 14)) {
          this._toneAt(bus, 'sine', 135, 36, 0.11, 0.21, t);
        }
        if (i === 4 || i === 12) {
          this._noiseAt(bus, 0.09, 1900, 0.11, 'bandpass', t);
        }
        if (i % 2 === 1) {
          this._noiseAt(bus, 0.028, 6500, 0.042, 'highpass', t);
        }
      } else if (dm === 'boss') {
        if (i % 2 === 0) this._toneAt(bus, 'sine', 150, 34, 0.09, 0.23, t);
        if (i === 4 || i === 12) this._noiseAt(bus, 0.08, 2100, 0.13, 'bandpass', t);
        this._noiseAt(bus, 0.022, 7000, 0.042, 'highpass', t);
      }
    }

    startMusic(stageIndex = 0) {
      this.playTrack(stageIndex === 0 ? 'stage0' : stageIndex === 1 ? 'stage1' : 'stage2');
    }

    pauseMusic() {
      this.bgmPaused = true;
      this.stopChargeHum();
    }

    resumeMusic() {
      this.bgmPaused = false;
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
    }

    stopMusic() {
      this.bgmActive = false;
      this.bgmPaused = false;
      this.currentTrack = null;
      this._pendingTrack = null;
      this.stopChargeHum();
    }

    // -----------------------------------------------------------------------
    // Combat, UI, VN & New Gameplay SFX
    // -----------------------------------------------------------------------
    playLaser(tier = 0) {
      if (tier === 0) {
        this._tone('sawtooth', 940, 240, 0.11, 0.26);
        this._tone('triangle', 1420, 420, 0.07, 0.16);
      } else if (tier === 1) {
        this._tone('sawtooth', 760, 140, 0.22, 0.34);
        this._tone('square', 1180, 300, 0.16, 0.2);
        this._noise(0.12, 1600, 0.16, 'highpass');
      } else {
        this._tone('sawtooth', 520, 88, 0.38, 0.42);
        this._tone('square', 1040, 180, 0.32, 0.25);
        this._tone('sine', 160, 52, 0.42, 0.38);
        this._noise(0.28, 900, 0.28, 'bandpass');
      }
    }

    playEnemyShot(kind = 'light') {
      if (kind === 'heavy' || kind === 'boss') {
        this._tone('sawtooth', 260, 72, 0.26, 0.32);
        this._noise(0.18, 420, 0.22, 'lowpass');
      } else if (kind === 'drone') {
        this._tone('square', 1240, 520, 0.08, 0.14);
      } else {
        this._tone('sawtooth', 620, 190, 0.12, 0.18);
      }
    }

    playMissileLaunch() {
      this._noise(0.22, 1800, 0.24, 'bandpass');
      this._tone('sawtooth', 290, 620, 0.18, 0.2);
    }

    playShieldBreak() {
      this._noise(0.26, 3200, 0.28, 'highpass');
      this._tone('triangle', 1280, 220, 0.28, 0.28);
      this._tone('square', 840, 120, 0.22, 0.2, 0.05);
    }

    playJump() {
      this._tone('square', 220, 540, 0.11, 0.15);
    }

    playBouncePad() {
      this._tone('triangle', 190, 860, 0.2, 0.26);
      this._noise(0.14, 1800, 0.14, 'highpass');
    }

    playLand() {
      this._noise(0.06, 220, 0.15, 'lowpass');
    }

    playDash() {
      this._noise(0.16, 1400, 0.24, 'bandpass');
      this._tone('triangle', 520, 190, 0.14, 0.16);
    }

    playHit(heavy = false) {
      this._noise(heavy ? 0.15 : 0.08, heavy ? 550 : 1200, heavy ? 0.3 : 0.18, 'bandpass');
      this._tone('square', heavy ? 190 : 340, 70, heavy ? 0.14 : 0.07, 0.2);
    }

    playPlayerHurt() {
      this._tone('sawtooth', 320, 95, 0.26, 0.34);
      this._tone('square', 220, 80, 0.22, 0.23, 0.05);
      this._noise(0.18, 600, 0.24, 'lowpass');
    }

    playExplosion(big = false) {
      const dur = big ? 0.55 : 0.32;
      this._noise(dur, big ? 280 : 480, big ? 0.42 : 0.3, 'lowpass');
      this._tone('sawtooth', big ? 140 : 190, 32, dur * 0.9, big ? 0.35 : 0.24);
    }

    playOverheat() {
      this._noise(0.42, 2600, 0.22, 'highpass');
      this._tone('sine', 680, 260, 0.32, 0.15);
    }

    playLockOn() {
      this._tone('sine', 1320, 1760, 0.06, 0.1);
      this._tone('sine', 1760, 1760, 0.05, 0.08, 0.07);
    }

    playPickup() {
      this._tone('triangle', 587, 880, 0.08, 0.2, 0);
      this._tone('triangle', 880, 1318, 0.12, 0.22, 0.07);
    }

    playCheckpoint() {
      const notes = [523.25, 659.25, 987.77];
      notes.forEach((n, i) => this._tone('triangle', n, n, 0.16, 0.18, i * 0.07));
    }

    playDataLog() {
      const notes = [659.25, 880, 1174.66, 1318.5];
      notes.forEach((n, i) => this._tone('sine', n, n, 0.14, 0.16, i * 0.065));
    }

    playUpgradeBuy() {
      this._tone('square', 520, 780, 0.07, 0.12, 0);
      this._tone('triangle', 780, 1175, 0.16, 0.18, 0.06);
    }

    playTeaPour() {
      this._noise(0.28, 2200, 0.12, 'bandpass', 0);
      this._tone('sine', 440, 660, 0.18, 0.12, 0.06);
      this._tone('triangle', 660, 880, 0.16, 0.12, 0.16);
    }

    playMenuMove() {
      this._tone('triangle', 620, 720, 0.04, 0.09);
    }

    playMenuConfirm() {
      this._tone('triangle', 520, 820, 0.07, 0.14, 0);
      this._tone('triangle', 780, 1040, 0.09, 0.12, 0.05);
    }

    playVoiceBlip(speaker) {
      const sp = String(speaker || '').toUpperCase();
      let f = 480;
      let wave = 'triangle';
      if (sp === "M'AID") { f = 540 + (Math.random() - 0.5) * 60; wave = 'triangle'; }
      else if (sp === 'KESTREL') { f = 410 + (Math.random() - 0.5) * 70; wave = 'square'; }
      else if (sp === 'VALIANT') { f = 175 + (Math.random() - 0.5) * 28; wave = 'sawtooth'; }
      else { f = 680; wave = 'sine'; }
      this._tone(wave, f, f * 0.94, 0.032, sp === 'KESTREL' ? 0.04 : 0.065);
    }

    playBossWarning() {
      for (let i = 0; i < 3; i++) {
        this._tone('sawtooth', 440, 310, 0.22, 0.22, i * 0.32);
        this._tone('square', 220, 155, 0.22, 0.16, i * 0.32);
      }
    }

    playStageClear() {
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((n, i) => {
        this._tone('triangle', n, n, 0.24, 0.22, i * 0.11);
      });
    }

    updateChargeHum(ratio) {
      if (this.muted || ratio <= 0.12) {
        this.stopChargeHum();
        return;
      }
      const ctx = this.ensure();
      if (!ctx) return;
      if (!this.chargeOsc) {
        this.chargeOsc = ctx.createOscillator();
        this.chargeGain = ctx.createGain();
        this.chargeOsc.type = 'triangle';
        this.chargeGain.gain.value = 0.001;
        this.chargeOsc.connect(this.chargeGain);
        this.chargeGain.connect(this.sfxGain);
        this.chargeOsc.start();
      }
      const freq = 220 + ratio * 660;
      const vol = 0.04 + ratio * 0.08;
      this.chargeOsc.frequency.setTargetAtTime(freq, ctx.currentTime, 0.03);
      this.chargeGain.gain.setTargetAtTime(vol, ctx.currentTime, 0.03);
    }

    stopChargeHum() {
      if (this.chargeOsc) {
        try { this.chargeOsc.stop(); } catch (_) {}
        try { this.chargeOsc.disconnect(); } catch (_) {}
        this.chargeOsc = null;
      }
      if (this.chargeGain) {
        try { this.chargeGain.disconnect(); } catch (_) {}
        this.chargeGain = null;
      }
    }
  }

  CM.TRACKS = TRACKS;
  CM.SoundEngine = SoundEngine;
})(window);
