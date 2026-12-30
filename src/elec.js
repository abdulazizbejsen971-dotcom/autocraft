/* AutoCraft: расчёт щита до 1 кВ. Команды PANEL, LOAD, PANELDRAW.
   Токи кабелей: ПУЭ, таблица 1.3.6 (медь, ПВХ, 3 жилы), 4 и 5 жил с множителем 0,92. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./lib.js'));
  else factory(root.AutoCraft);
})(typeof self !== 'undefined' ? self : this, function (AC) {
  'use strict';
  const { cmd, Err } = AC;
  const SEC = [1.5, 2.5, 4, 6, 10, 16, 25, 35, 50, 70, 95, 120, 150, 185];
  const IZ = {
    air: [19, 25, 35, 42, 55, 75, 95, 120, 145, 180, 220, 260, 305, 350],
    earth: [27, 38, 49, 60, 90, 115, 150, 180, 225, 275, 330, 385, 435, 500],
  };
  const INS = [6, 10, 16, 20, 25, 32, 40, 50, 63, 80, 100, 125, 160, 200, 250];
  const BOXES = [8, 12, 18, 24, 36, 48, 54, 72, 96];
  const RHO = 0.0225, // Ом·мм²/м, медь в нагретом кабеле
    X0 = 0.00008, // Ом/м
    TRIP = { B: 5, C: 10, D: 20 };
  const TYPES = {
    light: { n: 'освещение', w: 'light свет освещение', cos: 0.95, smin: 1.5, imin: 10, imax: 16, du: 3 },
    socket: { n: 'розетки', w: 'socket розетки розетка', cos: 0.95, smin: 2.5, imin: 16, imax: 16, du: 5, rcd: 1 },
    heat: { n: 'нагрев', w: 'heat нагрев плита бойлер', cos: 1, smin: 2.5, imin: 16, du: 5, rcd: 1 },
    cond: { n: 'кондиционер', w: 'cond кондиционер', cos: 0.85, smin: 2.5, imin: 16, du: 5, rcd: 1 },
    motor: { n: 'двигатель', w: 'motor двигатель насос вентилятор', cos: 0.8, eta: 0.85, smin: 2.5, imin: 10, du: 5 },
    other: { n: 'прочее', w: 'other прочее', cos: 0.9, smin: 2.5, imin: 10, du: 5 },
  };
  const ru = (x, n = 1) => {
    const p = 10 ** n;
    return String(Math.round((x + Number.EPSILON) * p) / p).replace('.', ',');
  };
  const fx = (x, n = 2) => (Math.round((x + Number.EPSILON) * 10 ** n) / 10 ** n).toFixed(n).replace('.', ',');
  const bad = (m) => {
    throw new Err(m);
  };
  const typeOf = (t) => {
    const k = String(t || 'other')
      .toLowerCase()
      .trim();
    for (const n in TYPES) if (TYPES[n].w.split(' ').includes(k)) return n;
    return bad(
      `не знаю тип нагрузки «${t}». Есть: ${Object.values(TYPES)
        .map((x) => x.n)
        .join(', ')}`,
    );
  };
  const number = (v, what, lo, hi, d) => {
    if (v === undefined || v === null || v === '') {
      if (d === undefined) bad(`${what}: не задано`);
      return d;
    }
    const x = typeof v === 'string' ? Number(v.replace(',', '.')) : v;
    if (!Number.isFinite(x) || x < lo || x > hi)
      bad(`${what}: ${v} не подходит, нужно от ${ru(lo, 3)} до ${ru(hi, 3)}`);
    return x;
  };
  /* допустимый ток кабеля; ph=1: три жилы, ph=3: пять жил */
  const iz = (s, ph, lay, kg) => IZ[lay][SEC.indexOf(s)] * (ph === 3 ? 0.92 : 1) * kg;
  /* потеря напряжения, % от фазного: b=2 для однофазной линии, b=1 для трёхфазной */
  const drop = (I, ph, len, s, cos, u) =>
    (((ph === 3 ? 1 : 2) * I * len * ((RHO / s) * cos + X0 * Math.sqrt(1 - cos * cos))) / u) * 100;
  const loop = (len, s) => 2 * len * Math.hypot(RHO / s, X0);
  const cable = (mark, ph, s) => `${mark} ${ph === 3 ? 5 : 3}×${ru(s, 1)}`;

  function calc(P) {
    if (!P || !Array.isArray(P.loads) || !P.loads.length) bad('в щите нет ни одной нагрузки, добавь LOAD');
    const nm = String(P.name || 'ЩР');
    const o = {
      name: nm,
      from: String(P.from || 'ввод'),
      ph: number(P.ph, `${nm}: фаз`, 1, 3, 3),
      u: number(P.u, `${nm}: напряжение фазное, В`, 200, 250, 220),
      len: number(P.len, `${nm}: длина питающего кабеля, м`, 0.1, 1000, 10),
      ks: number(P.ks, `${nm}: коэффициент спроса`, 0.05, 1, 1),
      ik1: number(P.ik1, `${nm}: Iк1 в начале питающей линии, А`, 50, 50000, 1000),
      ik3: number(P.ik3, `${nm}: наибольший ток КЗ на вводе, кА`, 0.1, 50, 3),
      kg: number(P.kg, `${nm}: коэффициент прокладки`, 0.3, 1, 1),
      lim: number(P.lim, `${nm}: разрешённая мощность, кВт`, 0.1, 5000, 0),
      lay: /^(earth|земля)$/i.test(P.lay || '') ? 'earth' : 'air',
      mark: String(P.mark || 'ВВГнг(А)-LS'),
    };
    o.fmark = String(P.fmark || (o.lay === 'earth' ? 'ВБШв' : o.mark)); // в земле нужна броня
    if (o.ph !== 1 && o.ph !== 3) bad(`${nm}: фаз бывает 1 или 3`);
    const warn = [];
    if (P.ik1 === undefined || P.ik1 === '')
      warn.push('Iк1 в начале питающей линии не задан, принято 1000 А. Измерь или возьми в энергокомпании');
    if (P.ik3 === undefined || P.ik3 === '') warn.push('Наибольший ток КЗ на вводе не задан, принято 3 кА');
    if ((P.ks === undefined || P.ks === '') && P.loads.length > 1)
      warn.push('Коэффициент спроса не задан, принято 1: все нагрузки работают сразу');
    const icn = o.ik3 <= 6 ? 6 : o.ik3 <= 10 ? 10 : 0;
    if (!icn) bad(`${nm}: ток КЗ ${ru(o.ik3)} кА больше 10 кА, модульные автоматы не подходят`);
    /* линии: ток и автомат */
    const L = P.loads.map((l, i) => {
      const type = typeOf(l.type),
        T = TYPES[type],
        n = String(l.name || `Линия ${i + 1}`),
        w = `«${n}»`;
      const x = {
        n: i + 1,
        name: n,
        type,
        p: number(l.p, `${w}: мощность, кВт`, 0.001, 200),
        len: number(l.len, `${w}: длина, м`, 0.1, 1000),
        ph: number(l.ph, `${w}: фаз`, 1, 3, 1),
        cos: number(l.cos, `${w}: cos φ`, 0.3, 1, T.cos),
        eta: number(l.eta, `${w}: КПД`, 0.3, 1, T.eta || 1),
        rcd: l.rcd === undefined || l.rcd === '' ? T.rcd || 0 : +l.rcd ? 1 : 0,
        du: T.du,
        fix: number(l.s, `${w}: сечение`, 1.5, 185, 0),
      };
      if (x.ph !== 1 && x.ph !== 3) bad(`${w}: фаз бывает 1 или 3`);
      if (x.ph === 3 && o.ph === 1) bad(`${w}: трёхфазная нагрузка, а щит однофазный`);
      if (x.fix && !SEC.includes(x.fix)) bad(`${w}: сечения ${ru(x.fix)} нет в ряду`);
      x.pe = x.p / x.eta;
      x.i = (x.pe * 1000) / ((x.ph === 3 ? 3 : 1) * o.u * x.cos);
      x.in = INS.find((q) => q >= Math.max(T.imin, x.i * 1.1 - 1e-9));
      if (T.imax && (!x.in || x.in > T.imax))
        bad(`${w}: ток ${ru(x.i)} А, а для группы «${T.n}» автомат не больше ${T.imax} А. Раздели её на две линии`);
      if (!x.in || x.in > 125) bad(`${w}: ток ${ru(x.i)} А, это не для модульного щита`);
      x.curve = 'C';
      if (type === 'motor') {
        const st = x.i * number(l.kp, `${w}: кратность пуска`, 1, 12, 7);
        /* D терпит пуск, но требует большого тока КЗ. Сеть слабая: берём C на ступень больше, перегрузку держит тепловое реле */
        if (st > 5 * x.in && TRIP.D * x.in < 0.5 * 0.95 * o.ik1) x.curve = 'D';
        const was = x.in;
        while (st > TRIP[x.curve] * 0.5 * x.in)
          x.in = INS.find((q) => q > x.in) || bad(`${w}: пусковой ток слишком велик`);
        if (x.in > was)
          warn.push(
            `${w}: автомат взят больше из-за пускового тока, поставь двигателю тепловое реле или автомат защиты двигателя на ${ru(x.i)} А`,
          );
      }
      x.phase =
        x.ph === 3
          ? 'ABC'
          : /^[ABCАВС]$/i.test(l.phase || '')
            ? l.phase.toUpperCase().replace('А', 'A').replace('В', 'B').replace('С', 'C')
            : '';
      return x;
    });
    /* фазы: от больших к меньшим, каждую на самую свободную */
    const pn = o.ph === 3 ? ['A', 'B', 'C'] : ['A'],
      F = {};
    pn.forEach((k) => (F[k] = { p: 0, q: 0 }));
    const put = (k, x, part) => {
      F[k].p += x.pe * part;
      F[k].q += x.pe * part * Math.sqrt(1 / x.cos ** 2 - 1);
    };
    for (const x of L) {
      if (x.ph === 3) pn.forEach((k) => put(k, x, 1 / 3));
      else if (x.phase && F[x.phase]) put(x.phase, x, 1);
      else x.phase = '';
    }
    for (const x of L.filter((q) => q.ph === 1 && !q.phase).sort((a, b) => b.pe - a.pe || a.n - b.n)) {
      x.phase = pn.reduce((a, b) => (Math.hypot(F[b].p, F[b].q) < Math.hypot(F[a].p, F[a].q) - 1e-9 ? b : a));
      put(x.phase, x, 1);
    }
    pn.forEach((k) => (F[k].i = (Math.hypot(F[k].p, F[k].q) * 1000 * o.ks) / o.u));
    const imax = Math.max(...pn.map((k) => F[k].i)),
      imin = Math.min(...pn.map((k) => F[k].i)),
      top = L.reduce((a, b) => (b.in > a.in ? b : a)),
      pu = L.reduce((s, x) => s + x.p, 0),
      pe = pn.reduce((s, k) => s + F[k].p, 0),
      qe = pn.reduce((s, k) => s + F[k].q, 0);
    const M = {
      pu,
      pr: pe * o.ks,
      cos: pe / Math.hypot(pe, qe),
      i: imax,
      skew: imax ? ((imax - imin) / imax) * 100 : 0,
      icn,
    };
    if (M.skew > 30)
      warn.push(
        `Перекос фаз ${ru(M.skew, 0)} %, больше 30 %. Перенеси часть однофазных линий или сделай большую нагрузку трёхфазной`,
      );
    if (o.lim && M.pr > o.lim) warn.push(`Расчётная мощность ${ru(M.pr)} кВт больше разрешённой ${ru(o.lim)} кВт`);
    M.in = INS.find((q) => q >= Math.max(imax * 1.1, 16) && (q > top.in || L.length === 1));
    if (!M.in || M.in > 125) bad(`${nm}: ток ввода ${ru(imax)} А, модульного автомата не хватит`);
    M.curve = 'C';
    const zs = o.u / o.ik1,
      ik = (z) => (0.95 * o.u) / z;
    M.s = SEC.find(
      (s) =>
        s >= 4 &&
        iz(s, o.ph, o.lay, o.kg) >= M.in &&
        drop(imax, o.ph, o.len, s, M.cos, o.u) <= 2 &&
        ik(zs + loop(o.len, s)) >= TRIP.C * M.in,
    );
    if (!M.s) {
      const z = ik(zs);
      bad(
        z < TRIP.C * M.in
          ? `${nm}: Iк1 на вводе ${ru(z, 0)} А, а автомату C${M.in} нужно ${TRIP.C * M.in} А. Уточни ik1= или снизь нагрузку`
          : `${nm}: питающий кабель до 185 мм² не проходит по потерям или току КЗ, длина ${ru(o.len)} м слишком велика`,
      );
    }
    M.iz = iz(M.s, o.ph, o.lay, o.kg);
    M.du = drop(imax, o.ph, o.len, M.s, M.cos, o.u);
    const zp = zs + loop(o.len, M.s);
    M.ik = ik(zp);
    M.cable = cable(o.fmark, o.ph, M.s);
    /* кабели линий */
    for (const x of L) {
      const T = TYPES[x.type],
        w = `«${x.name}»`;
      const why = (s, c) =>
        iz(s, x.ph, 'air', o.kg) < x.in
          ? 'автомат сильнее кабеля'
          : M.du + drop(x.i, x.ph, x.len, s, x.cos, o.u) > x.du
            ? 'потери напряжения'
            : ik(zp + loop(x.len, s)) < TRIP[c] * x.in
              ? 'мал ток КЗ в конце линии'
              : '';
      const list = x.fix ? [x.fix] : SEC.filter((s) => s >= T.smin && s <= 50);
      const cur = x.type === 'motor' || x.type === 'light' ? [x.curve] : [x.curve, 'B'];
      let hit = null;
      for (const s of list) {
        const c = cur.find((q) => !why(s, q));
        if (c) {
          hit = [s, c];
          break;
        }
      }
      if (!hit) {
        const s = list[list.length - 1],
          c0 = cur[cur.length - 1],
          nd = TRIP[c0] * x.in;
        if (M.ik < nd)
          bad(
            `${w}: Iк1 в самом щите ${ru(M.ik, 0)} А, а автомату ${c0}${x.in} нужно ${nd} А, кабель тут не поможет. Уточни ik1= или возьми питающий кабель толще`,
          );
        bad(
          `${w}: ${x.fix ? `сечение ${ru(x.fix)} не проходит` : 'не проходит даже 50 мм²'}, причина: ${why(s, cur[cur.length - 1])}. Сократи длину, раздели нагрузку или поставь щит ближе`,
        );
      }
      [x.s, x.curve] = hit;
      x.base = SEC.find((s) => s >= T.smin && iz(s, x.ph, 'air', o.kg) >= x.in);
      x.iz = iz(x.s, x.ph, 'air', o.kg);
      x.duL = drop(x.i, x.ph, x.len, x.s, x.cos, o.u);
      x.duS = M.du + x.duL;
      x.ik = ik(zp + loop(x.len, x.s));
      x.poles = x.ph === 3 ? (x.rcd ? 4 : 3) : x.rcd ? 2 : 1;
      x.cable = cable(o.mark, x.ph, x.s);
      if (x.s > x.base) warn.push(`${w}: сечение поднято с ${ru(x.base)} до ${ru(x.s)} мм² из-за длины ${ru(x.len)} м`);
    }
    M.poles = o.ph === 3 ? 3 : 2;
    M.mod = M.poles + L.reduce((s, x) => s + x.poles, 0);
    M.box = BOXES.find((b) => b >= M.mod * 1.2);
    if (!M.box) bad(`${nm}: ${M.mod} модулей не помещаются в один щит, раздели на два`);
    const R = { ...o, main: M, loads: L, phases: F, warn };
    R.spec = spec(R);
    return R;
  }

  function spec(R) {
    const out = [],
      add = (sec, name, type, unit, qty, note = '') => {
        const k = out.find((x) => x.name === name && x.type === type);
        if (k) k.qty += qty;
        else out.push({ sec, name, type, unit, qty, note });
      };
    const M = R.main;
    add('Щит', `Щит распределительный навесной на ${M.box} модулей, IP41, с шинами N и PE`, `${R.name}`, 'шт', 1);
    const A = (p, c, i, ka) => `Выключатель автоматический ${p}P, ${c}${i}, ${ka} кА`;
    add('Аппараты', A(M.poles, M.curve, M.in, M.icn), 'ввод', 'шт', 1);
    const q = [...R.loads].sort((a, b) => a.rcd - b.rcd || a.ph - b.ph || a.in - b.in || (a.curve < b.curve ? -1 : 1));
    for (const x of q)
      if (x.rcd)
        add(
          'Аппараты',
          `Автомат дифференциальный (АВДТ) ${x.ph === 3 ? '3P+N' : '1P+N'}, ${x.curve}${x.in}, 30 мА, тип A, ${M.icn} кА`,
          '',
          'шт',
          1,
        );
      else add('Аппараты', A(x.poles, x.curve, x.in, M.icn), '', 'шт', 1);
    const K = {};
    for (const x of [{ cable: M.cable, len: R.len, s: M.s, ph: R.ph }, ...R.loads])
      (K[x.cable] = K[x.cable] || { l: 0, s: x.s, ph: x.ph }).l += x.len;
    for (const [c, k] of Object.entries(K).sort((a, b) => a[1].ph - b[1].ph || a[1].s - b[1].s))
      add('Кабели', `Кабель силовой медный ${c}, 0,66 кВ`, '', 'м', Math.ceil(k.l * 1.1 - 1e-9), 'запас 10 %');
    return out;
  }

  const q = (s) =>
    '"' + String(s).replace(/\\/g, '/').replace(/"/g, '”').replace(/\{/g, '{{').replace(/\n/g, ' ') + '"';
  const stamp = (R, o, title, sheet) =>
    `form=3 title=${q(title)} code=${q(o.code || 'ЭОМ')} object=${q(o.object || 'Электроснабжение')} building=${q(o.building || `Щит ${R.name}`)} stage=${q(o.stage || 'У')} sheet=${q(o.sheet || sheet)} sheets=${q(o.sheets || 2)} author=${q(o.author || '')}`;

  /* лист 1: схема щита с таблицей линий */
  function scheme(R, o = {}) {
    const n = R.loads.length,
      M = R.main,
      s = [];
    const F = [
      ['A3', 420],
      ['A2', 594],
      ['A1', 841],
    ].find((f) => (f[1] - 25 - 46) / n >= 19);
    if (!F) bad(`${R.name}: ${n} линий не помещаются на лист A1`);
    const H = { A3: 297, A2: 420, A1: 594 }[F[0]],
      W = Math.min(27, Math.floor((F[1] - 25 - 46) / n)),
      X = 24,
      X1 = X + 42,
      XE = X1 + n * W,
      T = H - 12,
      bus = T - 56,
      top = bus - 33;
    s.push(`SHEET ${F[0]} LANDSCAPE ${stamp(R, o, `Щит ${R.name}. Схема однолинейная расчётная`, 1)}`);
    const t = (x, y, z, p = '') => s.push(`TEXT ${x},${y} ${q(z)} h=2.5 ${p} layer=Текст`);
    /* ввод */
    const xi = X1 + W / 2;
    t(
      xi + 6,
      T - 3,
      `От: ${R.from}, ~${R.ph === 3 ? Math.round((R.u * Math.sqrt(3)) / 10) * 10 : ru(R.u, 0)} В`,
      'al=tl',
    );
    t(xi + 6, T - 8, `${M.cable}, ${ru(R.len)} м, ΔU ${fx(M.du)} %`, 'al=tl');
    s.push(
      `INSERT OUT ${xi},${T - 6} rot=180`,
      `LINE ${xi},${T - 6} ${xi},${bus + 34} layer=Провода`,
      `INSERT QF ${xi},${bus + 34}`,
      `LINE ${xi},${bus + 14} ${xi},${bus} layer=Провода`,
    );
    t(xi + 6, bus + 28, `QF ${M.curve}${M.in}, ${M.poles}P, ${M.icn} кА`, 'al=tl');
    t(xi + 6, bus + 23, `Iдоп кабеля ${ru(M.iz)} А, Iк1 в щите ${ru(M.ik, 0)} А`, 'al=tl');
    /* шина */
    s.push(`PLINE ${X1 + 2},${bus} ${XE - 2},${bus} w=1.2 layer=Шины`);
    const bn = `${R.name}, ${R.ph === 3 ? 'L1, L2, L3' : 'L'}, N, PE`;
    if (XE + 3 + AC.textW(bn, 2.5) < F[1] - 8) t(XE + 1, bus, bn, 'al=ml');
    else t(XE - 2, bus + 2, bn, 'al=br');
    /* линии */
    R.loads.forEach((x, i) => {
      const c = X1 + W * (i + 0.5);
      s.push(
        `INSERT QF ${c},${bus}`,
        `LINE ${c},${bus - 20} ${c},${top + 4.5} layer=Провода`,
        `INSERT OUT ${c},${top + 4.5}`,
      );
      if (x.rcd)
        s.push(
          `ELLIPSE ${c},${bus - 24} 3 1.3 layer=Аппараты`,
          `LINE ${c - 3},${bus - 24} ${c - 5},${bus - 24} ${c - 5},${bus - 22} layer=Тонкая`,
          ...[21, 18, 15].map((d) => `LINE ${c - 5},${bus - d} ${c - 5},${bus - d + 2} layer=Тонкая`),
          `LINE ${c - 5},${bus - 12} ${c - 5},${bus - 11} ${c - 1.7},${bus - 11} layer=Тонкая`,
        );
      if (R.ph === 3 && x.ph === 3)
        s.push(
          ...[0, 1, 2].map(
            (k) => `LINE ${c - 1.4},${top + 5 + k * 0.9 - 0.4} ${c + 1.4},${top + 5.6 + k * 0.9 - 0.4} layer=Тонкая`,
          ),
        );
    });
    /* таблица */
    const PH = { A: 'L1', B: 'L2', C: 'L3', ABC: 'L1,2,3' };
    const rows = [
      ['Номер линии', (x) => String(x.n), 6],
      ['Автомат, полюсов', (x) => `${x.curve}${x.in}, ${x.rcd ? (x.ph === 3 ? '3P+N' : '1P+N') : x.poles + 'P'}`, 6],
      ['УЗО в автомате', (x) => (x.rcd ? '30 мА' : '–'), 6],
      ['Фаза', (x) => (R.ph === 3 ? PH[x.phase] : 'L'), 6],
      [`Кабель ${R.mark}`, (x) => `${x.ph === 3 ? 5 : 3}×${ru(x.s)}`, 9],
      ['Длина, м', (x) => ru(x.len), 6],
      ['Pу, кВт / cos φ', (x) => `${ru(x.p, 2)} / ${fx(x.cos)}`, 6],
      ['Iр, А', (x) => fx(x.i, 1), 6],
      ['Iдоп кабеля, А', (x) => ru(x.iz), 6],
      ['ΔU от начала, %', (x) => fx(x.duS), 6],
      ['Iк1 в конце, А', (x) => ru(x.ik, 0), 6],
    ];
    let y = top;
    const line = (x0, y0, x1, y1, w) => s.push(`LINE ${x0},${y0} ${x1},${y1} layer=Таблица${w ? ' lw=0.5' : ''}`);
    line(X, y, XE, y, 1);
    for (const [h, f, rh] of rows) {
      s.push(`TEXT ${X + 1.5},${y - rh / 2} ${q(h)} h=2.5 al=ml w=39.5 layer=Текст`);
      R.loads.forEach((x, i) => {
        const z = f(x),
          k = Math.min(1, (W - 2) / AC.textW(z, 2.5));
        s.push(
          `TEXT ${X1 + W * (i + 0.5)},${y - rh / 2} ${q(z)} h=2.5 al=mc ${k < 1 ? `fit=${W - 2}` : ''} layer=Текст`,
        );
      });
      y -= rh;
      line(X, y, XE, y);
    }
    const nh = 46;
    s.push(`TEXT ${X + 1.5},${y - nh / 2} "Назначение" h=2.5 al=ml layer=Текст`);
    R.loads.forEach((x, i) => {
      let h = 2.5,
        ls = AC.wrapText(x.name, nh - 3, h);
      while (ls.length * h * 1.6 > W - 2 && h > 1.8) ls = AC.wrapText(x.name, nh - 3, (h -= 0.1));
      s.push(
        `TEXT ${X1 + W * (i + 0.5)},${y - nh / 2} "${ls.map((z) => q(z).slice(1, -1)).join('\\n')}" h=${h.toFixed(1)} al=mc rot=90 layer=Текст`,
      );
    });
    y -= nh;
    line(X, y, XE, y, 1);
    line(X, top, X, y, 1);
    line(X1, top, X1, y, 1);
    for (let i = 1; i <= n; i++) line(X1 + W * i, top, X1 + W * i, y, i === n);
    /* итог */
    const f3 = R.ph === 3;
    const D = [
      ['Pу, кВт', 'Kс', 'Pр, кВт', 'cos φ', ...(f3 ? ['IL1, А', 'IL2, А', 'IL3, А', 'Перекос, %'] : ['Iр, А'])],
      [
        ru(M.pu, 2),
        ru(R.ks, 2),
        ru(M.pr, 2),
        ru(M.cos, 2),
        ...(f3 ? [...'ABC'].map((k) => fx(R.phases[k].i, 1)) : [fx(M.i, 1)]),
        ...(f3 ? [ru(M.skew, 0)] : []),
      ],
    ];
    s.push(`TABLE ${X},56 data=${JSON.stringify(D)} cols=[${D[0].map(() => 23).join()}] rowh=6`);
    const note = [
      `Токи кабелей: ПУЭ, табл. 1.3.6${R.ph === 3 ? ', для пяти жил с множителем 0,92' : ''}. ΔU не больше: свет 3 %, остальное 5 %.`,
      `Iк1 в начале питающей линии ${ru(R.ik1, 0)} А, принято по заданию. Проверить измерением.`,
      'Автомат отключает Iк1 мгновенно: B от 5Iн, C от 10Iн, D от 20Iн.',
    ];
    note.forEach((z, i) =>
      s.push(`TEXT ${X},${39 - i * 9} ${q(`${i + 1}. ${z}`)} h=2.5 al=tl w=${F[0] === 'A3' ? 198 : 200} layer=Текст`),
    );
    return s.join('\n');
  }

  /* лист 2: спецификация */
  function specSheet(R, o = {}) {
    const s = [`SHEET A3 LANDSCAPE ${stamp(R, o, `Щит ${R.name}. Спецификация оборудования и материалов`, 2)}`];
    const D = [['Поз.', 'Наименование и техническая характеристика', 'Обозначение', 'Ед. изм.', 'Кол.', 'Примечание']];
    let sec = '',
      k = 0;
    for (const x of R.spec) {
      if (x.sec !== sec) D.push(['', (sec = x.sec), '', '', '', '']);
      D.push([String(++k), x.name, x.type, x.unit, ru(x.qty), x.note]);
    }
    const rh = Math.min(8, Math.floor((215 / D.length) * 10) / 10);
    if (rh < 5) bad(`${R.name}: спецификация длиннее листа`);
    s.push(
      `TABLE 22,287 data=${JSON.stringify(D).replace(/\{/g, '{{')} cols=[14,205,45,25,25,75] rowh=${rh} al="clcccc"`,
    );
    return s.join('\n');
  }

  const table = (R) => {
    const M = R.main,
      pad = (z, n) => (String(z) + ' '.repeat(n)).slice(0, n);
    return [
      `Щит ${R.name}: Pу ${ru(M.pu, 2)} кВт, Pр ${ru(M.pr, 2)} кВт, Iр ${ru(M.i)} А, ввод ${M.curve}${M.in}, кабель ${M.cable}, ${ru(R.len)} м, корпус на ${M.box} модулей`,
      ...R.loads.map(
        (x) =>
          `${pad(x.n, 3)}${pad(x.name, 28)} ${pad(ru(x.p, 2) + ' кВт', 10)}${pad(ru(x.i) + ' А', 9)}${pad((x.rcd ? 'АВДТ ' : '') + x.curve + x.in, 10)}${pad((x.ph === 3 ? 5 : 3) + '×' + ru(x.s), 7)} ΔU ${pad(ru(x.duS, 2) + ' %', 8)} Iк1 ${ru(x.ik, 0)} А`,
      ),
      ...R.warn.map((w) => 'ВНИМАНИЕ: ' + w),
    ].join('\n');
  };
  const csv = (R) =>
    '\ufeff' +
    [
      ['Поз.', 'Наименование', 'Обозначение', 'Ед. изм.', 'Количество', 'Примечание'],
      ...R.spec.map((x, i) => [i + 1, x.name, x.type, x.unit, x.qty, x.note]),
    ]
      .map((r) => r.map((c) => (/[;"\n]/.test(c) ? `"${String(c).replace(/"/g, '""')}"` : c)).join(';'))
      .join('\r\n');

  /* ссылка, по которой PST открывает эту спецификацию. Данные стоят после #, на сервер они не уходят */
  const pst = (R) => {
    const rows = [];
    let sec = '';
    for (const x of R.spec) {
      if (x.sec !== sec) rows.push([(sec = x.sec)]);
      rows.push([x.name, x.unit, x.qty]);
    }
    const u = new TextEncoder().encode(JSON.stringify({ title: R.title || `Щит ${R.name}`, rows }));
    return (
      'https://abdulazizbejsen971-dotcom.github.io/pst/#spec=' +
      btoa(Array.from(u, (c) => String.fromCharCode(c)).join(''))
        .replace(/\+/g, '-')
        .replace(/\//g, '_')
        .replace(/=+$/, '')
    );
  };

  /* команды языка */
  const val = (a, ks) => {
    const o = {};
    for (const [k, names, str] of ks) {
      const v = str ? a.ks(names) : a.kn(names);
      if (v !== undefined) o[k] = v;
    }
    return o;
  };
  cmd(
    'PANEL ЩИТ',
    'PANEL "ЩР-1" [ph=3] [len=м] [ks=1] [ik1=А] [ik3=кА] [from=".."] [lim=кВт] [u=220] [kg=1] [lay=air|earth] [mark=".."] [fmark=".."]',
    'новый щит для расчёта: len длина питающего кабеля, ks коэффициент спроса, ik1 однофазный ток КЗ в начале этого кабеля, ik3 наибольший ток КЗ на вводе, kg множитель за прокладку пучком, lay прокладка питающего кабеля, mark марка кабелей линий, fmark питающего',
    function (a) {
      this.s.panel = {
        name: a.str('имя щита'),
        ...val(a, [
          ['ph', ['ph', 'фаз']],
          ['len', ['len', 'длина']],
          ['ks', ['ks', 'кс']],
          ['ik1', 'ik1'],
          ['ik3', 'ik3'],
          ['lim', 'lim'],
          ['u', 'u'],
          ['kg', 'kg'],
          ['lay', 'lay', 1],
          ['mark', 'mark', 1],
          ['fmark', 'fmark', 1],
          ['from', ['from', 'от'], 1],
        ]),
        loads: [],
      };
      return [];
    },
    'Электрика',
  );
  cmd(
    'LOAD НАГРУЗКА',
    'LOAD "название" p=кВт len=м [type=свет|розетки|нагрев|кондиционер|двигатель|прочее] [ph=1] [cos=] [eta=] [kp=7] [rcd=0|1] [phase=A|B|C] [s=сечение]',
    'линия щита; автомат, кабель, потери и ток КЗ программа считает сама',
    function (a) {
      const pn = this.s.panel;
      if (!pn) a.need('сначала PANEL');
      const one = {
        name: a.str('название'),
        ...val(a, [
          ['p', ['p', 'квт']],
          ['len', ['len', 'длина']],
          ['type', ['type', 'тип'], 1],
          ['ph', ['ph', 'фаз']],
          ['cos', 'cos'],
          ['eta', 'eta'],
          ['kp', 'kp'],
          ['rcd', ['rcd', 'узо']],
          ['phase', ['phase', 'фаза'], 1],
          ['s', 's'],
        ]),
      };
      this.s.panel = { ...pn, loads: [...pn.loads, one] };
      return [];
    },
    'Электрика',
  );
  cmd(
    'PANELDRAW ЩИТСХЕМА',
    'PANELDRAW [what=scheme|spec|calc] [code=] [object=] [building=] [stage=] [author=] [sheet=] [sheets=]',
    'посчитать щит и начертить: scheme лист со схемой и таблицей, spec лист со спецификацией, calc только числа в ответ. Команда сама ставит лист, на листе должно быть пусто',
    function (a, ctx) {
      if (!this.s.panel) a.need('сначала PANEL и LOAD');
      const what = (a.ks('what', 'scheme') || '').toLowerCase(),
        o = val(
          a,
          ['code', 'object', 'building', 'stage', 'author', 'sheet', 'sheets'].map((k) => [k, k, 1]),
        );
      if (!['scheme', 'spec', 'calc'].includes(what)) a.need('what= это scheme, spec или calc');
      const R = calc(this.s.panel);
      ctx.log.push(...table(R).split('\n'));
      if (what === 'calc') return [];
      if (this.s.ents.some((e) => e.layer !== 'Рамка' && !(e.t === 'ins')))
        a.need('на листе уже что-то есть, начни новый чертёж');
      return AC.sub(ctx, (what === 'spec' ? specSheet : scheme)(R, o));
    },
    'Электрика',
  );
  AC.elec = { calc, scheme, specSheet, table, csv, pst, TYPES, SEC, IZ, INS, BOXES, TRIP };
  return AC;
});
