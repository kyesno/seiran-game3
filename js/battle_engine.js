// js/battle_engine.js v3.0
// - Direct Manual Player Control (moveForward / moveBackward + direct castSkill by index) + Auto-Pilot toggle!
// - Magic Cast Time system: spells with castTime > 0 channel with INT speed-up (baseCast / (1 + INT/480)), interrupted by Stun or Shove!
// - Stun (4.2s) & Daydream (2.6s real status): immobilize fighter AND halve effective EVA (EVA * 0.50)!
// - Heavily nerfed Guts regen: 1.15 + Math.sqrt(INT) * 0.14 (start Guts = 15) -> lowers KO rate, makes finishers precious!
(function(global) {
  'use strict';

  const RANK_DMG_MULT    = { E: 0.56, D: 0.74, C: 0.96, B: 1.24, A: 1.70, S: 2.15 };
  const RANK_ARMOR_BLOCK = { E: 0.78, D: 0.66, C: 0.54, B: 0.44, A: 0.35, S: 0.26 };
  const RANK_HIT_BASE    = { E: 30,   D: 44,   C: 64,   B: 78,   A: 90,   S: 98   };
  const RANK_CRIT_CHANCE = { E: 0.05, D: 0.10, C: 0.16, B: 0.24, A: 0.34, S: 0.45 };
  const RANK_GUTS_DMG    = { E: 3,    D: 5,    C: 8,    B: 11,   A: 14,   S: 18   };

  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

  function getRangeBand(dist) {
    if (dist <= 22.0) return 'close';
    if (dist <= 46.0) return 'mid';
    return 'far';
  }

  function getMoodStateId(mood) {
    if (mood < 20) return 'depressed';
    if (mood < 40) return 'calm';
    if (mood < 65) return 'steady';
    if (mood < 85) return 'upbeat';
    return 'hyped';
  }

  function computeCombatMods(preset) {
    const body = (preset.bodyType !== undefined) ? preset.bodyType : 50;
    const mood = (preset.mood !== undefined) ? preset.mood : 55;
    const aff = (preset.affinity !== undefined) ? preset.affinity : 50;
    const pKey = preset.personalityKey || 'diligent';
    const moodState = getMoodStateId(mood);

    const bodyNorm = (body - 50) / 50;
    let hpMult = 1.0 + bodyNorm * 0.09;
    let pdefMult = 1.0 + bodyNorm * 0.10;
    let evaMult = 1.0 - bodyNorm * 0.10;
    let gutsRegenMult = 1.0 - bodyNorm * 0.08;

    let hitBonus = 0, critBonus = 0, dmgMult = 1.0;
    let aiDefaultStance = 'balanced', aiRangeBias = 'auto';

    if (pKey === 'calm_aloof') {
      aiDefaultStance = 'conservative'; aiRangeBias = 'far';
      if (moodState === 'calm' || moodState === 'steady') { hitBonus += 6; critBonus += 0.05; }
      else if (moodState === 'hyped') { hitBonus -= 7; }
      if (aff < 45) hitBonus += 4;
    } else if (pKey === 'timid_cautious') {
      aiDefaultStance = 'conservative'; aiRangeBias = 'far';
      if (moodState === 'steady') { hitBonus += 5; evaMult += 0.05; }
      else if (moodState === 'depressed') dmgMult *= 0.92;
      if (body > 68) hitBonus -= 5;
    } else if (pKey === 'hot_blooded') {
      aiDefaultStance = 'aggressive'; aiRangeBias = 'close';
      if (moodState === 'upbeat' || moodState === 'hyped') { dmgMult *= 1.08; critBonus += 0.05; }
      else if (moodState === 'depressed') dmgMult *= 0.92;
      if (body > 64) dmgMult *= 1.04;
    } else if (pKey === 'free_spirit') {
      aiDefaultStance = 'aggressive';
      if (moodState === 'calm' || moodState === 'hyped') critBonus += 0.08;
      if (aff < 45) critBonus += 0.06;
    } else if (pKey === 'cheerful_rival') {
      aiDefaultStance = 'aggressive';
      if (moodState === 'upbeat' || moodState === 'hyped') { hitBonus += 4; dmgMult *= 1.05; }
    } else if (pKey === 'frugal_calc') {
      aiDefaultStance = 'conservative';
      if (moodState === 'calm' || moodState === 'steady') { hitBonus += 5; gutsRegenMult += 0.06; }
    } else if (pKey === 'chuunibyou') {
      aiDefaultStance = 'aggressive';
      if (moodState === 'hyped') { critBonus += 0.10; dmgMult *= 1.07; }
      else if (moodState === 'steady') dmgMult *= 0.96;
    } else if (pKey === 'laid_back') {
      aiDefaultStance = 'conservative';
      if (moodState === 'steady' || moodState === 'calm') evaMult += 0.06;
      else if (moodState === 'hyped') hitBonus -= 5;
    } else if (pKey === 'perfectionist') {
      aiDefaultStance = 'balanced';
      if (moodState === 'steady' || moodState === 'upbeat') hitBonus += 6;
      if (body > 68) evaMult -= 0.06;
    } else {
      aiDefaultStance = 'balanced';
      if (moodState === 'steady' || moodState === 'upbeat') hitBonus += 4;
    }

    // v5.0 Weapon Trait & Unarmed Academy Passive Combat Effects!
    const tw = preset.traitWeapon || null;
    const pk = preset.passiveKey || null;
    let castMult = 1.0, startGutsBonus = 0, critDmgMult = 1.48, gutsDmgMult = 1.0, statusDurMult = 1.0;
    let closeMidPhysHit = 0, lowHpDmgMult = 1.0, magicRefundChance = 0, armorPierceBonus = 1.0;

    if (tw === 'staff')    castMult *= 0.82;
    if (tw === 'scythe' && (moodState === 'calm' || moodState === 'hyped')) critBonus += 0.10;
    if (tw === 'sword')    closeMidPhysHit += 6;
    if (tw === 'bat')      { critBonus += 0.04; critDmgMult += 0.12; }
    if (tw === 'pipe')     gutsDmgMult += 0.25;
    if (tw === 'axe')      armorPierceBonus = 0.84;
    if (tw === 'guandao')  lowHpDmgMult = 1.15;
    if (tw === 'baguette') magicRefundChance = 0.18;

    if (pk === 'quick_start')  startGutsBonus += 20;
    if (pk === 'cast_genius')  castMult *= 0.85;
    if (pk === 'crisis_burn')  lowHpDmgMult = Math.max(lowHpDmgMult, 1.18);
    if (pk === 'iron_bones')   statusDurMult *= 0.55;
    if (pk === 'calm_aim')     hitBonus += 6;
    if (pk === 'nimble_step')  evaMult += 0.06;

    return {
      hpMult, pdefMult, evaMult, gutsRegenMult,
      hitBonus, critBonus, dmgMult,
      castMult, startGutsBonus, critDmgMult, gutsDmgMult, statusDurMult,
      closeMidPhysHit, lowHpDmgMult, magicRefundChance, armorPierceBonus,
      aiDefaultStance, aiRangeBias,
      hasBondGrit: aff >= 75
    };
  }

  class BattleEngine {
    constructor(playerPreset, enemyPreset, skillCatalog, rng, dialogues) {
      this.rng = rng || Math.random;
      this.dialogues = dialogues || {};
      this.skillMap = {};
      skillCatalog.forEach(s => { this.skillMap[s.id] = s; });

      this.timeLeft = 60.0;
      this.finished = false;
      this.surrendered = false;
      this.winner = null;
      this.finishReason = '';

      // v3.0 Manual Control State + Auto-Pilot Toggle!
      this.autoControl = false; // default: manual direct player control!
      this.manualMoveDir = 0;   // -1 = retreat (away from enemy), 0 = stop, +1 = advance (toward enemy)
      this.gutsStance = 'balanced';

      this.logs = [];
      this.events = [];

      this.fighters = {
        player: this._initFighter(playerPreset, 20.0, 1),
        enemy:  this._initFighter(enemyPreset,  80.0, -1)
      };
    }

    _initFighter(preset, posX, facing) {
      const mods = computeCombatMods(preset);
      const equippedList = preset.skills.filter(entry => entry.equipped !== false).slice(0, 9);
      const activePool = equippedList.length > 0 ? equippedList : preset.skills.slice(0, 9);
      const skills = activePool.map(entry => ({
        def: this.skillMap[entry.id],
        lv: entry.lv || 1,
        locked: !!entry.locked,
        uses: 0
      })).filter(s => !!s.def);

      const effStats = Object.assign({}, preset.stats);
      effStats.hp = clamp(Math.round(effStats.hp * mods.hpMult), 60, 999);
      effStats.pdef = clamp(Math.round(effStats.pdef * mods.pdefMult), 10, 999);
      effStats.eva = clamp(Math.round(effStats.eva * mods.evaMult), 10, 999);

      return {
        id: preset.id,
        name: preset.name,
        title: preset.title || '',
        isRival: !!preset.isRival,
        outfit: preset.outfit,
        hair: preset.hair,
        hairColorIdx: preset.hairColorIdx || 0,
        personality: preset.personality || '認真守紀',
        personalityKey: preset.personalityKey || 'diligent',
        obedienceBase: preset.obedienceBase || 0.72,
        affinity: (preset.affinity !== undefined) ? preset.affinity : 50,
        bodyType: (preset.bodyType !== undefined) ? preset.bodyType : 50,
        mood: (preset.mood !== undefined) ? preset.mood : 55,
        traitWeapon: preset.traitWeapon || null,
        baseStats: Object.assign({}, preset.stats),
        stats: effStats,
        mods,
        gritUsed: false,
        hp: effStats.hp,
        maxHp: effStats.hp,
        guts: 15 + (mods.startGutsBonus || 0), // Lower starting Guts + Passive so fights build tension naturally!
        maxGuts: 100,
        x: posX,
        renderX: posX,
        trail: [],
        lastBanner: '',
        bannerTimer: 0,
        facing,
        pose: 'idle',
        expr: 'normal',
        activeWeapon: null,
        stateTimer: 0,
        // Magic Casting Channel State!
        casting: null, // { skillEntry, remaining, total }
        daydreamCooldown: 6.0 + this.rng() * 6.0,
        aiDecisionTimer: 0.9 + this.rng() * 0.5,
        moveIntent: 0,
        moveIntentTimer: 0,
        rushToShove: false,
        shoveCooldown: 0,
        lastSkillId: null,
        repeatCount: 0,
        status: null, // { type: 'stun'|'daydream'|'weaken'|'burn', timer }
        stunImmuneTimer: 0,
        burnTick: 0,
        bubbleText: '',
        bubbleTimer: 0,
        dodges: 0,
        shoves: 0,
        scratchHits: 0,
        glancingHits: 0,
        skills
      };
    }

    getDistance() { return Math.abs(this.fighters.enemy.x - this.fighters.player.x); }
    getRangeBand() { return getRangeBand(this.getDistance()); }

    getGutsState(f) {
      if (f.guts >= 70) return 'high';
      if (f.guts < 25) return 'low';
      return 'normal';
    }

    getEffectiveGutsCost(skillEntry) {
      const base = skillEntry.def.gutsCost || 10;
      const lv = skillEntry.lv || 1;
      const red = lv >= 10 ? 4 : (lv >= 5 ? 2 : 0);
      return Math.max(5, base - red);
    }

    getEffectiveCastTime(fighter, skillDef, lv) {
      const base = skillDef.castTime || 0;
      if (base <= 0) return 0;
      const lvRed = (lv >= 10) ? 0.30 : ((lv >= 5) ? 0.15 : 0);
      const raw = Math.max(0.25, base - lvRed) * ((fighter.mods && fighter.mods.castMult) || 1.0);
      return Math.max(0.25, raw / (1 + (fighter.stats.int || 100) / 480));
    }

    getLiveHitChance(atk, def, skillEntry) {
      const sk = skillEntry.def;
      const lv = skillEntry.lv || 1;
      const atkGutsState = this.getGutsState(atk);
      const defGutsState = this.getGutsState(def);
      const defImmob = def.status && (def.status.type === 'stun' || def.status.type === 'daydream');
      const effDefEva = defImmob ? Math.round(def.stats.eva * 0.50) : def.stats.eva;
      const nextRep = (atk.lastSkillId === sk.id) ? Math.min(3, atk.repeatCount + 1) : 0;
      const repeatPen = nextRep * 12;
      const hitBase = RANK_HIT_BASE[sk.hitRank] || 60;
      const statHitDiff = (atk.stats.hit - effDefEva) * 0.145;
      const lvHitBonus = (lv - 1) * 0.8;
      const gutsHitMod = (atkGutsState === 'high' ? 8 : (atkGutsState === 'low' ? -8 : 0))
                       + (defGutsState === 'high' ? -6 : (defGutsState === 'low' ? 6 : 0));
      const swordBonus = (sk.dmgType === 'phys' && (sk.range === 'close' || sk.range === 'mid')) ? (atk.mods.closeMidPhysHit || 0) : 0;
      return Math.round(clamp(hitBase + statHitDiff + lvHitBonus + gutsHitMod + (atk.mods.hitBonus || 0) + swordBonus - repeatPen, 2, 100));
    }

    setAutoControl(enabled) {
      this.autoControl = !!enabled;
      if (this.autoControl) this.manualMoveDir = 0;
      this._log(this.autoControl ? '🤖 已切換為「自動託管」模式' : '🎮 已切換為「玩家手控」模式');
    }

    // Manual movement: dir = +1 (advance toward enemy), -1 (retreat), 0 (stop)
    setManualMove(dir) {
      this.manualMoveDir = dir;
    }

    // Direct Player Skill Cast by index!
    canPlayerCastSkill(skillIdx) {
      const p = this.fighters.player;
      const sk = p.skills[skillIdx];
      if (!sk || this.finished || p.hp <= 0 || p.stateTimer > 0 || p.casting) return false;
      if (p.status && (p.status.type === 'stun' || p.status.type === 'daydream')) return false;
      if (sk.def.range !== this.getRangeBand()) return false;
      if (p.guts < this.getEffectiveGutsCost(sk)) return false;
      return true;
    }

    triggerPlayerSkill(skillIdx) {
      if (!this.canPlayerCastSkill(skillIdx)) return false;
      const p = this.fighters.player, e = this.fighters.enemy;
      this._startOrExecuteSkill(p, e, p.skills[skillIdx]);
      return true;
    }

    toggleSkillLock(skillIdx) {
      const sk = this.fighters.player.skills[skillIdx];
      if (!sk) return false;
      sk.locked = !sk.locked;
      return sk.locked;
    }

    setGutsStance(stance) {
      if (!['conservative', 'balanced', 'aggressive'].includes(stance)) return;
      this.gutsStance = stance;
    }

    triggerPlayerShove() {
      const p = this.fighters.player, e = this.fighters.enemy;
      if (this.finished || p.hp <= 0 || p.stateTimer > 0 || p.casting) return false;
      if (p.status && (p.status.type === 'stun' || p.status.type === 'daydream')) return false;
      if (this.getDistance() > 2.2 || p.shoveCooldown > 0) return false;
      this._performShove(p, e);
      return true;
    }

    surrenderPlayer() {
      if (this.finished) return false;
      this.finished = true;
      this.winner = 'enemy';
      this.surrendered = true;
      this.finishReason = `🏳️ ${this.fighters.player.name} 主動棄權認輸（避免遭 KO 折損黃金期！）`;
      this._applyEndingPoses();
      this._log(this.finishReason);
      return true;
    }

    _pickVoice(f, slot, fallback) {
      if (!f || !this.dialogues || !this.dialogues.voices) return fallback;
      const v = this.dialogues.voices[f.personalityKey];
      const pool = v && v.battle && v.battle[slot];
      if (!Array.isArray(pool) || pool.length === 0) return fallback;
      return pool[Math.floor(this.rng() * pool.length)];
    }

    _interruptCasting(f, reason) {
      if (!f.casting) return;
      const skName = f.casting.skillEntry.def.name;
      f.casting = null;
      const side = (f === this.fighters.player) ? 'player' : 'enemy';
      const opp = (f === this.fighters.player) ? this.fighters.enemy : this.fighters.player;
      this._emit({ type: 'castBreak', side, reason, skillName: skName });
      this._emit({ type: 'floatText', side, text: '💥 BREAK! 詠唱打斷！', color: '#fde047', big: true, dy: -52 });
      this._emit({ type: 'impactVfx', sprite: 'vfx_impact_crit', side });
      this._emit({ type: 'shake', power: 7, dur: 0.24 });
      this._setBubble(f, this._pickVoice(f, 'broken', '！？詠唱被打斷了！'), 1.6);
      if (opp && opp.hp > 0 && !opp.casting) {
        this._setBubble(opp, this._pickVoice(opp, 'break', side === 'enemy' ? '💥 打斷成功！' : '哼，破綻太大了！'), 1.5);
      }
      this._log(`💥 BREAK！${f.name} 的「${skName}」詠唱遭${reason}打斷！`);
    }

    _performShove(atk, def) {
      // Shove is free (0 Guts)!
      atk.shoveCooldown = 4.5;
      atk.rushToShove = false;
      atk.shoves++;
      atk.pose = 'punch';
      atk.expr = 'fierce';
      atk.activeWeapon = null;
      atk.stateTimer = 0.42;

      const atkSide = (atk === this.fighters.player) ? 'player' : 'enemy';
      const defSide = (def === this.fighters.player) ? 'player' : 'enemy';

      this._interruptCasting(def, '貼臉推開');

      const pushDist = 48.0;
      const oldDefX = def.x;
      def.x = clamp(def.x + atk.facing * pushDist, 2.0, 98.0);
      const pushed = Math.abs(def.x - oldDefX);
      if (pushed < 42.0) {
        atk.x = clamp(atk.x - atk.facing * (46.0 - pushed), 2.0, 98.0);
      }

      def.pose = 'hurt'; def.expr = 'hurt'; def.stateTimer = Math.max(def.stateTimer, 0.75);
      this._setBubble(atk, '貼臉推開！', 1.1);
      this._emit({ type: 'skillVfx', vfx: 'dash_impact', sprite: 'vfx_water_wind', atkSide, defSide, atkX: atk.renderX, defX: def.renderX, skillName: '推開', dmgType: 'phys', range: 'close' });
      this._emit({ type: 'floatText', side: defSide, text: '💨 推開！', color: '#38bdf8' });
      this._log(`💨 ${atk.name} 貼臉「推開」（免耗氣），拉開距離至 ${Math.round(this.getDistance())}！`);
    }

    _setBubble(f, text, dur) { f.bubbleText = text; f.bubbleTimer = dur; }
    _log(msg) {
      const ts = (60 - this.timeLeft).toFixed(1).padStart(4, ' ');
      this.logs.unshift(`[${ts}s] ${msg}`);
      if (this.logs.length > 60) this.logs.pop();
    }
    _emit(ev) { this.events.push(ev); }
    consumeEvents() { const out = this.events; this.events = []; return out; }

    step(dt) {
      if (this.finished) return;
      dt = Math.min(0.05, dt);
      this.timeLeft = Math.max(0, this.timeLeft - dt);

      const p = this.fighters.player, e = this.fighters.enemy;
      p.facing = (e.x >= p.x) ? 1 : -1;
      e.facing = (p.x >= e.x) ? 1 : -1;

      this._updateFighterTimers(p, e, dt);
      this._updateFighterTimers(e, p, dt);
      if (p.hp <= 0 || e.hp <= 0) { this._finishByKO(); return; }

      // Player: Manual Control OR Auto-Pilot!
      if (this.autoControl) {
        this._updateFighterAI(p, e, true, dt);
      } else {
        this._updatePlayerManual(p, dt);
      }
      // Enemy: always AI
      this._updateFighterAI(e, p, false, dt);

      const minGap = 1.0;
      if (e.x - p.x < minGap) {
        const mid = (p.x + e.x) * 0.5;
        p.x = clamp(mid - minGap * 0.5, 2.0, 98.0 - minGap);
        e.x = clamp(p.x + minGap, 2.0 + minGap, 98.0);
      }

      // Smooth visual interpolation + motion afterimages
      [p, e].forEach(f => {
        const diff = f.x - f.renderX;
        if (Math.abs(diff) > 1.8) {
          if (Math.abs(diff) > 6.0 && (f.trail.length === 0 || Math.abs(f.trail[f.trail.length-1].x - f.renderX) > 4.0)) {
            f.trail.push({ x: f.renderX, pose: f.pose, facing: f.facing, alpha: 0.45 });
            if (f.trail.length > 4) f.trail.shift();
          }
          f.renderX += diff * Math.min(1, dt * 13.5);
        } else {
          f.renderX = f.x;
        }
        f.trail.forEach(tr => { tr.alpha -= dt * 1.9; });
        f.trail = f.trail.filter(tr => tr.alpha > 0.04);
        if (f.bannerTimer > 0) {
          f.bannerTimer = Math.max(0, f.bannerTimer - dt);
          if (f.bannerTimer === 0) f.lastBanner = '';
        }
      });

      if (p.hp <= 0 || e.hp <= 0) { this._finishByKO(); return; }
      if (this.timeLeft <= 0) this._finishByTimeout();
    }

    _updateFighterTimers(f, opp, dt) {
      // HEAVILY NERFED Guts regen: 1.15 + sqrt(INT)*0.14 (makes Guts precious, prevents constant KO!)
      const gutsRegen = (0.88 + Math.sqrt(Math.max(10, f.stats.int)) * 0.11 + (f.stats.int || 0) * 0.0022) * f.mods.gutsRegenMult;
      const immobilized = f.status && (f.status.type === 'stun' || f.status.type === 'daydream');
      if (!immobilized && !f.casting) {
        f.guts = Math.min(f.maxGuts, f.guts + gutsRegen * dt);
      }

      if (f.shoveCooldown > 0) f.shoveCooldown = Math.max(0, f.shoveCooldown - dt);
      if (f.stunImmuneTimer > 0) f.stunImmuneTimer = Math.max(0, f.stunImmuneTimer - dt);
      if (f.moveIntentTimer > 0) f.moveIntentTimer = Math.max(0, f.moveIntentTimer - dt);
      if (f.bubbleTimer > 0) {
        f.bubbleTimer = Math.max(0, f.bubbleTimer - dt);
        if (f.bubbleTimer === 0) f.bubbleText = '';
      }

      // Periodic Daydream check (low INT fighters occasionally zone out for 2.6s -> immobilized & EVA HALVED!)
      if (!f.status && !f.casting && f.stateTimer <= 0 && f.hp > 0) {
        f.daydreamCooldown -= dt;
        if (f.daydreamCooldown <= 0) {
          f.daydreamCooldown = 9.0 + this.rng() * 7.0;
          const ddChance = clamp(0.24 - (f.stats.int / 550) * 0.21, 0.02, 0.24);
          if (this.rng() < ddChance) {
            f.status = { type: 'daydream', timer: 2.6 };
            f.pose = 'stun'; f.expr = 'stun'; f.activeWeapon = null;
            this._setBubble(f, this._pickVoice(f, 'daydream', '💭 咦？剛剛在想什麼…'), 2.4);
            const side = (f === this.fighters.player) ? 'player' : 'enemy';
            this._emit({ type: 'floatText', side, text: '💭 分心！(迴避減半)', color: '#94a3b8', dy: -20 });
            this._log(`💭 ${f.name} 分心發呆了 2.6 秒（期間無法行動且迴避減半！）`);
          }
        }
      }

      // Active Magic Casting Channel tick!
      if (f.casting && f.hp > 0) {
        if (immobilized) {
          this._interruptCasting(f, '異常狀態');
        } else {
          f.pose = 'raise'; f.expr = 'fierce';
          f.activeWeapon = f.casting.skillEntry.def.weaponTag || f.traitWeapon;
          f.casting.remaining -= dt;
          if (f.casting.remaining <= 0) {
            const skEntry = f.casting.skillEntry;
            f.casting = null;
            this._executeSkill(f, opp, skEntry);
          }
        }
      }

      // Status timers
      if (f.status) {
        f.status.timer -= dt;
        if (f.status.type === 'burn') {
          f.burnTick += dt;
          if (f.burnTick >= 1.2) {
            f.burnTick -= 1.2;
            const bDmg = Math.max(4, Math.round(f.maxHp * 0.018));
            f.hp = Math.max(0, f.hp - bDmg);
            this._emit({ type: 'floatText', side: f === this.fighters.player ? 'player' : 'enemy', text: `🔥 -${bDmg}`, color: '#fb923c' });
          }
        }
        if (f.status.timer <= 0) {
          const wasImmob = (f.status.type === 'stun' || f.status.type === 'daydream');
          f.status = null;
          if (wasImmob && f.hp > 0) { f.pose = 'idle'; f.expr = 'normal'; }
        }
      }

      if (f.stateTimer > 0) {
        f.stateTimer = Math.max(0, f.stateTimer - dt);
        if (f.stateTimer === 0 && f.hp > 0 && !f.casting) {
          if (f.status && (f.status.type === 'stun' || f.status.type === 'daydream')) {
            f.pose = 'stun'; f.expr = 'stun'; f.activeWeapon = null;
          } else {
            f.pose = 'idle'; f.expr = 'normal'; f.activeWeapon = null;
          }
        }
      }
    }

    _updatePlayerManual(p, dt) {
      if (p.hp <= 0 || p.stateTimer > 0 || p.casting) return;
      if (p.status && (p.status.type === 'stun' || p.status.type === 'daydream')) {
        p.pose = 'stun'; p.expr = 'stun'; p.activeWeapon = null;
        return;
      }
      if (this.manualMoveDir !== 0) {
        const speed = 15.0 + (p.stats.eva / 380) * 6.5;
        const dx = (this.manualMoveDir > 0 ? p.facing : -p.facing) * speed * dt;
        const nextX = clamp(p.x + dx, 2.0, 98.0);
        if (Math.abs(nextX - p.x) > 0.01) {
          p.x = nextX;
          p.pose = 'move'; p.expr = 'fierce'; p.activeWeapon = null;
        } else {
          p.pose = 'idle'; p.expr = 'normal'; p.activeWeapon = null;
        }
      } else {
        p.pose = 'idle'; p.expr = 'normal'; p.activeWeapon = null;
      }
    }

    _pickPreferredRange(self, opp) {
      const unlocked = self.skills.filter(s => !s.locked);
      if (unlocked.length === 0) return 'close';
      const scores = { close: 0, mid: 0, far: 0 };
      const rankScore = { E: 1.0, D: 1.4, C: 2.0, B: 2.8, A: 3.8, S: 4.6 };
      unlocked.forEach(sk => {
        const d = sk.def;
        const atkStat = d.dmgType === 'mag' ? self.stats.matk : self.stats.patk;
        const defStat = d.dmgType === 'mag' ? opp.stats.mdef : opp.stats.pdef;
        const matchRatio = clamp(atkStat / Math.max(40, defStat), 0.5, 2.0);
        const readyMult = (self.guts >= d.gutsCost) ? 1.45 : (self.guts >= d.gutsCost * 0.6 ? 1.0 : 0.45);
        scores[d.range] += (rankScore[d.dmgRank] || 1) * matchRatio * readyMult;
      });
      if (self.mods.aiRangeBias === 'far' && scores.far > 0) scores.far *= 1.25;
      if (self.mods.aiRangeBias === 'close' && scores.close > 0) scores.close *= 1.25;
      let best = 'mid', bestVal = -1;
      ['close', 'mid', 'far'].forEach(r => { if (scores[r] > bestVal) { bestVal = scores[r]; best = r; } });
      return best;
    }

    _getAISmartLevel(self, isPlayer) {
      if (isPlayer) return 0.75; // Smart Auto-Pilot for player
      const st = self.baseStats || self.stats;
      const nonHpAvg = ((st.patk || 100) + (st.pdef || 100) + (st.matk || 100) + (st.mdef || 100) + (st.hit || 100) + (st.eva || 100) + (st.int || 100)) / 7;
      // Smoothly scales from ~0.10 (E-rank ~145) to ~0.85 (S-rank ~730), +0.12 for named Rivals
      return clamp((nonHpAvg - 120) / 720 + (self.isRival ? 0.12 : 0), 0.10, 0.90);
    }

    _scoreAISkill(self, opp, sk) {
      const d = sk.def;
      const hitProb = this.getLiveHitChance(self, opp, sk) / 100.0;
      const atkStat = (d.dmgType === 'mag') ? self.stats.matk : self.stats.patk;
      let defStat = (d.dmgType === 'mag') ? opp.stats.mdef : opp.stats.pdef;
      if (opp.status && opp.status.type === 'weaken') defStat *= 0.72;
      const isUlt = (d.weaponTier === 'ultimate');
      if (isUlt) defStat *= 0.85;
      const raw = (atkStat * 0.20 + 11) * (RANK_DMG_MULT[d.dmgRank] || 1.0) * (d.dmgType === 'mag' ? 1.07 : 1.0);
      const mit = Math.pow(defStat / 100, 1.42) * 6.4 * (RANK_ARMOR_BLOCK[d.dmgRank] || 0.54) * (self.mods.armorPierceBonus || 1.0);
      const estDmg = Math.max(1, raw - mit);
      const critBonus = d.critRank ? (1 + (RANK_CRIT_CHANCE[d.critRank] || 0.1) * 0.45) : 1.0;

      // Avoid spamming -1 scratch skills when real damage options exist
      let score = estDmg * critBonus * hitProb;
      if (estDmg <= 3) score *= 0.25;

      // Bonus for finishing off low-HP opponent with reliable hits
      const oppLowHp = (opp.hp / opp.maxHp) < 0.28;
      if (oppLowHp) score *= (0.65 + hitProb * 0.85);

      // Bonus for capitalizing on stunned / daydreaming opponent with big hitters
      const oppImmob = opp.status && (opp.status.type === 'stun' || opp.status.type === 'daydream');
      if (oppImmob && (d.dmgRank === 'A' || d.dmgRank === 'S' || isUlt)) score *= 1.35;

      // Value status / guts pressure mildly when opponent isn't already afflicted
      const stType = (d.status && typeof d.status === 'object') ? d.status.type : d.status;
      if (stType && !opp.status) score *= 1.15;
      if (isUlt) score *= 1.25;
      return score;
    }

    _updateFighterAI(self, opp, isPlayer, dt) {
      if (self.hp <= 0 || self.stateTimer > 0 || self.casting) return;
      if (self.status && (self.status.type === 'stun' || self.status.type === 'daydream')) {
        self.pose = 'stun'; self.expr = 'stun'; self.activeWeapon = null;
        return;
      }

      const aiSmart = this._getAISmartLevel(self, isPlayer);
      const dist = this.getDistance();
      const band = getRangeBand(dist);
      const unlocked = self.skills.filter(s => !s.locked);
      const prefRange = this._pickPreferredRange(self, opp);
      const atBackWall = (self.facing === 1 && self.x <= 4.5) || (self.facing === -1 && self.x >= 95.5);
      const wantsFar = (prefRange === 'far');
      const hasAffordableInBand = unlocked.some(s => s.def.range === band && self.guts >= this.getEffectiveGutsCost(s));
      const hasAnyInBand = unlocked.some(s => s.def.range === band);
      const oppImmob = !!(opp.status && (opp.status.type === 'stun' || opp.status.type === 'daydream'));
      const trailingLate = (this.timeLeft <= 12.0) && ((self.hp / self.maxHp) < (opp.hp / opp.maxHp));

      if (dist <= 2.2 && (self.rushToShove || wantsFar) && self.shoveCooldown <= 0) {
        this._performShove(self, opp);
        return;
      }

      if (atBackWall && wantsFar && dist <= 18.0 && self.shoveCooldown <= 0) {
        if (!self.rushToShove) { self.rushToShove = true; this._setBubble(self, '太近了，推開！', 1.0); }
      } else if (dist > 22.0 || self.shoveCooldown > 0) {
        self.rushToShove = false;
      }

      if (self.rushToShove) {
        self.moveIntent = -1;
      } else if (self.moveIntentTimer <= 0) {
        self.moveIntentTimer = (0.88 - aiSmart * 0.28) + this.rng() * (0.50 - aiSmart * 0.14);
        if (hasAffordableInBand && this.rng() < 0.55) self.moveIntent = 0;
        else if (!hasAnyInBand) {
          // Zero skills usable here -> actively move toward preferred range band!
          if (prefRange === 'close') self.moveIntent = -1;
          else if (prefRange === 'far') self.moveIntent = atBackWall ? -1 : 1;
          else self.moveIntent = (dist > 40.0) ? -1 : (atBackWall ? -1 : 1);
        } else if (prefRange === 'close') self.moveIntent = (dist > 16.0) ? -1 : 0;
        else if (prefRange === 'far') {
          if (dist < 54.0 && !atBackWall) self.moveIntent = 1;
          else self.moveIntent = 0;
        } else {
          if (dist > 42.0) self.moveIntent = -1;
          else if (dist < 24.0 && !atBackWall) self.moveIntent = 1;
          else self.moveIntent = 0;
        }
      }

      if (self.moveIntent !== 0) {
        // Scales gently up to ~14.2 (still slightly below manual player's 15.0 so manual positioning retains advantage)
        const baseSpd = 12.6 + aiSmart * 1.6;
        const speed = (baseSpd + (self.stats.eva / 380) * 5.8) * (self.rushToShove ? 1.25 : 1.0);
        const dx = (self.moveIntent === -1 ? self.facing : -self.facing) * speed * dt;
        const nextX = clamp(self.x + dx, 2.0, 98.0);
        if (Math.abs(nextX - self.x) > 0.01) {
          self.x = nextX; self.pose = 'move'; self.expr = 'fierce'; self.activeWeapon = null;
        } else {
          self.pose = 'idle'; self.expr = 'normal'; self.activeWeapon = null;
        }
      } else {
        self.pose = 'idle'; self.expr = 'normal'; self.activeWeapon = null;
      }

      if (self.rushToShove) return;

      // Slightly quicker reaction when opponent is stunned/daydreaming so AI doesn't stand idle during openings
      if (oppImmob && aiSmart >= 0.35 && self.aiDecisionTimer > 0.45) {
        self.aiDecisionTimer = 0.45;
      }

      self.aiDecisionTimer -= dt;
      if (self.aiDecisionTimer > 0) return;

      const stance = isPlayer ? this.gutsStance : self.mods.aiDefaultStance;
      const baseThink = (stance === 'aggressive' ? 1.02 : 1.28) - aiSmart * 0.26;
      const randThink = 0.58 - aiSmart * 0.16;
      self.aiDecisionTimer = Math.max(0.65, baseThink) + this.rng() * Math.max(0.28, randThink);

      const candidates = unlocked.filter(s => s.def.range === band && self.guts >= this.getEffectiveGutsCost(s));
      if (candidates.length === 0) return;

      // Endgame awareness: don't hold Guts passively when trailing in the final 12 seconds!
      if (!trailingLate && !oppImmob) {
        if (stance === 'conservative' && self.guts < 42 && this.timeLeft > 12 && this.rng() < 0.55) return;
        if (stance === 'balanced' && self.guts < 28 && candidates.every(c => c.def.dmgRank === 'E') && this.rng() < 0.35) return;

        // If fighter has an unlocked Ultimate in this range band and is close to affording it, hold Guts for 1 beat!
        const bandUlt = unlocked.find(s => s.def.range === band && s.def.weaponTier === 'ultimate');
        if (bandUlt) {
          const ultCost = this.getEffectiveGutsCost(bandUlt);
          if (self.guts < ultCost && self.guts >= ultCost * 0.58 && this.timeLeft > 12 && this.rng() < 0.65) {
            return;
          }
        }
      }

      const nonRepeat = candidates.filter(c => c.def.id !== self.lastSkillId);
      const pool = (nonRepeat.length > 0 && this.rng() < 0.80) ? nonRepeat : candidates;

      // Smart expected-value skill selection scaled by aiSmart (avoids -1 scratch spam & capitalizes on openings)
      const scored = pool.map(sk => ({ sk, score: this._scoreAISkill(self, opp, sk) })).sort((a, b) => b.score - a.score);
      const smartPickProb = 0.50 + aiSmart * 0.40; // ~54% at E-rank -> ~86% at S-rank/Rival
      let chosen;
      if (this.rng() < smartPickProb) {
        // Pick #1 most of the time, or occasionally #2 for natural variety
        chosen = (scored.length > 1 && this.rng() < 0.22) ? scored[1].sk : scored[0].sk;
      } else {
        chosen = pool[Math.floor(this.rng() * pool.length)];
      }
      this._startOrExecuteSkill(self, opp, chosen);
    }

    _startOrExecuteSkill(atk, def, skillEntry) {
      const sk = skillEntry.def;
      const castDur = this.getEffectiveCastTime(atk, sk, skillEntry.lv);
      const cost = this.getEffectiveGutsCost(skillEntry);
      if (castDur > 0) {
        // Deduct Guts upfront and enter visible Magic Casting Channel!
        atk.guts = Math.max(0, atk.guts - cost);
        atk.casting = { skillEntry, remaining: castDur, total: castDur };
        atk.pose = 'raise';
        atk.expr = 'fierce';
        atk.activeWeapon = sk.weaponTag || atk.traitWeapon;
        this._setBubble(atk, `🔮 詠唱「${sk.name}」(${castDur.toFixed(1)}s)`, castDur);
        this._log(`🔮 ${atk.name} 開始詠唱「${sk.name}」（需 ${castDur.toFixed(1)} 秒，智力加速）…`);
        return;
      }
      atk.guts = Math.max(0, atk.guts - cost);
      this._executeSkill(atk, def, skillEntry);
    }

    _executeSkill(atk, def, skillEntry) {
      const sk = skillEntry.def;
      const lv = skillEntry.lv;
      const atkGutsState = this.getGutsState(atk);
      const defGutsState = this.getGutsState(def);

      skillEntry.uses++;
      if (atk.lastSkillId === sk.id) atk.repeatCount++;
      else { atk.lastSkillId = sk.id; atk.repeatCount = 0; }

      atk.pose = sk.pose;
      atk.expr = 'fierce';
      atk.activeWeapon = (sk.pose === 'swing' || sk.pose === 'raise') ? (sk.weaponTag || atk.traitWeapon) : null;
      atk.stateTimer = 0.76;
      atk.lastBanner = `⚡ ${sk.name}`;
      atk.bannerTimer = 1.05;
      atk.aiDecisionTimer = Math.max(atk.aiDecisionTimer, 1.05);

      const atkSide = (atk === this.fighters.player) ? 'player' : 'enemy';
      const defSide = (def === this.fighters.player) ? 'player' : 'enemy';

      // Effective defender EVA: HALVED during Stun or Daydream!
      const defImmob = def.status && (def.status.type === 'stun' || def.status.type === 'daydream');
      const effDefEva = defImmob ? Math.round(def.stats.eva * 0.50) : def.stats.eva;

      const repeatPen = Math.min(3, atk.repeatCount) * 12;
      let hitBase = RANK_HIT_BASE[sk.hitRank] || 60;
      const statHitDiff = (atk.stats.hit - effDefEva) * 0.145;
      const lvHitBonus = (lv - 1) * 0.8;
      const gutsHitMod = (atkGutsState === 'high' ? 8 : (atkGutsState === 'low' ? -8 : 0))
                       + (defGutsState === 'high' ? -6 : (defGutsState === 'low' ? 6 : 0));
      const swordBonus = (sk.dmgType === 'phys' && (sk.range === 'close' || sk.range === 'mid')) ? (atk.mods.closeMidPhysHit || 0) : 0;
      let hitChance = clamp(hitBase + statHitDiff + lvHitBonus + gutsHitMod + (atk.mods.hitBonus || 0) + swordBonus - repeatPen, 2, 100);

      if (atk.mods.hasBondGrit && !atk.gritUsed && (atk.hp / atk.maxHp) < 0.25) {
        atk.gritUsed = true;
        hitChance = clamp(hitChance + 18, 2, 100);
        this._setBubble(atk, '羈絆之力！絕不認輸！', 1.4);
        this._log(`💖 【羈絆覺醒】${atk.name} 危機爆發，本次出手命中 +18%！`);
      }

      let vfxSprite = 'vfx_slash_phys';
      if (sk.vfx === 'crimson_slash' || sk.vfx === 'heavy_slash') vfxSprite = 'vfx_crimson_slash';
      else if (sk.vfx === 'dark_scythe') vfxSprite = 'vfx_dark_scythe';
      else if (sk.vfx === 'star_meteor' || sk.vfx === 'star_beam') vfxSprite = 'vfx_star_meteor';
      else if (sk.vfx === 'homerun_smash') vfxSprite = 'vfx_homerun_smash';
      else if (sk.vfx === 'baguette_nova') vfxSprite = 'vfx_baguette_nova';
      else if (sk.vfx === 'lightning_burst' || sk.vfx === 'blue_slash') vfxSprite = 'vfx_lightning_burst';
      else if (sk.vfx === 'holy_ray') vfxSprite = 'vfx_holy_pillar';
      else if (sk.vfx === 'water_jet' || sk.vfx === 'kick_arc' || sk.vfx === 'dash_impact') vfxSprite = 'vfx_water_wind';
      else if (sk.dmgType === 'mag') vfxSprite = 'vfx_magic_orb';
      const isFinisher = (sk.dmgRank === 'A' || sk.dmgRank === 'S' || sk.weaponTier === 'ultimate');
      if (isFinisher) {
        this._emit({ type: 'cutIn', side: atkSide, title: sk.name, color: sk.dmgType === 'mag' ? '#c084fc' : '#fbbf24' });
      }
      this._emit({
        type: 'skillVfx', vfx: sk.vfx, sprite: vfxSprite, atkSide, defSide,
        atkX: atk.renderX, defX: def.renderX, skillName: sk.name, dmgType: sk.dmgType, range: sk.range, isFinisher
      });

      const hitRoll = this.rng() * 100;
      if (hitRoll > hitChance) {
        def.dodges++;
        if (!def.casting && !defImmob) {
          def.pose = 'move'; def.expr = 'normal'; def.stateTimer = Math.max(def.stateTimer, 0.30);
        }
        this._emit({ type: 'floatText', side: defSide, text: '💨 MISS!', color: '#94a3b8' });
        const repNote = repeatPen > 0 ? `（連招衰減 -${repeatPen}%）` : '';
        this._log(`💨 ${atk.name}「${sk.name}」揮空！（命中 ${Math.round(hitChance)}%${repNote}）`);
        return;
      }

      // Damage formula (locked convex armor curve + HIT vs effDefEva)
      const atkStat = (sk.dmgType === 'mag') ? atk.stats.matk : atk.stats.patk;
      let defStat = (sk.dmgType === 'mag') ? def.stats.mdef : def.stats.pdef;
      if (def.status && def.status.type === 'weaken') defStat *= 0.72;
      const isUltimate = (sk.weaponTier === 'ultimate');
      if (isUltimate) defStat *= 0.85; // v6.4: Weapon Ultimates pierce 15% of target defense

      const dmgMult = RANK_DMG_MULT[sk.dmgRank] || 1.0;
      const armorBlock = RANK_ARMOR_BLOCK[sk.dmgRank] || 0.54;
      const lowHpBoost = ((atk.hp / atk.maxHp) < 0.40) ? (atk.mods.lowHpDmgMult || 1.0) : 1.0;
      const magGlassCannon = (sk.dmgType === 'mag') ? 1.07 : 1.0;
      const rawAtk = (atkStat * 0.20 + 11) * dmgMult * atk.mods.dmgMult * lowHpBoost * magGlassCannon;
      const armorMit = Math.pow(defStat / 100, 1.42) * 6.4 * armorBlock * (atk.mods.armorPierceBonus || 1.0);

      const hitEvaRatio = clamp((atk.stats.hit + 60) / (effDefEva + 60), 0.55, 1.45);
      const glanceMult = clamp(0.62 + (hitEvaRatio - 0.55) * 0.73, 0.62, 1.28);
      const gutsDmgMod = (atkGutsState === 'high' ? 1.15 : (atkGutsState === 'low' ? 0.88 : 1.0));

      let dmg = Math.round((rawAtk - armorMit) * glanceMult * gutsDmgMod * (0.93 + this.rng() * 0.14));

      let isCrit = false;
      if (sk.critRank) {
        const critProb = clamp((RANK_CRIT_CHANCE[sk.critRank] || 0.1) + atk.mods.critBonus + (atkGutsState === 'high' ? 0.05 : 0), 0.02, 0.75);
        if (this.rng() < critProb) {
          isCrit = true;
          dmg = Math.round(Math.max(dmg, rawAtk * 0.45) * (atk.mods.critDmgMult || 1.48));
        }
      }

      let isScratch = false;
      if (dmg <= 1) { dmg = 1; isScratch = true; atk.scratchHits++; }
      if (glanceMult < 0.78 && !isCrit && !isScratch) def.glancingHits++;

      def.hp = Math.max(0, def.hp - dmg);
      if (def.hp <= 0) {
        def.casting = null;
        def.pose = 'ko'; def.expr = 'stun'; def.activeWeapon = null; def.stateTimer = 99;
      } else if (!def.casting) {
        def.pose = 'hurt'; def.expr = 'hurt'; def.activeWeapon = null; def.stateTimer = 0.44;
      }

      if (sk.moveDelta !== 0) {
        if (sk.moveDelta > 0) {
          def.x = clamp(def.x + atk.facing * sk.moveDelta, 2.0, 98.0);
        } else {
          const targetX = atk.x + atk.facing * Math.abs(sk.moveDelta);
          const stopX = def.x - atk.facing * 1.2;
          const clampedX = atk.facing > 0 ? Math.min(targetX, stopX) : Math.max(targetX, stopX);
          atk.x = clamp(clampedX, 2.0, 98.0);
        }
      }

      let gutsNote = '';
      if (sk.gutsDmgRank) {
        const gd = Math.round((RANK_GUTS_DMG[sk.gutsDmgRank] || 8) * (atk.mods.gutsDmgMult || 1.0));
        def.guts = Math.max(0, def.guts - gd);
        gutsNote = `｜削氣 -${gd}`;
        this._emit({ type: 'floatText', side: defSide, text: `⚡氣力 -${gd}`, color: '#fbbf24', dy: -34 });
      } else if (sk.dmgType === 'mag' && !isScratch) {
        def.guts = Math.max(0, def.guts - 2);
      }

      let statusNote = '';
      if (isUltimate) statusNote += '｜⚡奧義穿防';
      const statusObj = (sk.status && typeof sk.status === 'object') ? sk.status : null;
      const statusType = statusObj ? statusObj.type : sk.status;
      if (statusType && def.hp > 0) {
        if (statusType === 'stun' && (def.stunImmuneTimer > 0 || (def.status && def.status.type === 'stun'))) {
          statusNote += '｜抗暈免疫';
          this._emit({ type: 'floatText', side: defSide, text: '🛡️ 抗暈', color: '#94a3b8', dy: -56 });
        } else {
          const defaultBase = (statusType === 'stun') ? 0.34 : 0.46;
          const baseProb = (statusObj && typeof statusObj.chance === 'number') ? statusObj.chance : defaultBase;
          const maxProb = (statusType === 'stun') ? 0.62 : 0.78;
          const minProb = (statusType === 'stun') ? 0.18 : 0.24;
          const statusProb = clamp(baseProb + (atk.stats.int - def.stats.int) * 0.0008 + (lv - 1) * 0.012, minProb, maxProb);
          if (this.rng() < statusProb) {
            // v6.4: Balanced stun duration (3.6s mag / 3.1s phys, respects skill dur) + 3.5s anti-chain immunity
            const stunBase = (sk.dmgType === 'mag') ? 3.6 : 3.1;
            const stunMin  = (sk.dmgType === 'mag') ? 1.5 : 1.3;
            const baseDur = (statusObj && typeof statusObj.dur === 'number')
              ? statusObj.dur
              : ((statusType === 'stun') ? stunBase : 6.2);
            const dur = Math.max(statusType === 'stun' ? stunMin : 2.2, baseDur * (1 - clamp(def.stats.int / 1500, 0, 0.36)) * (def.mods.statusDurMult || 1.0));
            def.status = { type: statusType, timer: dur };
            def.burnTick = 0;
            if (statusType === 'stun') {
              def.stunImmuneTimer = dur + 3.5;
              this._interruptCasting(def, '暈眩');
              def.pose = 'stun'; def.expr = 'stun';
            }
            const sLabel = { stun: '暈眩(迴避減半!)', weaken: '破防', burn: '灼燒' }[statusType] || statusType;
            statusNote += `｜${sLabel}!`;
            this._emit({ type: 'floatText', side: defSide, text: `⚠️ ${sLabel}`, color: '#f472b6', dy: -62 });
          }
        }
      }

      if (isCrit) {
        this._emit({ type: 'impactVfx', sprite: 'vfx_impact_crit', side: defSide, x: def.renderX, scale: 1.25 });
        this._emit({ type: 'shake', power: 10, dur: 0.22 });
        this._emit({ type: 'cutIn', side: atkSide, title: `💥 CRIT・${sk.name}!`, color: '#facc15' });
        if (atk.hp > 0 && !atk.casting) {
          const critLine = this._pickVoice(atk, 'crit', '');
          if (critLine) this._setBubble(atk, critLine, 1.4);
        }
      } else if (isScratch) {
        this._emit({ type: 'impactVfx', sprite: 'vfx_shield_scratch', side: defSide, x: def.renderX, scale: 0.95 });
      } else if (sk.dmgRank === 'A' || sk.dmgRank === 'S') {
        this._emit({ type: 'shake', power: 6, dur: 0.14 });
      }

      const tag = isCrit ? `💥 CRIT -${dmg}!!` : (isScratch ? `🛡️ -1 刮痧` : `-${dmg}`);
      const color = isCrit ? '#fde047' : (isScratch ? '#7dd3fc' : (sk.dmgType === 'mag' ? '#d8b4fe' : '#fb7185'));
      this._emit({ type: 'floatText', side: defSide, text: tag, color, big: isCrit, kind: isCrit ? 'crit' : (isScratch ? 'scratch' : 'dmg') });

      if (sk.dmgType === 'mag' && atk.mods.magicRefundChance > 0 && this.rng() < atk.mods.magicRefundChance) {
        atk.guts = Math.min(atk.maxGuts, atk.guts + 8);
        this._emit({ type: 'floatText', side: atkSide, text: '🥖 麥香回氣 +8', color: '#fde047', dy: -28 });
      }
      const typeLabel = sk.dmgType === 'mag' ? '魔' : '物';
      const extra = (isCrit ? '【暴擊!】' : '') + (isScratch ? '【刮痧-1】' : (glanceMult < 0.78 ? '【擦傷】' : '')) + (defImmob ? '【破綻命中!】' : '');
      this._log(`⚔️ ${atk.name}「${sk.name}」(${typeLabel}) → ${def.name} -${dmg} HP ${extra}${gutsNote}${statusNote}`);
    }


    _applyEndingPoses() {
      const p = this.fighters.player, e = this.fighters.enemy;
      const setWin = (f) => {
        f.casting = null; f.status = null; f.pose = 'raise'; f.expr = 'happy';
        f.activeWeapon = f.traitWeapon || null;
        this._setBubble(f, this._pickVoice(f, 'victory', '✨ 太棒了！贏下來了！'), 99);
      };
      const setLose = (f) => {
        f.casting = null; f.activeWeapon = null;
        if (f.hp > 0) {
          f.pose = 'hurt'; f.expr = 'stun';
          this._setBubble(f, '嗚…下次一定會贏回來…', 99);
        } else {
          f.pose = 'ko'; f.expr = 'stun';
        }
      };
      if (this.winner === 'player') { setWin(p); setLose(e); }
      else if (this.winner === 'enemy') { setWin(e); setLose(p); }
      else { p.pose = 'idle'; p.expr = 'normal'; e.pose = 'idle'; e.expr = 'normal'; }
    }

    _finishByKO() {
      this.finished = true;
      const p = this.fighters.player, e = this.fighters.enemy;
      if (p.hp <= 0 && e.hp <= 0) { this.winner = 'draw'; this.finishReason = '雙雙倒地平手！'; }
      else if (e.hp <= 0) { this.winner = 'player'; this.finishReason = `🏆 ${p.name} KO 獲勝！`; }
      else { this.winner = 'enemy'; this.finishReason = `💥 ${p.name} 遭到 KO！`; }
      this._applyEndingPoses();
      this._log(this.finishReason);
    }

    _finishByTimeout() {
      this.finished = true;
      const p = this.fighters.player, e = this.fighters.enemy;
      const pPct = p.hp / p.maxHp, ePct = e.hp / e.maxHp;
      if (Math.abs(pPct - ePct) < 0.005) {
        this.winner = 'draw';
        this.finishReason = `⏱️ 時間到！雙方殘血相同（${Math.round(pPct*100)}%）平手！`;
      } else if (pPct > ePct) {
        this.winner = 'player';
        this.finishReason = `⏱️ 時間到！${p.name} 以殘血優勢獲勝（${Math.round(pPct*100)}% vs ${Math.round(ePct*100)}%）`;
      } else {
        this.winner = 'enemy';
        this.finishReason = `⏱️ 時間到！${e.name} 以殘血優勢勝出（${Math.round(ePct*100)}% vs ${Math.round(pPct*100)}%）`;
      }
      this._applyEndingPoses();
      this._log(this.finishReason);
    }
  }

  global.BattleEngine = BattleEngine;
  global.getMoodStateId = getMoodStateId;
})(typeof window !== 'undefined' ? window : globalThis);
