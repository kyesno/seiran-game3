window.__startAcademyRaiserApp__ = function() {
  'use strict';
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

  const B = window.__GAME_BUNDLE__;
  const STAT_LABELS = { hp:'HP', patk:'物攻', pdef:'物防', matk:'魔攻', mdef:'魔防', hit:'命中', eva:'迴避', int:'智力' };
  const STAT_COLORS = { hp:'#34d399', patk:'#f87171', pdef:'#fb923c', matk:'#c084fc', mdef:'#818cf8', hit:'#38bdf8', eva:'#22d3ee', int:'#fbbf24' };
  const RANGE_LABEL = { close:'近(0-22)', mid:'中(22-46)', far:'遠(46-100)' };
  const RANGE_SHORT = { close:'近', mid:'中', far:'遠' };
  const STAT_SHORT = { hp:'HP', patk:'攻', pdef:'防', matk:'魔', mdef:'抗', hit:'命', eva:'迴', int:'智' };
  const STATUS_DESC = { weaken:'破防(-28%防)', stun:'暈眩(迴避減半)', burn:'灼燒(扣血)' };
  function formatSkillStatus(status) {
    if (!status) return '';
    const t = (typeof status === 'object') ? status.type : status;
    return STATUS_DESC[t] || t || '';
  }
  let showDrawerMiniHud = false;
  let showCardDetails = false;
  function getFatigueCue(fat) {
    const f = Math.max(0, Math.min(100, Number(fat) || 0));
    if (f >= 78) return { color: '#fb7185', bar: 'linear-gradient(90deg,#e11d48,#fb7185)', label: '嚴重過勞！立即休息', short: '過勞!', cls: 'rest-crit', needRest: true };
    if (f >= 60) return { color: '#fbbf24', bar: 'linear-gradient(90deg,#d97706,#fbbf24)', label: '易失敗・建議休息', short: '建議休', cls: 'rest-warn', needRest: true };
    if (f >= 45) return { color: '#fde047', bar: 'linear-gradient(90deg,#ca8a04,#fde047)', label: '略感疲憊', short: '微累', cls: '', needRest: false };
    return { color: '#4ade9a', bar: 'linear-gradient(90deg,#10b981,#4ade9a)', label: '精力充沛', short: '充沛', cls: '', needRest: false };
  }
  const dayCol = (c) => (String(c || '').toLowerCase() === '#64748b' ? '#94a3b8' : c);
  const HAIR_COLORS = ['#2b2630','#8b5a2b','#d4a84f','#b93b3b','#3b6cb7','#7c4dad','#3a8b6c','#e2e8f0'];

  // Preload all images + build flat key map for v25 DollRenderer!
  const imgCache = {};
  const flatAssets = {};
  const assetList = Object.entries(B.assets);
  let loadedCount = 0;
  function getImg(relPath) { return imgCache[relPath] || null; }

  assetList.forEach(([rel, uri]) => {
    const baseKey = rel.split('/').pop().replace(/\.(png|jpg|jpeg)$/i, '');
    flatAssets[baseKey] = uri;
  });

  const dollKitData = {
    w: B.anchors.canvas.w,
    h: B.anchors.canvas.h,
    neckIdle: B.anchors.neckIdle,
    anchors: B.anchors.anchors,
    bedProps: B.anchors.bedProps,
    weapons: B.anchors.weapons,
    assets: flatAssets
  };
  const dollRenderer = new DollRenderer(dollKitData);

  let engine = null;
  let activeTab = 'train';
  let drawerOpen = false;

  function isChoiceBlocked() {
    if (!engine) return false;
    return !!(engine.pendingRandomEvent || engine.pendingSkillChoices || engine.pendingMonthlyMeeting || engine.sEndingPending || engine.gameOver);
  }

  let stageCharXRatio = 0.50;
  let stageBg = 'backgrounds/bg_dorm.jpg';
  let stagePose = 'idle';
  let stageSleep = false;
  let stageTimer = 0;
  let previewOutfit = null;
  let previewHair = null;
  let previewHairColor = null;
  let codexSubTab = 'trophies';
  let studioState = { pose: 'idle', expr: 'normal', bg: 'backgrounds/bg_arena.jpg', weapon: null, sleep: false, vfx: null, vfxTimer: 0, vfxName: '' };
  let studioRaf = null;
  function getVfxSpriteForSkill(sk) {
    if (!sk) return 'vfx_slash_phys';
    if (sk.vfx === 'crimson_slash' || sk.vfx === 'heavy_slash') return 'vfx_crimson_slash';
    if (sk.vfx === 'dark_scythe') return 'vfx_dark_scythe';
    if (sk.vfx === 'star_meteor' || sk.vfx === 'star_beam') return 'vfx_star_meteor';
    if (sk.vfx === 'homerun_smash') return 'vfx_homerun_smash';
    if (sk.vfx === 'baguette_nova') return 'vfx_baguette_nova';
    if (sk.vfx === 'lightning_burst' || sk.vfx === 'blue_slash') return 'vfx_lightning_burst';
    if (sk.vfx === 'holy_ray') return 'vfx_holy_pillar';
    if (sk.vfx === 'water_jet' || sk.vfx === 'kick_arc' || sk.vfx === 'dash_impact') return 'vfx_water_wind';
    if (sk.dmgType === 'mag') return 'vfx_magic_orb';
    return 'vfx_slash_phys';
  }
  function startStudioLoop() {
    if (studioRaf) cancelAnimationFrame(studioRaf);
    let lastTs = performance.now();
    const tick = (now) => {
      const cv = document.getElementById('studioCanvas');
      if (!cv || activeTab !== 'codex' || codexSubTab !== 'studio' || !drawerOpen) { studioRaf = null; return; }
      const dt = Math.min(0.05, (now - lastTs) / 1000);
      lastTs = now;
      if (studioState.vfxTimer > 0) studioState.vfxTimer = Math.max(0, studioState.vfxTimer - dt);
      const rect = cv.getBoundingClientRect();
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = Math.max(240, Math.round(rect.width || 300));
      const h = Math.max(170, Math.round(rect.height || 200));
      if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) {
        cv.width = Math.round(w * dpr);
        cv.height = Math.round(h * dpr);
      }
      const ctx = cv.getContext('2d');
      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.fillStyle = '#090e1a';
      ctx.fillRect(0, 0, w, h);
      const bgIm = getImg(studioState.bg);
      if (bgIm && bgIm.complete && bgIm.naturalWidth > 0) {
        const sc = Math.max(w / bgIm.naturalWidth, h / bgIm.naturalHeight);
        const bw = bgIm.naturalWidth * sc, bh = bgIm.naturalHeight * sc;
        ctx.drawImage(bgIm, (w - bw) / 2, (h - bh) / 2, bw, bh);
      }
      const s = engine && engine.student;
      const demoChar = s || { outfit: 'sailor', hair: 'long_straight', hairColorIdx: 0 };
      const pose = studioState.sleep ? 'ko' : studioState.pose;
      const expr = studioState.sleep ? 'sleep' : studioState.expr;
      const wep = (pose === 'punch' || pose === 'kick' || pose === 'ko') ? null : studioState.weapon;
      drawDollOnCtx(ctx, demoChar, pose, expr, w * 0.42, h * 0.88, Math.min(w, h) / 370 * 0.92, 1, wep, studioState.sleep, now / 1000);
      if (studioState.vfx && studioState.vfxTimer > 0) {
        const vim = getImg('vfx/' + studioState.vfx + '.png');
        if (vim && vim.complete && vim.naturalWidth > 0) {
          const prog = 1 - (studioState.vfxTimer / 0.75);
          const alpha = prog < 0.2 ? prog / 0.2 : Math.max(0, 1 - (prog - 0.35) / 0.65);
          const sz = Math.min(w, h) * (0.72 + prog * 0.32);
          ctx.save();
          ctx.globalAlpha = clamp(alpha, 0, 1);
          ctx.drawImage(vim, w * 0.60 - sz / 2, h * 0.50 - sz / 2, sz, sz);
          ctx.restore();
        }
      }
      ctx.restore();
      studioRaf = requestAnimationFrame(tick);
    };
    studioRaf = requestAnimationFrame(tick);
  }
  window.uiStudioSet = (k, v) => {
    if (k === 'sleep') { studioState.sleep = !!v; }
    else { studioState.sleep = false; studioState[k] = v; }
    renderHub();
  };
  window.uiStudioCastSkill = (skillId) => {
    const sk = engine && engine.skillMap && engine.skillMap[skillId];
    if (!sk) return;
    studioState.sleep = false;
    studioState.pose = sk.pose || 'swing';
    studioState.expr = 'fierce';
    if (sk.weaponTag) studioState.weapon = sk.weaponTag;
    studioState.vfx = getVfxSpriteForSkill(sk);
    studioState.vfxTimer = 0.75;
    studioState.vfxName = sk.name;
    if (sk.weaponTier === 'ultimate') SFX.crit();
    else if (sk.dmgType === 'mag') SFX.magic();
    else SFX.hit();
    renderHub();
  };
  let vnSpeakerTxt = '💬 學園日常';
  let vnBodyTxt = '歡迎來到魔導學園！點擊主舞台上的學生可以隨時閒聊、提振親密並發掘隱藏偏好。';
  let vnExprOverride = null;
  let stageBubbleText = '';
  let stageBubbleTimer = 0;
  const SHIROSAKI_DATA = B.shopkeeper || {};
  const SHIROSAKI_APPEAR = Object.assign({ outfit: 'sailor', hair: 'long_straight', hairColorIdx: 6, defaultExpr: 'stun' }, SHIROSAKI_DATA.appearance || {});
  const shirosaki = {
    wasVisible: false,
    expr: SHIROSAKI_APPEAR.defaultExpr || 'stun',
    pose: 'idle',
    currentOutfit: SHIROSAKI_APPEAR.outfit,
    isSneakingOutfit: false,
    monthSneakCache: null,
    reactTimer: 0,
    idleTimer: 0,
    asleep: false,
    hopTimer: 0,
    rapidClicks: 0,
    lastClickTs: 0,
    bubbleText: '',
    bubbleTimer: 0,
    farewellTimer: 0,
    lastLine: '',
    lastBox: null,
    lastFrameTs: 0
  };
  function isShirosakiSceneActive() {
    return !!(!battle && !isTitleScreen && engine && engine.student && drawerOpen && (activeTab === 'shop' || !!engine.pendingMonthlyMeeting));
  }
  function pickShirosakiLine(arr) {
    if (!Array.isArray(arr) || arr.length === 0) return '';
    const pool = (arr.length > 1 && shirosaki.lastLine) ? arr.filter(x => x !== shirosaki.lastLine) : arr;
    const chosen = pool[Math.floor(Math.random() * pool.length)] || arr[0];
    shirosaki.lastLine = chosen;
    return chosen;
  }
  function shirosakiReact(line, expr, pose, reactDur, bubbleDur) {
    if (!line) return;
    shirosaki.expr = expr || SHIROSAKI_APPEAR.defaultExpr || 'stun';
    shirosaki.pose = pose || 'idle';
    shirosaki.reactTimer = reactDur || 2.8;
    shirosaki.idleTimer = 0;
    shirosaki.asleep = false;
    shirosaki.bubbleText = line;
    shirosaki.bubbleTimer = bubbleDur || 4.4;
  }
  function resolveShirosakiShopOutfit(isFirstMeet) {
    const baseOutfit = SHIROSAKI_APPEAR.outfit || 'sailor';
    if (isFirstMeet || !engine || !engine.student) {
      shirosaki.currentOutfit = baseOutfit;
      shirosaki.isSneakingOutfit = false;
      return;
    }
    const s = engine.student;
    const mKey = `${engine.year || 1}-${engine.month || 1}-${s.id || s.name || ''}`;
    if (!shirosaki.monthSneakCache || shirosaki.monthSneakCache.key !== mKey) {
      const sw = (SHIROSAKI_DATA.dialogues && SHIROSAKI_DATA.dialogues.sneakWear) || {};
      const chance = (typeof sw.chance === 'number') ? sw.chance : 0.18;
      const pool = ((B.anchors && B.anchors.outfits) || []).map(o => o.id).filter(id => id && id !== baseOutfit);
      let chosen = baseOutfit;
      let sneaking = false;
      if (pool.length > 0 && Math.random() < chance) {
        chosen = pool[Math.floor(Math.random() * pool.length)];
        sneaking = true;
      }
      shirosaki.monthSneakCache = { key: mKey, outfit: chosen, isSneaking: sneaking };
    }
    shirosaki.currentOutfit = shirosaki.monthSneakCache.outfit;
    shirosaki.isSneakingOutfit = shirosaki.monthSneakCache.isSneaking;
  }
  function onShirosakiEnter(mode) {
    const d = SHIROSAKI_DATA.dialogues || {};
    const s = engine && engine.student;
    shirosaki.idleTimer = 0;
    shirosaki.asleep = false;
    shirosaki.farewellTimer = 0;
    shirosaki.rapidClicks = 0;
    if (markTipSeen('metShirosaki')) {
      resolveShirosakiShopOutfit(true);
      shirosakiReact(pickShirosakiLine(d.firstMeet), 'stun', 'idle', 3.2, 5.8);
      return;
    }
    if (mode === 'shop') {
      resolveShirosakiShopOutfit(false);
    } else {
      shirosaki.currentOutfit = SHIROSAKI_APPEAR.outfit;
      shirosaki.isSneakingOutfit = false;
    }
    const activeOutfit = shirosaki.currentOutfit || SHIROSAKI_APPEAR.outfit;
    const twinO = !!(s && s.outfit === activeOutfit);
    const twinH = !!(s && s.hair === SHIROSAKI_APPEAR.hair);
    const twinC = !!(s && (s.hairColorIdx || 0) === SHIROSAKI_APPEAR.hairColorIdx);
    if (mode === 'shop' && shirosaki.isSneakingOutfit && d.sneakWear) {
      if (twinO && d.sneakWear.twinning) {
        shirosakiReact(pickShirosakiLine(d.sneakWear.twinning), 'hurt', 'raise', 3.2, 5.2);
        return;
      }
      const spec = d.sneakWear.byOutfit && d.sneakWear.byOutfit[activeOutfit];
      if (spec && spec.line) {
        shirosakiReact(spec.line, spec.expr || 'hurt', 'raise', 3.1, 5.1);
        return;
      }
      shirosakiReact(pickShirosakiLine(d.sneakWear.default), 'hurt', 'raise', 3.0, 5.0);
      return;
    }
    if (mode === 'meal') {
      const em = d.enterMeal || {};
      if ((twinO || twinH) && em.twinning) { shirosakiReact(pickShirosakiLine(em.twinning), 'normal', 'idle', 2.8, 4.6); return; }
      if (s && s.fatigue >= 55 && em.highFatigue) { shirosakiReact(pickShirosakiLine(em.highFatigue), 'stun', 'idle', 2.6, 4.5); return; }
      if (s && s.bodyType >= 66 && em.bodyHeavy) { shirosakiReact(pickShirosakiLine(em.bodyHeavy), 'stun', 'idle', 2.6, 4.5); return; }
      if (s && s.bodyType <= 34 && em.bodySlim) { shirosakiReact(pickShirosakiLine(em.bodySlim), 'stun', 'idle', 2.6, 4.5); return; }
      shirosakiReact(pickShirosakiLine(em.default), 'stun', 'idle', 2.4, 4.2);
      return;
    }
    const es = d.enterShop || {};
    if (twinO && twinH && twinC && es.twinningAll) { shirosakiReact(pickShirosakiLine(es.twinningAll), 'hurt', 'raise', 3.0, 4.8); return; }
    if (twinO && twinH && es.twinningBoth) { shirosakiReact(pickShirosakiLine(es.twinningBoth), 'normal', 'idle', 2.8, 4.6); return; }
    if (twinO && es.twinningOutfit) { shirosakiReact(pickShirosakiLine(es.twinningOutfit), 'normal', 'idle', 2.8, 4.5); return; }
    if (twinH && es.twinningHair) { shirosakiReact(pickShirosakiLine(es.twinningHair), 'normal', 'idle', 2.8, 4.5); return; }
    if (s && s.fatigue >= 55 && es.highFatigue) { shirosakiReact(pickShirosakiLine(es.highFatigue), 'stun', 'idle', 2.6, 4.6); return; }
    if (s && s.bodyType >= 66 && es.bodyHeavy) { shirosakiReact(pickShirosakiLine(es.bodyHeavy), 'stun', 'idle', 2.6, 4.5); return; }
    if (s && s.bodyType <= 34 && es.bodySlim) { shirosakiReact(pickShirosakiLine(es.bodySlim), 'stun', 'idle', 2.6, 4.5); return; }
    if (engine && engine.gold >= 2200 && es.richPitch && Math.random() < 0.45) {
      shirosakiReact(pickShirosakiLine(es.richPitch), 'fierce', 'raise', 2.8, 4.8);
      return;
    }
    shirosakiReact(pickShirosakiLine(es.default), 'stun', 'idle', 2.4, 4.2);
  }
  function pokeShirosaki() {
    const d = (SHIROSAKI_DATA.dialogues && SHIROSAKI_DATA.dialogues.poke) || {};
    const now = performance.now();
    SFX.train();
    shirosaki.hopTimer = 0.34;
    shirosaki.rapidClicks = (now - shirosaki.lastClickTs < 2400) ? (shirosaki.rapidClicks + 1) : 1;
    shirosaki.lastClickTs = now;
    if (shirosaki.asleep) {
      shirosaki.rapidClicks = 0;
      shirosakiReact(pickShirosakiLine(d.wakeUp) || '「唔哇！？我沒睡！！」', 'hurt', 'raise', 2.8, 4.4);
      return;
    }
    if (shirosaki.rapidClicks >= 3) {
      shirosakiReact(pickShirosakiLine(d.harassed) || '「別、別一直戳我啦！」', 'hurt', 'hurt', 2.8, 4.4);
      return;
    }
    const sneakPoke = SHIROSAKI_DATA.dialogues && SHIROSAKI_DATA.dialogues.sneakWear && SHIROSAKI_DATA.dialogues.sneakWear.poke;
    if (shirosaki.isSneakingOutfit && sneakPoke && Math.random() < 0.65) {
      shirosakiReact(pickShirosakiLine(sneakPoke), 'hurt', 'raise', 2.8, 4.6);
      return;
    }
    const r = Math.random();
    if (r < 0.16 && d.normalRare) {
      shirosakiReact(pickShirosakiLine(d.normalRare), 'normal', 'idle', 3.0, 5.2);
    } else if (r < 0.40 && d.complaintFierce) {
      shirosakiReact(pickShirosakiLine(d.complaintFierce), 'fierce', 'raise', 2.8, 4.8);
    } else {
      shirosakiReact(pickShirosakiLine(d.casual) || '「…歡迎光臨。」', 'stun', 'idle', 2.5, 4.6);
    }
  }
  let lastTrainedFacId = null;
  let keepTrainDrawerOpen = true;
  const heldKeys = new Set();
  let battle = null;
  let battleContext = 'tournament'; // 'tournament' or 'expedition'
  let battleRaf = null;
  let lastBattleTs = 0;
  let floatTexts = [];
  let vfxList = [];
  let impactVfxList = [];
  let cutInState = null;
  let shakeState = { power: 0, dur: 0 };
  let raisingFloats = [];
  let pendingRecruitTier = null;
  let recruitRerollsLeft = 2;
  let recruitRerollCount = 0;
  let lastBattleBand = '';
  let lastBattleLogKey = '';

  function isRivalMasked(opp) {
    return !!(opp && opp.isRival && (!engine.scoutedRivals || !engine.scoutedRivals[opp.id]));
  }

  let recruitCandidates = [];
  let lastRivalPostQuote = null;

  const SAVE_KEY = 'academy_raiser_save_v24';
  const SETTINGS_KEY = 'academy_raiser_settings_v24';
  let settings = { battleSpeed: 1, showCutIn: true, screenShake: true, autoSave: true, sfxEnabled: true, bgmEnabled: false, bgmVolume: 0.45, defaultAutoPilot: false, seenTips: {} };
  const BGM = new window.BGMManager(B.bgmManifest || {});
  function syncBgmSettings() {
    BGM.setVolume(typeof settings.bgmVolume === 'number' ? settings.bgmVolume : 0.45);
    BGM.setEnabled(!!settings.bgmEnabled);
  }
  function updateSceneBgm(explicitKey) {
    if (explicitKey) { BGM.play(explicitKey); return; }
    if (isTitleScreen) { BGM.play('title'); return; }
    if (battle) {
      const opp = battle.fighters && battle.fighters.enemy;
      const t = engine && engine.activeTournament;
      const isHighRank = t && t.def && (t.def.rank === 'A' || t.def.rank === 'S');
      const isBoss = !!(isHighRank || (opp && opp.isRival));
      BGM.play(isBoss ? 'boss' : 'battle');
      return;
    }
    if (stageBg && stageBg.includes('ceremony')) { BGM.play('ceremony'); return; }
    if (drawerOpen) {
      if (activeTab === 'shop') { BGM.play('shop'); return; }
      if (activeTab === 'expedition') { BGM.play('expedition'); return; }
      if (activeTab === 'train') { BGM.play('training'); return; }
    }
    if (stageBg && stageBg.includes('training')) { BGM.play('training'); return; }
    if (stageBg && stageBg.includes('expedition')) { BGM.play('expedition'); return; }
    if (stageBg && stageBg.includes('shop')) { BGM.play('shop'); return; }
    BGM.play('dorm');
  }
  // Zero-Dependency Web Audio API Retro-Anime SFX Synthesizer!
  const SFX = (() => {
    let ctx = null;
    function getCtx() {
      if (!settings.sfxEnabled) return null;
      try {
        if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
        if (ctx.state === 'suspended') ctx.resume();
        return ctx;
      } catch (e) { return null; }
    }
    function tone(freq, freqEnd, dur, type, vol, delay) {
      const c = getCtx(); if (!c) return;
      const t0 = c.currentTime + (delay || 0);
      const osc = c.createOscillator();
      const g = c.createGain();
      osc.type = type || 'triangle';
      osc.frequency.setValueAtTime(freq, t0);
      if (freqEnd) osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), t0 + dur);
      g.gain.setValueAtTime(vol || 0.14, t0);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
      osc.connect(g); g.connect(c.destination);
      osc.start(t0); osc.stop(t0 + dur);
    }
    return {
      hit:     () => { tone(190, 55, 0.12, 'sawtooth', 0.18); tone(120, 40, 0.14, 'square', 0.12); },
      magic:   () => { tone(520, 980, 0.16, 'sine', 0.13); tone(780, 1280, 0.14, 'triangle', 0.09, 0.05); },
      crit:    () => { tone(260, 45, 0.22, 'sawtooth', 0.24); tone(880, 440, 0.18, 'square', 0.15, 0.03); tone(1320, 660, 0.18, 'triangle', 0.12, 0.06); },
      scratch: () => { tone(1400, 1900, 0.08, 'sine', 0.11); },
      miss:    () => { tone(420, 180, 0.09, 'sine', 0.08); },
      train:   () => { tone(523, 659, 0.10, 'triangle', 0.11); tone(659, 784, 0.12, 'triangle', 0.11, 0.08); },
      great:   () => { tone(523, 523, 0.09, 'triangle', 0.13); tone(659, 659, 0.09, 'triangle', 0.13, 0.08); tone(784, 1046, 0.20, 'triangle', 0.15, 0.16); },
      victory: () => { [523,659,784,1046].forEach((f,i)=>tone(f, f, 0.18, 'triangle', 0.14, i*0.10)); },
      castBreak: () => { tone(980, 320, 0.14, 'sawtooth', 0.20); tone(1480, 620, 0.18, 'square', 0.14, 0.03); tone(420, 140, 0.22, 'triangle', 0.16, 0.06); }
    };
  })();

  try {
    const rawSet = localStorage.getItem(SETTINGS_KEY);
    if (rawSet) Object.assign(settings, JSON.parse(rawSet));
  } catch(e) {}
  if (!settings.seenTips || typeof settings.seenTips !== 'object') settings.seenTips = {};
  function saveSettings() { try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); } catch(e) {} }
  function markTipSeen(key) {
    if (!settings.seenTips || typeof settings.seenTips !== 'object') settings.seenTips = {};
    if (settings.seenTips[key]) return false;
    settings.seenTips[key] = true;
    saveSettings();
    return true;
  }
  let battleSpeed = settings.battleSpeed || 1;
  let isTitleScreen = true;
  let isOpeningStarterPick = false;
  function saveProgress() {
    try { if (settings.autoSave && engine && engine.student && !engine.activeTournament) localStorage.setItem(SAVE_KEY, engine.exportSaveState()); } catch(e) {}
  }
  const MANUAL_SLOT_KEYS = ['academy_raiser_slot_1', 'academy_raiser_slot_2', 'academy_raiser_slot_3'];
  function readSlotSummary(key) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return null;
      const d = JSON.parse(raw);
      if (!d || (!d.student && !d.year)) return null;
      return d;
    } catch(e) { return null; }
  }
  function refreshTitleScreenInfo() {
    const infoEl = document.getElementById('titleSaveInfo');
    const loadBtn = document.getElementById('btnTitleLoad');
    const autoD = readSlotSummary(SAVE_KEY) || readSlotSummary('academy_raiser_save_v22');
    const manualCnt = MANUAL_SLOT_KEYS.filter(k => !!readSlotSummary(k)).length;
    if (autoD || manualCnt > 0) {
      const autoTxt = autoD && autoD.student
        ? `自動存檔：Y${autoD.year} M${autoD.month} W${autoD.week}「<b style="color:var(--gold);">${autoD.student.name}</b>」(${Number(autoD.gold).toLocaleString()} G)`
        : '尚無自動存檔';
      infoEl.innerHTML = `💾 ${autoTxt}｜手動存檔槽：<b>${manualCnt}/3</b>`;
      loadBtn.disabled = false;
    } else {
      infoEl.innerHTML = '📭 目前尚無存檔，請點擊「開始新遊戲」挑選你的第一位學生！';
      loadBtn.disabled = true;
    }
  }

  function boot() {
    engine = new RaisingEngine(B, Math.random);
    syncBgmSettings();
    initTabHandlers();
    refreshTitleScreenInfo();
    updateSceneBgm('title');
    const loader = document.getElementById('bootLoader');
    if (loader) {
      loader.classList.add('fade-out');
      setTimeout(() => loader.remove(), 320);
    }
    requestAnimationFrame(raisingLoop);
  }

  assetList.forEach(([rel, uri]) => {
    const im = new Image();
    im.onload = im.onerror = () => {
      loadedCount++;
      if (window.__updateBootProgress__) {
        window.__updateBootProgress__(25 + Math.round((loadedCount / assetList.length) * 75), `載入素材中 (${loadedCount}/${assetList.length})`);
      }
      if (loadedCount === assetList.length) boot();
    };
    im.src = uri;
    imgCache[rel] = im;
  });

  // Pixel-locked v25 DollRenderer wrapper (preserves hair colors, shadows, bed props & weapons!)
  function drawDollOnCtx(ctx, charObj, pose, expr, cx, cy, scale, facing, activeWeapon, isSleeping, animTime) {
    dollRenderer.draw(ctx, {
      x: cx,
      groundY: cy,
      scale: scale,
      facing: facing,
      outfit: charObj.outfit,
      hair: charObj.hair,
      hairColorIdx: charObj.hairColorIdx || 0,
      pose: pose,
      expr: expr,
      weaponTag: isSleeping ? null : activeWeapon,
      animTime: animTime || 0,
      showBed: !!isSleeping
    });
  }

  function resizeCanvasToDisplay(canvas) {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = rect.width > 0 ? Math.max(1, Math.round(rect.width * dpr)) : 300;
    const h = rect.height > 0 ? Math.max(1, Math.round(rect.height * dpr)) : 180;
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w; canvas.height = h;
    }
    return { w, h };
  }


  function spawnRaisingFloats(entries) {
    // entries: [{ text, color, big, delay }]
    entries.forEach((e, idx) => {
      raisingFloats.push({
        text: e.text,
        color: e.color || '#6ee7b7',
        big: !!e.big,
        delay: (e.delay !== undefined) ? e.delay : idx * 0.16,
        t: 1.65,
        maxT: 1.65,
        ox: (idx % 2 === 0 ? -1 : 1) * (idx === 0 ? 0 : 28 + (idx * 10)),
        oy: idx * -24
      });
    });
  }

  function raisingLoop(ts) {
    try {
    if (isTitleScreen) {
      const tc = document.getElementById('titleCanvas');
      if (tc) {
        const { w, h } = resizeCanvasToDisplay(tc);
        const ctx = tc.getContext('2d');
        ctx.clearRect(0, 0, w, h);
        const bg = getImg('backgrounds/bg_title_campus.jpg') || getImg('backgrounds/bg_dorm.jpg');
        if (bg && bg.complete && bg.naturalWidth > 0) ctx.drawImage(bg, 0, 0, w, h);
        drawDollOnCtx(ctx, { outfit: 'mage', hair: 'twintail_lace', hairColorIdx: 0 }, 'idle', 'happy', w * 0.5, h * 0.92, (h / 520) * 0.86, 1, 'staff', false, ts / 1000);
      }
      requestAnimationFrame(raisingLoop);
      return;
    }
    if (!battle && engine && engine.student) {
      const canvas = document.getElementById('raisingCanvas');
      if (canvas) {
        const { w, h } = resizeCanvasToDisplay(canvas);
        const ctx = canvas.getContext('2d');
        ctx.clearRect(0, 0, w, h);
        const isStudioActive = !!(drawerOpen && activeTab === 'codex' && codexSubTab === 'studio');
        const activeBgPath = isStudioActive ? studioState.bg : stageBg;
        const bg = getImg(activeBgPath);
        if (bg && bg.complete && bg.naturalWidth > 0) {
          // Aspect-ratio preserving cover draw so 16:9 anime art NEVER stretches!
          const ir = bg.width / Math.max(1, bg.height);
          const cr = w / Math.max(1, h);
          let dw = w, dh = h, dx = 0, dy = 0;
          if (cr > ir) { dh = w / ir; dy = (h - dh) * 0.55; }
          else { dw = h * ir; dx = (w - dw) * 0.5; }
          ctx.drawImage(bg, dx, dy, dw, dh);
        }

        const s = engine.student;
        const phase = engine.getGrowthPhaseInfo(s);
    const reqEl = document.getElementById('monthlyReqBadge');
    if (reqEl) {
      const rq = engine.monthlyRequest;
      if (rq) {
        reqEl.classList.remove('hidden');
        reqEl.classList.toggle('done', !!rq.done);
        reqEl.textContent = rq.done
          ? `✅ 本月心願已達成：${rq.title}`
          : `📌 本月心願：${rq.title} (${rq.progress || 0}/${rq.target})｜獎：${rq.rewardLabel}`;
        reqEl.title = reqEl.textContent;
      } else {
        reqEl.classList.add('hidden');
      }
    }
        // Subtle golden/burst aura!
        if (phase.isBurst || phase.isGolden) {
          const pulse = 0.22 + Math.sin(ts / 320) * 0.1;
          const grad = ctx.createRadialGradient(w * stageCharXRatio, h * 0.58, 10, w * stageCharXRatio, h * 0.58, h * 0.42);
          grad.addColorStop(0, phase.isBurst ? `rgba(249,115,22,${pulse + 0.14})` : `rgba(251,191,36,${pulse})`);
          grad.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = grad;
          ctx.fillRect(0, 0, w, h);
        }

        const dt = shirosaki.lastFrameTs ? clamp((ts - shirosaki.lastFrameTs) / 1000, 0, 0.05) : 0.016;
        shirosaki.lastFrameTs = ts;
        const sceneActive = isShirosakiSceneActive();
        if (sceneActive && !shirosaki.wasVisible) {
          onShirosakiEnter(engine.pendingMonthlyMeeting ? 'meal' : 'shop');
        } else if (!sceneActive && shirosaki.wasVisible && shirosaki.farewellTimer <= 0) {
          shirosaki.bubbleTimer = 0;
          shirosaki.lastBox = null;
          shirosaki.asleep = false;
          shirosaki.idleTimer = 0;
          shirosaki.expr = SHIROSAKI_APPEAR.defaultExpr || 'stun';
          shirosaki.pose = 'idle';
        }
        shirosaki.wasVisible = sceneActive;
        const shirosakiVisible = sceneActive || shirosaki.farewellTimer > 0;
        if (shirosakiVisible) {
          if (!sceneActive && shirosaki.farewellTimer > 0) {
            shirosaki.farewellTimer = Math.max(0, shirosaki.farewellTimer - dt);
          }
          if (shirosaki.hopTimer > 0) shirosaki.hopTimer = Math.max(0, shirosaki.hopTimer - dt);
          if (shirosaki.reactTimer > 0) {
            shirosaki.reactTimer = Math.max(0, shirosaki.reactTimer - dt);
            if (shirosaki.reactTimer === 0 && !shirosaki.asleep) {
              shirosaki.expr = SHIROSAKI_APPEAR.defaultExpr || 'stun';
              shirosaki.pose = 'idle';
            }
          }
          if (shirosaki.bubbleTimer > 0) shirosaki.bubbleTimer = Math.max(0, shirosaki.bubbleTimer - dt);
          if (sceneActive && !shirosaki.asleep) {
            shirosaki.idleTimer += dt;
            if (shirosaki.idleTimer >= 10.0) {
              shirosaki.asleep = true;
              shirosaki.expr = 'sleep';
              shirosaki.pose = 'idle';
              shirosaki.reactTimer = 0;
              const sleepLines = (SHIROSAKI_DATA.dialogues && SHIROSAKI_DATA.dialogues.sleep) || ['「呼…帳本寫不完了…💤」'];
              shirosaki.bubbleText = pickShirosakiLine(sleepLines);
              shirosaki.bubbleTimer = 5.0;
            }
          }
        } else {
          shirosaki.lastBox = null;
        }

        const bob = stageSleep ? 0 : Math.sin(ts / 450) * 3;
        const scale = (h / 520) * 0.88;
        const mId = engine.getMoodState(s.mood).id;
        const moodExpr = (mId === 'depressed') ? 'hurt' : ((mId === 'upbeat' || mId === 'hyped') ? 'happy' : 'normal');
        const expr = stageSleep ? 'sleep' : (vnExprOverride || (s.fatigue >= 65 ? 'hurt' : moodExpr));
        const activeWep = (stagePose === 'swing' || stagePose === 'raise') ? s.traitWeapon : null;
        const displayChar = Object.assign({}, s, {
          outfit: previewOutfit || s.outfit,
          hair: previewHair || s.hair,
          hairColorIdx: previewHairColor !== null ? previewHairColor : s.hairColorIdx
        });
        const isPortraitDrawer = !!(drawerOpen && window.innerWidth <= 760 && window.innerHeight > window.innerWidth);
        const cRect = canvas.getBoundingClientRect();
        const dprX = w / Math.max(1, cRect.width);
        const dprY = h / Math.max(1, cRect.height);
        let safeLeftCss = cRect.width * 0.05;
        let safeRightCss = cRect.width * 0.92;
        if (!isPortraitDrawer && shirosakiVisible) {
          const hudEl = document.getElementById('studentCard');
          const drwEl = document.getElementById('sideDrawer');
          if (hudEl && hudEl.offsetWidth > 0) {
            safeLeftCss = clamp(hudEl.getBoundingClientRect().right - cRect.left + 10, cRect.width * 0.04, cRect.width * 0.34);
          }
          if (drawerOpen && drwEl && drwEl.offsetWidth > 0) {
            safeRightCss = clamp(drwEl.getBoundingClientRect().left - cRect.left - 10, safeLeftCss + 190, cRect.width * 0.95);
          }
        }
        const safeSpanCss = Math.max(180, safeRightCss - safeLeftCss);
        const targetXRatio = isPortraitDrawer
          ? (shirosakiVisible ? 0.33 : 0.50)
          : (shirosakiVisible ? ((safeLeftCss + safeSpanCss * 0.30) / Math.max(1, cRect.width)) : (drawerOpen ? 0.36 : 0.54));
        stageCharXRatio += (targetXRatio - stageCharXRatio) * 0.14;
        const charGroundY = isPortraitDrawer ? (h * 0.425) : (h * 0.84);
        const dollSc = isPortraitDrawer
          ? Math.min((h * 0.27) / 370, (w / 390) * 0.49)
          : Math.min((h / 520) * 0.78, (w / 700) * 0.82);

        let shiroDrawX = 0, shiroDrawY = 0, shiroSc = dollSc * 0.88;
        if (shirosakiVisible) {
          shiroDrawX = isPortraitDrawer
            ? (w * 0.72)
            : (((safeLeftCss + safeSpanCss * 0.76) / Math.max(1, cRect.width)) * w);
          const hopOffset = shirosaki.hopTimer > 0 ? (-Math.sin((shirosaki.hopTimer / 0.34) * Math.PI) * 26 * (h / 520)) : 0;
          const shiroBob = shirosaki.asleep ? Math.sin(ts / 900) * 1.4 : Math.sin((ts + 600) / 480) * 2.4;
          shiroDrawY = (charGroundY - (isPortraitDrawer ? 3 : 6)) + shiroBob + hopOffset;
          const shiroDoll = {
            outfit: shirosaki.currentOutfit || SHIROSAKI_APPEAR.outfit,
            hair: SHIROSAKI_APPEAR.hair,
            hairColorIdx: SHIROSAKI_APPEAR.hairColorIdx
          };
          ctx.save();
          if (!sceneActive && shirosaki.farewellTimer < 0.4) {
            ctx.globalAlpha = clamp(shirosaki.farewellTimer / 0.4, 0, 1);
          }
          drawDollOnCtx(ctx, shiroDoll, shirosaki.pose, shirosaki.expr, shiroDrawX, shiroDrawY, shiroSc, -1, null, false, ts / 1000);
          ctx.restore();
          shirosaki.lastBox = {
            left: (shiroDrawX - 85 * shiroSc) / dprX,
            right: (shiroDrawX + 85 * shiroSc) / dprX,
            top: (shiroDrawY - 420 * shiroSc) / dprY,
            bottom: shiroDrawY / dprY
          };
        }

        const drawPose = isStudioActive ? (studioState.sleep ? 'ko' : studioState.pose) : (stageSleep ? 'ko' : stagePose);
        const drawExpr = isStudioActive ? (studioState.sleep ? 'sleep' : studioState.expr) : expr;
        const drawSleep = isStudioActive ? !!studioState.sleep : stageSleep;
        const drawWep = isStudioActive
          ? ((drawPose === 'punch' || drawPose === 'kick' || drawPose === 'ko') ? null : studioState.weapon)
          : activeWep;
        const drawX = w * stageCharXRatio;
        const drawY = charGroundY + (drawSleep ? 0 : bob);

        drawDollOnCtx(ctx, displayChar, drawPose, drawExpr, drawX, drawY, dollSc, 1, drawWep, drawSleep, ts / 1000);

        if (isStudioActive && studioState.vfx && studioState.vfxTimer > 0) {
          studioState.vfxTimer = Math.max(0, studioState.vfxTimer - 0.016);
          const vim = getImg('vfx/' + studioState.vfx + '.png');
          if (vim && vim.complete && vim.naturalWidth > 0) {
            const prog = 1 - (studioState.vfxTimer / 0.75);
            const alpha = prog < 0.2 ? prog / 0.2 : Math.max(0, 1 - (prog - 0.35) / 0.65);
            const sz = Math.min(w, h) * (isPortraitDrawer ? 0.48 : 0.54) * (0.85 + prog * 0.28);
            ctx.save();
            ctx.globalAlpha = clamp(alpha, 0, 1);
            ctx.drawImage(vim, drawX + sz * 0.22 - sz / 2, drawY - dollSc * 175 - sz / 2, sz, sz);
            ctx.restore();
          }
        }

        if (stageTimer > 0) {
          stageTimer -= 0.016;
          if (stageTimer <= 0) { stagePose = 'idle'; stageSleep = false; stageBg = 'backgrounds/bg_dorm.jpg'; }
        }
        // Use scene presence (shirosakiVisible) instead of bubbleTimer so the student's
        // bubble NEVER jumps/resizes mid-fade when Shirosaki's bubble expires!
        const compactBubbleMode = !!(shirosakiVisible || isPortraitDrawer);
        const topSafeY = Math.round((isPortraitDrawer ? 88 : 82) * dprY);
        let stuBubbleRect = null;
        // Draw Manga-Style Floating Speech Bubble consistently above character's head!
        if (stageBubbleTimer > 0 && stageBubbleText) {
          stageBubbleTimer = Math.max(0, stageBubbleTimer - 0.016);
          ctx.save();
          ctx.globalAlpha = stageBubbleTimer < 0.4 ? (stageBubbleTimer / 0.4) : 0.96;
          ctx.font = compactBubbleMode ? 'bold 13.5px "Noto Sans TC", sans-serif' : 'bold 14.5px "Noto Sans TC", sans-serif';
          const wrapLen = compactBubbleMode ? 15 : 21;
          const lineH = compactBubbleMode ? 19 : 21;
          const lines = [];
          let cur = '';
          for (const ch of stageBubbleText) {
            cur += ch;
            if (cur.length >= wrapLen) { lines.push(cur); cur = ''; }
          }
          if (cur) lines.push(cur);
          const maxW = Math.min(compactBubbleMode ? Math.min(250, w * 0.56) : 340, Math.max(130, ...lines.map(l => ctx.measureText(l).width)) + 24);
          const boxH = lines.length * lineH + 16;
          const minStuBx = isPortraitDrawer ? (maxW / 2 + 8) : (shirosakiVisible ? Math.max(maxW / 2 + 8, safeLeftCss * dprX + maxW / 2 + 6) : (maxW / 2 + 10));
          const maxStuBx = isPortraitDrawer ? (w - maxW / 2 - 8) : (shirosakiVisible ? Math.min(w - maxW / 2 - 8, safeRightCss * dprX - maxW / 2 - 6) : (w - maxW / 2 - 10));
          const bx = (minStuBx <= maxStuBx) ? clamp(drawX, minStuBx, maxStuBx) : clamp(w * stageCharXRatio, maxW / 2 + 10, w - maxW / 2 - 10);
          const headAnchorY = drawY - dollSc * 415 - boxH / 2;
          const minBy = topSafeY + boxH / 2;
          const maxBy = Math.max(minBy, drawY - dollSc * 330 - boxH / 2);
          const by = isPortraitDrawer
            ? clamp(headAnchorY, minBy, maxBy)
            : clamp(drawY - dollSc * 435, Math.max(86, topSafeY), h * 0.28);
          stuBubbleRect = { left: bx - maxW / 2, right: bx + maxW / 2, top: by - boxH / 2, bottom: by + boxH / 2 };
          ctx.fillStyle = '#ffffff';
          ctx.strokeStyle = '#0f172a';
          ctx.lineWidth = 2.5;
          ctx.beginPath(); ctx.roundRect(bx - maxW / 2, by - boxH / 2, maxW, boxH, 14); ctx.fill(); ctx.stroke();
          const stuTailX = clamp(drawX, bx - maxW / 2 + 18, bx + maxW / 2 - 18);
          ctx.beginPath();
          ctx.moveTo(stuTailX - 10, by + boxH / 2 - 1);
          ctx.lineTo(stuTailX, by + boxH / 2 + 13);
          ctx.lineTo(stuTailX + 10, by + boxH / 2 - 1);
          ctx.closePath(); ctx.fill(); ctx.stroke();
          ctx.fillStyle = '#0f172a'; ctx.textAlign = 'center';
          lines.forEach((ln, li) => {
            ctx.fillText(ln, bx, by - boxH / 2 + 20 + li * lineH);
          });
          ctx.restore();
        }

        // Draw Shirosaki's Speech Bubble right above her head!
        if (shirosakiVisible && shirosaki.bubbleTimer > 0 && shirosaki.bubbleText) {
          ctx.save();
          const fadeOut = (!sceneActive && shirosaki.farewellTimer < 0.4) ? (shirosaki.farewellTimer / 0.4) : 1.0;
          ctx.globalAlpha = Math.min(fadeOut, shirosaki.bubbleTimer < 0.4 ? (shirosaki.bubbleTimer / 0.4) : 0.96);
          ctx.font = 'bold 13.5px "Noto Sans TC", sans-serif';
          const sLines = [];
          let sCur = '';
          for (const ch of shirosaki.bubbleText) {
            sCur += ch;
            if (sCur.length >= (isPortraitDrawer ? 14 : 17)) { sLines.push(sCur); sCur = ''; }
          }
          if (sCur) sLines.push(sCur);
          const sMaxW = Math.min(isPortraitDrawer ? Math.min(240, w * 0.52) : 275, Math.max(130, ...sLines.map(l => ctx.measureText(l).width)) + 24);
          const sBoxH = sLines.length * 19 + 16;
          const minBx = isPortraitDrawer ? (sMaxW / 2 + 8) : Math.max(sMaxW / 2 + 8, safeLeftCss * dprX + sMaxW / 2 + 6);
          const maxBx = isPortraitDrawer ? (w - sMaxW / 2 - 8) : Math.min(w - sMaxW / 2 - 8, safeRightCss * dprX - sMaxW / 2 - 6);
          let sBx = (minBx <= maxBx) ? clamp(shiroDrawX, minBx, maxBx) : clamp(shiroDrawX, sMaxW / 2 + 8, w - sMaxW / 2 - 8);
          const sMinBy = topSafeY + sBoxH / 2;
          const sHeadAnchorY = shiroDrawY - shiroSc * 415 - sBoxH / 2;
          let sBy = isPortraitDrawer
            ? clamp(sHeadAnchorY, sMinBy, Math.max(sMinBy, shiroDrawY - shiroSc * 320 - sBoxH / 2))
            : clamp(shiroDrawY - shiroSc * 430, Math.max(88, topSafeY), h * 0.34);
          if (stuBubbleRect) {
            const overlapsX = (sBx - sMaxW / 2) < (stuBubbleRect.right + 8) && (sBx + sMaxW / 2) > (stuBubbleRect.left - 8);
            const overlapsY = (sBy - sBoxH / 2) < (stuBubbleRect.bottom + 10) && (sBy + sBoxH / 2) > (stuBubbleRect.top - 8);
            if (overlapsX && overlapsY) {
              // Nudge horizontally right first; only offset slightly vertically while staying above head/shoulders
              sBx = Math.min(maxBx, stuBubbleRect.right + sMaxW / 2 + 8);
              const stillOverlapsX = (sBx - sMaxW / 2) < (stuBubbleRect.right + 4);
              if (stillOverlapsX) {
                const maxSafeShiroY = isPortraitDrawer ? Math.max(sMinBy, shiroDrawY - shiroSc * 290) : (h * 0.38);
                sBy = Math.min(maxSafeShiroY, stuBubbleRect.bottom + sBoxH / 2 + 10);
              }
            }
          }
          ctx.fillStyle = '#fffbeb';
          ctx.strokeStyle = '#92400e';
          ctx.lineWidth = 2.4;
          ctx.beginPath(); ctx.roundRect(sBx - sMaxW / 2, sBy - sBoxH / 2, sMaxW, sBoxH, 13); ctx.fill(); ctx.stroke();
          const tailX = clamp(shiroDrawX, sBx - sMaxW / 2 + 18, sBx + sMaxW / 2 - 18);
          ctx.beginPath();
          ctx.moveTo(tailX - 9, sBy + sBoxH / 2 - 1);
          ctx.lineTo(tailX, sBy + sBoxH / 2 + 12);
          ctx.lineTo(tailX + 9, sBy + sBoxH / 2 - 1);
          ctx.closePath(); ctx.fill(); ctx.stroke();
          ctx.fillStyle = '#1e293b'; ctx.textAlign = 'center';
          sLines.forEach((ln, li) => {
            ctx.fillText(ln, sBx, sBy - sBoxH / 2 + 20 + li * 19);
          });
          ctx.restore();
        }

        // Draw floating Training / Rest / Expedition / Item pop-up numbers!
        raisingFloats = raisingFloats.filter(rf => {
          if (rf.delay > 0) { rf.delay -= 0.016; return true; }
          rf.t -= 0.016;
          if (rf.t <= 0) return false;
          const prog = 1 - (rf.t / rf.maxT);
          const popScale = prog < 0.14 ? (0.55 + (prog / 0.14) * 0.65) : (prog < 0.26 ? (1.20 - ((prog - 0.14) / 0.12) * 0.20) : 1.0);
          const fx = w * stageCharXRatio + rf.ox;
          const fy = h * 0.36 + rf.oy - prog * 68;
          ctx.save();
          ctx.globalAlpha = rf.t < 0.35 ? (rf.t / 0.35) : 1.0;
          ctx.translate(fx, fy);
          ctx.scale(popScale, popScale);
          ctx.font = `900 ${rf.big ? 28 : 22}px "Noto Sans TC", sans-serif`;
          ctx.textAlign = 'center';
          ctx.strokeStyle = '#020617';
          ctx.lineWidth = 5;
          ctx.strokeText(rf.text, 0, 0);
          ctx.fillStyle = rf.color;
          ctx.fillText(rf.text, 0, 0);
          ctx.restore();
          return true;
        });
      }
    }
    } catch (err) {
      console.error('raisingLoop render error:', err);
    }
    requestAnimationFrame(raisingLoop);
  }


  const DRAWER_TITLES = {
    train: '學園訓練場（14 項設施）',
    expedition: '海外交流修行（4 週）',
    tourney: '全年賽程＆宿敵情報',
    skills: '招式表＆隱藏偏好',
    shop: '商店街＆即時試穿',
    mentors: '畢業導師＆榮譽殿堂',
    codex: '圖鑑・成就・獎盃',
    meal: '月初例會・選擇本月伙食'
  };

  let mobileQuickStatsExpanded = false;
  window.uiToggleMobileQuickStats = () => {
    mobileQuickStatsExpanded = !mobileQuickStatsExpanded;
    renderMobileQuickStats();
  };

  function renderMobileQuickStats() {
    const mq = document.getElementById('mobileQuickStats');
    if (!mq) return;
    const s = engine && engine.student;
    if (!s || !drawerOpen || activeTab === 'codex') { mq.classList.add('hidden'); return; }
    mq.classList.remove('hidden');
    const blocked = isChoiceBlocked();
    const fc = getFatigueCue(s.fatigue);
    const fatCol = s.fatigue >= 70 ? 'var(--red)' : (s.fatigue >= 45 ? 'var(--gold)' : 'var(--green)');
    const statItems = mobileQuickStatsExpanded ? Object.keys(STAT_SHORT).map(k =>
      `<span class="mq-stat"><b style="color:${dayCol(STAT_COLORS[k])};">${STAT_SHORT[k]}</b> ${s.stats[k]}</span>`
    ).join('') : '';
    mq.innerHTML = `
      <div class="mq-top">
        <span><b style="color:${fatCol};">⚡疲勞 ${s.fatigue}%</b> · <b style="color:var(--pink);">親密 ${s.affinity}</b></span>
        <span style="display:flex;gap:4px;align-items:center;">
          <button class="mq-expand-btn" onclick="window.uiToggleMobileQuickStats()">${mobileQuickStatsExpanded ? '8圍 ▴' : '8圍 ▾'}</button>
          <button class="${fc.needRest ? 'btn-gold ' + fc.cls : 'btn-green'}" style="padding:3px 8px;font-size:11.5px;" ${blocked?'disabled':''} onclick="window.uiRest()">休息</button>
          <button style="padding:3px 8px;font-size:11.5px;border-color:var(--purple);" ${blocked?'disabled':''} onclick="window.uiOpenQuickItems()">道具</button>
        </span>
      </div>
      ${mobileQuickStatsExpanded ? `<div class="mq-stats">${statItems}</div>` : ''}
    `;
  }

  function renderDrawerMiniHud() {
    renderMobileQuickStats();
    const el = document.getElementById('drawerMiniHud');
    const btn = document.getElementById('btnToggleMiniHud');
    if (btn) btn.textContent = showDrawerMiniHud ? '隱藏狀態' : '顯示狀態';
    if (!el) return;
    const s = engine && engine.student;
    if (!drawerOpen || !showDrawerMiniHud || !s) {
      el.classList.add('hidden');
      return;
    }
    el.classList.remove('hidden');
    const mSt = engine.getMoodState(s.mood);
    const bLbl = engine.getBodyLabel(s.bodyType);
    const blocked = isChoiceBlocked();
    const fcMini = getFatigueCue(s.fatigue);
    const bars = Object.keys(STAT_LABELS).map(k => {
      const val = s.stats[k];
      const pct = Math.min(100, Math.round((val / 999) * 100));
      const rk = s.growthRanks[k];
      const rkCol = (rk==='S'||rk==='A') ? 'var(--gold)' : (rk==='B' ? 'var(--accent)' : 'var(--muted)');
      return `<div class="mini-bar-row"><span style="color:var(--muted);font-weight:700;">${STAT_LABELS[k]}</span><span style="color:${rkCol};font-weight:900;text-align:center;">${rk}</span><div class="bar-bg"><div class="bar-fill" style="width:${pct}%;background:${STAT_COLORS[k]};"></div></div><span style="text-align:right;font-weight:800;">${val}</span></div>`;
    }).join('');
    el.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;font-size:12.5px;font-weight:900;">
        <span>${s.name}</span>
        <span style="color:${fcMini.color};">⚡疲勞 ${s.fatigue}%</span>
      </div>
      <div class="bar-bg" style="height:6px;"><div class="bar-fill" style="width:${s.fatigue}%;background:${fcMini.bar};"></div></div>
      <div style="font-size:11px;color:var(--muted);display:flex;justify-content:space-between;">
        <span><b style="color:${dayCol(mSt.color)};">${mSt.label}</b></span>
        <span>體型:<b style="color:${dayCol(bLbl.color)};">${bLbl.short}</b></span>
      </div>
      <div style="display:flex;flex-direction:column;gap:3px;">${bars}</div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:4px;margin-top:2px;">
        <button class="${fcMini.needRest ? 'btn-gold ' + fcMini.cls : 'btn-green'}" style="padding:4px 5px;font-size:11px;" onclick="window.uiRest()" ${(s.lifespan<=0||blocked)?'disabled':''}>休息</button>
        <button class="btn-secondary" style="padding:4px 5px;font-size:11px;" onclick="window.uiOpenQuickItems()" ${(s.lifespan<=0||blocked)?'disabled':''}>道具(${engine.monthlyItemsLeft}/2)</button>
      </div>
    `;
  }
  
  let mobileHudOpen = false;
  window.uiToggleMobileHud = (forceState) => {
    mobileHudOpen = (typeof forceState === 'boolean') ? forceState : !mobileHudOpen;
    const el = document.getElementById('studentCard');
    const btn = document.getElementById('btnMobileHudToggle');
    if (el) el.classList.toggle('mobile-open', mobileHudOpen);
    if (btn) btn.textContent = mobileHudOpen ? '✕ 收合狀態' : '學生狀態';
  };

  window.uiToggleMiniHud = () => { showDrawerMiniHud = !showDrawerMiniHud; renderDrawerMiniHud(); };
  window.uiToggleCardDetails = () => { showCardDetails = !showCardDetails; renderStudentCard(); };
  window.uiCloseDockMore = () => {
    const m = document.getElementById('dockMoreMenu');
    if (m) m.classList.add('hidden');
  };
  window.uiToggleDockMore = () => {
    if (isChoiceBlocked()) return;
    const m = document.getElementById('dockMoreMenu');
    if (m) m.classList.toggle('hidden');
  };

  function syncDrawerDOM(titleOverride) {
    const dr = document.getElementById('sideDrawer');
    const vn = document.getElementById('vnFloatBox');
    if (dr) dr.classList.toggle('closed', !drawerOpen);
    if (vn) vn.classList.toggle('drawer-open', drawerOpen);
    const dt = document.getElementById('drawerTitle');
    if (dt) dt.textContent = titleOverride || DRAWER_TITLES[activeTab] || '選單';
    document.querySelectorAll('#commandDock .dock-btn[data-tab]').forEach(b => {
      b.classList.toggle('active', drawerOpen && b.dataset.tab === activeTab);
    });
    const moreBtn = document.getElementById('btnDockMore');
    if (moreBtn) moreBtn.classList.toggle('active', drawerOpen && ['skills', 'mentors', 'codex'].includes(activeTab));
    if (typeof window.uiCloseTopSysMenu === 'function') window.uiCloseTopSysMenu();
    renderDrawerMiniHud();
  }
  window.uiOpenDrawer = (tab) => {
    if (isChoiceBlocked()) return;
    window.uiCloseDockMore();
    if (drawerOpen && activeTab === tab && !engine.pendingMonthlyMeeting) {
      window.uiCloseDrawer();
      return;
    }
    activeTab = tab;
    if (tab !== 'shop') shirosaki.farewellTimer = 0;
    drawerOpen = true; if (typeof window.uiToggleMobileHud === 'function') window.uiToggleMobileHud(false);
    previewOutfit = null; previewHair = null; previewHairColor = null;
    if (stageTimer <= 0) {
      stageBg = ({
        train: 'backgrounds/bg_training.jpg',
        expedition: 'backgrounds/bg_expedition.jpg',
        tourney: 'backgrounds/bg_arena.jpg',
        skills: 'backgrounds/bg_dorm.jpg',
        shop: 'backgrounds/bg_shop_street.jpg',
        mentors: 'backgrounds/bg_ceremony.jpg',
        codex: 'backgrounds/bg_ceremony.jpg'
      })[activeTab] || 'backgrounds/bg_dorm.jpg';
    }
    const mealEl = document.getElementById('inlineMealBar');
    if (mealEl && !engine.pendingMonthlyMeeting) mealEl.classList.add('hidden');
    document.getElementById('hubContent').classList.remove('hidden');
    syncDrawerDOM();
    renderHub();
    updateSceneBgm();
    renderTryOnBanner();
    renderStageBadges();
  };
  window.uiCloseDrawer = () => {
    if (engine && engine.pendingMonthlyMeeting) return; // must pick monthly meal first!
    drawerOpen = false;
    shirosaki.farewellTimer = 0;
    previewOutfit = null; previewHair = null; previewHairColor = null;
    syncDrawerDOM();
    renderTryOnBanner();
    updateSceneBgm();
  };
  window.uiToggleKeepTrain = (v) => { keepTrainDrawerOpen = !!v; };
  window.uiToggleLog = () => {
    const lp = document.getElementById('logPopover');
    if (lp) lp.classList.toggle('hidden');
  };

  function initTabHandlers() {
    document.querySelectorAll('#hubTabs .tab-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        activeTab = btn.dataset.tab;
        previewOutfit = null; previewHair = null; previewHairColor = null;
        if (stageTimer <= 0) {
          stageBg = ({
            train: 'backgrounds/bg_training.jpg',
            expedition: 'backgrounds/bg_expedition.jpg',
            tourney: 'backgrounds/bg_arena.jpg',
            skills: 'backgrounds/bg_dorm.jpg',
            shop: 'backgrounds/bg_shop_street.jpg',
            mentors: 'backgrounds/bg_ceremony.jpg'
          })[activeTab] || 'backgrounds/bg_dorm.jpg';
        }
        document.querySelectorAll('#hubTabs .tab-btn').forEach(b => b.classList.toggle('active', b === btn));
        renderHub();
        renderTryOnBanner();
      });
    });
  }

  function renderAll() {
    if (engine && typeof engine.popNewlyUnlockedAchievements === 'function') {
      const unlocked = engine.popNewlyUnlockedAchievements();
      if (unlocked.length > 0) {
        spawnRaisingFloats(unlocked.map(a => ({ text: `🏅 成就解鎖：${a.icon} ${a.name}`, color: '#facc15' })));
      }
    }
    saveProgress();
    renderTopBar();
    renderStudentCard();
    renderDrawerMiniHud();
    if (engine.pending12WeekNotice) {
      vnSpeakerTxt = '⏳ 教練重要提醒';
      vnBodyTxt = engine.pending12WeekNotice;
      spawnRaisingFloats([{ text: '⏳ 黃金期剩約 12 週！', color: '#fbbf24', big: true }]);
      engine.pending12WeekNotice = null;
    } else if (!isTitleScreen && !battle && !engine.gameOver && engine.student && !engine.pendingMonthlyMeeting && !engine.pendingRandomEvent && !engine.pendingSkillChoices) {
      const s = engine.student;
      if (engine.year === 1 && engine.month === 1 && engine.week === 1 && markTipSeen('firstWeek')) {
        vnSpeakerTxt = '📘 新手小提示';
        vnBodyTxt = '點擊中央學生可每週閒聊／探聽偏好；下方「訓練／賽事」可安排行程；右上角 🔕 可隨時開啟背景音樂！';
      } else if (s.fatigue >= 55 && markTipSeen('firstHighFatigue')) {
        vnSpeakerTxt = `💡 教練提醒・${s.name}`;
        vnBodyTxt = '疲勞超過 60% 會明顯提高訓練失敗與受傷風險喔！點「訓練」抽屜內的「🛌 充分休息」即可恢復。';
      } else if (engine.week === 4 && markTipSeen('firstLeagueReady')) {
        vnSpeakerTxt = '🏆 月底聯賽提示';
        vnBodyTxt = '每月第 4 週已開放公式聯賽！可點下方「賽事」查看對手強度並決定是否參戰。';
      }
    }
    renderStageBadges();
    renderWeeklyLog();
    renderHub();
    // Disable dock buttons visually while a choice is pending
    const _blk = isChoiceBlocked();
    document.querySelectorAll('#commandDock .dock-btn').forEach(b => { b.disabled = _blk; });
    if (engine.gameOver) showGameOverModal();
    else if (engine.sEndingPending && !battle && !engine.activeTournament) showSEndingModal();
    else if (engine.pendingSkillChoices && !battle) showSkillPickerModal();
    else if (engine.pendingRandomEvent && !battle && !engine.activeTournament) showRandomEventModal();
    else if (engine.pendingMonthlyMeeting && !battle && !engine.activeTournament) showMonthlyMeetingModal();
  }

  window.uiCloseTopSysMenu = () => {
    const m = document.getElementById('topSysMenu');
    if (m) m.classList.add('hidden');
  };
  window.uiToggleTopSysMenu = () => {
    const m = document.getElementById('topSysMenu');
    if (!m) return;
    if (!m.classList.contains('hidden')) { m.classList.add('hidden'); return; }
    window.uiCloseDockMore();
    const extras = [
      `<span class="sys-stat-pill" style="color:var(--accent);">名聲 ${engine.fame}</span>`
    ];
    if (engine.inventory.expedition_pass > 0) extras.push(`<span class="sys-stat-pill" style="color:var(--purple);">半價券 ×${engine.inventory.expedition_pass}</span>`);
    if (engine.inventory.style_ticket > 0) extras.push(`<span class="sys-stat-pill" style="color:var(--pink);">造型券 ×${engine.inventory.style_ticket}</span>`);
    m.innerHTML = `
      <div class="sys-stats-row">${extras.join('')}</div>
      <div class="sys-audio-row">
        <button onclick="window.uiToggleSfx();window.uiToggleTopSysMenu();window.uiToggleTopSysMenu();">${settings.sfxEnabled?'🔊 音效：開':'🔇 音效：關'}</button>
        <button onclick="window.uiToggleBgm();window.uiToggleTopSysMenu();window.uiToggleTopSysMenu();">${settings.bgmEnabled?'🎵 音樂：開':'🔕 音樂：關'}</button>
      </div>
      <button style="border-color:var(--accent);" onclick="window.uiCloseTopSysMenu();window.uiOpenSaveSlots(false)">💾 存／讀檔</button>
      <button style="border-color:var(--gold);" onclick="window.uiCloseTopSysMenu();window.uiOpenGuide()">📘 規則手冊</button>
      <button onclick="window.uiCloseTopSysMenu();window.uiOpenSettings()">⚙️ 遊戲設定</button>
      <button onclick="window.uiCloseTopSysMenu();window.uiBackToTitle()">🏠 返回主畫面</button>
    `;
    m.classList.remove('hidden');
  };

  function renderTopBar() {
    const s = engine.student;
    const fc = s ? getFatigueCue(s.fatigue) : null;
    const chips = [
      `<span class="chip top-date-chip">第${engine.year}年 ${engine.month}月 W${engine.week}</span>`,
      `<span class="chip top-gold-chip" style="color:var(--gold);">${engine.gold.toLocaleString()} G</span>`,
      `<span class="chip top-desktop-only" style="color:var(--accent);">名聲 ${engine.fame}</span>`
    ];
    if (s && fc) {
      chips.push(`<span class="chip top-fatigue-chip ${fc.cls}" style="border-color:${fc.color};color:${fc.color};" title="疲勞 ${s.fatigue}%（${fc.label}）">⚡${s.fatigue}%${fc.needRest ? `·${fc.short}` : ''}</span>`);
    }
    if (engine.inventory.expedition_pass > 0) chips.push(`<span class="chip top-desktop-only" style="color:var(--purple);">半價券 ×${engine.inventory.expedition_pass}</span>`);
    if (engine.inventory.style_ticket > 0) chips.push(`<span class="chip top-desktop-only" style="color:var(--pink);">造型券 ×${engine.inventory.style_ticket}</span>`);
    chips.push(`<button class="top-icon-btn top-desktop-only" onclick="window.uiToggleSfx()" title="音效開關">${settings.sfxEnabled?'🔊':'🔇'}</button>`);
    chips.push(`<button class="top-icon-btn top-desktop-only" onclick="window.uiToggleBgm()" title="音樂開關">${settings.bgmEnabled?'🎵':'🔕'}</button>`);
    chips.push(`<button class="top-desktop-only" style="padding:4px 9px;font-size:12px;border-color:var(--accent);" onclick="window.uiOpenSaveSlots(false)">存／讀檔</button>`);
    chips.push(`<button class="top-desktop-only" style="padding:4px 9px;font-size:12px;border-color:var(--gold);" onclick="window.uiOpenGuide()">規則手冊</button>`);
    chips.push(`<button class="top-desktop-only" style="padding:4px 9px;font-size:12px;" onclick="window.uiOpenSettings()">設定</button>`);
    chips.push(`<button class="top-desktop-only" style="padding:4px 9px;font-size:12px;" onclick="window.uiBackToTitle()">主畫面</button>`);
    chips.push(`<button id="btnMobileSysMenu" class="top-mobile-only top-sys-btn" onclick="window.uiToggleTopSysMenu()">☰ 選單</button>`);
    document.getElementById('topChips').innerHTML = chips.join('');
  }

  function renderStageBadges() {
    const s = engine.student;
    if (!s) {
      document.getElementById('stageMoodBadge').textContent = '尚未招募學生';
      document.getElementById('stagePhaseBadge').textContent = '請前往招募';
      const trEl = document.getElementById('topRightStageBtns'); if (trEl) trEl.innerHTML = `<button class="btn-primary" onclick="window.uiOpenDrawer('mentors')">前往招募新生</button>`;
      return;
    }
    const mSt = engine.getMoodState(s.mood);
    const bLbl = engine.getBodyLabel(s.bodyType);
    const phase = engine.getGrowthPhaseInfo(s);
    const bgTitleMap = {
      'bg_dorm.jpg': '學園宿舍', 'bg_training.jpg': '學園訓練場', 'bg_expedition.jpg': '海外交流修行地',
      'bg_shop_street.jpg': '學園前商店街', 'bg_ceremony.jpg': '櫻花榮譽殿堂', 'bg_arena.jpg': '魔導競技場'
    };
    const bgFile = stageBg.split('/').pop();
    document.getElementById('stageTitle').textContent = stageSleep ? '宿舍棉被休養中' : (bgTitleMap[bgFile] || '學園宿舍');
    document.getElementById('vnSpeaker').textContent = vnSpeakerTxt;
    document.getElementById('vnText').textContent = vnBodyTxt;
    document.getElementById('stageSubtitle').textContent = `${s.name}（${s.personality}）`;
    document.getElementById('stageMoodBadge').innerHTML = `<span style="color:${dayCol(mSt.color)};font-weight:900;">${mSt.label}</span> · <span style="color:${dayCol(bLbl.color)};font-weight:800;">${bLbl.short}</span>`;
    const pbEl = document.getElementById('stagePhaseBadge'); pbEl.textContent = phase.label; pbEl.classList.toggle('phase-burst-glow', !!phase.isBurst);

    const ev = engine.getAvailableEventsThisWeek();
    const tBtn = document.getElementById('btnDockTourney');
    if (tBtn) tBtn.classList.toggle('pulse-gold', !!(ev.cup || ev.leagues.length > 0));
    let trHtml = '';
    if (ev.cup) {
      const cupWon = (engine.trophies && engine.trophies.cups && engine.trophies.cups[ev.cup.id]) || 0;
      trHtml += `<button class="btn-purple" onclick="window.uiOpenDrawer('tourney')">${cupWon===0 ? '未制霸：' : '本週限定：'}${ev.cup.name}</button>`;
    }
    else if (ev.leagues.length > 0) trHtml += `<button class="btn-gold" onclick="window.uiOpenDrawer('tourney')">第4週公式聯賽開打</button>`;
    if (s.lifespan <= 0) trHtml += `<button class="btn-danger" onclick="window.uiGraduate()">黃金期結束・辦理畢業</button>`;
    const trEl = document.getElementById('topRightStageBtns');
    if (trEl) trEl.innerHTML = trHtml;
  }

  function renderWeeklyLog() {
    document.getElementById('weeklyLogBox').innerHTML = engine.weeklyLog.map(l => `<div class="log-line">${l}</div>`).join('');
  }

  function renderStudentCard() {
    const el = document.getElementById('studentCard');
    const s = engine.student;
    if (!s) {
      el.innerHTML = `<div class="card-title" style="font-size:15px;">尚無在校學生</div><button class="btn-primary" onclick="window.uiOpenDrawer('mentors')">前往招募新生</button>`;
      return;
    }
    const mSt = engine.getMoodState(s.mood);
    const bLbl = engine.getBodyLabel(s.bodyType);
    const pObj = PERSONALITIES.find(p => p.key === s.personalityKey);
    const rankStr = ['E','D','C','B','A','S'][Math.min(5, s.leagueRankIdx)];
    const avg7 = Math.round(['patk','pdef','matk','mdef','hit','eva','int'].reduce((a,k)=>a+s.stats[k],0)/7);
    const moodBuffTxt = pObj && pObj.idealMoods.includes(mSt.id) ? '契合:訓+16%/戰UP' : (pObj && pObj.badMoods.includes(mSt.id) ? '不適:訓-14%' : '平穩');

    // Classic Horizontal 8-Stat Progress Bars!
    const statBars = Object.keys(STAT_LABELS).map(k => {
      const val = s.stats[k];
      const pct = Math.min(100, Math.round((val / 999) * 100));
      const rk = s.growthRanks[k];
      const rkCol = (rk==='S'||rk==='A') ? 'var(--gold)' : (rk==='B' ? 'var(--accent)' : 'var(--muted)');
      return `
        <div class="hud-bar-row">
          <span style="color:var(--muted);font-weight:700;">${STAT_LABELS[k]}</span>
          <span style="color:${rkCol};font-weight:900;text-align:center;">${rk}</span>
          <div class="bar-bg"><div class="bar-fill" style="width:${pct}%;background:${STAT_COLORS[k]};"></div></div>
          <span style="text-align:right;font-weight:800;color:var(--text);">${val}</span>
        </div>`;
    }).join('');

    // Discovered Ideal / Bad Mood States from training!
    const idealLabels = (s.discoveredIdealMoods || []).map(id => {
      const o = MOOD_STATES.find(x => x.id === id);
      return o ? `${o.icon}${o.label}` : id;
    });
    const badLabels = (s.discoveredBadMoods || []).map(id => {
      const o = MOOD_STATES.find(x => x.id === id);
      return o ? `${o.icon}${o.label}` : id;
    });

    const blocked = isChoiceBlocked();
    const fc = getFatigueCue(s.fatigue);
    const pi = engine.getStudentPassiveInfo(s);
    const mealObj = engine.meals.find(m => m.id === engine.currentMealId);

    el.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
        <div style="display:flex;align-items:baseline;gap:6px;min-width:0;">
          <span style="font-size:16px;font-weight:900;color:var(--text);white-space:nowrap;">${s.name}</span>
          <span style="font-size:11.5px;color:var(--muted);">${s.personality}</span>
        </div>
        <div style="display:flex;gap:4px;align-items:center;flex-shrink:0;">
          <span class="tag tag-blue">第${s.ageWeeks}週</span>
          <span class="tag tag-gold">${rankStr}級</span>
          ${(s.lineageGen||1)>1 ? `<span class="tag tag-gold">${s.lineageGen}代</span>` : ''}
        </div>
      </div>

      <!-- Prominent Fatigue Gauge + Direct Rest & Quick Items -->
      <div class="fatigue-hero-box ${fc.cls}">
        <div style="display:flex;justify-content:space-between;align-items:center;font-size:12px;">
          <span style="font-weight:800;color:${fc.color};">⚡ 疲勞 ${s.fatigue}% · ${fc.label}</span>
          <span style="font-size:11.5px;color:var(--pink);font-weight:700;">親密 ${s.affinity}</span>
        </div>
        <div class="bar-bg" style="height:9px;"><div class="bar-fill" style="width:${s.fatigue}%;background:${fc.bar};"></div></div>
        <div style="display:grid;grid-template-columns:1.15fr 0.85fr;gap:6px;margin-top:2px;">
          <button class="${fc.needRest ? 'btn-gold ' + fc.cls : 'btn-green'}" style="padding:5px 8px;font-size:12.5px;" onclick="window.uiRest()" ${(s.lifespan<=0||blocked)?'disabled':''}>${fc.needRest ? '建議棉被休息' : '棉被休息'}</button>
          <button style="padding:5px 8px;font-size:12px;border-color:var(--purple);" onclick="window.uiOpenQuickItems()" ${(s.lifespan<=0||blocked)?'disabled':''}>道具 (${engine.monthlyItemsLeft}/2)</button>
        </div>
      </div>

      <!-- Compact 1-Line Key Condition Strip -->
      <div style="display:flex;justify-content:space-between;align-items:center;font-size:11.5px;color:var(--muted);padding:0 2px;">
        <span>狀態 <b style="color:${dayCol(mSt.color)};">${mSt.label}</b> · 體型 <b style="color:${dayCol(bLbl.color)};">${bLbl.short}</b></span>
        <span>非HP均 <b style="color:var(--accent);">${avg7}</b></span>
      </div>
      ${s.warned12Weeks && s.lifespan > 0 ? `<div class="tag tag-red" style="text-align:center;padding:3px;">黃金期尾聲（建議安排收官大賽）</div>` : ''}
      ${s.dressRequest ? `<div style="font-size:11px;color:var(--pink);padding:0 2px;">換裝願望：想穿「<b>${s.dressRequest.name}</b>」</div>` : ''}

      <div style="display:flex;flex-direction:column;gap:3.5px;">${statBars}</div>

      <button class="card-detail-toggle" onclick="window.uiToggleCardDetails()">
        <span>${showCardDetails ? '▾ 收合詳細情報' : '▸ 天賦・成長・目標（展開）'}</span>
        ${pi ? `<span style="color:var(--gold);font-size:11px;max-width:130px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${pi.name}</span>` : ''}
      </button>

      ${showCardDetails ? `
        <div class="card-detail-body">
          <div style="display:flex;flex-wrap:wrap;gap:4px;">
            <span class="tag tag-blue">${s.archetype}</span>
            ${s.traitWeapon ? `<span class="tag tag-purple">${s.traitName}</span>` : ''}
            <span class="tag">伙食:${mealObj ? mealObj.name : '-'}</span>
          </div>
          ${pi ? `<div style="font-size:11px;color:#f5d08a;background:rgba(180,105,14,0.22);border:1px solid rgba(244,197,83,0.35);border-radius:6px;padding:4px 6px;"><b>${pi.name}</b>：${pi.desc}</div>` : ''}
          <div style="font-size:11.5px;color:var(--text);line-height:1.45;">
            <div>成長：<b>${s.growthA}</b>／隱藏B：${s.revealedGrowthB ? `<b style="color:var(--pink);">${s.growthB}</b>` : '<span style="color:var(--muted);">???</span>'}</div>
            <div>情緒加成：<span style="color:var(--gold);font-weight:700;">${moodBuffTxt}</span>｜體型：${bLbl.label}</div>
            ${idealLabels.length ? `<div style="color:var(--green);">已發現契合：<b>${idealLabels.join(' / ')}</b></div>` : ''}
            ${badLabels.length ? `<div style="color:var(--red);">已發現不適：<b>${badLabels.join(' / ')}</b></div>` : ''}
          </div>
          ${s.milestones ? `<div style="font-size:11px;border-top:1px solid var(--border);padding-top:4px;line-height:1.4;">
            <div style="font-weight:800;color:var(--gold);">畢業夢想目標</div>
            ${s.milestones.map(m => `<div style="color:${m.done?'var(--green)':'var(--text)'};">${m.done?'✅':'⬜'} ${m.label}</div>`).join('')}
          </div>` : ''}
        </div>
      ` : ''}
    `;
  }

  function renderHub() {
    const box = document.getElementById('hubContent');
    const s = engine.student;

    if (activeTab === 'train') {
      if (!s) { box.innerHTML = '<p style="color:var(--muted);">請先招募學生。</p>'; return; }
      const light = engine.facilities.filter(f => f.tier === 'light');
      const heavy = engine.facilities.filter(f => f.tier === 'heavy');
      const dis = (s.lifespan <= 0 || !engine.monthlyMealChosen);

      const renderCompactFac = (f) => {
        const lv = engine.facilityLevels[f.id] || 1;
        const tb = engine.getTrainingBonusInfo(f);
        const isLast = (lastTrainedFacId === f.id);
        const isPromised = (s.promisedGreatFacId === f.id);
        const aptStr = Object.keys(f.gains).map(k => {
          const rk = s.growthRanks[k] || 'C';
          const col = (rk==='S'||rk==='A') ? 'var(--gold)' : (rk==='B' ? 'var(--accent)' : 'var(--muted)');
          return `<span style="color:${col};">${STAT_SHORT[k]}:${rk}</span>`;
        }).join(' ');
        const pills = Object.entries(f.gains).map(([k,v]) => `<span class="tag tag-green">${STAT_LABELS[k]}+${v}</span>`).join(' ')
          + Object.entries(f.penalties || {}).map(([k,v])=>` <span class="tag tag-red">${STAT_LABELS[k]}${v}</span>`).join('');
        return `
          <button class="fac-pill-card ${f.tier==='heavy'?'heavy':''}" style="${isLast?'border-color:var(--gold);box-shadow:0 0 10px rgba(180,105,14,0.22);':''}" onclick="window.uiTrain('${f.id}')" ${dis?'disabled':''} title="${f.desc}">
            <div style="display:flex;justify-content:space-between;align-items:center;width:100%;font-weight:800;font-size:13px;gap:4px;">
              <span>${isPromised?'<span class="tag tag-gold">必大成功</span> ': (isLast?'<span style="color:var(--gold);">✦</span> ':'')}${f.name} <span class="tag tag-gold">Lv.${lv}</span></span>
              <span style="font-size:11px;font-weight:800;">${aptStr}</span>
            </div>
            <div style="display:flex;flex-wrap:wrap;gap:3px;">${pills}</div>
            <div style="font-size:11px;color:${tb.failPenalty>0?'var(--red)':'var(--muted)'};">疲+${f.fatigue}${tb.note ? '｜' + tb.note.slice(0,14) : ''}</div>
          </button>`;
      };

      const mealObjT = engine.meals.find(m => m.id === engine.currentMealId);
      box.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;">
          <span style="font-weight:800;color:var(--accent);font-size:12.5px;">基礎輕訓<span class="m-hide-desc">（右上為適性 Rank）</span> <span style="color:var(--muted);font-weight:600;font-size:11px;">· 保底${Math.round(engine.facilityUpgradePity*100)}%</span></span>
          <label style="font-size:11.5px;color:var(--gold);font-weight:700;display:flex;align-items:center;gap:4px;cursor:pointer;">
            <input type="checkbox" ${keepTrainDrawerOpen?'checked':''} onchange="window.uiToggleKeepTrain(this.checked)" /> 連續訓練<span class="m-hide-desc">（不自動收合）</span>
          </label>
        </div>
        <div class="fac-compact-grid">${light.map(renderCompactFac).join('')}</div>
        <div style="font-weight:800;color:var(--gold);font-size:12.5px;margin-top:2px;">強化重訓（高收益・高疲勞）</div>
        <div class="fac-heavy-grid">${heavy.map(renderCompactFac).join('')}</div>
      `;
    } else if (activeTab === 'expedition') {
      if (!s) { box.innerHTML = '<p style="color:var(--muted);">請先招募學生。</p>'; return; }
      const hasPass = (engine.inventory.expedition_pass || 0) > 0;
      box.innerHTML = `
        <div style="font-size:12.5px;color:var(--text);"><b>海外修行</b> <span style="color:var(--muted);font-size:11.5px;">4週 · 78%領悟專屬招</span><span class="m-hide-desc">（大漲雙圍並高機率領悟剋制迴避的高命中技與魔導技）</span> ${hasPass ? '<span class="tag tag-purple">半價券5折</span>' : ''}</div>
        <div class="fac-grid">
          ${engine.expeditions.map(ex => {
            const cost = engine.getExpeditionCost(ex);
            const gStr = Object.entries(ex.gains).map(([k,v])=>`${STAT_LABELS[k]}+${v}`).join(' ');
            const skNames = ex.learnableSkills.map(id => {
              const sk = engine.skillMap[id];
              const owned = s.skills.some(x => x.id === id);
              return `<span class="tag ${owned?'tag-green':'tag-purple'}">${sk.name}${owned?'(已會)':''}</span>`;
            }).join(' ');
            return `
              <div class="fac-card" style="border-color:rgba(110,60,184,0.38);">
                <div class="fac-head">
                  <span>${ex.name}</span>
                  <span class="tag tag-gold">${cost} G / 4週</span>
                </div>
                <div style="font-size:12px;color:var(--green);font-weight:700;">基礎增幅：${gStr}｜疲勞 +${ex.fatigue}</div>
                <div style="font-size:12px;">可領悟招式：${skNames}</div>
                <div class="m-hide-desc" style="font-size:11.5px;color:var(--muted);">${ex.desc}</div>
                <button class="btn-purple" style="margin-top:4px;" onclick="window.uiExpedition('${ex.id}')" ${(s.lifespan<=0||engine.gold<cost)?'disabled':''}>出發海外修行 (-${cost} G)</button>
              </div>`;
          }).join('')}
        </div>`;
    } else if (activeTab === 'tourney') {
      if (!s) { box.innerHTML = '<p style="color:var(--muted);">請先招募學生。</p>'; return; }
      const ev = engine.getAvailableEventsThisWeek();
      const fmtName = { round_robin_4: '4人循環賽 (3場)', elim_4: '4強淘汰賽 (2場)', elim_8: '8強盛大賽 (3場)' };

      const isMob = window.innerWidth <= 760;
      let html = `<details class="m-fold-box" ${isMob ? '' : 'open'}>
        <summary class="m-fold-summary"><span>📅 全年賽程表（${engine.month}月 W${engine.week}）</span><span class="m-fold-hint">展開 ▾</span></summary>
        <div class="m-hide-desc" style="font-size:12px;color:var(--muted);margin-top:4px;">每月第 4 週開打公式聯賽，全年共有 9 大主題特殊盃賽（指定月份第 2 週）。</div>
        <div class="cal-strip" style="margin-top:6px;">
          ${[1,2,3,4,5,6,7,8,9,10,11,12].map(m => {
            const c = engine.specialCups.find(x => x.month === m);
            const cWon = c ? ((engine.trophies && engine.trophies.cups && engine.trophies.cups[c.id]) || 0) : 0;
            return `<div class="cal-cell ${m===engine.month?'now':''}"><b>${m}月</b>${c ? (cWon > 0 ? ' <span style="color:var(--green);font-size:10px;">✓</span>' : ' <span style="color:var(--gold);font-size:10px;">NEW</span>') : ''}<br>${c ? `<span style="color:var(--purple);font-weight:700;">${c.name.slice(0,7)}</span><br><span style="color:var(--gold);font-size:10px;">${c.recRank||''}</span>` : '<span style="color:var(--muted);">公式聯賽</span>'}</div>`;
          }).join('')}
        </div>
      </details>`;

      if (ev.cup) {
        html += `
          <div class="fac-card" style="border-color:var(--purple);background:rgba(110,60,184,0.08);">
            <div class="fac-head">
              <span style="font-size:15px;color:var(--purple);font-weight:800;">${ev.cup.name} ${((engine.trophies&&engine.trophies.cups&&engine.trophies.cups[ev.cup.id])||0)>0 ? `<span class="tag tag-green">已奪冠 ×${engine.trophies.cups[ev.cup.id]}</span>` : '<span class="tag tag-gold">未奪冠</span>'}</span>
              <span><span class="tag tag-gold">${ev.cup.recRank || '建議C級'}</span> <span class="tag tag-purple">${fmtName[ev.cup.format]}</span></span>
            </div>
            <div style="font-size:13px;color:var(--gold);font-weight:700;">冠軍獎金 ${ev.cup.prize.toLocaleString()} G＋特獎：${ev.cup.rewardName}</div>
            <div class="m-hide-desc" style="font-size:12px;color:var(--muted);">${ev.cup.desc}</div>
            <button class="btn-purple" onclick="window.uiStartCup('${ev.cup.id}')">立即報名本週特殊盃賽</button>
          </div>`;
      }

      if (ev.leagues.length > 0) {
        html += `<div style="font-weight:700;color:var(--gold);">本週（第 4 週）可報名公式聯賽（支援格上挑戰 1 級）：</div><div class="fac-grid">`;
        ev.leagues.forEach(lg => {
          html += `
            <div class="fac-card" style="border-color:rgba(180,105,14,0.45);">
              <div class="fac-head">
                <span>${lg.name} ${((engine.trophies&&engine.trophies.leagues&&engine.trophies.leagues[lg.rank])||0)>0 ? `<span class="tag tag-green">已奪冠 ×${engine.trophies.leagues[lg.rank]}</span>` : '<span class="tag tag-gold">未奪冠</span>'}</span>
                <span class="tag tag-gold">${fmtName[lg.format]}</span>
              </div>
              <div style="font-size:12.5px;color:var(--gold);font-weight:700;">冠軍 ${lg.prize.toLocaleString()} G｜亞軍 ${lg.runnerUpPrize.toLocaleString()} G｜名聲 +${lg.fame}</div>
              <div class="m-hide-desc" style="font-size:12px;color:var(--muted);">${lg.desc}</div>
              <button class="btn-gold" onclick="window.uiStartLeague('${lg.id}')">報名參加</button>
            </div>`;
        });
        html += `</div>`;
      } else if (!ev.cup) {
        const nextCup = engine.specialCups.find(c => c.month > engine.month || (c.month === engine.month && c.week > engine.week)) || engine.specialCups[0];
        html += `<div class="fac-card"><div style="color:var(--muted);">本週沒有賽事（公式聯賽於每月第 4 週開放）。<br>下場特殊盃賽：<b>${nextCup.month} 月 第 ${nextCup.week} 週【${nextCup.name}】</b>（獎金 ${nextCup.prize.toLocaleString()} G＋${nextCup.rewardName}）。</div></div>`;
      }
      // Fixed Academy Rivals Intel Dossier!
      html += `<details class="m-fold-box" ${isMob ? '' : 'open'} style="margin-top:6px;"><summary class="m-fold-summary" style="color:var(--pink);"><span>⚔️ 宿敵情報冊</span><span class="m-fold-hint">展開 ▾</span></summary><div class="fac-grid" style="margin-top:6px;">`;
      engine.rivals.forEach(rv => {
        const rec = engine.scoutedRivals && engine.scoutedRivals[rv.id];
        if (!rec) {
          html += `<div class="fac-card" style="opacity:0.7;"><div class="fac-head"><span>${rv.rank}級宿敵・???</span><span class="tag tag-red">未交手</span></div><div style="font-size:12px;color:var(--muted);">在 ${rv.rank} 級聯賽或盃賽交手一次後解鎖完整情報與招式。</div></div>`;
        } else {
          html += `<div class="fac-card" style="border-color:rgba(244,114,182,0.5);">
            <div class="fac-head"><span><span style="color:var(--gold);">✦</span> ${rv.name} <span class="tag tag-gold">${rv.rank}級</span></span><span style="display:flex;gap:4px;align-items:center;">${rec.wins > 0 ? '<span class="tag tag-gold">🏆 已擊破</span>' : ''}<span class="tag tag-green">${rec.wins}勝 ${rec.losses}敗</span></span></div>
            <div style="font-size:11.5px;color:var(--muted);">${rv.title}｜性格:${rv.personality}｜${rv.quote}</div>
            <div class="mini-stat-grid">${Object.keys(STAT_LABELS).map(k=>`<div class="mini-stat"><div style="font-size:10px;color:var(--muted);">${STAT_LABELS[k]}</div><b>${rv.stats[k]}</b></div>`).join('')}</div>
            <div style="display:flex;flex-wrap:wrap;gap:4px;margin-top:2px;">${rv.skills.map(sk=>`<span class="tag tag-purple">${engine.skillMap[sk.id]?engine.skillMap[sk.id].name:sk.id}</span>`).join('')}</div>
          </div>`;
        }
      });
      html += `</div></details>`;
      box.innerHTML = html;
    } else if (activeTab === 'skills') {
      if (!s) { box.innerHTML = '<p style="color:var(--muted);">請先招募學生。</p>'; return; }
      engine._ensureStudentSkillsMeta(s);
      const wishes = engine.evaluateWishes();
      const eqSkills = s.skills.map((sk, idx) => ({ sk, idx })).filter(x => x.sk.equipped);
      const libSkills = s.skills.map((sk, idx) => ({ sk, idx })).filter(x => !x.sk.equipped);
      const focCount = eqSkills.filter(x => x.sk.focused).length;
      const coachLeft = (engine.monthlySkillCoachLeft !== undefined) ? engine.monthlySkillCoachLeft : 1;
      const renderSkillCard = ({ sk, idx }, isEq) => {
        const d = engine.skillMap[sk.id];
        const coachCost = engine.getSkillCoachCost(sk);
        const canCoach = isEq && (sk.lv || 1) < 10 && coachLeft > 0 && engine.gold >= coachCost;
        return `
          <div class="skill-card ${sk.locked?'locked':''}" style="${sk.focused?'border-color:var(--gold);background:rgba(244,197,83,0.12);':''}">
            <div class="fac-head">
              <span>${sk.focused?'<span style="color:var(--gold);">★</span> ':''}${d.name} <span class="tag tag-blue">Lv.${sk.lv}</span></span>
              <span style="display:flex;gap:4px;flex-wrap:wrap;">
                ${(isEq && (sk.lv || 1) < 10) ? `<button class="btn-gold" style="padding:2px 7px;font-size:11px;" onclick="window.uiCoachSkill(${idx})" ${canCoach?'':'disabled'} title="聘請私教直接讓此招熟練度 +1 Lv（每月限 1 次）">私教 (${coachCost.toLocaleString()}G)</button>` : ''}
                ${isEq ? `<button style="padding:2px 7px;font-size:11px;${sk.focused?'border-color:#b4690e;background:#d4891c;color:#fffdf5;':''}" onclick="window.uiToggleSkillFocus(${idx})" title="演武場與賽後升級 75% 優先提升星標招式">${sk.focused?'★ 重點中':'☆ 重點'}</button>` : ''}
                ${isEq ? `<button style="padding:2px 7px;font-size:11px;" onclick="window.uiTogglePreLock(${idx})">${sk.locked?'停用':'自動'}</button>` : ''}
                <button style="padding:2px 7px;font-size:11px;" onclick="window.uiToggleSkillEquip(${idx})">${isEq?'收進書庫':'編入出戰'}</button>
              </span>
            </div>
            <div style="font-size:12px;display:flex;flex-wrap:wrap;gap:5px;">
              <span class="tag ${d.dmgType==='mag'?'tag-purple':'tag-red'}">${d.dmgType==='mag'?'魔攻':'物攻'}</span>
              <span class="tag tag-blue">${RANGE_LABEL[d.range]}</span>
              <span class="tag tag-gold">傷${d.dmgRank} 命${d.hitRank}</span>
              ${d.critRank ? `<span class="tag tag-orange">暴${d.critRank}</span>` : ''}
              ${d.gutsDmgRank ? `<span class="tag tag-purple">氣傷${d.gutsDmgRank}</span>` : ''}
              ${d.status ? `<span class="tag tag-red">${formatSkillStatus(d.status)}</span>` : ''}
              <span class="tag">耗氣 ${d.gutsCost}</span>
            </div>
            <div class="m-hide-desc" style="font-size:11.5px;color:var(--muted);">${d.desc}</div>
          </div>`;
      };
      const isMobSk = window.innerWidth <= 760;
      box.innerHTML = `
        <div style="font-weight:700;color:var(--accent);font-size:12.5px;">出戰招式（${eqSkills.length}/9｜★重點 ${focCount}/2｜私教 <span style="color:var(--gold);">${coachLeft}/1</span>）</div>
        <div class="m-hide-desc" style="font-size:12px;color:var(--gold);">演武場與賽後升級<b>只會升出戰槽</b>的招式，點亮 <b>★ 重點修練</b>（最多 2 招）可集中升級；亦可每月聘請<b>招式特訓私教</b>直接指定 +1 Lv。</div>
        <div class="fac-grid">
          ${eqSkills.map(x => renderSkillCard(x, true)).join('')}
        </div>
        <details class="m-fold-box" ${isMobSk ? '' : 'open'} style="margin-top:4px;">
          <summary class="m-fold-summary" style="color:var(--muted);"><span>📚 招式書庫（${libSkills.length} 招）</span><span class="m-fold-hint">展開 ▾</span></summary>
          <div style="margin-top:6px;">
            ${libSkills.length === 0 ? '<div style="font-size:11.5px;color:var(--muted);">尚無收納招式。</div>' : `<div class="fac-grid">${libSkills.map(x => renderSkillCard(x, false)).join('')}</div>`}
          </div>
        </details>
        <details class="m-fold-box" ${isMobSk ? '' : 'open'} style="margin-top:4px;">
          <summary class="m-fold-summary" style="color:var(--pink);"><span>💖 偏好與共鳴（${wishes.metCount}/5｜Lv.${s.wishes.resonanceTier}）</span><span class="m-fold-hint">展開 ▾</span></summary>
          <div class="m-hide-desc" style="font-size:12px;color:var(--muted);margin-top:4px;">透過月初談話與日常互動揭露角色偏好；滿足 3 項觸發共鳴 Lv.1，滿足 4 項觸發 Lv.2！</div>
          <div class="fac-grid" style="margin-top:6px;">
            ${wishes.items.map(it => `
              <div class="fac-card" style="border-color:${it.met?'var(--green)':'var(--border)'};">
                <div style="font-weight:700;font-size:12px;">${it.met ? '✅' : '⬜'} ${it.revealed ? it.text : '<span style="color:var(--muted);">???（互動揭露）</span>'}</div>
              </div>`).join('')}
          </div>
        </details>
      `;
    } else if (activeTab === 'shop') {
      const hasTicket = (engine.inventory.style_ticket || 0) > 0;
      box.innerHTML = `
        <div style="font-weight:700;color:var(--green);font-size:12.5px;">道具商店 <span style="color:var(--muted);font-weight:600;font-size:11.5px;">· 本月可用 <b style="color:var(--gold);">${engine.monthlyItemsLeft}/2</b></span><span class="m-hide-desc">（不販售延長壽命道具）</span></div>
        <div class="fac-grid">
          ${engine.items.filter(it => !it.notForSale).map(it => {
            const cnt = engine.inventory[it.id] || 0;
            const cost = engine.getItemCost(it);
            return `
              <div class="fac-card">
                <div class="fac-head"><span>${it.name} <span class="tag tag-blue">持有 ${cnt}</span></span><span class="tag tag-gold">${cost} G${cost < it.cost ? ' (85折)' : ''}</span></div>
                <div style="font-size:11.5px;color:var(--muted);">${it.desc}</div>
                <div style="display:flex;gap:6px;margin-top:4px;">
                  <button onclick="window.uiBuyItem('${it.id}')" ${engine.gold < cost ? 'disabled' : ''}>購買</button>
                  ${it.type !== 'recruit_boost' ? `<button class="btn-green" onclick="window.uiUseItem('${it.id}')" ${(cnt<=0||!s||engine.monthlyItemsLeft<=0)?'disabled':''}>使用</button>` : ''}
                </div>
              </div>`;
          }).join('')}
        </div>
        <div style="font-weight:700;color:var(--pink);margin-top:4px;font-size:12.5px;">造型商店 <span style="color:var(--muted);font-weight:600;font-size:11px;">· 點擊免費試穿</span> ${hasTicket ? '<span class="tag tag-pink">禮券免費</span>' : ''}</div>
        <div class="m-hide-desc" style="font-size:12px;color:var(--pink);">點擊未購買的服裝／髮型會先在主舞台免費試穿預覽，滿意再按確認購買。</div>
        <div class="shop-style-wrap" style="display:flex;flex-wrap:wrap;gap:5px;">
          ${engine.styleOutfits.map(o => {
            const owned = s && s.ownedOutfits.includes(o.id);
            const eq = s && s.outfit === o.id;
            const trying = previewOutfit === o.id;
            const isWish = s && s.wishes && s.wishes.revealed.style && s.wishes.prefStyle.kind==='outfit' && s.wishes.prefStyle.id===o.id;
            const uncollected = !(engine.codex && engine.codex.outfits && engine.codex.outfits[o.id]);
            return `<button onclick="window.uiTryOrEquipStyle('outfit','${o.id}')" ${!s?'disabled':''} style="${trying?'border-color:#b8326a;background:#b8326a;color:#fff;':(eq?'border-color:var(--gold);background:rgba(180,105,14,0.18);font-weight:800;':'')}">${uncollected?'[NEW] ':''}${isWish?'♥ ':''}${o.name} ${eq?'(穿戴)':(owned?'(已購)':(trying?'試穿中':(hasTicket?'禮券免費':o.cost+'G')))}</button>`;
          }).join('')}
        </div>
        <div class="shop-style-wrap" style="display:flex;flex-wrap:wrap;gap:5px;">
          ${engine.styleHairs.map(h => {
            const owned = s && s.ownedHairs.includes(h.id);
            const eq = s && s.hair === h.id;
            const trying = previewHair === h.id;
            const isWish = s && s.wishes && s.wishes.revealed.style && s.wishes.prefStyle.kind==='hair' && s.wishes.prefStyle.id===h.id;
            const uncollected = !(engine.codex && engine.codex.hairs && engine.codex.hairs[h.id]);
            return `<button onclick="window.uiTryOrEquipStyle('hair','${h.id}')" ${!s?'disabled':''} style="${trying?'border-color:#b8326a;background:#b8326a;color:#fff;':(eq?'border-color:var(--gold);background:rgba(180,105,14,0.18);font-weight:800;':'')}">${uncollected?'[NEW] ':''}${isWish?'♥ ':''}${h.name} ${eq?'(穿戴)':(owned?'(已購)':(trying?'試穿中':(hasTicket?'禮券免費':h.cost+'G')))}</button>`;
          }).join('')}
        </div>
        <div style="font-weight:700;color:var(--purple);margin-top:4px;font-size:12.5px;">染髮沙龍<span class="m-hide-desc">（8 色自由染髮・免費試色預覽・已解鎖可隨時切換）</span></div>
        <div class="shop-style-wrap" style="display:flex;flex-wrap:wrap;gap:5px;">
          ${(window.HAIR_COLOR_CATALOG || []).map(hc => {
            const ownedCols = (s && Array.isArray(s.ownedHairColors)) ? s.ownedHairColors : (s ? [s.hairColorIdx || 0] : []);
            const owned = ownedCols.includes(hc.idx);
            const eq = s && (s.hairColorIdx || 0) === hc.idx;
            const trying = previewHairColor === hc.idx;
            const uncollected = !(engine.codex && engine.codex.hairColors && engine.codex.hairColors[String(hc.idx)]);
            return `<button onclick="window.uiTryOrEquipHairColor(${hc.idx})" ${!s?'disabled':''} style="display:inline-flex;align-items:center;gap:5px;${trying?'border-color:#b8326a;background:#b8326a;color:#fff;':(eq?'border-color:var(--gold);background:rgba(180,105,14,0.18);font-weight:800;':'')}"><span style="width:11px;height:11px;border-radius:50%;background:${hc.hex};border:1px solid rgba(255,255,255,0.45);display:inline-block;"></span>${uncollected?'[NEW] ':''}${hc.name} ${eq?'(目前)':(owned?'(已購)':(trying?'試色中':(hasTicket?'禮券免費':hc.cost+'G')))}</button>`;
          }).join('')}
        </div>
      `;
    } else if (activeTab === 'mentors') {
      const pricing = engine.getRecruitPricing();
      const canGrad = s ? engine.canGraduateAsMentor(s) : false;
      box.innerHTML = `
        <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:space-between;">
          <div style="font-weight:700;color:var(--gold);">招生招募＆導師畢業繼承</div>
          ${s ? (canGrad
            ? `<button class="btn-danger" onclick="window.uiGraduate()">讓「${s.name}」正式畢業登錄導師</button>`
            : `<button style="border-color:var(--border);color:var(--muted);" onclick="window.uiWithdrawStudent()" title="須在校滿 48 週（1 年）、黃金期結束，或通關 D 級聯賽才可登錄導師">提前退學重招（在校 ${s.ageWeeks||0}/48 週・未登錄導師）</button>`
          ) : ''}
        </div>
        ${(s && !canGrad) ? `<div style="font-size:11.5px;color:var(--muted);background:var(--panel2);border:1px solid var(--border);border-radius:8px;padding:6px 9px;">須<b>在校滿 48 週（1 年）</b>、<b>黃金期結束</b>，或<b>通關 D 級以上聯賽</b>才可正式畢業並登錄為導師（防止 0 週刷血脈）。提前退學則可直接重招，但不登錄導師。</div>` : ''}
        <div class="fac-grid">
          ${['free','silver','gold'].map(tier => {
            const p = pricing[tier];
            const ok = !s && engine.gold >= p.cost && engine.fame >= p.minFame;
            return `
              <div class="fac-card">
                <div class="fac-head"><span>${tier==='free'?'免費入學':(tier==='silver'?'白銀招募':'黃金名門')}</span><span class="tag tag-gold">${p.cost.toLocaleString()} G</span></div>
                <div style="font-size:12px;color:var(--muted);">${p.label}</div>
                <button class="btn-primary" onclick="window.uiOpenRecruit('${tier}')" ${ok?'':'disabled'}>${s ? '須先讓現任學生畢業/退學' : (engine.fame < p.minFame ? `需名聲 ${p.minFame}` : '開始三選一招募')}</button>
              </div>`;
          }).join('')}
        </div>

        <div style="font-weight:700;color:var(--accent);margin-top:4px;">畢業生導師名冊＆榮譽進修（每位預設免費指導 3 屆・可進修續約與擴充傳承格）</div>
        ${engine.mentors.length === 0 ? '<div style="color:var(--muted);font-size:13px;">尚無畢業導師。培養學生達畢業門檻後即可在此檢視完整 8 圍能力與招式，並於招募新生時免費繼承！</div>' : ''}
        <div style="display:flex;flex-direction:column;gap:8px;">
          ${engine.mentors.map((m, mi) => {
            const renewCost = engine.getMentorRenewCost(m);
            const slotCost = engine.getMentorSlotExpandCost(m);
            const skillLimit = engine.getMentorInheritSkillLimit(m);
            return `
            <div class="fac-card mentor-row" style="border-color:rgba(56,189,248,0.45);">
              <div class="mentor-thumb"><canvas id="mentorThumb_${mi}" width="84" height="104"></canvas></div>
              <div style="display:flex;flex-direction:column;gap:4px;">
              <div class="fac-head">
                <span>${m.name} <span class="tag tag-gold">${m.leagueRank}級畢業</span> <span class="tag tag-purple">${m.traitName}</span></span>
                <span><span class="tag tag-green">剩餘 ${m.usesLeft} 次</span> <span class="tag tag-blue">傳承 ${skillLimit} 招</span> ${s ? `<button style="padding:2px 8px;font-size:11.5px;margin-left:4px;border-color:#fbbf24;" onclick="window.uiSparMentor('${m.id}')">友誼切磋</button>` : ''}</span>
              </div>
              <div style="font-size:12px;color:var(--muted);">第 ${m.lineageGen||1} 代｜性格：${m.personality}｜成長：${m.growthA}${m.resonanceTier>=2?'｜✦ 完全體共鳴 (+20%繼承率)':''}</div>
              <div class="mini-stat-grid">
                ${Object.keys(STAT_LABELS).map(k=>`<div class="mini-stat"><div style="color:var(--muted);font-size:11px;">${STAT_LABELS[k]}</div><b>${m.stats[k]}</b></div>`).join('')}
              </div>
              <div style="display:flex;flex-wrap:wrap;gap:5px;margin-top:2px;">
                ${m.skills.map(sk => {
                  const d = engine.skillMap[sk.id];
                  return `<span class="tag tag-blue">${d?d.name:sk.id} Lv.${sk.lv}</span>`;
                }).join('')}
              </div>
              <div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:4px;padding-top:4px;border-top:1px dashed rgba(148,163,184,0.22);align-items:center;">
                ${renewCost !== null
                  ? `<button class="btn-gold" style="padding:3px 9px;font-size:11.5px;" onclick="window.uiRenewMentor('${m.id}')" ${engine.gold < renewCost ? 'disabled' : ''}>續約指導 +1次 (${renewCost.toLocaleString()} G｜${m.renewCount||0}/2)</button>`
                  : `<span class="tag tag-green">✅ 續約已滿 (2/2)</span>`}
                ${slotCost !== null
                  ? `<button class="btn-purple" style="padding:3px 9px;font-size:11.5px;" onclick="window.uiExpandMentorSlot('${m.id}')" ${engine.gold < slotCost ? 'disabled' : ''}>擴充傳承格 +1招 (${slotCost.toLocaleString()} G)</button>`
                  : `<span class="tag tag-purple">✅ 傳承格已擴容 (+1)</span>`}
              </div>
              </div>
            </div>`;
          }).join('')}
        </div>
        <div style="font-size:12px;color:var(--muted);margin-top:4px;">聯賽獎盃櫃、傳說殿堂、學園成就與圖鑑已整合至底部 <b>「圖鑑」</b> 頁面。</div>
      `;
      requestAnimationFrame(() => {
        engine.mentors.forEach((m, mi) => {
          const cv = document.getElementById('mentorThumb_' + mi);
          if (!cv) return;
          const ctx = cv.getContext('2d');
          ctx.clearRect(0, 0, cv.width, cv.height);
          drawDollOnCtx(ctx, m, 'idle', 'happy', 42, 96, 0.19, 1, m.traitWeapon, false, 0);
        });
      });
    } else if (activeTab === 'codex') {
      engine._ensureCodexAndAchievements();
      const tr = engine.trophies || { leagues: {}, cups: {}, sClears: 0, legends: [] };
      const cx = engine.codex || { weapons: {}, skills: {}, outfits: {}, hairs: {}, hairColors: {} };
      const achDefs = window.ACHIEVEMENT_DEFS || [];
      const unlockedAch = achDefs.filter(a => engine.achievements && engine.achievements[a.id]).length;
      const totalSkills = engine.skills.length;
      const seenSkills = Object.keys(cx.skills || {}).length;
      const wepDefs = window.WEAPON_TRAITS || [];
      const seenWeps = Object.keys(cx.weapons || {}).length;

      let subHtml = '';
      if (codexSubTab === 'trophies') {
        subHtml = `
          <div style="font-weight:700;color:var(--gold);">聯賽獎盃櫃（S 級稱霸：${tr.sClears || 0} 次）</div>
          <div style="display:flex;flex-wrap:wrap;gap:6px;">
            ${['E','D','C','B','A','S'].map(rk => {
              const cnt = (tr.leagues && tr.leagues[rk]) || 0;
              return `<span class="tag ${cnt>0?'tag-gold':'tag-blue'}" style="${cnt===0?'opacity:0.42;':''}padding:4px 8px;font-size:12px;">${rk}級聯賽 ×${cnt}</span>`;
            }).join('')}
          </div>
          <div style="font-weight:700;color:var(--purple);margin-top:6px;">季節特別盃獎盃（已奪冠 ${Object.values(tr.cups||{}).filter(v=>v>0).length}/${engine.specialCups.length} 種）</div>
          <div style="display:flex;flex-wrap:wrap;gap:6px;">
            ${engine.specialCups.map(cp => {
              const cnt = (tr.cups && tr.cups[cp.id]) || 0;
              return `<span class="tag ${cnt>0?'tag-purple':'tag-blue'}" style="${cnt===0?'opacity:0.42;':''}padding:4px 8px;font-size:12px;">${cp.name} ×${cnt}</span>`;
            }).join('')}
          </div>
          <div style="font-weight:700;color:var(--accent);margin-top:8px;">✦ S 級傳說霸主殿堂</div>
          ${(tr.legends && tr.legends.length) ? `
            <div class="fac-grid">
              ${tr.legends.map(lg => `<div class="fac-card" style="border-color:var(--gold);"><div class="fac-head"><span>✦ ${lg.name}</span><span class="tag tag-gold">Y${lg.year} M${lg.month}</span></div><div style="font-size:11.5px;color:var(--muted);">${lg.traitName}<br>HP ${lg.stats.hp}｜物攻 ${lg.stats.patk}｜魔攻 ${lg.stats.matk}｜命中 ${lg.stats.hit}</div></div>`).join('')}
            </div>` : '<div style="font-size:12.5px;color:var(--muted);">尚未誕生 S 級聯賽霸主。稱霸 S 級聯賽後將永久銘刻於此！</div>'}
          ${s ? `<div class="fac-card" style="margin-top:6px;border-color:var(--border);"><div style="font-weight:700;font-size:12.5px;color:var(--accent);">本屆「${s.name}」累計紀錄</div><div style="font-size:12px;color:var(--muted);">訓練 <b>${s.trainCount||0}</b> 次｜棉被休養 <b>${s.restCount||0}</b> 次｜海外修行 <b>${s.expeditionCount||0}</b> 次｜正式出賽 <b>${s.battleCount||0}</b> 場（${s.battleWins||0}勝 ${s.battleLosses||0}敗）</div></div>` : ''}
        `;
      } else if (codexSubTab === 'achievements') {
        subHtml = `
          <div style="font-size:12.5px;color:var(--muted);">已達成 <b style="color:var(--gold);">${unlockedAch} / ${achDefs.length}</b> 項學園成就（達成自動發放一次性資金／名聲獎勵）</div>
          <div class="fac-grid">
            ${achDefs.map(a => {
              const rec = engine.achievements && engine.achievements[a.id];
              const rw = [a.rewardGold ? `+${a.rewardGold}G` : '', a.rewardFame ? `名聲+${a.rewardFame}` : ''].filter(Boolean).join(' ');
              return `
                <div class="fac-card" style="border-color:${rec ? 'var(--gold)' : 'var(--border)'};opacity:${rec ? '1' : '0.72'};">
                  <div class="fac-head">
                    <span>${a.name}</span>
                    <span class="tag ${rec ? 'tag-gold' : 'tag-blue'}">${rec ? `✅ Y${rec.year}M${rec.month}` : '未達成'}</span>
                  </div>
                  <div style="font-size:11.5px;color:var(--muted);">${a.desc}</div>
                  <div style="font-size:11px;color:${rec ? 'var(--green)' : 'var(--gold)'};font-weight:700;">獎勵：${rw}</div>
                </div>`;
            }).join('')}
          </div>
        `;
      } else {
        const rangeLabels = { close: '近距招式', mid: '中距招式', far: '遠距招式' };
        subHtml = `
          <div style="font-weight:700;color:var(--gold);">武器特質圖鑑（${seenWeps} / ${wepDefs.length}）</div>
          <div class="fac-grid">
            ${wepDefs.map(wt => {
              const seen = !!(cx.weapons && cx.weapons[wt.weapon]);
              return `
                <div class="fac-card" style="border-color:${seen ? 'var(--gold)' : 'var(--border)'};opacity:${seen ? '1' : '0.55'};">
                  <div class="fac-head"><span>${seen ? wt.trait : '？？？'}</span><span class="tag ${seen ? 'tag-purple' : 'tag-blue'}">${seen ? wt.rarity : '未發現'}</span></div>
                  <div style="font-size:11.5px;color:var(--muted);">${seen ? `${wt.passiveDesc || ''}` : '培育擁有此武器特質的學生即可收錄'}</div>
                </div>`;
            }).join('')}
          </div>
          <div style="font-weight:700;color:var(--pink);margin-top:6px;">造型＆染髮收集度</div>
          <div style="display:flex;flex-wrap:wrap;gap:6px;font-size:12px;">
            <span class="tag tag-pink">服裝 ${Object.keys(cx.outfits||{}).length}/${engine.styleOutfits.length}</span>
            <span class="tag tag-purple">髮型 ${Object.keys(cx.hairs||{}).length}/${engine.styleHairs.length}</span>
            <span class="tag tag-blue">髮色 ${Object.keys(cx.hairColors||{}).length}/${(window.HAIR_COLOR_CATALOG||[]).length}</span>
          </div>
          <div style="font-weight:700;color:var(--accent);margin-top:6px;">招式圖鑑（${seenSkills} / ${totalSkills}）</div>
          ${['close','mid','far'].map(rg => {
            const list = engine.skills.filter(sk => sk.range === rg);
            return `
              <div style="font-size:12px;font-weight:700;color:var(--accent);margin-top:4px;">▸ ${rangeLabels[rg]}</div>
              <div style="display:flex;flex-wrap:wrap;gap:5px;">
                ${list.map(sk => {
                  const maxLv = cx.skills && cx.skills[sk.id];
                  if (!maxLv) return `<span class="tag tag-blue" style="opacity:0.38;">???</span>`;
                  return `<span class="tag tag-green" title="傷害${sk.dmgRank} / 命中${sk.hitRank} / 耗氣${sk.guts}">${sk.name} <small>(傷${sk.dmgRank}/命${sk.hitRank}・MaxLv.${maxLv})</small></span>`;
                }).join('')}
              </div>`;
          }).join('')}
        `;
            }
      if (codexSubTab === 'endings') {
        const endDefs = window.ENDING_DEFS || [];
        const unlockedMap = (cx && cx.endings) || {};
        const unlockedCount = endDefs.filter(e => unlockedMap[e.id]).length;
        subHtml = `
          <div style="font-weight:700;color:var(--gold);">多結局收集圖鑑（${unlockedCount} / ${endDefs.length}）</div>
          <div style="font-size:12.5px;color:var(--muted);">隨著每屆學生的培養路線、戰績與畢業成就，解鎖不同結局並永久記錄於殿堂。</div>
          <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:8px;margin-top:6px;">
            ${endDefs.map(ed => {
              const rec = unlockedMap[ed.id];
              const tierTag = ed.tier === 'TRUE' ? 'tag-gold' : (ed.tier === 'RARE' ? 'tag-purple' : (ed.tier === 'BAD' ? 'tag-red' : 'tag-blue'));
              return `<div class="fac-card" style="${rec ? 'border-color:var(--gold);' : 'opacity:0.65;'}">
                <div class="fac-head">
                  <span style="font-weight:800;">${rec ? ed.title : '？？？'}</span>
                  <span class="tag ${tierTag}">${ed.tier}</span>
                </div>
                <div style="font-size:12.5px;color:${rec ? 'var(--text)' : 'var(--muted)'};">${rec ? ed.desc : `解鎖線索：${ed.hint}`}</div>
                ${rec ? `<div style="font-size:11.5px;color:var(--accent);margin-top:4px;">達成紀錄：${rec.lastStudent}（首達 Y${rec.firstYear}M${rec.firstMonth}・共 ${rec.count} 次）</div>` : ''}
              </div>`;
            }).join('')}
          </div>
        `;
      }



      if (codexSubTab === 'studio') {
        const curStudent = engine.student;
        const unlockedWeps = new Set(Object.keys((cx && cx.weapons) || {}));
        if (curStudent && curStudent.traitWeapon) unlockedWeps.add(curStudent.traitWeapon);
        const unlockedSkillIds = new Set(Object.keys((cx && cx.skills) || {}));
        if (curStudent && curStudent.skills) curStudent.skills.forEach(x => unlockedSkillIds.add(x.id));
        const unlockedSkills = engine.skills.filter(sk => unlockedSkillIds.has(sk.id));

        const poses = [
          ['idle','待機'],['move','移動'],['swing','揮砍'],['raise','詠唱'],
          ['punch','出拳'],['kick','踢擊'],['hurt','受擊'],['ko','倒地']
        ];
        const exprs = [
          ['normal','普通'],['fierce','認真'],['happy','開心'],
          ['hurt','受傷'],['stun','暈眩'],['sleep','睡顏']
        ];
        const bgs = [
          ['backgrounds/bg_arena.jpg','競技場'], ['backgrounds/bg_dorm.jpg','宿舍'],
          ['backgrounds/bg_training.jpg','訓練場'], ['backgrounds/bg_shop_street.jpg','商店街'],
          ['backgrounds/bg_expedition.jpg','海外'], ['backgrounds/bg_ceremony.jpg','殿堂']
        ];
        const wepLabels = { sword:'劍', staff:'法杖', bat:'球棒', baguette:'法棍', pipe:'水管', axe:'戰斧', guandao:'關刀', scythe:'鐮刀' };

        subHtml = `
          <div style="font-weight:700;color:var(--accent);">角色動作・表情・已解鎖武器與招式特效鑑賞室</div>
          <div style="font-size:12px;color:var(--accent);">直接於上方大舞台即時演出（不裁切頭頂）${studioState.vfxName ? ` <span class="tag tag-gold">${studioState.vfxName}</span>` : ''}</div>
          <div style="display:flex;flex-direction:column;gap:6px;font-size:12px;">
            <div>
              <span style="color:var(--muted);font-weight:700;">動作：</span>
              <div style="display:flex;flex-wrap:wrap;gap:4px;margin-top:3px;">
                ${poses.map(([k,lbl]) => `<button class="${(!studioState.sleep && studioState.pose===k)?'btn-primary':''}" style="padding:3px 7px;font-size:11.5px;" onclick="window.uiStudioSet('pose','${k}')">${lbl}</button>`).join('')}
                <button class="${studioState.sleep?'btn-purple':''}" style="padding:3px 7px;font-size:11.5px;" onclick="window.uiStudioSet('sleep',true)">蓋棉被</button>
              </div>
            </div>
            <div>
              <span style="color:var(--muted);font-weight:700;">表情：</span>
              <div style="display:flex;flex-wrap:wrap;gap:4px;margin-top:3px;">
                ${exprs.map(([k,lbl]) => `<button class="${(!studioState.sleep && studioState.expr===k)?'btn-primary':''}" style="padding:3px 7px;font-size:11.5px;" onclick="window.uiStudioSet('expr','${k}')">${lbl}</button>`).join('')}
              </div>
            </div>
            <div>
              <span style="color:var(--muted);font-weight:700;">背景：</span>
              <div style="display:flex;flex-wrap:wrap;gap:4px;margin-top:3px;">
                ${bgs.map(([k,lbl]) => `<button class="${studioState.bg===k?'btn-primary':''}" style="padding:3px 7px;font-size:11.5px;" onclick="window.uiStudioSet('bg','${k}')">${lbl}</button>`).join('')}
              </div>
            </div>
            <div>
              <span style="color:var(--muted);font-weight:700;">已收集武器（${unlockedWeps.size}/8）：</span>
              <div style="display:flex;flex-wrap:wrap;gap:4px;margin-top:3px;">
                <button class="${studioState.weapon===null?'btn-gold':''}" style="padding:3px 7px;font-size:11.5px;" onclick="window.uiStudioSet('weapon',null)">空手</button>
                ${Object.entries(wepLabels).map(([wk, lbl]) => {
                  const ok = unlockedWeps.has(wk);
                  return `<button class="${studioState.weapon===wk?'btn-gold':''}" style="padding:3px 7px;font-size:11.5px;${ok?'':'opacity:0.4;'}" ${ok?'':'disabled'} onclick="window.uiStudioSet('weapon','${wk}')">${ok ? lbl : '未解鎖'}</button>`;
                }).join('')}
              </div>
            </div>
            <div>
              <span style="color:var(--muted);font-weight:700;">已收錄招式特效試演（${unlockedSkills.length}/${engine.skills.length}，點擊即播動作＋VFX）：</span>
              <div style="display:flex;flex-wrap:wrap;gap:4px;margin-top:3px;max-height:130px;overflow-y:auto;">
                ${unlockedSkills.map(sk => `<button class="${sk.weaponTier==='ultimate'?'btn-gold':(sk.dmgType==='mag'?'btn-purple':'')}" style="padding:3px 7px;font-size:11px;" onclick="window.uiStudioCastSkill('${sk.id}')">${sk.weaponTier==='ultimate'?'[奧義] ':''}${sk.name}</button>`).join('')}
              </div>
            </div>
          </div>
        `;

      }
      box.innerHTML = `
        <div style="display:flex;gap:6px;flex-wrap:wrap;">
          <button class="${codexSubTab==='trophies'?'btn-gold':''}" onclick="window.uiSetCodexTab('trophies')">獎盃殿堂</button>
          <button class="${codexSubTab==='achievements'?'btn-gold':''}" onclick="window.uiSetCodexTab('achievements')">學園成就 (${unlockedAch}/${achDefs.length})</button>
          <button class="${codexSubTab==='encyclopedia'?'btn-gold':''}" onclick="window.uiSetCodexTab('encyclopedia')">學園圖鑑 (${seenSkills}/${totalSkills})</button>
          <button class="${codexSubTab==='endings'?'btn-gold':''}" onclick="window.uiSetCodexTab('endings')">多結局圖鑑 (${Object.keys((cx && cx.endings) || {}).length}/${(window.ENDING_DEFS || []).length})</button>
          <button class="${codexSubTab==='studio'?'btn-gold':''}" onclick="window.uiSetCodexTab('studio')">鑑賞室</button>
        </div>
        ${subHtml}
      `;
    }
  }

  // ===== MODALS =====
  function openModal(html) {
    document.getElementById('modalBox').innerHTML = html;
    document.getElementById('modalBackdrop').classList.remove('hidden');
  }
  function closeModal() {
    document.getElementById('modalBackdrop').classList.add('hidden');
  }

  function showMonthlyMeetingModal() {
    const m = engine.pendingMonthlyMeeting;
    const bar = document.getElementById('inlineMealBar');
    if (!m || !bar) { if (bar) bar.classList.add('hidden'); return; }
    const s = engine.student;
    // Put Monthly Talk right inside the Hero Stage VN Dialogue Box!
    vnSpeakerTxt = m.title.startsWith('📅') ? m.title : `📅 ${m.title}`;
    vnBodyTxt = m.lines.join(' ｜ ');
    stageBubbleText = (m.lines[0] || '').slice(0, 62);
    stageBubbleTimer = 5.5;
    if (m.giftMsg) {
      SFX.great();
      spawnRaisingFloats([{ text: m.giftMsg, color: '#fde047', big: true }]);
    }
    document.getElementById('vnSpeaker').textContent = vnSpeakerTxt;
    document.getElementById('vnText').textContent = vnBodyTxt;

    drawerOpen = true;
    document.getElementById('hubContent').classList.add('hidden');
    bar.classList.remove('hidden');
    syncDrawerDOM(DRAWER_TITLES.meal);
    bar.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;">
        <span style="font-weight:900;color:var(--gold);font-size:14px;">請選擇第 ${engine.month} 月伙食（一次扣整月餐費｜目前資金 ${engine.gold.toLocaleString()} G）</span>
        <span style="font-size:12px;color:var(--green);font-weight:700;">${s && (s.discoveredIdealMoods||[]).length ? '已知契合：' + s.discoveredIdealMoods.map(id => (MOOD_STATES.find(x=>x.id===id)||{}).label).join('/') : '餘額歸負即破產'}</span>
      </div>
      <div class="meal-grid-compact">
        ${engine.meals.map(meal => {
          const mealCost = engine.getMealCost(meal);
          const rem = engine.gold - mealCost;
          const isKnownFav = s && s.wishes.revealed.meal && s.wishes.prefMeal === meal.id;
          return `
            <button class="fac-pill-card" style="border-color:${isKnownFav?'var(--pink)':(rem<0?'var(--red)':'var(--border)')};" onclick="window.uiChooseMeal('${meal.id}')">
              <div style="display:flex;justify-content:space-between;width:100%;font-weight:800;font-size:13px;">
                <span>${meal.name} ${isKnownFav?'♥':''}</span>
                <span style="color:var(--gold);">${mealCost} G${mealCost < meal.cost ? ' (8折)' : ''}</span>
              </div>
              <div style="font-size:11.5px;color:var(--muted);">疲${meal.fatigueDelta} 情${meal.moodDelta>=0?'+':''}${meal.moodDelta} 體${meal.bodyDelta>=0?'+':''}${meal.bodyDelta} 親${meal.affinityDelta>=0?'+':''}${meal.affinityDelta}</div>
              <div style="font-size:11px;color:${rem<0?'var(--red)':'var(--green)'};font-weight:700;">選後餘額：${rem.toLocaleString()} G</div>
            </button>`;
        }).join('')}
      </div>`;
  }

  function showTournamentLobbyModal() {
    const t = engine.activeTournament;
    if (!t) return;
    const s = engine.student;
    const opp = engine.getCurrentTournamentOpponent();

    let bracketHtml = '';
    if (t.format === 'round_robin_4') {
      const sorted = [...t.participants].sort((a,b) => (b.pts - a.pts) || (b.wins - a.wins));
      bracketHtml = `
        <div style="font-weight:700;color:var(--gold);">4 人循環賽積分榜（第 ${t.round + 1} / ${t.totalRounds} 輪）</div>
        <table class="standings">
          <tr><th>名次</th><th>選手</th><th>勝</th><th>平</th><th>敗</th><th>積分</th></tr>
          ${sorted.map((p,i)=>`<tr class="${p.isPlayer?'row-player':''}"><td>${i+1}</td><td>${p.name}</td><td>${p.wins}</td><td>${p.draws}</td><td>${p.losses}</td><td><b>${p.pts}</b></td></tr>`).join('')}
        </table>`;
    } else {
      const rName = t.roundNames[t.round] || `第 ${t.round+1} 輪`;
      bracketHtml = `
        <div style="font-weight:700;color:var(--gold);">${t.format==='elim_8'?'8 強盛大淘汰賽':'4 強淘汰賽'} — 當前階段：<span style="color:var(--accent);">${rName}</span>（第 ${t.round+1} / ${t.totalRounds} 戰）</div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;font-size:12.5px;">
          ${t.roundNames.map((rn, idx) => `<span class="tag ${idx < t.round ? 'tag-green' : (idx === t.round ? 'tag-gold' : 'tag-blue')}">${idx < t.round ? '✓ ' : (idx === t.round ? '▸ ' : '')}${rn}</span>`).join(' → ')}
        </div>`;
    }

    const renderFighterScout = (f, isPlayer) => `
      <div class="fac-card" style="border-color:${isPlayer?'var(--accent)':'var(--red)'};">
        <div class="fac-head">
          <span>${isPlayer?'我方：':'對手：'}${f.name}</span>
          <span class="tag tag-purple">${f.personality}</span>
        </div>
        <div style="font-size:12px;color:var(--muted);">${f.title || f.traitName || ''}｜體型：${engine.getBodyLabel(f.bodyType).short}</div>
        ${!isPlayer && isRivalMasked(f) ? '<div class="tag tag-red">初遇王牌宿敵：半數能力與底牌未知（交手後永久登錄情報冊）</div>' : ''}
        ${!isPlayer && f.quote ? `<div style="font-size:12px;color:var(--gold);font-style:italic;font-weight:700;">${(!isRivalMasked(f) && f.rematchQuote) ? f.rematchQuote : f.quote}</div>` : ''}
        <div class="mini-stat-grid">
          ${Object.keys(STAT_LABELS).map((k, ki) => {
            const hide = !isPlayer && isRivalMasked(f) && (ki % 2 === 1);
            return `<div class="mini-stat"><div style="color:var(--muted);font-size:11px;">${STAT_LABELS[k]}</div><b>${hide ? '???' : f.stats[k]}</b></div>`;
          }).join('')}
        </div>
        <div style="font-size:12px;font-weight:700;margin-top:4px;">攜帶招式${isPlayer?'（賽前可點選鎖定／解鎖）':''}：</div>
        <div style="display:flex;flex-wrap:wrap;gap:5px;">
          ${f.skills.map((sk, idx) => {
            const d = engine.skillMap[sk.id];
            if (isPlayer) {
              return `<button style="padding:3px 7px;font-size:11.5px;${sk.locked?'opacity:0.45;text-decoration:line-through;':''}" onclick="window.uiTogglePreLock(${idx}, true)">${sk.locked?'[停] ':'[啟] '}${d.name}(${d.dmgType==='mag'?'魔':'物'}・${RANGE_LABEL[d.range]}・傷${d.dmgRank}/命${d.hitRank})</button>`;
            }
            if (isRivalMasked(f) && idx >= 2) {
              return `<span class="tag">未知底牌招式</span>`;
            }
            return `<span class="tag ${d.dmgType==='mag'?'tag-purple':'tag-red'}">${d.name} (${d.dmgType==='mag'?'魔':'物'}・${RANGE_LABEL[d.range]}・傷${d.dmgRank}/命${d.hitRank})</span>`;
          }).join('')}
        </div>
      </div>`;

    const postQuoteHtml = lastRivalPostQuote
      ? `<div style="background:rgba(244,197,83,0.12);border:1px solid rgba(244,197,83,0.45);border-radius:9px;padding:8px 12px;font-size:13px;"><b style="color:var(--gold);">🎭 ${lastRivalPostQuote.name}：</b>${lastRivalPostQuote.line}</div>`
      : '';
    lastRivalPostQuote = null;

    openModal(`
      <div class="card-title" style="font-size:17px;color:var(--gold);">${t.def.name} — 賽前情報與對戰整備</div>
      ${postQuoteHtml}
      ${bracketHtml}
      <div class="scout-grid">
        ${renderFighterScout(s, true)}
        ${renderFighterScout(opp, false)}
      </div>
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;background:var(--panel2);border:1px solid var(--border);border-radius:10px;padding:8px 12px;">
        <label style="display:flex;align-items:center;gap:8px;cursor:pointer;font-size:13.5px;color:var(--text);font-weight:700;">
          <input type="checkbox" ${settings.defaultAutoPilot?'checked':''} onchange="window.uiSetDefaultAutoPilot(this.checked)" style="width:18px;height:18px;accent-color:var(--accent);" />
          開場啟用 AI 託管（自動走位與選招，戰中仍可隨時切換）
        </label>
        <button class="btn-gold" style="font-size:15px;padding:10px 22px;" onclick="window.uiLaunchMatch()">進入競技場開打</button>
      </div>
    `);
  }

  function showRecruitModal(tier) {
    pendingRecruitTier = tier;
    const useCharm = (engine.inventory.trait_charm || 0) > 0;
    recruitCandidates = engine.generateRecruitCandidates(tier, useCharm);
    const pricing = engine.getRecruitPricing()[tier];

    const renderCand = (c, idx) => `
      <div class="fac-card recruit-cand-card" data-cand-idx="${idx}" style="border-color:rgba(29,111,165,0.42);">
        <div class="recruit-cand-top">
          <div class="cand-portrait">
            <canvas id="candCanvas_${idx}"></canvas>
            <div class="cand-trait-overlay">${(c.traitWeapon && !(engine.codex && engine.codex.weapons && engine.codex.weapons[c.traitWeapon])) ? '<span class="tag tag-gold">新武器</span>' : ''}<span class="tag tag-purple">${c.traitName}</span></div>
          </div>
          <div class="recruit-cand-meta">
            <div class="fac-head">
              <span class="recruit-cand-name">${c.name}</span>
              <span class="recruit-cand-sub">${c.personality} · ${c.growthA}</span>
            </div>
            <div class="recruit-cand-passive">${(() => { const pi = engine.getStudentPassiveInfo(c); return pi ? `✦ ${pi.name}：${pi.desc}` : ''; })()}</div>
          </div>
        </div>
        <div class="mini-stat-grid recruit-stat-grid">
          ${Object.keys(STAT_LABELS).map(k=>`<div class="mini-stat"><div style="font-size:11.5px;color:var(--muted);">${STAT_LABELS[k]} <b style="color:${(c.growthRanks[k]==='S'||c.growthRanks[k]==='A')?'var(--gold)':(c.growthRanks[k]==='B'?'var(--accent)':'var(--muted)')};">${c.growthRanks[k]}</b></div><b>${c.stats[k]}</b></div>`).join('')}
        </div>
        <div class="recruit-skill-tags">
          ${c.skills.map(sk => `<span class="tag tag-blue">${engine.skillMap[sk.id].name}</span>`).join('')}
        </div>
        <div class="recruit-cand-actions"><input id="candName_${idx}" class="recruit-name-input" value="${c.name}" maxlength="12" title="可自訂學生姓名" /><button class="btn-primary recruit-pick-btn" onclick="window.uiConfirmRecruit(${idx})">錄取入學</button></div>
      </div>`;

    const sortedMentors = [...engine.mentors].sort((a,b) => Object.values(b.stats).reduce((x,y)=>x+y,0) - Object.values(a.stats).reduce((x,y)=>x+y,0));
    const isPhonePortrait = window.innerWidth <= 760 && window.innerHeight > window.innerWidth;
    const mentorOptions = sortedMentors.length > 0 ? `
      <details class="recruit-mentor-box" ${isPhonePortrait ? '' : 'open'}>
        <summary class="recruit-mentor-summary">
          <span>🎓 導師繼承（免費）：<b style="color:var(--gold);">${sortedMentors[0].name}</b>（${sortedMentors[0].traitName}）</span>
          <span class="recruit-mentor-hint">點此調整 ▾</span>
        </summary>
        <div class="recruit-mentor-body">
          <div style="font-size:12px;color:var(--gold);margin-bottom:4px;">已自動預選最強免費導師（每位限 3 次，如不想繼承可改選「不使用導師」）：</div>
          <select id="selMentor" onchange="window.uiRenderMentorSkillPicker()" style="background:#161329;color:var(--text);border:2px solid var(--green);border-radius:6px;padding:6px 8px;width:100%;font-weight:700;">
            ${sortedMentors.map((m, i) => `<option value="${m.id}" ${i===0?'selected':''}>★ ${m.name}（第${m.lineageGen||1}代・${m.leagueRank}級・${m.traitName}・剩${m.usesLeft}次${m.resonanceTier>=2?'・共鳴+20%':''}）</option>`).join('')}
            <option value="">不使用導師</option>
          </select>
          <div id="mentorSkillPickerBox" style="margin-top:7px;"></div>
          <label style="display:flex;align-items:center;gap:6px;margin-top:6px;font-size:12px;flex-wrap:wrap;">
            <input type="checkbox" id="chkInheritWep" checked onchange="window.uiRenderMentorSkillPicker()" /> 若導師有武器特質，高機率繼承<span style="color:var(--gold);">（⚠️ 會覆蓋新生原武器）</span>
          </label>
        </div>
      </details>` : '';

    const mobileTabs = `
      <div class="recruit-mobile-tabs" id="recruitMobileTabs">
        ${recruitCandidates.map((c, idx) => `<button class="recruit-tab-btn ${idx===0?'active':''}" data-cand-idx="${idx}" onclick="window.uiScrollRecruitCand(${idx})">${idx+1}. ${c.name}</button>`).join('')}
      </div>`;

    const nextRerollCost = engine.getRecruitRerollCost(tier, recruitRerollCount);
    openModal(`
      <div class="card-title recruit-modal-title">三選一入學招募（${pricing.label}${pricing.cost > 0 ? `・${pricing.cost.toLocaleString()} G` : '・免費'}）</div>
      ${useCharm ? '<div class="tag tag-gold">✦ 已感應「武器特質護符」，特質武器機率大幅提升</div>' : ''}
      ${mentorOptions}
      ${mobileTabs}
      <div class="recruit-grid" id="recruitCandGrid" onscroll="window.uiSyncRecruitTab()">
        ${recruitCandidates.map(renderCand).join('')}
      </div>
      <div class="recruit-footer">
        <button class="btn-gold recruit-reroll-btn" onclick="window.uiRerollRecruit()" ${(engine.gold < nextRerollCost) ? 'disabled' : ''}>🎲 重刷 3 位候選（${tier === 'free' ? '免費無限次' : `-${nextRerollCost.toLocaleString()} G・第 ${recruitRerollCount + 1} 次`}）</button>
        ${(isOpeningStarterPick || pendingRecruitTier !== 'free') ? '<span class="recruit-footer-hint">請從 3 位候選中擇一錄取！</span>' : '<button onclick="window.uiCloseModal()">取消返回</button>'}
      </div>
    `);
    if (window.uiRenderMentorSkillPicker) window.uiRenderMentorSkillPicker();
    // Draw live v25 paper-doll portraits on all 3 candidate canvases!
    requestAnimationFrame(() => {
      recruitCandidates.forEach((c, idx) => {
        const cv = document.getElementById('candCanvas_' + idx);
        if (!cv) return;
        const { w, h } = resizeCanvasToDisplay(cv);
        const ctx = cv.getContext('2d');
        ctx.clearRect(0, 0, w, h);
        const sc = Math.min(w / 320, h / 500) * 0.92;
        drawDollOnCtx(ctx, c, 'idle', 'happy', w * 0.5, h * 0.94, sc, 1, c.traitWeapon, false, 0);
      });
    });
  }

  window.uiScrollRecruitCand = (idx) => {
    const grid = document.getElementById('recruitCandGrid');
    if (!grid) return;
    const card = grid.querySelector(`.recruit-cand-card[data-cand-idx="${idx}"]`);
    if (card) card.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
    document.querySelectorAll('#recruitMobileTabs .recruit-tab-btn').forEach((b, i) => b.classList.toggle('active', i === idx));
  };
  window.uiSyncRecruitTab = () => {
    const grid = document.getElementById('recruitCandGrid');
    if (!grid) return;
    const cards = Array.from(grid.querySelectorAll('.recruit-cand-card'));
    if (!cards.length) return;
    const center = grid.scrollLeft + grid.clientWidth / 2;
    let bestIdx = 0, bestDist = Infinity;
    cards.forEach((card, i) => {
      const cCenter = card.offsetLeft + card.offsetWidth / 2;
      const d = Math.abs(cCenter - center);
      if (d < bestDist) { bestDist = d; bestIdx = i; }
    });
    document.querySelectorAll('#recruitMobileTabs .recruit-tab-btn').forEach((b, i) => b.classList.toggle('active', i === bestIdx));
  };


  function showSkillPickerModal() {
    const p = engine.pendingSkillChoices;
    if (!p) return;
    SFX.victory();
    openModal(`
      <div class="card-title" style="font-size:18px;color:var(--gold);">🌟 海外修行頓悟！「${p.expName}」領悟新招三選一</div>
      <div style="font-size:13.5px;color:var(--muted);">請根據宿敵情報與你的流派，親自挑選 <b>1 招</b>納入招式表（已移除招式上限！）：</div>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:10px;">
        ${p.choices.map(d => `
          <div class="fac-card" style="border-color:var(--gold);">
            <div class="fac-head">
              <span style="font-size:16px;">${d.name} ${(engine.codex && engine.codex.skills && engine.codex.skills[d.id]) ? `<span class="tag tag-blue">📖 已收錄 MaxLv.${engine.codex.skills[d.id]}</span>` : '<span class="tag tag-gold">🆕 圖鑑未收錄</span>'}</span>
              <span class="tag tag-gold">耗氣 ${d.gutsCost}</span>
            </div>
            <div style="display:flex;flex-wrap:wrap;gap:5px;font-size:12px;">
              <span class="tag ${d.dmgType==='mag'?'tag-purple':'tag-red'}">${d.dmgType==='mag'?'魔攻':'物攻'}</span>
              <span class="tag tag-blue">${RANGE_LABEL[d.range]}</span>
              <span class="tag tag-gold">傷${d.dmgRank} 命${d.hitRank}</span>
              ${d.castTime > 0 ? `<span class="tag tag-purple">🔮詠唱 ${d.castTime}s</span>` : '<span class="tag tag-green">瞬發</span>'}
              ${d.critRank ? `<span class="tag tag-orange">暴${d.critRank}</span>` : ''}
              ${d.gutsDmgRank ? `<span class="tag tag-purple">氣傷${d.gutsDmgRank}</span>` : ''}
              ${d.status ? `<span class="tag tag-red">${formatSkillStatus(d.status)}</span>` : ''}
            </div>
            <div style="font-size:12.5px;color:var(--muted);flex:1;">${d.desc}</div>
            <button class="btn-gold" style="margin-top:6px;" onclick="window.uiPickExpSkill('${d.id}')">✨ 習得「${d.name}」</button>
          </div>`).join('')}
      </div>
    `);
  }
  window.uiPickExpSkill = (id) => {
    const sk = engine.chooseExpeditionSkill(id);
    closeModal();
    if (sk) spawnRaisingFloats([{ text: `🌟 習得「${sk.name}」！`, color: '#fde047', big: true }]);
    renderAll();
  };

  function showRandomEventModal() {
    const ev = engine.pendingRandomEvent;
    if (!ev) return;
    openModal(`
      <div class="card-title" style="font-size:18px;color:var(--accent);">🎲 學園突發事件：${ev.title}</div>
      <div style="background:var(--panel2);border:1px solid var(--border);border-radius:10px;padding:12px;font-size:14.5px;color:var(--text);">${ev.text}</div>
      <div style="display:flex;flex-direction:column;gap:8px;">
        ${ev.choices.map((c, idx) => `<button style="text-align:left;padding:10px 14px;font-size:14px;" onclick="window.uiResolveEvent(${idx})">👉 ${c.label}</button>`).join('')}
      </div>
    `);
  }
  window.uiResolveEvent = (idx) => {
    const res = engine.resolveRandomEvent(idx);
    closeModal();
    if (res && res.ok && res.fx && res.fx.stats) {
      SFX.train();
      spawnRaisingFloats(Object.entries(res.fx.stats).map(([k,v])=>({ text: `${STAT_LABELS[k]} +${v}`, color: STAT_COLORS[k] })));
    }
    renderAll();
  };

  function showSEndingModal() {
    engine.sEndingPending = false;
    SFX.victory();
    const s = engine.student;
    openModal(`
      <div style="text-align:center;padding:12px 6px;">
        <div style="font-size:30px;font-weight:900;color:var(--gold);">👑 恭喜制霸 S 級學園霸主盃！</div>
        <div style="font-size:15px;color:var(--text);margin:8px 0;">歷經第 <b>${engine.year}</b> 年的世代傳承，「<b style="color:var(--accent);">${s ? s.name : ''}</b>」正式登頂魔導學園傳說殿堂！</div>
        <div style="background:var(--panel2);border:1px solid var(--gold);border-radius:12px;padding:12px;margin:12px auto;max-width:560px;font-size:13.5px;">
          <div>🏆 累計名聲：<b>${engine.fame}</b>｜殿堂導師數：<b>${engine.mentors.length + engine.hallOfFame.length}</b>｜本屆血脈：<b>第 ${(s && s.lineageGen) || 1} 代</b></div>
          <div style="margin-top:6px;color:var(--gold);font-weight:700;">「你的名字已被刻入學園榮譽殿堂！現在可以繼續無盡遊玩，挑戰全宿敵情報與全季節盃賽！」</div>
        </div>
        <button class="btn-gold" style="font-size:15px;padding:10px 26px;" onclick="window.uiCloseAndRefresh()">✨ 繼續無盡育成之旅</button>
      </div>
    `);
  }

  function showGameOverModal() {
    openModal(`
      <div style="text-align:center;padding:18px 8px;">
        <div style="font-size:32px;font-weight:900;color:var(--red);">💀 GAME OVER</div>
        <p style="font-size:15px;margin:12px 0;">${engine.gameOverReason}</p>
        <button class="btn-primary" style="font-size:15px;padding:10px 24px;" onclick="window.uiRestart()">🔄 重新開學</button>
      </div>
    `);
  }

  // ===== BATTLE MODE =====
  function startBattleView(opp) {
    closeModal();
    document.getElementById('raisingView').classList.add('hidden');
    document.getElementById('battleView').classList.remove('hidden');
    document.getElementById('btnBattleDone').classList.add('hidden');
    const qb = document.getElementById('btnQuickBattle'); if (qb) qb.disabled = false;

    floatTexts = [];
    vfxList = [];
    impactVfxList = [];
    cutInState = null;
    shakeState = { power: 0, dur: 0 };
    battle = new BattleEngine(engine.student, opp, B.skills, Math.random, B.dialogues);
    battle.setAutoControl(!!settings.defaultAutoPilot);
    const pIntro = engine.getDialogueLine ? engine.getDialogueLine('battle.opening', engine.student) : null;
    if (pIntro) battle._setBubble(battle.fighters.player, pIntro, 3.0);
    if (opp && opp.isRival) {
      const rvRec = engine.scoutedRivals && engine.scoutedRivals[opp.id];
      const intro = (rvRec && opp.rematchQuote) ? opp.rematchQuote : opp.quote;
      if (intro) {
        battle._setBubble(battle.fighters.enemy, intro, 3.8);
        battle._log(`🎭 ${opp.name}：${intro}`);
      }
    }
    const oldTip = document.getElementById('battleNewbieTip');
    if (oldTip) oldTip.remove();
    if (markTipSeen('firstBattle')) {
      const tipEl = document.createElement('div');
      tipEl.id = 'battleNewbieTip';
      tipEl.style.cssText = 'position:fixed;top:54px;left:50%;transform:translateX(-50%);z-index:55;max-width:92vw;background:rgba(15,23,42,0.92);color:#fef08a;border:1px solid rgba(250,204,21,0.65);border-radius:999px;padding:6px 14px;font-size:12.5px;font-weight:700;box-shadow:0 6px 20px rgba(0,0,0,0.45);cursor:pointer;text-align:center;';
      tipEl.textContent = '💡 戰鬥提示：←/→ 走位切換近中遠距離｜點招或按數字鍵出招｜貼臉「推開」或暈眩可觸發 BREAK! 打斷對手詠唱｜可隨時切換「AI託管」（點擊關閉）';
      tipEl.onclick = () => tipEl.remove();
      document.getElementById('battleView').appendChild(tipEl);
      setTimeout(() => { if (tipEl.parentNode) tipEl.remove(); }, 9000);
    }
    const t = engine.activeTournament;
    const rTag = t ? (t.format === 'round_robin_4' ? `循環賽 第 ${t.round+1}/3 輪` : `${t.roundNames[t.round]}`) : '';
    document.getElementById('battleRoundTag').textContent = `${t ? t.def.name : ''} ${rTag}`;

    window.uiBattleSideTab('intel');
    if (typeof window.uiToggleMobileBattleIntel === 'function') window.uiToggleMobileBattleIntel(false);
    updateSceneBgm();
    renderBattleCompareStrip();
    lastBattleBand = battle ? battle.getRangeBand() : '';
    lastBattleLogKey = '';
    renderBattleSkills();
    battleSpeed = settings.battleSpeed || 1;
    updateBattleSpeedUI();
    updateBattleStanceUI();
    lastBattleTs = performance.now();
    battleRaf = requestAnimationFrame(battleLoop);
  }

  function renderBattleCompareStrip() {
    const p = battle.fighters.player, e = battle.fighters.enemy;
    const renderSide = (f, label, col) => `
      <div class="card" style="padding:8px 10px;border-color:${col};">
        <div style="display:flex;justify-content:space-between;font-size:13px;font-weight:700;">
          <span>${label} ${f.name}（${f.personality}）</span>
          <span style="color:var(--muted);font-size:12px;">體型:${engine.getBodyLabel(f.bodyType).short}</span>
        </div>
        <div class="mini-stat-grid">
          ${Object.keys(STAT_LABELS).map(k=>`<div class="mini-stat"><span style="color:var(--muted);font-size:10.5px;">${STAT_LABELS[k]}</span> <b>${f.stats[k]}</b></div>`).join('')}
        </div>
        <div style="display:flex;flex-wrap:wrap;gap:4px;font-size:11.5px;">
          ${f.skills.map(sk => {
            const d = sk.def;
            const st = d.status ? ` [${formatSkillStatus(d.status)}]` : '';
            return `<span class="tag ${d.dmgType==='mag'?'tag-purple':'tag-red'}" style="${sk.locked?'opacity:0.4;':''}">${RANGE_SHORT[d.range]}(傷${d.dmgRank}/命${d.hitRank})${d.name}${st}</span>`;
          }).join('')}
        </div>
      </div>`;
    document.getElementById('battleCompareStrip').innerHTML =
      renderSide(p, '🔵', 'rgba(56,189,248,0.5)') + renderSide(e, '🔴', 'rgba(248,113,113,0.5)');
  }

  function renderBattleSkills() {
    if (!battle) return;
    const p = battle.fighters.player;
    const band = battle.getRangeBand();
    const zones = [
      { key: 'close', label: '🔴 近距 (0–22)', color: '#fca5a5' },
      { key: 'mid',   label: '🔵 中距 (22–46)', color: '#7dd3fc' },
      { key: 'far',   label: '🟣 遠距 (46–100)', color: '#e9d5ff' }
    ];
    document.getElementById('battleSkillBar').innerHTML = zones.map(z => {
      const list = p.skills.map((sk, idx) => ({ sk, idx })).filter(x => x.sk.def.range === z.key);
      const isActiveZone = (band === z.key);
      return `
        <div class="sk-zone ${isActiveZone ? 'active-zone' : ''} ${list.length === 0 ? 'empty-zone' : ''}">
          <div class="sk-zone-hdr" style="color:${z.color};">
            <span>${z.label}</span>
            <span>${isActiveZone ? '✨ 當前射程' : ''}</span>
          </div>
          ${list.length === 0 ? '<div style="font-size:11.5px;color:#64748b;padding:4px;">無此距離招式</div>' : `<div class="sk-zone-grid">${list.map(({ sk, idx }) => {
            const d = sk.def;
            const ready = battle.canPlayerCastSkill(idx);
            const effCost = battle.getEffectiveGutsCost(sk);
            const castSec = battle.getEffectiveCastTime(p, d, sk.lv);
            const liveHit = battle.getLiveHitChance(p, battle.fighters.enemy, sk);
            const hitCol = liveHit >= 75 ? '#6ee7b7' : (liveHit >= 45 ? '#fde047' : '#fca5a5');
            const cls = ready ? 'ready' : (isActiveZone ? 'inrange notready' : 'notready');
            return `
              <button class="sk-btn ${cls}" onclick="window.uiCastPlayerSkill(${idx})">
                <div style="display:flex;justify-content:space-between;align-items:center;font-weight:800;font-size:12.5px;width:100%;gap:4px;">
                  <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${idx < 9 ? `<span class="kbd-hint" style="color:var(--gold);">[${idx+1}] </span>` : ''}${d.name}</span>
                  <span style="display:flex;gap:3px;align-items:center;">
                    <span style="font-size:11.5px;font-weight:900;color:${hitCol};">🎯${liveHit}%</span>
                    <span class="tag tag-gold">氣${effCost}</span>
                  </span>
                </div>
                <div style="font-size:11px;color:#cbd5e1;display:flex;flex-wrap:wrap;gap:4px;">
                  <span class="tag ${d.dmgType==='mag'?'tag-purple':'tag-red'}">${d.dmgType==='mag'?'魔':'物'}</span>
                  <span>傷<b>${d.dmgRank}</b> Lv.${sk.lv}</span>
                  ${castSec > 0 ? `<span class="tag tag-purple">🔮${castSec.toFixed(1)}s</span>` : ''}
                  ${d.status ? `<span class="tag tag-red">${formatSkillStatus(d.status)}</span>` : ''}
                </div>
              </button>`;
          }).join('')}</div>`}
        </div>`;
    }).join('');
  }

  function updateBattleStanceUI() {
    if (!battle) return;
    const ab = document.getElementById('btnAutoPilot');
    if (ab) {
      ab.textContent = battle.autoControl ? '自動託管：開' : '自動託管：關';
      ab.classList.toggle('btn-primary', battle.autoControl);
    }
    const sw = document.getElementById('autoStanceWrap');
    if (sw) sw.classList.toggle('hidden', !battle.autoControl);
    ['Cons','Bal','Aggr'].forEach(k => { const el = document.getElementById('btnAs'+k); if (el) el.classList.remove('btn-primary'); });
    const smap = { conservative:'Cons', balanced:'Bal', aggressive:'Aggr' };
    const curEl = document.getElementById('btnAs' + (smap[battle.gutsStance] || 'Bal'));
    if (curEl) curEl.classList.add('btn-primary');
  }

  function formatBattleLogLine(line) {
    let cls = '';
    if (line.includes('KO') || line.includes('獲勝') || line.includes('勝出')) cls = 'hl-ko';
    else if (line.includes('暴擊')) cls = 'hl-crit';
    else if (line.includes('羈絆')) cls = 'hl-bond';
    else if (line.includes('刮痧')) cls = 'hl-scratch';
    else if (line.includes('揮空')) cls = 'hl-miss';
    return `<div class="battle-log-item ${cls}">${line}</div>`;
  }

  function battleLoop(ts) {
    if (!battle) return;
    const dt = Math.min(0.05, (ts - lastBattleTs) / 1000);
    lastBattleTs = ts;

    if (!battle.finished) {
      const steps = Math.max(1, battleSpeed);
      for (let _s = 0; _s < steps && !battle.finished; _s++) battle.step(dt);
      const evs = battle.consumeEvents();
      evs.forEach(ev => {
        if (ev.type === 'castBreak') SFX.castBreak();
        if (ev.type === 'floatText' && String(ev.text).includes('MISS')) SFX.miss();
        if (ev.type === 'floatText') floatTexts.push({ side: ev.side, text: ev.text, color: ev.color, big: !!ev.big, dy: ev.dy || 0, t: ev.big ? 1.45 : 1.15, maxT: ev.big ? 1.45 : 1.15 });
        if (ev.type === 'skillVfx') { vfxList.push({ ...ev, t: 0.52, maxT: 0.52 }); if (ev.dmgType === 'mag') SFX.magic(); else SFX.hit(); }
        if (ev.type === 'impactVfx') { impactVfxList.push({ ...ev, t: 0.50, maxT: 0.50 }); if (ev.sprite === 'vfx_impact_crit') SFX.crit(); else SFX.scratch(); }
        if (ev.type === 'cutIn' && settings.showCutIn) cutInState = { ...ev, t: 0.62, maxT: 0.62 };
        if (ev.type === 'shake' && settings.screenShake) shakeState = { power: ev.power, dur: ev.dur };
      });
    }

    // Update HUD
    const p = battle.fighters.player, e = battle.fighters.enemy;
    const dist = Math.round(battle.getDistance());
    const bandTxt = { close:'近', mid:'中', far:'遠' }[battle.getRangeBand()];
    document.getElementById('battleTimer').textContent = battle.timeLeft.toFixed(1);
    document.getElementById('battleDist').textContent = `距離 ${dist} (${bandTxt})`;

    const renderHud = (f, align) => `
      <div style="text-align:${align};display:flex;flex-direction:column;gap:4px;">
        <div style="font-weight:900;font-size:15px;">${f.name} ${f.status ? `<span class="tag tag-red">${({stun:'💫暈眩(迴避減半)',daydream:'💭分心(迴避減半)',weaken:'🛡️破防',burn:'🔥灼燒'})[f.status.type]||f.status.type} ${f.status.timer.toFixed(1)}s</span>` : ''}</div>
        <div class="hud-bar-wrap">
          <div class="bar-fill" style="width:${(f.hp/f.maxHp)*100}%;background:linear-gradient(90deg,#10b981,#34d399);"></div>
          <div class="hud-bar-text">HP ${Math.ceil(f.hp)} / ${f.maxHp}</div>
        </div>
        <div class="hud-bar-wrap" style="height:15px;">
          <div class="bar-fill" style="width:${f.guts}%;background:linear-gradient(90deg,#f59e0b,#fde047);"></div>
          <div class="hud-bar-text" style="font-size:11px;">⚡ 氣力 ${Math.floor(f.guts)} / 100</div>
        </div>
      </div>`;
    document.getElementById('hudPlayer').innerHTML = renderHud(p, 'left');
    document.getElementById('hudEnemy').innerHTML = renderHud(e, 'right');

    const shoveBtn = document.getElementById('btnShove');
    shoveBtn.disabled = battle.finished || battle.getDistance() > 2.2 || p.shoveCooldown > 0;
    const surBtn = document.getElementById('btnSurrender');
    if (surBtn) surBtn.disabled = battle.finished;

    // Draw arena canvas
    const canvas = document.getElementById('battleCanvas');
    const { w, h } = resizeCanvasToDisplay(canvas);
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, w, h);
    ctx.save();
    if (shakeState.dur > 0) {
      shakeState.dur = Math.max(0, shakeState.dur - dt);
      const sx = (Math.random() - 0.5) * 2 * shakeState.power;
      const sy = (Math.random() - 0.5) * 2 * shakeState.power;
      ctx.translate(sx, sy);
    }
    const bg = getImg(battleContext === 'expedition' ? 'backgrounds/bg_expedition.jpg' : 'backgrounds/bg_arena.jpg');
    if (bg && bg.complete && bg.naturalWidth > 0) ctx.drawImage(bg, 0, 0, w, h);

    const xToPx = (x) => w * (0.07 + (x / 100) * 0.86);
    const scale = (h / 520) * 0.64;
    const groundY = h * 0.90;

    // Draw smooth motion afterimage trails first (eliminates teleport feel!)
    [p, e].forEach(f => {
      (f.trail || []).forEach(tr => {
        ctx.save();
        ctx.globalAlpha = Math.max(0.05, tr.alpha * 0.55);
        drawDollOnCtx(ctx, f, tr.pose, 'normal', xToPx(tr.x), groundY, scale, tr.facing, null, false, ts / 1000);
        ctx.restore();
      });
    });

    // Draw fighters at smooth interpolated renderX!
    drawDollOnCtx(ctx, p, p.pose, p.expr, xToPx(p.renderX), groundY, scale, p.facing, p.activeWeapon, false, ts / 1000);
    drawDollOnCtx(ctx, e, e.pose, e.expr, xToPx(e.renderX), groundY, scale, e.facing, e.activeWeapon, false, ts / 1000);

    // Draw Magic Casting Channel Bar above any casting fighter!
    [p, e].forEach(f => {
      if (f.casting) {
        const fx = xToPx(f.renderX), fy = h * 0.23;
        const pct = clamp(1 - (f.casting.remaining / f.casting.total), 0, 1);
        const bw = 116, bh = 12;
        ctx.save();
        ctx.fillStyle = 'rgba(15,23,42,0.88)';
        ctx.strokeStyle = '#c084fc';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.roundRect(fx - bw/2, fy, bw, bh, 6); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#c084fc';
        ctx.beginPath(); ctx.roundRect(fx - bw/2 + 2, fy + 2, (bw - 4) * pct, bh - 4, 4); ctx.fill();
        ctx.font = 'bold 12px "Noto Sans TC", sans-serif';
        ctx.fillStyle = '#f5d0fe'; ctx.textAlign = 'center';
        ctx.fillText(`🔮 ${f.casting.skillEntry.def.name} ${f.casting.remaining.toFixed(1)}s`, fx, fy - 5);
        ctx.restore();
      }
    });

    // Skill Callout Banners & Speech Bubbles (clear readable cues of WHO is casting WHAT!)
    [p, e].forEach(f => {
      const fx = xToPx(f.renderX);
      if (f.lastBanner) {
        const by = h * 0.14;
        ctx.save();
        ctx.font = '900 15px "Noto Sans TC", sans-serif';
        const tw = ctx.measureText(f.lastBanner).width + 24;
        const bx = clamp(fx, tw / 2 + 8, Math.max(tw / 2 + 8, w - tw / 2 - 8));
        ctx.fillStyle = 'rgba(15,23,42,0.92)';
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.roundRect(bx - tw/2, by - 16, tw, 30, 8); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#fde047'; ctx.textAlign = 'center';
        ctx.fillText(f.lastBanner, bx, by + 4);
        ctx.restore();
      } else if (f.bubbleText) {
        const by = h * 0.16;
        ctx.save();
        ctx.font = 'bold 13.5px "Noto Sans TC", sans-serif';
        const tw = ctx.measureText(f.bubbleText).width + 18;
        const bx = clamp(fx, tw / 2 + 8, Math.max(tw / 2 + 8, w - tw / 2 - 8));
        ctx.fillStyle = 'rgba(15,23,42,0.88)';
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.roundRect(bx - tw/2, by - 15, tw, 26, 8); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#f8fafc'; ctx.textAlign = 'center';
        ctx.fillText(f.bubbleText, bx, by + 3);
        ctx.restore();
      }
    });

    // 1. Anime Illustrated Skill VFX Sprites (screen-blended luminous glow!)
    vfxList = vfxList.filter(v => {
      v.t -= dt;
      if (v.t <= 0) return false;
      const prog = 1 - (v.t / v.maxT);
      const ax = xToPx(v.atkX), dx = xToPx(v.defX), my = groundY - h * 0.35;
      const img = getImg(`vfx/${v.sprite || 'vfx_slash_phys'}.png`);
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      ctx.globalAlpha = Math.min(1, (v.t / v.maxT) * 1.5);
      const sz = h * (v.isFinisher ? 0.62 : 0.46) * (0.75 + prog * 0.42);
      if (img) {
        if (v.sprite === 'vfx_magic_orb') {
          // Traveling radiant arcane orb from attacker to defender!
          const cx = ax + (dx - ax) * Math.min(1, prog * 1.45);
          ctx.translate(cx, my);
          ctx.rotate(prog * Math.PI * 1.2);
          ctx.drawImage(img, -sz/2, -sz/2, sz, sz);
        } else {
          // Impact slash / holy burst / wind cyclone at defender (flipped by attack direction!)
          const dir = dx >= ax ? 1 : -1;
          ctx.translate(dx, my);
          ctx.scale(dir, 1);
          ctx.drawImage(img, -sz/2, -sz/2, sz, sz);
        }
      }
      ctx.restore();
      return true;
    });

    // 2. Impact VFX Sprites (CRIT Starburst / -1 Scratch Hex Shield!)
    impactVfxList = impactVfxList.filter(iv => {
      iv.t -= dt;
      if (iv.t <= 0) return false;
      const prog = 1 - (iv.t / iv.maxT);
      const ix = xToPx(iv.side === 'player' ? p.renderX : e.renderX);
      const iy = groundY - h * 0.35;
      const img = getImg(`vfx/${iv.sprite}.png`);
      if (img) {
        const sz = h * 0.56 * (iv.scale || 1.0) * (0.72 + prog * 0.48);
        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        ctx.globalAlpha = Math.min(1, (iv.t / iv.maxT) * 1.6);
        ctx.drawImage(img, ix - sz/2, iy - sz/2, sz, sz);
        ctx.restore();
      }
      return true;
    });

    // 3. Pop-in Animated Floating Damage / Crit / Scratch / Guts / Status Numbers!
    floatTexts = floatTexts.filter(ft => {
      ft.t -= dt;
      if (ft.t <= 0) return false;
      const prog = 1 - (ft.t / ft.maxT);
      const pop = prog < 0.14 ? (0.45 + (prog / 0.14) * 0.85) : (prog < 0.28 ? (1.30 - ((prog - 0.14) / 0.14) * 0.30) : 1.0);
      const fx = xToPx(ft.side === 'player' ? p.renderX : e.renderX);
      const fy = h * 0.33 + (ft.dy || 0) - prog * 62;
      ctx.save();
      ctx.globalAlpha = ft.t < 0.30 ? (ft.t / 0.30) : 1.0;
      ctx.translate(fx, fy);
      ctx.scale(pop, pop);
      ctx.font = `900 ${ft.big ? 34 : 25}px "Noto Sans TC", sans-serif`;
      ctx.textAlign = 'center';
      ctx.strokeStyle = '#020617';
      ctx.lineWidth = ft.big ? 6 : 4.5;
      ctx.strokeText(ft.text, 0, 0);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, 0, 0);
      ctx.restore();
      return true;
    });

    // 4. Anime Diagonal Cut-In Flash Strip on Crits & A/S Finishers!
    if (cutInState) {
      cutInState.t -= dt;
      if (cutInState.t <= 0) {
        cutInState = null;
      } else {
        const f = cutInState.side === 'player' ? p : e;
        const alpha = cutInState.t < 0.16 ? (cutInState.t / 0.16) : 0.92;
        const bandH = h * 0.21;
        const bandY = h * 0.04;
        ctx.save();
        ctx.globalAlpha = alpha;
        const grad = ctx.createLinearGradient(0, bandY, w, bandY);
        grad.addColorStop(0, 'rgba(15,23,42,0.0)');
        grad.addColorStop(0.2, 'rgba(15,23,42,0.88)');
        grad.addColorStop(0.8, 'rgba(15,23,42,0.88)');
        grad.addColorStop(1, 'rgba(15,23,42,0.0)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, bandY, w, bandH);
        ctx.strokeStyle = cutInState.color || '#fbbf24';
        ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.moveTo(w*0.12, bandY); ctx.lineTo(w*0.88, bandY); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(w*0.12, bandY+bandH); ctx.lineTo(w*0.88, bandY+bandH); ctx.stroke();
        // Draw attacker's v25 fierce face portrait inside the cut-in strip!
        const headImg = getImg('heads/head_fierce.png') || getImg('heads/head_normal.png');
        const hfImg = getImg(`hairs/hair_${f.hair}_front.png`);
        const px = cutInState.side === 'player' ? w * 0.25 : w * 0.75;
        ctx.save();
        ctx.beginPath(); ctx.rect(w*0.12, bandY, w*0.76, bandH); ctx.clip();
        if (headImg) ctx.drawImage(headImg, px - 68, bandY - 46, 136, 182);
        if (hfImg) ctx.drawImage(hfImg, px - 68, bandY - 46, 136, 182);
        ctx.restore();
        ctx.font = '900 22px "Noto Sans TC", sans-serif';
        ctx.textAlign = 'center';
        ctx.strokeStyle = '#020617'; ctx.lineWidth = 4;
        ctx.strokeText(cutInState.title, w * 0.5, bandY + bandH * 0.62);
        ctx.fillStyle = cutInState.color || '#fde047';
        ctx.fillText(cutInState.title, w * 0.5, bandY + bandH * 0.62);
        ctx.restore();
      }
    }
    // Draw Arena Floor Visual Distance Ruler Bar (Close 0-22 | Mid 22-46 | Far 46-100) + Fighter Dots!
    const ry = h - 18, rx1 = xToPx(0), rx2 = xToPx(100), rw = rx2 - rx1;
    ctx.save();
    ctx.fillStyle = 'rgba(9,14,26,0.72)';
    ctx.fillRect(rx1, ry - 4, rw, 14);
    ctx.strokeStyle = 'rgba(148,163,184,0.45)'; ctx.lineWidth = 1;
    ctx.strokeRect(rx1, ry - 4, rw, 14);
    // Highlight distance span between fighters colored by current range band!
    const px = xToPx(p.renderX), ex = xToPx(e.renderX);
    const bandCol = bandTxt === '近' ? 'rgba(248,113,113,0.72)' : (bandTxt === '中' ? 'rgba(56,189,248,0.72)' : 'rgba(192,132,252,0.72)');
    ctx.fillStyle = bandCol;
    ctx.fillRect(Math.min(px, ex), ry - 2, Math.abs(ex - px), 10);
    // Fighter dots
    ctx.fillStyle = '#38bdf8'; ctx.beginPath(); ctx.arc(px, ry + 3, 5, 0, Math.PI*2); ctx.fill();
    ctx.fillStyle = '#f87171'; ctx.beginPath(); ctx.arc(ex, ry + 3, 5, 0, Math.PI*2); ctx.fill();
    ctx.font = 'bold 11px "Noto Sans TC", sans-serif'; ctx.fillStyle = '#f8fafc'; ctx.textAlign = 'center';
    ctx.fillText(`距離 ${dist}｜${bandTxt}距${dist <= 2 ? '（可推開!）' : ''}`, (px + ex) * 0.5, ry - 8);
    ctx.restore();

    ctx.restore(); // end shake transform

    const curLogKey = battle.logs.length + ':' + (battle.logs[0] || '');
    if (curLogKey !== lastBattleLogKey) {
      lastBattleLogKey = curLogKey;
      document.getElementById('battleLogBox').innerHTML = battle.logs.map(formatBattleLogLine).join('');
    }
    const readyMask = battle.getRangeBand() + ':' + battle.getGutsState(battle.fighters.player) + ':' + battle.getGutsState(battle.fighters.enemy) + ':' + (battle.fighters.enemy.status ? battle.fighters.enemy.status.type : '0') + ':' + battle.fighters.player.repeatCount + ':' + battle.fighters.player.skills.map((_, i) => battle.canPlayerCastSkill(i) ? '1' : '0').join('') + ':' + (battle.fighters.player.casting ? 'C' : 'N');
    if (readyMask !== lastBattleBand) {
      lastBattleBand = readyMask;
      renderBattleSkills();
    }

    if (battle.finished) {
      document.getElementById('btnBattleDone').classList.remove('hidden');
    }
    battleRaf = requestAnimationFrame(battleLoop);
  }

  // ===== WINDOW UI HANDLERS =====
  window.uiSwitchTab = (tab) => { window.uiOpenDrawer(tab); };
  const _unusedSwitch = (tab) => {
    activeTab = tab;
    document.querySelectorAll('#hubTabs .tab-btn').forEach(b => b.classList.toggle('active', b.dataset.tab === tab));
    renderHub();
  };
  window.uiCloseModal = closeModal;

  window.uiChooseMeal = (mealId) => {
    const meal = engine.meals.find(m => m.id === mealId);
    engine.selectMonthlyMeal(mealId);
    const bar = document.getElementById('inlineMealBar');
    if (bar) bar.classList.add('hidden');
    document.getElementById('hubContent').classList.remove('hidden');
    drawerOpen = false; syncDrawerDOM();
    if (engine.student && meal) {
      vnSpeakerTxt = `🍽️ ${engine.student.name}`;
      const mealTier = meal.cost <= 80 ? 'frugal' : (meal.cost >= 320 ? 'luxury' : 'normal');
      vnBodyTxt = (engine.getDialogueLine && engine.getDialogueLine('meal.' + mealTier, engine.student, { meal: meal.name }))
        || `「這個月吃【${meal.name}】！好，我們開始本月的訓練計畫吧！」`;
      stageBubbleText = vnBodyTxt;
      stageBubbleTimer = 3.4;
      const md = (SHIROSAKI_DATA.dialogues && SHIROSAKI_DATA.dialogues.meals) || {};
      let mKey = 'standard', mExpr = 'happy', mPose = 'idle';
      if (meal.id === 'toast_crust') { mKey = 'toast_crust'; mExpr = 'hurt'; mPose = 'hurt'; }
      else if (meal.id === 'porridge') { mKey = 'porridge'; mExpr = 'stun'; }
      else if (meal.cost >= 600) { mKey = 'luxury'; mExpr = 'happy'; mPose = 'raise'; }
      else if (['light_salad', 'protein_bento', 'matcha_zen'].includes(meal.id)) { mKey = 'diet'; mExpr = 'stun'; }
      const mLine = pickShirosakiLine(md[mKey] || md.standard);
      if (mLine) {
        shirosakiReact(mLine, mExpr, mPose, 2.8, 3.0);
        shirosaki.farewellTimer = 2.8;
      }
    }
    renderAll();
  };

  window.uiTrain = (facId) => {
    if (isChoiceBlocked()) return;
    const res = engine.doTrain(facId);
    if (!res) return;
    stageBg = 'backgrounds/bg_training.jpg';
    stageSleep = false;
    stagePose = res.success ? res.facility.pose : 'hurt';
    lastTrainedFacId = facId;
    stageTimer = 1.9;
    if (!keepTrainDrawerOpen) { drawerOpen = false; syncDrawerDOM(); }
    if (!res.success) {
      spawnRaisingFloats([{ text: '💦 訓練失敗！', color: '#f87171', big: true }]);
    } else {
      const fl = [];
      if (res.isGreat) { SFX.great(); fl.push({ text: '🌟 大成功！！', color: '#fde047', big: true }); } else { SFX.train(); }
      Object.entries(res.deltas || {}).forEach(([k, v]) => {
        fl.push({
          text: `${STAT_LABELS[k]} ${v >= 0 ? '+' + v : v}`,
          color: v >= 0 ? (STAT_COLORS[k] || '#6ee7b7') : '#fb7185',
          big: v >= 12
        });
      });
      spawnRaisingFloats(fl);
    }
    renderAll();
  };

  window.uiRest = () => {
    if (isChoiceBlocked()) return;
    const res = engine.doRest();
    if (!res) return;
    stageBg = 'backgrounds/bg_dorm.jpg';
    stageSleep = true;
    stagePose = 'ko';
    stageTimer = 2.2;
    spawnRaisingFloats([{ text: `💤 疲勞 -${res.recovered}`, color: '#34d399', big: true }]);
    renderAll();
  };

  function showExpFloats(res) {
    if (!res || !res.success) return;
    const fl = [{ text: `✈️ ${res.exp.name} 歸來！`, color: '#38bdf8', big: true }];
    Object.entries(res.deltas || {}).forEach(([k, v]) => {
      fl.push({ text: `${STAT_LABELS[k]} +${v}`, color: STAT_COLORS[k] || '#6ee7b7', big: v >= 18 });
    });
    if (res.learnedSkill) fl.push({ text: `🌟 領悟「${res.learnedSkill.name}」！`, color: '#fde047', big: true });
    spawnRaisingFloats(fl);
  }

  window.uiExpedition = (expId) => {
    const res = engine.prepareExpedition(expId);
    if (!res || res.error) return;
    if (res.ambush && res.pending) {
      const opp = res.pending.ambushOpp;
      openModal(`
        <div class="card-title" style="font-size:17px;color:var(--gold);">⚔️ 海外修行突發事件：當地師範亂入踢館！</div>
        <p style="font-size:14px;">在前往「<b>${res.pending.exp.name}</b>」交流途中，當地強敵 <b>${opp.name}</b> 主動提出實戰切磋！</p>
        <div style="background:var(--panel2);border:1px solid var(--border);border-radius:9px;padding:10px;font-size:13px;">
          <div>🏆 <b>迎戰並獲勝</b>：本次修行 <b>100% 必學新招</b> ＋ <b>返還 50% 旅費</b> ＋ <b>能力額外 +22%</b> ＋ <b>名聲 +12</b>！</div>
          <div style="color:var(--red);margin-top:4px;">⚠️ <b>落敗風險</b>：若在踢館戰遭到 KO 會額外折損黃金期（戰中可棄權保命）。</div>
        </div>
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">
          <label style="display:flex;align-items:center;gap:7px;cursor:pointer;font-size:13px;color:var(--text);font-weight:700;">
            <input type="checkbox" ${settings.defaultAutoPilot?'checked':''} onchange="window.uiSetDefaultAutoPilot(this.checked)" style="width:17px;height:17px;accent-color:var(--accent);" />
            🤖 開場 AI 託管
          </label>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button onclick="window.uiExpeditionSkipAmbush()">🏃 禮貌婉拒</button>
            <button class="btn-gold" onclick="window.uiExpeditionFightAmbush()">⚔️ 接受踢館挑戰！</button>
          </div>
        </div>
      `);
      return;
    }
    stageBg = 'backgrounds/bg_expedition.jpg';
    stageSleep = false; stagePose = 'raise'; stageTimer = 2.6;
    showExpFloats(res);
    renderAll();
  };
  window.uiExpeditionSkipAmbush = () => {
    const p = engine.pendingExpedition;
    closeModal();
    if (!p) return;
    const res = engine.completeExpedition(p.expId, false, false, false);
    stageBg = 'backgrounds/bg_expedition.jpg'; stagePose = 'raise'; stageTimer = 2.6;
    showExpFloats(res);
    renderAll();
  };
  window.uiExpeditionFightAmbush = () => {
    const p = engine.pendingExpedition;
    if (!p) return;
    battleContext = 'expedition';
    startBattleView(p.ambushOpp);
  };

  window.uiBuyItem = (id) => {
    if (!engine.buyItem(id)) return;
    SFX.train();
    const idg = (SHIROSAKI_DATA.dialogues && SHIROSAKI_DATA.dialogues.items) || {};
    const iLine = pickShirosakiLine(idg[id] || idg.default);
    if (iLine) {
      shirosakiReact(iLine, id === 'trait_charm' ? 'fierce' : 'happy', 'raise', 2.8, 4.4);
    }
    renderAll();
  };

  window.uiOpenQuickItems = () => {
    if (isChoiceBlocked() || !engine.student) return;
    const usable = engine.items.filter(it => !it.notForSale && it.type !== 'recruit_boost');
    openModal(`
      <div class="card-title" style="font-size:17px;color:var(--purple);">🧪 快速使用道具（本月剩餘可用次數：${engine.monthlyItemsLeft}/2）</div>
      <div class="fac-grid">
        ${usable.map(it => {
          const cnt = engine.inventory[it.id] || 0;
          const cost = engine.getItemCost(it);
          return `
            <div class="fac-card">
              <div class="fac-head"><span>${it.name} <span class="tag tag-blue">持有 ${cnt}</span></span><span class="tag tag-gold">${cost} G${cost < it.cost ? ' (85折)' : ''}</span></div>
              <div style="font-size:12px;color:var(--muted);">${it.desc}</div>
              <div style="display:flex;gap:6px;margin-top:4px;">
                <button class="btn-green" onclick="window.uiUseItem('${it.id}');window.uiCloseModal();" ${(cnt<=0||engine.monthlyItemsLeft<=0)?'disabled':''}>使用</button>
                <button onclick="window.uiBuyItem('${it.id}');window.uiOpenQuickItems();" ${engine.gold < cost ? 'disabled' : ''}>順手買 1 個</button>
              </div>
            </div>`;
        }).join('')}
      </div>
      <div style="text-align:right;"><button onclick="window.uiCloseModal()">關閉</button></div>
    `);
  };

  window.uiUseItem = (id) => {
    const it = engine.items.find(x => x.id === id);
    if (!engine.useItem(id) || !it) return;
    const fl = [];
    if (it.fatigueDelta) fl.push({ text: `疲勞 ${it.fatigueDelta}`, color: '#34d399' });
    if (it.affinityDelta) fl.push({ text: `親密 ${it.affinityDelta > 0 ? '+' + it.affinityDelta : it.affinityDelta}`, color: '#f472b6' });
    if (it.bodyDelta) fl.push({ text: `體型 ${it.bodyDelta > 0 ? '+' + it.bodyDelta : it.bodyDelta}`, color: '#fbbf24' });
    if (fl.length) spawnRaisingFloats(fl);
    renderAll();
  };

  function renderTryOnBanner() {
    const el = document.getElementById('tryOnBanner');
    if (!el) return;
    const dBar = document.getElementById('drawerTryOnBar');
    if (!previewOutfit && !previewHair && previewHairColor === null) { el.classList.add('hidden'); if (dBar) dBar.classList.add('hidden'); return; }
    const hasTicket = (engine.inventory.style_ticket || 0) > 0;
    let label = '';
    let cost = 0;
    let actionWord = '確認購買';
    if (previewHairColor !== null) {
      const hc = (window.HAIR_COLOR_CATALOG || []).find(c => c.idx === previewHairColor);
      label = hc ? hc.name : `髮色#${previewHairColor}`;
      cost = hc ? hc.cost : 350;
      actionWord = '確認染髮';
    } else {
      const kind = previewOutfit ? 'outfit' : 'hair';
      const id = previewOutfit || previewHair;
      const def = (kind === 'outfit' ? engine.styleOutfits : engine.styleHairs).find(x => x.id === id);
      label = def ? def.name : id;
      cost = def ? def.cost : 0;
    }
    const costTxt = hasTicket ? '🎟️ 禮券免費' : `${cost} G`;
    el.classList.remove('hidden');
    el.innerHTML = `👀 試穿預覽「${label}」 <button class="btn-gold" style="padding:2px 8px;font-size:12px;" onclick="event.stopPropagation();window.uiBuyPreviewStyle()">${actionWord} (${costTxt})</button> <button style="padding:2px 8px;font-size:12px;" onclick="event.stopPropagation();window.uiCancelTryOn()">取消</button>`;
    if (dBar) {
      dBar.classList.remove('hidden');
      dBar.innerHTML = `<div style="display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap;width:100%;">
        <span style="font-weight:800;color:#fbcfe8;font-size:12.5px;">👀 試穿中：「${label}」</span>
        <span style="display:flex;gap:5px;">
          <button class="btn-gold" style="padding:4px 10px;font-size:12px;" onclick="window.uiBuyPreviewStyle()">🛒 ${actionWord} (${costTxt})</button>
          <button style="padding:4px 8px;font-size:12px;" onclick="window.uiCancelTryOn()">✕ 取消</button>
        </span>
      </div>`;
    }
  }
  function triggerStyleDualReaction(kind, id, s, hc, isTryOn) {
    const td = (SHIROSAKI_DATA.dialogues && SHIROSAKI_DATA.dialogues.tryOn) || {};
    if (kind === 'hairColor') {
      const cName = hc ? hc.name : '';
      vnSpeakerTxt = `🎨 ${s.name}（${isTryOn ? '染髮試色' : '換髮色'}）`;
      vnBodyTxt = (engine.getTryOnDialogue && engine.getTryOnDialogue('hairColor', String(id), s, { color: cName }))
        || (engine.getDialogueLine && engine.getDialogueLine('tryOn.hairColor', s, { color: cName }))
        || `「換成『${cName}』感覺整個人氣氛都不一樣了呢！」`;
      stageBubbleText = vnBodyTxt;
      stageBubbleTimer = 4.6;
      const colEntry = td.byColor && td.byColor[String(id)];
      if (colEntry) {
        const cLine = typeof colEntry === 'string' ? colEntry : (Array.isArray(colEntry) ? pickShirosakiLine(colEntry) : colEntry.line);
        const cExpr = (colEntry && !Array.isArray(colEntry) && colEntry.expr) ? colEntry.expr : 'happy';
        if (cLine) shirosakiReact(cLine, cExpr, 'idle', 2.8, 4.5);
      } else if (Number(id) === SHIROSAKI_APPEAR.hairColorIdx && td.twinningColor) {
        shirosakiReact(pickShirosakiLine(td.twinningColor), 'normal', 'idle', 2.8, 4.4);
      } else {
        const cLine = pickShirosakiLine(td.hairColor);
        if (cLine) shirosakiReact(cLine, 'happy', 'idle', 2.6, 4.2);
      }
      return;
    }
    vnSpeakerTxt = kind === 'hair'
      ? `💇 ${s.name}（${isTryOn ? '試戴髮型' : '換髮型'}）`
      : `👗 ${s.name}（${isTryOn ? '試穿服裝' : '換裝'}）`;
    vnBodyTxt = (engine.getTryOnDialogue && engine.getTryOnDialogue(kind, id, s))
      || (engine.getDialogueLine && engine.getDialogueLine('tryOn.outfit', s))
      || `「教練，這樣搭配好看嗎？」`;
    stageBubbleText = vnBodyTxt;
    stageBubbleTimer = 4.6;
    const itemEntry = (kind === 'outfit') ? (td.byOutfit && td.byOutfit[id]) : (td.byHair && td.byHair[id]);
    if (itemEntry) {
      const sLine = typeof itemEntry === 'string' ? itemEntry : (Array.isArray(itemEntry) ? pickShirosakiLine(itemEntry) : itemEntry.line);
      const sExpr = (itemEntry && !Array.isArray(itemEntry) && itemEntry.expr) ? itemEntry.expr : 'happy';
      if (sLine) shirosakiReact(sLine, sExpr, 'idle', 2.8, 4.5);
    } else if (kind === 'outfit' && id === SHIROSAKI_APPEAR.outfit && td.twinningOutfit) {
      shirosakiReact(pickShirosakiLine(td.twinningOutfit), 'normal', 'idle', 2.8, 4.4);
    } else if (kind === 'hair' && id === SHIROSAKI_APPEAR.hair && td.twinningHair) {
      shirosakiReact(pickShirosakiLine(td.twinningHair), 'normal', 'idle', 2.8, 4.4);
    } else {
      const tLine = pickShirosakiLine(kind === 'outfit' ? td.outfit : td.hair);
      if (tLine) shirosakiReact(tLine, 'happy', 'idle', 2.6, 4.2);
    }
  }
  window.uiTryOrEquipStyle = (kind, id) => {
    const s = engine.student;
    if (!s) return;
    const owned = kind === 'outfit' ? s.ownedOutfits : s.ownedHairs;
    if (owned.includes(id)) {
      const changed = (kind === 'outfit') ? (s.outfit !== id) : (s.hair !== id);
      previewOutfit = null; previewHair = null; previewHairColor = null;
      engine.buyOrEquipStyle(kind, id);
      if (changed) {
        SFX.train();
        triggerStyleDualReaction(kind, id, s, null, false);
      }
      renderTryOnBanner(); renderAll();
    } else {
      previewHairColor = null;
      if (kind === 'outfit') { previewOutfit = id; previewHair = null; }
      else { previewHair = id; previewOutfit = null; }
      stageBg = 'backgrounds/bg_shop_street.jpg';
      triggerStyleDualReaction(kind, id, s, null, true);
      renderTryOnBanner(); renderHub(); renderStageBadges();
    }
  };
  window.uiTryOrEquipHairColor = (colorIdx) => {
    const s = engine.student;
    if (!s) return;
    const idx = Number(colorIdx);
    const ownedCols = Array.isArray(s.ownedHairColors) ? s.ownedHairColors : [s.hairColorIdx || 0];
    const hc = (window.HAIR_COLOR_CATALOG || []).find(c => c.idx === idx);
    if (ownedCols.includes(idx)) {
      const changed = (s.hairColorIdx || 0) !== idx;
      previewOutfit = null; previewHair = null; previewHairColor = null;
      engine.buyOrEquipHairColor(idx);
      SFX.train();
      if (changed) {
        triggerStyleDualReaction('hairColor', String(idx), s, hc, false);
      }
      renderTryOnBanner(); renderAll();
    } else {
      previewOutfit = null; previewHair = null; previewHairColor = idx;
      stageBg = 'backgrounds/bg_shop_street.jpg';
      triggerStyleDualReaction('hairColor', String(idx), s, hc, true);
      renderTryOnBanner(); renderHub(); renderStageBadges();
    }
  };
  window.uiBuyPreviewStyle = () => {
    const bd = (SHIROSAKI_DATA.dialogues && SHIROSAKI_DATA.dialogues.buyStyle) || {};
    if (previewHairColor !== null) {
      if (engine.buyOrEquipHairColor(previewHairColor)) {
        SFX.train();
        const pLine = pickShirosakiLine(bd.paid);
        if (pLine) shirosakiReact(pLine, 'happy', 'raise', 2.8, 4.4);
        previewOutfit = null; previewHair = null; previewHairColor = null;
        renderTryOnBanner(); renderAll();
      }
      return;
    }
    const kind = previewOutfit ? 'outfit' : (previewHair ? 'hair' : null);
    const id = previewOutfit || previewHair;
    if (!kind || !id) return;
    const ticketsBefore = engine.inventory.style_ticket || 0;
    if (engine.buyOrEquipStyle(kind, id)) {
      SFX.train();
      const usedTicket = (engine.inventory.style_ticket || 0) < ticketsBefore;
      const bLine = pickShirosakiLine(usedTicket ? bd.voucher : bd.paid);
      if (bLine) {
        shirosakiReact(bLine, usedTicket ? 'hurt' : 'happy', usedTicket ? 'hurt' : 'raise', 2.8, 4.5);
      }
      previewOutfit = null; previewHair = null; previewHairColor = null;
      renderTryOnBanner(); renderAll();
    }
  };
  window.uiSetCodexTab = (sub) => { codexSubTab = sub; renderHub(); };
  window.uiCancelTryOn = () => { previewOutfit = null; previewHair = null; previewHairColor = null; renderTryOnBanner(); renderHub(); };

  window.uiClickStage = (topic, ev) => {
    if (!topic && ev && (isShirosakiSceneActive() || shirosaki.farewellTimer > 0) && shirosaki.lastBox) {
      const cv = document.getElementById('raisingCanvas');
      if (cv) {
        const r = cv.getBoundingClientRect();
        const cx = ev.clientX - r.left;
        const cy = ev.clientY - r.top;
        const b = shirosaki.lastBox;
        if (cx >= b.left && cx <= b.right && cy >= b.top && cy <= b.bottom) {
          pokeShirosaki();
          return;
        }
      }
    }
    if (!engine || !engine.student || battle || isChoiceBlocked()) return;
    const res = engine.interactWithStudent(topic || 'chat');
    if (!res) return;
    SFX.train();
    vnSpeakerTxt = `💬 ${engine.student.name}`;
    vnBodyTxt = res.line;
    stageBubbleText = res.line;
    stageBubbleTimer = 4.6;
    vnExprOverride = res.expr || 'happy';
    if (!res.already) spawnRaisingFloats([{ text: '💞 親密 +2', color: '#f472b6' }]);
    setTimeout(() => { vnExprOverride = null; }, 2200);
    renderAll();
  };

  window.uiSetAutoStance = (st) => {
    if (!battle) return;
    battle.setGutsStance(st);
    updateBattleStanceUI();
  };

  window.uiExportSaveCode = () => {
    const raw = engine.exportSaveState();
    const b64 = btoa(unescape(encodeURIComponent(raw)));
    prompt('請複製以下存檔碼妥善保存（可跨瀏覽器匯入）：', b64);
  };
  window.uiImportSaveCode = () => {
    const code = prompt('請貼上先前匯出的存檔碼：');
    if (!code) return;
    try {
      const jsonStr = decodeURIComponent(escape(atob(code.trim())));
      if (engine.importSaveState(jsonStr)) {
        saveProgress();
        closeModal();
        isTitleScreen = false;
        document.getElementById('titleScreen').classList.add('hidden');
        document.getElementById('appShell').classList.remove('hidden');
        renderAll();
        alert('✅ 存檔匯入成功！');
      } else { alert('❌ 存檔格式無效或版本不相容。'); }
    } catch (e) { alert('❌ 存檔碼解析失敗，請確認複製完整。'); }
  };

  window.uiStyle = (kind, id) => { engine.buyOrEquipStyle(kind, id); renderAll(); };

  let selectedMentorSkillIds = [];
  window.uiRenderMentorSkillPicker = () => {
    const box = document.getElementById('mentorSkillPickerBox');
    const selEl = document.getElementById('selMentor');
    if (!box || !selEl) return;
    const mentorId = selEl.value;
    const mentor = engine.mentors.find(m => m.id === mentorId);
    if (!mentor) { selectedMentorSkillIds = []; box.innerHTML = ''; return; }
    const chkEl = document.getElementById('chkInheritWep');
    const allowWepSkills = !chkEl || chkEl.checked;
    const limit = engine.getMentorInheritSkillLimit(mentor);
    const nextGen = (mentor.lineageGen || 1) + 1;
    const isEligible = (id) => {
      const d = engine.skillMap[id];
      return mentor.skills.some(ms => ms.id === id) && (allowWepSkills || !(d && d.weaponTag));
    };
    selectedMentorSkillIds = selectedMentorSkillIds.filter(isEligible).slice(0, limit);
    if (selectedMentorSkillIds.length < limit) {
      const sortedEligible = [...mentor.skills]
        .filter(ms => isEligible(ms.id) && !selectedMentorSkillIds.includes(ms.id))
        .sort((a, b) => b.lv - a.lv);
      for (const ms of sortedEligible) {
        if (selectedMentorSkillIds.length >= limit) break;
        selectedMentorSkillIds.push(ms.id);
      }
    }
    const hasWepSkills = mentor.skills.some(ms => {
      const d = engine.skillMap[ms.id];
      return !!(d && d.weaponTag);
    });
    box.innerHTML = `
      <div style="font-size:12px;color:var(--accent);margin-bottom:4px;">📘 <b>第 ${nextGen} 代自選繼承招式（最多選 ${limit} 招・已選 ${selectedMentorSkillIds.length}/${limit}）</b>：新招以「導師 Lv−2」繼承，撞招直接完整繼承原等級！</div>
      ${(!allowWepSkills && hasWepSkills) ? '<div style="font-size:11.5px;color:var(--gold);margin-bottom:4px;">🔒 未勾選「繼承武器特質」，已鎖定專武技並自動改選通用招（若要繼承專武技或新生本就同武器，勾選下方繼承武器即可）。</div>' : ''}
      <div style="display:flex;flex-wrap:wrap;gap:5px;">
        ${mentor.skills.map(ms => {
          const d = engine.skillMap[ms.id];
          const isWep = !!(d && d.weaponTag);
          const lockedByWep = !allowWepSkills && isWep;
          const picked = !lockedByWep && selectedMentorSkillIds.includes(ms.id);
          const inhLv = Math.max(1, (ms.lv || 1) - 2);
          const styleStr = lockedByWep
            ? 'opacity:0.4;cursor:not-allowed;'
            : (picked ? 'border-color:#b4690e;background:#d4891c;color:#fffdf5;font-weight:700;' : 'opacity:0.78;');
          const prefix = lockedByWep ? '🔒' : (picked ? '✅ ' : '');
          const wepTag = isWep ? (lockedByWep ? '[專武] ' : '⚔️') : '';
          return `<button type="button" ${lockedByWep ? 'disabled title="需勾選「繼承武器特質」才可選擇專武技"' : `onclick="window.uiToggleMentorSkill('${ms.id}')"`} style="padding:3px 8px;font-size:11.5px;${styleStr}">${prefix}${wepTag}${d?d.name:ms.id} (師Lv.${ms.lv}→Lv.${inhLv})</button>`;
        }).join('')}
      </div>
    `;
  };
  window.uiToggleMentorSkill = (skillId) => {
    const selEl = document.getElementById('selMentor');
    const mentor = selEl ? engine.mentors.find(m => m.id === selEl.value) : null;
    if (!mentor) return;
    const chkEl = document.getElementById('chkInheritWep');
    const allowWepSkills = !chkEl || chkEl.checked;
    const skDef = engine.skillMap[skillId];
    if (!allowWepSkills && skDef && skDef.weaponTag) return;
    const limit = engine.getMentorInheritSkillLimit(mentor);
    if (selectedMentorSkillIds.includes(skillId)) {
      selectedMentorSkillIds = selectedMentorSkillIds.filter(id => id !== skillId);
    } else {
      if (selectedMentorSkillIds.length >= limit) {
        selectedMentorSkillIds.shift();
      }
      selectedMentorSkillIds.push(skillId);
    }
    window.uiRenderMentorSkillPicker();
  };
  window.uiToggleSkillEquip = (idx) => {
    const res = engine.toggleSkillEquip(idx);
    if (res && res.error) { alert(res.error); return; }
    SFX.train();
    renderAll();
  };
  window.uiToggleSkillFocus = (idx) => {
    const res = engine.toggleSkillFocus(idx);
    if (res && res.error) { alert(res.error); return; }
    SFX.train();
    renderAll();
  };
  window.uiCoachSkill = (idx) => {
    const res = engine.coachSkill(idx);
    if (!res || res.error) { if (res && res.error) alert(res.error); return; }
    SFX.great();
    spawnRaisingFloats([{ text: `🎯 私教特訓！「${res.skillDef ? res.skillDef.name : ''}」Lv.${res.newLv}！`, color: '#fde047', big: true }]);
    renderAll();
  };
  window.uiRenewMentor = (mentorId) => {
    const m = engine.mentors.find(x => x.id === mentorId);
    const cost = engine.getMentorRenewCost(m);
    if (!m || cost === null) return;
    if (!confirm(`確定支付 ${cost.toLocaleString()} G，為導師「${m.name}」續約指導次數 +1 嗎？`)) return;
    const res = engine.renewMentor(mentorId);
    if (!res || res.error) { if (res && res.error) alert(res.error); return; }
    SFX.great();
    spawnRaisingFloats([{ text: `🏆 ${m.name} 續約 +1 次指導！`, color: '#fde047', big: true }]);
    renderAll();
  };
  window.uiExpandMentorSlot = (mentorId) => {
    const m = engine.mentors.find(x => x.id === mentorId);
    const cost = engine.getMentorSlotExpandCost(m);
    if (!m || cost === null) return;
    if (!confirm(`確定支付 ${cost.toLocaleString()} G，為導師「${m.name}」永久擴充招式傳承格 +1 招嗎？`)) return;
    const res = engine.expandMentorSkillSlot(mentorId);
    if (!res || res.error) { if (res && res.error) alert(res.error); return; }
    SFX.great();
    spawnRaisingFloats([{ text: `📘 ${m.name} 傳承格 +1 招！`, color: '#c084fc', big: true }]);
    renderAll();
  };
  window.uiWithdrawStudent = () => {
    if (!engine.student) return;
    const name = engine.student.name;
    if (!confirm(`確定讓「${name}」提前退學並重新招募嗎？\n（未滿 48 週且未通關 D 級：不會登錄導師，也不會累積血脈世代與畢業成就）`)) return;
    engine.withdrawCurrentStudent();
    stageBg = 'backgrounds/bg_dorm.jpg';
    stagePose = 'idle';
    stageSleep = false;
    renderAll();
  };
  window.uiTogglePreLock = (idx, inLobby) => {
    const sk = engine.student.skills[idx];
    if (!sk) return;
    sk.locked = !sk.locked;
    if (inLobby) showTournamentLobbyModal();
    else renderHub();
  };

  window.uiStartLeague = (id) => {
    const lg = engine.leagues.find(l => l.id === id);
    if (!lg) return;
    engine.startTournament(lg, false);
    showTournamentLobbyModal();
  };

  window.uiStartCup = (id) => {
    const cup = engine.specialCups.find(c => c.id === id);
    if (!cup) return;
    engine.startTournament(cup, true);
    showTournamentLobbyModal();
  };

  window.uiLaunchMatch = () => {
    const opp = engine.getCurrentTournamentOpponent();
    if (!opp) return;
    battleContext = 'tournament';
    startBattleView(opp);
  };

  window.uiSetStance = (st) => { if (battle) { battle.setGutsStance(st); updateBattleStanceUI(); } };
  window.uiSetTendency = (m) => { if (battle) { battle.setCommandTendency(m); updateBattleStanceUI(); } };

  window.uiHoldMove = (dir) => {
    if (!battle || battle.finished) return;
    if (dir !== 0 && battle.autoControl) { battle.setAutoControl(false); updateBattleStanceUI(); }
    battle.setManualMove(dir);
    const bb = document.getElementById('btnMoveBack'), bf = document.getElementById('btnMoveFwd');
    if (bb) bb.classList.toggle('holding', dir === -1);
    if (bf) bf.classList.toggle('holding', dir === 1);
  };
  window.uiCastPlayerSkill = (idx) => {
    if (!battle || battle.finished) return;
    if (battle.autoControl) { battle.setAutoControl(false); updateBattleStanceUI(); }
    if (battle.triggerPlayerSkill(idx)) {
      lastBattleBand = '';
      renderBattleSkills();
    }
  };

  window.uiBattleSideTab = (tab) => {
    const logEl = document.getElementById('battleLogBox');
    const intEl = document.getElementById('battleCompareStrip');
    const bLog = document.getElementById('btnSideLog');
    const bInt = document.getElementById('btnSideIntel');
    if (tab === 'intel') {
      logEl.classList.add('hidden'); intEl.classList.remove('hidden');
      bInt.classList.add('btn-primary'); bLog.classList.remove('btn-primary');
    } else {
      intEl.classList.add('hidden'); logEl.classList.remove('hidden');
      bLog.classList.add('btn-primary'); bInt.classList.remove('btn-primary');
    }
  };

  window.uiToggleAutoPilot = () => {
    if (!battle) return;
    battle.setAutoControl(!battle.autoControl);
    updateBattleStanceUI();
  };
  function syncHeldMoveKeys() {
    const left = heldKeys.has('a') || heldKeys.has('arrowleft');
    const right = heldKeys.has('d') || heldKeys.has('arrowright');
    const face = (battle && battle.fighters && battle.fighters.player && battle.fighters.player.facing) || 1;
    if (left && !right) window.uiHoldMove(-face);
    else if (right && !left) window.uiHoldMove(face);
    else window.uiHoldMove(0);
  }
  window.addEventListener('keydown', (ev) => {
    if (!battle || battle.finished) return;
    const k = ev.key.toLowerCase();
    if (['a','arrowleft','d','arrowright'].includes(k)) { heldKeys.add(k); syncHeldMoveKeys(); }
    else if (ev.key >= '1' && ev.key <= '9') window.uiCastPlayerSkill(parseInt(ev.key, 10) - 1);
  });
  window.addEventListener('keyup', (ev) => {
    const k = ev.key.toLowerCase();
    if (['a','arrowleft','d','arrowright'].includes(k)) { heldKeys.delete(k); if (battle) syncHeldMoveKeys(); }
  });

  window.uiShove = () => { if (battle) battle.triggerPlayerShove(); };
  let mobileBattleIntelOpen = false;
  window.uiToggleMobileBattleIntel = (forceState) => {
    mobileBattleIntelOpen = (typeof forceState === 'boolean') ? forceState : !mobileBattleIntelOpen;
    const panel = document.querySelector('#battleView .battle-side-panel');
    const btn = document.getElementById('btnMobileBattleIntel');
    if (panel) panel.classList.toggle('mobile-intel-open', mobileBattleIntelOpen);
    if (btn) btn.classList.toggle('btn-primary', mobileBattleIntelOpen);
  };
  window.uiSurrender = () => {
    if (!battle || battle.finished) return;
    if (!confirm('確定要棄權本場比賽嗎？（可避免遭 KO 折損黃金期）')) return;
    battle.surrenderPlayer();
  };
  window.uiBattleToggleSkill = (idx) => {
    if (!battle) return;
    battle.toggleSkillLock(idx);
    renderBattleSkills();
    window.uiBattleSideTab('intel');
    renderBattleCompareStrip();
  };

  window.uiFinishBattle = () => {
    if (!battle) return;
    const winner = battle.winner;
    const wasKO = !battle.surrendered && battle.finishReason.includes('KO');
    const enemyFighter = battle.fighters && battle.fighters.enemy;
    const rivalDef = (enemyFighter && enemyFighter.isRival && engine.rivals)
      ? engine.rivals.find(r => r.id === enemyFighter.id)
      : null;
    const tipEl = document.getElementById('battleNewbieTip');
    if (tipEl) tipEl.remove();
    if (typeof window.uiToggleMobileBattleIntel === 'function') window.uiToggleMobileBattleIntel(false);
    if (battleRaf) { cancelAnimationFrame(battleRaf); battleRaf = null; }
    battle = null;
    if (battleContext === 'spar') {
      document.getElementById('battleView').classList.add('hidden');
      document.getElementById('raisingView').classList.remove('hidden');
      stageBg = 'backgrounds/bg_ceremony.jpg'; stageTimer = 2.0;
      vnSpeakerTxt = '⚔️ 友誼切磋結束';
      vnBodyTxt = winner === 'player' ? '「太厲害了！竟然正面贏過歷代前輩導師了！」' : '「前輩果然好強…這場切磋學到好多經驗！（不消耗週數與疲勞）」';
      renderAll();
      updateSceneBgm();
      return;
    }
    if (battleContext === 'expedition' && engine.pendingExpedition) {
      document.getElementById('battleView').classList.add('hidden');
      document.getElementById('raisingView').classList.remove('hidden');
      const p = engine.pendingExpedition;
      const res = engine.completeExpedition(p.expId, true, winner === 'player', wasKO);
      stageBg = 'backgrounds/bg_expedition.jpg'; stagePose = winner === 'player' ? 'raise' : 'hurt'; stageTimer = 2.6;
      showExpFloats(res);
      renderAll();
      updateSceneBgm();
      return;
    }

    if (rivalDef) {
      const rivalLine = (winner === 'player') ? rivalDef.winQuote : rivalDef.loseQuote;
      if (rivalLine) {
        lastRivalPostQuote = { name: rivalDef.name, line: rivalLine, won: winner === 'player' };
      }
    }
    const rec = engine.recordTournamentMatch(winner, wasKO);
    if (rec && !rec.tournamentFinished) {
      showTournamentLobbyModal();
    } else if (rec && rec.tournamentFinished) {
      document.getElementById('battleView').classList.add('hidden');
      document.getElementById('raisingView').classList.remove('hidden');
      if (rec.place === 1) { stageBg = 'backgrounds/bg_ceremony.jpg'; stageTimer = 3.0; }
      else { stageBg = 'backgrounds/bg_dorm.jpg'; stagePose = 'idle'; stageSleep = false; }
      updateSceneBgm();
      const rivalPostHtml = lastRivalPostQuote
        ? `<div style="background:rgba(244,197,83,0.12);border:1px solid rgba(244,197,83,0.45);border-radius:9px;padding:8px 12px;font-size:13px;"><b style="color:var(--gold);">🎭 ${lastRivalPostQuote.name}：</b>${lastRivalPostQuote.line}</div>`
        : '';
      if (lastRivalPostQuote) {
        vnSpeakerTxt = `🎭 ${lastRivalPostQuote.name}`;
        vnBodyTxt = lastRivalPostQuote.line;
      }
      lastRivalPostQuote = null;
      openModal(`
        <div class="card-title" style="font-size:18px;color:var(--gold);">🏆 賽事最終結算（第 ${rec.place} 名）</div>
        ${rivalPostHtml}
        <div style="background:var(--panel2);border:1px solid var(--border);border-radius:10px;padding:12px;font-size:14px;line-height:1.7;">
          ${rec.summary.map(x => `<div>• ${x}</div>`).join('')}
        </div>
        <div style="text-align:right;"><button class="btn-primary" onclick="window.uiCloseAndRefresh()">返回學園</button></div>
      `);
    }
    renderTopBar();
    renderStudentCard();
    renderDrawerMiniHud();
    renderWeeklyLog();
  };

  window.uiCloseAndRefresh = () => { closeModal(); renderAll(); };


  window.uiSparMentor = (mentorId) => {
    if (!engine.student) return;
    const m = engine.mentors.find(x => x.id === mentorId);
    if (!m) return;
    battleContext = 'spar';
    const opp = JSON.parse(JSON.stringify(m));
    opp.title = `前輩導師・友誼模擬賽`;
    opp.affinity = 75; opp.mood = 65; opp.bodyType = 50;
    startBattleView(opp);
  };

  window.uiGraduate = () => {
    if (!engine.student) return;
    if (!engine.canGraduateAsMentor(engine.student)) {
      alert('須在校滿 48 週（1 年）、黃金期結束，或至少通關 D 級聯賽，才可正式畢業登錄導師！\n若想直接換人，請使用「提前退學重招」。');
      return;
    }
    const sSnap = JSON.parse(JSON.stringify(engine.student));
    const mentor = engine.graduateCurrentStudent();
    if (!mentor || mentor.error) { if (mentor && mentor.error) alert(mentor.error); return; }
    SFX.victory();
    stageBg = 'backgrounds/bg_ceremony.jpg';
    drawerOpen = false; syncDrawerDOM();
    openModal(`
      <div style="text-align:center;display:flex;flex-direction:column;align-items:center;gap:10px;padding:6px;">
        <div style="font-size:12px;color:var(--pink);letter-spacing:2px;font-weight:800;">MAGIC ACADEMY GRADUATION CERTIFICATE</div>
        <div style="font-size:26px;font-weight:900;color:var(--gold);">✦ 魔導學園・畢業生涯紀念證書</div>
        <div style="display:grid;grid-template-columns:160px 1fr;gap:16px;align-items:center;width:100%;max-width:680px;background:var(--panel2);border:2px solid var(--gold);border-radius:14px;padding:14px;text-align:left;">
          <div style="width:150px;height:186px;border-radius:10px;overflow:hidden;border:1px solid var(--border);background:#1b1730;"><canvas id="gradCertCanvas" width="150" height="186"></canvas></div>
          <div style="display:flex;flex-direction:column;gap:6px;font-size:13.5px;">
            <div style="font-size:20px;font-weight:900;color:var(--text);">${sSnap.name} <span class="tag tag-gold">${mentor.leagueRank} 級畢業生</span></div>
            <div style="color:var(--muted);">性格：${sSnap.personality}｜特質：${sSnap.traitName}｜在校 <b>${sSnap.ageWeeks} 週</b></div>
            <div style="color:var(--green);font-weight:700;">生涯通過階級：<b>${sSnap.clearedRanks.length ? sSnap.clearedRanks.join(' → ') : '初級實習'}</b>｜第 <b>${sSnap.lineageGen || 1}</b> 代血脈</div>
            <div class="mini-stat-grid" style="margin-top:4px;">
              ${Object.keys(STAT_LABELS).map(k=>`<div class="mini-stat"><div style="font-size:10.5px;color:var(--muted);">${STAT_LABELS[k]}</div><b>${sSnap.stats[k]}</b></div>`).join('')}
            </div>
            <div style="font-size:12px;color:var(--gold);font-weight:700;margin-top:2px;">已登錄為免費導師（可免費指導 <b>3 屆</b>新生，並傳承血脈與招式）</div>
          </div>
        </div>
        <button class="btn-gold" style="font-size:15px;padding:10px 24px;" onclick="window.uiCloseModal();window.uiOpenDrawer('mentors');renderAll();">收下證書・前往招募下一屆新生</button>
      </div>
    `);
    requestAnimationFrame(() => {
      const cv = document.getElementById('gradCertCanvas');
      if (!cv) return;
      const ctx = cv.getContext('2d');
      const bg = getImg('backgrounds/bg_ceremony.jpg');
      if (bg) ctx.drawImage(bg, 0, 0, cv.width, cv.height);
      drawDollOnCtx(ctx, sSnap, 'raise', 'happy', 75, 174, 0.34, 1, sSnap.traitWeapon, false, 0);
    });
  };

  window.uiOpenRecruit = (tier) => {
    const p = engine.getRecruitPricing()[tier];
    if (tier !== 'free') {
      if (engine.gold < p.cost) return;
      if (!confirm(`開啟「${tier==='gold'?'黃金名門':'白銀推薦'}」將直接支付勘察費 ${p.cost.toLocaleString()} G（須從 3 位候選中擇一錄取），確定開啟嗎？`)) return;
      engine.gold -= p.cost;
      if ((engine.inventory.trait_charm || 0) > 0) engine.inventory.trait_charm--;
      renderTopBar();
    }
    recruitRerollsLeft = 2;
    recruitRerollCount = 0;
    showRecruitModal(tier);
  };


  function updateBattleSpeedUI() {
    [1, 2, 4].forEach(sp => {
      const b = document.getElementById('btnSpd' + sp);
      if (b) b.classList.toggle('btn-primary', battleSpeed === sp);
    });
  }
  window.uiSetBattleSpeed = (sp) => { battleSpeed = sp; updateBattleSpeedUI(); };
  window.uiQuickSettleBattle = () => {
    if (!battle || battle.finished) return;
    let guard = 0;
    while (!battle.finished && guard < 2500) {
      battle.step(0.05);
      battle.consumeEvents();
      guard++;
    }
    document.getElementById('battleLogBox').innerHTML = battle.logs.map(formatBattleLogLine).join('');
    document.getElementById('btnBattleDone').classList.remove('hidden');
    const qb = document.getElementById('btnQuickBattle'); if (qb) qb.disabled = true;
  };

  window.uiTitleNewGame = () => {
    isTitleScreen = false;
    isOpeningStarterPick = true;
    document.getElementById('titleScreen').classList.add('hidden');
    document.getElementById('appShell').classList.remove('hidden');
    engine.resetGame(true); // 3,000 G, wait for player to pick 1 of 3 starter!
    renderTopBar();
    renderStudentCard();
    renderDrawerMiniHud();
    renderWeeklyLog();
    recruitRerollsLeft = 2;
    recruitRerollCount = 0;
    showRecruitModal('free');
  };

  window.uiRerollRecruit = () => {
    const tier = pendingRecruitTier || 'free';
    const rc = engine.getRecruitRerollCost(tier, recruitRerollCount);
    if (rc > 0) {
      if (engine.gold < rc) return;
      engine.gold -= rc;
      engine._log(`🎲 支付 ${rc.toLocaleString()} G 重刷新一輪「${tier==='gold'?'黃金':'白銀'}」招募候選名單（第 ${recruitRerollCount + 1} 次）！`);
      renderTopBar();
      renderWeeklyLog();
    }
    recruitRerollCount++;
    showRecruitModal(tier);
  };

  window.uiTitleLoadGame = () => {
    window.uiOpenSaveSlots(true);
  };
  window.uiOpenSaveSlots = (fromTitle) => {
    if (!fromTitle && isChoiceBlocked()) return;
    const autoD = readSlotSummary(SAVE_KEY);
    const renderSlotRow = (label, key, allowSave) => {
      const d = readSlotSummary(key);
      const timeStr = (d && d._savedAt) ? d._savedAt : '';
      const info = d
        ? `第 ${d.year} 年 ${d.month} 月 第 ${d.week} 週｜學生「<b style="color:var(--gold);">${d.student ? d.student.name : '待招募'}</b>」｜資金 ${Number(d.gold).toLocaleString()} G｜導師 ${(d.mentors||[]).length} 位${timeStr ? `｜<span style="color:var(--muted);">${timeStr}</span>` : ''}`
        : '<span style="color:var(--muted);">— 空存檔槽 —</span>';
      return `
        <div class="fac-card" style="border-color:${d?'var(--accent)':'var(--border)'};">
          <div class="fac-head">
            <span>${label}</span>
            <div style="display:flex;gap:6px;">
              ${allowSave && !fromTitle ? `<button class="btn-green" style="padding:3px 10px;font-size:12.5px;" onclick="window.uiSaveToSlot('${key}')">覆寫儲存</button>` : ''}
              <button class="btn-primary" style="padding:3px 10px;font-size:12.5px;" onclick="window.uiLoadFromSlot('${key}')" ${d?'':'disabled'}>讀取</button>
              ${d && allowSave ? `<button class="btn-danger" style="padding:3px 8px;font-size:12px;" onclick="window.uiDeleteSlot('${key}', ${!!fromTitle})">刪除</button>` : ''}
            </div>
          </div>
          <div style="font-size:12.5px;color:var(--text);">${info}</div>
        </div>`;
    };
    openModal(`
      <div class="card-title" style="font-size:18px;color:var(--accent);">存檔與讀檔管理（自動存檔 ＋ 3 個手動存檔槽）</div>
      ${renderSlotRow('自動存檔（AUTO）', SAVE_KEY, false)}
      ${renderSlotRow('手動存檔槽 1', MANUAL_SLOT_KEYS[0], true)}
      ${renderSlotRow('手動存檔槽 2', MANUAL_SLOT_KEYS[1], true)}
      ${renderSlotRow('手動存檔槽 3', MANUAL_SLOT_KEYS[2], true)}
      <div style="display:flex;justify-content:space-between;align-items:center;margin-top:4px;">
        <div style="display:flex;gap:6px;">
          ${!fromTitle ? '<button onclick="window.uiExportSaveCode()">匯出存檔碼</button>' : ''}
          <button onclick="window.uiImportSaveCode()">匯入存檔碼</button>
        </div>
        <button onclick="window.uiCloseModal()">關閉</button>
      </div>
    `);
  };
  window.uiSaveToSlot = (key) => {
    if (!engine || engine.activeTournament) { alert('請在非比賽中進行手動存檔！'); return; }
    try {
      const obj = JSON.parse(engine.exportSaveState());
      const now = new Date();
      obj._savedAt = `${now.getMonth()+1}/${now.getDate()} ${String(now.getHours()).padStart(2,'0')}:${String(now.getMinutes()).padStart(2,'0')}`;
      localStorage.setItem(key, JSON.stringify(obj));
      SFX.train();
      window.uiOpenSaveSlots(false);
    } catch(e) { alert('存檔失敗（瀏覽器空間不足或受限）。'); }
  };
  window.uiLoadFromSlot = (key) => {
    const raw = localStorage.getItem(key);
    if (!raw || !engine.importSaveState(raw)) { alert('讀取存檔失敗！'); return; }
    closeModal();
    isTitleScreen = false;
    isOpeningStarterPick = false;
    drawerOpen = false;
    stageBg = 'backgrounds/bg_dorm.jpg';
    stagePose = 'idle';
    stageSleep = false;
    document.getElementById('titleScreen').classList.add('hidden');
    document.getElementById('appShell').classList.remove('hidden');
    syncDrawerDOM();
    renderAll();
  };
  window.uiDeleteSlot = (key, fromTitle) => {
    if (!confirm('確定要刪除此存檔槽嗎？')) return;
    try { localStorage.removeItem(key); } catch(e) {}
    if (fromTitle) refreshTitleScreenInfo();
    updateSceneBgm('title');
    window.uiOpenSaveSlots(fromTitle);
  };

  window.uiBackToTitle = () => {
    saveProgress();
    isTitleScreen = true;
    document.getElementById('appShell').classList.add('hidden');
    document.getElementById('titleScreen').classList.remove('hidden');
    refreshTitleScreenInfo();
    updateSceneBgm('title');
  };

  
  window.uiOpenGuide = () => {
    openModal(`
      <div class="card-title" style="font-size:18px;color:var(--gold);">魔導學園入學手冊（規則指南）</div>
      <div style="display:flex;flex-direction:column;gap:10px;font-size:13.5px;line-height:1.65;max-height:66vh;overflow-y:auto;padding-right:4px;">
        <div class="fac-card">
          <div style="font-weight:800;color:var(--accent);margin-bottom:4px;">1. 賽程、黃金期與經營底線</div>
          <ul style="margin:0;padding-left:18px;color:var(--text);">
            <li>每個月固定 <b>4 週</b>：月初選擇本月伙食並進行談話，每月第 4 週開放<b>公式聯賽</b>，其餘週次可安排訓練、休息、海外修行或特殊盃賽。</li>
            <li>每位學生都有有限的<b>競技黃金期</b>；長期高疲勞過勞或在比賽中遭到 KO 都會造成額外消耗，適時休息與善用恢復道具能讓巔峰維持更久。</li>
            <li><b>破產即 GAME OVER</b>：務必控管伙食、招募與海外修行的開支，保持學園營運資金為正數。</li>
          </ul>
        </div>
        <div class="fac-card">
          <div style="font-weight:800;color:var(--green);margin-bottom:4px;">2. 八圍能力、設施升級與日常互動</div>
          <ul style="margin:0;padding-left:18px;color:var(--text);">
            <li>八圍包含 <b>HP、物攻、物防、魔攻、魔防、命中、迴避、智力</b>；訓練分為 8 項基礎輕訓與 6 項高回報重訓，會影響疲勞、情緒與體型。</li>
            <li><b>設施升級不可花錢購買</b>：唯有在聯賽奪冠時會觸發機率升級（未升級會持續累積保底機率），升級後的設施等級<b>永久保留給後續世代</b>！</li>
            <li>點擊主舞台角色閒聊、調整伙食與傾聽每月談話，能增進親密度並逐步摸清每位學生的個性與成長節奏。</li>
          </ul>
        </div>
        <div class="fac-card">
          <div style="font-weight:800;color:var(--pink);margin-bottom:4px;">3. 橫向 2D 距離制戰鬥與招式熟練</div>
          <ul style="margin:0;padding-left:18px;color:var(--text);">
            <li>採 <b>60 秒限時制</b>，KO 對手即勝，時間到則依雙方剩餘 HP 比例判定勝負。</li>
            <li>戰場分為<b>近／中／遠</b>三種距離；預設自動選招，戰鬥中可<b>單擊招式按鈕即時封鎖／解鎖</b>，並下達拉近／拉遠的距離指揮（服從度受性格與親密度影響），也可隨時切換手動操控。</li>
            <li><b>智力</b>會影響體力（Guts）回復、異常狀態抗性、走神機率與主動搶佔有利距離的意識。</li>
            <li>每招具有<b>固定傷害／命中階級</b>；提升招式熟練度（Lv.1～10）可獲得細微實戰補正、提高畢業繼承效益，也能開啟更高階的修行與覺醒契機。</li>
          </ul>
        </div>
        <div class="fac-card">
          <div style="font-weight:800;color:var(--purple);margin-bottom:4px;">4. 招募、武器特質與免費 3 次導師繼承</div>
          <ul style="margin:0;padding-left:18px;color:var(--text);">
            <li><b>免費招募</b>主打無武器常態角（可免費無限重刷）；<b>白銀／黃金招募</b>有機會出現自帶<b>武器特質</b>的稀有人才（附小額費用可無限重刷），且武器外觀與物魔屬性完全脫鉤！</li>
            <li>武器特質角入學即自帶「初階物理＋初階魔法」雙武器技；將兩招初階技皆磨練至 <b>Lv.5</b> 以上時，將觸發專屬事件領悟<b>進階武器奧義</b>！</li>
            <li>畢業的學生會成為<b>免費導師（每位限指導 3 屆新生）</b>，於新生入學時一次完成底蘊、指定招式（若新生已有同招則直接繼承熟練度）與武器特質繼承。</li>
          </ul>
        </div>
      </div>
      <div style="display:flex;justify-content:flex-end;margin-top:8px;">
        <button class="btn-primary" onclick="window.uiCloseModal()">我明白了</button>
      </div>
    `);
  };

  window.uiOpenSettings = () => {
    openModal(`
      <div class="card-title" style="font-size:17px;color:var(--accent);">遊戲設定（SETTINGS）</div>
      <div style="display:flex;flex-direction:column;gap:12px;font-size:14px;">
        <div style="display:flex;justify-content:space-between;align-items:center;">
          <span>預設戰鬥倍速</span>
          <div style="display:flex;gap:6px;">
            <button class="${settings.battleSpeed===1?'btn-primary':''}" onclick="window.uiSetSetting('battleSpeed',1)">1x 標準</button>
            <button class="${settings.battleSpeed===2?'btn-primary':''}" onclick="window.uiSetSetting('battleSpeed',2)">2x 加速</button>
            <button class="${settings.battleSpeed===4?'btn-primary':''}" onclick="window.uiSetSetting('battleSpeed',4)">4x 超快</button>
          </div>
        </div>
        <label style="display:flex;justify-content:space-between;align-items:center;">
          <span>戰鬥預設開啟 AI 託管（自動走位選招）</span>
          <input type="checkbox" ${settings.defaultAutoPilot?'checked':''} onchange="window.uiSetSetting('defaultAutoPilot',this.checked)" />
        </label>
        <label style="display:flex;justify-content:space-between;align-items:center;">
          <span>大招／暴擊頭像特寫 Cut-in</span>
          <input type="checkbox" ${settings.showCutIn?'checked':''} onchange="window.uiSetSetting('showCutIn',this.checked)" />
        </label>
        <label style="display:flex;justify-content:space-between;align-items:center;">
          <span>戰鬥與育成合成音效（Web Audio）</span>
          <input type="checkbox" ${settings.sfxEnabled?'checked':''} onchange="window.uiSetSetting('sfxEnabled',this.checked)" />
        </label>
        <label style="display:flex;justify-content:space-between;align-items:center;">
          <span>場景背景音樂（BGM）</span>
          <input type="checkbox" ${settings.bgmEnabled?'checked':''} onchange="window.uiSetSetting('bgmEnabled',this.checked)" />
        </label>
        <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;">
          <span>音樂音量（${Math.round((settings.bgmVolume ?? 0.45) * 100)}%）</span>
          <input type="range" min="0" max="100" value="${Math.round((settings.bgmVolume ?? 0.45) * 100)}" style="width:140px;" oninput="window.uiSetBgmVolume(this.value/100)" />
        </div>
        <label style="display:flex;justify-content:space-between;align-items:center;">
          <span>暴擊與重擊畫面震動</span>
          <input type="checkbox" ${settings.screenShake?'checked':''} onchange="window.uiSetSetting('screenShake',this.checked)" />
        </label>
        <label style="display:flex;justify-content:space-between;align-items:center;">
          <span>自動存檔（localStorage）</span>
          <input type="checkbox" ${settings.autoSave?'checked':''} onchange="window.uiSetSetting('autoSave',this.checked)" />
        </label>
      </div>
      <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:4px;">
        <button onclick="window.uiExportSaveCode()">匯出存檔碼</button>
        <button onclick="window.uiImportSaveCode()">匯入存檔碼</button>
      </div>
      <div style="display:flex;justify-content:space-between;margin-top:8px;">
        <button class="btn-danger" onclick="window.uiHardReset()">清除存檔並重開</button>
        <button class="btn-primary" onclick="window.uiCloseModal()">完成關閉</button>
      </div>
    `);
  };
  window.uiToggleSfx = () => { settings.sfxEnabled = !settings.sfxEnabled; saveSettings(); renderTopBar(); };
  window.uiSetDefaultAutoPilot = (flag) => {
    settings.defaultAutoPilot = !!flag;
    saveSettings();
  };
  window.uiToggleBgm = () => { settings.bgmEnabled = !settings.bgmEnabled; saveSettings(); syncBgmSettings(); renderTopBar(); };
  window.uiSetBgmVolume = (v) => { settings.bgmVolume = clamp(Number(v), 0, 1); saveSettings(); BGM.setVolume(settings.bgmVolume); };
  window.uiSetSetting = (k, v) => {
    settings[k] = v;
    if (k === 'battleSpeed') battleSpeed = v;
    if (k === 'bgmEnabled' || k === 'bgmVolume') syncBgmSettings();
    if (k === 'bgmEnabled' || k === 'sfxEnabled') renderTopBar();
    saveSettings();
    window.uiOpenSettings();
  };

  window.uiConfirmRecruit = (idx) => {
    const cand = recruitCandidates[idx];
    if (!cand) return;
    // Fee already charged upfront when opening paid recruit!
    const selEl = document.getElementById('selMentor');
    const chkEl = document.getElementById('chkInheritWep');
    const mentorId = selEl ? selEl.value : null;
    const inheritWep = chkEl ? chkEl.checked : false;
    const mentorObj = mentorId ? engine.mentors.find(m => m.id === mentorId) : null;
    if (inheritWep && mentorObj && mentorObj.traitWeapon && cand.traitWeapon && cand.traitWeapon !== mentorObj.traitWeapon) {
      const ok = confirm(
        `⚠️ 武器特質覆蓋提醒：\n` +
        `這名新生原本擁有【${cand.traitName}】，但目前勾選了繼承導師「${mentorObj.name}」的【${mentorObj.traitName}】。\n` +
        `若繼承成功（高機率），將會覆蓋掉新生原本的武器特質！\n\n` +
        `確定要繼續嗎？（點「取消」可回去取消勾選繼承武器）`
      );
      if (!ok) return;
    }

    const customNameEl = document.getElementById('candName_' + idx);
    const customName = customNameEl ? customNameEl.value : cand.name;
    engine.recruitStudent(cand, mentorId || null, inheritWep, customName, selectedMentorSkillIds);
    vnSpeakerTxt = `🌸 新生入學・${engine.student.name}`;
    vnBodyTxt = (engine.getDialogueLine && engine.getDialogueLine('intro', engine.student))
      || `「教練你好！我是 ${engine.student.name}（${engine.student.personality}），以後請多多指教！」`;
    isOpeningStarterPick = false;
    closeModal();
    activeTab = 'train';
    if (!engine.monthlyMealChosen) engine._prepareMonthlyMeeting(true);
    renderAll();
  };

  window.uiRestart = () => {
    closeModal();
    try { localStorage.removeItem(SAVE_KEY); } catch(e) {}
    engine.resetGame();
    renderAll();
  };
  window.uiHardReset = () => {
    if (confirm('確定要清除自動存檔並重新開學嗎？')) window.uiRestart();
  };
};
