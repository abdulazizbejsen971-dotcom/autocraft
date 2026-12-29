'use strict';
const { S } = require('./spec.js'), { Sheet, grid, wrap, f } = require('./lib.js');
const COL = [20, 130, 60, 35, 45, 20, 20, 25, 40], HD = ['Поз.', 'Наименование и техническая характеристика', 'Тип, марка, обозначение документа, опросного листа', 'Код продукции', 'Поставщик', 'Ед. изм.', 'Кол.', 'Масса 1 ед., кг', 'Примечание'];
const byMark = {}; let cur; for (const r of S) { if (r.m) byMark[cur = r.m] = []; else byMark[cur].push(r); }
/* листы А3 по форме 1 ГОСТ 21.110, первый с формой 3, дальше форма 6 */
function pages(mark) { const rows = byMark[mark].map(r => r.h ? { h: r.h } : r), P = [], cap = i => i ? 32 : 27; let p = []; const go = sep => { P.length = 0; p = []; rows.forEach((r, i) => { const last = p.length >= cap(P.length) || (r.h && p.length >= cap(P.length) - 2); if (last) { P.push(p); p = []; } if (sep && r.h && p.length) p.push(['', '', '', '', '', '', '', '', '']); p.push(r); }); P.push(p); return P.length; }; const n = go(1); if (go(0) === n) go(1); return P; }
function sheets(mark) { const P = pages(mark); return P.map((p, i) => { const s = new Sheet(`${mark}.СО-${i + 1}`, 'A3', { code: `${mark}.СО`, title: 'Спецификация оборудования,\nизделий и материалов', sheet: i + 1, ...(i ? { form: 6 } : { sheets: P.length }) }); s.r('LAYER Таблица');
  const rows = p.map(r => r.h ? ['', '', '', '', '', '', '', '', ''] : [r[0] || '', wrap(r[1] || '', 127).join('\n'), wrap(r[2] || '', 57).join('\n'), '', '', r[3] || '', r[4] === undefined ? '' : r[4], r[5] || '', r[6] || '']); while (rows.length < (i ? 32 : 27)) rows.push(Array(9).fill(''));
  grid(s, 20, 292, COL, [15], HD.map((t, k) => [k, k, 0, 0, t]), rows, { rowh: 8, al: 'cllcccccl' });
  p.forEach((r, k) => { if (r.h) { const y = 292 - 15 - 8 * k - 4; s.T(105, y, r.h.replace(/^\d+\. /, m => m), 'h=3.5 al=mc layer=Текст'); } }); return s; }); }
module.exports = { sheets, byMark };
if (require.main === module) for (const m in byMark) for (const s of sheets(m)) { s.place(); const r = s.save(__dirname + '/out'); console.log(s.file, r.length, r.slice(0, 6).map(x => x.msg)); }
