// Persistent save manager, upgrade catalog, rank persistence & settings (localStorage)
(function (global) {
  'use strict';

  const CM = (global.CyberMaid = global.CyberMaid || {});
  const SAVE_KEY = 'cyber_maid_save_v1';

  const UPGRADE_CATALOG = [
    {
      key: 'armor',
      name: 'Frilled Kevlar Weave',
      short: '+20 Max HP',
      desc: 'Reinforces lace petticoats with orbital ceramic plating.',
      maxLevel: 3,
      costs: [250, 450, 750],
      maidLine: 'Kevlar stitched cleanly into the hem. Bullets will be terribly disappointed.',
    },
    {
      key: 'cooling',
      name: 'Silver Radiator Fins',
      short: '+22% Cooling',
      desc: 'Faster cannon barrel cooling & shorter overheat vent.',
      maxLevel: 3,
      costs: [220, 400, 680],
      maidLine: 'I hate when the cannon interrupts polite conversation by hissing.',
    },
    {
      key: 'capacitor',
      name: 'Rose-Quartz Capacitor',
      short: '+18% Charge Speed',
      desc: 'Charges Spiral & Overdrive piercing beams faster.',
      maxLevel: 3,
      costs: [260, 480, 800],
      maidLine: 'Quicker charging means less time watching heavy armor fumble with reloads.',
    },
    {
      key: 'thrusters',
      name: 'Heel-Jet Stabilizers',
      short: 'Longer Dash I-Frames',
      desc: 'Extends Cyber-Dash phase invulnerability & trims cooldown.',
      maxLevel: 3,
      costs: [240, 440, 720],
      maidLine: 'A proper maid glides through explosions without wrinkling her apron.',
    },
    {
      key: 'overclock',
      name: 'Magenta Core Overclock',
      short: '+12% Shot Damage',
      desc: 'Boosts output across Rapid Bolts, Spiral & Piercing Beam.',
      maxLevel: 3,
      costs: [320, 560, 900],
      maidLine: 'Warranty voided in 2084. Thankfully, the manufacturer no longer answers my calls.',
    },
    {
      key: 'tea_reserve',
      name: 'Pocket Vacuum Flask',
      short: '+1 Tea Flask [Q]',
      desc: 'Carry an extra emergency brew restoring +45 HP in combat.',
      maxLevel: 2,
      costs: [300, 600],
      maidLine: 'An emergency thermos is far more dignified than panicking.',
    },
  ];

  const BASE_CODEX = ['maid', 'operator', 'kestrel', 'valiant', 'aether', 'cannon'];
  const BASE_CGS = ['title_keyart', 'bg_safehouse'];

  function defaultStageRecords() {
    return [
      { cleared: false, bestScore: 0, bestTime: null, bestRank: null, dataLog: false },
      { cleared: false, bestScore: 0, bestTime: null, bestRank: null, dataLog: false },
      { cleared: false, bestScore: 0, bestTime: null, bestRank: null, dataLog: false },
    ];
  }

  function defaultSave() {
    return {
      version: 1,
      operatorName: 'Master',
      hasStartedCampaign: false,
      currentChapter: 0, // 0, 1, 2 = next stage; 3 = campaign cleared
      credits: 0,
      trust: 0,
      storyFlags: {},
      teaBuff: null, // 'earl_grey' | 'matcha' | 'chamomile' | null
      upgrades: {
        armor: 0,
        cooling: 0,
        capacitor: 0,
        thrusters: 0,
        overclock: 0,
        tea_reserve: 0,
      },
      stageRecords: defaultStageRecords(),
      unlockedCGs: [...BASE_CGS],
      unlockedCodex: [...BASE_CODEX],
      arcadeUnlockAll: false,
      endingsSeen: [],
      settings: {
        bgmVol: 0.65,
        sfxVol: 0.85,
        difficulty: 'standard', // 'story' | 'standard' | 'ace'
        aimMode: '8way',        // '8way' | 'mouse'
        scanlines: true,
        textSpeed: 'normal',    // 'normal' | 'fast' | 'instant'
        muted: false,
      },
    };
  }

  const RANK_VALUE = { C: 1, B: 2, A: 3, S: 4 };

  class SaveManager {
    constructor() {
      this.data = this.load();
    }

    load() {
      try {
        const raw = global.localStorage.getItem(SAVE_KEY);
        if (!raw) return defaultSave();
        const parsed = JSON.parse(raw);
        const base = defaultSave();
        const merged = {
          ...base,
          ...parsed,
          upgrades: { ...base.upgrades, ...(parsed.upgrades || {}) },
          storyFlags: { ...(parsed.storyFlags || {}) },
          settings: { ...base.settings, ...(parsed.settings || {}) },
          stageRecords: defaultStageRecords().map((def, i) => ({
            ...def,
            ...((parsed.stageRecords && parsed.stageRecords[i]) || {}),
          })),
          unlockedCGs: Array.from(new Set([...BASE_CGS, ...(parsed.unlockedCGs || [])])),
          unlockedCodex: Array.from(new Set([...BASE_CODEX, ...(parsed.unlockedCodex || [])])),
          endingsSeen: Array.from(new Set(parsed.endingsSeen || [])),
        };
        merged.operatorName = this.sanitizeName(merged.operatorName);
        return merged;
      } catch (_) {
        return defaultSave();
      }
    }

    save() {
      try {
        global.localStorage.setItem(SAVE_KEY, JSON.stringify(this.data));
      } catch (_) {}
    }

    sanitizeName(name) {
      const cleaned = String(name || '')
        .replace(/[<>"'`\\]/g, '')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 16);
      return cleaned || 'Master';
    }

    startNewCampaign(operatorName) {
      const keepSettings = { ...this.data.settings };
      const keepCGs = [...this.data.unlockedCGs];
      const keepCodex = [...this.data.unlockedCodex];
      const keepEndings = [...this.data.endingsSeen];
      const keepRecords = this.data.stageRecords.map((r) => ({ ...r }));

      this.data = defaultSave();
      this.data.operatorName = this.sanitizeName(operatorName);
      this.data.hasStartedCampaign = true;
      this.data.currentChapter = 0;
      this.data.credits = 120; // Small starting petty-cash stipend from Parlor 09!
      this.data.settings = keepSettings;
      this.data.unlockedCGs = keepCGs;
      this.data.unlockedCodex = keepCodex;
      this.data.endingsSeen = keepEndings;
      this.data.stageRecords = keepRecords;
      this.save();
    }

    resetAll() {
      this.data = defaultSave();
      this.save();
    }

    getUpgradeInfo(key) {
      return UPGRADE_CATALOG.find((u) => u.key === key) || null;
    }

    getUpgradeCost(key) {
      const info = this.getUpgradeInfo(key);
      if (!info) return null;
      const lvl = this.data.upgrades[key] || 0;
      if (lvl >= info.maxLevel) return null;
      return info.costs[lvl];
    }

    buyUpgrade(key) {
      const cost = this.getUpgradeCost(key);
      if (cost === null || this.data.credits < cost) return false;
      this.data.credits -= cost;
      this.data.upgrades[key] = (this.data.upgrades[key] || 0) + 1;
      this.save();
      return true;
    }

    setTeaBuff(teaId) {
      this.data.teaBuff = teaId || null;
      this.save();
    }

    addCredits(amount) {
      this.data.credits = Math.max(0, Math.round(this.data.credits + amount));
      this.save();
    }

    applyChoice(choice) {
      if (!choice) return;
      if (typeof choice.trustDelta === 'number') {
        this.data.trust += choice.trustDelta;
      }
      if (choice.flag) {
        this.data.storyFlags[choice.flag] = true;
      }
      this.save();
    }

    unlockCG(id) {
      if (!id) return;
      if (!this.data.unlockedCGs.includes(id)) {
        this.data.unlockedCGs.push(id);
        this.save();
      }
    }

    unlockCodex(id) {
      if (!id) return;
      if (!this.data.unlockedCodex.includes(id)) {
        this.data.unlockedCodex.push(id);
        this.save();
      }
    }

    markDataLog(stageIndex, codexId) {
      const rec = this.data.stageRecords[stageIndex];
      const isNew = rec && !rec.dataLog;
      if (rec) rec.dataLog = true;
      if (codexId) this.unlockCodex(codexId);
      this.save();
      return isNew;
    }

    markEnding(endingId) {
      if (endingId && !this.data.endingsSeen.includes(endingId)) {
        this.data.endingsSeen.push(endingId);
      }
      this.save();
    }

    recordStageClear(stageIndex, { score, time, rank, creditsEarned, isCampaign }) {
      const rec = this.data.stageRecords[stageIndex];
      if (rec) {
        rec.cleared = true;
        if (score > rec.bestScore) rec.bestScore = score;
        if (rec.bestTime === null || time < rec.bestTime) rec.bestTime = time;
        if (!rec.bestRank || (RANK_VALUE[rank] || 0) > (RANK_VALUE[rec.bestRank] || 0)) {
          rec.bestRank = rank;
        }
      }
      this.data.credits += Math.max(0, Math.round(creditsEarned || 0));
      if (isCampaign && this.data.currentChapter <= stageIndex) {
        this.data.currentChapter = stageIndex + 1;
      }
      this.save();
    }

    getDifficultyMult() {
      const d = this.data.settings.difficulty;
      if (d === 'story') return { enemyHp: 0.72, enemyDmg: 0.65, label: 'STORY' };
      if (d === 'ace')   return { enemyHp: 1.28, enemyDmg: 1.35, label: 'ACE' };
      return { enemyHp: 1.0, enemyDmg: 1.0, label: 'STANDARD' };
    }

    getEffectiveStats() {
      const u = this.data.upgrades;
      const tea = this.data.teaBuff;
      return {
        maxHp: 100 + u.armor * 20 + (tea === 'earl_grey' ? 20 : 0),
        coolMult: (1 + u.cooling * 0.22),
        heatMult: (tea === 'matcha' ? 0.8 : 1.0),
        chargeMult: (1 + u.capacitor * 0.18) * (tea === 'chamomile' ? 1.15 : 1.0),
        dashInvulnDur: 0.16 + u.thrusters * 0.04,
        dashCooldown: Math.max(0.20, 0.34 - u.thrusters * 0.045),
        dmgMult: 1 + u.overclock * 0.12,
        teaFlasks: 1 + u.tea_reserve + (tea === 'chamomile' ? 1 : 0),
        teaLabel: tea === 'earl_grey' ? 'NEON EARL GREY'
          : tea === 'matcha' ? 'MATCHA OVERCLOCK'
          : tea === 'chamomile' ? 'CHAMOMILE COOLANT'
          : null,
      };
    }

    updateSetting(key, val) {
      this.data.settings[key] = val;
      this.save();
    }
  }

  CM.UPGRADE_CATALOG = UPGRADE_CATALOG;
  CM.SaveManager = SaveManager;
})(window);
