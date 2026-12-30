/* AutoCraft: команды черчения, правки, проверки */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./core.js'));
  else factory(root.AutoCraft);
})(typeof self !== 'undefined' ? self : this, function (AC) {
  'use strict';
  const {
    G,
    cmd,
    fail,
    CL,
    D2R,
    TAU,
    EPS,
    fnum,
    pathOf,
    segsToEnt,
    keep,
    xform,
    loopPts,
    loopSegs,
    dimGeom,
    lineBox,
    wrapText,
    textW,
  } = AC;
  const {
    add,
    sub,
    mul,
    dot,
    crs,
    dist,
    mid,
    ang,
    pol,
    norm,
    near,
    rd,
    rp,
    unit,
    L,
    A,
    sPt,
    sLen,
    sRev,
    sSub,
    sPar,
    sNear,
    inter,
    segBulge,
    arc3,
    flat,
    inPoly,
    area,
    boxOf,
    boxHit,
    mMul,
    mT,
    mS,
    mR,
    mMir,
    about,
  } = G;
  const one = (a, d) => {
    const s = a.sel();
    if (s.length !== 1) a.need('нужен ровно один объект');
    return d.byId(s[0]);
  };

  /* ───────── Черчение ───────── */
  cmd(
    'LINE L ОТРЕЗОК О',
    'LINE x,y x,y ... [C]',
    'отрезки по точкам, C замыкает',
    function (a) {
      const p = a.pts(),
        c = a.word(...CL);
      if (p.length < 2) a.need('нужно минимум две точки');
      if (c) p.push(p[0]);
      const o = a.props();
      return p
        .slice(1)
        .map((q, i) =>
          near(p[i], q, 1e-9)
            ? a.need(`отрезок нулевой длины в точке ${q}`)
            : this.add({ ...o, t: 'line', a: p[i], b: q }),
        );
    },
    'Черчение',
  );
  cmd(
    'PLINE PL ПЛИНИЯ ПЛ POLYLINE',
    'PLINE x,y [b=кривизна] x,y ... [C] [w=толщина]',
    'полилиния, b=1 даёт полукруг против часовой',
    function (a) {
      const p = [];
      let c = false,
        b = 0;
      while (a.more) {
        const m = /^b=(.+)$/i.exec(a.peek);
        if (m) {
          b = AC.evalExpr(m[1], a.sc);
          a.i++;
          if (!p.length) a.need('b= ставится после точки');
          p[p.length - 1] = [...p[p.length - 1].slice(0, 2), b];
          continue;
        }
        if (a.word(...CL)) {
          c = true;
          break;
        }
        p.push(a.pt());
      }
      if (p.length < 2) a.need('нужно минимум две точки');
      if (p.length > 2 && near(p[0], p[p.length - 1])) {
        p.pop();
        c = true;
      }
      const e = { ...a.props(), t: 'pline', p, closed: c },
        w = a.kn('w');
      if (w) e.w = w;
      return [this.add(e)];
    },
    'Черчение',
  );
  cmd(
    'RECT REC RECTANGLE ПРЯМОУГ ПРЯМОУГОЛЬНИК ПР',
    'RECT x,y x,y [r=скругление] [ch=фаска]',
    'прямоугольник по двум углам, удобно RECT 0,0 @100,50',
    function (a) {
      const p = a.pt(),
        q = a.pt(),
        x0 = Math.min(p[0], q[0]),
        y0 = Math.min(p[1], q[1]),
        x1 = Math.max(p[0], q[0]),
        y1 = Math.max(p[1], q[1]),
        r = a.len('r', 0),
        c = a.len('ch', 0),
        k = r || c;
      if (x1 - x0 < 1e-9 || y1 - y0 < 1e-9) a.need('у прямоугольника нулевая сторона');
      if (k * 2 > Math.min(x1 - x0, y1 - y0) + 1e-9) a.need('скругление больше половины стороны');
      const b = r ? Math.tan(Math.PI / 8) : 0,
        P = (x, y, z) => (z ? [rd(x), rd(y), z] : rp([x, y])),
        v = k
          ? [
              P(x0 + k, y0),
              P(x1 - k, y0, b),
              P(x1, y0 + k),
              P(x1, y1 - k, b),
              P(x1 - k, y1),
              P(x0 + k, y1, b),
              P(x0, y1 - k),
              P(x0, y0 + k, b),
            ]
          : [P(x0, y0), P(x1, y0), P(x1, y1), P(x0, y1)];
      const w = a.kn('w');
      return [this.add({ ...a.props(), t: 'pline', p: v, closed: true, ...(w ? { w } : {}) })];
    },
    'Черчение',
  );
  cmd(
    'CIRCLE CI КРУГ К',
    'CIRCLE x,y радиус | CIRCLE x,y d=диаметр | CIRCLE x,y точка_на_круге',
    'круг',
    function (a) {
      const c = a.pt('центр');
      let r = a.has('d') ? a.len('d') / 2 : a.has('r') ? a.len('r') : a.isPt() ? dist(c, a.pt()) : a.lnum('радиус');
      if (!(r > 1e-9)) a.need('радиус должен быть больше нуля');
      return [this.add({ ...a.props(), t: 'circle', c, r: rd(r) })];
    },
    'Черчение',
  );
  cmd(
    'ARC A ДУГА Д',
    'ARC p1 p2 p3 | ARC c=x,y r=R a0=град a1=град',
    'дуга по трём точкам или от угла a0 до a1 против часовой',
    function (a) {
      if (a.has('c')) {
        const r = a.len('r');
        if (!(r > 0)) a.need('нужен r=');
        return [
          this.add({
            ...a.props(),
            t: 'arc',
            c: a.kp('c'),
            r,
            a0: rd(norm(a.kn('a0', 0) * D2R) / D2R),
            a1: rd(norm(a.kn('a1', 180) * D2R) / D2R),
          }),
        ];
      }
      const s = arc3(a.pt(), a.pt(), a.pt());
      if (!s) a.need('три точки лежат на одной прямой');
      return [this.add(segsToEnt([s], { t: 'arc', ...this_layer(this), ...a.props() }))];
    },
    'Черчение',
  );
  const this_layer = (d) => ({ layer: d.s.cur });
  cmd(
    'ELLIPSE EL ЭЛЛИПС',
    'ELLIPSE x,y rx ry [rot=град]',
    'эллипс',
    function (a) {
      const c = a.pt('центр'),
        rx = a.lnum('rx'),
        ry = a.lnum('ry');
      if (!(rx > 0 && ry > 0)) a.need('полуоси больше нуля');
      return [this.add({ ...a.props(), t: 'ellipse', c, rx, ry, rot: a.kn('rot', 0) })];
    },
    'Черчение',
  );
  cmd(
    'POLYGON POL МНОГОУГОЛЬНИК МНОГОУГ',
    'POLYGON x,y сторон радиус [rot=град] [out=1]',
    'правильный многоугольник, out=1 описанный вокруг круга',
    function (a) {
      const c = a.pt('центр'),
        n = Math.round(a.num('число сторон'));
      let r = a.isPt() ? dist(c, a.pt()) : a.lnum('радиус');
      if (n < 3 || n > 1024) a.need('сторон от 3 до 1024');
      if (a.kn('out', 0)) r /= Math.cos(Math.PI / n);
      const z = a.kn('rot', 90 - (n % 2 ? 0 : 180 / n)) * D2R;
      return [
        this.add({
          ...a.props(),
          t: 'pline',
          closed: true,
          p: Array.from({ length: n }, (_, i) => rp(pol(c, r, z + (i * TAU) / n))),
        }),
      ];
    },
    'Черчение',
  );
  function smooth(p, c) {
    // плавная кривая через точки (Кэтмелл-Ром)
    const n = p.length,
      g = (i) => (c ? p[(i + n) % n] : p[Math.max(0, Math.min(n - 1, i))]),
      o = [];
    for (let i = 0; i < (c ? n : n - 1); i++) {
      const [q, r, s, t] = [g(i - 1), g(i), g(i + 1), g(i + 2)];
      for (let k = 0; k < 12; k++) {
        const u = k / 12,
          u2 = u * u,
          u3 = u2 * u;
        o.push(
          rp(
            [0, 1].map(
              (d) =>
                0.5 *
                (2 * r[d] +
                  (s[d] - q[d]) * u +
                  (2 * q[d] - 5 * r[d] + 4 * s[d] - t[d]) * u2 +
                  (3 * r[d] - q[d] - 3 * s[d] + t[d]) * u3),
            ),
          ),
        );
      }
    }
    if (!c) o.push(rp(p[n - 1]));
    return o;
  }
  AC.smooth = smooth;
  cmd(
    'SPLINE SPL СПЛАЙН',
    'SPLINE p p p ... [C]',
    'плавная кривая через точки (хранится как полилиния)',
    function (a) {
      const p = a.pts(),
        c = a.word(...CL);
      if (p.length < 3) a.need('нужно минимум три точки');
      return [this.add({ ...a.props(), t: 'pline', p: smooth(p, c), closed: c })];
    },
    'Черчение',
  );
  cmd(
    'POINT PO ТОЧКА',
    'POINT x,y',
    'точка',
    function (a) {
      return a.pts().map((p) => this.add({ ...a.props(), t: 'point', p }));
    },
    'Черчение',
  );
  const ALS = { L: 'bl', C: 'bc', R: 'br', LEFT: 'bl', CENTER: 'bc', RIGHT: 'br', M: 'mc', MIDDLE: 'mc' };
  const align = (a, d = 'bl') => {
    const s = a.ks('al');
    if (s === undefined) return d;
    const v = ALS[s.toUpperCase()] || s.toLowerCase();
    if (!/^[bmt][lcr]$/.test(v)) a.need('al= это две буквы: b/m/t (низ, середина, верх) и l/c/r (лево, центр, право)');
    return v;
  };
  cmd(
    'TEXT T DT MTEXT ТЕКСТ ТЕ',
    'TEXT x,y "текст" [h=3.5] [al=bl] [rot=0] [w=ширина] [fit=ширина]',
    'текст; \\n новая строка, w переносит по словам, fit ужимает буквы, {выражение} подставляет число',
    function (a) {
      const p = a.pt();
      let s = a.str(),
        h = a.kn('h', this.s.set.h);
      if (!(h > 0)) a.need('h больше нуля');
      if (!s.trim()) a.need('пустой текст');
      const w = a.kn('w'),
        f = a.kn('fit');
      if (w) s = wrapText(s, w, h).join('\n');
      const o = a.props();
      if (!o.layer) o.layer = AC.STDL.includes(this.s.cur) ? 'Текст' : this.s.cur;
      return [
        this.add({
          ...o,
          t: 'text',
          p,
          s,
          h,
          al: align(a),
          rot: a.kn('rot', 0),
          ...(f ? AC.fitText(s, { h, fit: f }) : {}),
        }),
      ];
    },
    'Черчение',
  );

  /* Разбить отрезки по пересечениям и собрать узлы */
  function arrange(sg) {
    const items = sg.map((s) => ({ s, b: boxOf(s), c: [0, 1] })).sort((x, y) => x.b[0] - y.b[0]);
    for (let i = 0; i < items.length; i++)
      for (let j = i + 1; j < items.length && items[j].b[0] <= items[i].b[2] + 1e-6; j++) {
        const x = items[i],
          y = items[j];
        if (!boxHit(x.b, y.b, 1e-6)) continue;
        const l1 = L(...x.s),
          l2 = L(...y.s);
        for (const q of inter(l1, l2)) {
          x.c.push(q.t1);
          y.c.push(q.t2);
        }
        for (const q of y.s) {
          const n = sNear(l1, q);
          if (n.d < 1e-4) x.c.push(n.t);
        }
        for (const q of x.s) {
          const n = sNear(l2, q);
          if (n.d < 1e-4) y.c.push(n.t);
        }
      }
    const key = (q) => Math.round(q[0] * 2e3) + ':' + Math.round(q[1] * 2e3),
      N = new Map(),
      nd = (q) => {
        const k = key(q);
        if (!N.has(k)) N.set(k, { p: q, o: new Map(), k });
        return N.get(k);
      };
    for (const x of items) {
      const t = [...x.c].filter((v) => v >= -1e-9 && v <= 1 + 1e-9).sort((m, n) => m - n),
        l = L(...x.s);
      for (let i = 1; i < t.length; i++) {
        const u = nd(sPt(l, t[i - 1])),
          v = nd(sPt(l, t[i]));
        if (u !== v) {
          u.o.set(v.k, v);
          v.o.set(u.k, u);
        }
      }
    }
    return N;
  }
  /* Поиск замкнутого контура вокруг точки */
  /* room: ищем помещение. Дверь, окно и ворота считаем ровной стеной, остальные блоки и провода не мешают */
  function trace(d, p, room) {
    let sg = [];
    const across = (e) => {
      const j =
        /^(ДВЕРЬ|ОКНО|ВОРОТА)/.test(e.b) &&
        d.s.blocks[e.b].ents.find((q) => q.t === 'line' && near([q.a[0], 0], [q.b[0], 0], 1e-7));
      if (!j) return;
      const c = Math.cos((e.rot || 0) * D2R),
        s = Math.sin((e.rot || 0) * D2R),
        P = (x, y) => {
          x *= e.sx ?? 1;
          y *= e.sy ?? 1;
          return [e.p[0] + x * c - y * s, e.p[1] + x * s + y * c];
        },
        x = j.a[0];
      for (const y of [j.a[1], j.b[1]]) sg.push([P(-x, y), P(x, y)]);
      sg.push([P(x, j.a[1]), P(x, j.b[1])], [P(-x, j.a[1]), P(-x, j.b[1])]);
    };
    for (const e of d.ents) {
      if (['dim', 'leader', 'hatch', 'text'].includes(e.t) || !d.style(e).on) continue;
      if (room === 1 && /^Провода/.test(e.layer)) continue;
      if (room === 1 && e.t === 'insert') {
        across(e);
        continue;
      }
      const f = (q) => {
        for (const s of d.segs(q)) {
          const v = flat([s], 0.02);
          for (let i = 1; i < v.length; i++) if (!near(v[i - 1], v[i], 1e-7)) sg.push([v[i - 1], v[i]]);
        }
      };
      f(e);
    }
    if (sg.length > 30000) fail('Слишком много линий для поиска контура, выбери объекты: HATCH #номер');
    const N = arrange(sg);
    let ch = true;
    while (ch) {
      ch = false;
      for (const [k, n] of N)
        if (n.o.size < 2) {
          for (const m of n.o.values()) m.o.delete(k);
          N.delete(k);
          ch = true;
        }
    }
    const next = new Map();
    for (const n of N.values()) {
      const o = [...n.o.values()].map((m) => ({ m, a: ang(sub(m.p, n.p)) })).sort((x, y) => x.a - y.a);
      o.forEach((x, i) => next.set(x.m.k + '>' + n.k, o[(i - 1 + o.length) % o.length].m));
    }
    const seen = new Set(),
      faces = [];
    for (const n of N.values())
      for (const m of n.o.values()) {
        if (seen.has(n.k + '>' + m.k)) continue;
        const lp = [];
        let u = n,
          v = m,
          g = 0;
        while (!seen.has(u.k + '>' + v.k) && g++ < 1e5) {
          seen.add(u.k + '>' + v.k);
          lp.push(u.p);
          const w = next.get(u.k + '>' + v.k);
          u = v;
          v = w;
        }
        faces.push({ lp, a: area(lp) });
      }
    const out = faces.filter((f) => f.a > 1e-6 && inPoly(p, f.lp)).sort((x, y) => x.a - y.a)[0];
    if (!out) return null;
    let hs = faces.filter(
      (f) =>
        f.a < -1e-6 && -f.a < out.a - 1e-6 && f.lp.every((q) => inPoly(q, out.lp) || out.lp.some((z) => near(z, q))),
    );
    hs = hs.filter((h) => !hs.some((o) => o !== h && -o.a > -h.a && inPoly(h.lp[0], o.lp)));
    const tb = [];
    // дырки под надписи нужны штриховке, на площадь они не влияют
    for (const e of room ? [] : d.ents)
      for (const t of d.texts(e)) {
        const b = lineBox({ ...t, p: add(t.p, G.mVec(mR(t.rot), [-0.8, -0.8])), w: t.w + 1.6, h: t.h + 1.6 });
        if (b.every((q) => inPoly(q, out.lp)) && !hs.some((h) => inPoly(b[0], h.lp))) tb.push(b);
      }
    const cln = (l) =>
      l
        .filter((q, i) => {
          const a = l[(i - 1 + l.length) % l.length],
            b = l[(i + 1) % l.length];
          return Math.abs(crs(sub(q, a), sub(b, q))) > 1e-7;
        })
        .map(rp);
    return [cln(out.lp), ...hs.map((h) => cln(h.lp)), ...tb.map((b) => b.map(rp))];
  }
  AC.trace = trace;
  AC.loopArea = (l) => Math.abs(area(l[0])) - l.slice(1).reduce((s, x) => s + Math.abs(area(x)), 0);
  const loopOf = (e) => {
    const p = pathOf(e);
    if (!p || (!p.closed && !(p.segs.length > 1 && near(sPt(p.segs[0], 0), sPt(p.segs[p.segs.length - 1], 1)))))
      return null;
    if (e.t === 'circle')
      return [
        [rd(e.c[0] + e.r), e.c[1], 1],
        [rd(e.c[0] - e.r), e.c[1], 1],
      ];
    return p.segs.map((s) => (segBulge(s) ? [...rp(sPt(s, 0)), rd(segBulge(s))] : rp(sPt(s, 0))));
  };
  cmd(
    'HATCH H ШТРИХ ШТ ЗАЛИВКА',
    'HATCH AT x,y ... | HATCH объекты [pat=ANSI31|ANSI37|LINE|NET|SOLID] [sp=шаг] [ang=доп. угол]',
    'штриховка: по точке внутри контура или по замкнутым объектам (внутренние станут дырками)',
    function (a) {
      const pat = (a.ks('pat', 'ANSI31') || '').toUpperCase();
      if (!AC.PAT[pat]) a.need(`нет узора «${pat}»`);
      const sp = a.kn('sp', 3);
      if (!(sp >= 0.2)) a.need('sp не меньше 0.2');
      const b = { ...a.props(), t: 'hatch', pat, sp, ang: a.kn('ang', 0) };
      if (!b.layer) b.layer = 'Штриховка';
      const out = [];
      if (a.word('AT', 'В')) {
        const ps = a.pts();
        if (!ps.length) a.need('нужна точка внутри контура');
        for (const p of ps) {
          const l = trace(this, p);
          if (!l) fail(`Вокруг точки ${AC.big(this, p)} нет замкнутого контура`);
          out.push(this.add({ ...b, loops: l }));
        }
      } else {
        const es = a
            .sel()
            .map((i) => this.byId(i))
            .filter((e) => e.t !== 'hatch'),
          ls = es.map((e) => loopOf(e) || a.need(`объект #${e.id} не замкнут`));
        if (!ls.length) a.need('нужен замкнутый контур');
        const w = pat === 'SOLID' && es.every((e) => e.layer === 'Стены' && e.t === 'pline');
        if (w) b.layer = 'Стены';
        out.push(this.add({ ...b, loops: w ? wallFill(ls) : ls, ...(w ? { wf_: 1 } : {}) }));
      }
      const S = new Set(out),
        H = this.s.ents.filter((e) => S.has(e.id));
      this.s.ents = [...H, ...this.s.ents.filter((e) => !S.has(e.id))];
      return out;
    },
    'Черчение',
  );
  cmd(
    'LEADER LE ВЫНОСКА ВЫН',
    'LEADER остриё x,y ... "текст" [h=] [dot=1]',
    'выноска со стрелкой или точкой',
    function (a) {
      const p = a.pts();
      if (p.length < 2) a.need('нужно минимум две точки');
      const s = a.more ? a.str() : '';
      const o = a.props();
      if (!o.layer) o.layer = 'Размеры';
      return [
        this.add({ ...o, t: 'leader', p, s, h: a.kn('h', this.s.set.dh), ...(a.kn('dot', 0) ? { dot: 1 } : {}) }),
      ];
    },
    'Размеры',
  );
  cmd(
    'TABLE ТАБЛИЦА ТАБ',
    'TABLE x,y data=[["a","b"],["c","d"]] cols=[20,30] [rowh=8] [h=2.5] [al="lcr"] [head=1]',
    'таблица от левого верхнего угла вниз; текст сам переносится и ужимается',
    function (a) {
      const p = a.pt('верхний левый угол'),
        D = a.ev('data'),
        C = a.ev('cols'),
        h = a.kn('h', 2.5),
        rh = a.ev('rowh', 8),
        al = a.ks('al', ''),
        head = a.kn('head', 1);
      if (!Array.isArray(D) || !D.length || !Array.isArray(D[0])) a.need('data= это список строк');
      if (!Array.isArray(C)) a.need('cols= это список ширин');
      const out = [],
        hh = (i) => (Array.isArray(rh) ? rh[Math.min(i, rh.length - 1)] : rh),
        W = C.reduce((x, y) => x + y, 0);
      let y = p[1];
      const yy = [y],
        o = a.props(),
        ly = o.layer || 'Таблица';
      D.forEach((r, i) => {
        if (r.length !== C.length) a.need(`в строке ${i + 1} ячеек ${r.length}, а колонок ${C.length}`);
        let x = p[0];
        r.forEach((c, j) => {
          const s = typeof c === 'number' ? fnum(c) : String(c);
          if (s) {
            const k = i < head ? 'c' : { l: 'l', c: 'c', r: 'r' }[al[j]] || 'c',
              w = C[j] - 2;
            let f = s,
              H = hh(i),
              t;
            const ls = wrapText(s, w, h),
              mx = Math.max(1, Math.floor((H - 1 + h * 0.6) / (h * 1.6)));
            if (ls.length <= mx) f = ls.join('\n');
            const wd = Math.max(...f.split('\n').map((z) => textW(z, h)));
            t = {
              t: 'text',
              layer: 'Текст',
              s: f,
              h,
              al: 'm' + k,
              p: rp([k === 'l' ? x + 1 : k === 'r' ? x + C[j] - 1 : x + C[j] / 2, y - H / 2]),
            };
            if (wd > w) {
              const q = w / wd;
              t.wf = rd(Math.max(0.6, q));
              if (q < 0.6) t.h = rd((h * q) / 0.6);
            }
            out.push(this.add(t));
          }
          x += C[j];
        });
        y = rd(y - hh(i));
        yy.push(y);
      });
      yy.forEach((v, i) =>
        out.push(
          this.add({
            ...o,
            t: 'line',
            layer: ly,
            a: rp([p[0], v]),
            b: rp([p[0] + W, v]),
            ...(i === 0 || i === head || i === yy.length - 1 ? { lw: 0.5 } : {}),
          }),
        ),
      );
      let x = p[0];
      [0, ...C].forEach((c, i) => {
        x = rd(x + c);
        out.push(
          this.add({
            ...o,
            t: 'line',
            layer: ly,
            a: [x, p[1]],
            b: [x, y],
            ...(i === 0 || i === C.length ? { lw: 0.5 } : {}),
          }),
        );
      });
      return out;
    },
    'Черчение',
  );

  /* ───────── Размеры ───────── */
  const dopt = (d, a) => {
    const o = a.props();
    if (!o.layer) o.layer = 'Размеры';
    const e = { ...o, t: 'dim', h: a.kn('h', d.s.set.dh) },
      x = a.ks('txt'),
      lf = a.kn('lf', d.s.set.lf),
      tp = a.kp('tp');
    if (x !== undefined) e.txt = x;
    if (lf !== 1) e.lf = lf;
    if (tp) e.tp = tp;
    if (a.kn(['tick', 'засечки'], d.s.set.tick || 0)) e.tick = 1;
    return e;
  };
  cmd(
    'DIM DLI РАЗМЕР РЗ',
    'DIM p1 p2 место [H|V] [txt="<> мм"] [lf=множитель]',
    'горизонтальный или вертикальный размер; место это где пройдёт размерная линия',
    function (a) {
      const p = a.pt(),
        q = a.pt();
      let H = a.word('H', 'Г'),
        V = !H && a.word('V', 'В');
      const m = a.pt('место размерной линии');
      H = H || (!V && a.word('H', 'Г'));
      V = V || (!H && a.word('V', 'В'));
      if (near(p, q)) a.need('точки совпадают');
      if (!H && !V) {
        const x0 = Math.min(p[0], q[0]),
          x1 = Math.max(p[0], q[0]),
          y0 = Math.min(p[1], q[1]),
          y1 = Math.max(p[1], q[1]),
          ox = Math.max(x0 - m[0], m[0] - x1),
          oy = Math.max(y0 - m[1], m[1] - y1);
        H = oy >= ox;
        if (x1 - x0 < 1e-6) H = false;
        if (y1 - y0 < 1e-6) H = true;
      }
      if ((H && Math.abs(p[0] - q[0]) < 1e-6) || (!H && Math.abs(p[1] - q[1]) < 1e-6))
        a.need('размер получается нулевой, проверь H/V');
      return [this.add({ ...dopt(this, a), k: 'lin', a: p, b: q, p: m, ang: H ? 0 : 90 })];
    },
    'Размеры',
  );
  cmd(
    'DIMALI DAL РАЗМЕРПАР РЗП',
    'DIMALI p1 p2 место',
    'размер вдоль наклонной линии',
    function (a) {
      const p = a.pt(),
        q = a.pt();
      if (near(p, q)) a.need('точки совпадают');
      return [this.add({ ...dopt(this, a), k: 'ali', a: p, b: q, p: a.pt('место размерной линии') })];
    },
    'Размеры',
  );
  const ring = (a, d) => {
    if (a.isSel()) {
      const e = one(a, d);
      if (e.t === 'circle') return { c: e.c, r: e.r };
      if (e.t === 'arc') return { c: e.c, r: e.r, seg: pathOf(e).segs[0] };
      a.need('нужен круг или дуга');
    }
    if (a.word('AT')) {
      const q = a.pt(),
        b = d.pick(q, Infinity, (e) => ['circle', 'arc', 'pline', 'insert'].includes(e.t)),
        s = b && d.segs(b.e)[b.i];
      if (!s || s.k !== 'a') a.need('рядом нет круга или дуги');
      return { c: rp(s.c), r: rd(s.r), seg: s };
    }
    const c = a.pt('центр');
    return { c, r: a.lnum('радиус') };
  };
  cmd(
    'DIMRAD DRA РАДИУС РЗР',
    'DIMRAD #круг место | DIMRAD x,y R место',
    'радиус',
    function (a) {
      const { seg, ...g } = ring(a, this),
        p = a.pt('место'),
        on = (q) => {
          const t = sPar(seg, q);
          return t >= -1e-9 && t <= 1 + 1e-9;
        };
      if (seg && Math.abs(seg.w) < TAU - 1e-6 && !on(p) && on(sub(mul(g.c, 2), p))) g.inv = 1;
      return [this.add({ ...dopt(this, a), k: 'rad', ...g, p })];
    },
    'Размеры',
  );
  cmd(
    'DIMDIA DDI ДИАМЕТР РЗД',
    'DIMDIA #круг место | DIMDIA x,y R место',
    'диаметр',
    function (a) {
      const { seg, ...g } = ring(a, this);
      return [this.add({ ...dopt(this, a), k: 'dia', ...g, p: a.pt('место') })];
    },
    'Размеры',
  );
  cmd(
    'DIMANG DAN УГОЛ РЗУ',
    'DIMANG вершина p1 p2 место | DIMANG #отрезок #отрезок место',
    'угол',
    function (a) {
      let c, p, q, m;
      if (a.isSel()) {
        const s = a.sel().map((i) => this.byId(i));
        if (s.length !== 2 || s.some((e) => e.t !== 'line')) a.need('нужны два отрезка');
        m = a.pt('место');
        const x = inter(L(s[0].a, s[0].b), L(s[1].a, s[1].b), 1, 1)[0];
        if (!x) a.need('отрезки параллельны');
        c = rp(x.p);
        const far = (e) => (dist(e.a, c) > dist(e.b, c) ? e.a : e.b);
        p = far(s[0]);
        q = far(s[1]);
      } else {
        c = a.pt('вершина');
        p = a.pt();
        q = a.pt();
        m = a.pt('место');
      }
      if (norm(ang(sub(q, c)) - ang(sub(p, c))) > Math.PI) [p, q] = [q, p];
      return [this.add({ ...dopt(this, a), k: 'ang', c, a: p, b: q, p: m })];
    },
    'Размеры',
  );

  /* ───────── Правка ───────── */
  const tr = (d, ids, m, copy) =>
    ids.map((i) => {
      const e = xform(d.byId(i), m);
      if (copy) return d.add(e);
      d.swap(i, e);
      return i;
    });
  function shift(a, ctx) {
    const t = a.t.length - a.i;
    if (t === 1) {
      const k = ctx.last;
      ctx.last = [0, 0];
      const p = a.pt('сдвиг');
      ctx.last = k;
      return p;
    }
    const p = a.pt('откуда');
    return sub(a.pt('куда'), p);
  }
  cmd(
    'MOVE M ПЕРЕНЕСТИ ПЕ',
    'MOVE объекты откуда куда | MOVE объекты @dx,dy',
    'перенос',
    function (a, c) {
      const s = a.sel(),
        v = shift(a, c);
      return tr(this, s, mT(...v));
    },
    'Правка',
  );
  cmd(
    'COPY CO CP КОПИЯ КОПИРОВАТЬ КП',
    'COPY объекты откуда куда [куда ...] | COPY объекты @dx,dy',
    'копия',
    function (a, c) {
      const s = a.sel();
      if (a.t.length - a.i === 1) return tr(this, s, mT(...shift(a, c)), 1);
      const p = a.pt('откуда'),
        q = a.pts();
      if (!q.length) a.need('не хватает: куда');
      return q.flatMap((z) => tr(this, s, mT(...sub(z, p)), 1));
    },
    'Правка',
  );
  cmd(
    'ROTATE RO ПОВЕРНУТЬ ПОВОРОТ ПОВ',
    'ROTATE объекты центр угол [copy=1]',
    'поворот против часовой',
    function (a) {
      const s = a.sel(),
        c = a.pt('центр');
      const w = a.isPt() ? ang(sub(a.pt(), c)) / D2R : a.num('угол');
      return tr(this, s, about(c, mR(w)), a.kn('copy', 0));
    },
    'Правка',
  );
  cmd(
    'SCALE SC МАСШТАБ МАСШ',
    'SCALE объекты центр множитель [copy=1]',
    'масштаб',
    function (a) {
      const s = a.sel(),
        c = a.pt('центр'),
        k = a.num('множитель');
      if (!(k > 0)) a.need('множитель больше нуля');
      return tr(this, s, about(c, mS(k, k)), a.kn('copy', 0));
    },
    'Правка',
  );
  cmd(
    'MIRROR MI ЗЕРКАЛО ЗЕ',
    'MIRROR объекты p1 p2 [del=1]',
    'зеркало относительно линии, del=1 убирает исходник',
    function (a) {
      const s = a.sel(),
        p = a.pt(),
        q = a.pt();
      if (near(p, q)) a.need('точки оси совпадают');
      return tr(this, s, mMir(p, q), !a.kn('del', 0));
    },
    'Правка',
  );
  cmd(
    'ERASE E DEL СТЕРЕТЬ УДАЛИТЬ С',
    'ERASE объекты',
    'удалить',
    function (a) {
      this.del(a.sel());
      return [];
    },
    'Правка',
  );
  cmd(
    'ARRAY AR МАССИВ',
    'ARRAY объекты колонок рядов dx dy',
    'прямоугольный массив',
    function (a) {
      const s = a.sel(),
        n = Math.round(a.num('колонок')),
        m = Math.round(a.num('рядов')),
        dx = a.lnum('dx'),
        dy = a.lnum('dy', 0);
      if (n < 1 || m < 1 || n * m > 10000) a.need('неверное число копий');
      const o = [...s];
      for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) if (i || j) o.push(...tr(this, s, mT(i * dx, j * dy), 1));
      return o;
    },
    'Правка',
  );
  cmd(
    'POLAR ARRAYP КРУГМАССИВ КМАССИВ',
    'POLAR объекты сколько центр [ang=360] [rot=1]',
    'круговой массив',
    function (a) {
      const s = a.sel(),
        n = Math.round(a.num('сколько')),
        c = a.pt('центр'),
        w = a.kn('ang', 360),
        r = a.kn('rot', 1);
      if (n < 2 || n > 10000) a.need('копий от 2');
      const st = Math.abs(w) >= 360 ? w / n : w / (n - 1),
        o = [...s];
      for (let i = 1; i < n; i++)
        for (const q of s) {
          let m = about(c, mR(st * i));
          if (!r) {
            const b = this.bbox(this.byId(q)),
              z = [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2];
            m = mT(...sub(G.mPt(m, z), z));
          }
          o.push(...tr(this, [q], m, 1));
        }
      return o;
    },
    'Правка',
  );
  function cat(segs, closed) {
    // соединить соседние отрезки после смещения
    const n = segs.length,
      o = segs.slice();
    for (let i = 0; i < (closed ? n : n - 1); i++) {
      const j = (i + 1) % n,
        s = o[i],
        t = o[j],
        e = sPt(s, 1);
      if (n === 1 || near(e, sPt(t, 0), 1e-7)) continue;
      const x = inter(s, t, 1, 1).sort((p, q) => dist(p.p, e) - dist(q.p, e))[0];
      if (!x) {
        continue;
      }
      o[i] = sSub(s, 0, x.t1);
      const u = sPar(o[j], x.p);
      o[j] = sSub(t, u, 1);
    }
    return o;
  }
  cmd(
    'OFFSET OF ПОДОБИЕ ПОД',
    'OFFSET расстояние объект сторона x,y',
    'параллельная копия на расстоянии, точка показывает сторону',
    function (a) {
      const d = a.lnum('расстояние'),
        s = a.sel(),
        p = a.pt('сторона');
      if (!(d > 0)) a.need('расстояние больше нуля');
      return s.map((i) => {
        const e = this.byId(i),
          P = pathOf(e);
        if (!P) a.need(`нельзя сместить: ${AC.TN[e.t]}`);
        let b = null;
        P.segs.forEach((g, k) => {
          const n = sNear(g, p);
          if (!b || n.d < b.d - 1e-9) b = { ...n, g };
        });
        const left = (g) => {
          if (g.k === 'l') return crs(sub(g.b, g.a), sub(p, g.a)) > 0;
          return dist(p, g.c) < g.r === g.w > 0;
        };
        let sd = left(b.g);
        if (P.closed && P.segs.length > 1) {
          const l = flat(P.segs);
          sd = inPoly(p, l) === area(l) > 0;
        }
        const k = sd ? 1 : -1,
          o = P.segs
            .map((g) => {
              if (g.k === 'l') {
                const u = unit(sub(g.b, g.a)),
                  n = [-u[1] * d * k, u[0] * d * k];
                return L(add(g.a, n), add(g.b, n));
              }
              const r = g.r - Math.sign(g.w) * k * d;
              return r > 1e-6 ? A(g.c, r, g.s, g.w) : null;
            })
            .filter(Boolean);
        if (!o.length) a.need('смещение больше радиуса');
        let c = cat(o, P.closed);
        c = c.filter((g, q) => g.k === 'a' || o.length < 3 || dot(sub(g.b, g.a), sub(o[q].b, o[q].a)) > 1e-9);
        if (!c.length || (P.closed && c.length < P.segs.length && c.length < 3 && o.length > 2))
          a.need('смещение слишком большое, контур исчезает');
        return this.add(segsToEnt(c, e, P.closed));
      });
    },
    'Правка',
  );
  const cuts = (d, e, segs, eds) => {
    const u = [];
    const E = eds ? eds.map((i) => d.byId(i)) : d.ents;
    segs.forEach((s, i) => {
      for (const o of E) {
        if (o.id === e.id || !d.style(o).on || ['text', 'hatch', 'dim', 'leader'].includes(o.t)) continue;
        for (const g of d.segs(o)) for (const x of inter(s, g)) u.push(i + Math.max(0, Math.min(1, x.t1)));
      }
      if (e.t === 'pline')
        segs.forEach((g, j) => {
          if (Math.abs(i - j) > 1 && !(e.closed && Math.abs(i - j) === segs.length - 1))
            for (const x of inter(s, g)) u.push(i + x.t1);
        });
    });
    return [...new Set(u.map((v) => Math.round(v * 1e7) / 1e7))].sort((x, y) => x - y);
  };
  const slice = (segs, u0, u1) => {
    const o = [];
    const n = segs.length;
    for (let i = Math.floor(u0 + 1e-9); i < u1 - 1e-9; i++) {
      const a = Math.max(0, u0 - i),
        b = Math.min(1, u1 - i);
      if (b - a > 1e-7) o.push(sSub(segs[((i % n) + n) % n], a, b));
    }
    return o;
  };
  const edges = (a) => {
    let e = null;
    if (a.isSel()) e = a.sel();
    a.word('AT', 'В');
    return e;
  };
  const TRIMMABLE = (e) => ['line', 'arc', 'circle', 'pline', 'ellipse'].includes(e.t);
  cmd(
    'TRIM TR ОБРЕЗАТЬ ОБ',
    'TRIM [кромки] AT x,y ...',
    'обрезка: точка указывает кусок, который убрать (до ближайших пересечений)',
    function (a) {
      const E = edges(a),
        ps = a.pts(),
        out = [];
      if (!ps.length) a.need('нужна точка на лишнем куске');
      for (const p of ps) {
        const b = this.pick(p, Infinity, TRIMMABLE);
        if (!b) fail('Нечего обрезать');
        const e = b.e,
          P = pathOf(e),
          n = P.segs.length,
          u = b.i + b.t,
          c = cuts(this, e, P.segs, E);
        let R;
        if (P.closed) {
          if (c.length < 2) fail(`Рядом с ${AC.big(this, p)} нет двух пересечений, резать не по чему`);
          let lo = c.filter((v) => v < u - 1e-6).pop(),
            hi = c.find((v) => v > u + 1e-6);
          if (lo === undefined) lo = c[c.length - 1] - n;
          if (hi === undefined) hi = c[0] + n;
          R = [slice(P.segs, hi, lo + n)];
        } else {
          const cc = c.filter((v) => v > 1e-6 && v < n - 1e-6),
            lo = cc.filter((v) => v < u - 1e-6).pop(),
            hi = cc.find((v) => v > u + 1e-6);
          if (lo === undefined && hi === undefined)
            fail(`Рядом с ${AC.big(this, p)} нет пересечений, резать не по чему`);
          R = [];
          if (lo !== undefined) R.push(slice(P.segs, 0, lo));
          if (hi !== undefined) R.push(slice(P.segs, hi, n));
        }
        R = R.filter((r) => r.length);
        R.forEach((r, i) => {
          const x = segsToEnt(r, e.t === 'ellipse' ? { ...e, t: 'pline' } : e, false);
          if (i === 0) {
            this.swap(e.id, x);
            out.push(e.id);
          } else out.push(this.add(x));
        });
      }
      return [...new Set(out)];
    },
    'Правка',
  );
  cmd(
    'EXTEND EX УДЛИНИТЬ УД',
    'EXTEND [границы] AT x,y ...',
    'удлинить ближайший к точке конец до следующей линии',
    function (a) {
      const E = edges(a),
        ps = a.pts(),
        out = [];
      if (!ps.length) a.need('нужна точка у конца линии');
      for (const p of ps) {
        const b = this.pick(p, Infinity, (e) => ['line', 'arc'].includes(e.t) || (e.t === 'pline' && !e.closed));
        if (!b) fail('Нечего удлинять');
        const e = b.e,
          S = pathOf(e).segs.slice(),
          n = S.length,
          tail = dist(p, sPt(S[n - 1], 1)) <= dist(p, sPt(S[0], 0)),
          s = tail ? S[n - 1] : sRev(S[0]);
        let best = Infinity;
        const full = s.k === 'a' ? TAU / Math.abs(s.w) : Infinity;
        for (const o of E ? E.map((i) => this.byId(i)) : this.ents) {
          if (o.id === e.id || !this.style(o).on || ['text', 'hatch', 'dim', 'leader'].includes(o.t)) continue;
          for (const g of this.segs(o))
            for (const x of inter(s, g, 1)) {
              let t = x.t1;
              if (s.k === 'a' && t < 0) t += full;
              if (t > 1 + 1e-6 && t < best) best = t;
            }
        }
        if (best === Infinity || best >= full) fail(`Некуда удлинять у точки ${p}`);
        const z = sSub(s, 0, best);
        if (tail) S[n - 1] = z;
        else S[0] = sRev(z);
        this.swap(e.id, segsToEnt(S, e, false));
        out.push(e.id);
      }
      return out;
    },
    'Правка',
  );
  function corner(d, a, mk) {
    // общая часть скругления и фаски
    let p, q, E, F;
    if (a.isSel()) {
      const s = a.sel();
      if (s.length === 1) return { all: d.byId(s[0]) };
      if (s.length !== 2) a.need('нужны два объекта');
      [E, F] = s.map((i) => d.byId(i));
      for (const e of [E, F])
        if (!['line', 'arc', 'circle', 'pline'].includes(e.t)) a.need(`объект #${e.id} (${AC.TN[e.t]}) не скругляется`);
      const x = inter(pathOf(E).segs[0], pathOf(F).segs[0], 1, 1)[0];
      const f = (e) => {
        const g = pathOf(e).segs,
          u = sPt(g[0], 0),
          v = sPt(g[g.length - 1], 1);
        return x && dist(u, x.p) > dist(v, x.p) ? sPt(g[g.length - 1], 0.001) : sPt(g[0], 0.999);
      };
      p = f(E);
      q = f(F);
      if (a.more) {
        p = a.pt();
        q = a.pt();
      }
    } else {
      a.word('AT', 'В');
      p = a.pt('точка на первой линии');
      q = a.pt('точка на второй линии');
      const ok = (e) => ['line', 'arc', 'circle', 'pline'].includes(e.t);
      const b = d.pick(p, Infinity, ok),
        c = d.pick(q, Infinity, ok);
      if (!b || !c) fail('Не нашёл линии');
      E = b.e;
      F = c.e;
    }
    const near1 = (e, z) => {
      let b = null;
      pathOf(e).segs.forEach((s, i) => {
        const n = sNear(s, z);
        if (!b || n.d < b.d) b = { ...n, i, s };
      });
      return b;
    };
    return { E, F, p, q, g: near1(E, p), h: near1(F, q) };
  }
  const tangent = (s, t, r, p, q) => {
    // центр скругления: пересечение смещённых линий
    const of = (g) =>
      g.k === 'l'
        ? [1, -1].map((k) => {
            const u = unit(sub(g.b, g.a)),
              n = [-u[1] * r * k, u[0] * r * k];
            return L(add(g.a, n), add(g.b, n));
          })
        : [g.r + r, g.r - r].filter((R) => R > 1e-6).map((R) => A(g.c, R, 0, TAU));
    const foot = (g, c) => (g.k === 'l' ? sPt(g, sPar(g, c)) : pol(g.c, g.r, ang(sub(c, g.c))));
    let b = null;
    for (const x of of(s))
      for (const y of of(t))
        for (const z of inter(x, y, 1, 1)) {
          const T = foot(s, z.p),
            U = foot(t, z.p),
            w = dist(T, p) + dist(U, q);
          if (!b || w < b.w - 1e-7) b = { c: z.p, T, U, w };
        }
    return b;
  };
  const cutTo = (s, T, z, o) => {
    // оставить ту сторону от угла, куда ткнули; угол это пересечение с другой линией
    const t = sPar(s, T);
    let u = sPar(s, z),
      x = t;
    if (s.k === 'a' && Math.abs(s.w) > TAU - 1e-6) return s;
    const X = o && inter(s, o, 1, 1).sort((a, b) => dist(a.p, T) - dist(b.p, T))[0];
    if (X && s.k === 'l') x = X.t1;
    if (Math.abs(u - x) * sLen(s) < 1e-6) u = Math.abs(x) > Math.abs(1 - x) ? 0 : 1;
    return u >= x ? sSub(s, t, 1) : sSub(s, 0, t);
  };
  const plSeg = (S, i, j, closed, mk) => {
    const n = S.length,
      a = S[i],
      b = S[j],
      v = mk(a, b);
    if (!v) return null;
    const o = S.slice();
    o[i] = v[0];
    o[j] = v[2];
    o.splice(i + 1, 0, v[1]);
    return o;
  };
  const filMk = (r) => (a, b) => {
    const V = sPt(a, 1),
      b1 = tangent(a, b, r, sPt(a, 0.5), sPt(b, 0.5));
    if (!b1) return null;
    const t = sPar(a, b1.T),
      u = sPar(b, b1.U);
    if (t < 1e-9 || t > 1 + 1e-9 || u < -1e-9 || u > 1 - 1e-9) return null;
    let w = norm(ang(sub(b1.U, b1.c)) - ang(sub(b1.T, b1.c)));
    if (w > Math.PI) w -= TAU;
    return [sSub(a, 0, t), A(b1.c, r, ang(sub(b1.T, b1.c)), w), sSub(b, u, 1)];
  };
  const chMk = (d1, d2) => (a, b) => {
    const la = sLen(a),
      lb = sLen(b);
    if (a.k !== 'l' || b.k !== 'l' || d1 >= la || d2 >= lb) return null;
    const p = sPt(a, 1 - d1 / la),
      q = sPt(b, d2 / lb);
    return [L(a.a, p), L(p, q), L(q, b.b)];
  };
  function polyAll(d, e, mk, what) {
    const P = pathOf(e);
    if (e.t !== 'pline') fail('Для одного объекта нужна полилиния');
    let S = P.segs.slice(),
      i = 0,
      done = 0,
      n = S.length;
    for (let k = 0; k < (P.closed ? n : n - 1); k++) {
      const j = (i + 1) % S.length,
        a = S[i],
        b = S[j];
      if (a.k === 'l' && b.k === 'l' && Math.abs(crs(unit(sub(a.b, a.a)), unit(sub(b.b, b.a)))) > 1e-6) {
        const v = mk(a, b);
        if (v) {
          S[i] = v[0];
          S[j] = v[2];
          S.splice(i + 1, 0, v[1]);
          i++;
          done++;
        }
      }
      i++;
    }
    if (!done) fail(`${what} не помещается ни в один угол`);
    S = S.filter((s) => sLen(s) > 1e-7);
    d.swap(e.id, segsToEnt(S, e, P.closed));
    return [e.id];
  }
  function polyOne(d, e, i, j, mk, what) {
    const P = pathOf(e),
      n = P.segs.length;
    if (j === (i + 1) % n && (P.closed || j > i)) {
    } else if (i === (j + 1) % n) [i, j] = [j, i];
    else fail('Стороны полилинии не соседние');
    const v = mk(P.segs[i], P.segs[j]);
    if (!v) fail(`${what} не помещается`);
    const S = P.segs.slice();
    S[i] = v[0];
    S[j] = v[2];
    S.splice(i + 1, 0, v[1]);
    d.swap(
      e.id,
      segsToEnt(
        S.filter((s) => sLen(s) > 1e-7),
        e,
        P.closed,
      ),
    );
    return [e.id];
  }
  const setEnd = (d, e, i, s) => {
    const P = pathOf(e);
    if (P.segs.length === 1 && e.t !== 'pline') {
      d.swap(e.id, segsToEnt([s], e.t === 'circle' ? e : e, e.t === 'circle'));
      return;
    }
    if (P.closed || (i !== 0 && i !== P.segs.length - 1))
      fail('У полилинии можно скруглить с другой линией только крайний отрезок');
    const S = P.segs.slice();
    S[i] = s;
    d.swap(e.id, segsToEnt(S, e, false));
  };
  cmd(
    'FILLET F СКРУГЛЕНИЕ СКРУГЛИТЬ СК',
    'FILLET радиус AT x,y x,y | FILLET радиус #1 #2 | FILLET радиус #полилиния',
    'скругление угла; радиус 0 сводит линии в угол; одна полилиния скругляет все углы',
    function (a) {
      const r = a.lnum('радиус');
      if (r < 0) a.need('радиус не меньше нуля');
      const k = corner(this, a);
      if (k.all) return polyAll(this, k.all, filMk(r), 'Радиус');
      const { E, F, p, q, g, h } = k;
      if (E.id === F.id) return polyOne(this, E, g.i, h.i, filMk(r), 'Радиус');
      if (r < 1e-9) {
        const x = inter(g.s, h.s, 1, 1).sort((m, n) => dist(m.p, p) + dist(m.p, q) - dist(n.p, p) - dist(n.p, q))[0];
        if (!x) fail('Линии не пересекаются');
        setEnd(this, E, g.i, cutTo(g.s, x.p, p, h.s));
        setEnd(this, F, h.i, cutTo(h.s, x.p, q, g.s));
        return [E.id, F.id];
      }
      const b = tangent(g.s, h.s, r, p, q);
      if (!b) fail('Такое скругление построить нельзя');
      setEnd(this, E, g.i, cutTo(g.s, b.T, p, h.s));
      setEnd(this, F, h.i, cutTo(h.s, b.U, q, g.s));
      let w = norm(ang(sub(b.U, b.c)) - ang(sub(b.T, b.c)));
      if (w > Math.PI) w -= TAU;
      return [E.id, F.id, this.add(segsToEnt([A(b.c, r, ang(sub(b.T, b.c)), w)], { ...keep(E), t: 'arc' }))];
    },
    'Правка',
  );
  cmd(
    'CHAMFER CHA ФАСКА ФА',
    'CHAMFER d1 [d2] AT x,y x,y | CHAMFER d1 #полилиния',
    'фаска',
    function (a) {
      const d1 = a.lnum('катет'),
        d2 = a.isNum() ? a.lnum() : d1;
      if (!(d1 > 0 && d2 > 0)) a.need('катеты больше нуля');
      const k = corner(this, a),
        mk = chMk(d1, d2);
      if (k.all) return polyAll(this, k.all, mk, 'Фаска');
      const { E, F, p, q, g, h } = k;
      if (E.id === F.id) return polyOne(this, E, g.i, h.i, mk, 'Фаска');
      const x = inter(g.s, h.s, 1, 1)[0];
      if (!x || g.s.k !== 'l' || h.s.k !== 'l') fail('Фаска только между двумя прямыми');
      const T = add(x.p, mul(unit(sub(p, x.p)), d1)),
        U = add(x.p, mul(unit(sub(q, x.p)), d2)),
        T1 = sPt(g.s, sPar(g.s, T)),
        U1 = sPt(h.s, sPar(h.s, U));
      setEnd(this, E, g.i, cutTo(g.s, T1, p, h.s));
      setEnd(this, F, h.i, cutTo(h.s, U1, q, g.s));
      return [E.id, F.id, this.add({ ...keep(E), t: 'line', a: rp(T1), b: rp(U1) })];
    },
    'Правка',
  );
  cmd(
    'BREAK BR РАЗОРВАТЬ РАЗРЫВ',
    'BREAK объект p1 [p2]',
    'вырезать кусок между точками или разделить в одной',
    function (a) {
      const e = one(a, this),
        P = pathOf(e);
      if (!P) a.need('этот объект не режется');
      const u = (z) => {
        let b = null;
        P.segs.forEach((s, i) => {
          const n = sNear(s, z);
          if (!b || n.d < b.d) b = { d: n.d, u: i + n.t };
        });
        return b.u;
      };
      const p = a.pt(),
        q = a.isPt() ? a.pt() : p;
      let x = u(p),
        y = u(q);
      const n = P.segs.length;
      if (P.closed) {
        if (near(p, q)) a.need('для замкнутой фигуры нужны две точки');
        if (y < x) y += n;
        this.swap(e.id, segsToEnt(slice(P.segs, y, x + n), e, false));
        return [e.id];
      }
      if (y < x) [x, y] = [y, x];
      const R = [slice(P.segs, 0, x), slice(P.segs, y, n)].filter((r) => r.length);
      if (!R.length) a.need('ничего не останется');
      return R.map((r, i) => {
        const z = segsToEnt(r, e, false);
        if (!i) {
          this.swap(e.id, z);
          return e.id;
        }
        return this.add(z);
      });
    },
    'Правка',
  );
  cmd(
    'JOIN J СОЕДИНИТЬ СОЕД',
    'JOIN объекты',
    'собрать линии и дуги, которые касаются концами, в полилинию',
    function (a) {
      let S = a
        .sel()
        .map((i) => this.byId(i))
        .filter((e) => ['line', 'arc', 'pline'].includes(e.t) && !e.closed)
        .map((e) => ({ e, s: pathOf(e).segs }));
      if (S.length < 2) a.need('нужно минимум две незамкнутые линии');
      const out = [];
      const en = (s) => [sPt(s[0], 0), sPt(s[s.length - 1], 1)];
      while (S.length) {
        let { e, s } = S.shift(),
          used = [e.id],
          go = true;
        while (go) {
          go = false;
          for (let i = 0; i < S.length; i++) {
            const [p, q] = en(s),
              [u, v] = en(S[i].s),
              t = S[i].s,
              r = t.slice().reverse().map(sRev);
            let n = null;
            if (near(q, u, 1e-3)) n = [...s, ...t];
            else if (near(q, v, 1e-3)) n = [...s, ...r];
            else if (near(p, v, 1e-3)) n = [...t, ...s];
            else if (near(p, u, 1e-3)) n = [...r, ...s];
            if (n) {
              s = n;
              used.push(S[i].e.id);
              S.splice(i, 1);
              go = true;
              break;
            }
          }
        }
        if (used.length > 1) {
          const [p, q] = en(s);
          this.del(used.slice(1));
          this.swap(e.id, { ...keep(e), ...AC.segsToPl(s, near(p, q, 1e-3)) });
          out.push(e.id);
        }
      }
      if (!out.length) fail('Концы не касаются, соединять нечего');
      return out;
    },
    'Правка',
  );
  cmd(
    'EXPLODE X РАСЧЛЕНИТЬ РАСЧ',
    'EXPLODE объекты',
    'разбить блок, полилинию или размер на простые части',
    function (a) {
      return a.sel().flatMap((i) => {
        const e = this.byId(i);
        let v;
        if (e.t === 'insert') v = this.parts(e).map(({ att, ...q }) => q);
        else if (e.t === 'pline')
          v = pathOf(e).segs.map((s) => segsToEnt([s], { ...e, w: undefined, t: s.k === 'l' ? 'line' : 'arc' }));
        else if (e.t === 'dim' || e.t === 'leader') v = AC.plainParts(e);
        else if (e.t === 'text' && /\n/.test(e.s))
          v = AC.textLines(e).map((l) => ({
            ...keep(e),
            t: 'text',
            s: l.s,
            h: e.h,
            rot: e.rot,
            wf: e.wf,
            al: 'bl',
            p: rp(l.p),
          }));
        else return [i];
        this.del([i]);
        return v.map((q) => this.add(q));
      });
    },
    'Правка',
  );
  cmd(
    'STRETCH S РАСТЯНУТЬ РАСТ',
    'STRETCH x1,y1 x2,y2 откуда куда',
    'растянуть: вершины внутри рамки едут, остальные стоят',
    function (a, c) {
      const p = a.pt(),
        q = a.pt(),
        v = shift(a, c),
        b = [Math.min(p[0], q[0]), Math.min(p[1], q[1]), Math.max(p[0], q[0]), Math.max(p[1], q[1])],
        In = (z) => z[0] >= b[0] && z[0] <= b[2] && z[1] >= b[1] && z[1] <= b[3],
        M = (z) => (In(z) ? [...rp(add(z, v)), ...(z[2] ? [z[2]] : [])] : z),
        out = [];
      for (const i of this.inBox(b, true)) {
        const e = this.byId(i);
        let n = { ...e };
        if (e.t === 'line') {
          n.a = M(e.a);
          n.b = M(e.b);
        } else if (e.t === 'pline' || e.t === 'leader') n.p = e.p.map(M);
        else if (e.t === 'hatch') n.loops = e.loops.map((l) => l.map(M));
        else if (e.t === 'dim')
          for (const k of ['a', 'b', 'c', 'p']) {
            if (e[k]) n[k] = M(e[k]);
          }
        else {
          const z = e.c || e.p;
          if (!In(z)) continue;
          n = xform(e, mT(...v));
        }
        this.swap(i, n);
        out.push(i);
      }
      if (!out.length) fail('В рамке ничего нет');
      return out;
    },
    'Правка',
  );
  AC.grips = (d, e) => {
    switch (e.t) {
      case 'line':
        return [e.a, mid(e.a, e.b), e.b];
      case 'pline':
        return e.p.map((p) => p.slice(0, 2));
      case 'circle':
        return [e.c, ...[0, 90, 180, 270].map((w) => pol(e.c, e.r, w * D2R))];
      case 'arc': {
        const s = pathOf(e).segs[0];
        return [sPt(s, 0), sPt(s, 0.5), sPt(s, 1)];
      }
      case 'leader':
        return e.p;
      case 'dim':
        return ['a', 'b', 'c', 'p', 'tp'].filter((k) => e[k]).map((k) => e[k]);
      case 'hatch':
        return [];
      default:
        return [e.p || e.c];
    }
  };
  cmd(
    'GRIP РУЧКА',
    'GRIP #объект номер x,y',
    'передвинуть ручку объекта (номер с нуля)',
    function (a) {
      const e = one(a, this),
        n = Math.round(a.num('номер')),
        p = a.pt(),
        g = AC.grips(this, e);
      if (!g[n]) a.need('нет такой ручки');
      let o = { ...e };
      if (e.t === 'line') {
        if (n === 1) o = xform(e, mT(...sub(p, g[1])));
        else o[n ? 'b' : 'a'] = p;
        if (near(o.a, o.b)) fail('Отрезок схлопнулся в точку');
      } else if (e.t === 'pline' || e.t === 'leader')
        o.p = e.p.map((q, i) => (i === n ? [...p, ...(q[2] ? [q[2]] : [])] : q));
      else if (e.t === 'circle') {
        if (n) o.r = rd(dist(e.c, p));
        else o.c = p;
      } else if (e.t === 'arc') {
        const q = g.slice();
        q[n] = p;
        const s = arc3(...q);
        if (!s) fail('Точки на одной прямой');
        o = segsToEnt([s], e);
      } else if (e.t === 'dim') {
        const k = ['a', 'b', 'c', 'p', 'tp'].filter((z) => e[z])[n];
        o[k] = p;
        if (e.k !== 'lin' && e.k !== 'ali' && k === 'c') o = xform(e, mT(...sub(p, e.c)));
      } else o = xform(e, mT(...sub(p, g[0])));
      this.swap(e.id, o);
      return [e.id];
    },
    'Правка',
  );
  cmd(
    'PROP PR СВОЙСТВА СВОЙСТВО',
    'PROP объекты [layer=] [color=] [lw=] [lt=] [text=] [h=] [rot=] [r=] [ТЕГ=значение]',
    'поменять свойства; у блоков можно менять надписи по тегу',
    function (a) {
      const s = a.sel(),
        o = a.props(),
        tx = a.ks(['text', 'txt', 'текст']),
        h = a.kn('h'),
        r = a.len('r'),
        rot = a.kn('rot'),
        al = a.has('al') ? align(a) : undefined,
        sp = a.kn('sp'),
        pat = a.ks('pat'),
        w = a.kn('w'),
        tags = {};
      for (const k of Object.keys(a.kv)) if (!a.used.has(k)) tags[k.toUpperCase()] = a.ks(k);
      if (o.layer && !this.s.layers[o.layer]) this.layer(o.layer);
      for (const i of s) {
        const e = this.byId(i),
          n = { ...e, ...o };
        if (tx !== undefined) {
          if (e.t === 'dim') n.txt = tx;
          else if (e.t === 'text' || e.t === 'leader') {
            if (!tx) fail('Пустой текст');
            n.s = tx;
          }
        }
        if (h && n.h) n.h = h;
        if (r && (e.t === 'circle' || e.t === 'arc')) n.r = r;
        if (rot !== undefined && ['text', 'insert', 'ellipse'].includes(e.t)) n.rot = rot;
        if (al && e.t === 'text') n.al = al;
        if (e.t === 'hatch') {
          if (sp) n.sp = sp;
          if (pat) n.pat = pat.toUpperCase();
        }
        if (w !== undefined && e.t === 'pline') n.w = w || undefined;
        if (Object.keys(tags).length) {
          if (e.t !== 'insert') fail(`У объекта #${i} нет поля ${Object.keys(tags)[0]}`);
          const T = (this.s.blocks[e.b].atts || []).map((q) => q.tag);
          for (const k of Object.keys(tags))
            if (!T.includes(k)) fail(`У блока ${e.b} нет поля ${k}. Есть: ${T.join(', ') || 'нет полей'}`);
          n.at = { ...e.at, ...tags };
        }
        this.swap(i, n);
      }
      return s;
    },
    'Правка',
  );
  cmd(
    'MATCH MA КАКУ',
    'MATCH #образец объекты',
    'скопировать слой, цвет и толщину с образца',
    function (a) {
      const m = one({ sel: () => a.sel1(a.t[a.i++]), need: (x) => a.need(x) }, this),
        k = keep(m);
      return a.sel().map((i) => {
        const { col, lw, lt, ...e } = this.byId(i);
        this.swap(i, { ...e, ...k });
        return i;
      });
    },
    'Правка',
  );
  cmd(
    'ORDER DR ПОРЯДОК',
    'ORDER объекты FRONT|BACK',
    'на передний или задний план',
    function (a) {
      const s = a.sel(),
        S = new Set(s),
        b = a.word('BACK', 'НАЗАД');
      if (!b) a.word('FRONT', 'ВПЕРЕД', 'ВПЕРЁД');
      const x = this.s.ents.filter((e) => S.has(e.id)),
        y = this.s.ents.filter((e) => !S.has(e.id));
      this.s.ents = b ? [...x, ...y] : [...y, ...x];
      return s;
    },
    'Правка',
  );

  /* ───────── Булевы операции и здания ───────── */
  const cleanLoop = (l) => {
    let o = l;
    for (;;) {
      const n = o.filter((q, i) => {
        const a = o[(i - 1 + o.length) % o.length],
          b = o[(i + 1) % o.length];
        return !near(a, q, 1e-6) && Math.abs(crs(unit(sub(q, a)), unit(sub(b, q)))) > 1e-6;
      });
      if (n.length === o.length) return n.map(rp);
      o = n;
    }
  };
  function region(sets, inside) {
    // контуры области, где inside(точка) истинно
    const sg = [];
    for (const l of sets.flat())
      l.forEach((q, i) => {
        const b = l[(i + 1) % l.length];
        if (!near(q, b, 1e-7)) sg.push([q, b]);
      });
    const N = arrange(sg),
      out = new Map(),
      E = [];
    for (const u of N.values())
      for (const v of u.o.values()) {
        if (u.k >= v.k) continue;
        const d = sub(v.p, u.p),
          ln = Math.hypot(...d),
          e = Math.min(2e-3, ln / 8),
          n = [(-d[1] / ln) * e, (d[0] / ln) * e],
          m = mid(u.p, v.p),
          l = inside(add(m, n)),
          r = inside(sub(m, n));
        if (l !== r) E.push(l ? { u, v } : { u: v, v: u });
      }
    for (const e of E) {
      if (!out.has(e.u.k)) out.set(e.u.k, []);
      out.get(e.u.k).push(e);
    }
    const res = [];
    for (const s of E) {
      if (s.x) continue;
      const lp = [];
      let e = s,
        g = 0;
      while (e && !e.x && g++ < 1e5) {
        e.x = 1;
        lp.push(e.u.p);
        const a = ang(sub(e.v.p, e.u.p));
        e = (out.get(e.v.k) || []).filter((z) => !z.x).sort((p, q) => turn(a, q) - turn(a, p))[0];
      }
      const c = cleanLoop(lp);
      if (c.length > 2 && Math.abs(area(c)) > 1e-6) res.push(c);
    }
    return res;
  }
  const turn = (a, e) => {
    let t = norm(ang(sub(e.v.p, e.u.p)) - a);
    return t > Math.PI ? t - TAU : t;
  };
  const poly = (d, ids, a) =>
    ids.map((i) => {
      const e = d.byId(i),
        p = pathOf(e);
      if (!p || !p.closed) a.need(`объект #${i} не замкнут`);
      return loopPts(loopOf(e));
    });
  const windIn = (ls) => {
    const w = ls.map((l) => (area(l) < 0 && ls.some((k) => k !== l && l.every((p) => inPoly(p, k))) ? -1 : 1));
    return (p) => ls.reduce((s, l, i) => s + (inPoly(p, l) ? w[i] : 0), 0) > 0;
  }; // дырка: контур по часовой целиком внутри другого
  const anyIn = (ls) => (p) => ls.some((l) => inPoly(p, l)),
    oddIn = (ls) => (p) => ls.reduce((s, l) => s ^ inPoly(p, l), 0) === 1;
  const putLoops = (d, ls, src, old = []) => {
    // old: [номер, контур] того, что заменили
    const ids = ls.map((p) => d.add({ ...src, t: 'pline', p, closed: true })),
      on = (q, l) =>
        inPoly(q, l) ||
        l.some((a, i) => {
          const b = l[(i + 1) % l.length],
            n = dist(a, b);
          return n > 1e-9 && Math.abs(dist(a, q) + dist(q, b) - n) < 1e-4;
        });
    for (const [id, l] of old)
      d.moved(
        id,
        ids.filter((_, k) => ls[k].some((a, i) => on(mid(a, ls[k][(i + 1) % ls[k].length]), l))),
      );
    return ids;
  };
  cmd(
    'UNION UNI ОБЪЕДИНИТЬ ОБЪЕД',
    'UNION объекты',
    'слить замкнутые фигуры в один контур (дуги станут ломаными)',
    function (a) {
      const s = a.sel(),
        L_ = poly(this, s, a),
        k = keep(this.byId(s[0]));
      if (s.length < 2) a.need('нужно минимум две фигуры');
      this.del(s);
      return putLoops(
        this,
        region(
          L_.map((l) => [l]),
          anyIn(L_),
        ),
        k,
        s.map((i, n) => [i, L_[n]]),
      );
    },
    'Правка',
  );
  cmd(
    'SUBTRACT SU ВЫЧЕСТЬ ВЫЧ',
    'SUBTRACT объекты MINUS объекты',
    'вырезать вторые фигуры из первых',
    function (a) {
      const s = a.sel();
      if (!a.word('MINUS', 'МИНУС')) a.need('между фигурами поставь MINUS');
      const t = a.sel(),
        P = poly(this, s, a),
        M = poly(this, t, a),
        k = keep(this.byId(s[0])),
        f = oddIn(P),
        g = anyIn(M);
      this.del([...s, ...t]);
      return putLoops(
        this,
        region([P, M], (p) => f(p) && !g(p)),
        k,
        s.map((i, n) => [i, P[n]]),
      );
    },
    'Правка',
  );
  cmd(
    'WALL СТЕНА СТЕНЫ',
    'WALL x,y x,y ... [C] t=толщина',
    'стена по осевой линии; новая стена сама срастается со старыми на слое Стены',
    function (a) {
      const p = a.pts(),
        c = a.word(...CL),
        t = a.len('t');
      if (p.length < 2) a.need('нужно минимум две точки');
      if (!(t > 0)) a.need('укажи толщину t=');
      small(this, a, t, 20, 'Толщина стены', 200);
      const o = a.props(),
        ly = o.layer || 'Стены';
      if (c) p.push(p[0]);
      const n = p.length - 1,
        R = [];
      for (let i = 0; i < n; i++) {
        if (near(p[i], p[i + 1])) a.need('две точки подряд совпали');
        const u = unit(sub(p[i + 1], p[i])),
          w = [(-u[1] * t) / 2, (u[0] * t) / 2],
          e = mul(u, t / 2),
          A_ = c || i ? sub(p[i], e) : p[i],
          B_ = c || i < n - 1 ? add(p[i + 1], e) : p[i + 1];
        R.push([sub(A_, w), sub(B_, w), add(B_, w), add(A_, w)]);
      }
      const bx = AC.G.boxOf(R.flat()),
        old = this.ents.filter(
          (e) => e.layer === ly && e.t === 'pline' && e.closed && AC.G.boxHit(this.bbox(e), bx, 0.01),
        ),
        O = old.map((e) => loopPts(loopOf(e))),
        f = windIn(O),
        g = anyIn(R);
      this.del(old.map((e) => e.id));
      const res = putLoops(
        this,
        region([O, R], (q) => f(q) || g(q)),
        { ...o, layer: ly },
        old.map((e, n) => [e.id, O[n]]),
      );
      refill(this, ly);
      return res;
    },
    'Здание',
  );
  const wallFill = (ls) => {
    const p = ls.map(loopPts);
    return region([p], windIn(p));
  }; // стены внахлёст заливаем без просветов
  function refill(d, ly = 'Стены') {
    // сплошная заливка стен идёт следом за стенами
    const H = d.ents.filter((e) => e.t === 'hatch' && e.wf_ && e.layer === ly);
    if (!H.length) return;
    const l = d.ents.filter((e) => e.layer === ly && e.t === 'pline' && e.closed);
    if (l.length) d.swap(H[0].id, { ...H[0], loops: wallFill(l.map(loopOf)) });
    d.del(H.slice(l.length ? 1 : 0).map((e) => e.id));
  }
  /* Комната в метрах или проём 0.9: частая ошибка. Молча чертить такое нельзя */
  function small(d, a, v, min, what, ex) {
    const M = AC.mOf(d);
    if (M >= 20 && v * M < min)
      a.need(`${what} ${fnum(v * M)} мм, это слишком мало. Пиши в миллиметрах, например ${ex}`);
  }
  function toWall(d, p, k, sc) {
    const Ls = d.ents.filter((e) => e.layer === 'Стены' && e.t === 'pline' && e.closed).map((e) => loopPts(loopOf(e)));
    let b = null;
    for (const q of Ls)
      q.forEach((z, i) => {
        const s = L(z, q[(i + 1) % q.length]),
          n = sNear(s, p);
        if (dist(s.a, s.b) > 1e-6 && (!b || n.d < b.d - 1e-9)) b = { ...n, s };
      });
    const M = AC.mOf(d);
    if (!b || b.d * M > Math.max(1000, 10 * M)) fail(`Рядом с точкой ${AC.big(d, p)} нет стены, wall=1 не подходит`);
    if (windIn(Ls)(p)) fail(`Точка ${AC.big(d, p)} внутри стены. Дай точку в комнате рядом со стеной`);
    const u = unit(sub(b.s.b, b.s.a)),
      n = crs(u, sub(p, b.p)) >= 0 ? [-u[1], u[0]] : [u[1], -u[0]];
    return { p: rp(add(b.p, mul(n, (BACK[k] || 0) * sc))), rot: rd(norm(ang(n)) / D2R - 90 + 360) % 360 };
  }
  function hole(d, a, w) {
    small(d, a, w, 200, 'Ширина проёма', 900);
    // найти стену под точкой, её толщину и направление, вырезать проём
    let p = a.pt('середина проёма на стене');
    const W = d.ents.filter((e) => e.layer === 'Стены' && e.t === 'pline' && e.closed),
      Ls = W.map((e) => loopPts(loopOf(e))),
      f = windIn(Ls);
    if (!f(p)) {
      // ткнули в грань или чуть мимо: берём ближайшую стену не дальше 2,5 мм листа
      let b = null;
      for (const q of Ls)
        q.forEach((z, i) => {
          const s = L(z, q[(i + 1) % q.length]),
            n = sNear(s, p);
          if (n.d <= 2.5 && (!b || n.d < b.d - 1e-9)) {
            const u = unit(sub(s.b, s.a));
            for (const k of [0.05, -0.05]) {
              const t = add(n.p, [-u[1] * k, u[0] * k]);
              if (f(t)) b = { d: n.d, t };
            }
          }
        });
      if (!b) fail(`Точка ${AC.big(d, p)} не попадает в стену`);
      p = b.t;
    }
    const rot = a.kn('rot'),
      thick = (r) => {
        const n = [-Math.sin(r * D2R), Math.cos(r * D2R)],
          l = L(p, add(p, n));
        let u = Infinity,
          v = -Infinity;
        for (const q of Ls)
          q.forEach((z, i) => {
            for (const x of inter(l, L(z, q[(i + 1) % q.length]), 1)) {
              if (x.t1 > 0) u = Math.min(u, x.t1);
              else v = Math.max(v, x.t1);
            }
          });
        return { u, v, t: u - v, r };
      };
    const k = rot === undefined ? [thick(0), thick(90)].sort((x, y) => x.t - y.t)[0] : thick(rot),
      R = mR(k.r),
      c = add(p, G.mVec(R, [0, (k.u + k.v) / 2])),
      cut = [
        [-w / 2, -k.t / 2 - 0.01],
        [w / 2, -k.t / 2 - 0.01],
        [w / 2, k.t / 2 + 0.01],
        [-w / 2, k.t / 2 + 0.01],
      ].map((q) => add(c, G.mVec(R, q)));
    for (const s of [-1, 1])
      if (!f(add(c, G.mVec(R, [s * (w / 2 - 1e-3), 0]))))
        fail(`Проём шириной ${fnum(w * AC.mOf(d))} не помещается в стену у точки ${AC.big(d, p)}`);
    const cb = AC.G.boxOf(cut),
      K = W.map((e, i) => [e.id, Ls[i], e]).filter((q) => AC.G.boxHit(AC.G.boxOf(q[1]), cb, 0.01));
    d.del(K.map((q) => q[0]));
    putLoops(
      d,
      region([K.map((q) => q[1]), [cut]], (q) => f(q) && !inPoly(q, cut)),
      keep(K[0][2]),
      K,
    );
    refill(d);
    return { c: rp(c), r: k.r, t: rd(k.t) };
  }
  const ownBlock = (d, n, ents, desc) => {
      if (!d.s.blocks[n])
        d.s.blocks = { ...d.s.blocks, [n]: { name: n, desc, base: [0, 0], ents, atts: [], pins: [] } };
      return n;
    },
    ll = (x, y, X, Y, o) => ({ t: 'line', layer: '0', a: rp([x, y]), b: rp([X, Y]), ...o }),
    nn = (v) => String(rd(v)).replace('.', '-');
  const place = (d, a, b, h, sx, sy) => {
    const o = a.props();
    return d.add({ layer: 'Проёмы', ...o, t: 'insert', b, p: h.c, rot: h.r, sx, sy, at: {} });
  };
  cmd(
    'DOOR ДВЕРЬ',
    'DOOR x,y w=ширина [two=1] [mirror=1] [flip=1] [rot=]',
    'дверь: сама вырезает проём в стене; two две створки, mirror петли с другой стороны, flip открывается в другую сторону',
    function (a) {
      const w = a.len('w');
      if (!(w > 0)) a.need('укажи ширину w=');
      const two = a.kn('two', 0),
        m = a.kn('mirror', 0),
        fl = a.kn('flip', 0),
        h = hole(this, a, w),
        y = h.t / 2,
        r = two ? w / 2 : w,
        E = [
          ll(-w / 2, -y, -w / 2, y),
          ll(w / 2, -y, w / 2, y),
          ll(-w / 2, y, -w / 2, y + r, { lw: 0.4 }),
          { t: 'arc', layer: '0', c: rp([-w / 2, y]), r: rd(r), a0: 0, a1: 90 },
        ];
      if (two)
        E.push(ll(w / 2, y, w / 2, y + r, { lw: 0.4 }), {
          t: 'arc',
          layer: '0',
          c: rp([w / 2, y]),
          r: rd(r),
          a0: 90,
          a1: 180,
        });
      return [
        place(
          this,
          a,
          ownBlock(this, `ДВЕРЬ${two ? '2' : ''}_${nn(w)}_${nn(h.t)}`, E, 'дверь'),
          h,
          m ? -1 : 1,
          fl ? -1 : 1,
        ),
      ];
    },
    'Здание',
  );
  cmd(
    'WINDOW ОКНО',
    'WINDOW x,y w=ширина [rot=]',
    'окно: само вырезает проём в стене',
    function (a) {
      const w = a.len('w');
      if (!(w > 0)) a.need('укажи ширину w=');
      const h = hole(this, a, w),
        y = h.t / 2,
        q = y * 0.35;
      return [
        place(
          this,
          a,
          ownBlock(
            this,
            `ОКНО_${nn(w)}_${nn(h.t)}`,
            [
              ll(-w / 2, -y, w / 2, -y),
              ll(-w / 2, y, w / 2, y),
              ll(-w / 2, -q, w / 2, -q),
              ll(-w / 2, q, w / 2, q),
              ll(-w / 2, -y, -w / 2, y),
              ll(w / 2, -y, w / 2, y),
            ],
            'окно',
          ),
          h,
          1,
          1,
        ),
      ];
    },
    'Здание',
  );
  cmd(
    'GATE ВОРОТА',
    'GATE x,y w=ширина [flip=1] [rot=]',
    'подъёмные ворота: вырезает проём, пунктиром показан поднятый щит',
    function (a) {
      const w = a.len('w');
      if (!(w > 0)) a.need('укажи ширину w=');
      const fl = a.kn('flip', 0),
        h = hole(this, a, w),
        y = h.t / 2,
        z = y + w * 0.45;
      return [
        place(
          this,
          a,
          ownBlock(
            this,
            `ВОРОТА_${nn(w)}_${nn(h.t)}`,
            [
              ll(-w / 2, -y, -w / 2, y),
              ll(w / 2, -y, w / 2, y),
              ll(-w / 2, y, w / 2, y, { lw: 0.5 }),
              ll(-w / 2, y - 0.5, w / 2, y - 0.5),
              {
                t: 'pline',
                layer: '0',
                lt: 'DASHED',
                closed: false,
                p: [
                  [-w / 2, y],
                  [-w / 2, z],
                  [w / 2, z],
                  [w / 2, y],
                ].map(rp),
              },
            ],
            'ворота',
          ),
          h,
          1,
          fl ? -1 : 1,
        ),
      ];
    },
    'Здание',
  );

  /* Другой масштаб листа: линии меняются, а текст, размеры и условные обозначения остаются своей высоты */
  function rescale(e, k) {
    const n = xform(e, mS(k, k)),
      P = (p) => rp(mul(p, k));
    if (e.t === 'pline' && e.w) n.w = e.w;
    if (e.t === 'hatch') n.sp = e.sp;
    if (e.t === 'text') return { ...e, p: P(e.p) };
    if (e.t === 'leader') n.h = e.h;
    if (e.t === 'insert' && AC.LIB && AC.LIB[e.b]) return { ...e, p: P(e.p) };
    if (e.t === 'dim') {
      n.h = e.h;
      n.lf = rd((e.lf || 1) / k);
    }
    return n;
  }
  /* Значки на листе не меняют размер. Щит и коробка держатся спинкой за стену, провода держатся за значки */
  const BACK = { PANEL: 2.5, JBOX: 2 };
  AC.BACK = BACK;
  function rescaleAll(d, k) {
    const old = d.ents.filter((e) => !e.sys),
      pos = new Map(),
      icons = old.filter((e) => e.t === 'insert' && AC.LIB && AC.LIB[e.b]);
    for (const e of icons) {
      const a = (e.rot || 0) * D2R,
        n = mul([-Math.sin(a), Math.cos(a)], (BACK[e.b] || 0) * (e.sy ?? 1)),
        p = rp(add(mul(sub(e.p, n), k), n));
      pos.set(e.id, { at: e.p, p, v: sub(p, e.p), pt: d.pins(e), sg: d.segs(e) });
    }
    const hold = (q) => {
      for (const o of pos.values())
        if (near(o.at, q, 0.02) || o.pt.some((z) => dist(z, q) < 0.02) || o.sg.some((s) => sNear(s, q).d < 0.02))
          return rp(add(q, o.v));
      return null;
    };
    for (const e of old) {
      const n = rescale(e, k);
      if (pos.has(e.id)) n.p = pos.get(e.id).p;
      const net = (d.s.layers[e.layer] || {}).net;
      if (net && e.t === 'line') {
        n.a = hold(e.a) || n.a;
        n.b = hold(e.b) || n.b;
      } else if (net && e.t === 'pline' && !e.closed) {
        const m = e.p.length;
        n.p = n.p.map((q) => [...q]);
        for (const [i, j] of [
          [0, 1],
          [m - 1, m - 2],
        ]) {
          const h = hold(e.p[i]);
          if (!h) continue;
          // ровный участок остаётся ровным: сосед сдвигается вместе с концом
          if (m > 2 && j > 0 && j < m - 1)
            for (const ax of [0, 1]) if (Math.abs(e.p[i][ax] - e.p[j][ax]) < 1e-6) n.p[j][ax] = h[ax];
          n.p[i][0] = h[0];
          n.p[i][1] = h[1];
        }
      }
      d.swap(e.id, n);
    }
  }
  /* Копия чертежа 1:1 для AutoCAD: длины настоящие, рамка и текст увеличены в масштаб раз */
  AC.real = (d) => {
    const M = AC.mOf(d);
    if (M === 1) return d;
    const o = new AC.Doc(),
      j = JSON.parse(JSON.stringify(d));
    o.load({
      ...j,
      sheet: j.sheet && { ...j.sheet, W: j.sheet.W * M, H: j.sheet.H * M },
      set: { ...j.set, h: j.set.h * M, dh: j.set.dh * M, lf: 1, m: undefined },
    });
    o.s.ents = o.s.ents.map((e) => {
      const n = xform(e, mS(M, M));
      if (e.t === 'dim') n.lf = rd((e.lf || 1) / M);
      return n;
    });
    o.ltscale = M;
    return o;
  };

  /* Обратно: чертёж в настоящих мм (обычный файл AutoCAD) превратить в лист масштаба 1:M */
  AC.paper = (d, M) => {
    if (!(M > 0) || M === 1) return d;
    const k = 1 / M;
    d.s.ents = d.s.ents.map((e) => {
      const n = xform(e, mS(k, k));
      if (e.t === 'dim') n.lf = rd((e.lf || 1) * M);
      return n;
    });
    d.s.set = { ...d.s.set, m: M, lf: M };
    d.rev++;
    return d;
  };

  /* ───────── Слои, блоки, настройки ───────── */
  cmd(
    'LAYER LA СЛОЙ',
    'LAYER имя [color=] [lw=мм] [lt=CENTER|DASHED|...] [on=0|1] [lock=0|1] [net=1]',
    'создать слой и сделать текущим; net=1 помечает провода для проверки обрывов',
    function (a) {
      const n = a.str('имя слоя');
      if (!n.trim()) a.need('пустое имя');
      const o = {},
        c = a.color(),
        w = a.kn('lw'),
        t = a.ks('lt'),
        on = a.kn('on'),
        lk = a.kn('lock'),
        nt = a.kn('net');
      if (c !== undefined) o.color = c;
      if (w !== undefined) o.lw = w;
      if (t) o.lt = AC.ltName(t);
      if (on !== undefined) o.on = !!on;
      if (lk !== undefined) o.lock = !!lk;
      if (nt !== undefined) o.net = !!nt;
      this.layer(n, o);
      if (on === undefined && lk === undefined) this.s.cur = n;
      return [];
    },
    'Слои',
  );
  cmd(
    'LAYDEL СЛОЙУДАЛИТЬ',
    'LAYDEL имя',
    'удалить слой вместе с объектами',
    function (a) {
      const n = a.str('имя слоя');
      if (n === '0') fail('Слой 0 удалить нельзя');
      if (!this.s.layers[n]) fail(`Нет слоя «${n}»`);
      delete this.s.layers[n];
      this.s.ents = this.s.ents.filter((e) => e.layer !== n);
      if (this.s.cur === n) this.s.cur = this.s.layers['Основная'] ? 'Основная' : '0';
      return [];
    },
    'Слои',
  );
  cmd(
    'BLOCK B БЛОК',
    'BLOCK имя базовая_точка объекты [keep=1]',
    'собрать объекты в блок и заменить их вставкой',
    function (a) {
      const n = a.str('имя блока'),
        p = a.pt('базовая точка'),
        s = a.sel(),
        E = s.map((i) => this.byId(i));
      if (E.some((e) => e.t === 'insert' && (e.b === n || AC.inBlock(this.s.blocks, e.b, n))))
        fail(`Блок «${n}» не может содержать сам себя, даже через другой блок`);
      const m = mT(-p[0], -p[1]);
      this.s.blocks = {
        ...this.s.blocks,
        [n]: {
          name: n,
          base: [0, 0],
          ents: E.map((e) => {
            const { id, ...q } = xform(e, m);
            return q;
          }),
          atts: [],
          pins: [],
        },
      };
      if (a.kn('keep', 0)) return s;
      this.del(s);
      return [this.add({ t: 'insert', b: n, p, at: {} })];
    },
    'Блоки',
  );
  cmd(
    'INSERT I ВСТАВИТЬ ВСТАВКА ВС',
    'INSERT блок x,y [wall=1] [rot=] [s=масштаб] [mirror=1] [ТЕГ="значение" ...]',
    'вставить блок из библиотеки или свой; список: LISTBLOCKS; wall=1 прижимает розетку, выключатель, щит к ближайшей стене и сам поворачивает, точку давай внутри комнаты рядом со стеной',
    function (a) {
      const n = a.str('имя блока'),
        k = this.s.blocks[n]
          ? n
          : Object.keys(this.s.blocks).find((x) => x.toUpperCase() === n.toUpperCase()) ||
            (AC.useBlock && AC.useBlock(this, n));
      if (!k)
        fail(
          `Нет блока «${n}». Есть: ${[...new Set([...Object.keys(this.s.blocks), ...Object.keys(AC.LIB || {})])].join(', ')}`,
        );
      const ps = a.pts();
      if (!ps.length) a.need('не хватает: точка вставки');
      const o = a.props(),
        wl = a.kn('wall', 0),
        rot = a.kn('rot', 0),
        s = a.kn('s', 1),
        mi = a.kn('mirror', 0),
        at = {},
        T = (this.s.blocks[k].atts || []).map((q) => q.tag);
      if (!(s > 0)) a.need('s больше нуля');
      for (const q of Object.keys(a.kv))
        if (!a.used.has(q)) {
          const t = q.toUpperCase();
          if (!T.includes(t)) fail(`У блока ${k} нет поля ${t}. Есть: ${T.join(', ') || 'нет полей'}`);
          at[t] = a.ks(q);
        }
      return ps.map((p) =>
        this.add({ ...o, t: 'insert', b: k, ...(wl ? toWall(this, p, k, s) : { p, rot }), sx: mi ? -s : s, sy: s, at }),
      );
    },
    'Блоки',
  );
  cmd(
    'SET НАСТРОЙКА',
    'SET [m=масштаб] [h=высота текста] [dh=высота размеров] [tick=1] [lf=множитель размеров]',
    'настройки; m=100 это масштаб 1:100: дальше все точки, длины, толщины стен и радиусы пишутся в НАСТОЯЩИХ мм (комната 6 м это 6000), а высота текста h, размеры и блоки остаются в мм листа; tick=1 ставит строительные засечки вместо стрелок; lf старый способ для чертежа в мм листа',
    function (a) {
      const s = { ...this.s.set },
        tk = a.kn(['tick', 'засечки']);
      if (tk !== undefined) s.tick = tk ? 1 : 0;
      for (const k of ['h', 'dh', 'lf']) {
        const v = a.kn(k);
        if (v !== undefined) {
          if (!(v > 0)) a.need(`${k} больше нуля`);
          s[k] = v;
        }
      }
      for (const k of ['m', 'масштаб']) if (a.has(k)) a.kv[k] = String(a.kv[k]).replace(/^["']?1:(\d+)["']?$/, '$1');
      const m = a.kn(['m', 'масштаб']);
      if (m !== undefined) {
        if (!(m > 0 && m <= 1e5)) a.need('m больше нуля, например m=100 для 1:100');
        const k = (this.s.set.m || this.s.set.lf || 1) / m;
        s.m = s.lf = m;
        // сменили масштаб: настоящие размеры те же, на листе всё стало крупнее или мельче
        if (Math.abs(k - 1) > 1e-9) rescaleAll(this, k);
      } else if (a.has('lf') && s.m) s.m = 1; // старые скрипты с lf= пишут точки в мм листа
      this.s.set = s;
      return [];
    },
    'Слои',
  );

  /* ───────── Справки и вид ───────── */
  cmd(
    'SEL ВЫБРАТЬ',
    'имя = SEL объекты',
    'запомнить выбор под именем',
    function (a) {
      return a.sel();
    },
    'Справка',
  );
  cmd(
    'DIST DI РАССТОЯНИЕ ДИ',
    'DIST p1 p2',
    'расстояние и угол',
    function (a, c) {
      const p = a.pt(),
        q = a.pt();
      const M = AC.mOf(this);
      c.log.push(
        `Расстояние ${fnum(dist(p, q) * M)}, угол ${fnum(norm(ang(sub(q, p))) / D2R)}°, dx ${fnum((q[0] - p[0]) * M)}, dy ${fnum((q[1] - p[1]) * M)}`,
      );
      return [];
    },
    'Справка',
  );
  cmd(
    'AREA AA ПЛОЩАДЬ ПЛ_',
    'AREA объекты | AREA AT x,y',
    'площадь и периметр',
    function (a, c) {
      const M = AC.mOf(this),
        S2 = (v) => `${fnum(v * M * M)}${M > 1 ? ` (${fnum((v * M * M) / 1e6)} м²)` : ''}`;
      if (a.word('AT')) {
        const p = a.pt(),
          l = trace(this, p, 1) || trace(this, p, 2);
        if (!l) fail('Нет замкнутого контура');
        c.log.push(`Площадь ${S2(Math.abs(area(l[0])) - l.slice(1).reduce((s, x) => s + Math.abs(area(x)), 0))}`);
        return [];
      }
      for (const i of a.sel()) {
        const e = this.byId(i),
          P = pathOf(e);
        if (!P) continue;
        const len = P.segs.reduce((s, g) => s + sLen(g), 0);
        let ar = e.t === 'circle' ? Math.PI * e.r ** 2 : e.t === 'ellipse' ? Math.PI * e.rx * e.ry : 0;
        if (P.closed && !ar) {
          const pts = P.segs.map((g) => sPt(g, 0));
          ar = area(pts);
          for (const g of P.segs) if (g.k === 'a') ar += (g.r * g.r * (g.w - Math.sin(g.w))) / 2;
          ar = Math.abs(ar);
        }
        c.log.push(`#${i} ${AC.TN[e.t]}: ${P.closed ? `площадь ${S2(ar)}, ` : ''}длина ${fnum(len * M)}`);
      }
      return [];
    },
    'Справка',
  );
  cmd(
    'LIST LI СПИСОК',
    'LIST [объекты]',
    'показать объекты с номерами',
    function (a, c) {
      const s = a.isSel() ? a.sel() : null;
      const t = this.describe(s).split('\n');
      c.log.push(...t.slice(0, 300));
      if (t.length > 300) c.log.push(`... ещё ${t.length - 300}`);
      return [];
    },
    'Справка',
  );
  cmd(
    'CHECK ПРОВЕРКА ПРОВЕРИТЬ',
    'CHECK',
    'найти ошибки: дубли, обрывы проводов, наложение текста, выход за рамку',
    function (a, c) {
      const r = this.check(),
        n = {};
      c.log.push(
        ...(r.length
          ? r
              .filter((x) => (n[x.code] = (n[x.code] || 0) + 1) <= 6)
              .map((x) => `${{ err: 'ОШИБКА', warn: 'ВНИМАНИЕ', info: 'заметка' }[x.lv]}: ${x.msg}`)
          : ['Проверка чистая: замечаний нет']),
        ...Object.keys(n)
          .filter((k) => n[k] > 6)
          .map((k) => `... и ещё ${n[k] - 6} таких же замечаний (${k})`),
      );
      return [];
    },
    'Справка',
  );
  cmd(
    'PRINT ПЕЧАТЬ ВЫВОД',
    'PRINT "текст {выражение}"',
    'вывести строку в журнал',
    function (a, c) {
      const o = [];
      while (a.more) o.push(a.str());
      c.log.push(o.join(' '));
      return [];
    },
    'Справка',
  );
  cmd(
    'ZOOM Z ПОКАЗАТЬ',
    'ZOOM [ALL | x1,y1 x2,y2]',
    'показать всё или область',
    function (a, c) {
      if (a.isPt()) {
        const p = a.pt(),
          q = a.pt();
        c.view = boxOf([p, q]);
      } else {
        a.word('ALL', 'ВСЕ', 'ВСЁ', 'E');
        c.view = this.extents();
      }
      return [];
    },
    'Справка',
  );
  cmd(
    'NEW НОВЫЙ',
    'NEW',
    'очистить чертёж',
    function () {
      this.reset();
      this.fresh = true;
      return [];
    },
    'Справка',
  );
  cmd(
    'LISTBLOCKS БЛОКИ',
    'LISTBLOCKS',
    'список блоков с полями',
    function (a, c) {
      const L_ = { ...(AC.LIB || {}) };
      for (const [n, b] of Object.entries(L_))
        c.log.push(
          `${n}: ${b.desc}. Поля: ${(b.atts || []).map((q) => q.tag).join(', ') || 'нет'}. Выводы: ${(b.pins || []).map((p) => p.join(',')).join(' ') || 'нет'}`,
        );
      for (const n of Object.keys(this.s.blocks)) if (!L_[n]) c.log.push(`${n}: свой блок`);
      return [];
    },
    'Справка',
  );

  /* ───────── Проверка чертежа ───────── */
  const GH = [1.8, 2.5, 3.5, 5, 7, 10, 14, 20, 28, 40];
  AC.Doc.prototype.check = function () {
    const out = [],
      P = (lv, code, msg, ids, at) => out.push({ lv, code, msg, ids, at: at && rp(at) }),
      E = this.ents.filter((e) => this.style(e).on),
      nm = (e) => `#${e.id}`,
      sh = this.s.sheet;
    if (!E.length) {
      P('info', 'empty', 'Чертёж пустой', []);
      return out;
    }
    if (AC.mOf(this) === 1) {
      // план в настоящих мм без масштаба: цифры и блоки выйдут крошечными
      const z = E.find((e) => e.layer === 'Стены' && ((b) => Math.max(b[2] - b[0], b[3] - b[1]) > 1500)(this.bbox(e)));
      if (z)
        P('err', 'scale', 'Стены больше 1,5 м прямо на листе. Похоже, забыт масштаб: в начале поставь SET m=100', [
          z.id,
        ]);
    }
    const seen = new Map();
    for (const e of E) {
      const { id, ...r } = e,
        n = (v) => (Array.isArray(v) ? v.map(n) : typeof v === 'number' ? Math.round(v * 1e3) / 1e3 : v);
      let k;
      if (e.t === 'line') {
        const p = [n(e.a), n(e.b)].map(String).sort();
        k = 'L' + p + e.layer;
      } else {
        delete r.lw;
        k = JSON.stringify(Object.fromEntries(Object.entries(r).map(([q, v]) => [q, n(v)])));
      }
      if (seen.has(k))
        P(
          'err',
          'dup',
          `Дубль: ${nm(e)} лежит точно на #${seen.get(k)}`,
          [e.id],
          [(this.bbox(e)[0] + this.bbox(e)[2]) / 2, (this.bbox(e)[1] + this.bbox(e)[3]) / 2],
        );
      else seen.set(k, e.id);
      const p = pathOf(e);
      if (p && p.segs.reduce((s, g) => s + sLen(g), 0) < 1e-3) P('err', 'zero', `${nm(e)} нулевой длины`, [e.id]);
      if (e.t === 'insert' && !this.s.blocks[e.b]) P('err', 'noblock', `${nm(e)}: нет блока «${e.b}»`, [e.id]);
    }
    /* рамка и штамп */
    if (sh)
      for (const e of E) {
        if (e.sys) continue;
        const b = this.bbox(e),
          I = sh.inner,
          S = sh.stamp;
        if (b[0] < I[0] - 0.01 || b[1] < I[1] - 0.01 || b[2] > I[2] + 0.01 || b[3] > I[3] + 0.01)
          P('err', 'frame', `${nm(e)} (${AC.TN[e.t]}) вылез за рамку листа`, [e.id], [b[0], b[1]]);
        else if (
          S &&
          boxHit(b, [S[0] + 0.05, S[1] + 0.05, S[2] - 0.05, S[3] - 0.05]) &&
          (this.segs(e).some((s) => {
            const f = flat([s]);
            return f.some((q, i) => i && segBox(f[i - 1], q, S, 0.05));
          }) ||
            this.texts(e).some((t) => boxHit(boxOf(lineBox(t)), S, -0.05)))
        )
          P('err', 'stamp', `${nm(e)} (${AC.TN[e.t]}) залез на штамп`, [e.id], [b[0], b[1]]);
      }
    /* тексты */
    const T = [];
    for (const e of E)
      for (const t of this.texts(e))
        if (t.s.trim()) {
          const k = 0.12 * t.h,
            R = mR(t.rot),
            q = lineBox({
              ...t,
              p: add(t.p, G.mVec(R, [k, k * 0.3])),
              w: Math.max(0.1, t.w - 2 * k),
              h: t.h - k * 0.6,
            });
          T.push({ e, t, q, b: boxOf(q) });
        }
    T.sort((x, y) => x.b[0] - y.b[0]);
    for (let i = 0; i < T.length; i++)
      for (let j = i + 1; j < T.length && T[j].b[0] < T[i].b[2]; j++)
        if (boxHit(T[i].b, T[j].b) && sat(T[i].q, T[j].q) && !(T[i].e.sys && T[j].e.sys))
          P(
            'err',
            'text2',
            `Текст «${cut(T[i].t.s)}» и «${cut(T[j].t.s)}» налезают друг на друга (${nm(T[i].e)}, ${nm(T[j].e)})`,
            [...new Set([T[i].e.id, T[j].e.id])],
            T[j].t.p,
          );
    const SG = [];
    for (const e of E)
      if (!['text', 'hatch'].includes(e.t) && !e.sys)
        for (const s of this.segs(e)) {
          const f = flat([s], 0.05);
          for (let i = 1; i < f.length; i++) SG.push({ e, a: f[i - 1], b: f[i], x: boxOf([f[i - 1], f[i]]) });
        }
    SG.sort((x, y) => x.x[0] - y.x[0]);
    const mx = SG.reduce((m, s) => Math.max(m, s.x[2] - s.x[0]), 0);
    const lo = (v) => {
      let a = 0,
        b = SG.length;
      while (a < b) {
        const m = (a + b) >> 1;
        if (SG[m].x[0] < v) a = m + 1;
        else b = m;
      }
      return a;
    };
    for (const t of T) {
      if (t.e.sys) continue;
      for (let i = lo(t.b[0] - mx); i < SG.length && SG[i].x[0] < t.b[2]; i++) {
        const s = SG[i];
        if ((s.e === t.e && ['dim', 'leader'].includes(t.e.t)) || !boxHit(s.x, t.b)) continue;
        if (sat(t.q, [s.a, s.b])) {
          P(
            'warn',
            'textline',
            `Линия ${nm(s.e)} (${AC.TN[s.e.t]}) проходит через текст «${cut(t.t.s)}» (${nm(t.e)})`,
            [...new Set([t.e.id, s.e.id])],
            t.t.p,
          );
          break;
        }
      }
    }
    /* текст поверх штриховки: число в стене или на заливке не прочитать */
    for (const e of E) {
      if (e.t !== 'hatch' || !e.loops) continue;
      const hb = this.bbox(e),
        near = T.filter((t) => !t.e.sys && boxHit(hb, t.b));
      if (!near.length) continue;
      const pts = e.loops.map((l) => AC.loopPts(l)),
        ang = e.pat === 'SOLID' ? [0] : AC.patAng(e),
        ln = ang.flatMap((g) => AC.hatchLines(pts, g, e.pat === 'SOLID' ? 0.8 : e.sp || 3));
      for (const t of near)
        if (ln.some((l) => boxHit(boxOf(l), t.b) && sat(t.q, l)))
          P(
            'warn',
            'texthatch',
            `Текст «${cut(t.t.s)}» (${nm(t.e)}) лежит на штриховке ${nm(e)}`,
            [...new Set([t.e.id, e.id])],
            t.t.p,
          );
    }
    const bad = {};
    for (const e of E)
      if (e.t === 'text' && !GH.some((h) => Math.abs(h - e.h) < 0.01))
        (bad[fnum(e.h)] = bad[fnum(e.h)] || []).push(e.id);
    for (const h in bad) P('info', 'gosth', `Высота текста ${h} не из ряда ГОСТ 2.304 (${bad[h].length} шт.)`, bad[h]);
    /* провода */
    const net = E.filter(
        (e) => this.s.layers[e.layer] && this.s.layers[e.layer].net && ['line', 'pline', 'arc'].includes(e.t),
      ),
      ins = E.filter((e) => e.t === 'insert' && this.pins(e).length);
    if (net.length || ins.length) {
      const NS = net.map((e) => ({ e, s: this.segs(e), b: this.bbox(e) })),
        IP = ins.map((e) => ({ e, p: this.pins(e), b: this.bbox(e) }));
      for (const { e, s } of NS) {
        if (e.closed || e.w) continue;
        /* толстая полилиния это шина, её концы свободны */ for (const p of [sPt(s[0], 0), sPt(s[s.length - 1], 1)]) {
          let d = Infinity,
            w = null;
          for (const o of NS)
            if (o.e !== e && p[0] > o.b[0] - 3 && p[0] < o.b[2] + 3 && p[1] > o.b[1] - 3 && p[1] < o.b[3] + 3)
              for (const g of o.s) {
                const n = sNear(g, p);
                if (n.d < d) {
                  d = n.d;
                  w = o.e;
                }
              }
          for (const o of IP)
            for (const q of o.p)
              if (dist(p, q) < d) {
                d = dist(p, q);
                w = o.e;
              }
          if (d > 0.01)
            for (const o of E) {
              if (o.t !== 'insert' || !boxHit(this.bbox(o), [p[0], p[1], p[0], p[1]], 3) || this.pins(o).length)
                continue;
              if (dist(o.p, p) < d) {
                d = dist(o.p, p);
                w = o;
              }
              for (const g of this.segs(o)) {
                const n = sNear(g, p);
                if (n.d < d) {
                  d = n.d;
                  w = o;
                }
              }
            }
          if (d > 0.01) {
            if (d < 2)
              P(
                'err',
                'gap',
                `Провод ${nm(e)} не дотянут на ${fnum(+d.toFixed(2))} мм до #${w.id} в точке ${fnum(rd(p[0] * AC.mOf(this)))}; ${fnum(rd(p[1] * AC.mOf(this)))}`,
                [e.id, w.id],
                p,
              );
            else
              P(
                'warn',
                'open',
                `Конец провода ${nm(e)} висит в воздухе в точке ${fnum(rd(p[0] * AC.mOf(this)))}; ${fnum(rd(p[1] * AC.mOf(this)))}`,
                [e.id],
                p,
              );
          }
        }
      }
      for (const { e, p } of IP)
        p.forEach((q, i) => {
          if (
            !NS.some((o) => boxHit(o.b, [q[0], q[1], q[0], q[1]], 0.1) && o.s.some((g) => sNear(g, q).d < 0.01)) &&
            !IP.some((o) => o.e !== e && o.p.some((z) => dist(z, q) < 0.01))
          )
            P(
              'warn',
              'pin',
              `${nm(e)} ${e.b}${e.at && e.at.ОБОЗН ? ' ' + e.at.ОБОЗН : ''}: вывод ${i + 1} никуда не подключён`,
              [e.id],
              q,
            );
        });
    }
    const w = { err: 0, warn: 1, info: 2 };
    return out.sort((a, b) => w[a.lv] - w[b.lv]);
  };
  const cut = (s) => (s.length > 24 ? s.slice(0, 23) + '…' : s);
  const segBox = (a, b, S, e) =>
    sat(
      [
        [S[0] + e, S[1] + e],
        [S[2] - e, S[1] + e],
        [S[2] - e, S[3] - e],
        [S[0] + e, S[3] - e],
      ],
      [a, b],
    );
  function sat(P, Q) {
    for (const R of [P, Q])
      for (let i = 0; i < R.length; i++) {
        const a = R[i],
          b = R[(i + 1) % R.length],
          n = [a[1] - b[1], b[0] - a[0]];
        let p0 = Infinity,
          p1 = -Infinity,
          q0 = Infinity,
          q1 = -Infinity;
        for (const p of P) {
          const v = dot(p, n);
          p0 = Math.min(p0, v);
          p1 = Math.max(p1, v);
        }
        for (const p of Q) {
          const v = dot(p, n);
          q0 = Math.min(q0, v);
          q1 = Math.max(q1, v);
        }
        if (p1 <= q0 + 1e-9 || q1 <= p0 + 1e-9) return false;
      }
    return true;
  }
  return AC;
});
