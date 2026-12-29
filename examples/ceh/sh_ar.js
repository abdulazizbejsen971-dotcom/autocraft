'use strict';
/* АР-1: план здания из примера AutoCraft, основная надпись и обводка по этому альбому */
const { AC, Sheet, sample } = require('./lib.js'), fs = require('fs');
module.exports = (st) => { const s = new Sheet('АР-1', 'A2', { code: 'АР', title: 'План на отм. 0,000.\nЭкспликация помещений', ...st });
  let t = fs.readFileSync(sample('workshop.acs'), 'utf8').split('\n').filter(l => !/^SHEET /.test(l) && !/^HATCH LAYER:Стены/.test(l)).join('\n').replace(/,? +М 1:100"/g, '"').replace(/, М 1:100/g, '').replace(/План на отметке 0,000/g, 'План на отм. 0,000').replace(/"Помещения"/g, '"Экспликация помещений"').replace(/"Проёмы"/g, '"Ведомость проёмов"').replace(/"Что это"/g, '"Наименование"');
  s.d.run('LAYER Стены lw=0.6', { undo: false }); const x = s.d.run(t, { undo: false }); if (!x.ok) throw Error(x.error); s.src.push('LAYER Стены lw=0.6', t); return s; };
if (require.main === module) { const s = module.exports({ sheet: 1 }); console.log(s.save(__dirname + '/out').map(x => x.msg)); }
