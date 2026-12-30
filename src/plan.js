/* AutoCraft: команды для планов. ROOM подпись комнаты с площадью, DIMCH цепочка размеров,
   WIRE провод с ровными углами, SPEC ведомость с плана. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./elec.js'));
  else factory(root.AutoCraft);
})(typeof self !== 'undefined' ? self : this, function (AC) {
  'use strict';
  const { cmd, Err, fnum } = AC,
    G = AC.G,
    { add, sub, mul, dot, dist, unit, near, rp, sNear, inter, L } = G,
    D2R = AC.D2R;
  const bad = (m) => {
    throw new Err(m);
  };
  const ICON = /^(SOCKET|SWITCH|LAMP|PANEL|JBOX)/,
    ONWALL = /^(SOCKET|SWITCH|PANEL|JBOX)/;

  cmd(
    'ROOM КОМНАТА ПОМЕЩЕНИЕ',
    'ROOM x,y "название" [num=номер] [h=3.5]',
    'подпись помещения: название и площадь, площадь программа считает сама по стенам; точка это середина подписи',
    function (a) {
      const p = a.pt('точка внутри комнаты'),
        s = a.str('название комнаты'),
        n = a.ks('num'),
        h = a.kn('h', 3.5),
        o = a.props(),
        M = AC.mOf(this),
        l = AC.trace(this, p, 1);
      if (!l) bad(`Вокруг точки ${AC.big(this, p)} нет замкнутых стен`);
      const S = AC.loopArea(l) * M * M,
        t = (q, z, w) => this.add({ layer: 'Текст', ...o, t: 'text', s: z, p: rp(q), h: w, al: 'mc' });
      return [
        t(add(p, [0, h * 0.9]), n === undefined ? s : `${n}. ${s}`, h),
        t(
          add(p, [0, -h * 0.9]),
          `${(S / 1e6).toFixed(2).replace('.', ',')} м²`,
          [10, 7, 5, 3.5, 2.5].find((v) => v < h - 0.01) || 2.5,
        ),
      ];
    },
    'Здание',
  );

  cmd(
    'DIMCH ЦЕПЬ ЦЕПОЧКА',
    'DIMCH p1 p2 p3 ... место [H|V] [total=1]',
    'цепочка размеров подряд через все точки, порядок точек любой; последняя точка это место размерной линии; total=1 добавляет вторым рядом общий размер',
    function (a, ctx) {
      const P = a.pts();
      let H = a.word('H', 'Г'),
        V = !H && a.word('V', 'В');
      const tot = a.kn('total', 0);
      if (P.length < 3) a.need('нужно минимум две точки и место размерной линии');
      const m = P.pop(),
        ex = (i) => {
          const v = P.map((q) => q[i]);
          return [Math.min(...v), Math.max(...v)];
        },
        X = ex(0),
        Y = ex(1);
      if (!H && !V) H = Math.max(X[0] - m[0], m[0] - X[1]) <= Math.max(Y[0] - m[1], m[1] - Y[1]);
      const i = H ? 0 : 1,
        Q = P.slice()
          .sort((p, q) => p[i] - q[i])
          .filter((q, k, l) => !k || Math.abs(q[i] - l[k - 1][i]) > 1e-6);
      if (Q.length < 2) a.need('все точки на одной линии, проверь H или V');
      const j = 1 - i,
        dir = m[j] >= (i ? X : Y)[0] + ((i ? X : Y)[1] - (i ? X : Y)[0]) / 2 ? 1 : -1,
        S = this.s.set,
        out = [],
        dim = (p, q, off) => {
          const w = m.slice();
          w[j] += off;
          const f = (z) => `${z[0]},${z[1]}`;
          out.push(...AC.sub(ctx, `DIM ${f(p)} ${f(q)} ${f(w)} ${H ? 'H' : 'V'}`));
        };
      for (let k = 1; k < Q.length; k++) dim(Q[k - 1], Q[k], 0);
      if (tot && Q.length > 2) dim(Q[0], Q[Q.length - 1], dir * Math.max(8, (S.dh || 2.5) * 3));
      return out;
    },
    'Размеры',
  );

  /* направление от стены у розетки, щита */
  const face = (e) => {
      const r = ((e.rot || 0) + 90) * D2R;
      return Math.abs(Math.cos(r)) > Math.abs(Math.sin(r)) ? 0 : 1;
    },
    /* провод доводим до края значка, а не до его середины */
    edge = (d, e, to) => {
      const u = unit(sub(to, e.p)),
        ray = L(e.p, add(e.p, mul(u, 60)));
      let t = 0;
      for (const s of d.segs(e)) {
        for (const x of inter(ray, s)) t = Math.max(t, dot(sub(x.p, e.p), u));
        if (s.k === 'l')
          for (const q of [s.a, s.b]) {
            const v = sub(q, e.p),
              k = dot(v, u);
            if (k > 0 && near(add(e.p, mul(u, k)), q, 0.05)) t = Math.max(t, k);
          }
      }
      return rp(add(e.p, mul(u, Math.min(t, dist(e.p, to)))));
    };
  cmd(
    'WIRE КАБЕЛЬ ПРОВОД ТРАССА',
    'WIRE от до [ещё ...] [cable="3×1,5"] [first=h|v] [straight=1]',
    'провод по плану: вместо точек можно имена или номера блоков, углы ровные, у розеток и щита выходит прямо от стены, на краю значка останавливается; cable кладёт на свой слой «Провода 3×1,5», чтобы SPEC посчитал метры по сечениям; straight=1 не добавляет углы',
    function (a) {
      const N = [];
      while (a.more) {
        if (a.isSel())
          for (const i of a.sel()) {
            const e = this.byId(i);
            if (e.t !== 'insert') a.need(`#${i} это не блок. Дай блок или точку`);
            N.push({ e, p: e.p });
          }
        else if (a.isPt()) {
          // точка вставки значка это и есть сам значок
          const p = a.pt(),
            e = this.ents.find((q) => q.t === 'insert' && ICON.test(q.b) && near(q.p, p, 0.02));
          N.push(e ? { e, p: e.p } : { p });
        } else break;
      }
      if (N.length < 2) a.need('нужно минимум два места');
      const cab = a.ks('cable'),
        first = (a.ks('first', '') || '').toLowerCase(),
        str = a.kn('straight', 0),
        o = a.props();
      let layer = o.layer || 'Провода';
      if (cab !== undefined) {
        const c = String(cab)
          .trim()
          .replace(/(\d)\s*[xXхХ*]\s*(\d)/g, '$1×$2')
          .replace(/(\d)\.(\d)/g, '$1,$2');
        layer = 'Провода ' + c;
        if (!this.s.layers[layer]) {
          const cur = this.s.cur;
          this.layer(layer);
          const k = Object.keys(this.s.layers).filter((n) => /^Провода /.test(n)).length;
          this.s.layers = {
            ...this.s.layers,
            [layer]: {
              ...this.s.layers['Провода'],
              on: true,
              lock: false,
              net: true,
              color: [150, 30, 200, 130, 40, 6][(k - 1) % 6],
            },
          };
          this.s.cur = cur;
        }
      }
      /* точка на стыке двух блоков без излома даёт отдельные линии: так видно, где провод заходит в значок */
      const out = [];
      let run = [];
      const flush = () => {
        const q = run.filter((z, i) => !i || !near(z, run[i - 1], 1e-4));
        const r = q.filter((z, i) => {
          if (!i || i === q.length - 1) return true;
          const u = sub(z, q[i - 1]),
            v = sub(q[i + 1], z);
          return Math.abs(u[0] * v[1] - u[1] * v[0]) > 1e-6;
        });
        if (r.length > 1) out.push(this.add({ ...o, layer, t: 'pline', p: r.map(rp), closed: false }));
        run = [];
      };
      for (let i = 1; i < N.length; i++) {
        const s = N[i - 1],
          t = N[i],
          A = s.p,
          B = t.p,
          dx = Math.abs(A[0] - B[0]),
          dy = Math.abs(A[1] - B[1]);
        if (near(A, B, 1e-6)) a.need('две точки подряд совпадают');
        let mid = [];
        const fa = s.e && ONWALL.test(s.e.b) ? face(s.e) : -1,
          fb = t.e && ONWALL.test(t.e.b) ? face(t.e) : -1;
        // розетки в ряд на одной стене: линия идёт перед стеной, а не внутри неё
        if (!str)
          if ((dx > 1e-4 && dy > 1e-4) || (fa >= 0 && fa === fb && (fa ? dy : dx) <= 1e-4)) {
            let f = fa >= 0 ? fa : fb >= 0 ? 1 - fb : first === 'v' ? 1 : 0;
            if (fa >= 0 && fa === fb) {
              // оба выхода в одну сторону: два поворота
              const n = [Math.cos(((s.e.rot || 0) + 90) * D2R), Math.sin(((s.e.rot || 0) + 90) * D2R)],
                nb = [Math.cos(((t.e.rot || 0) + 90) * D2R), Math.sin(((t.e.rot || 0) + 90) * D2R)],
                c =
                  dot(n, nb) > 0
                    ? (n[f] > 0 ? Math.max(A[f], B[f]) : Math.min(A[f], B[f])) + n[f] * 10
                    : (A[f] + B[f]) / 2,
                g = (z) => {
                  const q = z.slice(0, 2);
                  q[f] = c;
                  return q;
                };
              mid = [g(A), g(B)];
            } else mid = [f ? [A[0], B[1]] : [B[0], A[1]]];
          }
        const line = [A.slice(0, 2), ...mid, B.slice(0, 2)];
        if (s.e) {
          flush();
          line[0] = edge(this, s.e, line[1]);
        }
        if (t.e) line[line.length - 1] = edge(this, t.e, line[line.length - 2]);
        run.push(...(run.length ? line.slice(1) : line));
        if (t.e) flush();
      }
      flush();
      if (!out.length) a.need('блоки стоят вплотную, провод не нужен');
      return out;
    },
    'Электрика',
  );

  /* ───────── Ведомость с плана ───────── */
  const NAME = {
    SOCKET: 'Розетка с заземлением, 16 А',
    SOCKET2: 'Розетка двойная с заземлением, 16 А',
    SOCKET44: 'Розетка с заземлением, 16 А, IP44',
    SWITCH: 'Выключатель одноклавишный',
    SWITCH2: 'Выключатель двухклавишный',
    SWITCH3: 'Выключатель трёхклавишный',
    SWITCH44: 'Выключатель одноклавишный, IP44',
    SWITCHP: 'Выключатель проходной одноклавишный',
    LAMP: 'Светильник потолочный',
    LAMPL: 'Светильник линейный светодиодный',
    PANEL: 'Щит распределительный',
    JBOX: 'Коробка распределительная',
  };
  const len = (d, e) => d.segs(e).reduce((s, g) => s + (g.k === 'l' ? dist(g.a, g.b) : Math.abs(g.r * g.w)), 0);
  /* k запас на кабель, drop метров спуска на каждый конец у стены */
  function spec(d, o = {}) {
    const M = AC.mOf(d),
      k = o.k || 1,
      drop = o.drop || 0;
    if (M < 5) bad('Ведомость считается по плану с масштабом. Поставь SET m=100 или m=50');
    const E = d.ents.filter((e) => d.style(e).on),
      icons = E.filter((e) => e.t === 'insert' && ONWALL.test(e.b)),
      cnt = new Map(),
      put = (sec, n, u, q) => {
        const id = sec + '|' + n;
        cnt.set(id, { sec, name: n, unit: u, qty: ((cnt.get(id) || {}).qty || 0) + q });
      };
    let ends = 0;
    for (const b of Object.keys(NAME)) {
      const q = E.filter((e) => e.t === 'insert' && e.b === b).length;
      if (q) put('Электроустановочные изделия и светильники', NAME[b], 'шт.', q);
    }
    for (const e of E) {
      if (!/^Провода/.test(e.layer) || (e.t !== 'pline' && e.t !== 'line')) continue;
      // в DXF запятая в имени слоя запрещена и приходит как _
      const c = e.layer
          .slice(8)
          .trim()
          .replace(/(\d)_(\d)/g, '$1,$2'),
        nm = !c
          ? 'Кабель силовой, сечение не указано'
          : /[а-яёa-z]/i.test(c)
            ? `Кабель ${c}`
            : `Кабель ВВГнг(А)-LS ${c}`,
        s = d.segs(e);
      let v = (len(d, e) * M) / 1000;
      if (drop)
        for (const q of [s[0].a, s[s.length - 1].b])
          if (icons.some((i) => dist(i.p, q) < 12 && d.segs(i).some((g) => sNear(g, q).d < 0.05)))
            ((v += drop), ends++);
      put('Кабели', nm, 'м', v * k);
    }
    for (const e of E) {
      const m = e.t === 'insert' && /^(ДВЕРЬ2?|ОКНО|ВОРОТА)_/.exec(e.b);
      if (!m) continue;
      const j = d.s.blocks[e.b].ents.find((q) => q.t === 'line' && near([q.a[0], 0], [q.b[0], 0], 1e-7));
      const w = j ? Math.round(Math.abs(j.a[0]) * 2 * M) : 0,
        n = { ДВЕРЬ: 'Дверь', ДВЕРЬ2: 'Дверь двустворчатая', ОКНО: 'Окно', ВОРОТА: 'Ворота подъёмные' }[m[1]];
      put('Двери, окна, ворота', `${n}, ширина ${w} мм`, 'шт.', 1);
    }
    const rows = [...cnt.values()].map((x) => ({ ...x, qty: x.unit === 'м' ? Math.ceil(x.qty - 1e-6) : x.qty }));
    if (!rows.length) bad('На плане нечего считать: нет розеток, светильников, проводов, дверей и окон');
    return { name: '', rows, k, drop, ends };
  }
  const only = (r, what) => {
    const w = what === 'el' ? r.filter((x) => x.sec !== 'Двери, окна, ворота') : r;
    if (!w.length) bad('На плане нет электрики');
    return w;
  };
  cmd(
    'SPEC ВЕДОМОСТЬ СПЕЦИФИКАЦИЯ',
    'SPEC [x,y] [k=1.1] [drop=м] [what=el|all]',
    'посчитать с плана розетки, светильники, метры кабеля, двери и окна; с точкой чертит таблицу от этого левого верхнего угла (ширина 145 мм листа), без точки только пишет в ответ. k запас кабеля, drop метры спуска на каждый конец у стены, what=el только электрика',
    function (a, ctx) {
      const p = a.isPt() ? a.pt() : null,
        k = a.kn('k', 1.1),
        drop = a.kn('drop', 0),
        what = a.ks('what', 'all');
      if (!(k >= 1 && k <= 3)) a.need('k от 1 до 3, например 1.1');
      if (!(drop >= 0)) a.need('drop не меньше нуля');
      this.s.spec = { k, drop, what }; // PST и CSV считают так же, как таблица на листе
      const R = spec(this, { k, drop }),
        W = only(R.rows, what);
      ctx.log.push(...W.map((x) => `${x.name}: ${fnum(x.qty)} ${x.unit}`));
      if (W.some((x) => x.unit === 'м'))
        ctx.log.push(
          `Кабель: запас ${fnum((k - 1) * 100)} %${drop ? `, спуски по ${fnum(drop)} м, концов ${R.ends}` : ', спуски к розеткам и выключателям не учтены, задай drop='}`,
        );
      if (!p) return [];
      const D = [
        ['Поз.', 'Наименование', 'Ед.', 'Кол.'],
        ...W.map((x, i) => [String(i + 1), x.name, x.unit, fnum(x.qty)]),
      ];
      return AC.sub(
        ctx,
        `TABLE ${p[0]},${p[1]} data=${JSON.stringify(D).replace(/\{/g, '{{')} cols=[12,95,18,20] rowh=7 al="clcc"`,
      );
    },
    'Электрика',
  );
  AC.plan = {
    spec,
    /* в том же виде, в каком PST получает щит */
    list: (d, o) => {
      o = { k: 1.1, ...(d.s.spec || {}), ...o };
      const R = spec(d, o);
      return {
        name: (o && o.name) || 'План',
        title: (o && o.name) || 'Ведомость с плана',
        spec: only(R.rows, o.what).map((x) => ({ ...x, type: '', note: '' })),
      };
    },
  };

  /* розетка за открытой дверью или в проёме */
  const check0 = AC.Doc.prototype.check;
  AC.Doc.prototype.check = function () {
    const out = check0.call(this),
      E = this.ents.filter((e) => e.t === 'insert' && this.style(e).on),
      op = E.filter((e) => /^(ДВЕРЬ2?|ОКНО|ВОРОТА)_/.test(e.b));
    if (op.length)
      for (const e of E) {
        if (!ONWALL.test(e.b)) continue;
        const b = this.bbox(e);
        for (const o of op) {
          const q = this.bbox(o);
          if (b[0] > q[2] || b[2] < q[0] || b[1] > q[3] || b[3] < q[1]) continue;
          const so = this.segs(o);
          if (!this.segs(e).some((s) => so.some((g) => inter(s, g).length))) continue;
          out.push({
            lv: 'warn',
            code: 'door',
            msg: `#${e.id} ${(AC.BNAME[e.b] || e.b).toLowerCase()} попадает на ${/^Д/.test(o.b) ? 'дверь' : /^О/.test(o.b) ? 'окно' : 'ворота'} #${o.id}, сдвинь`,
            ids: [e.id, o.id],
            at: e.p,
          });
          break;
        }
      }
    return out;
  };
  return AC;
});
