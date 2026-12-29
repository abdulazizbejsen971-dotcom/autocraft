'use strict';
/* Собирает весь альбом: node build.js. Порядок листов и число листов в комплектах считаются сами */
const fs = require('fs'), path = require('path'), od = require('./sh_od.js'), em = require('./sh_em.js'), ov = require('./sh_ov.js'), o2 = require('./sh_ov2.js'), vk = require('./sh_vk.js'), ps = require('./sh_ps.js'), sp = require('./sh_sp.js'), out = path.join(__dirname, 'out');
fs.rmSync(out, { recursive: true, force: true });
const K = { 'АР': [require('./sh_ar.js')], 'ЭОМ': [od.eom, require('./sh_eo.js'), em.plan, em.scheme, em.panels], 'ОВ': [od.ov, ov.heat, ov.vent, o2.heat, o2.vent], 'ВК': [od.vk, vk.plan, vk.detail], 'ПС': [od.ps, ps.alarm, ps.net, ps.struct], 'РР': [od.rr] }, NM = { 'АР': 'Архитектурные решения', 'ЭОМ': 'Электроосвещение и силовое электрооборудование', 'ОВ': 'Отопление и вентиляция', 'ВК': 'Водопровод и канализация', 'ПС': 'Пожарная сигнализация и связь', 'РР': 'Расчётные таблицы (приложение)' };
const all = [], tab = []; for (const m in K) { K[m].forEach((fn, i) => all.push(fn({ sheet: i + 1, ...(i ? {} : { sheets: K[m].length }) }))); tab.push(['01-2026-' + m, NM[m], K[m].length]); if (sp.byMark[m]) { const a = sp.sheets(m); all.push(...a); tab.push([`01-2026-${m}.СО`, 'Спецификация оборудования, изделий и материалов', a.length]); } }
all.unshift(od.cover({}, tab)); const list = []; let bad = 0;
for (const s of all) { const miss = s.place(), r = s.save(out).filter(x => !/залез на штамп|никуда не подключён/.test(x.msg)); list.push(s.file); bad += miss + r.length; if (miss || r.length) console.log(s.file, 'подписей не влезло', miss, s.missed || '', r.map(x => x.msg)); }
fs.writeFileSync(path.join(out, 'list.txt'), list.join('\n')); console.log('листов', all.length, 'замечаний', bad); console.table(tab);
