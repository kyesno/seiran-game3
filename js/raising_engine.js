// js/raising_engine.js v5.0
// - Calibrated 1st-gen growth curve (~250-300 avg stats, wins D, contests C)
// - State-based Mood x 6 Personalities (low mood / low affinity not always bad!)
// - BodyType impacts training success (slim fails power, heavy fails agility)
// - Hidden Favorite State / Wish List -> Resonance Awakening Events (Tier 1 & Tier 2)
// - Monthly Week 1 Manual Meal Selection (7 meals incl. 30G toast crust) + Monthly Talk
// - Monthly Calendar: Week 4 Official Leagues (4-player Round-Robin / 4-elim / 8-elim) + Special Seasonal Cups (Week 2)
// - 4-Week Overseas Exchange Expeditions (learn new skills + stat surge)
// - Hidden initial info unlocked via Affinity + Full Graduate Mentor Stat/Skill Inspection
(function(global) {
  'use strict';

  const STAT_KEYS = ['hp', 'patk', 'pdef', 'matk', 'mdef', 'hit', 'eva', 'int'];
  const RANK_ORDER = ['E', 'D', 'C', 'B', 'A', 'S'];
  // Strong talent differentiation (E 0.45x .. S 1.95x)
  const GROWTH_RANK_MULT = { E: 0.50, D: 0.72, C: 0.95, B: 1.20, A: 1.48, S: 1.75 };

  const MOOD_STATES = [
    { id: 'depressed', max: 19,  label: '陰鬱低迷', color: '#64748b', icon: '🌧️' },
    { id: 'calm',      max: 39,  label: '沉靜冷淡', color: '#38bdf8', icon: '🌙' },
    { id: 'steady',    max: 64,  label: '平穩日常', color: '#34d399', icon: '☁️' },
    { id: 'upbeat',    max: 84,  label: '高昂積極', color: '#fbbf24', icon: '☀️' },
    { id: 'hyped',     max: 100, label: '亢奮過熱', color: '#f97316', icon: '🔥' }
  ];

  const PERSONALITIES = [
    {
      key: 'calm_aloof', name: '冷靜孤傲', obedience: 0.66, moodResist: 0.55, giftChance: 0.22,
      idealMoods: ['calm', 'steady'], badMoods: ['hyped'],
      desc: '喜歡「沉靜／平穩」，亢奮過熱反而失常；低親密也冷靜高命中，擅長遠距存氣。'
    },
    {
      key: 'timid_cautious', name: '膽小謹慎', obedience: 0.88, moodResist: 0.95, giftChance: 0.28,
      idealMoods: ['steady'], badMoods: ['depressed', 'hyped'],
      desc: '在「平穩日常」最安心；體型過壯 (>68) 會格格不入降穩定度，偏好輕盈標準體型。'
    },
    {
      key: 'hot_blooded', name: '熱血直率', obedience: 0.78, moodResist: 1.05, giftChance: 0.35,
      idealMoods: ['upbeat', 'hyped'], badMoods: ['depressed'],
      desc: '越「高昂／亢奮」訓練與戰鬥越猛！喜歡厚實強壯體型，愛進取貼臉。'
    },
    {
      key: 'diligent', name: '認真守紀', obedience: 0.92, moodResist: 0.65, giftChance: 0.32,
      idealMoods: ['steady', 'upbeat'], badMoods: ['depressed'],
      desc: '指令服從度最高，照表操課穩定成長。'
    },
    {
      key: 'free_spirit', name: '叛逆自由', obedience: 0.54, moodResist: 1.15, giftChance: 0.42,
      idealMoods: ['calm', 'hyped'], badMoods: [],
      desc: '討厭平庸，沉靜或亢奮都有靈感；低親密時自帶高暴擊爆發力！'
    },
    {
      key: 'cheerful_rival', name: '元氣好勝', obedience: 0.76, moodResist: 1.00, giftChance: 0.38,
      idealMoods: ['upbeat', 'hyped'], badMoods: ['depressed'],
      desc: '好勝心強，高昂狀態下命中與攻勢同步提升。'
    },
    {
      key: 'frugal_calc', name: '節儉精算', obedience: 0.84, moodResist: 0.70, giftChance: 0.45,
      idealMoods: ['calm', 'steady'], badMoods: ['hyped'],
      desc: '精打細算！偏好平價甚至吐司邊伙食，沉靜狀態回氣更快且常在談話中省出補助金。'
    },
    {
      key: 'chuunibyou', name: '戲劇中二', obedience: 0.60, moodResist: 1.25, giftChance: 0.30,
      idealMoods: ['hyped'], badMoods: ['steady'],
      desc: '沉迷戲劇張力！在「亢奮過熱」時暴擊與傷害大增，平庸日常反而提不起勁。'
    },
    {
      key: 'laid_back', name: '佛系慵懶', obedience: 0.68, moodResist: 0.45, giftChance: 0.25,
      idealMoods: ['calm', 'steady'], badMoods: ['hyped'],
      desc: '不易受壓力動搖，沉靜平穩時迴避更靈活，但最討厭被逼到亢奮過熱。'
    },
    {
      key: 'perfectionist', name: '潔癖完美', obedience: 0.86, moodResist: 0.85, giftChance: 0.30,
      idealMoods: ['steady', 'upbeat'], badMoods: ['depressed'],
      desc: '對自身要求極高，狀態佳時命中大增，但對過胖體型 (>68) 或高疲勞特別抗拒。'
    }
  ];

  // Weapon Trait Rarity Pool (ONLY appears in paid premium recruit or mentor inheritance!)
  const WEAPON_TRAITS = [
    { weapon: 'sword',    trait: '劍道名門',   rarity: '常見',       weight: 28, skillId: 'sword_blink',   physSkillId: 'sword_blink',         magSkillId: 'sword_arc_beam',   ultSkillId: 'sword_crimson_eclipse',  outfitHint: 'kendo' },
    { weapon: 'staff',    trait: '星詠優等生', rarity: '常見',       weight: 28, skillId: 'staff_meteor',  physSkillId: 'staff_bonk_vault',    magSkillId: 'staff_meteor',     ultSkillId: 'staff_astral_cataclysm', outfitHint: 'mage' },
    { weapon: 'bat',      trait: '王牌打者',   rarity: '中機率',     weight: 14, skillId: 'bat_homerun',   physSkillId: 'bat_homerun',         magSkillId: 'bat_plasma_pitch', ultSkillId: 'bat_grand_slam_nova',    outfitHint: 'tennis' },
    { weapon: 'axe',      trait: '怪力伐木',   rarity: '中機率',     weight: 14, skillId: 'axe_cleave',    physSkillId: 'axe_cleave',          magSkillId: 'axe_magma_wave',   ultSkillId: 'axe_crimson_cataclysm',  outfitHint: 'paladin' },
    { weapon: 'guandao',  trait: '武神血脈',   rarity: '中機率',     weight: 14, skillId: 'guandao_sweep', physSkillId: 'guandao_sweep',       magSkillId: 'guandao_azure_bolt', ultSkillId: 'guandao_dragon_tempest', outfitHint: 'miko' },
    { weapon: 'pipe',     trait: '工地霸王',   rarity: '低機率稀有', weight: 6,  skillId: 'pipe_hydro',    physSkillId: 'pipe_wrench_smash',   magSkillId: 'pipe_hydro',       ultSkillId: 'pipe_thunder_tsunami',   outfitHint: 'volleyball' },
    { weapon: 'baguette', trait: '烘焙之魂',   rarity: '低機率稀有', weight: 6,  skillId: 'baguette_holy', physSkillId: 'baguette_crust_bash', magSkillId: 'baguette_holy',    ultSkillId: 'baguette_divine_oven',   outfitHint: 'sailor' },
    { weapon: 'scythe',   trait: '冥界繼承者', rarity: '低機率稀有', weight: 5,  skillId: 'scythe_reap',   physSkillId: 'scythe_hook_pull',    magSkillId: 'scythe_reap',      ultSkillId: 'scythe_abyss_rift',      outfitHint: 'goth' }
  ];

  const ENDING_DEFS = [
    { id: 'end_s_emperor',       icon: '👑', tier: 'TRUE',   title: '蒼穹霸主・學園傳說',     hint: '稱霸最高殿堂「S 級學園霸主八強決戰」。',             desc: '站在學園頂點、名留青史的無上冠軍！整個魔導學園都將傳頌你們師徒的傳奇。' },
    { id: 'end_s_weapon_master', icon: '⚔️', tier: 'RARE',   title: '武器奧義・雙修宗師',     hint: '透過覺醒事件習得武器「進階奧義」並打通 A 級以上聯賽。', desc: '將物理與魔法鍛鍊至極致的武器宗師，一道奧義便足以改寫戰局。' },
    { id: 'end_grand_slam',      icon: '🏆', tier: 'RARE',   title: '盃賽大滿貫傳奇',         hint: '單一學生生涯奪得 4 座以上特殊盃賽冠軍並畢業。',        desc: '橫掃四季盛典與各大交流祭的獎盃收割機，陳列室都快放不下啦！' },
    { id: 'end_undefeated',      icon: '✨', tier: 'RARE',   title: '不敗神話・完美生涯',     hint: '單一學生累計出賽 ≥ 10 場且保持 0 敗紀錄畢業。',        desc: '從入學到畢業未嘗一敗的奇蹟戰績，成為後輩們永遠仰望的高牆。' },
    { id: 'end_legacy_lineage',  icon: '🌟', tier: 'RARE',   title: '薪火名門・世代傳承',     hint: '第 3 代以上導師繼承學生打通 A 級以上聯賽並畢業。',     desc: '凝聚歷代學姊心血與招式的王牌門派，魔導學園最負盛名的傳奇社團！' },
    { id: 'end_fashion_icon',    icon: '👗', tier: 'NORMAL', title: '學園時尚繆思',           hint: '為單一學生解鎖 4 件以上造型商品且名聲 ≥ 120 畢業。',   desc: '不只賽場亮眼，連穿搭都引領學園潮流的超級人氣偶像選手！' },
    { id: 'end_soulmate',        icon: '💖', tier: 'NORMAL', title: '黃金羈絆・最佳拍檔',     hint: '親密度 ≥ 95 且打通 B 級以上聯賽圓滿畢業。',            desc: '跨越無數訓練與賽事的深厚信賴，即使畢業後依然是最默契的搭檔。' },
    { id: 'end_world_traveler',  icon: '🌍', tier: 'NORMAL', title: '異域求道行者',           hint: '單一學生完成 3 次以上海外交流修行並畢業。',            desc: '足跡遍布極東武道場與星詠魔導塔，將異域絕學帶回學園的旅人。' },
    { id: 'end_iron_ace',        icon: '🛡️', tier: 'NORMAL', title: '百戰榮耀卒業',           hint: '累計勝場 ≥ 8 場並完成競技黃金期畢業。',                desc: '揮灑汗水與淚水走完競技黃金期，為學園留下閃耀戰績與導師薪火。' },
    { id: 'end_grand_academy',   icon: '🏗️', tier: 'RARE',   title: '傳奇名門・魔導學府',     hint: '累計訓練設施總等級達 25 級以上並完成畢業。',            desc: '靠一場場聯賽冠軍逐步擴建出頂尖訓練設施，成為全國學子最嚮往的傳奇名校！' }
  ];

  // Starter Archetypes (includes weak-magic starter & physical+magic hybrid!)
  const STARTER_ARCHETYPES = [
    { id: 'phys',   label: '物理均衡型', skills: ['quick_jab', 'knee_strike', 'stone_throw'] },
    { id: 'magic',  label: '弱魔攻起手', skills: ['mana_spark', 'arcane_dart', 'gale_arrow'] },
    { id: 'hybrid', label: '物魔雙修型', skills: ['palm_thrust', 'mana_bolt', 'whip_kick'] },
    { id: 'tech',   label: '敏捷技巧型', skills: ['feint_step', 'sand_toss', 'snipe_dart'] },
    { id: 'ember',  label: '炎雷魔導型', skills: ['frost_touch', 'spark_chain', 'ember_volley'] }
  ];

  const WEAPON_PASSIVE_DESC = {
    sword:    '劍道精準：近／中距物理招式命中 +6%',
    staff:    '星詠速唱：所有魔法詠唱時間 -18%',
    bat:      '重砲全壘：暴擊率 +4%、暴擊傷害 +12%',
    axe:      '伐木破甲：攻擊高防目標破甲增強、力量／防禦重訓 +10%',
    guandao:  '武神霸氣：HP 低於 40% 時全傷害 +15%',
    pipe:     '高壓霸王：所有氣傷招式削氣 +25%、重訓失敗率 -10%',
    baguette: '烘焙麥香：吃餐額外疲勞 -4、魔攻機率回氣 +8',
    scythe:   '冥界極境：「沉靜冷淡」或「亢奮過熱」時暴擊率 +10%'
  };

  const UNARMED_PASSIVES = [
    { key: 'quick_start', name: '先手奇襲', desc: '戰鬥開局起始氣力 +20！' },
    { key: 'frugal_pro',  name: '節約大師', desc: '每月伙食 8 折，商店道具與海外修行享 85 折優惠！' },
    { key: 'cast_genius', name: '詠唱奇才', desc: '所有魔法詠唱時間 -15%！' },
    { key: 'crisis_burn', name: '逆境燃燒', desc: 'HP 低於 40% 時全傷害 +18%！' },
    { key: 'iron_bones',  name: '鐵骨體質', desc: '受到的暈眩與異常時間減半！' },
    { key: 'calm_aim',    name: '沉穩專注', desc: '戰鬥所有招式命中 +6%！' },
    { key: 'nimble_step', name: '輕盈直覺', desc: '戰鬥迴避率額外 +6%！' },
    { key: 'diligent_ex', name: '勤奮模範', desc: '所有基礎輕訓效果 +12%！' }
  ];

  const TRAIT_EVENTS = {
    baguette: { id:'tev_bag', title:'🥖 特質事件：學園盃麵包烘焙大賽！', text:'商店街麵包屋邀請有「烘焙魂」的她擔任壓軸選手！', choices:[
      { label:'烤出神級聖光法包奪冠！（魔攻+16、名聲+16、資金+220G）', fx:{ stats:{matk:16}, fame:16, gold:220, fatigue:10 } },
      { label:'分送全校免費試吃（親密+10、疲勞-14、情緒+10）', fx:{ affinity:10, fatigue:-14, mood:10 } }
    ]},
    pipe: { id:'tev_pipe', title:'🔧 特質事件：宿舍主水管大爆裂！', text:'半夜宿舍地下室水管爆裂淹水，她扛起招牌水管衝進現場！', choices:[
      { label:'單手壓住水壓封口！（HP+20、物防+14、名聲+15、資金+200G）', fx:{ stats:{hp:20,pdef:14}, fame:15, gold:200, fatigue:12 } },
      { label:'順便開高壓水柱練習（魔攻+12、智力+10、疲勞+10）', fx:{ stats:{matk:12,int:10}, fatigue:10 } }
    ]},
    scythe: { id:'tev_scythe', title:'🌙 特質事件：屋頂的暗夜封印儀式', text:'黃昏屋頂上，她揮舞死神巨鐮宣告「漆黑結界即將覺醒」！', choices:[
      { label:'認真配合她演完中二劇本（魔攻+14、情緒+16轉亢奮、親密+8）', fx:{ stats:{matk:14}, mood:16, affinity:8 } },
      { label:'冷靜幫她矯正揮鐮姿勢（命中+14、迴避+8、情緒-6）', fx:{ stats:{hit:14,eva:8}, mood:-6 } }
    ]},
    sword: { id:'tev_sword', title:'⚔️ 特質事件：劍道名門的百人斬試煉', text:'劍道部前輩慕名而來，邀請她參加黃昏道場連戰！', choices:[
      { label:'正面迎戰連斬十人！（物攻+15、命中+12、疲勞+14）', fx:{ stats:{patk:15,hit:12}, fatigue:14 } },
      { label:'專注練習拔刀身法（迴避+12、智力+10、疲勞+6）', fx:{ stats:{eva:12,int:10}, fatigue:6 } }
    ]},
    staff: { id:'tev_staff', title:'✨ 特質事件：星詠觀星台流星雨', text:'天文台發出邀請，讓星詠優等生主持今夜的魔導星象觀測！', choices:[
      { label:'引導星光入體共鳴（魔攻+16、智力+14、疲勞+10）', fx:{ stats:{matk:16,int:14}, fatigue:10 } },
      { label:'靜心觀星放鬆身心（魔防+14、疲勞-16、情緒-8轉沉靜）', fx:{ stats:{mdef:14}, fatigue:-16, mood:-8 } }
    ]},
    bat: { id:'tev_bat', title:'⚾ 特質事件：學園全壘打公益賽！', text:'操場正在舉辦慈善全壘打大賽，全場都在喊王牌打者的名字！', choices:[
      { label:'連續轟出特大號再見全壘打！（物攻+16、HP+16、名聲+16）', fx:{ stats:{patk:16,hp:16}, fame:16, fatigue:12 } },
      { label:'指導低年級打擊姿勢（命中+12、親密+8、疲勞-8）', fx:{ stats:{hit:12}, affinity:8, fatigue:-8 } }
    ]},
    axe: { id:'tev_axe', title:'🪓 特質事件：校慶營火劈柴冠軍賽', text:'學園祭營火需要大量原木，擁有怪力的她躍躍欲試！', choices:[
      { label:'一斧劈開巨木震驚全場！（物攻+18、物防+12、資金+220G）', fx:{ stats:{patk:18,pdef:12}, gold:220, fatigue:14 } },
      { label:'把木柴雕成可愛小木雕（命中+12、親密+9、情緒+8）', fx:{ stats:{hit:12}, affinity:9, mood:8 } }
    ]},
    guandao: { id:'tev_guan', title:'🐉 特質事件：古武神石碑的共鳴', text:'後山神社的古武石碑忽然散發微光，與她體內的武神血脈呼應！', choices:[
      { label:'以青龍偃月演練古套路（物攻+16、物防+12、命中+10、疲勞+12）', fx:{ stats:{patk:16,pdef:12,hit:10}, fatigue:12 } },
      { label:'在碑前靜坐調息（HP+18、魔防+12、疲勞-14）', fx:{ stats:{hp:18,mdef:12}, fatigue:-14 } }
    ]}
  };

  const RANDOM_EVENTS = [
    {
      id: 'ev_beach', title: '🏖️ 仲夏海邊魔導合宿',
      text: '學園包下海岸沙灘舉辦兩天一夜合宿，海風徐徐吹來！',
      choices: [
        { label: '沙灘衝刺魔鬼特訓（迴避+14、HP+16、疲勞+16）', fx: { stats:{eva:14,hp:16}, fatigue:16, mood:6 } },
        { label: '在海邊玩沙灘排球放鬆（疲勞-18、情緒+12、親密+6）', fx: { fatigue:-18, mood:12, affinity:6 } },
        { label: '撿拾海岸魔導貝殼變賣（資金+220G、體型-2）', fx: { gold:220, body:-2 } }
      ]
    },
    {
      id: 'ev_festival', title: '🎪 魔導學園祭熱鬧開幕',
      text: '一年一度的學園祭到了，各社團攤位擠滿了校外來賓！',
      choices: [
        { label: '開格鬥體驗攤位大賺一筆（資金+280G、名聲+10、疲勞+12）', fx: { gold:280, fame:10, fatigue:12 } },
        { label: '帶學生逛遍美食攤位（疲勞-16、情緒+15、體型+5、親密+8）', fx: { fatigue:-16, mood:15, body:5, affinity:8 } },
        { label: '挑戰射擊氣球王攤位（命中+13、迴避+7）', fx: { stats:{hit:13,eva:7}, mood:5 } }
      ]
    },
    {
      id: 'ev_snow', title: '❄️ 雪地極寒抗壓特訓',
      text: '清晨操場積了厚厚一層白雪，正好是鍛鍊抗寒與魔防的絕佳時機。',
      choices: [
        { label: '赤手堆出巨型雪堡壘（物防+14、魔防+12、疲勞+15）', fx: { stats:{pdef:14,mdef:12}, fatigue:15 } },
        { label: '在暖爐邊喝熱可可聊戰術（智力+12、疲勞-14、親密+6）', fx: { stats:{int:12}, fatigue:-14, affinity:6 } },
        { label: '打一場激烈雪球大戰（迴避+10、命中+10、情緒+10）', fx: { stats:{eva:10,hit:10}, mood:10, fatigue:8 } }
      ]
    },
    {
      id: 'ev_auction', title: '💎 地下魔導古物拍賣會',
      text: '收到一張神秘邀請函，拍賣會上擺著稀有的訓練筆記與造型禮券！',
      choices: [
        { label: '花 450G 拍下古代魔導殘卷（魔攻+16、智力+12）', fx: { gold:-450, stats:{matk:16,int:12} } },
        { label: '花 400G 搶標星詠造型禮券 ×1', fx: { gold:-400, item:'style_ticket', itemQty:1 } },
        { label: '純旁觀學習議價心理戰（智力+9、名聲+6）', fx: { stats:{int:9}, fame:6 } }
      ]
    },
    {
      id: 'ev_principal', title: '🏛️ 校長室的秘密茶會',
      text: '白髮校長突然邀請你們喝茶，並對你們的育成方針提出考驗。',
      choices: [
        { label: '自信展示最新訓練成果（名聲+18、情緒+8）', fx: { fame:18, mood:8 } },
        { label: '虛心請教防禦與抗魔心法（物防+10、魔防+10、智力+8）', fx: { stats:{pdef:10,mdef:10,int:8} } },
        { label: '領取校長私房點心與茶葉（安神花草茶×1、疲勞-14）', fx: { item:'herb_tea', itemQty:1, fatigue:-14 } }
      ]
    },
    {
      id: 'ev_hot_spring', title: '♨️ 後山秘湯溫泉發現！',
      text: '慢跑時意外在學園後山發現一處冒著白煙的天然魔素溫泉！',
      choices: [
        { label: '好好泡湯徹底舒壓（疲勞-28、情緒-6轉平穩、親密+6）', fx: { fatigue:-28, mood:-6, affinity:6 } },
        { label: '在溫泉蒸氣中練習呼吸法（HP+18、魔防+10、疲勞-12）', fx: { stats:{hp:18,mdef:10}, fatigue:-12 } },
        { label: '回報校方獲得發現獎金（資金+200G、名聲+8）', fx: { gold:200, fame:8 } }
      ]
    },
    {
      id: 'ev_bookshop', title: '📖 舊書店的絕版兵法書',
      text: '商店街舊書店老闆拿出幾本沾滿灰塵的絕版格鬥與魔導孤本。',
      choices: [
        { label: '花 320G 買下《百步穿楊秘錄》（命中+16、迴避+8）', fx: { gold:-320, stats:{hit:16,eva:8} } },
        { label: '站著免費翻完目錄（智力+8、命中+6）', fx: { stats:{int:8,hit:6} } },
        { label: '幫老闆整理書架賺零用錢（資金+160G、疲勞+6）', fx: { gold:160, fatigue:6 } }
      ]
    },
    {
      id: 'ev_comet', title: '☄️ 破曉彗星劃過天際',
      text: '黎明前一道絢麗的彗星劃破學園上空，據說許願能激發潛能！',
      choices: [
        { label: '許願成為最強攻手（物攻+12、魔攻+12、疲勞+6）', fx: { stats:{patk:12,matk:12}, fatigue:6, mood:8 } },
        { label: '許願身輕如燕無人能及（迴避+14、命中+10）', fx: { stats:{eva:14,hit:10}, mood:6 } },
        { label: '許願學園財源廣進（資金+240G、親密+4）', fx: { gold:240, affinity:4 } }
      ]
    },
    {
      id: 'ev_library', title: '📚 深夜禁書庫的秘密',
      text: '巡夜時發現一間未上鎖的古老魔導書庫，裡面散落著前代導師的筆記。',
      choices: [
        { label: '通宵研讀（智力+14、魔攻+8、疲勞+16）', fx: { stats:{int:14,matk:8}, fatigue:16, mood:-4 } },
        { label: '只挑重點看（智力+7、疲勞+5）', fx: { stats:{int:7}, fatigue:5, mood:2 } },
        { label: '抄錄賣給校刊社（資金+180G、親密-4）', fx: { gold:180, affinity:-4 } }
      ]
    },
    {
      id: 'ev_senior', title: '⚔️ 王牌學姊的一對一特訓',
      text: '剛從外校交流回來的學姊主動邀請切磋指導！',
      choices: [
        { label: '全力硬扛（物攻+12、命中+10、疲勞+18）', fx: { stats:{patk:12,hit:10}, fatigue:18, mood:-5 } },
        { label: '請教閃避步法（迴避+11、疲勞+10）', fx: { stats:{eva:11}, fatigue:10, mood:3 } },
        { label: '禮貌婉拒專心休養（疲勞-14、情緒趨穩）', fx: { fatigue:-14, mood:4 } }
      ]
    },
    {
      id: 'ev_tasting', title: '🍰 商店街甜點試吃大會',
      text: '學園前商店街正在舉辦免費試吃活動，香氣四溢！',
      choices: [
        { label: '大快朵頤（疲勞-15、情緒+14、體型+6、親密+5）', fx: { fatigue:-15, mood:14, body:6, affinity:5 } },
        { label: '淺嚐即止（疲勞-6、情緒+5、親密+3）', fx: { fatigue:-6, mood:5, affinity:3 } },
        { label: '克制食慾維持體態（物防+6、體型-3、情緒-4）', fx: { stats:{pdef:6}, body:-3, mood:-4 } }
      ]
    },
    {
      id: 'ev_mana_tide', title: '🌌 百年一見的星詠魔力潮汐',
      text: '今晚學園上空星光大盛，空氣中充滿高濃度魔素！',
      choices: [
        { label: '高壓引導魔素（魔攻+14、魔防+10、疲勞+15）', fx: { stats:{matk:14,mdef:10}, fatigue:15 } },
        { label: '靜坐冥想吸收（魔防+9、疲勞-10、情緒-6轉沉靜）', fx: { stats:{mdef:9}, fatigue:-10, mood:-6 } },
        { label: '收集星塵結晶變賣（資金+220G）', fx: { gold:220 } }
      ]
    },
    {
      id: 'ev_sponsor', title: '💼 校友會的突擊視察',
      text: '幾位畢業校友前來參觀學園設施，對你們的表現頗有興趣。',
      choices: [
        { label: '安排華麗實戰表演（名聲+14、疲勞+12）', fx: { fame:14, fatigue:12, mood:6 } },
        { label: '誠實哭窮爭取贊助（資金+240G、名聲-4）', fx: { gold:240, fame:-4 } },
        { label: '請學生自由發揮（親密+8、情緒+8）', fx: { affinity:8, mood:8 } }
      ]
    },
    {
      id: 'ev_rain_run', title: '🌧️ 暴雨中的操場抉擇',
      text: '突如其來的豪雨淹沒了操場，但學生眼中閃著鬥志。',
      choices: [
        { label: '冒雨硬衝鍛鍊（HP+18、物防+8、疲勞+18、情緒+6）', fx: { stats:{hp:18,pdef:8}, fatigue:18, mood:6 } },
        { label: '改做室內標靶射擊（命中+10、疲勞+8）', fx: { stats:{hit:10}, fatigue:8 } },
        { label: '泡熱茶聊心事（疲勞-14、親密+7、情緒-4轉平穩）', fx: { fatigue:-14, affinity:7, mood:-4 } }
      ]
    },
    {
      id: 'ev_blacksmith', title: '🛠️ 神秘工匠的臨時攤位',
      text: '校門口來了位神秘工匠，願意幫學生特調體能護具或冷靜藥水。',
      choices: [
        { label: '付 300G 做負重特訓（物攻+10、HP+14、體型+4）', fx: { gold:-300, stats:{patk:10,hp:14}, body:4 } },
        { label: '付 240G 買安神花草茶×2（降溫消疲勞必備）', fx: { gold:-240, item:'herb_tea', itemQty:2 } },
        { label: '純聊武學心得（命中+6、迴避+6）', fx: { stats:{hit:6,eva:6} } }
      ]
    },
    {
      id: 'ev_rival_spar', title: '🔥 宿敵的私下約戰紙條',
      text: '置物櫃裡塞著一張挑戰紙條，約在黃昏的競技場角落切磋一回合。',
      choices: [
        { label: '赴約全力對練（物攻+9、魔攻+9、命中+8、疲勞+16）', fx: { stats:{patk:9,matk:9,hit:8}, fatigue:16, mood:8 } },
        { label: '暗中觀察對手步法（迴避+10、智力+8、疲勞+6）', fx: { stats:{eva:10,int:8}, fatigue:6 } },
        { label: '直接無視早點睡覺（疲勞-16、親密-3）', fx: { fatigue:-16, affinity:-3 } }
      ]
    }
  ];

  const FIRST_NAMES = [
    '米娜','克蘿伊','紅葉','小凜','夏樹','艾莉絲','柚葉','蕾娜','千鶴','菲歐娜','鈴蘭','雪乃','瑪莉亞','星奈','琥珀','琉璃','汐音','花凜','美琴','伊織',
    '真晝','彩羽','詩織','琴音','千夏','日向','蒼衣','莉莉亞','薇薇安','賽琳娜','露娜','芙蕾雅','艾琳','諾艾兒','米蘭達','克萊兒','希爾薇','尤莉亞','黛安娜','奧莉薇',
    '春奈','秋穗','冬華','夏希','櫻子','桃華','梅乃','椿姬','楓葉','葵衣','藍音','茜空','翠華','紫苑','白雪','黑羽','銀華','金鈴','翠玉','紅蓮',
    '結衣','心愛','智乃','理世','千夜','紗路','惠美','真央','美咲','七海','亞絲娜','詩乃','莉法','愛麗絲','蕾姆','拉姆','艾蜜莉雅','碧翠絲','梅露','可可蘿',
    '千紗','奈奈','亞美','由紀','玲奈','沙織','麻衣','遙香','優花','陽菜','芽衣','結月','美月','望月','如月','彌生','卯月','皐月','文月','葉月',
    '神無','霜月','師走','朝霧','夕凪','夜櫻','星見','月詠','天音','海音','風花','雪見','花音','鈴音','初音','鏡音','巡音','奏音','響子','律子',
    '莉音','美羽','羽衣','瑞希','澄香','清香','靜香','綾香','明日香','遙乃','乃愛','心春','小春','真白','椎名','七草','雙葉','三葉','四葉','五月'
  ];

  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
  function pick(arr, rng) { return arr[Math.floor(rng() * arr.length)]; }

  function getMoodState(mood) {
    for (const st of MOOD_STATES) {
      if (mood <= st.max) return st;
    }
    return MOOD_STATES[MOOD_STATES.length - 1];
  }

  function getBodyLabel(body) {
    if (body < 22) return { id: 'very_slim', label: '過瘦（力量訓易敗）', short: '過瘦', color: '#38bdf8' };
    if (body < 38) return { id: 'slim',      label: '輕盈（+迴避/+回氣）', short: '輕盈', color: '#22d3ee' };
    if (body <= 62) return { id: 'standard', label: '標準（均衡）', short: '標準', color: '#34d399' };
    if (body <= 78) return { id: 'sturdy',   label: '厚實（+HP/+物防）', short: '厚實', color: '#fbbf24' };
    return { id: 'heavy', label: '過胖（敏捷訓易敗）', short: '過胖', color: '#f97316' };
  }

  const HAIR_COLOR_CATALOG = [
    { idx: 0, name: '原色金髮', hex: '#facc15', cost: 350 },
    { idx: 1, name: '櫻花粉',   hex: '#f472b6', cost: 350 },
    { idx: 2, name: '薰衣草紫', hex: '#c084fc', cost: 350 },
    { idx: 3, name: '鈷藍',     hex: '#38bdf8', cost: 350 },
    { idx: 4, name: '翡翠綠',   hex: '#34d399', cost: 350 },
    { idx: 5, name: '緋紅',     hex: '#f87171', cost: 350 },
    { idx: 6, name: '銀白',     hex: '#e2e8f0', cost: 350 },
    { idx: 7, name: '黑曜',     hex: '#475569', cost: 350 }
  ];

  const ACHIEVEMENT_DEFS = [
    { id: 'ach_first_champ', icon: '🥇', name: '初試啼聲', desc: '贏得生涯首座聯賽或特別盃冠軍', rewardGold: 500, rewardFame: 8 },
    { id: 'ach_exp_4',       icon: '✈️', name: '異國常客', desc: '同一名學生單屆完成 4 次以上海外修行', rewardGold: 1000, rewardFame: 15 },
    { id: 'ach_battle_12',   icon: '⚔️', name: '鐵人戰神', desc: '同一名學生單屆累計出賽 12 場以上正式比賽', rewardGold: 1200, rewardFame: 20 },
    { id: 'ach_train_40',    icon: '🏋️', name: '魔鬼特訓狂', desc: '同一名學生單屆完成 40 次以上訓練', rewardGold: 800, rewardFame: 10 },
    { id: 'ach_rest_15',     icon: '🛏️', name: '棉被守護神', desc: '同一名學生單屆窩棉被休養 15 次以上', rewardGold: 600, rewardFame: 8 },
    { id: 'ach_unbeaten_8',  icon: '🔥', name: '不敗神話', desc: '同一名學生達成 8 勝以上且 0 敗戰績', rewardGold: 1500, rewardFame: 20 },
    { id: 'ach_ambush_3',    icon: '⚡', name: '亂入剋星', desc: '海外修行累計擊退 3 次以上踢館師範', rewardGold: 1200, rewardFame: 15 },
    { id: 'ach_stat_900',    icon: '💎', name: '登峰造極', desc: '任意單項基礎能力突破 900 大關', rewardGold: 1000, rewardFame: 15 },
    { id: 'ach_all_850',     icon: '🌟', name: '全能奇才', desc: '學生 8 項能力同時達到 850 以上', rewardGold: 2500, rewardFame: 40 },
    { id: 'ach_resonance_2', icon: '💖', name: '心靈共鳴', desc: '觸發「完全體共鳴 Lv.2」覺醒', rewardGold: 1000, rewardFame: 15 },
    { id: 'ach_s_clear',     icon: '👑', name: '學園制霸', desc: '稱霸 S 級魔導頂點聯賽', rewardGold: 3000, rewardFame: 50 },
    { id: 'ach_cups_5',      icon: '🏆', name: '盃賽大滿貫', desc: '累計奪得 5 種以上不同的季節特別盃', rewardGold: 2000, rewardFame: 30 },
    { id: 'ach_fac_5',       icon: '🏛️', name: '頂級校園', desc: '任一訓練設施透過賽後機率升至 Lv.5 滿級', rewardGold: 1500, rewardFame: 20 },
    { id: 'ach_grad_3',      icon: '🎓', name: '薪火相傳', desc: '累計培育並畢業 3 位以上學生', rewardGold: 1000, rewardFame: 15 },
    { id: 'ach_skills_18',   icon: '📘', name: '招式收藏家', desc: '圖鑑累計收錄 18 種以上不同招式', rewardGold: 1200, rewardFame: 15 },
    { id: 'ach_weapons_3',   icon: '🗡️', name: '武器大師', desc: '圖鑑累計培育過 3 種以上不同武器特質', rewardGold: 1200, rewardFame: 15 },
    { id: 'ach_fashion_6',   icon: '👗', name: '時尚達人', desc: '圖鑑累計解鎖 8 種以上服裝、髮型或染髮色', rewardGold: 800, rewardFame: 10 },
    { id: 'ach_rich_25k',    icon: '💰', name: '富甲一方', desc: '學園持有資金達到 25,000 G 以上', rewardGold: 500, rewardFame: 15 }
  ];

  class RaisingEngine {
    constructor(dataBundle, rng) {
      this.rng = rng || Math.random;
      this.facilities = dataBundle.facilities;
      this.meals = dataBundle.mealsShop.meals;
      this.items = dataBundle.mealsShop.items;
      this.styleOutfits = dataBundle.mealsShop.styleOutfits;
      this.styleHairs = dataBundle.mealsShop.styleHairs;
      this.leagues = dataBundle.tournaments.leagues;
      this.specialCups = dataBundle.tournaments.specialCups;
      this.expeditions = dataBundle.expeditions;
      this.rivals = dataBundle.rivals || [];
      this.dialogues = dataBundle.dialogues || {};
      this.skills = dataBundle.skills;
      this.skillMap = {};
      this.skills.forEach(s => { this.skillMap[s.id] = s; });

      this.resetGame();
    }

    resetGame(skipAutoStarter) {
      this.year = 1;
      this.month = 1;
      this.week = 1; // 1..4 per month
      this.gold = 3000;
      this.fame = 10;
      this.gameOver = false;
      this.gameOverReason = '';

      this.facilityLevels = {};
      this.facilities.forEach(f => { this.facilityLevels[f.id] = 1; });
      this.facilityUpgradePity = 0.28;

      this.inventory = { herb_tea: 1, energy_bar: 0, sweet_cake: 0, slim_mint: 0, protein_shake: 0, trait_charm: 0, expedition_pass: 0, style_ticket: 0 };
      this.mentors = [];
      this.hallOfFame = [];
      this.student = null;
      this.currentMealId = 'standard';
      this.monthlyMealChosen = false;
      this.monthlyItemsLeft = 2;
      this.monthlySkillCoachLeft = 1;
      this.chattedThisWeek = false; // triggers Month-Start Meeting on Week 1!
      this.pendingMonthlyMeeting = null;
      this.weeklyLog = [];
      this.activeTournament = null;
      this._syncCodexAndAchievements(); // Multi-match tournament state!
      this.scoutedRivals = {};
      this.monthlyItemsLeft = 2;
      this.chattedThisWeek = false;
      this.pendingRandomEvent = null;
      this.monthlyRequest = null;
      this.pendingSkillChoices = null;
      this.trophies = { leagues: {}, cups: {}, sClears: 0, legends: [] };
      this.codex = { weapons: {}, skills: {}, outfits: {}, hairs: {}, hairColors: {}, ambushWins: 0, graduatedCount: 0, maxGold: 3000, resonanceCount: 0 };
      this.achievements = {};
      this.newlyUnlockedAchievements = [];
      this.sEndingPending = false;

      if (!skipAutoStarter) {
        const starterPool = this.generateRecruitCandidates('free', false);
        this.recruitStudent(starterPool[0], null, false);
        this._log('🎓 歡迎來到《魔導學園育成錄 v6.3》！第 1 年 1 月開學，資金 3,000 G，請先主持月初例會！');
        this._prepareMonthlyMeeting(true);
      } else {
        this._log('🎓 歡迎來到《魔導學園育成錄 v6.3》！開局資金 3,000 G，請挑選你的第一屆新生！');
      }
    }


    _pickUniqueName(usedSet) {
      const taken = new Set(usedSet || []);
      if (this.student) taken.add(this.student.name);
      (this.mentors || []).forEach(m => taken.add(m.name));
      (this.hallOfFame || []).forEach(m => taken.add(m.name));
      const pool = FIRST_NAMES.filter(n => !taken.has(n));
      return pick(pool.length > 0 ? pool : FIRST_NAMES, this.rng);
    }

    _log(msg) {
      this.weeklyLog.unshift(`[Y${this.year} M${this.month} W${this.week}] ${msg}`);
      if (this.weeklyLog.length > 80) this.weeklyLog.pop();
    }


    getStudentPassiveInfo(s) {
      if (!s) return null;
      if (s.traitWeapon && WEAPON_PASSIVE_DESC[s.traitWeapon]) {
        return { name: s.traitName, desc: WEAPON_PASSIVE_DESC[s.traitWeapon], isWeapon: true };
      }
      if (s.passiveKey) {
        const p = UNARMED_PASSIVES.find(x => x.key === s.passiveKey);
        if (p) return { name: `天賦・${p.name}`, desc: p.desc, isWeapon: false };
      }
      return null;
    }

    getMoodState(mood) { return getMoodState(mood); }
    getBodyLabel(body) { return getBodyLabel(body); }

    getDialogueLine(path, student, vars) {
      const s = student || this.student;
      if (!s || !this.dialogues || !this.dialogues.voices) return null;
      let cur = this.dialogues.voices[s.personalityKey];
      if (!cur) return null;
      const parts = String(path || '').split('.');
      for (let i = 0; i < parts.length; i++) {
        cur = cur && cur[parts[i]];
      }
      if (!Array.isArray(cur) || cur.length === 0) return null;
      let text = pick(cur, this.rng);
      const map = Object.assign({
        name: s.name || '',
        personality: s.personality || '',
        mentor: s.mentorName || ''
      }, vars || {});
      Object.keys(map).forEach(k => {
        text = text.split('{' + k + '}').join(String(map[k] != null ? map[k] : ''));
      });
      return text;
    }

    getTryOnDialogue(kind, id, student, vars) {
      const s = student || this.student;
      if (!s || !this.dialogues) return null;
      const specials = this.dialogues.tryOnSpecials;
      const spKey = `${s.personalityKey}:${id}`;
      if (specials && specials[spKey]) {
        const sp = specials[spKey];
        return Array.isArray(sp) ? pick(sp, this.rng) : sp;
      }
      if (kind === 'hairColor') {
        return this.getDialogueLine('tryOn.hairColor', s, vars);
      }
      if (kind === 'hair') {
        const hGrp = this.dialogues.hairGroups && this.dialogues.hairGroups[id];
        if (hGrp) {
          const hLine = this.getDialogueLine(`tryOn.${hGrp}`, s, vars);
          if (hLine) return hLine;
        }
        return this.getDialogueLine('tryOn.hairNeat', s, vars);
      }
      const grp = this.dialogues.styleGroups && this.dialogues.styleGroups[id];
      if (grp) {
        const grpLine = this.getDialogueLine(`tryOn.${grp}`, s, vars);
        if (grpLine) return grpLine;
      }
      return this.getDialogueLine('tryOn.outfit', s, vars);
    }

    getGrowthPhaseInfo(student) {
      const s = student || this.student;
      if (!s) return { label: '-', multA: 1, multB: 1, isGolden: false, isBurst: false };
      const prog = s.ageWeeks / Math.max(1, s.maxLifespan);
      let multA = 1.0, phase = '穩定期', isGolden = false;
      if (s.growthA === '早熟') {
        if (prog < 0.36) { multA = 1.45; phase = '✨ 黃金早熟期'; isGolden = true; }
        else if (prog < 0.68) { multA = 0.95; phase = '穩定期'; }
        else { multA = 0.52; phase = '🍂 漸顯疲態（建議規劃畢業）'; }
      } else if (s.growthA === '晚成') {
        if (prog < 0.34) { multA = 0.68; phase = '🌱 蓄力幼年期'; }
        else if (prog < 0.82) { multA = 1.48; phase = '✨ 晚成黃金期'; isGolden = true; }
        else { multA = 0.82; phase = '🍂 晚暮餘暉'; }
      } else {
        if (prog < 0.22) { multA = 0.82; phase = '🌱 幼年期'; }
        else if (prog < 0.70) { multA = 1.32; phase = '✨ 黃金成長期'; isGolden = true; }
        else { multA = 0.58; phase = '🍂 漸顯疲態（建議規劃畢業）'; }
      }

      let multB = 1.0, isBurst = false;
      if (s.growthB === '持續') {
        multB = prog >= 0.70 ? 1.24 : 1.08;
      } else if (s.growthB === '爆發') {
        if (prog >= 0.38 && prog <= 0.58) { multB = 1.72; isBurst = true; phase = '🔥 超爆發黃金波峰！'; }
        else { multB = 0.86; }
      } else if (s.growthB === '特殊曲線') {
        const persona = PERSONALITIES.find(p => p.key === s.personalityKey) || PERSONALITIES[3];
        const mState = getMoodState(s.mood).id;
        multB = persona.idealMoods.includes(mState) ? 1.38 : 0.88;
      }
      return { label: phase, multA, multB, isGolden, isBurst, prog };
    }

    _rollGrowthRank(tierBonus) {
      const r = this.rng() + tierBonus;
      if (r > 1.08) return 'S';
      if (r > 0.90) return 'A';
      if (r > 0.68) return 'B';
      if (r > 0.42) return 'C';
      if (r > 0.18) return 'D';
      return 'E';
    }

    _pickWeaponTrait() {
      const total = WEAPON_TRAITS.reduce((a, b) => a + b.weight, 0);
      let roll = this.rng() * total;
      for (const wt of WEAPON_TRAITS) {
        roll -= wt.weight;
        if (roll <= 0) return wt;
      }
      return WEAPON_TRAITS[0];
    }

    // Generate 5 Hidden Preferences from 8 rich categories tailored to personality!
    _generateWishes(persona) {
      let prefBody = pick(['slim', 'standard', 'sturdy'], this.rng);
      if (persona.key === 'timid_cautious' || persona.key === 'perfectionist') prefBody = this.rng() < 0.75 ? 'slim' : 'standard';
      if (persona.key === 'hot_blooded') prefBody = this.rng() < 0.75 ? 'sturdy' : 'standard';

      const prefAffinity = 'close';

      const prefFacility = pick(this.facilities, this.rng).id;
      let prefMeal = pick(this.meals, this.rng).id;
      if (persona.key === 'frugal_calc' && this.rng() < 0.70) prefMeal = pick(['toast_crust', 'porridge'], this.rng);

      const wantOutfit = this.rng() < 0.6;
      const prefStyle = wantOutfit
        ? { kind: 'outfit', id: pick(this.styleOutfits.filter(o => o.cost > 0), this.rng).id }
        : { kind: 'hair',   id: pick(this.styleHairs.filter(h => h.cost > 0), this.rng).id };

      const prefMood = pick(persona.idealMoods.length ? persona.idealMoods : ['steady', 'upbeat'], this.rng);
      const prefItem = pick(['herb_tea', 'sweet_cake', 'energy_bar', 'slim_mint', 'protein_shake'], this.rng);

      // Select 5 out of 8 wish types so every student feels unique!
      const allTypes = ['body', 'affinity', 'facility', 'meal', 'style', 'mood', 'item', 'champ'];
      const shuffled = [...allTypes].sort(() => this.rng() - 0.5);
      const activeKeys = shuffled.slice(0, 5);
      const revealed = {};
      activeKeys.forEach(k => { revealed[k] = false; });

      return {
        activeKeys,
        prefBody,        // 'slim' (<38), 'standard' (38..62), 'sturdy' (>62)
        prefAffinity,    // 'distant' (<60, doesn't block 45 unlock!) or 'close' (>=70)
        prefFacility,
        prefMeal,
        prefStyle,
        prefMood,
        prefItem,
        usedPrefItem: false,
        wonAnyEvent: false,
        revealed,
        trainedPrefCount: 0,
        resonanceTier: 0
      };
    }

    getRecruitPricing() {
      return {
        free:   { cost: 0,     rerollCost: 0,   rerollStep: 0,   minFame: 0,   label: '免費入學招募（無武器常態・免費無限重刷）' },
        silver: { cost: 10000, rerollCost: 200, rerollStep: 200, minFame: 180, label: '白銀推薦招募（需名聲180・武器率 45%・重刷 200 G 起遞增）' },
        gold:   { cost: 28000, rerollCost: 450, rerollStep: 400, minFame: 450, label: '黃金名門招募（需名聲450・武器率 82%・重刷 450 G 起遞增）' }
      };
    }

    getRecruitRerollCost(tier, rerollCount) {
      const p = this.getRecruitPricing()[tier];
      if (!p || !p.rerollCost) return 0;
      const n = Math.max(0, Number(rerollCount) || 0);
      return p.rerollCost + n * (p.rerollStep || 0);
    }

    generateRecruitCandidates(tier, useTraitCharm) {
      const fameBonus = Math.min(0.14, this.fame / 900);
      const baseWepChance = tier === 'free' ? 0 : (tier === 'gold' ? 0.82 : 0.45);
      const wepChance = tier === 'free' ? 0 : clamp(baseWepChance + (useTraitCharm ? 0.24 : 0), 0, 0.96);

      const candidates = [];
      const batchNames = new Set();
      for (let i = 0; i < 3; i++) {
        const persona = pick(PERSONALITIES, this.rng);
        const growthA = pick(['早熟', '普通', '晚成'], this.rng);
        const growthB = pick(['持續', '爆發', '正常曲線', '特殊曲線'], this.rng);
        const hasWeapon = this.rng() < wepChance;
        const wt = hasWeapon ? this._pickWeaponTrait() : null;
        const arch = pick(STARTER_ARCHETYPES, this.rng);

        // Tier-calibrated gacha: Free starters are humble (mostly E/D/C, max 1-2 B, ultra-rare 1 A, NEVER S!)
        const shuffledStats = [...STAT_KEYS].sort(() => this.rng() - 0.5);
        const spikeCount = tier === 'gold' ? 3 : (tier === 'silver' ? 2 : 1);
        const dumpCount  = tier === 'gold' ? 2 : (tier === 'silver' ? 2 : 3);
        const spikes = new Set(shuffledStats.slice(0, spikeCount));
        const dumps  = new Set(shuffledStats.slice(spikeCount, spikeCount + dumpCount));

        const luckRoll = (this.rng() - 0.50) * (tier === 'free' ? 0.14 : 0.28);
        const tierBaseBonus = (tier === 'gold' ? 0.14 : (tier === 'silver' ? 0.02 : -0.22)) + (tier === 'free' ? 0 : fameBonus) + luckRoll;

        const growthRanks = {};
        const stats = {};
        let freeACount = 0;
        let freeBCount = 0;
        STAT_KEYS.forEach(k => {
          let statBonus = tierBaseBonus;
          if (spikes.has(k)) statBonus += (tier === 'gold' ? 0.34 : (tier === 'silver' ? 0.24 : 0.18));
          if (dumps.has(k))  statBonus -= (tier === 'free' ? 0.22 : 0.28);
          let rk = this._rollGrowthRank(statBonus);

          // Tier floors & ceilings:
          // - Silver: floor = D (all E probability merged into D)
          // - Gold:   floor = C (all D & E probability merged into C)
          // - Free:   humble starter ceiling (max 2 B, rare 1 A, never S)
          if (tier === 'silver') {
            if (rk === 'E') rk = 'D';
          } else if (tier === 'gold') {
            if (rk === 'E' || rk === 'D') rk = 'C';
          } else if (tier === 'free') {
            if (rk === 'S') rk = 'B';
            if (rk === 'A') {
              if (freeACount === 0 && spikes.has(k) && this.rng() < 0.22) { freeACount++; }
              else rk = 'B';
            }
            if (rk === 'B') {
              if (freeBCount < 2) freeBCount++;
              else rk = 'C';
            }
          }
          growthRanks[k] = rk;
        });

        // GOLD SSR GUARANTEE: Unmistakably stronger than Silver! Guaranteed >= 2 S ranks + >= 1 A rank (still keeping 1-2 spiky weak stats!)
        if (tier === 'gold') {
          const spikeArr = [...spikes];
          if (spikeArr[0]) growthRanks[spikeArr[0]] = 'S';
          if (spikeArr[1]) growthRanks[spikeArr[1]] = 'S';
          if (spikeArr[2] && RANK_ORDER.indexOf(growthRanks[spikeArr[2]]) < 4) growthRanks[spikeArr[2]] = 'A';
        }

        STAT_KEYS.forEach(k => {
          const rk = growthRanks[k];
          const rkIdx = RANK_ORDER.indexOf(rk);
          const base = (k === 'hp')
            ? (tier === 'gold' ? 235 : (tier === 'silver' ? 195 : 175))
            : (tier === 'gold' ? 114 : (tier === 'silver' ? 98 : 91));
          const bonus = rkIdx * ((k === 'hp') ? (tier === 'gold' ? 20 : 15) : (tier === 'gold' ? 12 : 9));
          const jitter = Math.round((this.rng() - 0.5) * (k === 'hp' ? 24 : 18));
          stats[k] = Math.max(55, Math.round(base + bonus + jitter));
        });

        const outfit = (wt && this.rng() < 0.75) ? wt.outfitHint : pick(['pe','sailor','tennis','volleyball','kendo'], this.rng);
        const hair = pick(this.styleHairs, this.rng).id;
        const hairColorIdx = Math.floor(this.rng() * 8);

        const starterSkills = arch.skills.map(id => ({ id, lv: 1, locked: false }));
        if (wt) {
          const baseLv = tier === 'gold' ? 2 : 1;
          const physId = wt.physSkillId || wt.skillId;
          const magId = wt.magSkillId;
          starterSkills[starterSkills.length - 1] = { id: physId, lv: baseLv, locked: false };
          if (magId && !starterSkills.some(x => x.id === magId)) {
            starterSkills.push({ id: magId, lv: baseLv, locked: false });
          }
        }
        if (tier === 'gold') {
          const bonusPool = ['pierce_palm','homing_lance','crescent_wave','mana_slash','star_lance','quake_stomp'].filter(id => !starterSkills.some(x => x.id === id));
          if (bonusPool.length) starterSkills.push({ id: pick(bonusPool, this.rng), lv: 2, locked: false });
        }

        candidates.push({
          name: (() => { const nm = this._pickUniqueName(batchNames); batchNames.add(nm); return nm; })(),
          archetype: arch.label,
          outfit, hair, hairColorIdx,
          personality: persona.name,
          personalityKey: persona.key,
          obedienceBase: persona.obedience,
          moodResist: persona.moodResist,
          giftChance: persona.giftChance,
          growthA, growthB, growthRanks, stats,
          traitWeapon: wt ? wt.weapon : null,
          traitName: wt ? `${wt.trait}【${wt.rarity}】` : '無武器（常態型）',
          passiveKey: wt ? null : pick(UNARMED_PASSIVES, this.rng).key,
          maxLifespan: (tier === 'gold' ? 126 : 112) + (growthA === '晚成' ? 24 : (growthA === '早熟' ? -6 : 0)) + Math.floor(this.rng() * 24),
          wishes: this._generateWishes(persona),
          skills: starterSkills
        });
      }
      return candidates;
    }

    getMentorInheritSkillLimit(mentor) {
      if (!mentor) return 0;
      const nextGen = (mentor.lineageGen || 1) + 1;
      const base = (nextGen >= 5) ? 3 : (nextGen >= 3 ? 2 : 1);
      return base + (mentor.extraSkillSlots || 0);
    }

    getMentorRenewCost(mentor) {
      if (!mentor) return null;
      const cnt = mentor.renewCount || 0;
      if (cnt >= 2) return null;
      return cnt === 0 ? 6000 : 11000;
    }

    renewMentor(mentorId) {
      const m = this.mentors.find(x => x.id === mentorId);
      if (!m) return { error: '找不到該位導師' };
      const cost = this.getMentorRenewCost(m);
      if (cost === null) return { error: '此導師已達續約上限（最多 2 次）！' };
      if (this.gold < cost) return { error: `資金不足（需 ${cost.toLocaleString()} G）` };
      this.gold -= cost;
      m.usesLeft = (m.usesLeft || 0) + 1;
      m.renewCount = (m.renewCount || 0) + 1;
      this._log(`🏆 榮譽導師進修：為「${m.name}」續約指導次數 +1（-${cost.toLocaleString()} G，目前剩餘 ${m.usesLeft} 次）！`);
      return { ok: true, mentor: m, cost };
    }

    getMentorSlotExpandCost(mentor) {
      if (!mentor) return null;
      if ((mentor.extraSkillSlots || 0) >= 1) return null;
      return 9000;
    }

    expandMentorSkillSlot(mentorId) {
      const m = this.mentors.find(x => x.id === mentorId);
      if (!m) return { error: '找不到該位導師' };
      const cost = this.getMentorSlotExpandCost(m);
      if (cost === null) return { error: '此導師已擴充過招式傳承格！' };
      if (this.gold < cost) return { error: `資金不足（需 ${cost.toLocaleString()} G）` };
      this.gold -= cost;
      m.extraSkillSlots = 1;
      this._log(`📘 榮譽導師進修：「${m.name}」招式傳承格永久 +1（-${cost.toLocaleString()} G，現在可傳承 ${this.getMentorInheritSkillLimit(m)} 招）！`);
      return { ok: true, mentor: m, cost };
    }

    getSkillCoachCost(sk) {
      if (!sk) return 0;
      return 800 + (sk.lv || 1) * 700;
    }

    coachSkill(idx) {
      const s = this.student;
      if (!s || !s.skills[idx]) return { error: '找不到招式' };
      if ((this.monthlySkillCoachLeft || 0) <= 0) return { error: '本月招式特訓私教次數（1次）已用完，請下月再預約！' };
      this._ensureStudentSkillsMeta(s);
      const sk = s.skills[idx];
      if (sk.equipped === false) return { error: '請先將該招式裝備到出戰槽再進行特訓！' };
      if ((sk.lv || 1) >= 10) return { error: '此招式已達 Lv.10 滿級！' };
      const cost = this.getSkillCoachCost(sk);
      if (this.gold < cost) return { error: `資金不足（需 ${cost.toLocaleString()} G）` };
      this.gold -= cost;
      sk.lv = (sk.lv || 1) + 1;
      this.monthlySkillCoachLeft = Math.max(0, (this.monthlySkillCoachLeft || 1) - 1);
      const def = this.skillMap[sk.id];
      this._log(`🎯 聘請招式特訓私教（-${cost.toLocaleString()} G）：「${def ? def.name : sk.id}」升至 Lv.${sk.lv}！`);
      const awakened = this._checkWeaponUltimateAwakening();
      this._syncCodexAndAchievements();
      return { ok: true, skillDef: def, newLv: sk.lv, cost, awakened };
    }

    _ensureStudentSkillsMeta(s) {
      if (!s || !Array.isArray(s.skills)) return;
      let eqCount = 0;
      let focCount = 0;
      s.skills.forEach(sk => {
        if (sk.equipped === undefined) {
          sk.equipped = (eqCount < 9);
        } else if (sk.equipped && eqCount >= 9) {
          sk.equipped = false;
        }
        if (sk.equipped) eqCount++;
        if (sk.focused && sk.equipped && focCount < 2) {
          focCount++;
        } else {
          sk.focused = false;
        }
      });
      if (eqCount === 0 && s.skills.length > 0) {
        s.skills[0].equipped = true;
      }
    }

    toggleSkillEquip(idx) {
      const s = this.student;
      if (!s || !s.skills[idx]) return { error: '找不到招式' };
      this._ensureStudentSkillsMeta(s);
      const sk = s.skills[idx];
      const eqCount = s.skills.filter(x => x.equipped).length;
      if (sk.equipped) {
        if (eqCount <= 1) return { error: '至少須保留 1 招在出戰槽！' };
        sk.equipped = false;
        sk.focused = false;
        return { equipped: false };
      } else {
        if (eqCount >= 9) return { error: '出戰槽已滿（上限 9 招），請先將一招收進書庫！' };
        sk.equipped = true;
        return { equipped: true };
      }
    }

    toggleSkillFocus(idx) {
      const s = this.student;
      if (!s || !s.skills[idx]) return { error: '找不到招式' };
      this._ensureStudentSkillsMeta(s);
      const sk = s.skills[idx];
      if (!sk.equipped) return { error: '請先將此招裝備至出戰槽再設為重點修練！' };
      if (sk.focused) {
        sk.focused = false;
        return { focused: false };
      } else {
        const focCount = s.skills.filter(x => x.equipped && x.focused).length;
        if (focCount >= 2) return { error: '重點修練最多同時指定 2 招！請先取消其中一招的星標。' };
        sk.focused = true;
        return { focused: true };
      }
    }

    _pickSkillForLevelUp(s) {
      if (!s || !Array.isArray(s.skills) || s.skills.length === 0) return null;
      this._ensureStudentSkillsMeta(s);
      const equippedPool = s.skills.filter(sk => sk.equipped && (sk.lv || 1) < 10);
      if (equippedPool.length === 0) return null;
      const focusedPool = equippedPool.filter(sk => sk.focused);
      const otherPool = equippedPool.filter(sk => !sk.focused);
      if (focusedPool.length > 0) {
        if (otherPool.length === 0 || this.rng() < 0.75) {
          return pick(focusedPool, this.rng);
        }
        return pick(otherPool, this.rng);
      }
      return pick(equippedPool, this.rng);
    }

    recruitStudent(candidate, mentorId, inheritWeaponTrait, customName, selectedMentorSkillIds) {
      const s = JSON.parse(JSON.stringify(candidate));
      if (customName && String(customName).trim()) s.name = String(customName).trim().slice(0, 14);
      s.lifespan = s.maxLifespan;
      s.ageWeeks = 0;
      s.fatigue = 0;
      s.mood = 52;       // starts steady
      s.bodyType = 50;   // starts standard
      s.affinity = 24;   // starts low, unlocks gradually
      s.leagueRankIdx = 0;
      s.clearedRanks = [];
      s.ownedOutfits = Array.from(new Set(['pe', s.outfit]));
      s.ownedHairs = Array.from(new Set(['short_bob', s.hair]));
      s.ownedHairColors = [s.hairColorIdx || 0];
      s.skills.forEach((sk, i) => { sk.equipped = i < 9; sk.focused = false; });
      s.trainCount = 0;
      s.restCount = 0;
      s.expeditionCount = 0;
      s.battleCount = 0;
      s.battleWins = 0;
      s.battleLosses = 0;
      s.dressCount = 0;
      s.revealedGrowthB = false;
      s.revealedPersonaDetail = false;
      s.discoveredIdealMoods = [];
      s.discoveredBadMoods = [];
      s.warned12Weeks = false;

      const inheritReport = [];

      // FREE 3-Use Graduation Mentor Inheritance (Generational Legacy: 越接越強!)
      s.lineageGen = 1;
      if (mentorId) {
        const mentor = this.mentors.find(m => m.id === mentorId && m.usesLeft > 0);
        if (mentor) {
          mentor.usesLeft--;
          s.mentorName = mentor.name;
          s.lineageGen = (mentor.qualifiedLineage !== false) ? ((mentor.lineageGen || 1) + 1) : 1;
          const resBoost = (mentor.resonanceTier >= 2) ? 0.20 : 0;
          const statRatio = (mentor.resonanceTier >= 2) ? 0.18 : 0.14;
          const hpCap = (mentor.resonanceTier >= 2) ? 210 : 170;
          const nonHpCap = (mentor.resonanceTier >= 2) ? 145 : 115;

          STAT_KEYS.forEach(k => {
            const cap = (k === 'hp') ? hpCap : nonHpCap;
            const add = Math.min(cap, Math.round(mentor.stats[k] * statRatio));
            s.stats[k] = Math.min(999, s.stats[k] + add);
          });
          const genBonusPct = Math.min(18, (s.lineageGen - 1) * 3);
          inheritReport.push(`🔥 第 ${s.lineageGen} 代血脈傳承！導師「${mentor.name}」免費指導（剩 ${mentor.usesLeft} 次）：初期 8 圍大幅繼承＋訓練效率永久 +${genBonusPct}%！`);

          // NEW: Mentor's top 2 strongest stats can BREAKTHROUGH student's Growth Rank by +1 tier!
          const top2Stats = [...STAT_KEYS].sort((a, b) => mentor.stats[b] - mentor.stats[a]).slice(0, 2);
          const btProb = clamp(0.65 + resBoost, 0.65, 0.90);
          top2Stats.forEach(k => {
            const curIdx = RANK_ORDER.indexOf(s.growthRanks[k]);
            if (curIdx < 5 && this.rng() < btProb) {
              const oldR = s.growthRanks[k];
              s.growthRanks[k] = RANK_ORDER[curIdx + 1];
              inheritReport.push(`⚡ 血脈天賦突破！「${k.toUpperCase()}」成長率由 ${oldR} 躍升為 ${s.growthRanks[k]}！`);
            }
          });

          if (inheritWeaponTrait && mentor.traitWeapon) {
            const prob = clamp(0.72 + (mentor.personalityKey === s.personalityKey ? 0.12 : 0) + resBoost, 0.65, 0.96);
            if (this.rng() < prob) {
              const oldTraitWeapon = (s.traitWeapon && s.traitWeapon !== mentor.traitWeapon) ? s.traitWeapon : null;
              const oldTraitName = oldTraitWeapon ? s.traitName : null;
              if (oldTraitWeapon) {
                s.skills = s.skills.filter(x => {
                  const sd = this.skillMap[x.id];
                  return !(sd && sd.weaponTag === oldTraitWeapon);
                });
              }
              s.traitWeapon = mentor.traitWeapon;
              s.traitName = mentor.traitName + '（繼承）';
              const wtDef = WEAPON_TRAITS.find(w => w.weapon === s.traitWeapon);
              if (wtDef) {
                [wtDef.physSkillId, wtDef.magSkillId].forEach(sid => {
                  if (sid && this.skillMap[sid] && !s.skills.some(x => x.id === sid)) {
                    s.skills.push({ id: sid, lv: 1, locked: false, equipped: true, focused: false });
                  }
                });
              }
              inheritReport.push(`✨ 成功繼承武器特質「${mentor.traitName}」${oldTraitName ? `（已覆蓋原特質「${oldTraitName}」）` : ''}！`);
            } else {
              inheritReport.push(`武器特質繼承未觸發（機率 ${Math.round(prob*100)}%）。`);
            }
          }

          const maxInherit = this.getMentorInheritSkillLimit(mentor);
          let chosenSkills = [];
          if (Array.isArray(selectedMentorSkillIds) && selectedMentorSkillIds.length > 0) {
            const idSet = new Set(selectedMentorSkillIds.slice(0, maxInherit));
            chosenSkills = mentor.skills.filter(ms => idSet.has(ms.id)).slice(0, maxInherit);
          } else {
            chosenSkills = [...mentor.skills].sort((a, b) => b.lv - a.lv).slice(0, maxInherit);
          }
          chosenSkills.forEach(ms => {
            const skDef = this.skillMap[ms.id];
            if (!skDef) return;
            if (skDef.weaponTag && skDef.weaponTag !== s.traitWeapon) {
              inheritReport.push(`⚠️ 「${skDef.name}」需搭配專屬武器特質，未能繼承。`);
              return;
            }
            const existing = s.skills.find(x => x.id === ms.id);
            if (existing) {
              existing.lv = Math.max(existing.lv, ms.lv);
              inheritReport.push(`📘 相同招式「${skDef.name}」完整繼承熟練度 Lv.${existing.lv}！`);
            } else {
              const eqCount = s.skills.filter(x => x.equipped !== false).length;
              const newLv = Math.max(1, (ms.lv || 1) - 2);
              s.skills.push({ id: ms.id, lv: newLv, locked: false, equipped: eqCount < 9, focused: false });
              inheritReport.push(`🌟 世代自選繼承「${skDef.name}」Lv.${newLv}（導師 Lv.${ms.lv} − 2）！`);
            }
          });

          if (mentor.usesLeft <= 0) {
            this.hallOfFame.push(mentor);
            this.mentors = this.mentors.filter(m => m.id !== mentor.id);
          }
        }
      }

      // Assign 2 concrete per-student Career Milestones (short/mid-term goals!)
      const nextTargetRank = (this.fame >= 260) ? 'A' : (this.fame >= 120 ? 'B' : (this.fame >= 40 ? 'C' : 'D'));
      const statGoal = (this.fame >= 260) ? 700 : (this.fame >= 120 ? 520 : 340);
      s.milestones = [
        { id: 'ms_rank',  label: `奪下 ${nextTargetRank} 級（或以上）公式聯賽冠軍`, targetRank: nextTargetRank, done: false, rewardText: '名聲 +20・資金 +600G' },
        { id: 'ms_stat',  label: `任意一項能力突破 ${statGoal}（或奪下 1 座季節盃賽）`, targetStat: statGoal, done: false, rewardText: '名聲 +15・畢業導師繼承率額外 +10%' }
      ];
      s.seenUltAwaken = !!s.seenUltAwaken; s.cupWins = s.cupWins || 0; s.expeditionsDone = s.expeditionsDone || 0; s.totalMatches = s.totalMatches || 0; s.totalMatchWins = s.totalMatchWins || 0; s.styleOwnedCount = s.styleOwnedCount || 0;
      this.student = s;
      this._log(`🌸 新生「${s.name}」入學（${s.archetype}／${s.traitName}／${s.growthA}／${s.personality}）！`);
      inheritReport.forEach(r => this._log(r));
      this._syncCodexAndAchievements();
      return inheritReport;
    }

    evaluateWishes() {
      const s = this.student;
      if (!s || !s.wishes) return { metCount: 0, items: [] };
      const w = s.wishes;
      const curMoodId = getMoodState(s.mood).id;
      const moodObj = MOOD_STATES.find(m => m.id === w.prefMood);
      const facObj = this.facilities.find(f => f.id === w.prefFacility);
      const mealObj = this.meals.find(m => m.id === w.prefMeal);
      const itemObj = this.items.find(it => it.id === w.prefItem);
      const styleObj = w.prefStyle.kind === 'outfit'
        ? this.styleOutfits.find(o => o.id === w.prefStyle.id)
        : this.styleHairs.find(h => h.id === w.prefStyle.id);

      const bodyTxt = { slim: '輕盈體型 (<38)', standard: '標準體型 (38~62)', sturdy: '厚實強壯 (>62)' }[w.prefBody];
      const affTxt = '親密無間（親密 ≥70）';

      const catalog = {
        body: {
          met: (w.prefBody === 'slim' && s.bodyType < 38) || (w.prefBody === 'standard' && s.bodyType >= 38 && s.bodyType <= 62) || (w.prefBody === 'sturdy' && s.bodyType > 62),
          text: `理想體型：${bodyTxt}`
        },
        affinity: {
          met: s.affinity >= 70,
          text: `相處距離：${affTxt}`
        },
        facility: {
          met: w.trainedPrefCount >= 3,
          text: `喜愛訓練：「${facObj ? facObj.name : ''}」(達3次)`
        },
        meal: {
          met: this.currentMealId === w.prefMeal,
          text: `最愛伙食：「${mealObj ? mealObj.name : ''}」`
        },
        style: {
          met: (w.prefStyle.kind === 'outfit' && s.outfit === w.prefStyle.id) || (w.prefStyle.kind === 'hair' && s.hair === w.prefStyle.id),
          text: `憧憬造型：「${styleObj ? styleObj.name : ''}」`
        },
        mood: {
          met: curMoodId === w.prefMood,
          text: `最愛心境：處於「${moodObj ? moodObj.label : ''}」狀態`
        },
        item: {
          met: !!w.usedPrefItem,
          text: `渴望贈禮：使用過「${itemObj ? itemObj.name : ''}」`
        },
        champ: {
          met: !!w.wonAnyEvent,
          text: `榮耀渴望：奪下至少 1 座聯賽或盃賽冠軍`
        }
      };

      const activeKeys = w.activeKeys || ['body','affinity','facility','meal','style'];
      const items = activeKeys.map(k => ({
        key: k,
        revealed: !!w.revealed[k],
        met: catalog[k].met,
        text: catalog[k].text
      }));
      const metCount = items.filter(i => i.met).length;
      return { metCount, items };
    }

    _checkResonanceTrigger() {
      const s = this.student;
      if (!s) return null;
      const ev = this.evaluateWishes();
      if (ev.metCount >= 3 && s.wishes.resonanceTier < 1) {
        s.wishes.resonanceTier = 1;
        // Reveal 1 unrevealed wish + breakthrough stats!
        const unrev = Object.keys(s.wishes.revealed).filter(k => !s.wishes.revealed[k]);
        if (unrev.length > 0) s.wishes.revealed[unrev[0]] = true;
        // Boost top 2 growth stats
        const sorted = [...STAT_KEYS].sort((a, b) => RANK_ORDER.indexOf(s.growthRanks[b]) - RANK_ORDER.indexOf(s.growthRanks[a]));
        s.stats[sorted[0]] += 18;
        s.stats[sorted[1]] += 16;
        s.fatigue = Math.max(0, s.fatigue - 25);
        this.fame += 15;
        const msg = `🌟 【心境共鳴 Lv.1 觸發！】滿足了 ${s.name} 的 3 項隱藏偏好：${sorted[0].toUpperCase()}+18、${sorted[1].toUpperCase()}+16、疲勞 -25、名聲 +15！`;
        this._log(msg);
      }
      if (ev.metCount >= 4 && s.wishes.resonanceTier < 2) {
        s.wishes.resonanceTier = 2;
        this.gold += 750;
        this.fame += 25;
        // Learn a powerful expedition skill or boost all skill levels!
        const learnPool = ['pierce_palm', 'homing_lance', 'frost_bind', 'gale_roundhouse', 'quake_stomp']
          .filter(id => !s.skills.some(x => x.id === id));
        let skillNote = '';
        if (learnPool.length > 0) {
          const newId = pick(learnPool, this.rng);
          const eqCntR = s.skills.filter(x => x.equipped !== false).length;
          s.skills.push({ id: newId, lv: 2, locked: false, equipped: eqCntR < 9, focused: false });
          skillNote = `領悟覺醒技「${this.skillMap[newId].name}」！`;
        } else {
          s.skills.forEach(sk => { sk.lv = Math.min(10, sk.lv + 2); });
          skillNote = '全招式熟練度 +2！';
        }
        if (this.codex) this.codex.resonanceCount = (this.codex.resonanceCount || 0) + 1;
        const msg = `👑 【完全體共鳴 Lv.2 覺醒！】${s.name} 徹底綻放本色：${skillNote} 獲頒獎學金 +750G，畢業導師繼承率 +20%！`;
        this._log(msg);
        this._syncCodexAndAchievements();
        return msg;
      }
      return null;
    }


    _nudgeMoodTowardIdeal(s, maxStep) {
      if (!s) return '';
      const persona = PERSONALITIES.find(p => p.key === s.personalityKey);
      if (!persona || !persona.idealMoods || persona.idealMoods.length === 0) return '';
      const curState = getMoodState(s.mood);
      // Already in one of the ideal mood zones -> preserve it, never push out!
      if (persona.idealMoods.includes(curState.id)) {
        return `（維持契合狀態「${curState.label}」）`;
      }
      // Compute center of each ideal mood band and move toward the NEAREST ideal zone
      const bandCenters = { depressed: 10, calm: 30, steady: 52, upbeat: 72, hyped: 92 };
      let bestTarget = bandCenters[persona.idealMoods[0]] || 52;
      let bestDist = Infinity;
      persona.idealMoods.forEach(id => {
        const c = bandCenters[id];
        if (typeof c === 'number') {
          const d = Math.abs(s.mood - c);
          if (d < bestDist) { bestDist = d; bestTarget = c; }
        }
      });
      const step = Math.min(maxStep || 14, bestDist);
      const dir = bestTarget > s.mood ? 1 : -1;
      s.mood = clamp(Math.round(s.mood + dir * step), 0, 100);
      const nextSt = getMoodState(s.mood);
      return `（情緒靠攏契合區→${nextSt.label}）`;
    }

    _grantFocusedSkillLv(s) {
      if (!s || !s.skills || !s.skills.length) return '';
      const eqPool = s.skills.filter(sk => sk.equipped && (sk.lv || 1) < 10);
      const focused = eqPool.filter(sk => sk.focused);
      const target = focused.length ? pick(focused, this.rng) : (eqPool.length ? pick(eqPool, this.rng) : null);
      if (!target) return '';
      target.lv = Math.min(10, (target.lv || 1) + 1);
      const def = this.skillMap[target.id];
      return `招式「${def ? def.name : target.id}」熟練度升至 Lv.${target.lv}！`;
    }

    _rollMonthlyRequest(isOpening) {
      const s = this.student;
      if (!s) { this.monthlyRequest = null; return null; }
      if (this.monthlyRequest && !this.monthlyRequest.done) {
        this._log(`⏳ 上月心願「${this.monthlyRequest.title}」未完成，已隨換月自動失效。`);
      }
      this.monthlyRequest = null;
      if (isOpening) return null;

      // Gentle 30%~45% trigger chance (roughly once every 2-3 months, never a forced chore)
      const triggerChance = clamp(0.30 + ((s.affinity || 0) / 100) * 0.15, 0.30, 0.45);
      if (this.rng() > triggerChance) return null;

      const candidates = [];
      // 1. Specific training facility (free action)
      const fac = pick(this.facilities, this.rng);
      candidates.push({
        type: 'train_fac',
        targetId: fac.id,
        targetName: fac.name,
        title: `練習「${fac.name}」2 次`,
        dialogue: `「教練，這個月我想重點練習【${fac.name}】2 次！」`,
        rewardLabel: '疲勞-10・情緒靠攏契合區',
        progress: 0,
        target: 2,
        done: false
      });

      // 2. Rest request (when fatigue >= 30)
      if (s.fatigue >= 30) {
        candidates.push({
          type: 'do_rest',
          title: '安排「棉被休息」1 次',
          dialogue: '「最近訓練有點緊繃…這個月想鑽進大棉被好好睡一覺！」',
          rewardLabel: '下次任意訓練必大成功',
          progress: 0,
          target: 1,
          done: false
        });
      }

      // 3. Buy NEW outfit / hair / hair color (true spend -> best reward!)
      if (this.gold >= 900) {
        candidates.push({
          type: 'buy_style',
          title: '到造型店「購買」任一新服裝／髮型／髮色',
          dialogue: '「好想換一件全新的造型轉換心情～這個月能幫我買件新穿搭嗎？」',
          rewardLabel: '疲勞-18・重點招式+1級・情緒靠攏契合區',
          progress: 0,
          target: 1,
          done: false
        });
      }

      // 4. Buy shop item (mild bonus since the item itself already has full value)
      if (this.gold >= 300) {
        candidates.push({
          type: 'buy_item',
          title: '於商店「購買」任一補給道具 1 次',
          dialogue: '「教練～這個月順路幫我買個小補給品備著好不好？」',
          rewardLabel: '疲勞-8',
          progress: 0,
          target: 1,
          done: false
        });
      }

      // 5. Tournament challenge
      candidates.push({
        type: 'enter_tourney',
        title: '本月出賽任一場聯賽或盃賽',
        dialogue: '「這個月好想站上正式賽場檢驗訓練成果！」',
        rewardLabel: '疲勞-10・重點招式+1級',
        progress: 0,
        target: 1,
        done: false
      });

      this.monthlyRequest = pick(candidates, this.rng);
      return this.monthlyRequest;
    }

    _progressMonthlyRequest(actionType, payloadId) {
      const req = this.monthlyRequest;
      const s = this.student;
      if (!req || req.done || !s) return null;
      if (req.type !== actionType) return null;
      if (actionType === 'train_fac' && req.targetId !== payloadId) return null;

      req.progress = Math.min(req.target, (req.progress || 0) + 1);
      if (req.progress < req.target) return { progressed: true, done: false, req };

      req.done = true;
      const notes = [];
      if (req.type === 'train_fac') {
        s.fatigue = Math.max(0, s.fatigue - 10);
        notes.push('疲勞 -10');
        const mn = this._nudgeMoodTowardIdeal(s, 14);
        if (mn) notes.push(mn);
      } else if (req.type === 'do_rest') {
        s.promisedGreatAny = true;
        notes.push('下次任意訓練必大成功！');
      } else if (req.type === 'buy_style') {
        s.fatigue = Math.max(0, s.fatigue - 18);
        notes.push('疲勞 -18');
        const sn = this._grantFocusedSkillLv(s);
        if (sn) notes.push(sn);
        const mn = this._nudgeMoodTowardIdeal(s, 14);
        if (mn) notes.push(mn);
      } else if (req.type === 'buy_item') {
        s.fatigue = Math.max(0, s.fatigue - 8);
        notes.push('疲勞 -8');
      } else if (req.type === 'enter_tourney') {
        s.fatigue = Math.max(0, s.fatigue - 10);
        notes.push('疲勞 -10');
        const sn = this._grantFocusedSkillLv(s);
        if (sn) notes.push(sn);
      }

      this._log(`📌 完成本月心願【${req.title}】！${notes.join(' ')}`);
      this._syncCodexAndAchievements();
      return { progressed: true, done: true, req, notes };
    }

    _prepareMonthlyMeeting(isOpening) {
      const s = this.student;
      if (!s) return;
      this.monthlyMealChosen = false;
      this.monthlyItemsLeft = 2;
      this.monthlySkillCoachLeft = 1;
      this.chattedThisWeek = false;
      const lines = [];
      const phase = this.getGrowthPhaseInfo(s);
      const moodSt = getMoodState(s.mood);

      if (isOpening) {
        lines.push(`「教練你好！我是 ${s.name}，請多指教！（個性：${s.personality}）」`);
      } else {
        if (s.fatigue >= 55) lines.push('「最近訓練量不小呢…這個月找機會讓我睡一下雙層棉被吧。」');
        else if (phase.isBurst) lines.push('「🔥 感覺體內潛能正在劇烈湧現！現在就是我的超爆發期！」');
        else if (phase.isGolden) lines.push('「✨ 最近吸收特別快，教練我們趁黃金期衝一波吧！」');
        else if (phase.prog >= 0.72) lines.push('「🍂 體力好像有點不如從前了…或許該準備最後一場大賽後畢業當導師了。」');
        else lines.push(`「目前心情處於【${moodSt.label}】狀態，這個月要吃什麼伙食呢？」`);
      }

      // Gradually reveal hidden preferences & affinity unlocks
      const w = s.wishes;
      const unrevKeys = Object.keys(w.revealed).filter(k => !w.revealed[k]);
      const revealProb = 0.12 + (s.affinity / 100) * 0.32;
      if (!isOpening && unrevKeys.length > 0 && this.rng() < revealProb) {
        const rk = pick(unrevKeys, this.rng);
        w.revealed[rk] = true;
        const ev = this.evaluateWishes().items.find(x => x.key === rk);
        if (ev) lines.push(`💡 談話中察覺到 ${s.name} 的隱藏偏好 → 【${ev.text}】！`);
      }

      if (s.affinity >= 45 && !s.revealedPersonaDetail) {
        s.revealedPersonaDetail = true;
        const pObj = PERSONALITIES.find(p => p.key === s.personalityKey);
        if (pObj) lines.push(`🔓 親密解鎖性格特質：${pObj.desc}`);
      }
      if (s.affinity >= 60 && !s.revealedGrowthB) {
        s.revealedGrowthB = true;
        lines.push(`🔓 親密解鎖隱藏成長曲線 B：【${s.growthB}】！`);
      }

      // v5.0 Rich Special Monthly Talk Surprises (diverse items, stress relief, style ticket + dress-up request, guaranteed great-success training!)
      let giftMsg = '';
      if (!isOpening && this.rng() < Math.min(0.38, (s.giftChance || 0.15) + (s.affinity || 0) * 0.0015)) {
        const roll = this.rng();
        if (roll < 0.25) {
          this.gold += 120;
          giftMsg = '🎁 談話贈禮：打工小貼補 +120 G！';
        } else if (roll < 0.46) {
          const itemPool = [
            { id: 'energy_bar', name: '魔導能量棒' },
            { id: 'sweet_cake', name: '學園草莓聖代' },
            { id: 'slim_mint',  name: '輕盈薄荷飲' },
            { id: 'protein_shake', name: '厚實乳清奶昔' },
            { id: 'herb_tea',   name: '安神花草茶' }
          ];
          const gi = pick(itemPool, this.rng);
          this.inventory[gi.id] = (this.inventory[gi.id] || 0) + 1;
          giftMsg = `🎁 談話贈禮：收到「${gi.name} ×1」！`;
        } else if (roll < 0.64) {
          s.fatigue = Math.max(0, s.fatigue - 12);
          giftMsg = '💆‍♀️ 溫馨談心：身心舒暢，疲勞 -12！';
        } else if (roll < 0.84) {
          const pf = pick(this.facilities, this.rng);
          s.promisedGreatFacId = pf.id;
          giftMsg = `🔥 訓練約定：本月去練「${pf.name}」保證大成功一次！`;
        } else {
          // Give a free Style Ticket AND request a specific unowned outfit/hair for a Dress-Up Bonus!
          const unownedOutfits = this.styleOutfits.filter(o => o.cost > 0 && !s.ownedOutfits.includes(o.id));
          if (unownedOutfits.length > 0) {
            const wantO = pick(unownedOutfits, this.rng);
            this.inventory.style_ticket = (this.inventory.style_ticket || 0) + 1;
            s.dressRequest = { kind: 'outfit', id: wantO.id, name: wantO.name };
            giftMsg = `🎟️ 撒嬌請求：送你「星詠造型禮券 ×1」！幫她換上「${wantO.name}」會有大喜事！`;
          } else {
            this.gold += 300;
            giftMsg = '🎁 談話贈禮：學園助學金 +300 G！';
          }
        }
        lines.push(giftMsg);
      }

      // Upcoming events this month
      const cup = this.specialCups.find(c => c.month === this.month);
      const scheduleNote = cup
        ? `📅 本月賽事：第 2 週【${cup.name}】｜第 4 週【公式循環／錦標聯賽】`
        : `📅 本月賽事：第 4 週【公式循環／錦標聯賽】`;
      lines.push(scheduleNote);

      const newReq = this._rollMonthlyRequest(isOpening);
      if (newReq) {
        lines.push(`📌 本月心願委託：${newReq.dialogue}（限本月完成・獎勵：${newReq.rewardLabel}）`);
      }
      this.pendingMonthlyMeeting = {
        title: `📅 第 ${this.year} 年 ${this.month} 月・月初例會（選擇本月伙食）`,
        lines,
        giftMsg
      };
    }

    getMealCost(meal) {
      if (!meal) return 0;
      return (this.student && this.student.passiveKey === 'frugal_pro') ? Math.round(meal.cost * 0.8) : meal.cost;
    }

    getItemCost(it) {
      if (!it) return 0;
      return (this.student && this.student.passiveKey === 'frugal_pro') ? Math.round(it.cost * 0.85) : it.cost;
    }

    getExpeditionCost(exp) {
      if (!exp) return 0;
      let cost = (this.student && this.student.passiveKey === 'frugal_pro') ? Math.round(exp.cost * 0.85) : exp.cost;
      if ((this.inventory.expedition_pass || 0) > 0) cost = Math.round(cost * 0.5);
      return cost;
    }

    selectMonthlyMeal(mealId) {
      if (this.gameOver || !this.student) return false;
      const meal = this.meals.find(m => m.id === mealId) || this.meals[3];
      const s = this.student;
      this.currentMealId = meal.id;
      this.monthlyMealChosen = true;
      this.pendingMonthlyMeeting = null;

      const mealCost = this.getMealCost(meal);
      this.gold -= mealCost;
      const bagExtra = (s.traitWeapon === 'baguette') ? -4 : 0;
      s.fatigue = clamp(s.fatigue + meal.fatigueDelta + bagExtra, 0, 100);
      s.mood = clamp(s.mood + Math.round(meal.moodDelta * s.moodResist), 0, 100);
      s.bodyType = clamp(s.bodyType + meal.bodyDelta, 0, 100);
      s.affinity = clamp(s.affinity + meal.affinityDelta, 0, 100);

      let favNote = '';
      if (meal.id === s.wishes.prefMeal) {
        s.wishes.revealed.meal = true;
        s.affinity = clamp(s.affinity + 6, 0, 100);
        s.fatigue = Math.max(0, s.fatigue - 6);
        favNote = '（💖 命中隱藏最愛伙食！額外減疲勞＋親密大增！）';
      }

      const frugalNote = mealCost < meal.cost ? ' 節儉8折' : '';
      this._log(`🍽️ 第 ${this.month} 月選定伙食「${meal.name}」(-${mealCost} G${frugalNote})${favNote}`);
      if (this.gold < 0) {
        this.gameOver = true;
        this._evaluateAndRecordEndings('bankrupt');
        this.gameOverReason = `資金不足（${this.gold} G），無法支付本月伙食費，學園破產！`;
        this._log(`💀 GAME OVER：${this.gameOverReason}`);
        return false;
      }
      this._checkResonanceTrigger();
      return true;
    }


    _checkMilestones() {
      const s = this.student;
      if (!s || !s.milestones) return;
      const rankOrd = ['E','D','C','B','A','S'];
      s.milestones.forEach(ms => {
        if (ms.done) return;
        if (ms.id === 'ms_rank') {
          const reqIdx = rankOrd.indexOf(ms.targetRank);
          const maxCleared = s.clearedRanks.reduce((acc, r) => Math.max(acc, rankOrd.indexOf(r)), -1);
          if (maxCleared >= reqIdx) {
            ms.done = true;
            this.fame += 20; this.gold += 600;
            this._log(`🎯 【生涯目標達成】${ms.label}！獲得名聲 +20、獎學金 +600G！`);
          }
        } else if (ms.id === 'ms_stat') {
          const maxStat = Math.max(...STAT_KEYS.map(k => s.stats[k]));
          if (maxStat >= ms.targetStat || s.wonSpecialCup) {
            ms.done = true;
            this.fame += 15;
            s.milestoneInheritBonus = (s.milestoneInheritBonus || 0) + 0.10;
            this._log(`🎯 【生涯目標達成】${ms.label}！獲得名聲 +15、畢業導師繼承率額外 +10%！`);
          }
        }
      });
    }


    // v5.0 Direct Hero-Stage Click-to-Chat Interaction (once per week, reveals hidden preference clues!)
    // v5.0 Rich Hero-Stage Dialogue Topics ('chat' | 'cheer' | 'ask_wish')
    interactWithStudent(topic) {
      const s = this.student;
      if (!s || this.gameOver) return null;
      const mSt = getMoodState(s.mood);
      const t = topic || 'chat';
      if (this.chattedThisWeek) {
        const persona = PERSONALITIES.find(p => p.key === s.personalityKey) || PERSONALITIES[3];
        const bodyLbl = getBodyLabel(s.bodyType);
        const repeatPool = [];

        // 1. Fatigue / Mood / Physique subtle hints
        if (s.fatigue >= 60) {
          repeatPool.push(
            `「呼…肩膀有點沉重了，總覺得稍微休息一下會更好動呢。」`,
            `「腳步好像比平常慢了一點…教練，我是不是有點過勞啦？」`
          );
        } else if (s.fatigue <= 15) {
          repeatPool.push(`「精神超飽滿的！現在隨時上場特訓都沒問題！」`);
        }

        if (s.bodyType <= 34) {
          repeatPool.push(
            s.personalityKey === 'hot_blooded'
              ? `「雖然現在身形偏輕盈、閃避蠻順的，但我還是想練得更壯一點！」`
              : `「最近身手好輕巧（${bodyLbl.short}），感覺躲招特別靈活呢～」`
          );
        } else if (s.bodyType >= 66) {
          repeatPool.push(
            (s.personalityKey === 'timid_cautious' || s.personalityKey === 'perfectionist')
              ? `「唔…最近體型好像有點偏重（${bodyLbl.short}），移動起來有點卡卡的…」`
              : `「這身肌肉量（${bodyLbl.short}）撞下去應該超有威力吧！」`
          );
        } else {
          repeatPool.push(`「現在的體態維持在蠻剛好的平衡呢（${bodyLbl.short}），攻守都順手。」`);
        }

        if (persona.badMoods && persona.badMoods.includes(mSt.id)) {
          repeatPool.push(`「總覺得現在心情處於「${mSt.label}」，跟我的步調有點搭不上來…」`);
        } else if (persona.idealMoods && persona.idealMoods.includes(mSt.id)) {
          repeatPool.push(`「現在這種「${mSt.label}」的節奏，正合我的心意呢！」`);
        }

        // 2. Outfit & Hairstyle commentary
        const outfitComments = {
          pe: '「學園體育服果然最方便活動了，伸展完全不卡手！」',
          sailor: '「水手服的領結今天有歪掉嗎？感覺很有學園日常感呢。」',
          tennis: '「這套網球部百褶裙很透氣，跑動起來腳步特別輕快！」',
          volleyball: '「穿這套戰袍就想大喊一聲『我來接球』呢！」',
          kendo: '「袴裙穿起來腰背會自然挺直，連氣勢都不一樣了。」',
          ninja: '「忍者裝的布料很輕盈，潛行或高速移動都超適合。」',
          miko: '「紅白巫女服穿在身上，感覺有種莊嚴的守護力量呢。」',
          mage: '「這件星詠魔導師袍的袖口繡紋，越看越喜歡呢。」',
          paladin: '「聖騎士鎧甲雖然有點份量，但被擊中時特別安心！」',
          goth: '「這套哥德洋裝的蕾絲細節好精緻，轉身的時候超好看～」'
        };
        const hairComments = {
          short_bob: '「短鮑伯頭吹乾超快，訓練流汗也不容易打結呢。」',
          ponytail: '「高馬尾隨著跑步晃起來的樣子，我自己都覺得很有精神！」',
          long_straight: '「及腰長直髮雖然整理比較花時間，但隨風飄起來很漂亮吧？」',
          side_braid: '「側麻花辮小心翼翼編好了，今天應該不會鬆掉。」',
          double_bun: '「雙丸子頭把頭髮收得穩穩的，近身格鬥完全不會遮視線！」',
          single_bun: '「用髮簪盤起單丸子頭，感覺整個人都俐落了起來。」',
          halfbun: '「半紮丸子既保留長髮飄逸感，前面又不會亂遮眼睛，很剛好呢。」',
          princess: '「公主頭配長直髮的垂墜感，讓我都不好意思在場上太狼狽了。」',
          twintail_lace: '「今天髮箍上的蕾絲緞帶應該綁得很對稱吧？」'
        };
        if (outfitComments[s.outfit]) repeatPool.push(outfitComments[s.outfit]);
        if (hairComments[s.hair]) repeatPool.push(hairComments[s.hair]);

        // 3. Personality casual campus chatter
        const casualByPersona = {
          calm_aloof:     ['「靜下心聽風聲的話，思緒會清楚很多。」', '「圖書館靠窗的位置通常比較安靜，我很喜歡那裡。」'],
          timid_cautious: ['「只要教練在場邊看著，我就能穩穩發揮出來…」', '「賽前把裝備再檢查一遍，心裡才踏實呢。」'],
          hot_blooded:    ['「熱血起來了！下一次也要全力以赴才痛快！」', '「剛剛在操場看到別班的同學，我絕對不會輸給他們的！」'],
          diligent:       ['「今天的訓練筆記已經整理好了，隨時可以複習。」', '「基礎功夫每天做十次，久了就會變成贏過對手的關鍵。」'],
          free_spirit:    ['「照著課表走雖然不錯，但偶爾也想即興來點特別的呀！」', '「屋頂的視野超棒，有空一起去吹吹風吧～」'],
          cheerful_rival: ['「下一場不管遇到誰，我都會笑著贏下來！」', '「訓練完去商店街逛逛也不錯吧，有看到什麼好東西嗎？」'],
          frugal_calc:    ['「剛剛順便算了一下，這個月的開銷應該還有餘裕呢！」', '「學園福利社偶爾會有特價點心，記好時間很划算喔。」'],
          chuunibyou:     ['「呵…能隨意窺探吾之日常的，這世上也只有契約者你了。」', '「闇影在低語…似乎預告著不久後的宿命決戰！」'],
          laid_back:      ['「太陽暖洋洋的…坐在這裡發呆一下也蠻幸福的嘛～」', '「不用太急啦，步調對了自然就會變強的。」'],
          perfectionist:  ['「制服折線、髮型角度、呼吸節奏——全都保持在最佳狀態！」', '「再微小的破綻也不能放過，這才是完美主義的信條。」']
        };
        (casualByPersona[s.personalityKey] || [`「雖然這週聊過了，但有教練在旁邊陪著我就很安心呢！」`]).forEach(l => repeatPool.push(l));

        // 4. Weapon-Trait x Personality easter egg & Cross-Gen Mentor mention
        if (s.traitWeapon && this.dialogues && this.dialogues.weaponComments && this.dialogues.weaponComments[s.traitWeapon]) {
          const wc = this.dialogues.weaponComments[s.traitWeapon];
          const wLine = wc[s.personalityKey] || wc.default;
          if (wLine) repeatPool.push(wLine);
        }
        if (s.mentorName) {
          const mLine = this.getDialogueLine('mentor', s, { mentor: s.mentorName });
          if (mLine) repeatPool.push(mLine);
        }

        const filtered = (repeatPool.length > 1 && this._lastRepeatLine)
          ? repeatPool.filter(l => l !== this._lastRepeatLine)
          : repeatPool;
        const chosen = pick(filtered.length > 0 ? filtered : repeatPool, this.rng);
        this._lastRepeatLine = chosen;
        const repExpr = (s.fatigue >= 60 || mSt.id === 'depressed')
          ? 'hurt'
          : ((s.personalityKey === 'hot_blooded' || s.personalityKey === 'chuunibyou') ? 'fierce' : 'happy');
        return { already: true, line: chosen, expr: repExpr };
      }
      this.chattedThisWeek = true;
      let extraLine = '';
      let line = '';
      let expr = mSt.id === 'depressed' ? 'hurt' : 'happy';

      if (t === 'cheer') {
        s.affinity = clamp(s.affinity + 2, 0, 100);
        s.mood = clamp(s.mood + 5, 0, 100);
        const cheerLines = [
          `「收到教練的打氣了！感覺幹勁湧上來了！」`,
          `「嗯！下一場比賽我一定會拿出最強表現！」`,
          `「被你這麼一鼓勵，連疲勞都減輕了不少呢！」`
        ];
        line = this.getDialogueLine('cheer', s) || pick(cheerLines, this.rng);
        this._log(`💪 主舞台打氣：${s.name} 親密 +2、情緒略振`);
      } else if (t === 'ask_wish') {
        s.affinity = clamp(s.affinity + 1, 0, 100);
        const w = s.wishes;
        const unrev = w ? Object.keys(w.revealed).filter(k => !w.revealed[k]) : [];
        if (unrev.length > 0 && this.rng() < 0.62) {
          const rk = pick(unrev, this.rng);
          w.revealed[rk] = true;
          const ev = this.evaluateWishes().items.find(x => x.key === rk);
          if (ev) extraLine = `💡 發現偏好：【${ev.text}】！`;
          line = this.getDialogueLine('askWishFound', s, { clue: ev ? ev.text : '' })
            || `「欸？想知道我喜歡什麼嗎？其實啊…${ev ? ev.text : ''}！」`;
        } else {
          line = this.getDialogueLine('askWishMiss', s)
            || `「秘密～多帶我訓練或逛逛商店街，你就會慢慢懂我啦！」`;
        }
        this._log(`🔍 探聽心聲：${s.name} 親密 +1${extraLine ? '（' + extraLine + '）' : ''}`);
      } else {
        s.affinity = clamp(s.affinity + 2, 0, 100);
        const tier = s.affinity >= 75 ? 'high' : (s.affinity >= 35 ? 'mid' : 'low');
        const pLines = {
          calm_aloof:     ['「保持冷靜才能看清對手的破綻。」', '「太吵雜的地方我待不住…這裡剛剛好。」'],
          timid_cautious: ['「教練在旁邊的話，我就比較不會緊張了…」', '「今天也要小心不要受傷喔。」'],
          hot_blooded:    ['「熱血沸騰起來了！今天來場重訓吧！」', '「我想跟最強的宿敵正面對決！」'],
          frugal_calc:    ['「這個月的學園帳本還撐得住嗎？省點花比較安心呢。」', '「麵包店吐司邊其實烤一下也蠻香的喔！」'],
          chuunibyou:     ['「哼…封印在右眼的星詠魔力開始躁動了！」', '「這場命運的試煉，就由吾來終結！」'],
          laid_back:      ['「呼啊…天氣真好，好想再多睡一下棉被喔。」', '「慢慢來比較不會出錯嘛～」']
        };
        const pool = pLines[s.personalityKey] || [
          `「今天的風好舒服！目前狀態是【${mSt.label}】！」`,
          `「只要繼續特訓，我一定能追上前輩們的背影！」`,
          `「最近想去商店街看看有沒有適合我的新造型呢～」`
        ];
        line = this.getDialogueLine('chat.' + tier, s) || pick(pool, this.rng);
        const w = s.wishes;
        const unrev = w ? Object.keys(w.revealed).filter(k => !w.revealed[k]) : [];
        if (unrev.length > 0 && this.rng() < 0.30) {
          const rk = pick(unrev, this.rng);
          w.revealed[rk] = true;
          const ev = this.evaluateWishes().items.find(x => x.key === rk);
          if (ev) extraLine = `（💡 察覺偏好：【${ev.text}】）`;
        }
        // v5.9: Weekly chat stays pure affinity/preference bonding; tangible rewards moved to Monthly Talk & Monthly Requests!
        this._log(`💬 主舞台閒聊：${s.name} 親密 +2${extraLine}`);
      }
      this._checkResonanceTrigger();
      return { already: false, line: line + (extraLine && t !== 'ask_wish' ? ' ' + extraLine : ''), expr, clue: extraLine };
    }

    resolveRandomEvent(choiceIdx) {
      const ev = this.pendingRandomEvent;
      if (!ev || !this.student) return null;
      const ch = ev.choices[choiceIdx];
      if (!ch) return null;
      this.pendingRandomEvent = null;
      const s = this.student;
      const fx = ch.fx || {};
      if (fx.gold) {
        if (fx.gold < 0 && this.gold < Math.abs(fx.gold)) {
          this._log(`💰 資金不足，改以平靜方式結束事件。`);
          return { ok: false };
        }
        this.gold += fx.gold;
      }
      if (fx.fame) this.fame = Math.max(0, this.fame + fx.fame);
      if (fx.fatigue) s.fatigue = clamp(s.fatigue + fx.fatigue, 0, 100);
      if (fx.mood) s.mood = clamp(s.mood + Math.round(fx.mood * s.moodResist), 0, 100);
      if (fx.body) s.bodyType = clamp(s.bodyType + fx.body, 0, 100);
      if (fx.affinity) s.affinity = clamp(s.affinity + fx.affinity, 0, 100);
      if (fx.item) this.inventory[fx.item] = (this.inventory[fx.item] || 0) + (fx.itemQty || 1);
      if (fx.learnSkillId && this.skillMap[fx.learnSkillId] && !s.skills.some(x => x.id === fx.learnSkillId)) {
        const equippedCnt = s.skills.filter(x => x.equipped).length;
        s.skills.push({ id: fx.learnSkillId, lv: 1, locked: false, equipped: equippedCnt < 6, focused: false });
        this._syncCodexAndAchievements();
      }
      if (fx.allStats) {
        STAT_KEYS.forEach(k => { s.stats[k] = Math.min(999, s.stats[k] + fx.allStats); });
      }
      if (fx.stats) {
        Object.entries(fx.stats).forEach(([k, v]) => {
          s.stats[k] = clamp(s.stats[k] + v, 20, 999);
        });
      }
      this._log(`🎲 突發事件「${ev.title}」選擇【${ch.label.split('（')[0]}】！`);
      this._checkMilestones();
      this._checkResonanceTrigger();
      return { ok: true, fx };
    }

    chooseExpeditionSkill(skillId) {
      const s = this.student;
      if (!s || !this.pendingSkillChoices) return null;
      const skDef = this.skillMap[skillId];
      this.pendingSkillChoices = null;
      if (!skDef) return null;
      if (!s.skills.some(x => x.id === skillId)) {
        const eqCntE = s.skills.filter(x => x.equipped !== false).length;
      s.skills.push({ id: skillId, lv: 1, locked: false, equipped: eqCntE < 9, focused: false });
        this._log(`🌟 修行領悟選定新招：「${skDef.name}」！`);
      }
      return skDef;
    }

    _advanceWeeks(numWeeks, extraLifespanLoss) {
      const s = this.student;
      for (let i = 0; i < numWeeks; i++) {
        s.ageWeeks++;
        this.chattedThisWeek = false;
        let lifeLoss = 1 + (i === 0 ? (extraLifespanLoss || 0) : 0);
        if (s.fatigue >= 78) {
          lifeLoss += 1;
          this._log(`⚠️ ${s.name} 嚴重過勞，競技黃金期額外折損！`);
        }
        s.lifespan = Math.max(0, s.lifespan - lifeLoss);
        if (s.lifespan <= 12 && s.lifespan > 0 && !s.warned12Weeks) {
          s.warned12Weeks = true;
          this.pending12WeekNotice = `⏳ 【黃金期倒數提醒】${s.name} 的競技黃金期大約只剩最後 12 週（約 3 個月）了！建議安排最後衝刺大賽，準備辦理畢業登錄導師！`;
          this._log(this.pending12WeekNotice);
        }

        this.week++;
        if (this.week > 4) {
          this.week = 1;
          this.month++;
          if (this.month > 12) {
            this.month = 1;
            this.year++;
          }
          if (s.lifespan > 0 && !this.gameOver) {
            this._prepareMonthlyMeeting(false);
          }
        }
      }
      this._checkMilestones();
      this._checkResonanceTrigger();
      if (!this.pendingMonthlyMeeting && !this.pendingRandomEvent && !this.activeTournament && !this.pendingSkillChoices && this.student && this.student.lifespan > 0) {
        this._checkWeaponUltimateAwakening();
      }
      if (!this.pendingMonthlyMeeting && !this.pendingRandomEvent && !this.activeTournament && !this.pendingSkillChoices && this.student && this.student.lifespan > 0 && numWeeks === 1 && this.rng() < 0.08) {
        if (this.student.traitWeapon && TRAIT_EVENTS[this.student.traitWeapon] && !this.student.seenTraitEvent && this.rng() < 0.40) {
          this.student.seenTraitEvent = true;
          this.pendingRandomEvent = TRAIT_EVENTS[this.student.traitWeapon];
        } else {
          this.pendingRandomEvent = pick(RANDOM_EVENTS, this.rng);
        }
      }
    }

    getTrainingBonusInfo(fac) {
      const s = this.student;
      const persona = PERSONALITIES.find(p => p.key === s.personalityKey) || PERSONALITIES[3];
      const moodSt = getMoodState(s.mood).id;
      let moodMult = 1.0;
      let failPenalty = 0;
      let note = '';

      if (persona.idealMoods.includes(moodSt)) {
        moodMult = 1.16;
        note = `✨ 契合性格狀態(${getMoodState(s.mood).label}) +16%`;
      } else if (persona.badMoods.includes(moodSt)) {
        moodMult = 0.86;
        failPenalty += 0.08;
        note = `⚠️ 不適狀態(${getMoodState(s.mood).label}) -14%`;
      }

      // BodyType training failure risk
      if (fac.bodyRisk === 'slim' && s.bodyType < 22) {
        failPenalty += 0.22;
        note += '｜過瘦力量訓易失敗';
      }
      if (fac.bodyRisk === 'heavy' && s.bodyType > 78) {
        failPenalty += 0.22;
        note += '｜過胖敏捷訓易失敗';
      }
      if (persona.key === 'timid_cautious' && s.bodyType > 68) {
        failPenalty += 0.08;
        note += '｜膽小型對過壯體型不自在';
      }
      return { moodMult, failPenalty, note };
    }

    doTrain(facilityId) {
      if (this.gameOver || !this.student || this.student.lifespan <= 0 || !this.monthlyMealChosen) return null;
      const fac = this.facilities.find(f => f.id === facilityId);
      if (!fac) return null;
      const s = this.student;
      const facLv = this.facilityLevels[fac.id] || 1;
      const facMult = 1.0 + (facLv - 1) * 0.18;
      const phase = this.getGrowthPhaseInfo(s);
      const tBonus = this.getTrainingBonusInfo(fac);
      const curMoodId = getMoodState(s.mood).id;
      if (!s.discoveredIdealMoods) s.discoveredIdealMoods = [];
      if (!s.discoveredBadMoods) s.discoveredBadMoods = [];
      if (tBonus.moodMult > 1.05 && !s.discoveredIdealMoods.includes(curMoodId)) {
        s.discoveredIdealMoods.push(curMoodId);
      } else if (tBonus.moodMult < 0.95 && !s.discoveredBadMoods.includes(curMoodId)) {
        s.discoveredBadMoods.push(curMoodId);
      }

      const baseFail = s.fatigue >= 60 ? clamp((s.fatigue - 50) / 95, 0, 0.55) : 0;
      const pipeRed = (s.traitWeapon === 'pipe' && fac.tier === 'heavy') ? -0.10 : 0;
      const totalFail = clamp(baseFail + tBonus.failPenalty + pipeRed, 0, 0.72);

      if (this.rng() < totalFail) {
        s.fatigue = clamp(s.fatigue + Math.round(fac.fatigue * 0.65), 0, 100);
        s.mood = clamp(s.mood - Math.round(10 * s.moodResist), 0, 100);
        this._log(`💦 ${s.name} 在「${fac.name}」訓練失敗！（疲勞或體型/狀態不適）`);
        this._advanceWeeks(1, 1);
        return { success: false, facility: fac, deltas: {} };
      }

      // Great Success chance when in ideal mood!
      const promisedGreat = !!s.promisedGreatAny || (s.promisedGreatFacId === fac.id);
      if (s.promisedGreatAny) s.promisedGreatAny = false;
      if (promisedGreat) s.promisedGreatFacId = null;
      const isGreat = promisedGreat || (tBonus.moodMult > 1.05 && this.rng() < 0.18);
      const greatMult = isGreat ? 1.35 : 1.0;

      const deltas = {};
      Object.entries(fac.gains).forEach(([k, baseVal]) => {
        const rankM = GROWTH_RANK_MULT[s.growthRanks[k] || 'C'];
        const lineageMult = 1.0 + Math.min(0.18, ((s.lineageGen || 1) - 1) * 0.03);
        const passiveTrainMult = (s.passiveKey === 'diligent_ex' && fac.tier === 'light') ? 1.12 : ((s.traitWeapon === 'axe' && (fac.id === 'heavy_power' || fac.id === 'heavy_fortress')) ? 1.10 : 1.0);
        const raw = baseVal * rankM * facMult * lineageMult * passiveTrainMult * phase.multA * phase.multB * tBonus.moodMult * greatMult * (0.80 + this.rng() * 0.40);
        const gain = Math.max(1, Math.round(raw));
        s.stats[k] = Math.min(999, s.stats[k] + gain);
        deltas[k] = gain;
      });
      Object.entries(fac.penalties || {}).forEach(([k, penVal]) => {
        const actual = Math.min(0, penVal);
        s.stats[k] = Math.max(20, s.stats[k] + actual);
        deltas[k] = actual;
      });

      s.fatigue = clamp(s.fatigue + fac.fatigue, 0, 100);
      s.bodyType = clamp(s.bodyType + fac.bodyDelta, 0, 100);
      s.mood = clamp(s.mood + Math.round(fac.moodDelta * s.moodResist), 0, 100);
      s.affinity = clamp(s.affinity + 1, 0, 100);

      if (fac.id === s.wishes.prefFacility) {
        s.wishes.trainedPrefCount++;
        if (s.wishes.trainedPrefCount >= 2) s.wishes.revealed.facility = true;
      }
      this._progressMonthlyRequest('train_fac', fac.id);

      if (fac.id === 'heavy_dual' && s.skills.length > 0 && this.rng() < 0.50) {
        const sk = this._pickSkillForLevelUp(s);
        if (sk && sk.lv < 10) {
          sk.lv++;
          const d = this.skillMap[sk.id];
          this._log(`⭐ 演武精進！「${d ? d.name : sk.id}」熟練度升至 Lv.${sk.lv}${sk.focused ? '（★重點修練）' : ''}！`);
        }
      }

      const gainStr = Object.entries(deltas).map(([k, v]) => `${k.toUpperCase()}${v >= 0 ? '+' + v : v}`).join(' ');
      s.trainCount = (s.trainCount || 0) + 1;
      this._log(`${isGreat ? '🌟 大成功！' : '🏋️'} ${s.name}「${fac.name} Lv.${facLv}」：${gainStr}`);
      this._advanceWeeks(1, 0);
      this._syncCodexAndAchievements();
      return { success: true, isGreat, facility: fac, deltas };
    }

    doRest() {
      if (this.gameOver || !this.student || this.student.lifespan <= 0 || !this.monthlyMealChosen) return null;
      const s = this.student;
      const rec = 40 + Math.floor(this.rng() * 10);
      s.fatigue = clamp(s.fatigue - rec, 0, 100);
      this._progressMonthlyRequest('do_rest');
      // Resting gently pulls extreme mood back toward steady (~55)
      if (s.mood < 55) s.mood = clamp(s.mood + 6, 0, 100);
      else if (s.mood > 75) s.mood = clamp(s.mood - 5, 0, 100);
      s.restCount = (s.restCount || 0) + 1;
      this._log(`🛏️ ${s.name} 窩進雙層大棉被休養一週（疲勞 -${rec}）！`);
      this._advanceWeeks(1, 0);
      this._syncCodexAndAchievements();
      return { recovered: rec };
    }

    doExpedition(expId) {
      if (this.gameOver || !this.student || this.student.lifespan <= 0 || !this.monthlyMealChosen) return null;
      const exp = this.expeditions.find(e => e.id === expId);
      if (!exp) return null;
      const useVoucher = (this.inventory.expedition_pass || 0) > 0;
      const cost = this.getExpeditionCost(exp);
      if (this.gold < cost) return { error: `資金不足（需 ${cost} G）` };

      this.gold -= cost;
      if (useVoucher) this.inventory.expedition_pass--;

      const s = this.student;
      const phase = this.getGrowthPhaseInfo(s);
      const deltas = {};
      Object.entries(exp.gains).forEach(([k, baseVal]) => {
        const rankM = GROWTH_RANK_MULT[s.growthRanks[k] || 'C'];
        const gain = Math.max(4, Math.round(baseVal * (0.75 + rankM * 0.45) * Math.max(0.85, phase.multA)));
        s.stats[k] = Math.min(999, s.stats[k] + gain);
        deltas[k] = gain;
      });
      s.fatigue = clamp(s.fatigue + exp.fatigue, 0, 100);
      s.bodyType = clamp(s.bodyType + exp.bodyDelta, 0, 100);
      s.mood = clamp(s.mood + Math.round(exp.moodDelta * s.moodResist), 0, 100);
      s.affinity = clamp(s.affinity + 4, 0, 100);

      // High chance (78%) to learn one of the destination's exclusive skills!
      let learnedSkill = null;
      const unlearned = exp.learnableSkills.filter(id => !s.skills.some(x => x.id === id));
      if (unlearned.length > 0 && this.rng() < 0.78) {
        const newId = pick(unlearned, this.rng);
        s.skills.push({ id: newId, lv: 1, locked: false });
        learnedSkill = this.skillMap[newId];
      }

      const gainStr = Object.entries(deltas).map(([k, v]) => `${k.toUpperCase()}+${v}`).join(' ');
      const skStr = learnedSkill ? `｜🌟 領悟新招「${learnedSkill.name}」！` : '｜未領悟新招（下次再試）';
      this._log(`✈️ 海外交流修行「${exp.name}」(4週, -${cost}G${useVoucher ? ' 半價券' : ''})：${gainStr}${skStr}`);
      const pLoss = exp.primeCost || 3;
      this._log(`⏳ 海外交流微幅多耗 1 週黃金期。`);
      this._advanceWeeks(exp.weeks, pLoss);
      return { success: true, exp, cost, deltas, learnedSkill };
    }


    // v5.0 Expedition with optional Wild Ambush Duel!
    prepareExpedition(expId) {
      if (this.gameOver || !this.student || this.student.lifespan <= 0 || !this.monthlyMealChosen) return null;
      const exp = this.expeditions.find(e => e.id === expId);
      if (!exp) return null;
      const useVoucher = (this.inventory.expedition_pass || 0) > 0;
      const cost = this.getExpeditionCost(exp);
      if (this.gold < cost) return { error: `資金不足（需 ${cost} G）` };

      // 38% chance of wild dojo master ambush!
      const hasAmbush = this.rng() < 0.38;
      if (!hasAmbush) {
        return this.completeExpedition(expId, false, false, false);
      }
      const ambushOpp = this._generateOpponent(exp.ambushAvg || 240, 2, exp.theme, 7);
      ambushOpp.name = `道館踢館師範・${ambushOpp.name.split('・')[1] || '無名'}`;
      ambushOpp.title = `${exp.name} 亂入強敵`;
      this.pendingExpedition = { expId, exp, cost, useVoucher, ambushOpp };
      return { ambush: true, pending: this.pendingExpedition };
    }

    completeExpedition(expId, foughtAmbush, wonAmbush, wasKO) {
      const exp = this.expeditions.find(e => e.id === expId);
      if (!exp) return null;
      const useVoucher = (this.inventory.expedition_pass || 0) > 0;
      let cost = this.getExpeditionCost(exp);
      if (this.gold < cost) return { error: `資金不足（需 ${cost} G）` };

      const refund = (foughtAmbush && wonAmbush) ? Math.round(cost * 0.5) : 0;
      this.gold -= (cost - refund);
      if (useVoucher) this.inventory.expedition_pass--;
      this.pendingExpedition = null;

      const s = this.student;
      if (s) s.expeditionsDone = (s.expeditionsDone || 0) + 1;
      const phase = this.getGrowthPhaseInfo(s);
      const deltas = {};
      Object.entries(exp.gains).forEach(([k, baseVal]) => {
        const rankM = GROWTH_RANK_MULT[s.growthRanks[k] || 'C'];
        const winBonus = (foughtAmbush && wonAmbush) ? 1.22 : 1.0;
        const gain = Math.max(4, Math.round(baseVal * (0.75 + rankM * 0.45) * Math.max(0.85, phase.multA) * winBonus));
        s.stats[k] = Math.min(999, s.stats[k] + gain);
        deltas[k] = gain;
      });
      s.fatigue = clamp(s.fatigue + exp.fatigue, 0, 100);
      s.bodyType = clamp(s.bodyType + exp.bodyDelta, 0, 100);
      s.mood = clamp(s.mood + Math.round((exp.moodDelta + (wonAmbush ? 12 : 0)) * s.moodResist), 0, 100);
      s.affinity = clamp(s.affinity + (wonAmbush ? 7 : 4), 0, 100);
      if (wonAmbush) this.fame += 12;

      // Guaranteed 100% skill learn if won ambush, else 75% -> 3-CHOOSE-1 purposeful skill picker!
      let learnedSkill = null;
      let skillChoices = null;
      const unlearned = exp.learnableSkills.filter(id => !s.skills.some(x => x.id === id));
      const learnProb = (foughtAmbush && wonAmbush) ? 1.0 : 0.75;
      if (unlearned.length > 0 && this.rng() < learnProb) {
        const shuffled = [...unlearned].sort(() => this.rng() - 0.5);
        skillChoices = shuffled.slice(0, Math.min(3, shuffled.length)).map(id => this.skillMap[id]);
        this.pendingSkillChoices = { expName: exp.name, choices: skillChoices };
      }

      const pLoss = (exp.primeCost !== undefined ? exp.primeCost : 1) + (wasKO ? 1 : 0);
      const gainStr = Object.entries(deltas).map(([k, v]) => `${k.toUpperCase()}+${v}`).join(' ');
      const skStr = skillChoices ? `｜🌟 觸發修行領悟（請從 ${skillChoices.length} 招中挑選 1 招）！` : '｜未領悟新招';
      const ambStr = foughtAmbush ? (wonAmbush ? `｜🏆 擊退亂入師範（退還 ${refund}G＋名聲+12＋必學新招）` : (wasKO ? '｜💥 踢館戰遭KO額外折損黃金期' : '｜🏳️ 踢館戰落敗')) : '';
      this._log(`✈️ 海外修行「${exp.name}」(4週, 實付 ${cost - refund}G)：${gainStr}${skStr}${ambStr}`);
      this._log(`⏳ 海外交流微幅多耗 1 週黃金期。`);
      s.expeditionCount = (s.expeditionCount || 0) + 1;
      if (foughtAmbush && wonAmbush && this.codex) {
        this.codex.ambushWins = (this.codex.ambushWins || 0) + 1;
      }
      this._advanceWeeks(exp.weeks, pLoss);
      this._syncCodexAndAchievements();
      return { success: true, exp, cost: cost - refund, deltas, learnedSkill, skillChoices, wonAmbush };
    }

    useItem(itemId) {
      if (!this.student || (this.inventory[itemId] || 0) <= 0) return false;
      if (this.monthlyItemsLeft <= 0) return { error: '本月道具使用上限（2次）已滿，請下月再使用！' };
      const it = this.items.find(x => x.id === itemId);
      if (!it || it.type === 'recruit_boost' || it.type === 'voucher') return false;
      this.monthlyItemsLeft--;
      this.inventory[itemId]--;
      const s = this.student;
      s.fatigue = clamp(s.fatigue + (it.fatigueDelta || 0), 0, 100);
      s.mood = clamp(s.mood + Math.round((it.moodDelta || 0) * s.moodResist), 0, 100);
      s.bodyType = clamp(s.bodyType + (it.bodyDelta || 0), 0, 100);
      s.affinity = clamp(s.affinity + (it.affinityDelta || 0), 0, 100);
      if (s.wishes && s.wishes.prefItem === itemId) { s.wishes.usedPrefItem = true; if (s.wishes.revealed && 'item' in s.wishes.revealed) s.wishes.revealed.item = true; }
      this._log(`🧪 使用「${it.name}」：疲勞/情緒/親密/體型已調整！`);
      this._checkResonanceTrigger();
      return true;
    }

    buyItem(itemId) {
      const it = this.items.find(x => x.id === itemId);
      if (!it || it.notForSale) return false;
      const cost = this.getItemCost(it);
      if (this.gold < cost) return false;
      this.gold -= cost;
      this.inventory[itemId] = (this.inventory[itemId] || 0) + 1;
      this._progressMonthlyRequest('buy_item', itemId);
      const discNote = cost < it.cost ? ' 節約85折' : '';
      this._log(`🛍️ 購買「${it.name}」(-${cost} G${discNote})`);
      return true;
    }

    buyOrEquipStyle(kind, id) {
      const s = this.student;
      if (!s) return false;
      const list = kind === 'outfit' ? this.styleOutfits : this.styleHairs;
      const owned = kind === 'outfit' ? s.ownedOutfits : s.ownedHairs;
      const def = list.find(x => x.id === id);
      if (!def) return false;

      if (!owned.includes(id)) {
        if ((this.inventory.style_ticket || 0) > 0 && def.cost > 0) {
          this.inventory.style_ticket--;
          owned.push(id);
        this._progressMonthlyRequest('buy_style', id);
          this._log(`🎟️ 使用星詠造型禮券為 ${s.name} 免費解鎖「${def.name}」！`);
        } else {
          if (this.gold < def.cost) return false;
          this.gold -= def.cost;
          owned.push(id);
        this._progressMonthlyRequest('buy_style', id);
          this._log(`👗 為 ${s.name} 單獨購入「${def.name}」(-${def.cost} G)`);
        }
      }
      if (kind === 'outfit') s.outfit = id;
      else s.hair = id;

      if (s.wishes.prefStyle.kind === kind && s.wishes.prefStyle.id === id) {
        s.wishes.revealed.style = true;
        this._log(`💖 ${s.name} 超喜歡這個「${def.name}」造型！`);
        this._checkResonanceTrigger();
      }
      if (s.dressRequest && s.dressRequest.kind === kind && s.dressRequest.id === id) {
        const dName = s.dressRequest.name;
        s.dressRequest = null;
        s.affinity = clamp(s.affinity + 10, 0, 100);
        s.fatigue = Math.max(0, s.fatigue - 15);
        this.fame += 12;
        const top2 = [...STAT_KEYS].sort((a,b) => RANK_ORDER.indexOf(s.growthRanks[b]) - RANK_ORDER.indexOf(s.growthRanks[a])).slice(0,2);
        s.stats[top2[0]] = Math.min(999, s.stats[top2[0]] + 10);
        s.stats[top2[1]] = Math.min(999, s.stats[top2[1]] + 10);
        this._log(`💖 【換裝大喜事！】${s.name} 超開心換上心心念念的「${dName}」：${top2[0].toUpperCase()}+10、${top2[1].toUpperCase()}+10、親密+10、疲勞-15、名聲+12！`);
        this._checkResonanceTrigger();
      }
      s.dressCount = (s.dressCount || 0) + 1;
      this._syncCodexAndAchievements();
      return true;
    }

    buyOrEquipHairColor(colorIdx) {
      const s = this.student;
      if (!s) return false;
      const idx = Number(colorIdx);
      const def = HAIR_COLOR_CATALOG.find(c => c.idx === idx);
      if (!def) return false;
      if (!Array.isArray(s.ownedHairColors)) s.ownedHairColors = [s.hairColorIdx || 0];

      if (!s.ownedHairColors.includes(idx)) {
        if ((this.inventory.style_ticket || 0) > 0 && def.cost > 0) {
          this.inventory.style_ticket--;
          s.ownedHairColors.push(idx);
        this._progressMonthlyRequest('buy_style', idx);
          this._log(`🎟️ 使用星詠造型禮券為 ${s.name} 免費解鎖髮色「${def.name}」！`);
        } else {
          if (this.gold < def.cost) return false;
          this.gold -= def.cost;
          s.ownedHairColors.push(idx);
        this._progressMonthlyRequest('buy_style', idx);
          this._log(`🎨 為 ${s.name} 染上新髮色「${def.name}」(-${def.cost} G)`);
        }
      }
      s.hairColorIdx = idx;
      s.dressCount = (s.dressCount || 0) + 1;
      this._syncCodexAndAchievements();
      return true;
    }

    // Calendar-locked tournaments!
    getAvailableEventsThisWeek() {
      if (!this.student || this.student.lifespan <= 0) return { leagues: [], cup: null };
      const leagues = (this.week === 4)
        ? this.leagues.filter(l => l.idx <= Math.min(5, this.student.leagueRankIdx + 1))
        : [];
      const cup = this.specialCups.find(c => c.month === this.month && c.week === this.week && this.student.leagueRankIdx <= c.maxRankIdx) || null;
      return { leagues, cup };
    }

    _generateOpponent(targetAvg, rankIdx, theme, indexSeed) {
      const styles = ['tank', 'evasion', 'magic', 'brawler', 'hybrid'];
      const arch = (theme && theme !== 'balanced' && theme !== 'allstar') ? theme : styles[(indexSeed + Math.floor(this.rng() * 3)) % styles.length];
      const hasWep = (rankIdx >= 2 && this.rng() < 0.65) || (rankIdx >= 4);
      const wt = hasWep ? this._pickWeaponTrait() : null;
      const persona = pick(PERSONALITIES, this.rng);

      // Build distinct archetype stat profiles around targetAvg!
      const m = { hp: 1.35, patk: 1.0, pdef: 1.0, matk: 1.0, mdef: 1.0, hit: 1.0, eva: 1.0, int: 1.0 };
      let archLabel = '均衡選手';
      let skIds = ['quick_jab', 'high_kick', 'mana_bolt'];

      if (arch === 'tank') {
        archLabel = '鐵壁重甲';
        m.hp = 1.65; m.pdef = 1.45; m.mdef = 1.15; m.patk = 1.05; m.eva = 0.55; m.matk = 0.70;
        skIds = ['high_kick', 'quake_stomp', 'quick_jab'];
      } else if (arch === 'evasion') {
        archLabel = '疾風迴避';
        m.hp = 1.10; m.eva = 1.50; m.hit = 1.25; m.patk = 1.05; m.pdef = 0.55; m.mdef = 0.65;
        skIds = ['quick_jab', 'gale_roundhouse', 'wind_snare'];
      } else if (arch === 'magic') {
        archLabel = '星詠魔導';
        m.hp = 1.15; m.matk = 1.45; m.mdef = 1.25; m.int = 1.30; m.patk = 0.55; m.pdef = 0.65;
        skIds = ['mana_bolt', 'arc_nova', 'frost_bind'];
      } else if (arch === 'brawler') {
        archLabel = '猛攻重砲';
        m.hp = 1.40; m.patk = 1.45; m.hit = 0.90; m.pdef = 0.95; m.eva = 0.70; m.matk = 0.65;
        skIds = ['quick_jab', 'rush_tackle', 'dragon_upper'];
      } else {
        archLabel = '物魔雙修';
        m.hp = 1.30; m.patk = 1.15; m.matk = 1.15; m.hit = 1.10;
        skIds = ['quick_jab', 'mana_bolt', 'pierce_palm'];
      }

      // Higher RANK opponents carry more skills (E:3, D:4, C:4-5, B:5, A:5-6, S:6)!
      const targetSkillCount = [3, 4, 5, 5, 6, 6][clamp(rankIdx, 0, 5)];
      const archExtras = {
        tank:    ['iron_shoulder', 'iron_press', 'stone_throw', 'aegis_pulse', 'suplex_slam'],
        evasion: ['feint_step', 'snipe_dart', 'phantom_step', 'palm_thrust', 'sonic_boom'],
        magic:   ['arcane_dart', 'mana_slash', 'star_lance', 'ember_volley', 'homing_lance', 'lightning_spear'],
        brawler: ['knee_strike', 'flash_upper', 'crescent_wave', 'aura_shot', 'berserk_rush'],
        hybrid:  ['frost_touch', 'mana_slash', 'whip_kick', 'spark_chain', 'gale_arrow', 'star_lance']
      };
      if (wt) skIds.unshift(wt.skillId);
      const extras = archExtras[arch] || archExtras.hybrid;
      for (const eid of extras) {
        if (skIds.length >= targetSkillCount) break;
        if (!skIds.includes(eid)) skIds.push(eid);
      }

      const stats = {};
      STAT_KEYS.forEach(k => {
        stats[k] = clamp(Math.round(targetAvg * m[k] * (0.92 + this.rng() * 0.16)), 30, 999);
      });

      const outfitMap = { tank: 'paladin', evasion: 'ninja', magic: 'mage', brawler: 'kendo', hybrid: 'miko' };
      return {
        id: `opp_${rankIdx}_${indexSeed}_${Math.floor(this.rng()*999)}`,
        name: `${archLabel}・${this._pickUniqueName()}`,
        title: wt ? `${wt.trait}【${wt.weapon}】` : `${archLabel}流派`,
        archetype: arch,
        outfit: wt ? wt.outfitHint : (outfitMap[arch] || 'sailor'),
        hair: pick(this.styleHairs, this.rng).id,
        hairColorIdx: Math.floor(this.rng() * 8),
        personality: persona.name,
        personalityKey: persona.key,
        obedienceBase: persona.obedience,
        affinity: 65,
        bodyType: arch === 'tank' ? 76 : (arch === 'evasion' ? 28 : 50),
        mood: 58,
        traitWeapon: wt ? wt.weapon : null,
        stats,
        skills: skIds.slice(0, targetSkillCount).map(id => ({ id, lv: 1 + rankIdx, locked: false }))
      };
    }

    // Start a Multi-Match Tournament (Round-Robin 4, Elim 4, or Elim 8)!
    startTournament(eventDef, isSpecialCup) {
      if (this.gameOver || !this.student || !this.monthlyMealChosen) return null;
      const fmt = eventDef.format;
      const count = fmt === 'elim_8' ? 7 : 3;
      const rankIdx = isSpecialCup ? Math.min(4, Math.floor((eventDef.targetAvg - 120) / 110)) : eventDef.idx;
      const opponents = [];
      // Inject 1 fixed Academy Ace Rival for this rank so players build rivalries & unlock intel!
      const rankLetter = isSpecialCup ? ['D','C','B','A'][Math.min(3, Math.floor((eventDef.targetAvg - 170) / 95))] : eventDef.rank;
      const matchingRivals = this.rivals.filter(r => r.rank === rankLetter);
      const pickedRival = matchingRivals.length > 0 ? JSON.parse(JSON.stringify(pick(matchingRivals, this.rng))) : null;
      if (pickedRival) pickedRival.isRival = true;

      for (let i = 0; i < count; i++) {
        if (pickedRival && i === count - 1) {
          opponents.push(pickedRival);
        } else {
          const seedScale = fmt === 'elim_8' ? (0.92 + (i / 7) * 0.18) : (0.94 + i * 0.06);
          opponents.push(this._generateOpponent(Math.round(eventDef.targetAvg * seedScale), rankIdx, eventDef.theme, i));
        }
      }

      if (fmt === 'round_robin_4') {
        const players = [
          { id: 'player', name: this.student.name, isPlayer: true, pts: 0, wins: 0, draws: 0, losses: 0, data: this.student },
          ...opponents.map(o => ({ id: o.id, name: o.name, isPlayer: false, pts: 0, wins: 0, draws: 0, losses: 0, data: o }))
        ];
        // 3 rounds, player faces opp[0], opp[1], opp[2]; other 2 NPCs sim each round!
        this.activeTournament = {
          def: eventDef, isSpecialCup, format: fmt,
          round: 0, totalRounds: 3,
          participants: players,
          opponents,
          finished: false, finalPlacement: null, koCount: 0, matchHistory: []
        };
      } else {
        // elim_4 (2 rounds: Semi -> Final) or elim_8 (3 rounds: QF -> SF -> Final)
        const totalRounds = fmt === 'elim_8' ? 3 : 2;
        const roundNames = fmt === 'elim_8' ? ['八強戰', '四強準決賽', '總決賽'] : ['四強準決賽', '總決賽'];
        // Pick the 2 or 3 opponents on player's bracket path (final boss is strongest!)
        opponents.sort((a, b) => {
          const sa = STAT_KEYS.reduce((acc, k) => acc + a.stats[k], 0);
          const sb = STAT_KEYS.reduce((acc, k) => acc + b.stats[k], 0);
          return sa - sb;
        });
        const pathOpps = fmt === 'elim_8' ? [opponents[0], opponents[3], opponents[6]] : [opponents[0], opponents[2]];
        this.activeTournament = {
          def: eventDef, isSpecialCup, format: fmt,
          round: 0, totalRounds, roundNames,
          opponents: pathOpps,
          allOpponents: opponents,
          finished: false, finalPlacement: null, koCount: 0, matchHistory: []
        };
      }
      this._log(`🏟️ 報名參加【${eventDef.name}】！`);
      return this.activeTournament;
    }

    getCurrentTournamentOpponent() {
      const t = this.activeTournament;
      if (!t || t.finished) return null;
      return t.opponents[t.round] || null;
    }

    // Record result of current match inside activeTournament, advance round or settle tournament!
    recordTournamentMatch(winner, wasKO) {
      if (this.student) {
        this._ensureStudentSkillsMeta(this.student);
        this.student.totalMatches = (this.student.totalMatches || 0) + 1;
        this.student.battleCount = (this.student.battleCount || 0) + 1;
        if (winner === 'player') {
          this.student.totalMatchWins = (this.student.totalMatchWins || 0) + 1;
          this.student.battleWins = (this.student.battleWins || 0) + 1;
        } else if (winner === 'enemy') {
          this.student.battleLosses = (this.student.battleLosses || 0) + 1;
        }
      }
      const t = this.activeTournament;
      if (!t || t.finished) return null;
      const opp = t.opponents[t.round];
      if (winner === 'enemy' && wasKO) t.koCount++;
      if (opp && opp.isRival) {
        if (!this.scoutedRivals[opp.id]) {
          this.scoutedRivals[opp.id] = { seen: true, wins: 0, losses: 0 };
          this._log(`📓 宿敵情報解鎖！已將「${opp.name}」的完整能力與底牌登錄進學園情報冊！`);
        }
        if (winner === 'player') this.scoutedRivals[opp.id].wins++;
        else if (winner === 'enemy') this.scoutedRivals[opp.id].losses++;
      }
      t.matchHistory.push({ round: t.round + 1, oppName: opp.name, winner, wasKO });

      if (t.format === 'round_robin_4') {
        const pEntry = t.participants[0];
        const oEntry = t.participants[t.round + 1];
        if (winner === 'player') { pEntry.pts += 3; pEntry.wins++; oEntry.losses++; }
        else if (winner === 'draw') { pEntry.pts += 1; pEntry.draws++; oEntry.pts += 1; oEntry.draws++; }
        else { oEntry.pts += 3; oEntry.wins++; pEntry.losses++; }

        // Sim the other NPC vs NPC match in this round
        const others = t.participants.filter(x => x !== pEntry && x !== oEntry);
        if (others.length === 2) {
          const r = this.rng();
          if (r < 0.45) { others[0].pts += 3; others[0].wins++; others[1].losses++; }
          else if (r < 0.90) { others[1].pts += 3; others[1].wins++; others[0].losses++; }
          else { others[0].pts += 1; others[0].draws++; others[1].pts += 1; others[1].draws++; }
        }

        t.round++;
        if (t.round >= t.totalRounds) {
          // Sort standings (tie-breaker: player wins ties if same wins)
          const sorted = [...t.participants].sort((a, b) => (b.pts - a.pts) || (b.wins - a.wins));
          const place = sorted.findIndex(x => x.isPlayer) + 1;
          return this._finalizeTournament(place);
        }
        return { tournamentFinished: false, nextRound: t.round + 1 };
      } else {
        // Elimination
        if (winner !== 'player') {
          const place = (t.round === t.totalRounds - 1) ? 2 : (t.round === t.totalRounds - 2 ? 4 : 8);
          return this._finalizeTournament(place);
        }
        t.round++;
        if (t.round >= t.totalRounds) {
          return this._finalizeTournament(1);
        }
        return { tournamentFinished: false, nextRound: t.round + 1 };
      }
    }

    _finalizeTournament(place) {
      const t = this.activeTournament;
      t.finished = true;
      t.finalPlacement = place;
      const def = t.def;
      const s = this.student;
      const summary = [];

      s.fatigue = clamp(s.fatigue + def.fatigue, 0, 100);
      const tourReqRes = this._progressMonthlyRequest('enter_tourney', def.id);
      if (tourReqRes && tourReqRes.done) {
        summary.push(`📌 本月心願達成：${(tourReqRes.notes || []).join(' ')}`);
      }
      const isChamp = (place === 1);

      // Post-tournament modest stat growth & skill Lv up
      const gainCount = isChamp ? 2 : 1;
      for (let i = 0; i < gainCount; i++) {
        const k = pick(STAT_KEYS, this.rng);
        const amt = isChamp ? (3 + Math.floor(this.rng() * 4)) : (1 + Math.floor(this.rng() * 3));
        s.stats[k] = Math.min(999, s.stats[k] + amt);
        summary.push(`${k.toUpperCase()}+${amt}`);
      }
      if (s.skills.length > 0 && this.rng() < (isChamp ? 0.78 : 0.40)) {
        const sk = this._pickSkillForLevelUp(s);
        if (sk && sk.lv < 10) {
          sk.lv++;
          summary.push(`招式「${this.skillMap[sk.id].name}」升至 Lv.${sk.lv}${sk.focused ? '★' : ''}`);
        }
      }

      let prize = 0;
      if (place === 1) prize = def.prize;
      else if (place === 2) prize = def.runnerUpPrize || 0;
      else if (place === 3) prize = def.thirdPrize || 0;

      if (prize > 0) {
        this.gold += prize;
        summary.unshift(`🏅 第 ${place} 名獎金 +${prize} G`);
      } else {
        summary.unshift(`第 ${place} 名止步`);
      }

      if (isChamp) {
        if (s.wishes) { s.wishes.wonAnyEvent = true; if (s.wishes.revealed && 'champ' in s.wishes.revealed) s.wishes.revealed.champ = true; }
        this.fame += def.fame;
        s.mood = clamp(s.mood + Math.round(14 * s.moodResist), 0, 100);
        s.affinity = clamp(s.affinity + 5, 0, 100);
        summary.push(`名聲 +${def.fame}`);

        if (!t.isSpecialCup) {
          if (!s.clearedRanks.includes(def.rank)) s.clearedRanks.push(def.rank);
          if (def.idx >= s.leagueRankIdx) s.leagueRankIdx = Math.min(5, def.idx + 1);
          this.trophies.leagues[def.rank] = (this.trophies.leagues[def.rank] || 0) + 1;
          if (def.rank === 'S') {
            this.trophies.sClears++;
            this.trophies.legends.unshift({ name: s.name, year: this.year, month: this.month, outfit: s.outfit, hair: s.hair, hairColorIdx: s.hairColorIdx, traitName: s.traitName, stats: Object.assign({}, s.stats) });
            this._evaluateAndRecordEndings('s_clear');
            if (this.trophies.sClears === 1) this.sEndingPending = true;
          }
        } else {
          s.wonSpecialCup = true;
          s.cupWins = (s.cupWins || 0) + 1;
          this.trophies.cups[def.id] = (this.trophies.cups[def.id] || 0) + 1;
          if (def.rewardItem) {
            this.inventory[def.rewardItem] = (this.inventory[def.rewardItem] || 0) + 1;
            summary.push(`🎁 盃賽特獎：${def.rewardName}`);
          }
        }

        // Facility Upgrade Pity Roll (NEVER buyable! Faster progression: 28% base, +16%/miss!)
        const pityChance = (def.id === 'cup_winter') ? Math.min(1.0, this.facilityUpgradePity * 2) : this.facilityUpgradePity;
        if (this.rng() < pityChance) {
          this._ensureFacilityLevels();
          const upgradable = this.facilities.filter(f => (this.facilityLevels[f.id] || 1) < 5);
          if (upgradable.length > 0) {
            const target = pick(upgradable, this.rng);
            this.facilityLevels[target.id] = (this.facilityLevels[target.id] || 1) + 1;
            this.facilityUpgradePity = 0.28;
            summary.push(`✨ 聯賽奇蹟！設施「${target.name}」永久升級至 Lv.${this.facilityLevels[target.id]}！`);
            // Bonus 2nd upgrade chance on high-rank B/A/S or Year-End Cup!
            const upgradable2 = this.facilities.filter(f => (this.facilityLevels[f.id] || 1) < 5);
            if (upgradable2.length > 0 && (def.id === 'cup_winter' || (!t.isSpecialCup && def.idx >= 3 && this.rng() < 0.45))) {
              const target2 = pick(upgradable2, this.rng);
              this.facilityLevels[target2.id] = (this.facilityLevels[target2.id] || 1) + 1;
              summary.push(`🌟 高階加碼！設施「${target2.name}」也同步升至 Lv.${this.facilityLevels[target2.id]}！`);
            }
          }
        } else {
          this.facilityUpgradePity = Math.min(0.95, this.facilityUpgradePity + 0.16);
        }
      } else {
        s.mood = clamp(s.mood - Math.round(8 * s.moodResist), 0, 100);
      }

      let extraLifeLoss = (def.primeCost !== undefined) ? def.primeCost : 0;
      if (extraLifeLoss > 0) summary.push(`⏳ 高階賽事額外消耗 ${extraLifeLoss} 週黃金期`);
      if (t.koCount > 0) {
        extraLifeLoss += 1; // Gentle cap: max +1 extra week for KO per tournament!
        summary.push(`💥 遭 KO 額外折損 1 週黃金期`);
      }

      this._log(`🏟️ 【${def.name}】結算：${summary.join('｜')}`);
      this._advanceWeeks(1, extraLifeLoss);
      this.activeTournament = null;
      return { tournamentFinished: true, place, summary };
    }

    canGraduateAsMentor(student) {
      const s = student || this.student;
      if (!s) return false;
      if ((s.lifespan || 0) <= 0) return true;
      if ((s.ageWeeks || 0) >= 48) return true;
      const cleared = s.clearedRanks || [];
      return cleared.some(r => r === 'D' || r === 'C' || r === 'B' || r === 'A' || r === 'S');
    }

    withdrawCurrentStudent() {
      const s = this.student;
      if (!s) return null;
      const name = s.name;
      this._log(`🚪 「${name}」提前辦理退學重招（未滿 1 年且未通關 D 級：不登錄導師、不計血脈與畢業成就）。`);
      this.student = null;
      this.monthlyRequest = null;
      this.pendingMonthlyMeeting = null;
      this.pendingRandomEvent = null;
      this.pendingSkillChoices = null;
      this.activeTournament = null;
      return { withdrawn: true, name };
    }

    graduateCurrentStudent() {
      const s = this.student;
      if (!s) return null;
      if (!this.canGraduateAsMentor(s)) {
        return { error: '須在校滿 48 週（1 年）、黃金期結束，或至少通關 D 級聯賽，才可正式畢業登錄導師！' };
      }
      const unlockedEndings = this._evaluateAndRecordEndings('graduate');
      const mentor = {
        unlockedEndings,
        id: `mentor_${Date.now()}_${Math.floor(this.rng()*999)}`,
        name: s.name,
        archetype: s.archetype,
        outfit: s.outfit,
        hair: s.hair,
        hairColorIdx: s.hairColorIdx,
        personality: s.personality,
        personalityKey: s.personalityKey,
        growthA: s.growthA,
        traitWeapon: s.traitWeapon,
        traitName: s.traitName,
        resonanceTier: s.wishes ? s.wishes.resonanceTier : 0,
        lineageGen: s.lineageGen || 1,
        qualifiedLineage: true,
        renewCount: 0,
        extraSkillSlots: 0,
        leagueRank: RANK_ORDER[Math.min(5, s.leagueRankIdx)],
        stats: Object.assign({}, s.stats),
        skills: JSON.parse(JSON.stringify(s.skills)),
        usesLeft: 3
      };
      this.mentors.unshift(mentor);
      if (this.mentors.length > 15) this.mentors.pop();
      if (this.codex) this.codex.graduatedCount = (this.codex.graduatedCount || 0) + 1;
      this._log(`🎓 「${s.name}」正式畢業登錄為免費導師（可免費指導 3 屆新生）！`);
      this.student = null;
      this.monthlyRequest = null;
      this._syncCodexAndAchievements();
      return mentor;
    }

    _checkWeaponUltimateAwakening() {
      const s = this.student;
      if (!s || !s.traitWeapon || s.seenUltAwaken || this.pendingRandomEvent) return false;
      const wt = WEAPON_TRAITS.find(w => w.weapon === s.traitWeapon);
      if (!wt || !wt.ultSkillId || !this.skillMap[wt.ultSkillId]) return false;
      if (s.skills.some(sk => sk.id === wt.ultSkillId)) {
        s.seenUltAwaken = true;
        return false;
      }
      const pSk = s.skills.find(sk => sk.id === wt.physSkillId);
      const mSk = s.skills.find(sk => sk.id === wt.magSkillId);
      const pLv = pSk ? (pSk.lv || 1) : 0;
      const mLv = mSk ? (mSk.lv || 1) : 0;
      // Balanced Awakening Threshold: Both basic Phys & Mag weapon skills reach Lv.5 (total Lv.10)!
      if (pLv >= 5 && mLv >= 5) {
        s.seenUltAwaken = true;
        const ultDef = this.skillMap[wt.ultSkillId];
        const pDef = this.skillMap[wt.physSkillId];
        const mDef = this.skillMap[wt.magSkillId];
        this.pendingRandomEvent = {
          id: `awaken_${wt.weapon}`,
          title: `⚡ 武器奧義覺醒：【${wt.trait}】的極致共鳴！`,
          text: `${s.name} 將「${pDef ? pDef.name : '初階物理技'}」與「${mDef ? mDef.name : '初階魔法技'}」雙雙磨練至 Lv.5 以上，體內的武器特質在訓練場綻放出前所未有的光芒！`,
          choices: [
            {
              label: `🔥 凝聚物魔雙修之力，領悟進階奧義【${ultDef.name}】！`,
              fx: { learnSkillId: wt.ultSkillId, mood: 14, affinity: 8, fame: 12 },
              log: `⚡ 奧義覺醒！${s.name} 正式領悟專屬進階奧義「${ultDef.name}」！`
            },
            {
              label: '🧘 穩固基礎氣息，先將感悟化作全屬性成長（全能力 +8）',
              fx: { allStats: 8, mood: 8, fatigue: -10 },
              log: `🧘 ${s.name} 沉澱心境，基礎底蘊全面提升！`
            }
          ]
        };
        return true;
      }
      return false;
    }

    _recordEnding(endId, studentName) {
      this._ensureCodexAndAchievements();
      if (!this.codex.endings) this.codex.endings = {};
      const prev = this.codex.endings[endId];
      this.codex.endings[endId] = {
        count: (prev ? prev.count : 0) + 1,
        firstYear: prev ? prev.firstYear : this.year,
        firstMonth: prev ? prev.firstMonth : this.month,
        lastStudent: studentName || (this.student ? this.student.name : '學園教練')
      };
    }

    _evaluateAndRecordEndings(context) {
      this._ensureCodexAndAchievements();
      const s = this.student;
      const unlockedNow = [];
      const add = (id) => {
        const isNew = !(this.codex.endings && this.codex.endings[id]);
        this._recordEnding(id, s ? s.name : '學園教練');
        if (isNew) {
          const def = ENDING_DEFS.find(e => e.id === id);
          if (def) unlockedNow.push(def);
        }
      };

      if (context === 'bankrupt') {
        return unlockedNow; // Bankruptcy is pure GAME OVER, never traps Ending Codex!
      }
      if (!s) return unlockedNow;

      const cleared = s.clearedRanks || [];
      const clearedS = context === 's_clear' || cleared.includes('S');
      const clearedAOrAbove = clearedS || cleared.includes('A');
      const clearedBOrAbove = clearedAOrAbove || cleared.includes('B');

      if (clearedS) {
        add('end_s_emperor');
      }
      const hasUlt = s.skills && s.skills.some(sk => {
        const d = this.skillMap[sk.id];
        return d && d.weaponTier === 'ultimate';
      });
      if (hasUlt && clearedAOrAbove) add('end_s_weapon_master');

      if (context === 'graduate') {
        if ((s.cupWins || 0) >= 4) add('end_grand_slam');
        if ((s.totalMatches || 0) >= 10 && (s.battleLosses || 0) === 0) add('end_undefeated');
        if ((s.lineageGen || 1) >= 3 && clearedAOrAbove) add('end_legacy_lineage');
        const ownedStyles = (s.ownedOutfits ? s.ownedOutfits.length : 0) + (s.ownedHairs ? s.ownedHairs.length : 0);
        if (ownedStyles >= 4 && this.fame >= 120) add('end_fashion_icon');
        if ((s.affinity || 0) >= 95 && clearedBOrAbove) add('end_soulmate');
        if ((s.expeditionsDone || 0) >= 3) add('end_world_traveler');
        if ((s.totalMatchWins || 0) >= 8 || (s.wins || 0) >= 8) add('end_iron_ace');
        const totalFacLv = Object.values(this.facilityLevels || {}).reduce((acc, v) => acc + (v || 1), 0);
        if (totalFacLv >= 25) add('end_grand_academy');
      }
      if (unlockedNow.length > 0) {
        unlockedNow.forEach(d => this._log(`🎬 多結局圖鑑新解鎖：【${d.icon} ${d.title}】！`));
      }
      return unlockedNow;
    }

    _ensureCodexAndAchievements() {
      if (!this.codex || typeof this.codex !== 'object') {
        this.codex = { weapons: {}, skills: {}, outfits: {}, hairs: {}, hairColors: {}, ambushWins: 0, graduatedCount: 0, maxGold: 3000, resonanceCount: 0 };
      }
      if (!this.codex.weapons) this.codex.weapons = {};
      if (!this.codex.skills) this.codex.skills = {};
      if (!this.codex.outfits) this.codex.outfits = {};
      if (!this.codex.hairs) this.codex.hairs = {};
      if (!this.codex.hairColors) this.codex.hairColors = {};
      if (!this.codex.endings) this.codex.endings = {};
      if (!this.achievements || typeof this.achievements !== 'object') this.achievements = {};
      if (!Array.isArray(this.newlyUnlockedAchievements)) this.newlyUnlockedAchievements = [];
      if (this.student) {
        if (!Array.isArray(this.student.ownedHairColors)) {
          this.student.ownedHairColors = [this.student.hairColorIdx || 0];
        }
        ['trainCount','restCount','expeditionCount','battleCount','battleWins','battleLosses','dressCount'].forEach(k => {
          if (this.student[k] === undefined) this.student[k] = 0;
        });
      }
      // Backfill from existing mentors & current student
      const allPeople = [];
      if (this.student) allPeople.push(this.student);
      (this.mentors || []).forEach(m => allPeople.push(m));
      (this.hallOfFame || []).forEach(m => allPeople.push(m));
      if ((this.mentors || []).length + (this.hallOfFame || []).length > (this.codex.graduatedCount || 0)) {
        this.codex.graduatedCount = (this.mentors || []).length + (this.hallOfFame || []).length;
      }
      allPeople.forEach(p => {
        if (p.traitWeapon) this.codex.weapons[p.traitWeapon] = true;
        if (p.outfit) this.codex.outfits[p.outfit] = true;
        if (p.hair) this.codex.hairs[p.hair] = true;
        if (p.hairColorIdx !== undefined) this.codex.hairColors[String(p.hairColorIdx)] = true;
        (p.ownedOutfits || []).forEach(o => { this.codex.outfits[o] = true; });
        (p.ownedHairs || []).forEach(h => { this.codex.hairs[h] = true; });
        (p.ownedHairColors || []).forEach(ci => { this.codex.hairColors[String(ci)] = true; });
        (p.skills || []).forEach(sk => {
          const prev = this.codex.skills[sk.id] || 0;
          if ((sk.lv || 1) > prev) this.codex.skills[sk.id] = sk.lv || 1;
        });
        if (p.resonanceTier >= 2 || (p.wishes && p.wishes.resonanceTier >= 2)) {
          this.codex.resonanceCount = Math.max(this.codex.resonanceCount || 0, 1);
        }
      });
      this.codex.maxGold = Math.max(this.codex.maxGold || 0, this.gold || 0);
    }

    _syncCodexAndAchievements(silent) {
      this._ensureCodexAndAchievements();
      const s = this.student;
      const c = this.codex;
      const tr = this.trophies || { leagues: {}, cups: {}, sClears: 0, legends: [] };
      const totalLeagueWins = Object.values(tr.leagues || {}).reduce((a, b) => a + (b || 0), 0);
      const distinctCups = Object.values(tr.cups || {}).filter(v => v > 0).length;
      const totalCupWins = Object.values(tr.cups || {}).reduce((a, b) => a + (b || 0), 0);
      const maxStatNow = s ? Math.max(...STAT_KEYS.map(k => (s.stats && s.stats[k]) || 0)) : 0;
      const minStatNow = s ? Math.min(...STAT_KEYS.map(k => (s.stats && s.stats[k]) || 0)) : 0;
      const maxFacLv = Math.max(1, ...Object.values(this.facilityLevels || {}));
      const fashionCount = Object.keys(c.outfits).length + Object.keys(c.hairs).length + Object.keys(c.hairColors).length;

      const checks = {
        ach_first_champ: (totalLeagueWins + totalCupWins) >= 1,
        ach_exp_4:       !!(s && (s.expeditionCount || 0) >= 4),
        ach_battle_12:   !!(s && (s.battleCount || 0) >= 12),
        ach_train_40:    !!(s && (s.trainCount || 0) >= 40),
        ach_rest_15:     !!(s && (s.restCount || 0) >= 15),
        ach_unbeaten_8:  !!(s && (s.battleWins || 0) >= 8 && (s.battleLosses || 0) === 0),
        ach_ambush_3:    (c.ambushWins || 0) >= 3,
        ach_stat_900:    maxStatNow >= 900,
        ach_all_850:     !!(s && minStatNow >= 850),
        ach_resonance_2: (c.resonanceCount || 0) >= 1,
        ach_s_clear:     (tr.sClears || 0) >= 1,
        ach_cups_5:      distinctCups >= 5,
        ach_fac_5:       maxFacLv >= 5,
        ach_grad_3:      (c.graduatedCount || 0) >= 3,
        ach_skills_18:   Object.keys(c.skills).length >= 18,
        ach_weapons_3:   Object.keys(c.weapons).length >= 3,
        ach_fashion_6:   fashionCount >= 8,
        ach_rich_25k:    (c.maxGold || 0) >= 25000
      };

      ACHIEVEMENT_DEFS.forEach(def => {
        if (!this.achievements[def.id] && checks[def.id]) {
          this.achievements[def.id] = { year: this.year, month: this.month, week: this.week };
          if (!silent) {
            if (def.rewardGold) this.gold += def.rewardGold;
            if (def.rewardFame) this.fame += def.rewardFame;
            c.maxGold = Math.max(c.maxGold || 0, this.gold || 0);
            this.newlyUnlockedAchievements.push(def);
            const rw = [def.rewardGold ? `+${def.rewardGold}G` : '', def.rewardFame ? `名聲+${def.rewardFame}` : ''].filter(Boolean).join('、');
            this._log(`🏅 【成就解鎖】${def.icon} ${def.name}（${def.desc}）！獲得 ${rw}`);
          }
        }
      });
    }

    popNewlyUnlockedAchievements() {
      const list = this.newlyUnlockedAchievements ? [...this.newlyUnlockedAchievements] : [];
      this.newlyUnlockedAchievements = [];
      return list;
    }

    exportSaveState() {
      return JSON.stringify({
        v: '5.2',
        scoutedRivals: this.scoutedRivals,
        trophies: this.trophies,
        codex: this.codex,
        achievements: this.achievements,
        monthlyItemsLeft: this.monthlyItemsLeft,
        monthlySkillCoachLeft: this.monthlySkillCoachLeft,
        monthlyRequest: this.monthlyRequest,
        year: this.year, month: this.month, week: this.week,
        gold: this.gold, fame: this.fame, gameOver: this.gameOver, gameOverReason: this.gameOverReason,
        facilityLevels: this.facilityLevels, facilityUpgradePity: this.facilityUpgradePity,
        inventory: this.inventory, mentors: this.mentors, hallOfFame: this.hallOfFame,
        student: this.student, currentMealId: this.currentMealId,
        monthlyMealChosen: this.monthlyMealChosen, pendingMonthlyMeeting: this.pendingMonthlyMeeting,
        weeklyLog: this.weeklyLog
      });
    }


    _ensureFacilityLevels() {
      if (!this.facilityLevels) this.facilityLevels = {};
      // Migrate legacy v1.0-v2.6 facility IDs to v2.7+ 14-facility IDs if present!
      const legacyMap = {
        run_track: 'light_hp', wood_dummy: 'light_patk', guard_drill: 'light_pdef',
        mana_medit: 'light_matk', ward_study: 'light_mdef', target_shot: 'light_hit',
        iron_squat: 'heavy_power', iron_wall: 'heavy_fortress', thunder_run: 'heavy_gale',
        astral_lab: 'heavy_astral', tactics_sim: 'heavy_tactics', dual_sparring: 'heavy_dual'
      };
      Object.entries(legacyMap).forEach(([oldId, newId]) => {
        if (this.facilityLevels[oldId] && !this.facilityLevels[newId]) {
          this.facilityLevels[newId] = this.facilityLevels[oldId];
        }
      });
      this.facilities.forEach(f => {
        const v = Number(this.facilityLevels[f.id]);
        this.facilityLevels[f.id] = (v >= 1 && v <= 5) ? v : 1;
      });
    }

    importSaveState(jsonStr) {
      try {
        const d = JSON.parse(jsonStr);
        if (!d || (d.v !== '2.2' && d.v !== '2.3' && d.v !== '2.4' && d.v !== '2.5' && d.v !== '2.6' && d.v !== '2.7' && d.v !== '3.0' && d.v !== '3.1' && d.v !== '3.2' && d.v !== '3.3' && d.v !== '4.0' && d.v !== '4.1' && d.v !== '4.2' && d.v !== '4.3' && d.v !== '4.4' && d.v !== '4.5' && d.v !== '4.6' && d.v !== '4.6.1' && d.v !== '5.0' && d.v !== '5.1' && d.v !== '5.2')) return false;
        Object.assign(this, d);
        this._ensureFacilityLevels();
        if (!this.trophies) this.trophies = { leagues: {}, cups: {}, sClears: 0, legends: [] };
        if (this.monthlyItemsLeft === undefined) this.monthlyItemsLeft = 2;
        if (this.monthlySkillCoachLeft === undefined) this.monthlySkillCoachLeft = 1;
        this.activeTournament = null;
        this._syncCodexAndAchievements(true);
        return true;
      } catch (e) { return false; }
    }
  }

  global.RaisingEngine = RaisingEngine;
  global.MOOD_STATES = MOOD_STATES;
  global.PERSONALITIES = PERSONALITIES;
  global.HAIR_COLOR_CATALOG = HAIR_COLOR_CATALOG;
  global.ACHIEVEMENT_DEFS = ACHIEVEMENT_DEFS;
  global.WEAPON_TRAITS = WEAPON_TRAITS;
  global.ENDING_DEFS = ENDING_DEFS;
})(typeof window !== 'undefined' ? window : globalThis);
