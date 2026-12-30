/* AutoCraft: ядро. Геометрия, документ, язык команд. Без зависимостей, работает в браузере и в Node. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./font.js'));
  else root.AutoCraft = factory(root.ACFont);
})(typeof self !== 'undefined' ? self : this, function (FONT) {
  'use strict';
  const AC = { version: '1.8.0' };
  const PI = Math.PI,
    TAU = 2 * PI,
    D2R = PI / 180,
    EPS = 1e-6;

  /* ───────── Геометрия ───────── */
  const add = (a, b) => [a[0] + b[0], a[1] + b[1]],
    sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
  const mul = (a, k) => [a[0] * k, a[1] * k],
    dot = (a, b) => a[0] * b[0] + a[1] * b[1],
    crs = (a, b) => a[0] * b[1] - a[1] * b[0];
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]),
    mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const ang = (v) => Math.atan2(v[1], v[0]),
    pol = (c, r, a) => [c[0] + r * Math.cos(a), c[1] + r * Math.sin(a)];
  const norm = (a) => ((a % TAU) + TAU) % TAU,
    near = (a, b, e = 1e-4) => dist(a, b) < e;
  const rd = (v) => {
      const r = Math.round(v * 1e6) / 1e6;
      return Object.is(r, -0) ? 0 : r;
    },
    rp = (p) => [rd(p[0]), rd(p[1])];
  const unit = (v) => {
    const l = Math.hypot(v[0], v[1]) || 1;
    return [v[0] / l, v[1] / l];
  };

  // Отрезок пути: {k:'l',a,b} или {k:'a',c,r,s,w} (s начальный угол, w размах со знаком, радианы)
  const L = (a, b) => ({ k: 'l', a, b }),
    A = (c, r, s, w) => ({ k: 'a', c, r, s, w });
  const sPt = (s, t) =>
    s.k === 'l' ? [s.a[0] + (s.b[0] - s.a[0]) * t, s.a[1] + (s.b[1] - s.a[1]) * t] : pol(s.c, s.r, s.s + s.w * t);
  const sLen = (s) => (s.k === 'l' ? dist(s.a, s.b) : Math.abs(s.w) * s.r);
  const sRev = (s) => (s.k === 'l' ? L(s.b, s.a) : A(s.c, s.r, s.s + s.w, -s.w));
  const sSub = (s, t0, t1) => (s.k === 'l' ? L(sPt(s, t0), sPt(s, t1)) : A(s.c, s.r, s.s + s.w * t0, s.w * (t1 - t0)));
  function sPar(s, p) {
    // параметр ближайшей точки, без ограничения концами
    if (s.k === 'l') {
      const d = sub(s.b, s.a),
        q = dot(d, d);
      return q < 1e-18 ? 0 : dot(sub(p, s.a), d) / q;
    }
    const sg = Math.sign(s.w) || 1,
      full = Math.abs(s.w);
    let a = norm((ang(sub(p, s.c)) - s.s) * sg);
    if (a > full && a - full > TAU - a) a -= TAU; // ближе к началу
    return a / full;
  }
  function sNear(s, p) {
    let t = sPar(s, p);
    if (s.k === 'a' && Math.abs(s.w) < TAU - 1e-9 && (t < 0 || t > 1))
      t = dist(p, sPt(s, 0)) < dist(p, sPt(s, 1)) ? 0 : 1;
    t = Math.max(0, Math.min(1, t));
    const q = sPt(s, t);
    return { t, p: q, d: dist(p, q) };
  }
  function inter(s1, s2, x1, x2) {
    // пересечения; x1/x2: разрешить продолжение
    const pts = [];
    if (s1.k === 'l' && s2.k === 'l') {
      const d1 = sub(s1.b, s1.a),
        d2 = sub(s2.b, s2.a),
        den = crs(d1, d2);
      if (Math.abs(den) > 1e-12 * (Math.hypot(...d1) * Math.hypot(...d2) + 1e-12)) {
        const t = crs(sub(s2.a, s1.a), d2) / den;
        pts.push(sPt(s1, t));
      }
    } else if (s1.k === 'a' && s2.k === 'a') {
      const d = dist(s1.c, s2.c),
        r1 = s1.r,
        r2 = s2.r;
      if (d > 1e-9 && d <= r1 + r2 + 1e-7 && d >= Math.abs(r1 - r2) - 1e-7) {
        const a = (d * d + r1 * r1 - r2 * r2) / (2 * d),
          h = Math.sqrt(Math.max(0, r1 * r1 - a * a)),
          u = unit(sub(s2.c, s1.c)),
          m = add(s1.c, mul(u, a));
        pts.push([m[0] - u[1] * h, m[1] + u[0] * h]);
        if (h > 1e-6) pts.push([m[0] + u[1] * h, m[1] - u[0] * h]);
      }
    } else {
      const l = s1.k === 'l' ? s1 : s2,
        c = s1.k === 'l' ? s2 : s1,
        u = unit(sub(l.b, l.a)),
        w = sub(c.c, l.a),
        f = add(l.a, mul(u, dot(w, u))),
        h = dist(f, c.c);
      if (h <= c.r + 1e-7) {
        const k = Math.sqrt(Math.max(0, c.r * c.r - h * h));
        pts.push(add(f, mul(u, k)));
        if (k > 1e-6) pts.push(sub(f, mul(u, k)));
      }
    }
    const out = [];
    for (const p of pts) {
      const t1 = sPar(s1, p),
        t2 = sPar(s2, p),
        e1 = 1e-5 / (sLen(s1) || 1),
        e2 = 1e-5 / (sLen(s2) || 1);
      if ((x1 || (t1 >= -e1 && t1 <= 1 + e1)) && (x2 || (t2 >= -e2 && t2 <= 1 + e2))) out.push({ p, t1, t2 });
    }
    return out;
  }
  const bulgeSeg = (p, q, b) => {
    if (!b || Math.abs(b) < 1e-9) return L([p[0], p[1]], [q[0], q[1]]);
    const k = (1 - b * b) / (4 * b),
      c = [(p[0] + q[0]) / 2 - (q[1] - p[1]) * k, (p[1] + q[1]) / 2 + (q[0] - p[0]) * k];
    return A(c, dist(c, p), ang(sub(p, c)), 4 * Math.atan(b));
  };
  const segBulge = (s) => (s.k === 'a' ? Math.tan(s.w / 4) : 0);
  function arc3(a, b, c) {
    const d = 2 * (a[0] * (b[1] - c[1]) + b[0] * (c[1] - a[1]) + c[0] * (a[1] - b[1]));
    if (Math.abs(d) < 1e-9) return null;
    const q = (p) => p[0] * p[0] + p[1] * p[1];
    const o = [
      (q(a) * (b[1] - c[1]) + q(b) * (c[1] - a[1]) + q(c) * (a[1] - b[1])) / d,
      (q(a) * (c[0] - b[0]) + q(b) * (a[0] - c[0]) + q(c) * (b[0] - a[0])) / d,
    ];
    const s = ang(sub(a, o)),
      m = norm(ang(sub(b, o)) - s),
      e = norm(ang(sub(c, o)) - s);
    return A(o, dist(o, a), s, m < e ? e : e - TAU);
  }
  const arcN = (r, w, tol = 0.01) =>
    Math.max(2, Math.ceil(Math.abs(w) / Math.min(0.35, 2 * Math.acos(Math.max(0.5, 1 - tol / Math.max(r, tol))))));
  function flat(segs, tol) {
    const out = [];
    for (const s of segs) {
      if (!out.length) out.push(sPt(s, 0));
      if (s.k === 'l') out.push(s.b);
      else {
        const n = arcN(s.r, s.w, tol);
        for (let i = 1; i <= n; i++) out.push(sPt(s, i / n));
      }
    }
    return out;
  }
  const inPoly = (p, loop) => {
    let c = false;
    for (let i = 0, j = loop.length - 1; i < loop.length; j = i++) {
      const a = loop[i],
        b = loop[j];
      if (a[1] > p[1] !== b[1] > p[1] && p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]) c = !c;
    }
    return c;
  };
  const area = (l) => {
    let s = 0;
    for (let i = 0, j = l.length - 1; i < l.length; j = i++) s += crs(l[j], l[i]);
    return s / 2;
  };
  const boxOf = (pts) => {
    let a = Infinity,
      b = Infinity,
      c = -Infinity,
      d = -Infinity;
    for (const p of pts) {
      if (p[0] < a) a = p[0];
      if (p[0] > c) c = p[0];
      if (p[1] < b) b = p[1];
      if (p[1] > d) d = p[1];
    }
    return [a, b, c, d];
  };
  const boxU = (a, b) => [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])];
  const boxHit = (a, b, e = 0) => a[0] <= b[2] + e && b[0] <= a[2] + e && a[1] <= b[3] + e && b[1] <= a[3] + e;
  // Матрица [a,b,c,d,e,f]: x'=a*x+c*y+e, y'=b*x+d*y+f
  const mMul = (m, n) => [
    m[0] * n[0] + m[2] * n[1],
    m[1] * n[0] + m[3] * n[1],
    m[0] * n[2] + m[2] * n[3],
    m[1] * n[2] + m[3] * n[3],
    m[0] * n[4] + m[2] * n[5] + m[4],
    m[1] * n[4] + m[3] * n[5] + m[5],
  ];
  const mPt = (m, p) => [m[0] * p[0] + m[2] * p[1] + m[4], m[1] * p[0] + m[3] * p[1] + m[5]],
    mVec = (m, v) => [m[0] * v[0] + m[2] * v[1], m[1] * v[0] + m[3] * v[1]];
  const mT = (x, y) => [1, 0, 0, 1, x, y],
    mS = (x, y) => [x, 0, 0, y, 0, 0],
    mR = (d) => {
      const r = d * D2R,
        q = Math.abs(d % 90) < 1e-9,
        c = q ? Math.round(Math.cos(r)) : Math.cos(r),
        s = q ? Math.round(Math.sin(r)) : Math.sin(r);
      return [c, s, -s, c, 0, 0];
    };
  const about = (p, m) => mMul(mT(p[0], p[1]), mMul(m, mT(-p[0], -p[1])));
  const mMir = (a, b) => {
    const u = unit(sub(b, a)),
      c = u[0] * u[0] - u[1] * u[1],
      s = 2 * u[0] * u[1];
    return about(a, [c, s, s, -c, 0, 0]);
  };

  /* ───────── Шрифт ───────── */
  const ALIAS = {
    '−': '-',
    '“': '"',
    '”': '"',
    '„': '"',
    '‘': "'",
    '’': "'",
    '‚': "'",
    '∆': 'Δ',
    '△': 'Δ',
    '∑': 'Σ',
    '⌀': 'Ø',
    '∅': 'Ø',
    '\u00a0': ' ',
    '\u202f': ' ',
    '‑': '-',
  };
  const EXTRA = {
    '√': [1500, 'M0 640L150 700L420 200L760 1700H1500V1600H840L450 0H400L130 560L30 520Z'],
    '→': [1700, 'M100 700H1150V480L1600 750L1150 1020V800H100Z'],
    '…': [1200, 'M100 0H250V150H100ZM500 0H650V150H500ZM900 0H1050V150H900Z'],
    '□': [1300, 'M100 0H1200V1100H100ZM200 100V1000H1100V100Z'],
  };
  const glyph = (ch) => FONT.g[ALIAS[ch] || ch] || EXTRA[ch] || EXTRA['□'];
  const spec = (s) =>
    String(s)
      .replace(/%%[cC]/g, 'Ø')
      .replace(/%%[dD]/g, '°')
      .replace(/%%[pP]/g, '±');
  const textW = (s, h, wf = 1) => {
    let w = 0;
    for (const c of spec(s)) w += glyph(c)[0];
    return (w / FONT.cap) * h * wf;
  };
  const loopCache = new Map();
  function glyphLoops(ch) {
    // контуры буквы в единицах шрифта
    const key = ALIAS[ch] || ch;
    if (loopCache.has(key)) return loopCache.get(key);
    const d = glyph(ch)[1],
      tk = d.match(/[MLHVQCZ]|-?\d+/g) || [],
      out = [];
    let cur = null,
      x = 0,
      y = 0,
      i = 0,
      c = '';
    const n = () => +tk[i++];
    while (i < tk.length) {
      if (/[A-Z]/.test(tk[i])) c = tk[i++];
      if (c === 'M') {
        x = n();
        y = n();
        cur = [[x, y]];
        out.push(cur);
        c = 'L';
      } else if (c === 'L') {
        x = n();
        y = n();
        cur.push([x, y]);
      } else if (c === 'H') {
        x = n();
        cur.push([x, y]);
      } else if (c === 'V') {
        y = n();
        cur.push([x, y]);
      } else if (c === 'Q') {
        const a = n(),
          b = n(),
          X = n(),
          Y = n();
        for (let k = 1; k <= 5; k++) {
          const t = k / 5,
            u = 1 - t;
          cur.push([u * u * x + 2 * u * t * a + t * t * X, u * u * y + 2 * u * t * b + t * t * Y]);
        }
        x = X;
        y = Y;
      } else if (c === 'Z') {
        x = cur[0][0];
        y = cur[0][1];
      }
    }
    loopCache.set(key, out);
    return out;
  }
  const boxCache = new Map();
  function inkX(ch) {
    if (!boxCache.has(ch)) {
      let a = Infinity,
        b = -Infinity;
      for (const l of glyphLoops(ch))
        for (const q of l) {
          a = Math.min(a, q[0]);
          b = Math.max(b, q[0]);
        }
      boxCache.set(ch, a < b ? [a, b] : null);
    }
    return boxCache.get(ch);
  }
  // Буквы наклонены на 15°, поэтому середина надписи и середина её ширины не совпадают.
  // Возвращает сдвиг, после которого видимая часть надписи стоит ровно по центру.
  function inkShift(s, h, wf = 1) {
    let x = 0,
      a = Infinity,
      b = -Infinity;
    for (const c of spec(s)) {
      const k = c.trim() && inkX(c);
      if (k) {
        a = Math.min(a, x + k[0]);
        b = Math.max(b, x + k[1]);
      }
      x += glyph(c)[0];
    }
    return a < b ? ((x - a - b) / 2 / FONT.cap) * h * wf : 0;
  }
  function textLines(e) {
    // строки текста с опорными точками слева на базовой линии
    const ls = spec(e.s).split('\n'),
      h = e.h,
      al = e.al || 'bl',
      wf = e.wf || 1,
      step = h * 1.6,
      H = h + step * (ls.length - 1),
      R = mR(e.rot || 0);
    let y0 = al[0] === 't' ? -h : al[0] === 'm' ? H / 2 - h : H - h;
    return ls.map((s, i) => {
      const w = textW(s, h, wf),
        x = al[1] === 'c' ? -w / 2 + inkShift(s, h, wf) : al[1] === 'r' ? -w : 0;
      return { s, w, h, wf, rot: e.rot || 0, p: add(e.p, mVec(R, [x, y0 - i * step])) };
    });
  }
  const lineBox = (l) => {
    const R = mR(l.rot);
    return [
      [0, 0],
      [l.w, 0],
      [l.w, l.h],
      [0, l.h],
    ].map((q) => add(l.p, mVec(R, q)));
  };
  function wrapText(s, w, h, wf = 1) {
    const out = [];
    for (const par of String(s).split('\n')) {
      let cur = '';
      for (const word of par.split(/ +/)) {
        const t = cur ? cur + ' ' + word : word;
        if (cur && textW(t, h, wf) > w) {
          out.push(cur);
          cur = word;
        } else cur = t;
      }
      out.push(cur);
    }
    return out;
  }

  /* ───────── Слои и типы линий ───────── */
  const LT = {
    CONTINUOUS: [],
    DASHED: [5, -1.5],
    CENTER: [12, -1.5, 1, -1.5],
    PHANTOM: [14, -1.5, 1, -1.5, 1, -1.5],
    DOT: [0.5, -1.5],
  };
  const LTN = {
    СПЛОШНАЯ: 'CONTINUOUS',
    ШТРИХОВАЯ: 'DASHED',
    ОСЕВАЯ: 'CENTER',
    ШТРИХПУНКТИР: 'CENTER',
    ДВЕТОЧКИ: 'PHANTOM',
    ТОЧЕЧНАЯ: 'DOT',
  };
  const LAYERS = {
    0: [7, 0.25],
    Основная: [7, 0.6],
    Тонкая: [7, 0.25],
    Осевая: [1, 0.25, 'CENTER'],
    Невидимая: [8, 0.35, 'DASHED'],
    Размеры: [5, 0.25],
    Текст: [7, 0.25],
    Штриховка: [8, 0.18],
    Шины: [1, 1.2, , 1],
    Провода: [150, 0.4, , 1],
    Аппараты: [7, 0.4],
    Рамка: [7, 0.6],
    Таблица: [7, 0.25],
    Стены: [7, 0.5],
    Колонны: [7, 0.5],
    Проёмы: [7, 0.25],
  };
  const mkLayer = (n) => {
    const [color, lw, lt, net] = LAYERS[n] || [7, 0.25];
    return { color, lw, lt: lt || 'CONTINUOUS', on: true, lock: false, net: !!net };
  };
  const mkLayers = () => Object.fromEntries(Object.keys(LAYERS).map((n) => [n, mkLayer(n)]));

  class Err extends Error {}
  const fail = (m) => {
    throw new Err(m);
  };
  const fnum = (v, nd) => {
    if (typeof v !== 'number') return String(v);
    let s = nd === undefined ? String(+v.toFixed(3)) : v.toFixed(nd);
    return s.replace('.', ',');
  };

  /* ───────── Выражения ───────── */
  const ID = /^[\p{L}_][\p{L}\p{N}_]*/u;
  const FN = {
    sin: (x) => Math.sin(x * D2R),
    cos: (x) => Math.cos(x * D2R),
    tan: (x) => Math.tan(x * D2R),
    asin: (x) => Math.asin(x) / D2R,
    acos: (x) => Math.acos(x) / D2R,
    atan: (x) => Math.atan(x) / D2R,
    atan2: (y, x) => Math.atan2(y, x) / D2R,
    sqrt: Math.sqrt,
    abs: Math.abs,
    min: Math.min,
    max: Math.max,
    floor: Math.floor,
    ceil: Math.ceil,
    round: (x, n = 0) => Math.round(x * 10 ** n) / 10 ** n,
    ln: Math.log,
    len: (x) => x.length,
    sum: (a) => a.reduce((x, y) => x + y, 0),
    str: (x, n) => fnum(x, n),
    num: (x) => +String(x).replace(',', '.'),
    tw: (s, h) => textW(s, h),
  };
  function evalExpr(src, scope) {
    let i = 0;
    const s = src;
    const ws = () => {
      while (/\s/.test(s[i] || '')) i++;
    };
    const bad = (m) => fail(`${m} в выражении «${src}»`);
    const OPS = [['||'], ['&&'], ['==', '!=', '<=', '>=', '<', '>'], ['+', '-'], ['*', '/', '%'], ['^']];
    function bin(l) {
      if (l === OPS.length) return un();
      let a = bin(l + 1);
      for (;;) {
        ws();
        const op = OPS[l].find((o) => s.startsWith(o, i));
        if (!op) return a;
        i += op.length;
        const b = l === 5 ? bin(5) : bin(l + 1);
        if ('-*/%^'.includes(op) && (typeof a !== 'number' || typeof b !== 'number'))
          bad(`Знак «${op}» работает только с числами`);
        a =
          op === '+'
            ? typeof a === 'number' && typeof b === 'number'
              ? a + b
              : Array.isArray(a) && Array.isArray(b)
                ? a.concat(b)
                : (typeof a === 'number' ? fnum(a) : a) + (typeof b === 'number' ? fnum(b) : b)
            : op === '-'
              ? a - b
              : op === '*'
                ? a * b
                : op === '/'
                  ? b === 0
                    ? bad('Деление на ноль')
                    : a / b
                  : op === '%'
                    ? ((a % b) + b) % b
                    : op === '^'
                      ? a ** b
                      : op === '=='
                        ? a === b
                        : op === '!='
                          ? a !== b
                          : op === '<'
                            ? a < b
                            : op === '>'
                              ? a > b
                              : op === '<='
                                ? a <= b
                                : op === '>='
                                  ? a >= b
                                  : op === '&&'
                                    ? a && b
                                    : a || b;
      }
    }
    function un() {
      ws();
      if (s[i] === '-') {
        i++;
        const v = bin(5);
        if (typeof v !== 'number') bad('Минус работает только с числами');
        return -v;
      }
      if (s[i] === '+') {
        i++;
        return un();
      }
      if (s[i] === '!') {
        i++;
        return !un();
      }
      return post();
    }
    function list(end) {
      const o = [];
      ws();
      while (s[i] !== end) {
        if (i >= s.length) bad(`Не закрыта скобка «${end}»`);
        o.push(bin(0));
        ws();
        if (s[i] === ',') {
          i++;
          ws();
        } else if (s[i] !== end) bad(`Ожидалась «${end}»`);
      }
      i++;
      return o;
    }
    function post() {
      let v;
      const c = s[i],
        m = /^(\d+\.?\d*|\.\d+)(e[-+]?\d+)?/i.exec(s.slice(i));
      if (m) {
        i += m[0].length;
        v = +m[0];
      } else if (c === '(') {
        i++;
        v = bin(0);
        ws();
        if (s[i++] !== ')') bad('Не закрыта скобка');
      } else if (c === '[') {
        i++;
        v = list(']');
      } else if (c === '"' || c === "'") {
        let j = i + 1,
          q = '';
        while (j < s.length && s[j] !== c) {
          if (s[j] === '\\' && j + 1 < s.length) {
            j++;
            q += s[j] === 'n' ? '\n' : s[j];
          } else q += s[j];
          j++;
        }
        if (j >= s.length) bad('Не закрыта кавычка');
        i = j + 1;
        v = interp(q, scope);
      } else {
        const w = ID.exec(s.slice(i));
        if (!w) bad(i >= s.length ? 'Неожиданный конец' : `Непонятный символ «${c}»`);
        i += w[0].length;
        const n = w[0];
        ws();
        if (s[i] === '(') {
          const f = FN[n] || bad(`Нет функции «${n}»`);
          i++;
          v = f(...list(')'));
          if (typeof v === 'number' && !isFinite(v)) bad('Получилось не число');
        } else if (n === 'pi') v = PI;
        else if (n === 'true') v = true;
        else if (n === 'false') v = false;
        else {
          v = scope.get(n);
          if (v === undefined) bad(`Не задана переменная «${n}»`);
        }
      }
      for (;;) {
        ws();
        if (s[i] === '[') {
          i++;
          const k = bin(0);
          ws();
          if (s[i++] !== ']') bad('Не закрыта «]»');
          if (v == null || v[k] === undefined) bad(`Нет элемента [${k}] (счёт с нуля, всего ${v && v.length})`);
          v = v[k];
        } else return v;
      }
    }
    const v = bin(0);
    ws();
    if (i < s.length) bad(`Лишнее «${s.slice(i)}»`);
    return v;
  }
  function interp(s, scope) {
    return s.replace(/\{\{|\}\}|\{([^{}]+)\}/g, (m, e) => {
      if (m === '{{') return '{';
      if (m === '}}') return '}';
      const k = /^(.*):(\d)$/.exec(e);
      return k ? fnum(evalExpr(k[1], scope), +k[2]) : fnum(evalExpr(e, scope));
    });
  }
  class Scope {
    constructor(up) {
      this.v = new Map();
      this.up = up;
    }
    get(n) {
      return this.v.has(n) ? this.v.get(n) : this.up ? this.up.get(n) : undefined;
    }
    has(n) {
      return this.v.has(n) || !!(this.up && this.up.has(n));
    }
    set(n, x) {
      let s = this;
      while (s && !s.v.has(n)) s = s.up;
      (s || this).v.set(n, x);
    }
    own(n, x) {
      this.v.set(n, x);
    }
  }

  /* ───────── Разбор строк ───────── */
  function tokenize(line) {
    const out = [];
    let i = 0;
    while (i < line.length) {
      if (/\s/.test(line[i])) {
        i++;
        continue;
      }
      let j = i,
        dep = 0,
        q = '';
      while (j < line.length && (dep > 0 || q || !/\s/.test(line[j]))) {
        const c = line[j];
        if (q) {
          if (c === '\\') j++;
          else if (c === q) q = '';
        } else if (c === '"' || c === "'") q = c;
        else if ('([{'.includes(c)) dep++;
        else if (')]}'.includes(c)) dep--;
        j++;
      }
      if (q) fail('Не закрыта кавычка');
      let t = line.slice(i, j);
      if (/^\([^()]*,[^()]*\)$/.test(t)) t = t.slice(1, -1); // точка в скобках: (0,0)
      // нейронки часто ставят пробел после запятой: 0, 0
      const w = out[out.length - 1];
      if (
        out.length > 1 &&
        w !== undefined &&
        ((/,$/.test(w) && !/^["']/.test(w)) || (/^,./.test(t) && !/["']$/.test(w)))
      )
        out[out.length - 1] += t;
      else out.push(t);
      i = j;
    }
    return out;
  }
  function stripC(l) {
    let q = '';
    for (let i = 0; i < l.length; i++) {
      const c = l[i];
      if (q) {
        if (c === '\\') i++;
        else if (c === q) q = '';
      } else if (c === '"' || c === "'") q = c;
      else if (c === '/' && l[i + 1] === '/') return l.slice(0, i);
    }
    return l;
  }
  const SOFT =
    /^(ROOM|WIRE|SPEC|DIMCH|КОМНАТА|ПОМЕЩЕНИЕ|ЦЕПЬ|ЦЕПОЧКА|КАБЕЛЬ|ПРОВОД|ТРАССА|ВЕДОМОСТЬ|СПЕЦИФИКАЦИЯ|POLYLINE)$/iu;
  const depth = (l) => {
    let q = '',
      d = 0;
    for (let i = 0; i < l.length; i++) {
      const c = l[i];
      if (q) {
        if (c === '\\') i++;
        else if (c === q) q = '';
      } else if (c === '"' || c === "'") q = c;
      else if ('(['.includes(c)) d++;
      else if (')]'.includes(c)) d--;
    }
    return d;
  };
  function logical(src) {
    // строки с учётом переноса внутри скобок
    const out = [],
      raw = String(src).replace(/\r/g, '').split('\n');
    let buf = '',
      n0 = 0;
    raw.forEach((r, k) => {
      let l = stripC(r);
      if (!buf && /^\s*#(\s|$)/.test(l)) l = '';
      const cont = /\\\s*$/.test(l);
      if (cont) l = l.replace(/\\\s*$/, ' ');
      if (!buf) n0 = k + 1;
      buf += (buf ? ' ' : '') + l;
      if (cont || depth(buf) > 0) return;
      if (buf.trim()) out.push({ n: n0, s: buf.trim() });
      buf = '';
    });
    if (buf.trim()) throw Object.assign(new Err('Не закрыта скобка'), { line: n0 });
    return out;
  }
  function splitTop(s, ch) {
    const o = [];
    let d = 0,
      q = '',
      b = 0;
    for (let i = 0; i < s.length; i++) {
      const c = s[i];
      if (q) {
        if (c === '\\') i++;
        else if (c === q) q = '';
      } else if (c === '"' || c === "'") q = c;
      else if ('(['.includes(c)) d++;
      else if (')]'.includes(c)) d--;
      else if (c === ch && !d) {
        o.push(s.slice(b, i));
        b = i + 1;
      }
    }
    o.push(s.slice(b));
    return o;
  }

  /* ───────── Свойства примитивов ───────── */
  function pathOf(e) {
    switch (e.t) {
      case 'line':
        return { segs: [L(e.a, e.b)], closed: false };
      case 'circle':
        return { segs: [A(e.c, e.r, 0, TAU)], closed: true };
      case 'arc':
        return { segs: [A(e.c, e.r, e.a0 * D2R, norm((e.a1 - e.a0) * D2R) || TAU)], closed: false };
      case 'pline': {
        const s = [],
          n = e.p.length;
        for (let i = 0; i < (e.closed ? n : n - 1); i++) {
          const a = e.p[i],
            b = e.p[(i + 1) % n];
          if (!near(a, b, 1e-9)) s.push(bulgeSeg(a, b, a[2]));
        }
        return { segs: s, closed: !!e.closed };
      }
      case 'ellipse': {
        const s = [],
          n = 96,
          m = mMul(mT(...e.c), mR(e.rot || 0));
        let p = mPt(m, [e.rx, 0]);
        for (let i = 1; i <= n; i++) {
          const q = mPt(m, [e.rx * Math.cos((i * TAU) / n), e.ry * Math.sin((i * TAU) / n)]);
          s.push(L(p, q));
          p = q;
        }
        return { segs: s, closed: true };
      }
    }
    return null;
  }
  const keep = (e) => {
    const o = { layer: e.layer };
    for (const k of ['col', 'lw', 'lt']) if (e[k] !== undefined) o[k] = e[k];
    return o;
  };
  const segsToPl = (segs, closed) => {
    const p = segs.map((s) => {
      const q = rp(sPt(s, 0)),
        b = segBulge(s);
      return b ? [...q, rd(b)] : q;
    });
    if (!closed) p.push(rp(sPt(segs[segs.length - 1], 1)));
    return { t: 'pline', p, closed: !!closed };
  };
  function segsToEnt(segs, src, closed) {
    const pr = keep(src);
    if (src.w) pr.w = src.w;
    if (src.t !== 'pline' && segs.length === 1) {
      const s = segs[0];
      if (s.k === 'l') return { ...pr, t: 'line', a: rp(s.a), b: rp(s.b) };
      if (Math.abs(s.w) >= TAU - 1e-9) return { ...pr, t: 'circle', c: rp(s.c), r: rd(s.r) };
      const f = s.w > 0 ? s : sRev(s);
      return { ...pr, t: 'arc', c: rp(s.c), r: rd(s.r), a0: rd(norm(f.s) / D2R), a1: rd(norm(f.s + f.w) / D2R) };
    }
    return { ...pr, ...segsToPl(segs, closed) };
  }
  const FL = { l: 'r', r: 'l', c: 'c', t: 'b', b: 't', m: 'm' };
  function xform(e, m) {
    const o = { ...e },
      det = m[0] * m[3] - m[1] * m[2],
      k = Math.sqrt(Math.abs(det)),
      P = (p) => rp(mPt(m, p)),
      mir = det < 0;
    const turn = (r) => ang(mVec(m, [Math.cos(r * D2R), Math.sin(r * D2R)])) / D2R;
    const uni =
      Math.abs(Math.hypot(m[0], m[1]) - Math.hypot(m[2], m[3])) < 1e-9 * (1 + k) &&
      Math.abs(m[0] * m[2] + m[1] * m[3]) < 1e-9 * (1 + k * k);
    if ((!uni && ['circle', 'arc', 'ellipse'].includes(e.t)) || (!uni && e.t === 'pline' && e.p.some((p) => p[2]))) {
      const f = flat(pathOf(e).segs, 0.005);
      const cl = pathOf(e).closed;
      if (cl) f.pop();
      return { ...keep(e), id: e.id, t: 'pline', p: f.map(P), closed: cl };
    }
    switch (e.t) {
      case 'line':
        o.a = P(e.a);
        o.b = P(e.b);
        break;
      case 'pline':
        o.p = e.p.map((p) => (p[2] ? [...P(p), mir ? -p[2] : p[2]] : P(p)));
        if (e.w) o.w = rd(e.w * k);
        break;
      case 'circle':
        o.c = P(e.c);
        o.r = rd(e.r * k);
        break;
      case 'arc': {
        o.c = P(e.c);
        o.r = rd(e.r * k);
        const a = turn(e.a0),
          b = turn(e.a1);
        o.a0 = rd(norm((mir ? b : a) * D2R) / D2R);
        o.a1 = rd(norm((mir ? a : b) * D2R) / D2R);
        break;
      }
      case 'ellipse':
        o.c = P(e.c);
        o.rx = rd(e.rx * k);
        o.ry = rd(e.ry * k);
        o.rot = rd(turn(e.rot || 0));
        break;
      case 'point':
        o.p = P(e.p);
        break;
      case 'text': {
        o.p = P(e.p);
        o.h = rd(e.h * k);
        let r = turn(e.rot || 0);
        if (mir) {
          const d = [Math.cos(r * D2R), Math.sin(r * D2R)],
            al = e.al || 'bl';
          if (d[0] < -1e-9 || (Math.abs(d[0]) < 1e-9 && d[1] < 0)) {
            r += 180;
            o.al = al[0] + FL[al[1]];
          } else o.al = FL[al[0]] + al[1];
        }
        o.rot = rd(((r % 360) + 360) % 360);
        break;
      }
      case 'hatch':
        o.loops = e.loops.map((l) => l.map((p) => (p[2] ? [...P(p), mir ? -p[2] : p[2]] : P(p))));
        o.ang = rd(mir ? turn(e.ang || 0) + 0 : turn(e.ang || 0));
        o.sp = rd((e.sp || 3) * k);
        break;
      case 'insert':
        o.p = P(e.p);
        o.rot = rd(((turn(e.rot || 0) % 360) + 360) % 360);
        o.sx = rd((e.sx ?? 1) * k);
        o.sy = rd((e.sy ?? 1) * k * (mir ? -1 : 1));
        break;
      case 'leader':
        o.p = e.p.map(P);
        o.h = rd(e.h * k);
        break;
      case 'dim':
        for (const q of ['a', 'b', 'c', 'p', 'tp']) if (e[q]) o[q] = P(e[q]);
        if (e.r) o.r = rd(e.r * k);
        if (e.k === 'lin') {
          let a = turn(e.ang || 0) % 180;
          if (a < -1e-9) a += 180;
          o.ang = rd(a);
        }
        break;
    }
    return o;
  }

  /* ───────── Размеры ───────── */
  function dimGeom(e) {
    const ln = [],
      ar = [],
      tk = [],
      h = e.h || 3.5,
      AS = Math.max(2.5, h),
      gap = 1;
    let val, t, alt;
    const arrow = (tip, dir) => {
      const u = unit(dir),
        n = [-u[1], u[0]],
        b = sub(tip, mul(u, AS)),
        w = AS / 6;
      ar.push([tip, add(b, mul(n, w)), sub(b, mul(n, w))]);
    };
    const read = (a) => {
      let d = (((a / D2R) % 360) + 360) % 360;
      if (d > 90 + 1e-6 && d <= 270 + 1e-6) d -= 180;
      return ((d % 360) + 360) % 360;
    };
    const put = (m, a, s) => {
      const r = read(a),
        n = mVec(mR(r), [0, 1]);
      t = { p: add(m, mul(n, gap)), rot: rd(r), al: 'bc', s, h };
    };
    const label = (v) => {
      const pre = e.k === 'rad' ? 'R' : e.k === 'dia' ? 'Ø' : '';
      const m = pre + fnum(rd(v), undefined) + (e.k === 'ang' ? '°' : '');
      return e.txt ? e.txt.replace('<>', m) : m;
    };
    if (e.k === 'lin' || e.k === 'ali') {
      const a = e.k === 'ali' ? ang(sub(e.b, e.a)) : (e.ang || 0) * D2R,
        u = [Math.cos(a), Math.sin(a)],
        n = [-u[1], u[0]],
        o = dot(e.p, n);
      const A1 = add(e.a, mul(n, o - dot(e.a, n))),
        B1 = add(e.b, mul(n, o - dot(e.b, n)));
      val = dist(A1, B1) * (e.lf || 1);
      for (const [q, Q] of [
        [e.a, A1],
        [e.b, B1],
      ]) {
        const d = dist(q, Q);
        if (d > 1e-6) ln.push([q, add(Q, mul(unit(sub(Q, q)), 2))]);
      }
      const D = dist(A1, B1),
        v = unit(sub(B1, A1)),
        s = label(val),
        tw = textW(s, h),
        inA = e.tick || D >= 2 * AS + 1;
      let x0 = A1,
        x1 = B1;
      if (e.tick) {
        const q = mVec(mR(45), v),
          r = 1.5;
        for (const z of [A1, B1]) tk.push([sub(z, mul(q, r)), add(z, mul(q, r))]);
        x0 = sub(A1, mul(v, 1.5));
        x1 = add(B1, mul(v, 1.5));
      } else if (inA) {
        arrow(A1, mul(v, -1));
        arrow(B1, v);
      } else {
        arrow(A1, v);
        arrow(B1, mul(v, -1));
        x0 = sub(A1, mul(v, AS * 2));
        x1 = add(B1, mul(v, AS * 2));
      }
      if (e.tp) {
        const k = dot(sub(e.tp, A1), v);
        put(add(A1, mul(v, k)), a, s);
        if (k + tw / 2 > dist(A1, x1)) x1 = add(A1, mul(v, k + tw / 2));
        if (k - tw / 2 < -dist(A1, x0)) x0 = add(A1, mul(v, k - tw / 2));
      } else if (tw + 1 <= D) put(mid(A1, B1), a, s);
      else {
        const e0 = add(B1, mul(v, inA ? 1 : AS));
        put(add(e0, mul(v, tw / 2)), a, s);
        x1 = add(e0, mul(v, tw));
      }
      ln.push([x0, x1]);
      alt = { A1, B1, ang: a / D2R };
    } else if (e.k === 'rad' || e.k === 'dia') {
      const u = unit(dist(e.p, e.c) < 1e-6 ? [1, 1] : sub(e.p, e.c)),
        T = add(e.c, mul(u, e.r)),
        O = sub(e.c, mul(u, e.r)),
        out = dist(e.p, e.c) > e.r + 1e-6,
        a = ang(u);
      val = (e.k === 'rad' ? e.r : 2 * e.r) * (e.lf || 1);
      const s = label(val),
        tw = textW(s, h);
      if (e.inv) {
        const st = add(e.c, mul(u, Math.max(dist(e.p, e.c), AS + tw + 1)));
        arrow(O, mul(u, -1));
        ln.push([O, st]);
        put(sub(st, mul(u, tw / 2 + 0.5)), a, s);
        return { ln, ar, t, val, alt: { T: O, O: T } };
      }
      if (out) {
        const st = add(T, mul(u, Math.max(dist(e.p, T), AS * 1.6 + tw))),
          in2 = e.k === 'dia' && 2 * e.r > 2 * AS + 1;
        if (in2) {
          arrow(T, u);
          arrow(O, mul(u, -1));
          ln.push([O, st]);
        } else {
          arrow(T, mul(u, -1));
          if (e.k === 'dia') ln.push([T, O]);
          ln.push([T, st]);
        }
        put(sub(st, mul(u, tw / 2 + 0.5)), a, s);
      } else if (e.k === 'dia') {
        arrow(T, u);
        arrow(O, mul(u, -1));
        ln.push([O, T]);
        put(add(e.c, mul(u, tw + 2 < e.r ? e.r / 2 : 0)), a, s);
      } else {
        arrow(T, u);
        ln.push([e.c, T]);
        put(add(e.c, mul(u, (e.r - AS) / 2)), a, s);
      }
      alt = { T, O };
    } else {
      const r = dist(e.p, e.c),
        a0 = ang(sub(e.a, e.c));
      let w = norm(ang(sub(e.b, e.c)) - a0),
        s0 = a0;
      if (norm(ang(sub(e.p, e.c)) - a0) > w) {
        s0 = a0 + w;
        w = TAU - w;
      }
      val = w / D2R;
      const s = label(val);
      const seg = A(e.c, r, s0, w),
        da = AS / r;
      for (const [q, an] of [
        [e.a, a0],
        [e.b, ang(sub(e.b, e.c))],
      ]) {
        const d = dist(q, e.c);
        if (r > d) ln.push([q, pol(e.c, r + 2, an)]);
      }
      arrow(pol(e.c, r, s0), pol([0, 0], 1, s0 - PI / 2 + da / 2));
      arrow(pol(e.c, r, s0 + w), pol([0, 0], 1, s0 + w + PI / 2 - da / 2));
      ln.push(flat([seg]));
      const m = s0 + w / 2,
        rr = read(m - PI / 2),
        nn = mVec(mR(rr), [0, 1]),
        up = dot(nn, pol([0, 0], 1, m)) > 0;
      t = { p: pol(e.c, r + (up ? gap : -gap), m), rot: rd(rr), al: 'bc', s, h };
      if (!up) t.p = pol(e.c, r - gap, m);
      alt = { s0, w, r };
    }
    return { ln, ar, tk, t, val, alt };
  }
  function leadGeom(e) {
    const p = e.p,
      h = e.h || 3.5,
      s = spec(e.s || ''),
      ls = s.split('\n'),
      w = Math.max(0, ...ls.map((x) => textW(x, h))),
      end = p[p.length - 1],
      pr = p[p.length - 2] || p[0],
      sg = end[0] >= pr[0] ? 1 : -1;
    const ln = [s ? [...p, [end[0] + sg * (w + 1), end[1]]] : p.slice()],
      ar = [],
      u = unit(sub(p[0], p[1] || p[0]));
    if (e.dot) {
      ar.push(flat([A(p[0], 0.75, 0, TAU)]));
    } else {
      const n = [-u[1], u[0]],
        b = sub(p[0], mul(u, h)),
        k = h / 6;
      ar.push([p[0], add(b, mul(n, k)), sub(b, mul(n, k))]);
    }
    const x = sg > 0 ? end[0] + 0.5 : end[0] - w - 0.5,
      tx = [];
    if (ls[0]) tx.push({ s: ls[0], p: [x, end[1] + 1], h, al: 'bl' });
    if (ls.length > 1) tx.push({ s: ls.slice(1).join('\n'), p: [x, end[1] - 1], h, al: 'tl' });
    return { ln, ar, tx };
  }
  /* Размер или выноска простыми частями: внутри блока они поворачиваются вместе с ним, как в AutoCAD */
  function plainParts(e) {
    if (e.t !== 'dim' && e.t !== 'leader') return [e];
    const g = e.t === 'dim' ? dimGeom(e) : leadGeom(e),
      k = keep(e),
      ln = (l) =>
        l.length === 2
          ? { ...k, t: 'line', a: rp(l[0]), b: rp(l[1]) }
          : { ...k, t: 'pline', p: l.map(rp), closed: false };
    return [
      ...g.ln.map(ln),
      ...(g.tk || []).map((l) => ({ ...ln(l), lw: 0.5 })),
      ...g.ar.map((l) => ({ ...k, t: 'hatch', pat: 'SOLID', sp: 3, ang: 0, loops: [l.map(rp)] })),
      ...(g.t ? [g.t] : g.tx).map((t) => ({ rot: 0, ...t, ...k, t: 'text', p: rp(t.p) })),
    ];
  }
  /* ───────── Штриховка ───────── */
  const loopSegs = (l) => {
    const s = [];
    for (let i = 0; i < l.length; i++) {
      const a = l[i],
        b = l[(i + 1) % l.length];
      if (!near(a, b, 1e-9)) s.push(bulgeSeg(a, b, a[2]));
    }
    return s;
  };
  const loopPts = (l) => {
    const f = flat(loopSegs(l));
    f.pop();
    return f;
  };
  function hatchLines(loops, a, sp) {
    const R = mR(-a),
      Q = mR(a),
      ls = loops.map((l) => l.map((p) => mVec(R, p))),
      ys = ls.flat().map((p) => p[1]),
      out = [];
    if (!ys.length) return out;
    const y1 = Math.max(...ys);
    let k = Math.ceil(Math.min(...ys) / sp + 1e-7);
    if (y1 / sp - k > 20000) return out;
    for (; k * sp < y1; k++) {
      const y = k * sp + 1e-9,
        xs = [];
      for (const l of ls)
        for (let i = 0, j = l.length - 1; i < l.length; j = i++) {
          const p = l[i],
            q = l[j];
          if (p[1] > y !== q[1] > y) xs.push(((q[0] - p[0]) * (y - p[1])) / (q[1] - p[1]) + p[0]);
        }
      xs.sort((x, z) => x - z);
      for (let i = 0; i + 1 < xs.length; i += 2)
        if (xs[i + 1] - xs[i] > 1e-6) out.push([mVec(Q, [xs[i], y]), mVec(Q, [xs[i + 1], y])]);
    }
    return out;
  }
  const PAT = { SOLID: [], ANSI31: [0], ANSI37: [0, 90], LINE: [-45], NET: [-45, 45] }; // углы относительно 45°
  const patAng = (e) => (PAT[e.pat] || PAT.ANSI31).map((d) => 45 + d + (e.ang || 0));

  /* ───────── Документ ───────── */
  const TN = {
    line: 'отрезок',
    pline: 'полилиния',
    circle: 'круг',
    arc: 'дуга',
    ellipse: 'эллипс',
    text: 'текст',
    hatch: 'штриховка',
    dim: 'размер',
    insert: 'блок',
    leader: 'выноска',
    point: 'точка',
  };
  class Doc {
    constructor() {
      this.reset();
      this.undoS = [];
      this.redoS = [];
    }
    reset() {
      this.s = {
        ents: [],
        layers: mkLayers(),
        blocks: {},
        cur: 'Основная',
        set: { h: 3.5, dh: 3.5, lf: 1 },
        sheet: null,
        next: 1,
      };
      this.scope = new Scope();
      this.defs = new Map();
      this.rev = (this.rev || 0) + 1;
    }
    snap() {
      const s = this.s;
      return {
        s: { ...s, ents: s.ents.slice(), layers: { ...s.layers }, blocks: { ...s.blocks }, set: { ...s.set } },
        v: new Map(this.scope.v),
        d: new Map(this.defs),
      };
    }
    restore(k) {
      this.s = {
        ...k.s,
        ents: k.s.ents.slice(),
        layers: { ...k.s.layers },
        blocks: { ...k.s.blocks },
        set: { ...k.s.set },
      };
      this.scope = new Scope();
      this.scope.v = new Map(k.v);
      this.defs = new Map(k.d);
      this.rev++;
    }
    undo() {
      const k = this.undoS.pop();
      if (!k) return false;
      this.redoS.push(this.snap());
      this.restore(k);
      return true;
    }
    redo() {
      const k = this.redoS.pop();
      if (!k) return false;
      this.undoS.push(this.snap());
      this.restore(k);
      return true;
    }
    get ents() {
      return this.s.ents;
    }
    byId(id) {
      return this.s.ents.find((e) => e.id === id);
    }
    put(e) {
      if (this.s.ents.length >= 200000) fail('Слишком много объектов');
      const o = { id: this.s.next++, layer: this.s.cur, ...e };
      if (e.id === undefined || e.id === null) o.id = this.s.next - 1;
      if (!this.s.layers[o.layer]) this.layer(o.layer);
      this.s.ents.push(o);
      return o.id;
    }
    add(e) {
      const { id, ...r } = e;
      return this.put(r);
    }
    swap(id, e) {
      const i = this.s.ents.findIndex((x) => x.id === id);
      if (i < 0) fail(`Нет объекта #${id}`);
      this.s.ents[i] = { ...e, id };
    }
    del(ids) {
      const S = new Set(ids);
      this.s.ents = this.s.ents.filter((e) => !S.has(e.id));
    }
    layer(n, o) {
      const b = this.s.layers[n] || mkLayer(n);
      this.s.layers[n] = { ...b, ...o };
      return this.s.layers[n];
    }
    style(q) {
      const l = this.s.layers[q.layer] || this.s.layers['0'];
      return { color: q.col ?? l.color, lw: q.lw ?? l.lw, lt: q.lt ?? l.lt, on: l.on };
    }
    /* Разбор блока на примитивы в координатах чертежа */
    parts(e) {
      const b = this.s.blocks[e.b];
      if (!b) return [];
      const g = this.sig(e.b),
        c = partC.get(e);
      if (c && c.b === g) return c.v;
      const m = mMul(mT(...e.p), mMul(mR(e.rot || 0), mMul(mS(e.sx ?? 1, e.sy ?? 1), mT(-b.base[0], -b.base[1])))),
        v = [];
      for (const q of b.ents.flatMap(plainParts)) {
        const o = xform(q, m);
        delete o.id;
        if (o.layer === '0' || !o.layer) {
          o.layer = e.layer;
          for (const k of ['col', 'lw', 'lt']) if (e[k] !== undefined && o[k] === undefined) o[k] = e[k];
        }
        v.push(o);
      }
      for (const a of b.atts || []) {
        const s = (e.at && e.at[a.tag]) ?? a.def ?? '';
        if (s === '' || a.hide) continue;
        const o = xform(
          {
            t: 'text',
            s: String(s),
            p: a.p,
            h: a.h,
            al: a.al,
            rot: a.rot || 0,
            layer: a.layer || 'Текст',
            ...fitText(String(s), a),
          },
          m,
        );
        o.att = a.tag;
        v.push(o);
      }
      partC.set(e, { b: g, v });
      return v;
    }
    pins(e) {
      const b = this.s.blocks[e.b];
      if (!b || !b.pins) return [];
      const m = mMul(mT(...e.p), mMul(mR(e.rot || 0), mMul(mS(e.sx ?? 1, e.sy ?? 1), mT(-b.base[0], -b.base[1]))));
      return b.pins.map((p) => rp(mPt(m, p)));
    }
    segs(e) {
      // для привязок, пересечений, проверки
      const c = segC.get(e);
      if (c && (e.t !== 'insert' || c.b === this.sig(e.b))) return c.v;
      let v;
      if (e.t === 'insert') v = this.parts(e).flatMap((q) => this.segs(q));
      else if (e.t === 'dim') v = dimGeom(e).ln.flatMap((l) => l.slice(1).map((p, i) => L(l[i], p)));
      else if (e.t === 'leader') v = leadGeom(e).ln.flatMap((l) => l.slice(1).map((p, i) => L(l[i], p)));
      else {
        const p = pathOf(e);
        v = p ? p.segs : [];
      }
      segC.set(e, { b: e.t === 'insert' ? this.sig(e.b) : 0, v });
      return v;
    }
    texts(e) {
      if (e.t === 'text') return textLines(e);
      if (e.t === 'insert') return this.parts(e).flatMap((q) => this.texts(q));
      if (e.t === 'dim') return textLines(dimGeom(e).t);
      if (e.t === 'leader') return leadGeom(e).tx.flatMap(textLines);
      return [];
    }
    /* Примитивы для вывода: s штрих, f заливка, t строка текста */
    prims(e) {
      const c = primC.get(e);
      if (c && (e.t !== 'insert' || c.b === this.sig(e.b))) return c.v;
      const v = [],
        st = keep(e),
        S = (pts, closed, x) => v.push({ ...st, k: 's', pts, closed: !!closed, ...x }),
        F = (loops) => v.push({ ...st, k: 'f', loops }),
        T = (t) => textLines(t).forEach((l) => v.push({ ...st, k: 't', ...l }));
      switch (e.t) {
        case 'insert':
          for (const q of this.parts(e)) v.push(...this.prims(q));
          break;
        case 'text':
          T(e);
          break;
        case 'point':
          S([add(e.p, [-1, 0]), add(e.p, [1, 0])]);
          S([add(e.p, [0, -1]), add(e.p, [0, 1])]);
          break;
        case 'hatch': {
          const f = e.loops.map(loopPts);
          if (e.pat === 'SOLID') F(f);
          else for (const a of patAng(e)) for (const l of hatchLines(f, a, e.sp || 3)) S(l);
          break;
        }
        case 'dim': {
          const g = dimGeom(e);
          g.ln.forEach((l) => S(l));
          (g.tk || []).forEach((l) => S(l, false, { lw: 0.5 }));
          g.ar.forEach((a) => F([a]));
          T(g.t);
          break;
        }
        case 'leader': {
          const g = leadGeom(e);
          g.ln.forEach((l) => S(l));
          g.ar.forEach((a) => F([a]));
          g.tx.forEach(T);
          break;
        }
        default: {
          const p = pathOf(e);
          if (p && p.segs.length) {
            const f = flat(p.segs);
            if (p.closed) f.pop();
            S(f, p.closed, e.w ? { lw: e.w } : {});
          }
        }
      }
      primC.set(e, { b: e.t === 'insert' ? this.sig(e.b) : 0, v });
      return v;
    }
    bbox(e) {
      const c = boxC.get(e);
      if (c && (e.t !== 'insert' || c.b === this.sig(e.b))) return c.v;
      let b = [Infinity, Infinity, -Infinity, -Infinity];
      if (e.t === 'hatch') b = boxOf(e.loops.flatMap(loopPts));
      else if (e.t === 'insert') for (const q of this.parts(e)) b = boxU(b, this.bbox(q));
      else
        for (const q of this.prims(e))
          b = boxU(b, boxOf(q.k === 's' ? q.pts : q.k === 'f' ? q.loops.flat() : lineBox(q)));
      if (b[0] === Infinity) {
        const p = e.p && typeof e.p[0] === 'number' ? e.p : [0, 0];
        b = [p[0], p[1], p[0], p[1]];
      }
      boxC.set(e, { b: e.t === 'insert' ? this.sig(e.b) : 0, v: b });
      return b;
    }
    extents() {
      let b = null;
      for (const e of this.s.ents) if (this.style(e).on) b = b ? boxU(b, this.bbox(e)) : this.bbox(e);
      if (this.s.sheet) {
        const q = [0, 0, this.s.sheet.W, this.s.sheet.H];
        b = b ? boxU(b, q) : q;
      }
      return b || [0, 0, 420, 297];
    }
    pick(p, tol = Infinity, ok) {
      // ближайший объект к точке
      let best = null;
      for (const e of this.s.ents) {
        const l = this.s.layers[e.layer];
        if ((l && !l.on) || (ok && !ok(e))) continue;
        const b = this.bbox(e);
        if (tol < Infinity && !(p[0] >= b[0] - tol && p[0] <= b[2] + tol && p[1] >= b[1] - tol && p[1] <= b[3] + tol))
          continue;
        let d = Infinity,
          i = 0,
          si = 0,
          st = 0;
        for (const s of this.segs(e)) {
          const q = sNear(s, p);
          if (q.d < d) {
            d = q.d;
            si = i;
            st = q.t;
          }
          i++;
        }
        for (const t of this.texts(e)) if (inPoly(p, lineBox(t))) d = Math.min(d, tol === Infinity ? 0.2 : tol * 0.3);
        if (e.t === 'hatch' && d === Infinity && e.loops.filter((l) => inPoly(p, loopPts(l))).length % 2)
          d = tol === Infinity ? 50 : tol * 0.95;
        if (e.t === 'point') d = dist(p, e.p);
        if (d <= tol && (!best || d < best.d - 1e-9)) best = { e, d, i: si, t: st };
      }
      return best;
    }
    inBox(b, cross) {
      return this.s.ents
        .filter((e) => {
          const l = this.s.layers[e.layer];
          if (l && (!l.on || l.lock)) return false;
          const q = this.bbox(e);
          if (q[0] >= b[0] - EPS && q[1] >= b[1] - EPS && q[2] <= b[2] + EPS && q[3] <= b[3] + EPS) return true;
          if (!cross || !boxHit(q, b)) return false;
          const R = [
              L([b[0], b[1]], [b[2], b[1]]),
              L([b[2], b[1]], [b[2], b[3]]),
              L([b[2], b[3]], [b[0], b[3]]),
              L([b[0], b[3]], [b[0], b[1]]),
            ],
            ins = (p) => p[0] >= b[0] && p[0] <= b[2] && p[1] >= b[1] && p[1] <= b[3];
          return (
            this.segs(e).some((s) => ins(sPt(s, 0)) || R.some((r) => inter(s, r).length)) ||
            this.texts(e).some((t) => boxHit(boxOf(lineBox(t)), b))
          );
        })
        .map((e) => e.id);
    }
    sig(n) {
      // метка содержимого блока вместе с вложенными: сменилось что-то внутри, сменилась и метка
      const B = this.s.blocks,
        b = B[n];
      if (!b) return null;
      const c = sigC.get(b);
      if (c && c.deps.every(([k, o]) => B[k] === o)) return c;
      const deps = [],
        add_ = (x) => {
          for (const e of x.ents)
            if (e.t === 'insert' && !deps.some((q) => q[0] === e.b)) {
              deps.push([e.b, B[e.b]]);
              if (B[e.b]) add_(B[e.b]);
            }
        };
      add_(b);
      const t = { deps };
      sigC.set(b, t);
      return t;
    }
    moved(id, to) {
      this.s.alias = { ...this.s.alias, [id]: to };
    } // объект заменили другими: имя должно вести на них
    live(ids) {
      const o = [],
        go = (i, n) => {
          if (this.byId(i)) o.push(i);
          else if (n < 50) for (const k of (this.s.alias || {})[i] || []) go(k, n + 1);
        };
      for (const i of ids) go(i, 0);
      return [...new Set(o)];
    }
    toJSON() {
      const { ents, layers, blocks, cur, set, sheet, next } = this.s;
      return { app: 'AutoCraft', v: 1, ents, layers, blocks, cur, set, sheet, next };
    }
    load(j) {
      if (!j || j.app !== 'AutoCraft' || !Array.isArray(j.ents)) fail('Это не проект AutoCraft');
      j = cleanProject(j);
      this.undoS.push(this.snap());
      this.redoS = [];
      const f = new Doc().s;
      this.s = {
        ...f,
        ...{ ents: j.ents, layers: j.layers, blocks: j.blocks, cur: j.cur, set: j.set, sheet: j.sheet, next: j.next },
      };
      this.scope = new Scope();
      this.defs = new Map();
      this.rev++;
    }

    /* ── Выполнение команд ── */
    run(src, o = {}) {
      const k = this.snap(),
        was = new Map(this.s.ents.map((e) => [e.id, e])),
        ctx = { doc: this, log: [], last: [0, 0], n: 0, steps: 0, view: null };
      this.fresh = false;
      try {
        const ls = logical(src);
        execBlock(ctx, parseBlock(ls), this.scope);
      } catch (x) {
        this.restore(k);
        if (!(x instanceof Err)) {
          if (x instanceof RangeError) x = new Err('Слишком глубокая вложенность');
          else x = new Err('Внутренняя ошибка: ' + x.message);
        }
        return { ok: false, error: x.message, line: x.line || ctx.n || 1, log: ctx.log };
      }
      const now = new Map(this.s.ents.map((e) => [e.id, e])),
        added = [],
        changed = [],
        removed = [];
      if (this.fresh) {
        removed.push(...was.keys());
        was.clear();
      }
      for (const [i, e] of now)
        if (!was.has(i)) added.push(i);
        else if (was.get(i) !== e) changed.push(i);
      for (const i of was.keys()) if (!now.has(i)) removed.push(i);
      const dirty =
        added.length ||
        changed.length ||
        removed.length ||
        JSON.stringify([k.s.layers, k.s.cur, k.s.set, Object.keys(k.s.blocks)]) !==
          JSON.stringify([this.s.layers, this.s.cur, this.s.set, Object.keys(this.s.blocks)]) ||
        (k.s.blocks !== this.s.blocks && Object.keys(this.s.blocks).some((b) => this.s.blocks[b] !== k.s.blocks[b]));
      if (dirty && o.undo !== false) {
        this.undoS.push(k);
        if (this.undoS.length > 200) this.undoS.shift();
        this.redoS = [];
      }
      this.rev++;
      return { ok: true, added, changed, removed, log: ctx.log, view: ctx.view };
    }
    preview(src) {
      const k = this.snap(),
        u = this.undoS,
        r = this.redoS,
        rv = this.rev;
      const x = this.run(src, { undo: false });
      const ents = x.ok ? [...x.added, ...x.changed].map((i) => this.byId(i)) : [],
        gone = x.ok ? [...x.removed, ...x.changed] : [];
      this.restore(k);
      this.undoS = u;
      this.redoS = r;
      this.rev = rv;
      return { ok: x.ok, ents, gone, error: x.error, log: x.log };
    }
    describe(ids) {
      return (ids ? ids.map((i) => this.byId(i)).filter(Boolean) : this.s.ents).map((e) => descr(this, e)).join('\n');
    }
    summary() {
      const by = {},
        la = {};
      for (const e of this.s.ents) {
        by[TN[e.t]] = (by[TN[e.t]] || 0) + 1;
        la[e.layer] = (la[e.layer] || 0) + 1;
      }
      const b = this.extents().map((v) => +v.toFixed(1));
      return `Объектов: ${this.s.ents.length} (${
        Object.entries(by)
          .map((x) => x.join(' '))
          .join(', ') || 'пусто'
      }). Слои: ${
        Object.entries(la)
          .map((x) => x.join(' '))
          .join(', ') || 'нет'
      }. Границы: ${b.slice(0, 2)} .. ${b.slice(2)}. Лист: ${this.s.sheet ? this.s.sheet.fmt + ' ' + this.s.sheet.W + '×' + this.s.sheet.H : 'нет'}. Текущий слой: ${this.s.cur}.`;
    }
  }
  /* Проект из файла: берём только то, что похоже на настоящие объекты */
  const isN = Number.isFinite,
    isP = (p) => Array.isArray(p) && p.length >= 2 && p.every(isN),
    isPs = (l) => Array.isArray(l) && l.length > 1 && l.every(isP);
  const GOOD = {
    line: (e) => isP(e.a) && isP(e.b),
    pline: (e) => isPs(e.p),
    circle: (e) => isP(e.c) && e.r > 0,
    arc: (e) => isP(e.c) && e.r > 0 && isN(e.a0) && isN(e.a1),
    ellipse: (e) => isP(e.c) && e.rx > 0 && e.ry > 0,
    text: (e) => isP(e.p) && e.h > 0 && typeof e.s === 'string',
    hatch: (e) => Array.isArray(e.loops) && e.loops.every(isPs),
    dim: (e) =>
      isP(e.p) &&
      (e.k === 'rad' || e.k === 'dia' ? isP(e.c) && e.r > 0 : isP(e.a) && isP(e.b) && (e.k !== 'ang' || isP(e.c))) &&
      ['lin', 'ali', 'rad', 'dia', 'ang'].includes(e.k),
    insert: (e) => isP(e.p) && typeof e.b === 'string',
    leader: (e) => isPs(e.p),
    point: (e) => isP(e.p),
  };
  function inBlock(B, from, target, seen = new Set()) {
    // есть ли блок target внутри блока from
    if (seen.has(from) || !B[from]) return false;
    seen.add(from);
    return B[from].ents.some((e) => e.t === 'insert' && (e.b === target || inBlock(B, e.b, target, seen)));
  }
  function noCycles(B) {
    for (const n of Object.keys(B))
      if (inBlock(B, n, n))
        B[n] = { ...B[n], ents: B[n].ents.filter((e) => e.t !== 'insert' || (e.b !== n && !inBlock(B, e.b, n))) };
    return B;
  }
  const cleanEnt = (e) => {
    if (!e || !GOOD[e.t] || !GOOD[e.t](e)) return null;
    const o = { ...e, layer: String(e.layer || '0') };
    for (const k of ['col', 'lw', 'h', 'rot', 'sx', 'sy', 'w', 'wf', 'sp', 'ang', 'lf'])
      if (o[k] !== undefined && !isN(o[k])) delete o[k];
    if (o.lt !== undefined && !LT[o.lt]) delete o.lt;
    return o;
  };
  function cleanProject(j) {
    const list = (l) => (Array.isArray(l) ? l : []).map(cleanEnt).filter(Boolean);
    const ents = list(j.ents).map((e, i) => ({ ...e, id: isN(e.id) ? e.id : 1e6 + i })),
      layers = {},
      blocks = {};
    for (const [n, l] of Object.entries(j.layers || {}))
      layers[n] = {
        color: isN(l.color) ? l.color : 7,
        lw: isN(l.lw) ? l.lw : 0.25,
        lt: LT[l.lt] ? l.lt : 'CONTINUOUS',
        on: l.on !== false,
        lock: !!l.lock,
        net: !!l.net,
      };
    if (!layers['0']) layers['0'] = mkLayer('0');
    for (const e of ents) if (!layers[e.layer]) layers[e.layer] = mkLayer(e.layer);
    for (const [n, b] of Object.entries(j.blocks || {}))
      blocks[n] = {
        ...b,
        name: n,
        base: isP(b.base) ? b.base : [0, 0],
        ents: list(b.ents),
        atts: (Array.isArray(b.atts) ? b.atts : []).filter(
          (a) => a && isP(a.p) && a.h > 0 && typeof a.tag === 'string',
        ),
        pins: (Array.isArray(b.pins) ? b.pins : []).filter(isP),
      };
    return {
      ...j,
      ents,
      layers,
      blocks: noCycles(blocks),
      cur: layers[j.cur] ? j.cur : '0',
      set: { h: 3.5, dh: 3.5, lf: 1, ...j.set },
      sheet: j.sheet || null,
      next: Math.max(1, isN(j.next) ? j.next : 1, ...ents.map((e) => e.id + 1)),
    };
  }
  const sigC = new WeakMap(),
    partC = new WeakMap(),
    segC = new WeakMap(),
    primC = new WeakMap(),
    boxC = new WeakMap();
  function fitText(s, a) {
    if (!a.fit) return {};
    const w = textW(s, a.h);
    if (w <= a.fit) return {};
    const k = a.fit / w;
    return k >= 0.6 ? { wf: rd(k) } : { wf: 0.6, h: rd((a.h * k) / 0.6) };
  }
  const P2 = (p) =>
    p
      .slice(0, 2)
      .map((v) => +v.toFixed(3))
      .join(',');
  function descr(d, e) {
    const M = d.s.set.m || 1,
      P3 = (p) => P2([p[0] * M, p[1] * M]);
    const g = {
      line: () => `${P3(e.a)} → ${P3(e.b)}`,
      pline: () =>
        `${e.p.length} вершин ${e.closed ? 'замкнута ' : ''}${e.p.slice(0, 8).map(P3).join(' ')}${e.p.length > 8 ? ' …' : ''}`,
      circle: () => `центр ${P3(e.c)} R${fnum(e.r * M)}`,
      arc: () => `центр ${P3(e.c)} R${fnum(e.r * M)} ${fnum(e.a0)}°..${fnum(e.a1)}°`,
      ellipse: () => `центр ${P3(e.c)} ${fnum(e.rx * M)}×${fnum(e.ry * M)}`,
      text: () => `${P3(e.p)} h=${fnum(e.h)} «${e.s.replace(/\n/g, ' / ')}»`,
      hatch: () => `${e.pat} контуров ${e.loops.length}`,
      dim: () => `${dimGeom(e).t.s}`,
      insert: () =>
        `${e.b} ${P3(e.p)}${e.rot ? ' поворот ' + fnum(e.rot) : ''}${e.at && e.at.ОБОЗН ? ' «' + e.at.ОБОЗН + '»' : ''}`,
      leader: () => `${P3(e.p[0])} «${e.s}»`,
      point: () => P3(e.p),
    }[e.t]();
    return `#${e.id} ${TN[e.t]} [${e.layer}] ${g}`;
  }

  /* ───────── Исполнитель ───────── */
  const KW = {
    FOR: 'FOR',
    ДЛЯ: 'FOR',
    IF: 'IF',
    ЕСЛИ: 'IF',
    ELSE: 'ELSE',
    ИНАЧЕ: 'ELSE',
    END: 'END',
    КОНЕЦ: 'END',
    DEF: 'DEF',
    ФУНКЦИЯ: 'DEF',
    LET: 'LET',
    ПУСТЬ: 'LET',
  };
  function parseBlock(ls) {
    let i = 0;
    const E = (l, m) => {
      throw Object.assign(new Err(m), { line: l.n });
    };
    function blk(top) {
      const out = [];
      while (i < ls.length) {
        const l = ls[i],
          w = l.s.split(/\s+/)[0].toUpperCase(),
          k = KW[w];
        if (k === 'END' || k === 'ELSE') {
          if (top) E(l, `Лишний ${w}`);
          return out;
        }
        i++;
        if (k === 'FOR' || k === 'IF' || k === 'DEF') {
          const nd = { k, n: l.n, s: l.s.slice(w.length).trim() };
          nd.b = blk();
          if (i >= ls.length) E(l, `Нет END для ${w}`);
          if (KW[ls[i].s.toUpperCase().split(/\s+/)[0]] === 'ELSE') {
            if (k !== 'IF') E(ls[i], 'ELSE без IF');
            i++;
            nd.e = blk();
            if (i >= ls.length) E(l, 'Нет END для IF');
          }
          i++;
          out.push(nd);
        } else if (k === 'LET') out.push({ k: 'LET', n: l.n, s: l.s.slice(w.length).trim() });
        else out.push({ k: 'C', n: l.n, s: l.s });
      }
      return out;
    }
    const r = blk(true);
    return r;
  }
  const isCmd = (w) => CMD[w.toUpperCase()];
  function execBlock(ctx, bl, sc) {
    let made = [];
    for (const nd of bl) {
      ctx.n = nd.n;
      if (++ctx.steps > 200000) fail('Слишком много шагов, похоже на бесконечный цикл');
      try {
        if (nd.k === 'C') made.push(...execLine(ctx, nd.s, sc));
        else if (nd.k === 'LET') {
          const m =
            /^([\p{L}_][\p{L}\p{N}_]*)\s*=(?!=)\s*([\s\S]+)$/u.exec(nd.s) || fail('Пиши так: LET имя = выражение');
          sc.set(m[1], evalExpr(m[2], sc));
        } else if (nd.k === 'IF') made.push(...execBlock(ctx, evalExpr(nd.s, sc) ? nd.b : nd.e || [], new Scope(sc)));
        else if (nd.k === 'DEF') {
          const w = nd.s.split(/[\s,()]+/).filter(Boolean);
          // команды, появившиеся позже, не ломают старые скрипты со своим DEF room
          if (isCmd(w[0]) && !SOFT.test(w[0])) fail(`Имя «${w[0]}» занято командой`);
          ctx.doc.defs.set(w[0], { a: w.slice(1), b: nd.b });
        } else {
          let m, it;
          if (
            (m =
              /^([\p{L}_][\p{L}\p{N}_]*)\s*=\s*([\s\S]+?)\s+(?:TO|ДО)\s+([\s\S]+?)(?:\s+(?:STEP|ШАГ)\s+([\s\S]+))?$/iu.exec(
                nd.s,
              ))
          ) {
            const a = evalExpr(m[2], sc),
              b = evalExpr(m[3], sc),
              st = m[4] ? evalExpr(m[4], sc) : 1;
            if (!st) fail('Шаг цикла не может быть нулём');
            it = [];
            for (let x = a, q = 0; st > 0 ? x <= b + 1e-9 : x >= b - 1e-9; x = a + ++q * st) {
              if (q > 100000) fail('Слишком длинный цикл');
              it.push(x);
            }
          } else if ((m = /^([\p{L}_][\p{L}\p{N}_]*)\s+(?:IN|В)\s+([\s\S]+)$/iu.exec(nd.s))) {
            it = evalExpr(m[2], sc);
            if (!Array.isArray(it)) fail('FOR .. IN ждёт список');
          } else fail('Пиши так: FOR i = 0 TO 5  или  FOR x IN список');
          for (const x of it) {
            const q = new Scope(sc);
            q.own(m[1], x);
            made.push(...execBlock(ctx, nd.b, q));
          }
        }
      } catch (x) {
        if (x instanceof Err && !x.line) x.line = nd.n;
        throw x;
      }
    }
    return made;
  }
  function execLine(ctx, s, sc) {
    let bind = null,
      m = /^([\p{L}_][\p{L}\p{N}_]*)\s*=(?!=)\s*([\s\S]+)$/u.exec(s);
    if (m) {
      const w = m[2].split(/\s+/)[0];
      if (!sc.has(w) && (isCmd(w) || ctx.doc.defs.has(w))) {
        bind = m[1];
        s = m[2];
      } else {
        sc.set(m[1], evalExpr(m[2], sc));
        return [];
      }
    }
    const tk = tokenize(s);
    // список с номерами или чёрточками: «1. LINE ...», «- LINE ...»
    if (/^(\d+[.)]|[-*•])$/.test(tk[0]) && tk[1] && isCmd(tk[1])) tk.shift();
    const w = tk[0],
      df = ctx.doc.defs.get(w);
    let ids;
    if (df) {
      const q = new Scope(ctx.doc.scope),
        a = tk.slice(1);
      if (a.length !== df.a.length)
        fail(`«${w}» ждёт аргументов: ${df.a.length} (${df.a.join(' ')}), получено ${a.length}`);
      df.a.forEach((n, i) => q.own(n, tokVal(ctx, a[i], sc)));
      if (++ctx.deep > 60) fail('Слишком глубокая вложенность');
      ctx.deep = ctx.deep || 1;
      const n = ctx.n;
      ids = execBlock(ctx, df.b, q);
      ctx.n = n;
      ctx.deep--;
    } else {
      const c = isCmd(w);
      if (!c) fail(`Нет команды «${w}»${guess(w)}`);
      const a = new Args(ctx, tk.slice(1), sc, c.names[0]);
      ids = c.fn.call(ctx.doc, a, ctx) || [];
      if (a.i < a.t.length) fail(`${c.names[0]}: лишнее «${a.t[a.i]}». Формат: ${c.use}`);
      for (const k of Object.keys(a.kv))
        if (!a.used.has(k)) fail(`${c.names[0]}: нет параметра «${k}=». Формат: ${c.use}`);
    }
    if (bind) sc.set(bind, { sel: ids });
    return ids;
  }
  /* выполнить готовый кусок языка изнутри команды */
  AC.sub = (ctx, src) => {
    const n = ctx.n,
      m = ctx.doc.s.set.m;
    if (m) ctx.doc.s.set = { ...ctx.doc.s.set, m: 1 };
    try {
      return execBlock(ctx, parseBlock(logical(src)), new Scope(ctx.doc.scope));
    } catch (x) {
      if (x instanceof Err) x.line = n;
      throw x;
    } finally {
      if (m) ctx.doc.s.set = { ...ctx.doc.s.set, m };
      ctx.n = n;
    }
  };
  function guess(w) {
    const W = w.toUpperCase();
    let b = null,
      bd = 3;
    for (const n in CMD) {
      const d = lev(W, n);
      if (d < bd && n.length > 2) {
        bd = d;
        b = n;
      }
    }
    return b ? `. Может, ${b}` : '';
  }
  function lev(a, b) {
    if (Math.abs(a.length - b.length) > 2) return 9;
    let p = [...Array(b.length + 1).keys()];
    for (let i = 1; i <= a.length; i++) {
      const q = [i];
      for (let j = 1; j <= b.length; j++) q[j] = Math.min(q[j - 1] + 1, p[j] + 1, p[j - 1] + (a[i - 1] !== b[j - 1]));
      p = q;
    }
    return p[b.length];
  }
  function tokVal(ctx, t, sc) {
    const p = asPt(ctx, t, sc);
    return p || evalExpr(t, sc);
  }
  /* Точка так, как её написал человек. При SET m=100 это настоящие мм, а чертёж хранит мм листа */
  const mOf = (d) => d.s.set.m || 1,
    small = (d, p) => (mOf(d) === 1 ? p : rp(mul(p, 1 / mOf(d)))),
    big = (d, p) => (mOf(d) === 1 ? p : rp(mul(p, mOf(d))));
  AC.mOf = mOf;
  AC.big = big;
  function asPt(ctx, t, sc) {
    if (/^["'#]/.test(t)) return null;
    const rel = t[0] === '@',
      b = rel ? t.slice(1) : t,
      c = splitTop(b, ',');
    let p;
    if (c.length === 2) {
      const x = evalExpr(c[0], sc),
        y = evalExpr(c[1], sc);
      if (typeof x !== 'number' || typeof y !== 'number') return null;
      p = [x, y];
    } else if (c.length === 1) {
      const q = splitTop(b, '<');
      if (q.length === 2 && q[0] && q[1]) p = pol([0, 0], evalExpr(q[0], sc), evalExpr(q[1], sc) * D2R);
      else if (rel) fail(`Непонятная точка «${t}»`);
      else {
        const m = ID.exec(t);
        if (!m || !((m[0] === t && sc.has(t)) || t.includes('['))) return null;
        let v;
        try {
          v = evalExpr(t, sc);
        } catch {
          return null;
        }
        if (Array.isArray(v) && v.length === 2 && v.every((x) => typeof x === 'number')) return rp(v);
        return null;
      }
    } else return null;
    return rp(rel ? add(big(ctx.doc, ctx.last), p) : p);
  }
  const SELW = { ALL: 1, ВСЕ: 1, ВСЁ: 1, LAST: 2, ПОСЛ: 2 },
    SELP = /^(LAYER|СЛОЙ|TYPE|ТИП|WIN|ОКНО|CROSS|СЕК|BLOCK|БЛОК):(.+)$/i;
  class Args {
    constructor(ctx, tk, sc, name) {
      this.ctx = ctx;
      this.sc = sc;
      this.name = name;
      this.kv = {};
      this.used = new Set();
      this.t = [];
      this.i = 0;
      for (const t of tk) {
        const m = /^([\p{L}_][\p{L}\p{N}_.]*)=(?!=)([\s\S]*)$/u.exec(t);
        if ((m && name !== 'PLINE') || (m && !/^b$/i.test(m[1]))) this.kv[m[1].toLowerCase()] = m[2];
        else this.t.push(t);
      }
    }
    get more() {
      return this.i < this.t.length;
    }
    get peek() {
      return this.t[this.i];
    }
    use() {
      return CMD[this.name].use;
    }
    need(m) {
      fail(`${this.name}: ${m}. Формат: ${this.use()}`);
    }
    isPt() {
      return this.more && !!this.tryPt();
    }
    tryPt() {
      try {
        return asPt(this.ctx, this.peek, this.sc);
      } catch (e) {
        if (/,/.test(this.peek)) throw e;
        return null;
      }
    }
    pt(what = 'точка') {
      if (!this.more) this.need(`не хватает: ${what}`);
      const p = asPt(this.ctx, this.peek, this.sc);
      if (!p) this.need(`ожидалась ${what}, а тут «${this.peek}»`);
      this.i++;
      return (this.ctx.last = small(this.ctx.doc, p));
    }
    pts() {
      const o = [];
      while (this.isPt()) o.push(this.pt());
      return o;
    }
    num(what = 'число', d) {
      if (!this.more) {
        if (d !== undefined) return d;
        this.need(`не хватает: ${what}`);
      }
      const v = evalExpr(this.peek, this.sc);
      if (typeof v !== 'number' || !isFinite(v)) this.need(`ожидалось ${what}, а тут «${this.peek}»`);
      this.i++;
      return v;
    }
    isNum() {
      if (!this.more || this.isPt() || /^["']/.test(this.peek)) return false;
      try {
        return typeof evalExpr(this.peek, this.sc) === 'number';
      } catch {
        return false;
      }
    }
    str(what = 'текст в кавычках') {
      if (!this.more) this.need(`не хватает: ${what}`);
      const t = this.peek;
      let v;
      if (/^["']/.test(t) || this.sc.has((ID.exec(t) || [''])[0]) || /[([+]/.test(t)) v = evalExpr(t, this.sc);
      else v = t;
      this.i++;
      if (v && v.sel) this.need(`ожидался ${what}`);
      return typeof v === 'number' ? fnum(v) : String(v);
    }
    word(...w) {
      if (this.more && w.includes(this.peek.toUpperCase())) {
        this.i++;
        return true;
      }
      return false;
    }
    has(k) {
      return this.key(k) !== undefined;
    }
    key(k) {
      for (const n of [].concat(k))
        if (this.kv[n] !== undefined) {
          this.used.add(n);
          return this.kv[n];
        }
    }
    ev(k, d) {
      const v = this.key(k);
      return v === undefined ? d : evalExpr(v, this.sc);
    }
    /* длина в настоящих размерах: параметр или следующее число */
    len(k, d) {
      const v = this.kn(k, d);
      return v === undefined ? v : v / mOf(this.ctx.doc);
    }
    lnum(what, d) {
      return this.num(what, d) / mOf(this.ctx.doc);
    }
    kn(k, d) {
      const v = this.ev(k, d);
      if (v !== undefined && typeof v !== 'number') this.need(`${[].concat(k)[0]}= должно быть числом`);
      return v;
    }
    ks(k, d) {
      const v = this.key(k);
      if (v === undefined) return d;
      if (/^["']/.test(v)) return String(evalExpr(v, this.sc));
      const id = (ID.exec(v) || [''])[0];
      if (id && this.sc.has(id)) {
        const q = evalExpr(v, this.sc);
        return typeof q === 'number' ? fnum(q) : q;
      }
      if (/^[\[(]/.test(v) || (FN[id] && v[id.length] === '(')) {
        const q = evalExpr(v, this.sc);
        return typeof q === 'number' ? fnum(q) : q;
      }
      return v;
    }
    kp(k, d) {
      const v = this.key(k);
      if (v === undefined) return d;
      const p = asPt(this.ctx, v, this.sc) || this.need(`${[].concat(k)[0]}= должно быть точкой x,y`);
      return small(this.ctx.doc, p);
    }
    isSel() {
      if (!this.more) return false;
      const t = this.peek;
      if (/^#\d+/.test(t) || SELW[t.toUpperCase()] || SELP.test(t)) return true;
      const v = ID.exec(t);
      if (!v) return false;
      if (v[0] === t) {
        const x = this.sc.get(t);
        return !!(x && x.sel);
      }
      return false;
    }
    sel(opt) {
      const o = new Set(),
        d = this.ctx.doc;
      let any = false;
      while (this.isSel()) {
        any = true;
        for (const i of this.sel1(this.t[this.i++])) if (d.byId(i)) o.add(i);
      }
      if (!any && !opt) this.need('не выбраны объекты');
      const r = [...o].filter((i) => {
        const l = d.s.layers[d.byId(i).layer];
        return !(l && l.lock);
      });
      if (any && !r.length && !opt) this.need('под выбор не попал ни один объект');
      return r;
    }
    sel1(t) {
      if (t === undefined) this.need('не указан объект');
      const d = this.ctx.doc,
        E = d.s.ents;
      let m;
      if ((m = /^#(\d+)(?:-#?(\d+))?$/.exec(t))) {
        if (m[2]) return E.filter((e) => e.id >= +m[1] && e.id <= +m[2]).map((e) => e.id);
        if (!d.byId(+m[1])) fail(`Нет объекта ${t}`);
        return [+m[1]];
      }
      const w = SELW[t.toUpperCase()];
      if (w === 1) return E.map((e) => e.id);
      if (w === 2) return E.length ? [E[E.length - 1].id] : [];
      if ((m = SELP.exec(t))) {
        const k = m[1].toUpperCase(),
          v = /^["']/.test(m[2]) ? evalExpr(m[2], this.sc) : m[2];
        if (k === 'LAYER' || k === 'СЛОЙ') return E.filter((e) => e.layer === v).map((e) => e.id);
        if (k === 'BLOCK' || k === 'БЛОК') return E.filter((e) => e.b === v).map((e) => e.id);
        if (k === 'TYPE' || k === 'ТИП')
          return E.filter((e) => e.t === v.toLowerCase() || TN[e.t] === v.toLowerCase()).map((e) => e.id);
        const n = splitTop(v, ',').map((x) => evalExpr(x, this.sc) / mOf(d));
        if (n.length !== 4) fail(`${k}: нужно x1,y1,x2,y2`);
        return d.inBox(
          [Math.min(n[0], n[2]), Math.min(n[1], n[3]), Math.max(n[0], n[2]), Math.max(n[1], n[3])],
          k === 'CROSS' || k === 'СЕК',
        );
      }
      const q = this.sc.get(t);
      if (!q || !q.sel) fail(`«${t}» не объект. Нужно #номер, имя, LAST или LAYER:имя`);
      return d.live(q.sel);
    }
    color() {
      // номер или слово: red, синий
      const k = ['color', 'цвет'].find((q) => this.has(q));
      if (!k) return undefined;
      const v = String(this.kv[k]).replace(/["']/g, '').toLowerCase();
      if (!(v in CNAME)) return this.kn(k);
      this.used.add(k);
      return CNAME[v];
    }
    props() {
      const o = {};
      const l = this.ks(['layer', 'слой']);
      if (l !== undefined) o.layer = l;
      const c = this.color();
      if (c !== undefined) o.col = c;
      const w = this.kn('lw');
      if (w !== undefined) o.lw = w;
      const t = this.ks('lt');
      if (t !== undefined) o.lt = ltName(t);
      return o;
    }
  }
  const CNAME = {
    red: 1,
    красный: 1,
    yellow: 2,
    жёлтый: 2,
    желтый: 2,
    green: 3,
    зелёный: 3,
    зеленый: 3,
    cyan: 4,
    голубой: 4,
    blue: 5,
    синий: 5,
    magenta: 6,
    фиолетовый: 6,
    white: 7,
    black: 7,
    белый: 7,
    чёрный: 7,
    черный: 7,
    gray: 8,
    grey: 8,
    серый: 8,
  };
  const ltName = (t) => {
    const u = String(t).toUpperCase(),
      n = LTN[u] || u;
    if (!LT[n]) fail(`Нет типа линии «${t}». Есть: ${Object.keys(LT).join(', ')}`);
    return n;
  };
  const CMD = {},
    LIST = [];
  AC.cmd = function (names, use, help, fn, grp) {
    const c = { names: names.split(' '), use, help, fn, grp };
    LIST.push(c);
    for (const n of c.names) CMD[n] = c;
  };
  const CL = ['C', 'С', 'CLOSE', 'З', 'ЗАМКНУТЬ']; // латинская и русская С

  Object.assign(AC, {
    STDL: Object.keys(LAYERS),
    Doc,
    Err,
    fail,
    CMD,
    LIST,
    FONT,
    LT,
    TN,
    PAT,
    CL,
    D2R,
    TAU,
    EPS,
    G: {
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
      bulgeSeg,
      segBulge,
      arc3,
      arcN,
      flat,
      inPoly,
      area,
      boxOf,
      boxU,
      boxHit,
      mMul,
      mPt,
      mVec,
      mT,
      mS,
      mR,
      mMir,
      about,
    },
    glyph,
    glyphLoops,
    textW,
    textLines,
    inkShift,
    lineBox,
    wrapText,
    fitText,
    spec,
    fnum,
    pathOf,
    segsToEnt,
    segsToPl,
    keep,
    xform,
    dimGeom,
    leadGeom,
    plainParts,
    inBlock,
    noCycles,
    cleanEnt,
    loopSegs,
    loopPts,
    hatchLines,
    patAng,
    evalExpr,
    Scope,
    logical,
    tokenize,
    ltName,
    descr,
  });
  return AC;
});
