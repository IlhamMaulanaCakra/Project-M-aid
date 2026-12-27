// Retro-futuristic Web Audio API synth SFX & subtle pulse engine (zero external files)
(function (global) {
  'use strict';

  class SoundEngine {
    constructor() {
      this.ctx = null;
      this.muted = false;
      this.master = null;
      this.noiseBuf = null;
      this.chargeOsc = null;
      this.chargeGain = null;
      this.bgmTimer = null;
      this.bgmStep = 0;
      this.bgmStage = 0;
      this.bgmActive = false;
    }

    ensure() {
      if (this.muted) return null;
      if (!this.ctx) {
        const AC = global.AudioContext || global.webkitAudioContext;
        if (!AC) return null;
        this.ctx = new AC();
        this.master = this.ctx.createGain();
        this.master.gain.value = 0.28;
        this.master.connect(this.ctx.destination);
        this.noiseBuf = this._createNoiseBuffer(1.0);
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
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

    toggleMute() {
      this.muted = !this.muted;
      if (this.master) {
        this.master.gain.value = this.muted ? 0 : 0.28;
      }
      if (this.muted) this.stopChargeHum();
      return this.muted;
    }

    _tone(type, f0, f1, dur, gainPeak, delay = 0) {
      const ctx = this.ensure();
      if (!ctx) return;
      const t = ctx.currentTime + delay;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(f0, t);
      if (f1 !== f0) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
      }
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(gainPeak, t + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(gain);
      gain.connect(this.master);
      osc.start(t);
      osc.stop(t + dur + 0.02);
    }

    _noise(dur, filterFreq, gainPeak, filterType = 'bandpass', delay = 0) {
      const ctx = this.ensure();
      if (!ctx || !this.noiseBuf) return;
      const t = ctx.currentTime + delay;
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      const filter = ctx.createBiquadFilter();
      filter.type = filterType;
      filter.frequency.setValueAtTime(filterFreq, t);
      filter.Q.value = 1.2;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(gainPeak, t);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.master);
      src.start(t);
      src.stop(t + dur + 0.02);
    }

    playLaser(tier = 0) {
      if (tier === 0) {
        // Crisp magenta plasma pew
        this._tone('sawtooth', 940, 240, 0.11, 0.28);
        this._tone('triangle', 1420, 420, 0.07, 0.18);
      } else if (tier === 1) {
        // Charged spiral pulse
        this._tone('sawtooth', 760, 140, 0.22, 0.36);
        this._tone('square', 1180, 300, 0.16, 0.22);
        this._noise(0.12, 1600, 0.18, 'highpass');
      } else {
        // Overdrive piercing laser beam
        this._tone('sawtooth', 520, 88, 0.38, 0.45);
        this._tone('square', 1040, 180, 0.32, 0.28);
        this._tone('sine', 160, 52, 0.42, 0.42);
        this._noise(0.28, 900, 0.32, 'bandpass');
      }
    }

    playEnemyShot(kind = 'light') {
      if (kind === 'heavy' || kind === 'boss') {
        this._tone('sawtooth', 260, 72, 0.28, 0.34);
        this._noise(0.2, 420, 0.24, 'lowpass');
      } else if (kind === 'drone') {
        this._tone('square', 1240, 520, 0.08, 0.16);
      } else {
        this._tone('sawtooth', 620, 190, 0.12, 0.2);
      }
    }

    playJump() {
      this._tone('square', 220, 540, 0.11, 0.16);
    }

    playBouncePad() {
      this._tone('triangle', 190, 860, 0.2, 0.28);
      this._noise(0.14, 1800, 0.15, 'highpass');
    }

    playLand() {
      this._noise(0.06, 220, 0.16, 'lowpass');
    }

    playDash() {
      this._noise(0.16, 1400, 0.26, 'bandpass');
      this._tone('triangle', 520, 190, 0.14, 0.18);
    }

    playHit(heavy = false) {
      this._noise(heavy ? 0.15 : 0.08, heavy ? 550 : 1200, heavy ? 0.32 : 0.2, 'bandpass');
      this._tone('square', heavy ? 190 : 340, 70, heavy ? 0.14 : 0.07, 0.22);
    }

    playPlayerHurt() {
      this._tone('sawtooth', 320, 95, 0.26, 0.36);
      this._tone('square', 220, 80, 0.22, 0.25, 0.05);
      this._noise(0.18, 600, 0.26, 'lowpass');
    }

    playExplosion(big = false) {
      const dur = big ? 0.55 : 0.32;
      this._noise(dur, big ? 280 : 480, big ? 0.45 : 0.32, 'lowpass');
      this._tone('sawtooth', big ? 140 : 190, 32, dur * 0.9, big ? 0.38 : 0.26);
    }

    playOverheat() {
      this._noise(0.42, 2600, 0.24, 'highpass');
      this._tone('sine', 680, 260, 0.32, 0.16);
    }

    playLockOn() {
      this._tone('sine', 1320, 1760, 0.06, 0.12);
      this._tone('sine', 1760, 1760, 0.05, 0.1, 0.08);
    }

    playPickup() {
      this._tone('triangle', 587, 880, 0.08, 0.22, 0);
      this._tone('triangle', 880, 1318, 0.12, 0.24, 0.07);
    }

    playBossWarning() {
      for (let i = 0; i < 3; i++) {
        this._tone('sawtooth', 440, 310, 0.22, 0.24, i * 0.32);
        this._tone('square', 220, 155, 0.22, 0.18, i * 0.32);
      }
    }

    playStageClear() {
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((n, i) => {
        this._tone('triangle', n, n, 0.24, 0.24, i * 0.11);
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
        this.chargeGain.connect(this.master);
        this.chargeOsc.start();
      }
      const freq = 220 + ratio * 660;
      const vol = 0.04 + ratio * 0.09;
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

    startMusic(stageIndex = 0) {
      this.bgmStage = stageIndex;
      this.bgmActive = true;
      if (this.bgmTimer) return;
      // Subtle driving cosmic synth bass pulse
      const patterns = [
        [110, 110, 130.8, 110, 146.8, 130.8, 98, 110], // Stage 1 Neon Rooftops (A minor)
        [82.4, 82.4, 98, 82.4, 123.5, 110, 98, 92.5],  // Stage 2 Lower Streets (E minor)
        [92.5, 92.5, 110, 123.5, 92.5, 138.6, 123.5, 110], // Stage 3 Orbital Ship (F# minor)
      ];
      this.bgmTimer = setInterval(() => {
        if (!this.bgmActive || this.muted || !this.ctx || this.ctx.state !== 'running') return;
        const seq = patterns[this.bgmStage % patterns.length];
        const freq = seq[this.bgmStep % seq.length];
        this._tone('triangle', freq, freq * 0.99, 0.13, 0.075);
        if (this.bgmStep % 4 === 0) {
          this._tone('sine', freq * 0.5, 36, 0.12, 0.11);
        }
        if (this.bgmStep % 2 === 1) {
          this._noise(0.03, 5200, 0.025, 'highpass');
        }
        this.bgmStep++;
      }, 175);
    }

    stopMusic() {
      this.bgmActive = false;
      this.stopChargeHum();
    }
  }

  global.CyberMaid = global.CyberMaid || {};
  global.CyberMaid.SoundEngine = SoundEngine;
})(window);
