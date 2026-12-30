/* AutoCraft: запись и чтение DXF, вывод в SVG, PDF и картинку. Без зависимостей. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports)
    module.exports = factory(require('./lib.js'), require('./dxfbase.js'));
  else factory(root.AutoCraft, root.ACDxfBase);
})(typeof self !== 'undefined' ? self : this, function (AC, BASE) {
  'use strict';
  const { G, LT, D2R, TAU, fail, textW, dimGeom, leadGeom, patAng, pathOf, xform, keep } = AC,
    { add, sub, mul, dist, mid, ang, pol, norm, rd, rp, A, L, sPt, flat, mMul, mT, mS, mR, mVec, boxU, segBulge } = G;

  /* ───────── Цвета ───────── */
  const ACI = {
    1: [255, 0, 0],
    2: [255, 255, 0],
    3: [0, 255, 0],
    4: [0, 255, 255],
    5: [0, 0, 255],
    6: [255, 0, 255],
    7: [0, 0, 0],
    8: [128, 128, 128],
    9: [192, 192, 192],
  };
  function aci(n) {
    n = Math.abs(n | 0);
    if (ACI[n]) return ACI[n];
    if (n >= 250 && n < 256) {
      const v = Math.round(51 + (n - 250) * 40.8);
      return [v, v, v];
    }
    if (n < 10 || n > 255) return [0, 0, 0];
    const h = Math.floor(n / 10 - 1) * 15,
      v = [1, 0.65, 0.5, 0.3, 0.15][Math.floor((n % 10) / 2)],
      s = n % 2 ? 0.5 : 1,
      f = (k) => {
        const q = (k + h / 60) % 6;
        return Math.round(255 * v * (1 - s * Math.max(0, Math.min(q, 4 - q, 1))));
      };
    return [f(5), f(3), f(1)];
  }
  const paper = (n) =>
    ({
      1: [200, 30, 30],
      2: [150, 120, 0],
      3: [0, 125, 60],
      4: [0, 125, 140],
      5: [20, 70, 190],
      6: [150, 30, 150],
      7: [0, 0, 0],
      8: [110, 110, 110],
      9: [150, 150, 150],
    })[n] || aci(n).map((v) => Math.round(v * 0.8));
  AC.aci = aci;
  AC.paperColor = paper;
  function* items(d, o = {}) {
    for (const e of d.ents) {
      if (!d.style(e).on) continue;
      for (const q of d.prims(e)) {
        const s = d.style(q);
        if (!s.on) continue;
        yield { q, col: o.color ? paper(s.color) : [0, 0, 0], lw: s.lw, lt: LT[s.lt] || [] };
      }
    }
  }
  const area_ = (d, o) =>
    o.box ||
    (d.s.sheet && !o.all
      ? [0, 0, d.s.sheet.W, d.s.sheet.H]
      : (() => {
          const b = d.extents();
          return [b[0] - 5, b[1] - 5, b[2] + 5, b[3] + 5];
        })());
  const n2 = (v) => {
    const r = Math.round(v * 1e3) / 1e3;
    return Object.is(r, -0) ? '0' : String(r);
  };

  /* ───────── SVG ───────── */
  AC.toSVG = function (d, o = {}) {
    const b = area_(d, o),
      W = b[2] - b[0],
      H = b[3] - b[1],
      g = new Map(),
      out = [];
    const P = (p) => n2(p[0] - b[0]) + ' ' + n2(b[3] - p[1]),
      rgb = (c) => '#' + c.map((v) => v.toString(16).padStart(2, '0')).join('');
    for (const { q, col, lw, lt } of items(d, o)) {
      const c = rgb(col);
      if (q.k === 's')
        out.push(
          `<path d="M${q.pts.map(P).join('L')}${q.closed ? 'Z' : ''}" fill="none" stroke="${c}" stroke-width="${lw}"${lt.length ? ` stroke-dasharray="${lt.map(Math.abs).join(' ')}"` : ''}/>`,
        );
      else if (q.k === 'f')
        out.push(
          `<path d="${q.loops.map((l) => 'M' + l.map(P).join('L') + 'Z').join('')}" fill="${c}" fill-rule="evenodd"/>`,
        );
      else {
        const k = q.h / AC.FONT.cap,
          r = q.rot * D2R,
          cs = Math.cos(r),
          sn = Math.sin(r);
        let x = 0;
        for (const ch of q.s) {
          const gl = AC.glyph(ch);
          if (gl[1]) {
            if (!g.has(ch)) g.set(ch, g.size);
            const z = add(q.p, [cs * x, sn * x]);
            out.push(
              `<use href="#g${g.get(ch)}" fill="${c}" transform="matrix(${[cs * k * q.wf, -sn * k * q.wf, -sn * k, -cs * k].map((v) => +v.toFixed(7)).join(' ')} ${n2(z[0] - b[0])} ${n2(b[3] - z[1])})"/>`,
            );
          }
          x += gl[0] * k * q.wf;
        }
      }
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${n2(W)}mm" height="${n2(H)}mm" viewBox="0 0 ${n2(W)} ${n2(H)}" stroke-linecap="round" stroke-linejoin="round"><defs>${[...g].map(([ch, i]) => `<path id="g${i}" d="${AC.glyph(ch)[1]}"/>`).join('')}</defs><rect width="100%" height="100%" fill="#fff"/>${out.join('\n')}</svg>`;
  };

  /* ───────── PDF (вектор, текст ищется и копируется) ───────── */
  AC.toPDF = function (d, o = {}) {
    const b = area_(d, o),
      W = b[2] - b[0],
      H = b[3] - b[1],
      K = 72 / 25.4,
      enc = [],
      idx = new Map(),
      code = (ch) => {
        if (!idx.has(ch)) {
          idx.set(ch, enc.length);
          enc.push(ch);
        }
        return idx.get(ch);
      },
      out = [`${K} 0 0 ${K} 0 0 cm 1 J 1 j`];
    let st = '';
    const P = (p) => n2(p[0] - b[0]) + ' ' + n2(p[1] - b[1]);
    for (const { q, col, lw, lt } of items(d, o)) {
      const c = col.map((v) => n2(v / 255)).join(' ');
      if (q.k === 's') {
        const s = `${c} RG ${lw} w [${lt.map((v) => n2(Math.abs(v))).join(' ')}] 0 d`;
        if (s !== st) {
          out.push(s);
          st = s;
        }
        out.push(q.pts.map((p, i) => P(p) + (i ? ' l' : ' m')).join(' ') + (q.closed ? ' s' : ' S'));
      } else if (q.k === 'f')
        out.push(
          `${c} rg ` + q.loops.map((l) => l.map((p, i) => P(p) + (i ? ' l' : ' m')).join(' ') + ' h').join(' ') + ' f*',
        );
      else {
        const r = q.rot * D2R,
          cs = Math.cos(r),
          sn = Math.sin(r),
          T = [];
        let x = 0,
          cur = -1,
          hx = '',
          x0 = 0;
        const fl = () => {
          if (hx) {
            const z = add(q.p, [cs * x0, sn * x0]);
            T.push(
              `/F${cur} ${n2(q.h)} Tf ${[cs * q.wf, sn * q.wf, -sn, cs].map((v) => +v.toFixed(6)).join(' ')} ${P(z)} Tm <${hx}> Tj`,
            );
          }
          hx = '';
        };
        for (const ch of q.s) {
          const i = code(ch),
            f = i >> 8;
          if (f !== cur) {
            fl();
            cur = f;
            x0 = x;
          }
          hx += (i & 255).toString(16).padStart(2, '0');
          x += (AC.glyph(ch)[0] / AC.FONT.cap) * q.h * q.wf;
        }
        fl();
        out.push(`BT ${c} rg ${T.join(' ')} ET`);
      }
    }
    const objs = [],
      ob = (s) => {
        objs.push(s);
        return objs.length;
      },
      stream = (s, x = '') => {
        const z = AC.deflate ? AC.deflate(s) : null;
        return z
          ? { h: `<<${x}/Length ${z.length}/Filter/FlateDecode>>`, z }
          : `<<${x}/Length ${s.length}>>\nstream\n${s}\nendstream`;
      };
    ob('');
    ob('');
    const page = ob(''),
      cont = ob(stream(out.join('\n'))),
      fonts = [];
    const cap = AC.FONT.cap;
    for (let f = 0; f * 256 < enc.length; f++) {
      const cs = enc.slice(f * 256, f * 256 + 256),
        pr = cs.map((ch, i) => {
          const g = AC.glyph(ch),
            t = g[1].match(/[MLHVQZ]|-?\d+/g) || [];
          let c = '',
            x = 0,
            y = 0,
            k = 0,
            s = `${g[0]} 0 d0 `;
          const n = () => +t[k++];
          let any = false;
          while (k < t.length) {
            if (/[A-Z]/.test(t[k])) c = t[k++];
            if (c === 'M') {
              x = n();
              y = n();
              s += `${x} ${y} m `;
              c = 'L';
              any = true;
            } else if (c === 'L') {
              x = n();
              y = n();
              s += `${x} ${y} l `;
            } else if (c === 'H') {
              x = n();
              s += `${x} ${y} l `;
            } else if (c === 'V') {
              y = n();
              s += `${x} ${y} l `;
            } else if (c === 'Q') {
              const a = n(),
                q = n(),
                X = n(),
                Y = n();
              s += `${n2(x + (2 / 3) * (a - x))} ${n2(y + (2 / 3) * (q - y))} ${n2(X + (2 / 3) * (a - X))} ${n2(Y + (2 / 3) * (q - Y))} ${X} ${Y} c `;
              x = X;
              y = Y;
            } else if (c === 'Z') s += 'h ';
          }
          return `/c${i} ${ob(stream(s + (any ? 'f' : '')))} 0 R`;
        });
      const h4 = (ch) => [...Array(ch.length)].map((_, i) => ch.charCodeAt(i).toString(16).padStart(4, '0')).join(''),
        uni = cs.map((ch, i) => `<${i.toString(16).padStart(2, '0')}> <${h4(ch)}>`),
        bl = [];
      for (let i = 0; i < uni.length; i += 100)
        bl.push(`${Math.min(100, uni.length - i)} beginbfchar\n${uni.slice(i, i + 100).join('\n')}\nendbfchar`);
      const tu = ob(
        stream(
          `/CIDInit /ProcSet findresource begin 12 dict begin begincmap /CMapName /AC def /CMapType 2 def 1 begincodespacerange <00> <ff> endcodespacerange\n${bl.join('\n')}\nendcmap end end`,
        ),
      );
      fonts.push(
        `/F${f} ${ob(`<</Type/Font/Subtype/Type3/FontBBox[-300 -600 2600 2200]/FontMatrix[${1 / cap} 0 0 ${1 / cap} 0 0]/CharProcs<<${pr.join('')}>>/Encoding<</Type/Encoding/Differences[0${cs.map((_, i) => `/c${i}`).join('')}]>>/FirstChar 0/LastChar ${cs.length - 1}/Widths[${cs.map((ch) => AC.glyph(ch)[0]).join(' ')}]/ToUnicode ${tu} 0 R/Resources<<>>>>`)} 0 R`,
      );
    }
    objs[0] = '<</Type/Catalog/Pages 2 0 R>>';
    objs[1] = `<</Type/Pages/Kids[${page} 0 R]/Count 1>>`;
    objs[2] = `<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${n2(W * K)} ${n2(H * K)}]/Contents ${cont} 0 R/Resources<</Font<<${fonts.join('')}>>>>>>`;
    const info = ob('<</Producer(AutoCraft)>>');
    const parts = [],
      bin = (s) => {
        const u = new Uint8Array(s.length);
        for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i);
        return u;
      };
    let len = 0;
    const push = (x) => {
        const u = typeof x === 'string' ? bin(x) : x;
        parts.push(u);
        len += u.length;
      },
      off = [];
    push('%PDF-1.5\n%\xe2\xe3\xcf\xd3\n');
    objs.forEach((s, i) => {
      off.push(len);
      push(`${i + 1} 0 obj\n`);
      if (typeof s === 'string') push(s);
      else {
        push(s.h + '\nstream\n');
        push(s.z);
        push('\nendstream');
      }
      push('\nendobj\n');
    });
    const x = len;
    push(
      `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${off.map((v) => String(v).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<</Size ${objs.length + 1}/Root 1 0 R/Info ${info} 0 R>>\nstartxref\n${x}\n%%EOF`,
    );
    const r = new Uint8Array(len);
    let p = 0;
    for (const u of parts) {
      r.set(u, p);
      p += u.length;
    }
    return r;
  };

  /* ───────── Растр (для нейронки и консоли) ───────── */
  const dashed = (pts, closed, lt) => {
    if (!lt.length) return [closed ? [...pts, pts[0]] : pts];
    const p = closed ? [...pts, pts[0]] : pts,
      out = [];
    let i = 0,
      left = Math.abs(lt[0]),
      on = true,
      cur = [p[0]];
    for (let k = 1; k < p.length; k++) {
      let a = p[k - 1],
        b = p[k],
        d = dist(a, b);
      while (d > left) {
        const q = [a[0] + ((b[0] - a[0]) * left) / d, a[1] + ((b[1] - a[1]) * left) / d];
        if (on) {
          cur.push(q);
          out.push(cur);
        }
        d -= left;
        a = q;
        on = !on;
        i = (i + 1) % lt.length;
        left = Math.abs(lt[i]);
        cur = [q];
      }
      left -= d;
      if (on) cur.push(b);
    }
    if (on && cur.length > 1) out.push(cur);
    return out;
  };
  AC.dashed = dashed;
  AC.raster = function (d, o = {}) {
    const b = area_(d, o);
    let s = o.dpi ? o.dpi / 25.4 : (o.width || 1600) / (b[2] - b[0]);
    s = Math.min(s, 9000 / Math.max(b[2] - b[0], b[3] - b[1]));
    const W = Math.max(1, Math.round((b[2] - b[0]) * s)),
      H = Math.max(1, Math.round((b[3] - b[1]) * s)),
      px = new Uint8Array(W * H * 3).fill(255),
      SS = 4,
      cov = new Float32Array(W + 2),
      P = (p) => [(p[0] - b[0]) * s, (b[3] - p[1]) * s];
    function fill(loops, c, eo) {
      let y0 = Infinity,
        y1 = -Infinity;
      for (const l of loops)
        for (const p of l) {
          if (p[1] < y0) y0 = p[1];
          if (p[1] > y1) y1 = p[1];
        }
      const r0 = Math.max(0, Math.floor(y0 * SS)),
        r1 = Math.min(H * SS - 1, Math.ceil(y1 * SS));
      if (r1 < r0) return;
      const rows = new Array(r1 - r0 + 1);
      for (const l of loops)
        for (let i = 0, j = l.length - 1; i < l.length; j = i++) {
          let p = l[j],
            q = l[i],
            w = 1;
          if (p[1] === q[1]) continue;
          if (p[1] > q[1]) {
            [p, q] = [q, p];
            w = -1;
          }
          const m = (q[0] - p[0]) / (q[1] - p[1]);
          for (let r = Math.max(r0, Math.ceil(p[1] * SS - 0.5)); r <= r1 && (r + 0.5) / SS < q[1]; r++)
            (rows[r - r0] || (rows[r - r0] = [])).push([p[0] + ((r + 0.5) / SS - p[1]) * m, w]);
        }
      for (let y = (r0 / SS) | 0; y <= ((r1 / SS) | 0); y++) {
        let lo = W,
          hi = -1;
        for (let k = 0; k < SS; k++) {
          const R = rows[y * SS + k - r0];
          if (!R) continue;
          R.sort((a, z) => a[0] - z[0]);
          let w = 0;
          for (let i = 0; i + 1 < R.length; i++) {
            w += R[i][1];
            if (eo ? i % 2 : !w) continue;
            const a = Math.max(0, R[i][0]),
              z = Math.min(W, R[i + 1][0]);
            if (z <= a) continue;
            const ia = a | 0,
              iz = Math.min(W - 1, z | 0);
            if (ia === iz) cov[ia] += z - a;
            else {
              cov[ia] += ia + 1 - a;
              for (let x = ia + 1; x < iz; x++) cov[x] += 1;
              cov[iz] += z - iz;
            }
            if (ia < lo) lo = ia;
            if (iz > hi) hi = iz;
          }
        }
        for (let x = lo; x <= hi; x++) {
          const v = Math.min(1, cov[x] / SS);
          cov[x] = 0;
          if (v <= 0) continue;
          const i = (y * W + x) * 3;
          for (let k = 0; k < 3; k++) px[i + k] += (c[k] - px[i + k]) * v;
        }
      }
    }
    const cyc = (p, r) => {
      const n = Math.max(6, Math.min(24, Math.ceil(r * 3))),
        o = [];
      for (let i = 0; i < n; i++) o.push([p[0] + r * Math.cos((i * TAU) / n), p[1] + r * Math.sin((i * TAU) / n)]);
      return o;
    };
    const stroke = (pts, w, c) => {
      const r = Math.max(w * s, o.min || 1) / 2,
        out = [];
      for (let i = 1; i < pts.length; i++) {
        const a = pts[i - 1],
          z = pts[i],
          l = dist(a, z);
        if (l < 1e-6) continue;
        const n = [(-(z[1] - a[1]) / l) * r, ((z[0] - a[0]) / l) * r];
        out.push([add(a, n), sub(a, n), sub(z, n), add(z, n)].reverse());
      }
      if (r > 0.8) for (const p of pts) out.push(cyc(p, r));
      for (const l of out) if (G.area(l) < 0) l.reverse();
      fill(out, c);
    };
    for (const { q, col, lw, lt } of items(d, o)) {
      if (q.k === 's') for (const l of dashed(q.pts, q.closed, lt)) stroke(l.map(P), lw, col);
      else if (q.k === 'f')
        fill(
          q.loops.map((l) => l.map(P)),
          col,
          1,
        );
      else {
        const k = q.h / AC.FONT.cap,
          r = q.rot * D2R,
          cs = Math.cos(r),
          sn = Math.sin(r);
        let x = 0;
        for (const ch of q.s) {
          const lp = AC.glyphLoops(ch);
          if (lp.length)
            fill(
              lp.map((l) =>
                l.map((p) => {
                  const X = x + p[0] * k * q.wf,
                    Y = p[1] * k;
                  return P([q.p[0] + cs * X - sn * Y, q.p[1] + sn * X + cs * Y]);
                }),
              ),
              col,
            );
          x += AC.glyph(ch)[0] * k * q.wf;
        }
      }
    }
    return { w: W, h: H, px };
  };
  AC.toPNG = function (d, o = {}) {
    // нужен zlib (Node)
    const { w, h, px } = AC.raster(d, o),
      raw = Buffer.alloc(h * (w * 3 + 1));
    for (let y = 0; y < h; y++) Buffer.from(px.buffer, y * w * 3, w * 3).copy(raw, y * (w * 3 + 1) + 1);
    const z = require('zlib'),
      T = [];
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      T[n] = c >>> 0;
    }
    const crc = (b) => {
      let c = 0xffffffff;
      for (const v of b) c = T[(c ^ v) & 255] ^ (c >>> 8);
      return (c ^ 0xffffffff) >>> 0;
    };
    const ck = (t, b) => {
        const q = Buffer.concat([Buffer.from(t), b]),
          l = Buffer.alloc(4),
          c = Buffer.alloc(4);
        l.writeUInt32BE(b.length);
        c.writeUInt32BE(crc(q));
        return Buffer.concat([l, q, c]);
      },
      hd = Buffer.alloc(13);
    hd.writeUInt32BE(w, 0);
    hd.writeUInt32BE(h, 4);
    hd[8] = 8;
    hd[9] = 2;
    const ph = Buffer.alloc(9),
      dpm = Math.round(w / ((area_(d, o)[2] - area_(d, o)[0]) / 1000));
    ph.writeUInt32BE(dpm, 0);
    ph.writeUInt32BE(dpm, 4);
    ph[8] = 1;
    return Buffer.concat([
      Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
      ck('IHDR', hd),
      ck('pHYs', ph),
      ck('IDAT', z.deflateSync(raw)),
      ck('IEND', Buffer.alloc(0)),
    ]);
  };

  /* ───────── DXF: запись (AutoCAD 2007 и новее, UTF-8) ───────── */
  const LWS = [0, 5, 9, 13, 15, 18, 20, 25, 30, 35, 40, 50, 53, 60, 70, 80, 90, 100, 106, 120, 140, 158, 200, 211],
    lwc = (v) => LWS.reduce((a, b) => (Math.abs(b - v * 100) < Math.abs(a - v * 100) ? b : a));
  const LTD = { CONTINUOUS: 'Continuous', DASHED: 'DASHED', CENTER: 'CENTER', PHANTOM: 'PHANTOM', DOT: 'DOT' },
    LTT = {
      DASHED: 'Штриховая',
      CENTER: 'Осевая штрихпунктирная',
      PHANTOM: 'Штрихпунктирная с двумя точками',
      DOT: 'Точечная',
    };
  const shiftC = (p, s, e, k) => {
    const x = k * AC.inkShift(s, e.h, e.wf || 1),
      a = ((e.rot || 0) * Math.PI) / 180;
    return [p[0] + x * Math.cos(a), p[1] + x * Math.sin(a)];
  };
  AC.toDXF = function (d) {
    d = AC.real(d); // при масштабе m=100 в AutoCAD уходят настоящие размеры
    const o = [];
    let hn = 0x100;
    const H = () => (hn++).toString(16).toUpperCase(),
      w = (...a) => {
        for (let i = 0; i < a.length; i += 2)
          o.push(
            a[i],
            typeof a[i + 1] === 'number' && !Number.isInteger(a[i + 1]) ? String(+a[i + 1].toFixed(9)) : a[i + 1],
          );
      },
      pt = (p, c = 10) => w(c, rd(p[0]), c + 10, rd(p[1]), c + 20, 0);
    const S = d.s,
      name = (s) =>
        String(s)
          .replace(/[\u0000-\u001f]/g, ' ')
          .replace(/[<>\/\\":;?*|=`,]/g, '_'),
      dims = [],
      styles = new Map(),
      dsty = (e) => {
        const h = e.h || 3.5,
          lf = e.lf || 1,
          k = `ГОСТ_${String(h).replace('.', '-')}${lf !== 1 ? '_x' + String(lf).replace('.', '-') : ''}${e.tick ? '_засечки' : ''}`;
        if (!styles.has(k)) styles.set(k, { h, lf, k, tick: e.tick });
        return k;
      };
    for (const e of [...S.ents, ...Object.values(S.blocks).flatMap((b) => b.ents)])
      if (e.t === 'dim' || e.t === 'leader') dsty(e);
    if (!styles.size) dsty({});
    for (const e of S.ents) if (e.t === 'dim') dims.push(e);
    const box = d.extents(),
      clean = (s) => AC.spec(s).replace(/\^/g, '^ ').replace(/\n/g, ' ');
    const head = (t, e, own) => {
      const h = H();
      w(0, t, 5, h, 330, own, 100, 'AcDbEntity', 8, name(e.layer || '0'));
      if (e.lt) w(6, LTD[e.lt]);
      if (e.col !== undefined) w(62, e.col);
      if (e.lw !== undefined) w(370, lwc(e.lw));
      return h;
    };
    const txt = (e, s) => {
      const al = e.al || 'bl',
        ha = { l: 0, c: 1, r: 2 }[al[1]],
        va = { b: 0, m: 2, t: 3 }[al[0]],
        ln = AC.textLines({ ...e, s })[0];
      w(100, 'AcDbText');
      pt(ln ? ln.p : e.p);
      w(40, e.h, 1, clean(s));
      if (e.rot) w(50, e.rot);
      if (e.wf && e.wf !== 1) w(41, e.wf);
      w(51, 15, 7, 'GOST');
      if (ha) w(72, ha);
      // AutoCAD ставит по центру букву до наклона, поэтому точку сдвигаем заранее
      if (ha || va) pt(ha === 1 ? shiftC(e.p, s, e, 1) : e.p, 11);
      return va;
    };
    function ent(e, own) {
      switch (e.t) {
        case 'line':
          head('LINE', e, own);
          w(100, 'AcDbLine');
          pt(e.a);
          pt(e.b, 11);
          break;
        case 'circle':
          head('CIRCLE', e, own);
          w(100, 'AcDbCircle');
          pt(e.c);
          w(40, e.r);
          break;
        case 'arc':
          head('ARC', e, own);
          w(100, 'AcDbCircle');
          pt(e.c);
          w(40, e.r, 100, 'AcDbArc', 50, e.a0, 51, e.a1);
          break;
        case 'ellipse': {
          const f = e.rx >= e.ry,
            a = f ? e.rx : e.ry,
            b = f ? e.ry : e.rx,
            r = ((e.rot || 0) + (f ? 0 : 90)) * D2R;
          head('ELLIPSE', e, own);
          w(100, 'AcDbEllipse');
          pt(e.c);
          pt([a * Math.cos(r), a * Math.sin(r)], 11);
          w(210, 0, 220, 0, 230, 1, 40, b / a, 41, 0, 42, TAU);
          break;
        }
        case 'pline':
          head('LWPOLYLINE', e, own);
          w(100, 'AcDbPolyline', 90, e.p.length, 70, (e.closed ? 1 : 0) + 128, 43, e.w || 0);
          for (const p of e.p) {
            w(10, p[0], 20, p[1]);
            if (p[2]) w(42, p[2]);
          }
          break;
        case 'point':
          head('POINT', e, own);
          w(100, 'AcDbPoint');
          pt(e.p);
          break;
        case 'text':
          if (/\n/.test(e.s)) {
            head('MTEXT', e, own);
            w(100, 'AcDbMText');
            pt(e.p);
            w(
              40,
              e.h,
              41,
              0,
              71,
              { tl: 1, tc: 2, tr: 3, ml: 4, mc: 5, mr: 6, bl: 7, bc: 8, br: 9 }[e.al || 'bl'],
              72,
              1,
            );
            let s = AC.spec(e.s)
              .replace(/[\\{}]/g, '\\$&')
              .replace(/\n/g, '\\P');
            if (e.wf && e.wf !== 1) s = `{\\W${e.wf};${s}}`;
            while (s.length > 240) {
              w(3, s.slice(0, 240));
              s = s.slice(240);
            }
            w(1, s, 7, 'GOST');
            if (e.rot) w(50, e.rot);
            w(73, 2, 44, 0.96);
          } else {
            head('TEXT', e, own);
            const v = txt(e, e.s);
            w(100, 'AcDbText');
            if (v) w(73, v);
          }
          break;
        case 'hatch': {
          const sol = e.pat === 'SOLID',
            nm = sol ? 'SOLID' : e.pat === 'ANSI37' || e.pat === 'NET' ? 'ANSI37' : 'ANSI31',
            as = sol ? [] : patAng(e);
          head('HATCH', e, own);
          w(
            100,
            'AcDbHatch',
            10,
            0,
            20,
            0,
            30,
            0,
            210,
            0,
            220,
            0,
            230,
            1,
            2,
            nm,
            70,
            sol ? 1 : 0,
            71,
            0,
            91,
            e.loops.length,
          );
          e.loops.forEach((l, i) => {
            const b = l.some((p) => p[2]);
            w(92, i ? 2 : 3, 72, b ? 1 : 0, 73, 1, 93, l.length);
            for (const p of l) {
              w(10, p[0], 20, p[1]);
              if (b) w(42, p[2] || 0);
            }
            w(97, 0);
          });
          w(75, 0, 76, 1);
          if (!sol) {
            w(52, as[0] - 45, 41, (e.sp || 3) / 3.175, 77, 0, 78, as.length);
            for (const a of as) {
              const n = [-Math.sin(a * D2R) * e.sp, Math.cos(a * D2R) * e.sp];
              w(53, a, 43, 0, 44, 0, 45, n[0], 46, n[1], 79, 0);
            }
          }
          w(98, 0);
          break;
        }
        case 'insert': {
          const b = S.blocks[e.b];
          if (!b) break;
          const at = (b.atts || []).filter((a) => !a.hide);
          const h = head('INSERT', e, own);
          w(100, 'AcDbBlockReference');
          if (at.length) w(66, 1);
          w(2, name(e.b));
          pt(e.p);
          w(41, e.sx ?? 1, 42, e.sy ?? 1, 43, 1);
          if (e.rot) w(50, e.rot);
          if (!at.length) break;
          const m = mMul(mT(...e.p), mMul(mR(e.rot || 0), mS(e.sx ?? 1, e.sy ?? 1)));
          for (const a of at) {
            const s = String((e.at && e.at[a.tag]) ?? a.def ?? ''),
              t = xform(
                {
                  t: 'text',
                  s: s || ' ',
                  p: a.p,
                  h: a.h,
                  al: a.al,
                  rot: a.rot || 0,
                  layer: a.layer || 'Текст',
                  ...AC.fitText(s, a),
                },
                m,
              );
            head('ATTRIB', t, h);
            const v = txt(t, s);
            w(100, 'AcDbAttribute', 2, name(a.tag), 70, 0);
            if (v) w(74, v);
          }
          w(0, 'SEQEND', 5, H(), 330, h, 100, 'AcDbEntity', 8, name(e.layer || '0'));
          break;
        }
        case 'leader': {
          const g = leadGeom(e);
          if (e.dot) {
            g.ln.forEach((l) => ent({ ...keep(e), t: 'pline', p: l }, own));
            g.ar.forEach((l) => ent({ ...keep(e), t: 'hatch', pat: 'SOLID', loops: [l] }, own));
          } else {
            const l = g.ln[0];
            head('LEADER', e, own);
            w(100, 'AcDbLeader', 3, dsty(e), 71, 1, 72, 0, 73, 3, 74, 1, 75, 0, 40, e.h, 41, 0, 76, l.length);
            l.forEach((p) => pt(p));
            w(210, 0, 220, 0, 230, 1);
          }
          g.tx.forEach((t) => ent({ ...keep(e), t: 'text', rot: 0, ...t }, own));
          break;
        }
        case 'dim': {
          const g = dimGeom(e),
            bn = '*D' + (dims.indexOf(e) + 1);
          if (!dims.includes(e)) {
            AC.plainParts(e).forEach((q) => ent(q, own));
            break;
          }
          head('DIMENSION', e, own);
          const ty = { lin: 0, ali: 1, dia: 3, rad: 4, ang: 5 }[e.k];
          w(100, 'AcDbDimension', 2, bn);
          const tm = add(g.t.p, mVec(mR(g.t.rot), [0, g.t.h / 2]));
          if (e.k === 'lin' || e.k === 'ali') pt(g.alt.B1);
          else if (e.k === 'rad') pt(e.c);
          else if (e.k === 'dia') pt(g.alt.O);
          else pt(e.p);
          pt(tm, 11);
          w(70, ty + 32 + (e.tp ? 128 : 0), 71, 5, 42, e.k === 'ang' ? g.val * D2R : g.val);
          if (e.txt) w(1, clean(e.txt));
          w(3, dsty(e));
          if (e.k === 'lin' || e.k === 'ali') {
            w(100, 'AcDbAlignedDimension');
            pt(e.a, 13);
            pt(e.b, 14);
            if (e.k === 'lin') w(50, e.ang || 0, 100, 'AcDbRotatedDimension');
          } else if (e.k === 'rad') {
            w(100, 'AcDbRadialDimension');
            pt(g.alt.T, 15);
            w(40, 0);
          } else if (e.k === 'dia') {
            w(100, 'AcDbDiametricDimension');
            pt(g.alt.T, 15);
            w(40, 0);
          } else {
            w(100, 'AcDb3PointAngularDimension');
            pt(e.a, 13);
            pt(e.b, 14);
            pt(e.c, 15);
          }
          break;
        }
      }
    }
    const dimParts = (e) => {
      const g = dimGeom(e),
        k = { layer: '0' };
      return [
        ...(g.tk || []).map((l) => ({ ...k, t: 'line', a: l[0], b: l[1], lw: 0.5 })),
        ...g.ln.map((l) => (l.length === 2 ? { ...k, t: 'line', a: l[0], b: l[1] } : { ...k, t: 'pline', p: l })),
        ...g.ar.map((l) => ({ ...k, t: 'solid', p: l })),
        { ...k, t: 'text', ...g.t },
      ];
    };
    const ent0 = ent,
      entD = (e, own) => {
        if (e.t !== 'solid') return ent0(e, own);
        head('SOLID', e, own);
        w(100, 'AcDbTrace');
        pt(e.p[0]);
        pt(e.p[1], 11);
        pt(e.p[2], 12);
        pt(e.p[2], 13);
      };
    const usedB = Object.values(S.blocks),
      rec = {};
    usedB.forEach((b) => (rec[b.name] = H()));
    const drec = dims.map(() => H());
    w(0, 'SECTION', 2, 'HEADER', 9, '$ACADVER', 1, 'AC1021', 9, '$DWGCODEPAGE', 3, 'ANSI_1251');
    const seed = o.length + 3;
    w(
      9,
      '$HANDSEED',
      5,
      'FFFFF',
      9,
      '$INSBASE',
      10,
      0,
      20,
      0,
      30,
      0,
      9,
      '$EXTMIN',
      10,
      rd(box[0]),
      20,
      rd(box[1]),
      30,
      0,
      9,
      '$EXTMAX',
      10,
      rd(box[2]),
      20,
      rd(box[3]),
      30,
      0,
      9,
      '$LIMMIN',
      10,
      0,
      20,
      0,
      9,
      '$LIMMAX',
      10,
      S.sheet ? S.sheet.W : 420,
      20,
      S.sheet ? S.sheet.H : 297,
      9,
      '$LTSCALE',
      40,
      d.ltscale || 1,
      9,
      '$USERR1',
      40,
      d.ltscale || 0,
      9,
      '$USERR2',
      40,
      1,
      9,
      '$TEXTSIZE',
      40,
      S.set.h,
      9,
      '$TEXTSTYLE',
      7,
      'GOST',
      9,
      '$CLAYER',
      8,
      name(S.cur),
      9,
      '$DIMSTYLE',
      2,
      [...styles.keys()][0],
      9,
      '$LUNITS',
      70,
      2,
      9,
      '$LUPREC',
      70,
      2,
      9,
      '$MEASUREMENT',
      70,
      1,
      9,
      '$LWDISPLAY',
      290,
      1,
      9,
      '$INSUNITS',
      70,
      4,
      0,
      'ENDSEC',
      0,
      'SECTION',
      2,
      'CLASSES',
      ...BASE.classes,
      0,
      'ENDSEC',
      0,
      'SECTION',
      2,
      'TABLES',
    );
    const tab = (n, h, c, f) => {
        w(0, 'TABLE', 2, n, 5, h, 330, 0, 100, 'AcDbSymbolTable', 70, c);
        if (n === 'DIMSTYLE') w(100, 'AcDbDimStyleTable');
        f && f(h);
        w(0, 'ENDTAB');
      },
      r = (n, own, cl, nm, h) => {
        w(0, n, n === 'DIMSTYLE' ? 105 : 5, h || H(), 330, own, 100, 'AcDbSymbolTableRecord', 100, cl, 2, nm);
      };
    tab('VPORT', '8', 1, (h) => {
      r('VPORT', h, 'AcDbViewportTableRecord', '*Active');
      const W = box[2] - box[0],
        Hh = box[3] - box[1];
      w(
        70,
        0,
        10,
        0,
        20,
        0,
        11,
        1,
        21,
        1,
        12,
        rd((box[0] + box[2]) / 2),
        22,
        rd((box[1] + box[3]) / 2),
        13,
        0,
        23,
        0,
        14,
        10,
        24,
        10,
        15,
        10,
        25,
        10,
        16,
        0,
        26,
        0,
        36,
        1,
        17,
        0,
        27,
        0,
        37,
        0,
        40,
        rd(Math.max(Hh, W / 1.9) * 1.05 || 300),
        41,
        1.9,
        42,
        50,
        43,
        0,
        44,
        0,
        50,
        0,
        51,
        0,
        71,
        0,
        72,
        1000,
        73,
        1,
        74,
        3,
        75,
        0,
        76,
        0,
        77,
        0,
        78,
        0,
      );
    });
    const lts = Object.keys(LT).filter((k) => LT[k].length);
    tab('LTYPE', '2', 3 + lts.length, (h) => {
      for (const n of ['ByBlock', 'ByLayer', 'Continuous']) {
        r('LTYPE', h, 'AcDbLinetypeTableRecord', n);
        w(70, 0, 3, '', 72, 65, 73, 0, 40, 0);
      }
      for (const n of lts) {
        r('LTYPE', h, 'AcDbLinetypeTableRecord', n);
        w(
          70,
          0,
          3,
          LTT[n],
          72,
          65,
          73,
          LT[n].length,
          40,
          LT[n].reduce((s, v) => s + Math.abs(v), 0),
        );
        for (const v of LT[n]) w(49, v, 74, 0);
      }
    });
    const ly = { 0: S.layers['0'] || { color: 7, lw: 0.25, lt: 'CONTINUOUS', on: true }, ...S.layers };
    tab('LAYER', '1', Object.keys(ly).length + 1, (h) => {
      for (const [n, l] of Object.entries(ly)) {
        r('LAYER', h, 'AcDbLayerTableRecord', name(n));
        w(
          70,
          l.lock ? 4 : 0,
          62,
          l.on ? l.color : -l.color,
          6,
          LTD[l.lt] || 'Continuous',
          370,
          lwc(l.lw),
          390,
          '13',
          347,
          '21',
        );
      }
      r('LAYER', h, 'AcDbLayerTableRecord', 'Defpoints');
      w(70, 0, 62, 7, 6, 'Continuous', 290, 0, 370, -3, 390, '13', 347, '21');
    });
    const gst = H();
    tab('STYLE', '5', 2, (h) => {
      r('STYLE', h, 'AcDbTextStyleTableRecord', 'Standard');
      w(70, 0, 40, 0, 41, 1, 50, 0, 71, 0, 42, 2.5, 3, 'txt', 4, '');
      r('STYLE', h, 'AcDbTextStyleTableRecord', 'GOST', gst);
      w(70, 0, 40, 0, 41, 1, 50, 15, 71, 0, 42, 3.5, 3, 'isocpeur.ttf', 4, '');
    });
    tab('VIEW', '7', 0);
    tab('UCS', '6', 0);
    tab('APPID', '3', 1, (h) => {
      r('APPID', h, 'AcDbRegAppTableRecord', 'ACAD');
      w(70, 0);
    });
    tab('DIMSTYLE', '4', styles.size + 1, (h) => {
      const ds = (n, k, lf, tick) => {
        const as = Math.max(2.5, k);
        r('DIMSTYLE', h, 'AcDbDimStyleTableRecord', n);
        w(
          70,
          0,
          3,
          '',
          4,
          '',
          40,
          1,
          41,
          as,
          42,
          0,
          43,
          7,
          44,
          2,
          45,
          0,
          46,
          tick ? 1.5 : 0,
          47,
          0,
          48,
          0,
          140,
          k,
          141,
          2.5,
          142,
          tick ? 1.5 : 0,
          143,
          25.4,
          144,
          lf,
          145,
          0,
          146,
          1,
          147,
          1,
          71,
          0,
          72,
          0,
          73,
          0,
          74,
          0,
          75,
          0,
          76,
          0,
          77,
          1,
          78,
          8,
          170,
          0,
          171,
          3,
          172,
          1,
          173,
          0,
          174,
          0,
          175,
          0,
          176,
          256,
          177,
          256,
          178,
          256,
          179,
          0,
          271,
          3,
          272,
          3,
          273,
          2,
          274,
          3,
          275,
          0,
          276,
          0,
          277,
          2,
          278,
          44,
          279,
          0,
          280,
          0,
          281,
          0,
          282,
          0,
          283,
          1,
          284,
          8,
          285,
          0,
          286,
          0,
          288,
          0,
          289,
          3,
          340,
          gst,
          371,
          -2,
          372,
          -2,
        );
      };
      ds('Standard', 2.5, 1);
      for (const s of styles.values()) ds(s.k, s.h, s.lf, s.tick);
    });
    const BR = [70, 0, 280, 1, 281, 0];
    tab('BLOCK_RECORD', '9', 2 + usedB.length + dims.length, (h) => {
      r('BLOCK_RECORD', h, 'AcDbBlockTableRecord', '*Model_Space', '17');
      w(340, '1A', ...BR);
      r('BLOCK_RECORD', h, 'AcDbBlockTableRecord', '*Paper_Space', '1B');
      w(340, '1E', ...BR);
      usedB.forEach((b) => {
        r('BLOCK_RECORD', h, 'AcDbBlockTableRecord', name(b.name), rec[b.name]);
        w(340, 0, ...BR);
      });
      dims.forEach((_, i) => {
        r('BLOCK_RECORD', h, 'AcDbBlockTableRecord', '*D' + (i + 1), drec[i]);
        w(340, 0, ...BR);
      });
    });
    w(0, 'ENDSEC', 0, 'SECTION', 2, 'BLOCKS');
    const blk = (n, h, fl, f) => {
      w(
        0,
        'BLOCK',
        5,
        H(),
        330,
        h,
        100,
        'AcDbEntity',
        8,
        '0',
        100,
        'AcDbBlockBegin',
        2,
        n,
        70,
        fl,
        10,
        0,
        20,
        0,
        30,
        0,
        3,
        n,
        1,
        '',
      );
      f && f(h);
      w(0, 'ENDBLK', 5, H(), 330, h, 100, 'AcDbEntity', 8, '0', 100, 'AcDbBlockEnd');
    };
    blk('*Model_Space', '17', 0);
    blk('*Paper_Space', '1B', 0);
    for (const b of usedB)
      blk(name(b.name), rec[b.name], (b.atts || []).length ? 2 : 0, (h) => {
        for (const e of b.ents) entD(b.base[0] || b.base[1] ? xform(e, mT(-b.base[0], -b.base[1])) : e, h);
        for (const a of b.atts || []) {
          if (a.hide) continue;
          const t = {
            t: 'text',
            s: a.def || a.tag,
            p: a.p,
            h: a.h,
            al: a.al,
            rot: a.rot || 0,
            layer: a.layer || 'Текст',
            ...AC.fitText(a.tag, a),
          };
          head('ATTDEF', t, h);
          const v = txt(t, a.def || '');
          w(100, 'AcDbAttributeDefinition', 3, a.tag, 2, name(a.tag), 70, 0);
          if (v) w(74, v);
        }
      });
    dims.forEach((e, i) => blk('*D' + (i + 1), drec[i], 1, (h) => dimParts(e).forEach((q) => entD(q, h))));
    w(0, 'ENDSEC', 0, 'SECTION', 2, 'ENTITIES');
    for (const e of S.ents) ent(e, '17');
    w(0, 'ENDSEC', 0, 'SECTION', 2, 'OBJECTS');
    const dic = (h, own, ...kv) => {
      w(0, 'DICTIONARY', 5, h, 330, own, 100, 'AcDbDictionary', 281, 1);
      for (let i = 0; i < kv.length; i += 2) w(3, kv[i], 350, kv[i + 1]);
    };
    dic(
      'A',
      0,
      'ACAD_GROUP',
      'C',
      'ACAD_LAYOUT',
      'D',
      'ACAD_MATERIAL',
      'E',
      'ACAD_MLINESTYLE',
      '10',
      'ACAD_PLOTSETTINGS',
      '11',
      'ACAD_PLOTSTYLENAME',
      '12',
    );
    dic('C', 'A');
    dic('D', 'A', 'Model', '1A', 'Layout1', '1E');
    dic('E', 'A', 'ByBlock', '1F', 'ByLayer', '20', 'Global', '21');
    dic('10', 'A', 'Standard', '22');
    dic('11', 'A');
    w(
      0,
      'ACDBDICTIONARYWDFLT',
      5,
      '12',
      330,
      'A',
      100,
      'AcDbDictionary',
      281,
      1,
      3,
      'Normal',
      350,
      '13',
      100,
      'AcDbDictionaryWithDefault',
      340,
      '13',
      0,
      'ACDBPLACEHOLDER',
      5,
      '13',
      330,
      '12',
    );
    const PW = S.sheet ? S.sheet.W : 420,
      PH = S.sheet ? S.sheet.H : 297,
      lay = (h, n, fl, i, b) =>
        w(
          0,
          'LAYOUT',
          5,
          h,
          330,
          'D',
          100,
          'AcDbPlotSettings',
          1,
          '',
          2,
          'none_device',
          4,
          '',
          6,
          '',
          40,
          0,
          41,
          0,
          42,
          0,
          43,
          0,
          44,
          PW,
          45,
          PH,
          46,
          0,
          47,
          0,
          48,
          0,
          49,
          0,
          140,
          0,
          141,
          0,
          142,
          1,
          143,
          1,
          70,
          fl,
          72,
          1,
          73,
          0,
          74,
          i ? 5 : 2,
          7,
          '',
          75,
          16,
          147,
          1,
          148,
          0,
          149,
          0,
          100,
          'AcDbLayout',
          1,
          n,
          70,
          1,
          71,
          i,
          10,
          0,
          20,
          0,
          11,
          PW,
          21,
          PH,
          12,
          0,
          22,
          0,
          32,
          0,
          14,
          rd(box[0]),
          24,
          rd(box[1]),
          34,
          0,
          15,
          rd(box[2]),
          25,
          rd(box[3]),
          35,
          0,
          146,
          0,
          13,
          0,
          23,
          0,
          33,
          0,
          16,
          1,
          26,
          0,
          36,
          0,
          17,
          0,
          27,
          1,
          37,
          0,
          76,
          0,
          330,
          b,
        );
    lay('1A', 'Model', 1712, 0, '17');
    lay('1E', 'Layout1', 688, 1, '1B');
    w(...BASE.materials);
    w(
      0,
      'MLINESTYLE',
      5,
      '22',
      330,
      '10',
      100,
      'AcDbMlineStyle',
      2,
      'Standard',
      70,
      0,
      3,
      '',
      62,
      256,
      51,
      90,
      52,
      90,
      71,
      2,
      49,
      0.5,
      62,
      256,
      6,
      'BYLAYER',
      49,
      -0.5,
      62,
      256,
      6,
      'BYLAYER',
      0,
      'ENDSEC',
      0,
      'EOF',
    );
    o[seed] = hn.toString(16).toUpperCase();
    const lines = [];
    for (let i = 0; i < o.length; i += 2) lines.push(String(o[i]).padStart(3), String(o[i + 1]));
    return new TextEncoder().encode(lines.join('\r\n') + '\r\n');
  };
  const STAMP = {
    ШИФР: 'code',
    ОБЪЕКТ: 'object',
    ЗДАНИЕ: 'building',
    НАЗВАНИЕ: 'title',
    ОРГАНИЗАЦИЯ: 'org',
    СТАДИЯ: 'stage',
    ЛИТ: 'stage',
    ЛИСТ: 'sheet',
    ЛИСТОВ: 'sheets',
    РАЗРАБ: 'author',
    ПРОВЕРИЛ: 'checker',
    НКОНТР: 'ncontr',
    УТВЕРДИЛ: 'appr',
    ДАТА_РАЗРАБ: 'date',
    МАТЕРИАЛ: 'material',
    МАССА: 'mass',
    МАСШТАБ: 'scale',
  };
  function stampFields(at) {
    const f = {};
    for (const t of Object.keys(at).sort()) {
      const m = /^(.+?)(?:_(\d))?$/.exec(t),
        k = m && STAMP[m[1]],
        v = String(at[t] || '').trim();
      if (k && v) f[k] = f[k] && m[2] ? f[k] + ' ' + v : v;
    }
    return f;
  }
  /* ───────── DXF: чтение ───────── */
  AC.fromDXF = function (bytes) {
    let s;
    if (typeof bytes === 'string') s = bytes;
    else {
      const u = new Uint8Array(bytes);
      if (String.fromCharCode(...u.slice(0, 6)) === 'AutoCA')
        fail('Это двоичный DXF, сохрани как обычный текстовый DXF');
      if (u[0] === 65 && u[1] === 67 && u[2] === 49 && u[3] === 48)
        fail('Это DWG. Открой его в AutoCAD и сохрани как DXF');
      const h = new TextDecoder('latin1').decode(u.slice(0, 20000)),
        v = /\$ACADVER\s+1\s+AC(\d+)/.exec(h),
        cp = /\$DWGCODEPAGE\s+3\s+(\S+)/.exec(h);
      let enc =
        v && +v[1] >= 1021
          ? 'utf-8'
          : /1251|CYR/i.test(cp ? cp[1] : '')
            ? 'windows-1251'
            : /1252/.test(cp ? cp[1] : '') && /\\U\+04/i.test(new TextDecoder('latin1').decode(u))
              ? 'windows-1252'
              : null;
      if (!enc) {
        try {
          s = new TextDecoder('utf-8', { fatal: true }).decode(u);
        } catch {
          enc = 'windows-1251';
        }
      }
      if (enc) s = new TextDecoder(enc).decode(u);
    }
    const ls = s.split(/\r\n|\n|\r/),
      T = [];
    for (let i = 0; i + 1 < ls.length; i += 2) T.push([parseInt(ls[i], 10), ls[i + 1]]);
    if (!T.length || (T[0][1].trim() !== 'SECTION' && T[0][0] !== 999)) fail('Это не DXF');
    const U = (x) => String(x).replace(/\\U\+([0-9A-Fa-f]{4})/g, (_, h) => String.fromCharCode(parseInt(h, 16))),
      R = [];
    let sec = '',
      tb = '';
    for (let i = 0; i < T.length; i++)
      if (T[i][0] === 0) {
        const n = T[i][1].trim(),
          g = [];
        let j = i + 1;
        while (j < T.length && T[j][0] !== 0) g.push(T[j++]);
        if (n === 'SECTION') sec = (g[0] || [0, ''])[1].trim();
        else if (n === 'TABLE') tb = (g.find((x) => x[0] === 2) || [0, ''])[1];
        else R.push({ n, g, sec, tb });
        i = j - 1;
      }
    const d = new AC.Doc(),
      skip = {};
    const V = (r, c, df) => {
        const x = r.g.find((y) => y[0] === c);
        return x === undefined ? df : +x[1];
      },
      X = (r, c, df) => {
        const x = r.g.find((y) => y[0] === c);
        return x === undefined ? df : U(x[1]);
      },
      P = (r, c = 10) => rp([V(r, c, 0), V(r, c + 10, 0)]);
    const ltm = (n) => {
      const u = String(n || '').toUpperCase();
      if (/BYLAYER|BYBLOCK/.test(u) || !u) return undefined;
      if (LT[u]) return u;
      if (/CENTER|ОСЕВ|DASHDOT|AXIS|ШТРИХП|ISO04|ISO10/.test(u)) return 'CENTER';
      if (/PHANTOM|DIVIDE|ISO05/.test(u)) return 'PHANTOM';
      if (/DASH|HIDDEN|ШТРИХ|HID|ISO02/.test(u)) return 'DASHED';
      if (/DOT|ТОЧ/.test(u)) return 'DOT';
      return 'CONTINUOUS';
    };
    const vars = {},
      dst = {};
    for (const r of R) {
      if (r.sec === 'TABLES' && r.n === 'LAYER') {
        const c = V(r, 62, 7),
          n = X(r, 2, '0'),
          lw = V(r, 370, -3),
          def = d.s.layers[n];
        if (n !== 'Defpoints')
          d.layer(n, {
            color: Math.abs(c) || 7,
            on: c >= 0,
            lock: !!(V(r, 70, 0) & 4),
            lt: ltm(X(r, 6)) || 'CONTINUOUS',
            lw: lw >= 0 ? lw / 100 : 0.25,
            net: !!(def && def.net) || /^Провода/.test(n),
          });
      }
      if (r.sec === 'TABLES' && r.n === 'DIMSTYLE')
        dst[X(r, 2, '')] = { h: V(r, 140, 2.5) * (V(r, 40, 1) || 1), lf: V(r, 144, 1), tick: V(r, 142, 0) > 0 };
    }
    const base = (r) => {
      const e = { layer: X(r, 8, '0') };
      const c = V(r, 62),
        lw = V(r, 370),
        lt = ltm(X(r, 6));
      if (c !== undefined && c !== 256 && c !== 0) e.col = Math.abs(c);
      if (lw !== undefined && lw >= 0) e.lw = lw / 100;
      if (lt) e.lt = lt;
      if (!d.s.layers[e.layer]) d.layer(e.layer);
      return e;
    };
    const plain = (t) =>
      U(t)
        .replace(/\\\\/g, '\u0001')
        .replace(/\\P/g, '\n')
        .replace(/\\~/g, ' ')
        .replace(/\\S([^;^#\/]*)[\^#\/]([^;]*);/g, '$1/$2')
        .replace(/\\[ACcfFHQTWp][^;]*;/g, '')
        .replace(/\\[LlOoKk]/g, '')
        .replace(/\\([{}])/g, '\u0002$1')
        .replace(/(^|[^\u0002])[{}]/g, '$1')
        .replace(/(^|[^\u0002])[{}]/g, '$1')
        .replace(/\u0002/g, '')
        .replace(/\u0001/g, '\\');
    const dec = (t) =>
      AC.spec(U(t))
        .replace(/\^ /g, '^')
        .replace(/%%[uUoO]/g, '');
    const own = /\$USERR2\s+40\s+1(\.0*)?\s/.test(s.slice(0, 20000));
    const textE = (r, vc) => {
      const ha = V(r, 72, 0),
        va = V(r, vc, 0),
        al = { 0: 'b', 1: 'b', 2: 'm', 3: 't' }[va] + ({ 0: 'l', 1: 'c', 2: 'r', 4: 'c' }[ha] || 'l'),
        j = ha || va;
      const e = {
        ...base(r),
        t: 'text',
        s: dec(X(r, 1, '')),
        p: j && r.g.some((x) => x[0] === 11) ? P(r, 11) : P(r),
        h: V(r, 40, 2.5),
        rot: V(r, 50, 0),
        al: ha === 4 ? 'mc' : j ? al : 'bl',
        ...(V(r, 41, 1) !== 1 ? { wf: V(r, 41, 1) } : {}),
      };
      if (own && ha === 1) e.p = shiftC(e.p, e.s, e, -1);
      return e;
    };
    const flip = (r) => V(r, 230, 1) < 0;
    const mx = (r, e) => (flip(r) ? xform(e, [-1, 0, 0, 1, 0, 0]) : e);
    function conv(list, blocks) {
      const out = [];
      for (let i = 0; i < list.length; i++) {
        const r = list[i],
          b = base(r);
        if (V(r, 67, 0) === 1) continue;
        switch (r.n) {
          case 'LINE': {
            const a = P(r),
              q = P(r, 11);
            if (dist(a, q) > 1e-9) out.push({ ...b, t: 'line', a, b: q });
            break;
          }
          case 'CIRCLE':
            if (V(r, 40) > 0) out.push(mx(r, { ...b, t: 'circle', c: P(r), r: V(r, 40) }));
            break;
          case 'ARC':
            if (V(r, 40) > 0)
              out.push(mx(r, { ...b, t: 'arc', c: P(r), r: V(r, 40), a0: V(r, 50, 0), a1: V(r, 51, 0) }));
            break;
          case 'POINT':
            out.push({ ...b, t: 'point', p: P(r) });
            break;
          case 'ELLIPSE': {
            const c = P(r),
              m = [V(r, 11, 1), V(r, 21, 0)],
              a = Math.hypot(...m),
              k = V(r, 40, 1),
              t0 = V(r, 41, 0),
              t1 = V(r, 42, TAU),
              rot = ang(m) / D2R;
            if (!(a > 0)) break;
            if (Math.abs(t1 - t0 - TAU) < 1e-4)
              out.push({ ...b, t: 'ellipse', c, rx: rd(a), ry: rd(a * k), rot: rd(rot) });
            else {
              const w = norm(t1 - t0) || TAU,
                p = [];
              for (let q = 0; q <= 48; q++) {
                const u = t0 + (w * q) / 48;
                p.push(rp(add(c, mVec(mR(rot), [a * Math.cos(u), a * k * Math.sin(u)]))));
              }
              out.push({ ...b, t: 'pline', p, closed: false });
            }
            break;
          }
          case 'LWPOLYLINE': {
            const p = [];
            for (const [c, v] of r.g) {
              if (c === 10) p.push([rd(+v), 0]);
              else if (c === 20 && p.length) p[p.length - 1][1] = rd(+v);
              else if (c === 42 && p.length && +v) p[p.length - 1][2] = +v;
            }
            if (p.length > 1) {
              const e = { ...b, t: 'pline', p, closed: !!(V(r, 70, 0) & 1) },
                w = V(r, 43, 0);
              if (w) e.w = w;
              out.push(mx(r, e));
            }
            break;
          }
          case 'POLYLINE': {
            const p = [];
            while (list[i + 1] && list[i + 1].n === 'VERTEX') {
              const v = list[++i],
                bu = V(v, 42, 0);
              if (V(v, 70, 0) & 16) continue;
              const q = P(v);
              p.push(bu ? [...q, bu] : q);
            }
            if (p.length > 1 && !(V(r, 70, 0) & 80))
              out.push(mx(r, { ...b, t: 'pline', p, closed: !!(V(r, 70, 0) & 1) }));
            break;
          }
          case 'SPLINE': {
            const kn = r.g.filter((x) => x[0] === 40).map((x) => +x[1]),
              c = [],
              dg = V(r, 71, 3);
            r.g.forEach((x) => {
              if (x[0] === 10) c.push([+x[1], 0]);
              else if (x[0] === 20 && c.length) c[c.length - 1][1] = +x[1];
            });
            const wt = r.g.filter((x) => x[0] === 41).map((x) => +x[1]);
            if (c.length > dg && kn.length === c.length + dg + 1) {
              const p = [],
                N = Math.min(400, c.length * 12);
              for (let q = 0; q <= N; q++) {
                const u = Math.min(kn[c.length] - 1e-12, kn[dg] + ((kn[c.length] - kn[dg]) * q) / N);
                let k = dg;
                while (k < c.length - 1 && kn[k + 1] <= u) k++;
                const D = [];
                for (let j = 0; j <= dg; j++) {
                  const w = wt[j + k - dg] ?? 1,
                    z = c[j + k - dg];
                  D.push([z[0] * w, z[1] * w, w]);
                }
                for (let l = 1; l <= dg; l++)
                  for (let j = dg; j >= l; j--) {
                    const z = kn[j + 1 + k - l] - kn[j + k - dg],
                      al = z ? (u - kn[j + k - dg]) / z : 0;
                    for (let m = 0; m < 3; m++) D[j][m] = (1 - al) * D[j - 1][m] + al * D[j][m];
                  }
                p.push(rp([D[dg][0] / D[dg][2], D[dg][1] / D[dg][2]]));
              }
              out.push({ ...b, t: 'pline', p, closed: false });
            } else {
              const f = [];
              for (const [k, v] of r.g) {
                if (k === 11) f.push([+v, 0]);
                else if (k === 21 && f.length) f[f.length - 1][1] = +v;
              }
              if (f.length > 1)
                out.push({ ...b, t: 'pline', p: AC.smooth(f, !!(V(r, 70, 0) & 1)), closed: !!(V(r, 70, 0) & 1) });
              else skip.SPLINE = (skip.SPLINE || 0) + 1;
            }
            break;
          }
          case 'TEXT': {
            const e = textE(r, 73);
            if (e.s.trim() && e.h > 0) out.push(e);
            break;
          }
          case 'ATTDEF':
            break;
          case 'MTEXT': {
            const raw =
                r.g
                  .filter((x) => x[0] === 3)
                  .map((x) => x[1])
                  .join('') + (r.g.find((x) => x[0] === 1) || [0, ''])[1],
              wm = /\\W([\d.]+);/.exec(raw);
            let s = AC.spec(plain(raw));
            const h = V(r, 40, 2.5),
              w = V(r, 41, 0);
            if (w > 0) s = AC.wrapText(s, w * 1.02, h).join('\n');
            const rot = r.g.some((x) => x[0] === 11) ? ang([V(r, 11, 1), V(r, 21, 0)]) / D2R : V(r, 50, 0);
            if (s.trim())
              out.push({
                ...b,
                t: 'text',
                s,
                p: P(r),
                h,
                rot: rd(rot),
                al: [, 'tl', 'tc', 'tr', 'ml', 'mc', 'mr', 'bl', 'bc', 'br'][V(r, 71, 1)] || 'tl',
                ...(wm && +wm[1] !== 1 ? { wf: +wm[1] } : {}),
              });
            break;
          }
          case 'INSERT': {
            const at = {};
            if (V(r, 66, 0))
              while (list[i + 1] && list[i + 1].n === 'ATTRIB') {
                const a = list[++i];
                at[X(a, 2, '')] = dec(X(a, 1, ''));
              }
            const n = X(r, 2, ''),
              e = { ...b, t: 'insert', b: n, p: P(r), rot: V(r, 50, 0), sx: V(r, 41, 1), sy: V(r, 42, 1), at },
              nx = V(r, 70, 1) || 1,
              ny = V(r, 71, 1) || 1;
            if (!blocks[n]) break;
            for (let y = 0; y < ny && y < 200; y++)
              for (let x = 0; x < nx && x < 200; x++)
                out.push(x || y ? { ...e, p: rp(add(e.p, mVec(mR(e.rot), [x * V(r, 44, 0), y * V(r, 45, 0)]))) } : e);
            break;
          }
          case 'SOLID':
          case 'TRACE': {
            const p = [P(r), P(r, 11), P(r, 13), P(r, 12)];
            out.push({
              ...b,
              t: 'hatch',
              pat: 'SOLID',
              sp: 3,
              ang: 0,
              loops: [p.filter((q, k) => !k || dist(q, p[k - 1]) > 1e-9)],
            });
            break;
          }
          case 'HATCH': {
            const g = r.g,
              loops = [];
            let k = g.findIndex((x) => x[0] === 91),
              n = +(g[k] || [0, 0])[1];
            k++;
            const nx = (c) => {
              while (k < g.length && g[k][0] !== c) k++;
              return k < g.length ? +g[k++][1] : 0;
            };
            for (let q = 0; q < n && k < g.length; q++) {
              const f = nx(92);
              if (f & 2) {
                const hb = nx(72);
                nx(73);
                const m = nx(93),
                  l = [];
                for (let j = 0; j < m; j++) {
                  const x = nx(10),
                    y = nx(20);
                  if (hb && g[k] && g[k][0] === 42) {
                    const bu = +g[k++][1];
                    l.push(bu ? [rd(x), rd(y), bu] : [rd(x), rd(y)]);
                  } else l.push([rd(x), rd(y)]);
                }
                loops.push(l);
              } else {
                const m = nx(93),
                  l = [];
                for (let j = 0; j < m; j++) {
                  const ty = nx(72);
                  if (ty === 1) {
                    l.push(rp([nx(10), nx(20)]));
                    l.push(rp([nx(11), nx(21)]));
                  } else if (ty === 2) {
                    const c = [nx(10), nx(20)],
                      R_ = nx(40);
                    let a0 = nx(50),
                      a1 = nx(51);
                    const cw = nx(73);
                    if (!cw) {
                      a0 = -a0;
                      a1 = -a1;
                    }
                    let w = (a1 - a0) * D2R;
                    if (cw && w < 0) w += TAU;
                    if (!cw && w > 0) w -= TAU;
                    l.push(...flat([A(c, R_, a0 * D2R, w)], 0.02).map(rp));
                  } else if (ty === 3) {
                    const c = [nx(10), nx(20)],
                      m_ = [nx(11), nx(21)],
                      kk = nx(40),
                      a0 = nx(50),
                      a1 = nx(51),
                      cw = nx(73),
                      a = Math.hypot(...m_),
                      rr = ang(m_) / D2R;
                    for (let z = 0; z <= 32; z++) {
                      const u = (cw ? 1 : -1) * (a0 + ((a1 - a0) * z) / 32) * D2R;
                      l.push(rp(add(c, mVec(mR(rr), [a * Math.cos(u), a * kk * Math.sin(u)]))));
                    }
                  } else {
                    j = m;
                  }
                }
                const c = l.filter((q, z) => !z || dist(q, l[z - 1]) > 1e-6);
                if (c.length > 2) loops.push(c);
              }
            }
            if (loops.length) {
              const sol = V(r, 70, 0) === 1,
                nm = X(r, 2, ''),
                o45 = V(r, 45, 0),
                o46 = V(r, 46, 0),
                la = V(r, 53, 45);
              out.push({
                ...b,
                t: 'hatch',
                pat: sol ? 'SOLID' : /37|NET|CROSS/.test(nm) ? 'ANSI37' : 'ANSI31',
                sp: sol ? 3 : Math.max(0.2, rd(Math.abs(-Math.sin(la * D2R) * o45 + Math.cos(la * D2R) * o46)) || 3),
                ang: sol ? 0 : rd(la - 45),
                loops,
              });
            }
            break;
          }
          case 'DIMENSION': {
            const ty = V(r, 70, 0) & 7,
              st = dst[X(r, 3, '')] || { h: 2.5, lf: 1 },
              e = { ...b, t: 'dim', h: st.h || 2.5 };
            if (st.lf && st.lf !== 1) e.lf = st.lf;
            if (st.tick) e.tick = 1;
            const tx = X(r, 1, '');
            if (tx && tx !== '<>') e.txt = AC.spec(plain(tx));
            if (ty === 0 || ty === 1) {
              Object.assign(e, { k: ty ? 'ali' : 'lin', a: P(r, 13), b: P(r, 14), p: P(r) });
              if (!ty) e.ang = rd(((V(r, 50, 0) % 180) + 180) % 180);
              if (dist(e.a, e.b) > 1e-9) out.push(e);
            } else if (ty === 3) {
              const a = P(r),
                q = P(r, 15);
              out.push({ ...e, k: 'dia', c: rp(mid(a, q)), r: rd(dist(a, q) / 2), p: P(r, 11) });
            } else if (ty === 4) {
              const c = P(r),
                q = P(r, 15),
                p = P(r, 11);
              out.push({
                ...e,
                k: 'rad',
                c,
                r: rd(dist(c, q)),
                p,
                ...(G.dot(sub(q, c), sub(p, c)) < 0 ? { inv: 1 } : {}),
              });
            } else if (ty === 5) out.push({ ...e, k: 'ang', c: P(r, 15), a: P(r, 13), b: P(r, 14), p: P(r) });
            else if (ty === 2) {
              const a1 = P(r, 13),
                a2 = P(r, 14),
                b1 = P(r, 10),
                b2 = P(r, 15),
                x = G.inter(L(a1, a2), L(b2, b1), 1, 1)[0];
              if (x) {
                const c = rp(x.p),
                  q = P(r, 16),
                  far = (m, n) => {
                    const u = dist(m, c) > dist(n, c) ? m : n,
                      v = sub(u, c);
                    return v[0] * (q[0] - c[0]) + v[1] * (q[1] - c[1]) < 0 ? rp(sub(c, v)) : u;
                  };
                let a = far(a1, a2),
                  z = far(b1, b2);
                if (norm(ang(sub(z, c)) - ang(sub(a, c))) > Math.PI) [a, z] = [z, a];
                out.push({ ...e, k: 'ang', c, a, b: z, p: q });
              }
            } else {
              const n = X(r, 2, '');
              if (blocks[n]) out.push({ ...b, t: 'insert', b: n, p: [0, 0], rot: 0, sx: 1, sy: 1, at: {} });
              else skip.DIMENSION = (skip.DIMENSION || 0) + 1;
            }
            break;
          }
          case 'LEADER': {
            const p = [];
            for (const [c, v] of r.g) {
              if (c === 10) p.push([+v, 0]);
              else if (c === 20 && p.length) p[p.length - 1][1] = +v;
            }
            if (p.length > 1)
              out.push({ ...b, t: 'leader', p: p.map(rp), s: '', h: (dst[X(r, 3, '')] || {}).h || 2.5 });
            break;
          }
          case 'SEQEND':
          case 'VIEWPORT':
          case 'ENDSEC':
          case 'EOF':
            break;
          default:
            skip[r.n] = (skip[r.n] || 0) + 1;
        }
      }
      return out;
    }
    const raw = {};
    let cur = null;
    for (const r of R)
      if (r.sec === 'BLOCKS') {
        if (r.n === 'BLOCK') {
          cur = { name: X(r, 2, ''), base: P(r), list: [] };
          raw[cur.name] = cur;
        } else if (r.n === 'ENDBLK') cur = null;
        else if (cur) cur.list.push(r);
      }
    const B = {};
    for (const n in raw) if (!/^\*(Model|Paper)_Space/i.test(n)) B[n] = 1;
    for (const n in B) {
      const b = raw[n],
        at = b.list
          .filter((r) => r.n === 'ATTDEF')
          .map((r) => {
            const t = textE(r, 74);
            return { tag: X(r, 2, ''), def: t.s.trim(), p: t.p, h: t.h, al: t.al, rot: t.rot, layer: t.layer };
          }),
        lb = AC.LIB[n];
      d.s.blocks[n] = {
        name: n,
        base: b.base,
        ents: conv(b.list, B),
        atts: lb ? lb.atts : at,
        pins: lb ? lb.pins : [],
      };
    }
    const ok = (l) => l.map(AC.cleanEnt).filter(Boolean);
    for (const n in d.s.blocks) d.s.blocks[n].ents = ok(d.s.blocks[n].ents);
    const E = ok(
      conv(
        R.filter((r) => r.sec === 'ENTITIES'),
        B,
      ),
    );
    const used = new Set(),
      mark = (es) =>
        es.forEach((e) => {
          if (e.t === 'insert' && !used.has(e.b)) {
            used.add(e.b);
            if (d.s.blocks[e.b]) mark(d.s.blocks[e.b].ents);
          }
        });
    mark(E);
    for (const n in d.s.blocks) if (n[0] === '*' && !used.has(n)) delete d.s.blocks[n];
    const m = /^РАМКА_(A\d)(_КН)?$/;
    for (const e of E) {
      const k = e.t === 'insert' && m.exec(e.b);
      if (k) {
        let [W, Hh] = AC.SIZES[k[1]];
        if (k[2]) [W, Hh] = [Hh, W];
        e.sys = 1;
        d.s.blocks[e.b].sys = 1;
        d.s.sheet = {
          fmt: k[1],
          W,
          H: Hh,
          form: e.at['ОБЪЕКТ'] !== undefined || e.at['СТАДИЯ'] !== undefined ? 3 : 1,
          block: e.b,
          inner: [20, 5, W - 5, Hh - 5],
          stamp: [W - 190, 5, W - 5, 60],
          fields: stampFields(e.at),
        };
      }
    }
    for (const e of E) if (e.t === 'hatch' && e.layer === 'Стены' && e.pat === 'SOLID' && e.loops.length > 1) e.wf_ = 1;
    d.s.next = 1;
    AC.noCycles(d.s.blocks);
    for (const e of E) d.put(e);
    d.skipped = skip;
    const ms = /\$USERR1\s+40\s+([\d.]+)/.exec(s.slice(0, 20000));
    return ms && +ms[1] > 0 ? AC.paper(d, +ms[1]) : d;
  };
  if (typeof module === 'object' && module.exports) {
    const z = require('zlib');
    AC.deflate = (s) => z.deflateSync(Buffer.from(s, 'latin1'));
  }
  return AC;
});
