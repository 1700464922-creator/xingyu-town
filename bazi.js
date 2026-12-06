/* 八字 / 星座 计算引擎（无外部依赖）
 * 用法：Bazi.calc({year, month, day, hour, minute})
 * 返回：四柱、五行统计、日主、生肖、星座、节气边界
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Bazi = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const GAN = ['甲', '乙', '丙', '丁', '戊', '己', '庚', '辛', '壬', '癸'];
  const ZHI = ['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥'];
  const GAN_ELEM = ['木', '木', '火', '火', '土', '土', '金', '金', '水', '水'];
  const ZHI_ELEM = ['水', '土', '木', '木', '土', '火', '火', '土', '金', '金', '土', '水'];
  const ZODIAC = ['鼠', '牛', '虎', '兔', '龙', '蛇', '马', '羊', '猴', '鸡', '狗', '猪'];
  const SHENGXIAO = ZODIAC;

  // 十二节（月建的分界）：太阳视黄经
  const JIE = [
    { name: '立春', deg: 315, zhi: 2 }, { name: '惊蛰', deg: 345, zhi: 3 },
    { name: '清明', deg: 15, zhi: 4 }, { name: '立夏', deg: 45, zhi: 5 },
    { name: '芒种', deg: 75, zhi: 6 }, { name: '小暑', deg: 105, zhi: 7 },
    { name: '立秋', deg: 135, zhi: 8 }, { name: '白露', deg: 165, zhi: 9 },
    { name: '寒露', deg: 195, zhi: 10 }, { name: '立冬', deg: 225, zhi: 11 },
    { name: '大雪', deg: 255, zhi: 0 }, { name: '小寒', deg: 285, zhi: 1 }
  ];

  const RAD = Math.PI / 180;
  const sin = x => Math.sin(x * RAD);

  /* ---------- 天文：太阳视黄经 ---------- */
  function toJD(date) { return date.getTime() / 86400000 + 2440587.5; }
  function fromJD(jd) { return new Date(Math.round((jd - 2440587.5) * 86400000)); }

  function sunLongitude(jd) {
    const T = (jd - 2451545.0) / 36525;
    const L0 = 280.46646 + 36000.76983 * T + 0.0003032 * T * T;
    const M = 357.52911 + 35999.05029 * T - 0.0001537 * T * T;
    const C = (1.914602 - 0.004817 * T - 0.000014 * T * T) * sin(M)
      + (0.019993 - 0.000101 * T) * sin(2 * M)
      + 0.000289 * sin(3 * M);
    const omega = 125.04 - 1934.136 * T;
    const lambda = L0 + C - 0.00569 - 0.00478 * sin(omega);
    return ((lambda % 360) + 360) % 360;
  }

  // 求某年某节气（黄经 deg）的时刻（返回 Date，UTC 时间轴）
  function termTime(year, deg) {
    // 从该年 1 月 1 日开始逐日扫描，用“有符号日变化量”判断是否跨过目标黄经
    // （黄经在 360°→0° 处会回绕，必须按增量判断，不能直接比大小）
    const start = Date.UTC(year, 0, 1, 0, 0, 0) / 86400000 + 2440587.5;
    let prev = sunLongitude(start);
    for (let d = 1; d <= 370; d++) {
      const jd = start + d;
      const cur = sunLongitude(jd);
      const delta = ((cur - prev + 540) % 360) - 180;   // 本日内黄经变化（约 1°）
      let crossed = false;
      if (delta > 0) {
        const ahead = ((deg - prev + 360) % 360);       // 目标在前方多远
        if (ahead > 0 && ahead <= delta) crossed = true;
      }
      if (crossed) {
        let lo = jd - 1, hi = jd;
        for (let i = 0; i < 30; i++) {
          const mid = (lo + hi) / 2;
          const a = ((deg - sunLongitude(lo) + 360) % 360);
          const b = ((sunLongitude(mid) - deg + 360) % 360);
          // 二分：若 mid 已经越过 deg，则 hi=mid，否则 lo=mid
          if (((sunLongitude(mid) - deg + 540) % 360) - 180 < 0) lo = mid; else hi = mid;
        }
        return fromJD((lo + hi) / 2);
      }
      prev = cur;
    }
    return null;
  }

  /* ---------- 日柱 ---------- */
  function jdn(year, month, day) {
    // 公历 → 儒略日数（整数，对应当日 12:00 UT）
    const a = Math.floor((14 - month) / 12);
    const y = year + 4800 - a;
    const m = month + 12 * a - 3;
    return day + Math.floor((153 * m + 2) / 5) + 365 * y
      + Math.floor(y / 4) - Math.floor(y / 100) + Math.floor(y / 400) - 32045;
  }

  function dayGanZhi(y, m, d) {
    // 2000-01-01 为 戊午日（index 54），公式：(JDN + 49) % 60
    const idx = ((jdn(y, m, d) + 49) % 60 + 60) % 60;
    return idx;
  }

  /* ---------- 星座 ---------- */
  const CONSTELLATIONS = [
    { name: '摩羯座', from: [12, 22], to: [1, 19], elem: '土' },
    { name: '水瓶座', from: [1, 20], to: [2, 18], elem: '风' },
    { name: '双鱼座', from: [2, 19], to: [3, 20], elem: '水' },
    { name: '白羊座', from: [3, 21], to: [4, 19], elem: '火' },
    { name: '金牛座', from: [4, 20], to: [5, 20], elem: '土' },
    { name: '双子座', from: [5, 21], to: [6, 21], elem: '风' },
    { name: '巨蟹座', from: [6, 22], to: [7, 22], elem: '水' },
    { name: '狮子座', from: [7, 23], to: [8, 22], elem: '火' },
    { name: '处女座', from: [8, 23], to: [9, 22], elem: '土' },
    { name: '天秤座', from: [9, 23], to: [10, 23], elem: '风' },
    { name: '天蝎座', from: [10, 24], to: [11, 22], elem: '水' },
    { name: '射手座', from: [11, 23], to: [12, 21], elem: '火' }
  ];

  function constellation(m, d) {
    for (const c of CONSTELLATIONS) {
      const [fm, fd] = c.from, [tm, td] = c.to;
      if (fm <= tm) {
        if ((m === fm && d >= fd) || (m === tm && d <= td) || (m > fm && m < tm)) return c;
      } else { // 跨年（摩羯）
        if ((m === fm && d >= fd) || (m === tm && d <= td)) return c;
      }
    }
    return CONSTELLATIONS[0];
  }

  /* ---------- 主计算 ---------- */
  function calc(o) {
    const y = o.year, mo = o.month, d = o.day;
    const hh = o.hour || 0, mm = o.minute || 0;

    const birth = new Date(Date.UTC(y, mo - 1, d, hh - 8, mm)); // 北京时间 → UTC
    // 若传入的是“北京时间”，转 UTC 时减 8 小时；跨日由 Date 自动处理

    // 节气：本年与上年的立春
    const lichunThis = termTime(y, 315);
    const lichunPrev = termTime(y - 1, 315);

    // 年柱（以立春为界）
    const yearForPillar = birth.getTime() >= lichunThis.getTime() ? y : y - 1;
    const yearIdx = ((yearForPillar - 4) % 60 + 60) % 60;

    // 月柱：找出生时刻落在哪个“节”之后
    const terms = [];
    for (const j of JIE) {
      for (const yy of [y - 1, y, y + 1]) {
        const t = termTime(yy, j.deg);
        if (t) terms.push({ name: j.name, zhi: j.zhi, time: t.getTime() });
      }
    }
    terms.sort((a, b) => a.time - b.time);
    let curTerm = terms[0];
    for (const t of terms) if (t.time <= birth.getTime()) curTerm = t;
    const monthZhi = curTerm.zhi;
    const monthOrder = ((monthZhi - 2 + 12) % 12) + 1; // 寅=1 … 丑=12
    const yearGan = yearIdx % 10;
    const monthGan = (yearGan * 2 + monthOrder + 1) % 10;

    // 日柱（子时换日：23:00 起算次日）
    let dayDate = new Date(Date.UTC(y, mo - 1, d));
    if (hh >= 23) dayDate = new Date(dayDate.getTime() + 86400000);
    const dayIdx = dayGanZhi(dayDate.getUTCFullYear(), dayDate.getUTCMonth() + 1, dayDate.getUTCDate());
    const dayGan = dayIdx % 10, dayZhi = dayIdx % 12;

    // 时柱
    const hourZhi = Math.floor(((hh + 1) % 24) / 2);
    const hourGan = (dayGan * 2 + hourZhi) % 10;

    const pillars = [
      { name: '年柱', gan: yearIdx % 10, zhi: yearIdx % 12 },
      { name: '月柱', gan: monthGan, zhi: monthZhi },
      { name: '日柱', gan: dayGan, zhi: dayZhi },
      { name: '时柱', gan: hourGan, zhi: hourZhi }
    ].map(p => ({ name: p.name, gan: GAN[p.gan], zhi: ZHI[p.zhi], ganIdx: p.gan, zhiIdx: p.zhi }));

    // 五行统计（天干 + 地支本气）
    const count = { 木: 0, 火: 0, 土: 0, 金: 0, 水: 0 };
    pillars.forEach(p => {
      count[GAN_ELEM[p.ganIdx]]++;
      count[ZHI_ELEM[p.zhiIdx]]++;
    });

    const dayMaster = GAN[dayGan];
    const dayMasterElem = GAN_ELEM[dayGan];
    const missing = Object.keys(count).filter(k => count[k] === 0);

    const star = constellation(mo, d);

    return {
      input: { year: y, month: mo, day: d, hour: hh, minute: mm },
      pillars,
      text: pillars.map(p => p.gan + p.zhi).join(' '),
      elements: count,
      elementList: ['木', '火', '土', '金', '水'].map(k => ({ name: k, n: count[k] })),
      missing,
      dayMaster,
      dayMasterElem,
      zodiac: SHENGXIAO[yearIdx % 12],
      yearName: GAN[yearIdx % 10] + ZHI[yearIdx % 12],
      star: { name: star.name, elem: star.elem },
      termBoundary: { name: curTerm.name, time: new Date(curTerm.time).toISOString() },
      solarTermLichun: lichunThis.toISOString()
    };
  }

  /* ---------- 迷你解读（给游戏用，不做命理承诺） ---------- */
  function reading(r) {
    const lines = [];
    const el = r.dayMasterElem;
    const names = { 木: '木', 火: '火', 土: '土', 金: '金', 水: '水' };
    lines.push(`你的日主是「${r.dayMaster}${el}」，像${names[el]}一样说话做事。`);
    if (r.missing.length) lines.push(`八字里${r.missing.join('、')}偏弱，可以在生活里补一点${r.missing.join('/')}的东西。`);
    else lines.push('五行齐全，性格里不太容易出现极端的偏科。');
    const strong = r.elementList.slice().sort((a, b) => b.n - a.n)[0];
    lines.push(`数量最多的是${strong.name}（${strong.n} 个），它决定了你遇事的第一反应。`);
    lines.push(`属${r.zodiac}，太阳星座是${r.star.name}（${r.star.elem}象）。`);
    return lines;
  }

  /* ============ 十神 / 纳音 / 旺衰 / 宫位 ============ */
  const WUXING_ORDER = ['木', '火', '土', '金', '水'];
  const SHENG = { 木: '火', 火: '土', 土: '金', 金: '水', 水: '木' };   // 我生
  const KE = { 木: '土', 土: '水', 水: '火', 火: '金', 金: '木' };       // 我克

  const NAYIN = [
    '海中金', '炉中火', '大林木', '路旁土', '剑锋金', '山头火', '涧下水', '城头土', '白蜡金', '杨柳木',
    '泉中水', '屋上土', '霹雳火', '松柏木', '长流水', '沙中金', '山下火', '平地木', '壁上土', '金箔金',
    '覆灯火', '天河水', '大驿土', '钗钏金', '桑柘木', '大溪水', '沙中土', '天上火', '石榴木', '大海水'
  ];

  // 十神：以日主为我，看另一个天干
  function shiShen(dayGanIdx, otherGanIdx) {
    const me = GAN_ELEM[dayGanIdx];
    const other = GAN_ELEM[otherGanIdx];
    const samePolarity = (dayGanIdx % 2) === (otherGanIdx % 2);

    if (other === me) return samePolarity ? '比肩' : '劫财';
    if (SHENG[other] === me) return samePolarity ? '偏印' : '正印';   // 生我
    if (SHENG[me] === other) return samePolarity ? '食神' : '伤官';   // 我生
    if (KE[me] === other) return samePolarity ? '偏财' : '正财';      // 我克
    if (KE[other] === me) return samePolarity ? '七杀' : '正官';      // 克我
    return '';
  }

  const SHISHEN_DESC = {
    比肩: '独立、有主见，也容易和人较劲',
    劫财: '行动力强，敢抢机会，但钱来得快去得也快',
    食神: '有口福、有才艺，日子过得讲究',
    伤官: '聪明外露，不服管，创作力强',
    偏财: '对机会敏感，适合做生意、跑动',
    正财: '踏实攒钱，重实际，不喜欢赌',
    七杀: '压力越大越来劲，适合硬仗',
    正官: '守规矩、有责任感，适合体制内',
    偏印: '想法偏门，喜欢钻研冷门',
    正印: '贵人缘好，容易被人照顾'
  };

  // 旺衰：以月令为主，其余七字为辅
  function strength(r) {
    const dm = r.dayMasterElem;
    let score = 0;
    const monthZhiElem = ZHI_ELEM[r.pillars[1].zhiIdx];
    if (monthZhiElem === dm) score += 3;             // 得令
    else if (SHENG[monthZhiElem] === dm) score += 2; // 月令生我
    else if (KE[monthZhiElem] === dm) score -= 2;    // 月令克我

    r.pillars.forEach((p, i) => {
      const list = [GAN_ELEM[p.ganIdx], ZHI_ELEM[p.zhiIdx]];
      list.forEach(el => {
        if (i === 2 && el === dm && list.indexOf(el) === 0) return; // 日干本身不算
        if (el === dm) score += 1;
        else if (SHENG[el] === dm) score += 1;
        else if (KE[el] === dm) score -= 1;
        else if (KE[dm] === el) score -= 0.8;
        else if (SHENG[dm] === el) score -= 0.5;
      });
    });

    let level = '中和';
    if (score >= 2.5) level = '偏旺';
    else if (score <= -1.5) level = '偏弱';
    return { score: Math.round(score * 10) / 10, level };
  }

  // 喜用神（简化）
  function favorable(r, st) {
    const dm = r.dayMasterElem;
    if (st.level === '偏旺') {
      return { use: [SHENG[dm], KE[dm]], note: '身旺，宜泄宜克' };
    }
    if (st.level === '偏弱') {
      const shengMe = WUXING_ORDER.find(k => SHENG[k] === dm);
      return { use: [shengMe, dm], note: '身弱，宜生宜扶' };
    }
    return { use: [SHENG[dm]], note: '中和，顺势即可' };
  }

  const PILLAR_MEANING = [
    { name: '年柱', span: '0–16 岁', about: '祖辈、童年环境' },
    { name: '月柱', span: '17–32 岁', about: '父母、成长与事业起点' },
    { name: '日柱', span: '33–48 岁', about: '自己与伴侣' },
    { name: '时柱', span: '49 岁以后', about: '子女、晚年与归宿' }
  ];

  /* ============ 星座细化 ============ */
  const STAR_EXTRA = {
    白羊座: { mode: '基本宫', ruler: '火星', color: '正红', num: [1, 9], day: '星期二' },
    金牛座: { mode: '固定宫', ruler: '金星', color: '奶绿', num: [2, 6], day: '星期五' },
    双子座: { mode: '变动宫', ruler: '水星', color: '亮黄', num: [3, 5], day: '星期三' },
    巨蟹座: { mode: '基本宫', ruler: '月亮', color: '银白', num: [2, 7], day: '星期一' },
    狮子座: { mode: '固定宫', ruler: '太阳', color: '金橙', num: [1, 4], day: '星期日' },
    处女座: { mode: '变动宫', ruler: '水星', color: '米灰', num: [5, 7], day: '星期三' },
    天秤座: { mode: '基本宫', ruler: '金星', color: '粉蓝', num: [6, 9], day: '星期五' },
    天蝎座: { mode: '固定宫', ruler: '冥王星', color: '深紫', num: [4, 9], day: '星期二' },
    射手座: { mode: '变动宫', ruler: '木星', color: '靛蓝', num: [3, 9], day: '星期四' },
    摩羯座: { mode: '基本宫', ruler: '土星', color: '深棕', num: [4, 8], day: '星期六' },
    水瓶座: { mode: '固定宫', ruler: '天王星', color: '天蓝', num: [4, 7], day: '星期六' },
    双鱼座: { mode: '变动宫', ruler: '海王星', color: '海蓝', num: [3, 7], day: '星期四' }
  };

  const ELEM_TRAIT = {
    火: { text: '先做再想，靠一腔热推动事情', match: '风', clash: '水' },
    土: { text: '慢热但靠得住，喜欢把事做实', match: '水', clash: '木' },
    风: { text: '脑子转得快，喜欢交流和新点子', match: '火', clash: '土' },
    水: { text: '感受细腻，能接住别人的情绪', match: '土', clash: '风' }
  };

  // 月亮星座（简化：只取主项，误差通常不超过一个星座边界）
  function moonSign(date) {
    const d = (date.getTime() / 86400000) - 10957.5; // 距 2000-01-01.5 的天数
    const Lp = 218.316 + 13.176396 * d;
    const Mp = 134.963 + 13.064993 * d;
    const lambda = ((Lp + 6.289 * Math.sin(Mp * Math.PI / 180)) % 360 + 360) % 360;
    // 黄经 → 星座（以白羊 0° 起）
    const idx = Math.floor(lambda / 30) % 12;
    const names = ['白羊座', '金牛座', '双子座', '巨蟹座', '狮子座', '处女座',
      '天秤座', '天蝎座', '射手座', '摩羯座', '水瓶座', '双鱼座'];
    return names[idx];
  }

  function starDetail(month, day, date) {
    const c = constellation(month, day);
    const extra = STAR_EXTRA[c.name] || {};
    const trait = ELEM_TRAIT[c.elem] || { text: '', match: '', clash: '' };
    return {
      name: c.name, elem: c.elem,
      mode: extra.mode, ruler: extra.ruler,
      color: extra.color, nums: extra.num, day: extra.day,
      trait: trait.text, matchElem: trait.match, clashElem: trait.clash,
      moon: date ? moonSign(date) : null
    };
  }

  /* ============ 长解读 ============ */
  function longReading(r, st, fav, ss) {
    const dm = r.dayMasterElem;
    const dmText = {
      木: '像树，向上长，认死理，认定的事会一直推',
      火: '像火，热得快，情绪外放，需要被看见',
      土: '像土，稳，能扛事，但容易把话憋在心里',
      金: '像金，讲原则，有边界感，不喜欢含糊',
      水: '像水，会绕路，能适应，心思深'
    };
    const lines = [];

    lines.push(`<b>性格</b>：日主${r.dayMaster}${dm}，${dmText[dm]}。` +
      (st.level === '偏旺' ? '八字身旺，主观性强，认准了不太听劝。' :
       st.level === '偏弱' ? '八字身弱，容易先照顾别人，自己的事往后放。' :
       '八字中和，进退有度，不容易走极端。'));

    // 十神性格
    const top = Object.entries(ss).sort((a, b) => b[1] - a[1]).filter(([, n]) => n > 0).slice(0, 2);
    if (top.length) {
      lines.push(`<b>十神</b>：命中${top.map(([k, n]) => `${k}×${n}`).join('、')}最显。` +
        top.map(([k]) => SHISHEN_DESC[k]).join('；') + '。');
    }

    lines.push(`<b>事业</b>：${r.pillars[1].gan}${r.pillars[1].zhi}月柱主 17–32 岁的环境，` +
      (fav.note.includes('旺') ? '宜主动出击、做能出成绩的岗，别守成。' : '宜先积累、跟对人，别急着单干。') +
      `喜用偏向${fav.use.join('、')}，做和${fav.use[0]}相关的事（${fav.use[0] === '木' ? '教育、出版、成长类' : fav.use[0] === '火' ? '传播、内容、表演类' : fav.use[0] === '土' ? '地产、餐饮、管理类' : fav.use[0] === '金' ? '金融、硬件、法务类' : '物流、贸易、咨询类'}）会更顺。`);

    lines.push(`<b>感情</b>：日支${r.pillars[2].zhi}是夫妻宫。` +
      (['子', '午', '卯', '酉'].includes(r.pillars[2].zhi) ? '日支是四正，感情里爱憎分明，认定了就直说。' :
       ['寅', '申', '巳', '亥'].includes(r.pillars[2].zhi) ? '日支是四生，感情来得快，也容易突然转向。' :
       '日支是四库，感情慢热，但一旦定下来很稳。'));

    lines.push(`<b>健康</b>：五行里${r.missing.length ? r.missing.join('、') + '偏弱' : '比较均衡'}，` +
      (r.missing.includes('水') ? '注意肾、泌尿和睡眠，别熬夜。' :
       r.missing.includes('木') ? '注意肝胆和情绪郁结，多动一动。' :
       r.missing.includes('火') ? '注意心血管和手脚冰凉，多晒太阳。' :
       r.missing.includes('土') ? '注意脾胃，吃饭要规律。' :
       r.missing.includes('金') ? '注意肺和呼吸道，少待在闷的地方。' :
       '整体没大短板，作息规律即可。'));

    lines.push(`<b>建议</b>：${st.level === '偏旺'
      ? '把力气花出去——多做输出型的事，越用越顺；别把劲使在和人较劲上。'
      : st.level === '偏弱'
      ? '先找靠山和同伴，别一个人扛；把节奏放慢，反而走得远。'
      : '顺其自然，别硬拗，你的优势是弹性。'}`);

    const ny = NAYIN[(((r.input.year - 4) % 60) + 60) % 60];
    lines.push(`<b>纳音</b>：年命「${ny}」，属${r.zodiac}。`);

    return lines;
  }

  // 提供给游戏用的完整解读
  function fullReading(r) {
    const st = strength(r);
    const fav = favorable(r, st);
    // 十神统计（除日干外的 7 个字）
    const ss = {};
    r.pillars.forEach((p, i) => {
      if (i === 2) return; // 跳过日干本身
      const name = shiShen(r.pillars[2].ganIdx, p.ganIdx);
      if (name) ss[name] = (ss[name] || 0) + 1;
    });
    return {
      strength: st,
      favorable: fav,
      shishen: ss,
      pillars: r.pillars.map((p, i) => ({
        ...p,
        tenGod: i === 2 ? '日主' : shiShen(r.pillars[2].ganIdx, p.ganIdx),
        meaning: PILLAR_MEANING[i].about,
        span: PILLAR_MEANING[i].span
      })),
      nayin: NAYIN[(((r.input.year - 4) % 60) + 60) % 60],
      lines: longReading(r, st, fav, ss)
    };
  }

  /* ============ 上升星座 ============ */
  const CITIES = [
    { n: '北京', lat: 39.90, lon: 116.41 }, { n: '上海', lat: 31.23, lon: 121.47 },
    { n: '广州', lat: 23.13, lon: 113.26 }, { n: '深圳', lat: 22.54, lon: 114.06 },
    { n: '成都', lat: 30.57, lon: 104.07 }, { n: '重庆', lat: 29.56, lon: 106.55 },
    { n: '杭州', lat: 30.27, lon: 120.15 }, { n: '南京', lat: 32.06, lon: 118.80 },
    { n: '武汉', lat: 30.59, lon: 114.31 }, { n: '西安', lat: 34.34, lon: 108.94 },
    { n: '天津', lat: 39.08, lon: 117.20 }, { n: '苏州', lat: 31.30, lon: 120.58 },
    { n: '郑州', lat: 34.75, lon: 113.63 }, { n: '长沙', lat: 28.23, lon: 112.94 },
    { n: '沈阳', lat: 41.81, lon: 123.43 }, { n: '青岛', lat: 36.07, lon: 120.38 },
    { n: '哈尔滨', lat: 45.80, lon: 126.53 }, { n: '大连', lat: 38.91, lon: 121.61 },
    { n: '济南', lat: 36.65, lon: 117.12 }, { n: '昆明', lat: 25.04, lon: 102.71 },
    { n: '福州', lat: 26.07, lon: 119.30 }, { n: '厦门', lat: 24.48, lon: 118.09 },
    { n: '合肥', lat: 31.82, lon: 117.23 }, { n: '南昌', lat: 28.68, lon: 115.86 },
    { n: '贵阳', lat: 26.65, lon: 106.63 }, { n: '南宁', lat: 22.82, lon: 108.32 },
    { n: '太原', lat: 37.87, lon: 112.55 }, { n: '石家庄', lat: 38.04, lon: 114.51 },
    { n: '兰州', lat: 36.06, lon: 103.83 }, { n: '乌鲁木齐', lat: 43.83, lon: 87.62 },
    { n: '拉萨', lat: 29.65, lon: 91.13 }, { n: '海口', lat: 20.04, lon: 110.32 },
    { n: '香港', lat: 22.32, lon: 114.17 }, { n: '台北', lat: 25.03, lon: 121.57 },
    { n: '东京', lat: 35.68, lon: 139.69 }, { n: '首尔', lat: 37.57, lon: 126.98 },
    { n: '新加坡', lat: 1.35, lon: 103.82 }, { n: '伦敦', lat: 51.51, lon: -0.13 },
    { n: '巴黎', lat: 48.86, lon: 2.35 }, { n: '纽约', lat: 40.71, lon: -74.01 },
    { n: '洛杉矶', lat: 34.05, lon: -118.24 }, { n: '悉尼', lat: -33.87, lon: 151.21 }
  ];

  function gmstDeg(jd) {
    const D = jd - 2451545.0;
    let g = 280.46061837 + 360.98564736629 * D + 0.000387933 * (D / 36525) ** 2;
    return ((g % 360) + 360) % 360;
  }

  // 上升星座：给 UTC 时刻 + 纬度 + 经度，返回黄经与星座
  function ascendant(date, lat, lon) {
    const jd = toJD(date);
    const ramc = ((gmstDeg(jd) + lon) % 360 + 360) % 360;   // 本地恒星时角
    const T = (jd - 2451545.0) / 36525;
    const eps = (23.4392911 - 0.0130042 * T) * RAD;
    const ramcR = ramc * RAD;
    const latR = lat * RAD;
    // 标准上升点公式
    const y = Math.cos(ramcR);
    const x = -(Math.sin(ramcR) * Math.cos(eps) + Math.tan(latR) * Math.sin(eps));
    let asc = Math.atan2(y, x) / RAD;
    asc = ((asc % 360) + 360) % 360;
    const names = ['白羊座', '金牛座', '双子座', '巨蟹座', '狮子座', '处女座',
      '天秤座', '天蝎座', '射手座', '摩羯座', '水瓶座', '双鱼座'];
    return { lon: asc, sign: names[Math.floor(asc / 30) % 12], deg: asc % 30 };
  }

  /* ============ 农历（天文推算，不用查表） ============ */
  // 新月时刻（JDE，近似 UT），Meeus 49.1 主修正项
  function newMoonJDE(k) {
    const T = k / 1236.85;
    let jde = 2451550.09766 + 29.530588861 * k
      + 0.00015437 * T * T - 0.000000150 * T * T * T + 0.00000000073 * T * T * T * T;
    const E = 1 - 0.002516 * T - 0.0000074 * T * T;
    const M = (2.5534 + 29.10535670 * k - 0.0000014 * T * T - 0.00000011 * T * T * T) * RAD;
    const Mp = (201.5643 + 385.81693528 * k + 0.0107582 * T * T + 0.00001238 * T * T * T - 0.000000058 * T * T * T * T) * RAD;
    const F = (160.7108 + 390.67050284 * k - 0.0016118 * T * T - 0.00000227 * T * T * T + 0.000000011 * T * T * T * T) * RAD;
    const Om = (124.7746 - 1.56375588 * k + 0.0020672 * T * T + 0.00000215 * T * T * T) * RAD;

    const corr = -0.40720 * Math.sin(Mp)
      + 0.17241 * E * Math.sin(M)
      + 0.01608 * Math.sin(2 * Mp)
      + 0.01039 * Math.sin(2 * F)
      + 0.00739 * E * Math.sin(Mp - M)
      - 0.00514 * E * Math.sin(Mp + M)
      + 0.00208 * E * E * Math.sin(2 * M)
      - 0.00111 * Math.sin(Mp - 2 * F)
      - 0.00057 * Math.sin(Mp + 2 * F)
      + 0.00056 * E * Math.sin(2 * Mp + M)
      - 0.00042 * Math.sin(3 * Mp)
      + 0.00042 * E * Math.sin(M + 2 * F)
      + 0.00038 * E * Math.sin(M - 2 * F)
      - 0.00024 * E * Math.sin(2 * Mp - M)
      - 0.00017 * Math.sin(Om)
      - 0.00007 * Math.sin(Mp + 2 * M)
      + 0.00004 * Math.sin(2 * Mp - 2 * F)
      + 0.00004 * Math.sin(3 * M)
      + 0.00003 * Math.sin(Mp + M - 2 * F)
      + 0.00003 * Math.sin(2 * Mp + 2 * F)
      - 0.00003 * Math.sin(Mp + M + 2 * F)
      + 0.00003 * Math.sin(Mp - M + 2 * F)
      - 0.00002 * Math.sin(Mp - M - 2 * F)
      - 0.00002 * Math.sin(3 * Mp + M)
      + 0.00002 * Math.sin(4 * Mp);
    return jde + corr;
  }

  // 新月所在的北京时间日期（JDN）
  function monthStartJDN(k) {
    const jd = newMoonJDE(k) + 8 / 24;   // 转北京时间
    return Math.floor(jd + 0.5);
  }

  // 找到包含某 JDN 的朔望月序号
  function lunationOf(jdnValue) {
    let k = Math.floor((jdnValue - 2451550.09766) / 29.530588861);
    while (monthStartJDN(k + 1) <= jdnValue) k++;
    while (monthStartJDN(k) > jdnValue) k--;
    return k;
  }

  // 某年的冬至（JDN，北京时间的日期）
  function winterSolsticeJDN(year) {
    const t = termTime(year, 270);
    if (!t) return null;
    return Math.floor(toJD(t) + 8 / 24 + 0.5);
  }

  // 判断某个朔望月里是否含中气（30° 整倍数）
  const ZHONGQI = [270, 300, 330, 0, 30, 60, 90, 120, 150, 180, 210, 240];
  function monthHasZhongqi(k) {
    const a = monthStartJDN(k), b = monthStartJDN(k + 1);
    for (const deg of ZHONGQI) {
      const y0 = new Date((a - 2440587.5) * 86400000).getUTCFullYear();
      for (const y of [y0, y0 + 1]) {
        const t = termTime(y, deg);
        if (!t) continue;
        const td = Math.floor(toJD(t) + 8 / 24 + 0.5);
        if (td >= a && td < b) return true;
      }
    }
    return false;
  }

  // 农历年信息：从本年冬至所在月（十一月）排到次年冬至月
  const lunarYearCache = {};
  function lunarYearInfo(year) {
    if (lunarYearCache[year]) return lunarYearCache[year];
    const wsPrev = winterSolsticeJDN(year - 1);
    const wsThis = winterSolsticeJDN(year);
    let k11 = lunationOf(wsPrev);           // 含上一年冬至的月 = 十一月
    let k11next = lunationOf(wsThis);
    let leapSet = null;

    // 从 k11 到 k11next 之间，找出第一个没有中气的月作为闰月
    for (let k = k11 + 1; k < k11next; k++) {
      if (!monthHasZhongqi(k)) { leapSet = k; break; }
    }
    // 若两冬至间有 13 个月，则必须有一个闰月
    const count = k11next - k11;
    const months = [];
    let num = 11;
    let prevNum = 11;
    let seenLeap = false;
    for (let k = k11; k < k11next; k++) {
      const isLeap = (!seenLeap && leapSet !== null && k === leapSet && count === 13);
      if (isLeap) seenLeap = true;
      // 闰月沿用上一个月的月序（闰二月 = 二月之后再一个二月）
      const mNum = isLeap ? prevNum : num;
      months.push({ k, num: mNum, leap: isLeap, start: monthStartJDN(k), end: monthStartJDN(k + 1) - 1 });
      if (!isLeap) { prevNum = mNum; num = (num === 12 ? 1 : num + 1); }
    }

    const info = { months, k11, k11next, count, leap: leapSet !== null && count === 13 };
    lunarYearCache[year] = info;
    return info;
  }

  // 公历 → 农历
  function lunarDate(y, m, d) {
    const day = jdn(y, m, d);
    // 判断属于哪个农历年：先试本年，再试上年
    for (const yy of [y, y - 1, y + 1]) {
      const info = lunarYearInfo(yy);
      for (let i = 0; i < info.months.length; i++) {
        const mo = info.months[i];
        if (day >= mo.start && day <= mo.end) {
          // 正月初一之前属于上一农历年
          let zhengIdx = info.months.findIndex(m => m.num === 1 && !m.leap);
          const lunarYear = (zhengIdx >= 0 && i < zhengIdx) ? yy - 1 : yy;
          return {
            year: lunarYear,
            month: mo.num,
            day: day - mo.start + 1,
            leap: mo.leap,
            text: `${mo.leap ? '闰' : ''}${['正', '二', '三', '四', '五', '六', '七', '八', '九', '十', '冬', '腊'][mo.num - 1]}月${day - mo.start + 1}`
          };
        }
      }
    }
    return null;
  }

  // 春节（正月初一）日期
  function springFestival(year) {
    const info = lunarYearInfo(year);
    for (const mo of info.months) {
      if (mo.num === 1 && !mo.leap) return mo.start;
    }
    return null;
  }

  return {
    calc, reading, fullReading, starDetail, moonSign, ascendant, lunarDate, springFestival,
    CITIES, constellation, GAN, ZHI, GAN_ELEM, ZHI_ELEM, termTime, jdn, shiShen, NAYIN
  };


});
