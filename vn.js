// Visual Novel Scene Controller & Non-Blocking In-Stage Codec Radio HUD
(function (global) {
  'use strict';

  const CM = (global.CyberMaid = global.CyberMaid || {});

  function interpolate(text, operatorName) {
    return String(text || '').replace(/\{OPERATOR\}/g, operatorName || 'Master');
  }

  class VNController {
    constructor(game) {
      this.game = game;
      this.overlay = document.getElementById('overlay-vn');
      this.bgEl = document.getElementById('vn-bg');
      this.cgEl = document.getElementById('vn-cg');
      this.leftEl = document.getElementById('vn-char-left');
      this.rightEl = document.getElementById('vn-char-right');
      this.speakerEl = document.getElementById('vn-speaker');
      this.textEl = document.getElementById('vn-text');
      this.nextEl = document.getElementById('vn-next');
      this.choicesEl = document.getElementById('vn-choices');
      this.flashEl = document.getElementById('vn-flash');
      this.autoBtn = document.getElementById('vn-btn-auto');
      this.logBtn = document.getElementById('vn-btn-log');
      this.skipBtn = document.getElementById('vn-btn-skip');
      this.logModal = document.getElementById('vn-log-modal');
      this.logList = document.getElementById('vn-log-list');
      this.logClose = document.getElementById('vn-log-close');
      this.dialogueBox = document.getElementById('vn-dialogue-box');

      this.active = false;
      this.queue = [];
      this.backlog = [];
      this.onComplete = null;
      this.sceneId = '';

      this.typing = false;
      this.fullText = '';
      this.charIdx = 0;
      this.typeAccum = 0;
      this.lastBlipChar = -10;
      this.currentSpeaker = '';
      this.autoMode = false;
      this.autoWait = 0;
      this.awaitingChoice = false;
      this.logOpen = false;
      this.currentLeft = null;
      this.currentRight = null;

      this._bind();
    }

    _bind() {
      this.dialogueBox.addEventListener('click', (e) => {
        if (!this.active || this.awaitingChoice || this.logOpen) return;
        if (e.target.closest('button')) return;
        this.advance();
      });

      this.bgEl.parentElement.addEventListener('click', (e) => {
        if (!this.active || this.awaitingChoice || this.logOpen) return;
        if (e.target.closest('#vn-dialogue-box') || e.target.closest('#vn-controls') || e.target.closest('#vn-choices') || e.target.closest('#vn-log-modal')) return;
        this.advance();
      });

      this.autoBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.autoMode = !this.autoMode;
        this.autoBtn.classList.toggle('active', this.autoMode);
        this.autoWait = 0;
      });

      this.logBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.toggleLog();
      });

      this.logClose.addEventListener('click', (e) => {
        e.stopPropagation();
        this.logOpen = false;
        this.logModal.classList.remove('visible');
      });

      this.skipBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.skipToChoiceOrEnd();
      });

      window.addEventListener('keydown', (e) => {
        if (!this.active) return;
        if (this.logOpen) {
          if (e.code === 'Escape') {
            this.logOpen = false;
            this.logModal.classList.remove('visible');
          }
          return;
        }
        if (this.awaitingChoice) return;
        if (e.code === 'Space' || e.code === 'Enter') {
          e.preventDefault();
          this.advance();
        }
      });
    }

    toggleLog() {
      this.logOpen = !this.logOpen;
      if (this.logOpen) {
        this.logList.innerHTML = this.backlog
          .map((item) => `<div class="vn-log-entry"><strong>${this._esc(item.speaker)}</strong><span>${this._esc(item.text)}</span></div>`)
          .join('') || '<div class="vn-log-empty">No lines yet.</div>';
        this.logModal.classList.add('visible');
        this.logList.scrollTop = this.logList.scrollHeight;
      } else {
        this.logModal.classList.remove('visible');
      }
    }

    _esc(s) {
      return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    }

    play(sceneId, onComplete) {
      const script = CM.STORY.SCENES[sceneId];
      if (!script || !script.length) {
        if (onComplete) onComplete();
        return;
      }
      this.sceneId = sceneId;
      this.queue = script.map((step) => ({ ...step }));
      this.backlog = [];
      this.onComplete = onComplete || null;
      this.active = true;
      this.awaitingChoice = false;
      this.logOpen = false;
      this.autoWait = 0;
      this.currentLeft = null;
      this.currentRight = null;
      this.leftEl.style.opacity = '0';
      this.rightEl.style.opacity = '0';
      this.cgEl.style.opacity = '0';
      this.choicesEl.innerHTML = '';
      this.choicesEl.classList.remove('visible');
      this.logModal.classList.remove('visible');
      this.overlay.classList.add('visible');
      this._stepNext();
    }

    close() {
      this.active = false;
      this.typing = false;
      this.awaitingChoice = false;
      this.logOpen = false;
      this.overlay.classList.remove('visible');
      this.choicesEl.classList.remove('visible');
      this.logModal.classList.remove('visible');
      const cb = this.onComplete;
      this.onComplete = null;
      if (cb) cb();
    }

    skipToChoiceOrEnd() {
      if (!this.active) return;
      // Grant any unlocks along the way until hitting a choice or the end
      while (this.queue.length > 0) {
        const next = this.queue[0];
        if (next.unlockCG) this.game.save.unlockCG(next.unlockCG);
        if (next.unlockCodex) this.game.save.unlockCodex(next.unlockCodex);
        if (next.choices && next.choices.length) {
          this.typing = false;
          this.charIdx = this.fullText.length;
          this._stepNext();
          return;
        }
        if (next.bg) this._applyBg(next.bg);
        if (next.cg) this._applyCG(next.cg);
        this.queue.shift();
      }
      if (!this.awaitingChoice) {
        this.close();
      }
    }

    _applyBg(key) {
      const url = CM.STORY.BGS[key];
      if (!url) return;
      this.bgEl.style.backgroundImage = `url("${url}")`;
      this.cgEl.style.opacity = '0';
    }

    _applyCG(key) {
      const url = CM.STORY.BGS[key];
      if (!url) return;
      this.cgEl.style.backgroundImage = `url("${url}")`;
      this.cgEl.style.opacity = '1';
      this.leftEl.style.opacity = '0';
      this.rightEl.style.opacity = '0';
    }

    _setPortrait(side, key) {
      const el = side === 'left' ? this.leftEl : this.rightEl;
      if (key === 'none' || !key) {
        el.style.opacity = '0';
        if (side === 'left') this.currentLeft = null;
        else this.currentRight = null;
        return;
      }
      const url = CM.STORY.PORTRAITS[key];
      if (!url) return;
      el.src = url;
      el.style.opacity = '1';
      if (side === 'left') this.currentLeft = key;
      else this.currentRight = key;
    }

    _highlightSpeaker(speaker) {
      const sp = (speaker || '').toUpperCase();
      const leftActive = sp === "M'AID";
      const rightActive = sp === 'KESTREL' || sp === 'VALIANT';
      if (leftActive) {
        this.leftEl.classList.remove('dim');
        this.rightEl.classList.add('dim');
      } else if (rightActive) {
        this.rightEl.classList.remove('dim');
        this.leftEl.classList.add('dim');
      } else {
        this.leftEl.classList.remove('dim');
        this.rightEl.classList.remove('dim');
      }
    }

    _triggerFlash(color) {
      this.flashEl.style.background = color === 'cyan'
        ? 'rgba(72, 229, 255, 0.55)'
        : 'rgba(255, 61, 184, 0.5)';
      this.flashEl.classList.remove('pulse');
      void this.flashEl.offsetWidth;
      this.flashEl.classList.add('pulse');
    }

    _stepNext() {
      if (!this.queue.length) {
        this.close();
        return;
      }
      const cmd = this.queue.shift();
      if (cmd.unlockCG) this.game.save.unlockCG(cmd.unlockCG);
      if (cmd.unlockCodex) this.game.save.unlockCodex(cmd.unlockCodex);
      if (cmd.bg) this._applyBg(cmd.bg);
      if (cmd.cg) this._applyCG(cmd.cg);
      if (cmd.music) this.game.audio.playTrack(cmd.music);
      if (cmd.left !== undefined) this._setPortrait('left', cmd.left);
      if (cmd.right !== undefined) this._setPortrait('right', cmd.right);
      if (cmd.flash) this._triggerFlash(cmd.flash);
      if (cmd.sfx) {
        if (cmd.sfx === 'lock') this.game.audio.playLockOn();
        else if (cmd.sfx === 'dash') this.game.audio.playDash();
        else if (cmd.sfx === 'explosion') this.game.audio.playExplosion(true);
      }
      if (cmd.shake) {
        this.overlay.classList.remove('vn-shake');
        void this.overlay.offsetWidth;
        this.overlay.classList.add('vn-shake');
      }

      if (!cmd.text) {
        this._stepNext();
        return;
      }

      const op = this.game.save.data.operatorName;
      this.currentSpeaker = cmd.speaker || '';
      this.speakerEl.textContent = this.currentSpeaker;
      this.speakerEl.dataset.speaker = this.currentSpeaker.toLowerCase().replace(/[^a-z]/g, '');
      this._highlightSpeaker(this.currentSpeaker);

      this.fullText = interpolate(cmd.text, op);
      this.backlog.push({ speaker: this.currentSpeaker || '...', text: this.fullText });
      this.charIdx = 0;
      this.lastBlipChar = -10;
      this.typeAccum = 0;
      this.autoWait = 0;
      this.choicesEl.innerHTML = '';
      this.choicesEl.classList.remove('visible');
      this.awaitingChoice = false;
      this._pendingChoices = cmd.choices || null;

      const speedSetting = this.game.save.data.settings.textSpeed;
      if (speedSetting === 'instant') {
        this.charIdx = this.fullText.length;
        this.typing = false;
        this.textEl.textContent = this.fullText;
        this._onLineFinished();
      } else {
        this.typing = true;
        this.textEl.textContent = '';
        this.nextEl.style.visibility = 'hidden';
      }
    }

    _onLineFinished() {
      if (this._pendingChoices && this._pendingChoices.length) {
        this.awaitingChoice = true;
        this.nextEl.style.visibility = 'hidden';
        this.choicesEl.innerHTML = '';
        this._pendingChoices.forEach((choice) => {
          const btn = document.createElement('button');
          btn.className = 'vn-choice-btn';
          btn.textContent = interpolate(choice.label, this.game.save.data.operatorName);
          btn.addEventListener('click', (e) => {
            e.stopPropagation();
            this.game.audio.playMenuConfirm();
            this.game.save.applyChoice(choice);
            this.backlog.push({ speaker: this.game.save.data.operatorName, text: btn.textContent });
            this.awaitingChoice = false;
            this.choicesEl.classList.remove('visible');
            this._pendingChoices = null;
            if (choice.nextLines && choice.nextLines.length) {
              this.queue = [...choice.nextLines.map((l) => ({ ...l })), ...this.queue];
            }
            this._stepNext();
          });
          this.choicesEl.appendChild(btn);
        });
        this.choicesEl.classList.add('visible');
      } else {
        this.nextEl.style.visibility = 'visible';
      }
    }

    advance() {
      if (!this.active || this.awaitingChoice || this.logOpen) return;
      if (this.typing) {
        this.typing = false;
        this.charIdx = this.fullText.length;
        this.textEl.textContent = this.fullText;
        this._onLineFinished();
      } else {
        this.game.audio.playMenuMove();
        this._stepNext();
      }
    }

    update(dt) {
      if (!this.active || this.logOpen) return;
      if (this.typing) {
        const cps = this.game.save.data.settings.textSpeed === 'fast' ? 90 : 44;
        this.typeAccum += dt * cps;
        const nextIdx = Math.min(this.fullText.length, Math.floor(this.typeAccum));
        if (nextIdx > this.charIdx) {
          this.charIdx = nextIdx;
          this.textEl.textContent = this.fullText.slice(0, this.charIdx);
          const ch = this.fullText[this.charIdx - 1];
          if (ch && ch !== ' ' && this.charIdx - this.lastBlipChar >= 3) {
            this.lastBlipChar = this.charIdx;
            this.game.audio.playVoiceBlip(this.currentSpeaker);
          }
          if (this.charIdx >= this.fullText.length) {
            this.typing = false;
            this._onLineFinished();
          }
        }
      } else if (this.autoMode && !this.awaitingChoice) {
        this.autoWait += dt;
        if (this.autoWait >= 1.55) {
          this.autoWait = 0;
          this._stepNext();
        }
      }
    }
  }

  class CodecHUD {
    constructor(game) {
      this.game = game;
      this.root = document.getElementById('codec-hud');
      this.imgEl = document.getElementById('codec-portrait');
      this.speakerEl = document.getElementById('codec-speaker');
      this.textEl = document.getElementById('codec-text');
      this.queue = [];
      this.timer = 0;
      this.seen = new Set();
    }

    reset() {
      this.queue = [];
      this.timer = 0;
      this.seen.clear();
      if (this.root) this.root.classList.remove('visible');
    }

    trigger(id, force = false) {
      if (!force && this.seen.has(id)) return;
      const lines = CM.STORY.CODECS[id];
      if (!lines || !lines.length) return;
      this.seen.add(id);
      const op = this.game.save.data.operatorName;
      lines.forEach((l) => {
        this.queue.push({
          portrait: l.portrait,
          speaker: l.speaker,
          text: interpolate(l.text, op),
        });
      });
      if (this.timer <= 0) this._showNext();
    }

    _showNext() {
      if (!this.queue.length) {
        this.root.classList.remove('visible');
        return;
      }
      const item = this.queue.shift();
      this.imgEl.src = CM.STORY.PORTRAITS[item.portrait] || CM.STORY.PORTRAITS.maid_calm;
      this.speakerEl.textContent = item.speaker;
      this.speakerEl.dataset.speaker = (item.speaker || '').toLowerCase().replace(/[^a-z]/g, '');
      this.textEl.textContent = item.text;
      this.timer = Math.max(3.6, Math.min(5.2, 2.2 + item.text.length * 0.045));
      this.root.classList.add('visible');
      this.game.audio.playLockOn();
    }

    update(dt) {
      if (this.timer > 0) {
        this.timer -= dt;
        if (this.timer <= 0) {
          this._showNext();
        }
      }
    }
  }

  CM.VNController = VNController;
  CM.CodecHUD = CodecHUD;
})(window);
