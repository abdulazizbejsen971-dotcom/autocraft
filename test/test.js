/* Автотесты: node test/test.js */
const { AC, open } = require('../autocraft.js'),
  fs = require('fs'),
  path = require('path');
let ok = 0,
  bad = 0;
const T = (n, f) => {
    try {
      f();
      ok++;
    } catch (e) {
      bad++;
      console.log('✗ ' + n + ': ' + e.message);
    }
  },
  eq = (a, b, m = '') => {
    if (JSON.stringify(a) !== JSON.stringify(b))
      throw Error(`${m} ждали ${JSON.stringify(b)}, вышло ${JSON.stringify(a)}`);
  },
  near = (a, b, e = 1e-4, m = '') => {
    [].concat(a).forEach((v, i) => {
      const w = [].concat(b)[i];
      if (!(Math.abs(v - w) <= e)) throw Error(`${m} ждали ${b}, вышло ${a}`);
    });
  };
const D = (s) => {
    const d = new AC.Doc(),
      r = d.run(s);
    if (!r.ok) throw Error(`строка ${r.line}: ${r.error}`);
    d.r = r;
    return d;
  },
  err = (s, re) => {
    const d = new AC.Doc(),
      r = d.run(s);
    if (r.ok) throw Error('ошибка не поймана: ' + s);
    if (re && !re.test(r.error)) throw Error('не то сообщение: ' + r.error);
    if (d.ents.length) throw Error('чертёж испорчен после ошибки');
  },
  last = (d) => d.ents[d.ents.length - 1];
// Язык
T('приоритет операций', () => {
  const e = (s) => AC.evalExpr(s, new AC.Scope());
  near(e('2+3*4^2/(1+1)-1'), 25);
  near(e('-2^2'), -4);
  near(e('2^3^2'), 512);
  near(e('sin(30)+cos(60)'), 1);
  near(e('atan2(1,1)'), 45);
  eq(e('[1,2]+[3]'), [1, 2, 3]);
  eq(e('"a"+1.5'), 'a1,5');
});
T('точки', () => {
  const d = D('LINE 10,10 @5,0 @10<90 @-5,0 C');
  eq(
    d.ents.map((e) => e.b),
    [
      [15, 10],
      [15, 20],
      [10, 20],
      [10, 10],
    ],
  );
});
T('цикл, условие, DEF', () => {
  const d = D(
    'DEF box x w\nRECT x,0 @w,w\nIF w > 5\nCIRCLE x+w/2,w/2 1\nEND\nEND\nFOR i = 0 TO 4 STEP 2\nbox i*10 i+3\nEND',
  );
  eq(d.ents.length, 4);
});
T('подстановка', () => eq(last(D('LET a = 7/3\nTEXT 0,0 "{a:2} {{x}} {a*3}"')).s, '2,33 {x} 7'));
T('список на несколько строк', () => eq(D('LET a = [1,\n 2,\n 3]\nCIRCLE 0,0 a[2]').ents[0].r, 3));
T('русские команды', () =>
  eq(
    D('ОТРЕЗОК 0,0 10,0\nКРУГ 5,5 3\nРАЗМЕР 0,0 10,0 5,-8').ents.map((e) => e.t),
    ['line', 'circle', 'dim'],
  ),
);
T('имя переменной как команда', () => {
  D('LET x = 5\nLET c = 1\nc = x\nCIRCLE x,c 2');
});
T('комментарий и кавычки', () => eq(last(D('TEXT 0,0 "http://a" // комментарий')).s, 'http://a'));
for (const [s, r] of [
  ['LNE 0,0 1,1', /LINE/],
  ['LINE 0,0', /две точки/],
  ['CIRCLE 0,0 -5', /больше нуля/],
  ['CIRCLE 0,0 abc', /abc/],
  ['LINE 0,0 1/0,5', /ноль/],
  ['TEXT 0,0 "abc', /кавычка/],
  ['FOR i = 0 TO 5\nLINE 0,0 1,1', /END/],
  ['END', /Лишний/],
  ['MOVE #5 @1,1', /#5/],
  ['CIRCLE 0,0 5 rr=1', /rr/],
  ['LINE 0,0 5,5 7', /лишнее/],
  ['HATCH AT 5,5', /контур/],
  ['INSERT ЧТОТО 0,0', /Нет блока/],
  ['INSERT QF 0,0 абв=1', /поля/],
  ['LET a = [1,2]\nCIRCLE a[5],0 1', /элемента/],
  ['DEF ff a\nff a\nEND\nff 1', /вложен/],
  ['RECT 0,0 5,0', /нулев/],
  ['TEXT 0,0 "a" al=zz', /al=/],
  ['FILLET 5 AT 0,0 1,1', /Не нашёл/],
  ['SHEET A9', /формата/],
  ['ARC 0,0 1,1 2,2', /прямой/],
])
  T('ошибка: ' + s.split('\n')[0], () => err(s, r));
T('откат посреди скрипта', () => {
  const d = D('CIRCLE 0,0 5'),
    k = JSON.stringify(d);
  const r = d.run('LINE 0,0 9,9\nLAYER Новый\nBAD');
  eq(r.ok, false);
  eq(r.line, 3);
  eq(JSON.stringify(d), k);
});
T('отмена и возврат', () => {
  const d = D('CIRCLE 0,0 5'),
    a = JSON.stringify(d);
  d.run('MOVE ALL @5,5\nLINE 0,0 1,1');
  const b = JSON.stringify(d);
  d.undo();
  eq(JSON.stringify(d), a);
  d.redo();
  eq(JSON.stringify(d), b);
  d.undo();
  d.undo();
  eq(d.ents.length, 0);
});
// Геометрия и правка
T('обрезка отрезка', () => {
  const d = D('LINE 0,0 100,0\nLINE 30,-10 30,10\nLINE 70,-10 70,10\nTRIM AT 50,0');
  const l = d.ents
    .filter((e) => e.t === 'line' && e.a[1] === 0 && e.b[1] === 0)
    .map((e) => [e.a[0], e.b[0]])
    .sort((a, b) => a[0] - b[0]);
  eq(l, [
    [0, 30],
    [70, 100],
  ]);
});
T('обрезка круга', () => {
  const d = D('CIRCLE 0,0 10\nLINE -20,0 20,0\nTRIM AT 0,10');
  const a = d.ents[0];
  eq(a.t, 'arc');
  near([a.a0, a.a1], [180, 0]);
});
T('обрезка замкнутой полилинии', () => {
  const d = D('RECT 0,0 40,40\nLINE 10,-5 10,45\nLINE 30,-5 30,45\nTRIM AT 20,40');
  eq(d.ents[0].closed, false);
  near(d.ents[0].p.length, 6);
});
T('удлинение', () => {
  const d = D('LINE 0,0 10,0\nLINE 50,-5 50,5\nEXTEND AT 9,0');
  near(d.ents[0].b, [50, 0]);
});
T('удлинение дуги', () => {
  const d = D('ARC c=0,0 r=10 a0=0 a1=45\nLINE 0,0 0,20\nEXTEND AT 7,7');
  near(d.ents[0].a1, 90);
});
T('скругление линий', () => {
  const d = D('LINE 0,0 50,0\nLINE 0,0 0,50\nFILLET 10 AT 40,0 0,40');
  const a = last(d);
  near(a.c, [10, 10]);
  near(a.r, 10);
  near(d.ents[0].a, [10, 0]);
  near(d.ents[1].a, [0, 10]);
});
T('скругление, если ткнуть в точку касания', () => {
  const d = D('LINE 50,100 150,100\nLINE 150,100 150,180\nFILLET 10 AT 140,100 150,110');
  near([...d.ents[0].a, ...d.ents[0].b], [50, 100, 140, 100]);
  near([...d.ents[1].a, ...d.ents[1].b], [150, 110, 150, 180]);
});
T('фаска у самого угла', () => {
  const d = D('LINE 0,0 50,0\nLINE 0,0 0,50\nCHAMFER 5 AT 5,0 0,5');
  near([...d.ents[0].a, ...d.ents[0].b], [5, 0, 50, 0]);
});
T('скругление r=0', () => {
  const d = D('LINE 5,0 50,0\nLINE 0,5 0,50\nFILLET 0 AT 40,0 0,40');
  near(d.ents[0].a, [0, 0]);
  near(d.ents[1].a, [0, 0]);
});
T('скругление полилинии', () => {
  const d = D('RECT 0,0 100,60\nFILLET 10 LAST\nAREA ALL');
  near(+/площадь (\d+(?:,\d+)?)/.exec(d.r.log[0])[1].replace(',', '.'), 6000 - (4 - Math.PI) * 100, 0.01);
});
T('скругление круга и линии', () => {
  const d = D('CIRCLE 0,0 20\nLINE 0,-20 60,-20\nLINE 40,-40 40,40\nFILLET 5 AT 50,-20 40,0');
  near(last(d).c, [45, -15]);
});
T('фаска', () => {
  const d = D('LINE 0,0 50,0\nLINE 0,0 0,50\nCHAMFER 5 8 AT 40,0 0,40');
  near([...last(d).a, ...last(d).b], [5, 0, 0, 8]);
});
T('подобие прямоугольника', () => {
  const d = D('RECT 0,0 100,60\nOFFSET 5 LAST 50,30\nOFFSET 5 #1 -20,30\nAREA #2 #3');
  near(
    d.r.log.map((s) => +/площадь (\d+(?:,\d+)?)/.exec(s)[1].replace(',', '.')),
    [4500, 7700],
  );
});
T('подобие круга и дуги в полилинии', () => {
  const d = D(
    'CIRCLE 0,0 10\nOFFSET 3 #1 0,0\nOFFSET 3 #1 50,0\nRECT 100,0 @50,30 r=10\nOFFSET 4 LAST 125,15\nAREA LAST',
  );
  near([d.ents[1].r, d.ents[2].r], [7, 13]);
  near(+/площадь (\d+(?:,\d+)?)/.exec(d.r.log[0])[1].replace(',', '.'), 42 * 22 - (4 - Math.PI) * 36, 0.01);
});
T('зеркало дуги и текста', () => {
  const d = D('ARC c=10,0 r=5 a0=0 a1=90\nTEXT 10,0 "Аб" al=bl\nMIRROR ALL 0,0 0,10');
  const [, , a, t] = d.ents;
  near([a.a0, a.a1], [90, 180]);
  eq([t.al, t.rot], ['br', 0]);
  near(t.p, [-10, 0]);
});
T('поворот блока', () => {
  const d = D('INSERT QF 0,0 rot=90 layer=Аппараты');
  near(d.pins(d.ents[0])[1], [20, 0]);
});
T('двойное зеркало возвращает', () => {
  const d = D(
    'PLINE 0,0 b=0.5 10,0 10,10 C\nINSERT T 30,30 rot=30\nMIRROR ALL 0,0 7,3 del=1\nMIRROR ALL 0,0 7,3 del=1',
  );
  const e = D('PLINE 0,0 b=0.5 10,0 10,10 C\nINSERT T 30,30 rot=30');
  near(d.bbox(d.ents[0]), e.bbox(e.ents[0]));
  near(d.bbox(d.ents[1]), e.bbox(e.ents[1]));
});
T('массивы', () => {
  eq(D('CIRCLE 0,0 1\nARRAY LAST 3 4 10 20').ents.length, 12);
  const d = D('CIRCLE 10,0 1\nPOLAR LAST 6 0,0');
  near(d.ents[3].c, [-10, 0]);
});
T('соединить и расчленить', () => {
  const d = D('LINE 0,0 10,0\nLINE 10,10 10,0\nARC 10,10 5,15 0,10\nLINE 0,10 0,0\nJOIN ALL');
  eq([d.ents.length, d.ents[0].closed], [1, true]);
  d.run('EXPLODE ALL');
  eq(d.ents.map((e) => e.t).sort(), ['arc', 'line', 'line', 'line']);
});
T('разрыв', () => {
  const d = D('LINE 0,0 10,0\nBREAK LAST 3,0 6,0');
  eq(
    d.ents.map((e) => [e.a[0], e.b[0]]),
    [
      [0, 3],
      [6, 10],
    ],
  );
});
T('растянуть', () => {
  const d = D('RECT 0,0 10,10\nSTRETCH 5,-5 15,15 @20,0');
  eq(d.ents[0].p, [
    [0, 0],
    [30, 0],
    [30, 10],
    [0, 10],
  ]);
});
T('штриховка с дыркой', () => {
  const d = D('RECT 0,0 100,100\nCIRCLE 50,50 20\nHATCH AT 5,5\nAREA AT 5,5');
  eq(d.ents[0].loops.length, 2);
  near(+/(\d+(?:,\d+)?)$/.exec(d.r.log[0])[1].replace(',', '.'), 10000 - Math.PI * 400, 3);
});
T('штриховка между пересечёнными линиями', () => {
  const d = D('LINE 0,0 100,0\nLINE 0,50 100,50\nLINE 10,-10 10,60\nLINE 90,-10 90,60\nAREA AT 50,25');
  near(+/(\d+(?:,\d+)?)$/.exec(d.r.log[0])[1].replace(',', '.'), 4000, 0.01);
});
// Здания
const ar = (d) => {
  const r = d.run('AREA ALL');
  return r.log.map((s) => +/площадь (\d+(?:,\d+)?)/.exec(s)[1].replace(',', '.'));
};
T('объединение и вычитание', () => {
  let d = D('RECT 0,0 10,10\nRECT 5,5 15,15\nUNION ALL');
  eq([d.ents.length, d.ents[0].p.length], [1, 8]);
  near(ar(d), [175]);
  d = D('RECT 0,0 10,10\nRECT 2,2 4,4\nSUBTRACT #1 MINUS #2');
  eq(d.ents.length, 2);
  near(
    ar(d).sort((a, b) => a - b),
    [4, 100],
  );
  d = D('RECT 0,0 10,10\nRECT 4,-1 6,11\nSUBTRACT #1 MINUS #2');
  near(ar(d), [40, 40]);
  d = D('RECT 0,0 10,10\nRECT 10,0 20,10\nUNION ALL');
  eq(d.ents[0].p.length, 4);
});
T('стены срастаются', () => {
  const d = D('WALL 0,0 100,0 100,60 0,60 C t=2\nWALL 50,0 50,60 t=1');
  eq(d.ents.length, 3);
  near(
    ar(d).sort((a, b) => a - b),
    [58 * 48.5, 58 * 48.5, 102 * 62],
    0.01,
  );
});
T('дверь и окно режут стену', () => {
  const d = D('WALL 0,0 100,0 100,60 0,60 C t=2\nDOOR 30,0 w=9\nWINDOW 100,30 w=15\nGATE 0,30 w=20');
  const w = d.ents.filter((e) => e.layer === 'Стены');
  eq(w.length, 3);
  eq(
    d.ents.filter((e) => e.t === 'insert').map((e) => e.rot),
    [0, 90, 90],
  );
  near(
    w.reduce((s, e) => s + Math.abs(AC.G.area(AC.loopPts(e.p))), 0),
    2 * 320 - 2 * (9 + 15 + 20),
    0.01,
  );
});
T('дверь по грани стены', () => {
  const d = D('WALL 0,0 100,0 t=4\nDOOR 50,2 w=9\nWINDOW 20,-3 w=9');
  eq(
    d.ents.filter((e) => e.t === 'insert').map((e) => e.p),
    [
      [50, 0],
      [20, 0],
    ],
  );
});
T('дверь мимо стены', () => {
  err('WALL 0,0 50,0 t=2\nDOOR 20,10 w=9', /не попадает/);
  err('WALL 0,0 50,0 t=2\nDOOR 48,0 w=9', /не помещается/);
});
T('засечки', () => {
  const d = D('SET lf=100 tick=1\nDIM 0,0 60,0 30,-10'),
    g = AC.dimGeom(d.ents[0]);
  eq([g.t.s, g.tk.length, g.ar.length], ['6000', 2, 0]);
  const q = AC.fromDXF(AC.toDXF(d));
  eq([q.ents[0].tick, q.ents[0].lf], [1, 100]);
});
// Размеры
T('размеры', () => {
  const g = (s) => AC.dimGeom(last(D(s)));
  eq(g('DIM 0,0 30,40 15,-10').t.s, '30');
  eq(g('DIM 0,0 30,40 60,20').t.s, '40');
  eq(g('DIMALI 0,0 30,40 0,40').t.s, '50');
  eq(g('DIMRAD 0,0 12.5 20,0').t.s, 'R12,5');
  eq(g('DIMDIA 0,0 12.5 20,0').t.s, 'Ø25');
  eq(g('DIMANG 0,0 10,0 0,10 5,5').t.s, '90°');
  eq(g('DIMANG 0,0 10,0 0,10 -5,-5').t.s, '270°');
  eq(g('SET lf=10\nDIM 0,0 30,0 15,-10 txt="<> мм"').t.s, '300 мм');
  eq(g('DIM 0,0 0,50 -10,20').t.rot, 90);
});
// Проверка чертежа
const codes = (s) => [
  ...new Set(
    D(s)
      .check()
      .map((x) => x.code),
  ),
];
T('ищет дубли', () => eq(codes('LINE 0,0 10,0\nLINE 10,0 0,0'), ['dup']));
T('ищет щель в проводе', () => {
  const c = D('LAYER Провода\nLINE 0,0 0,-10\nINSERT QF 0,-10.5 layer=Аппараты\nLINE 0,-30.5 0,-40').check();
  if (!c.some((x) => x.code === 'gap' && /0,5/.test(x.msg))) throw Error(JSON.stringify(c));
});
T('ищет наложение текста', () => eq(codes('TEXT 0,0 "Первый"\nTEXT 5,1 "Второй"'), ['text2']));
T('ищет текст на штриховке', () => {
  const w = 'a = RECT 0,0 60,40\nHATCH a pat=ANSI31 sp=3\n';
  eq(codes(w + 'TEXT 20,20 "300"'), ['texthatch']);
  eq(codes(w + 'TEXT 70,20 "300"'), []);
  eq(codes('a = RECT 0,0 60,40\nHATCH a pat=SOLID\nTEXT 20,20 "300"'), ['texthatch']);
});
T('ищет линию через текст', () => eq(codes('TEXT 0,0 "Первый"\nLINE -5,2 50,2'), ['textline']));
T('ищет выход за рамку и штамп', () => {
  eq(codes('SHEET A3\nLINE 0,100 100,100'), ['frame']);
  eq(codes('SHEET A3\nLINE 300,20 380,20'), ['stamp']);
});
T('чистый чертёж без замечаний', () => eq(codes('SHEET A3\nRECT 50,100 @100,50\nDIM 50,100 150,100 100,90'), []));
// Исправленные ошибки
T('скругление блока не роняет движок', () => {
  const d = D('INSERT QF 0,0\nLINE 0,0 9,9');
  const r = d.run('FILLET 3 #1 #2');
  if (r.ok || /Внутр/.test(r.error)) throw Error(r.error);
});
T('размер и выноска внутри блока поворачиваются с ним', () => {
  for (const c of [
    'LEADER 0,0 10,10 "а\\nб"',
    'DIM 0,0 30,0 15,-10',
    'DIMRAD 0,0 10 20,5',
    'SET tick=1\nDIM 0,0 30,0 15,-10',
  ]) {
    const d = D(c + '\nBLOCK Б 0,0 ALL\nMOVE ALL @20,20\nSCALE ALL 0,0 0.7\nROTATE ALL 0,0 30'),
      q = AC.fromDXF(AC.toDXF(d));
    near(q.bbox(q.ents[0]), d.bbox(d.ents[0]), 0.03, c);
  }
});
T('стрелки размера внутри блока не теряются в DXF', () => {
  const d = D('DIMRAD 0,0 10 20,5\nBLOCK Б 0,0 ALL'),
    q = AC.fromDXF(AC.toDXF(d));
  eq(q.s.blocks['Б'].ents.filter((e) => e.t === 'hatch').length, 1);
});
T('блок не может попасть сам в себя через другой блок', () => {
  const d = D('LINE 0,0 9,0\nBLOCK А 0,0 ALL\nBLOCK Б 0,0 ALL\nBLOCK В 0,0 ALL');
  const r = d.run('BLOCK А 0,0 ALL');
  if (r.ok || !/сам себя/.test(r.error)) throw Error('цикл пропущен');
  const j = JSON.parse(JSON.stringify(d));
  j.blocks['А'].ents.push({ t: 'insert', b: 'В', p: [0, 0], at: {} });
  const q = new AC.Doc();
  q.load(j);
  AC.toSVG(q);
  AC.toDXF(q);
});
T('имя стены живёт после двери, слияния и отмены', () => {
  const d = D('w = WALL 0,0 100,0 t=4\nv = WALL 0,50 100,50 t=4\nDOOR 50,0 w=10');
  eq(d.live(d.scope.get('w').sel).length, 2);
  eq(d.live(d.scope.get('v').sel).length, 1);
  eq(d.run('MOVE w @0,-5').ok, true);
  const q = D('u = RECT 0,0 10,10\nv = RECT 5,5 20,20\nUNION u v');
  eq(q.run('HATCH v').ok, true);
});
T('новая стена не трогает далёкие', () => {
  const d = D('WALL 0,0 50,0 t=4'),
    id = d.ents[0].id;
  d.run('WALL 0,50 50,50 t=4');
  eq(
    d.ents.some((e) => e.id === id),
    true,
  );
});
T('замена вложенного блока видна в наружном', () => {
  const d = D('LINE 0,0 5,0\nBLOCK А 0,0 ALL\nBLOCK Б 0,0 ALL');
  d.bbox(d.ents[0]);
  d.run('l = LINE 0,20 90,20\nBLOCK А 0,20 l');
  near(d.bbox(d.ents[0]), [0, 0, 90, 0]);
});
T('стена по часовой поверх стены не выгрызает её', () =>
  near(
    D('WALL 0,0 100,0 t=4\nPLINE 40,-2 40,2 50,2 50,-2 C layer=Стены\nWALL 45,0 45,30 t=4').ents.reduce(
      (s, e) => s + AC.G.area(AC.loopPts(e.p)),
      0,
    ),
    400 + 28 * 4,
    0.1,
  ),
);
T('заливка стен следует за новой дверью', () => {
  const d = D('WALL 0,0 100,0 t=4\nHATCH LAYER:Стены pat=SOLID'),
    a = () =>
      d.ents
        .filter((e) => e.t === 'hatch')
        .reduce((s, e) => s + e.loops.reduce((x, l) => x + Math.abs(AC.G.area(l)), 0), 0);
  near(a(), 400);
  d.run('DOOR 50,0 w=10');
  near(a(), 360, 0.1);
  const q = AC.fromDXF(AC.toDXF(d));
  const r = q.run('DOOR 20,0 w=10');
  eq(r.ok, true);
  near(q.ents.filter((e) => e.t === 'hatch')[0].loops.length, 3);
});
T('прямоугольник поверх стены не выгрызает её', () => {
  const d = D('WALL 0,0 100,0 t=4\nHATCH LAYER:Стены pat=SOLID\nRECT 40,-2 50,2 layer=Стены\nDOOR 20,0 w=10'),
    a = d.ents.find((e) => e.t === 'hatch').loops.reduce((s, l) => s + AC.G.area(l), 0);
  near(a, 360, 0.1);
});
T('пустой выбор и чужое имя дают понятную ошибку', () => {
  for (const c of ['MATCH', 'MATCH <', 'MA q ALL', 'constructor 1', '__proto__']) {
    const r = D('LINE 0,0 1,1').run(c);
    if (r.ok || /Внутр|undefined/.test(r.error)) throw Error(c + ': ' + r.error);
  }
});
T('битый DXF: масштаб вставки мусором', () => {
  const x = new TextDecoder().decode(AC.toDXF(D('INSERT NODE 5,5'))).replace(/( 41\r?\n)[^\r\n]+(\r?\n 42)/g, '$1xx$2'),
    d = AC.fromDXF(x);
  eq(d.ents.length, 1);
  if (/null|NaN/.test(JSON.stringify(d.ents))) throw Error('NaN');
});
T('старый проект без новых слоёв', () => {
  const d = D('LINE 0,0 1,1'),
    j = JSON.parse(JSON.stringify(d));
  delete j.layers['Стены'];
  const q = new AC.Doc();
  q.load(j);
  q.run('WALL 0,0 50,0 t=2');
  eq(q.s.layers['Стены'].lw, 0.5);
});
T('битый проект не ломает программу', () => {
  const q = new AC.Doc();
  q.load({
    app: 'AutoCraft',
    ents: [{ t: 'line', a: [0, 0] }, { t: 'line', a: [0, 0], b: [1, 1], lw: '"><script>', id: 4 }, null, { t: 'xxx' }],
    layers: { А: { color: 'x' } },
  });
  eq(q.ents.length, 1);
  if (/script/.test(AC.toSVG(q))) throw Error('чужой текст попал в SVG');
  q.run('LINE 0,0 5,5');
  eq(q.ents[1].id, 5);
});
T('русская С замыкает линию', () => eq(D('LINE 0,0 10,0 10,10 С').ents.length, 3));
T('A4 альбомный', () => eq([D('SHEET A4').s.sheet.W, D('SHEET A4 LANDSCAPE').s.sheet.W], [210, 297]));
T('чужой DXF: сплайн по точкам, угол по двум линиям', () => {
  const f = (...a) => a.join('\n'),
    s = f(
      0,
      'SECTION',
      2,
      'ENTITIES',
      0,
      'SPLINE',
      8,
      0,
      70,
      8,
      71,
      3,
      74,
      3,
      11,
      0,
      21,
      0,
      11,
      10,
      21,
      10,
      11,
      20,
      21,
      0,
      0,
      'DIMENSION',
      8,
      0,
      70,
      2,
      10,
      60,
      20,
      130,
      13,
      40,
      23,
      130,
      14,
      50,
      24,
      145,
      15,
      40,
      25,
      130,
      16,
      60,
      26,
      140,
      0,
      'ENDSEC',
      0,
      'EOF',
    ),
    d = AC.fromDXF(s);
  eq(
    d.ents.map((e) => e.t),
    ['pline', 'dim'],
  );
  near(d.bbox(d.ents[0]).slice(0, 1), [0]);
});
T('габарит блока со штриховкой считается по контуру', () => {
  const d = D('RECT 0,0 10,10\nHATCH LAST pat=LINE sp=3\nERASE #1\nBLOCK Б 0,0 ALL');
  near(d.bbox(d.ents[0]), [0, 0, 10, 10]);
});
T('ответ нейронки в кавычках ```', () => {
  const r = new AC.Doc().run(AC.bare('Вот чертёж:\n```\nLINE 0,0 9,9\n```\nГотово!'));
  eq(r.ok && r.added.length, 1);
  eq(AC.bare('LINE 0,0 1,1'), 'LINE 0,0 1,1');
});
T('примеры для окна собраны заново', () =>
  eq(fs.readFileSync(path.join(__dirname, '../app/examples.js'), 'utf8') === require('../build.js').examplesJs(), true),
);
// Файлы
const EX = path.join(__dirname, '../examples');
for (const f of fs.readdirSync(EX).filter((f) => /\.acs$/.test(f)))
  T('пример ' + f, () => {
    const d = open(path.join(EX, f));
    const c = d.check();
    if (c.length)
      throw Error(
        c.length +
          ' замечаний: ' +
          c
            .slice(0, 3)
            .map((x) => x.msg)
            .join('; '),
      );
    const q = AC.fromDXF(AC.toDXF(d));
    eq(Object.keys(q.skipped).length, 0, 'пропущено');
    const n = (z) => {
      const o = {};
      for (const e of z.ents) o[e.t] = (o[e.t] || 0) + 1;
      delete o.leader;
      delete o.text;
      return o;
    };
    eq(n(q), n(d), 'состав');
    near(q.extents(), d.extents(), 0.02);
    eq(
      q
        .check()
        .filter((x) => x.lv === 'err')
        .map((x) => x.msg),
      [],
    );
    const p = AC.toPDF(d);
    if (p.length < 5000) throw Error('пустой PDF');
  });
T('оборот через DXF точный', () => {
  const s =
    'PLINE 0,0 b=0.4142 10,0 10,20 C w=0.8\nARC c=5,5 r=3 a0=20 a1=200\nELLIPSE 50,50 5 20 rot=15\nTEXT 1,2 "Қазақ Ø ә ≤ \\\\ {{a}}" h=3.5 rot=30 al=mc\nTEXT 1,50 "a\\nб" h=2.5\nHATCH #1 pat=NET sp=4\nDIMANG 0,0 10,0 0,10 5,5\nINSERT T 100,100 rot=90 mirror=1 обозн="T1"\nLINE 0,0 1,1 color=30 lw=0.7 lt=DASHED';
  const d = D(s),
    q = AC.fromDXF(AC.toDXF(d));
  eq(q.ents.length, d.ents.length);
  d.ents.forEach((e, i) => {
    eq(q.ents[i].t, e.t);
    near(q.bbox(q.ents[i]), d.bbox(e), 0.05, e.t);
    if (e.s) eq(q.ents[i].s, e.s);
    if (e.at) eq(q.ents[i].at.ОБОЗН, e.at.ОБОЗН);
  });
  const l = last(q);
  eq([l.col, l.lw, l.lt], [30, 0.7, 'DASHED']);
});
T('штамп читается из DXF', () => {
  const d = D(
      'SHEET A3 form=3 title="Очень длинное название чертежа которое точно не влезает в одну строку" code="Э.01" author="Иванов" date="01.27"',
    ),
    q = AC.fromDXF(AC.toDXF(d));
  for (const k of ['title', 'code', 'author', 'date']) eq(q.s.sheet.fields[k], d.s.sheet.fields[k]);
  q.run('SHEET A3 sheet=2');
  eq(q.check(), []);
});
T('NEW внутри скрипта', () => {
  const d = D('CIRCLE 0,0 1\nCIRCLE 0,0 2'),
    r = d.run('NEW\nLINE 0,0 1,1');
  eq([r.added.length, r.changed.length, r.removed.length], [1, 0, 2]);
  d.undo();
  eq(d.ents.length, 2);
});
T('JSON проект', () => {
  const d = open(path.join(EX, 'ktp-630.acs')),
    q = new AC.Doc();
  q.load(JSON.parse(JSON.stringify(d)));
  eq(AC.toSVG(q).length, AC.toSVG(d).length);
});
// Случайные команды: движок не должен падать внутренней ошибкой или портить чертёж
T('3000 случайных команд', () => {
  let seed = 7;
  const R = () => (seed = (seed * 16807) % 2147483647) / 2147483647,
    n = () => (R() * 100 - 20).toFixed(R() < 0.5 ? 0 : 2),
    p = () => `${n()},${n()}`,
    d = new AC.Doc(),
    id = () => (d.ents.length ? '#' + d.ents[Math.floor(R() * d.ents.length)].id : '#1');
  const G = [
    () => `LINE ${p()} ${p()}`,
    () => `CIRCLE ${p()} ${1 + R() * 20}`,
    () => `RECT ${p()} ${p()}`,
    () => `ARC ${p()} ${p()} ${p()}`,
    () => `PLINE ${p()} b=${(R() * 2 - 1).toFixed(2)} ${p()} ${p()} C`,
    () => `TRIM AT ${p()}`,
    () => `EXTEND AT ${p()}`,
    () => `FILLET ${R() * 8} AT ${p()} ${p()}`,
    () => `CHAMFER ${0.1 + R() * 5} AT ${p()} ${p()}`,
    () => `OFFSET ${0.5 + R() * 6} ${id()} ${p()}`,
    () => `MIRROR ${id()} ${p()} ${p()}`,
    () => `ROTATE ${id()} ${p()} ${n()}`,
    () => `HATCH AT ${p()}`,
    () => `BREAK ${id()} ${p()} ${p()}`,
    () => `STRETCH ${p()} ${p()} @${p()}`,
    () => `EXPLODE ${id()}`,
    () => `JOIN ${id()} ${id()}`,
    () => `DIM ${p()} ${p()} ${p()}`,
    () => `DIMANG ${p()} ${p()} ${p()} ${p()}`,
    () => `INSERT QF ${p()} rot=${n()}`,
    () => `GRIP ${id()} 1 ${p()}`,
    () => `ERASE ${id()}`,
    () => `SCALE ${id()} ${p()} ${0.5 + R()}`,
    () => `TEXT ${p()} "т{${n()}}"`,
    () => `CHECK`,
  ];
  let good = 0;
  for (let i = 0; i < 3000; i++) {
    const c = G[Math.floor(R() * G.length)](),
      r = d.run(c);
    if (r.ok) good++;
    else if (/Внутренняя|undefined|null/.test(r.error)) throw Error(c + ' → ' + r.error);
    if (/NaN|Infinity|null/.test(JSON.stringify(d.ents))) throw Error('NaN после ' + c);
    if (d.ents.length > 120) d.run('NEW');
  }
  if (good < 1500) throw Error('слишком мало удачных: ' + good);
  AC.fromDXF(AC.toDXF(d));
});
T('щит: автомат, кабель, потери и ток КЗ', () => {
  const E = AC.elec,
    R = E.calc({
      name: 'Щ',
      ph: 1,
      len: 10,
      ks: 1,
      ik1: 1000,
      ik3: 3,
      loads: [{ name: 'Плита', type: 'плита', p: 7, len: 12 }],
    }),
    x = R.loads[0];
  eq(Math.round(x.i * 100) / 100, 31.82); // 7000 / 220
  eq([x.in, x.s, x.rcd], [40, 6, 1]); // 31,82 · 1,1 = 35 А, 6 мм² держит 42 А
  // ΔU линии = 2 · 31,82 · 12 · 0,0225 / 6 / 220 = 1,30 %
  if (Math.abs(x.duL - 1.3017) > 0.001) throw Error('ΔU ' + x.duL);
  eq(R.main.poles, 2);
});
T('щит: невыполнимое даёт понятную ошибку', () => {
  const E = AC.elec,
    c = (l, o = {}) => {
      try {
        E.calc({ name: 'Щ', len: 10, ks: 1, ik1: 1000, ik3: 3, ...o, loads: l });
      } catch (e) {
        return e.message;
      }
      return 'нет ошибки';
    },
    has = (m, s) => {
      if (!m.includes(s)) throw Error(m);
    };
  has(c([{ name: 'Р', type: 'розетки', p: 6, len: 10 }]), 'Раздели её');
  has(c([{ name: 'Р', type: 'розетки', p: 2.9, len: 1000 }]), 'потери напряжения');
  has(c([{ name: 'Р', type: 'розетки', p: -2, len: 9 }]), 'мощность');
  has(c([{ name: 'Р', type: 'фонтан', p: 2, len: 9 }]), 'не знаю тип');
  has(c([{ name: 'Р', type: 'нагрев', p: 2, len: 9, ph: 3 }], { ph: 1 }), 'однофазный');
  has(c([]), 'нет ни одной');
  has(c([{ name: 'Р', p: 2, len: 9 }], { ik3: 15 }), 'больше 10 кА');
});
T('щит: схема и спецификация чистые, откат полный', () => {
  const src =
    'PANEL "Щ" len=10 ks=1 ik1=1000 ik3=3\nLOAD "Свет {{x} \'а\'" type=свет p=0.4 len=20\nLOAD "Насос" type=насос p=1.5 len=20 ph=3\n';
  for (const w of ['scheme', 'spec']) eq(D(src + 'PANELDRAW what=' + w).check().length, 0);
  const d = new AC.Doc();
  d.run('PANEL "Щ" len=10');
  for (let i = 0; i < 3; i++) d.preview('LOAD "а" p=1 len=5');
  eq(d.s.panel.loads.length, 0);
  eq(d.run('LINE 0,0 9,9\nLOAD "а" p=1 len=5\nPANELDRAW').ok, false);
  eq(d.s.panel.loads.length, 0);
});
T('щит: ссылка в PST несёт ту же спецификацию', () => {
  const R = AC.elec.calc(D(fs.readFileSync(path.join(__dirname, '..', 'examples', 'shield.acs'), 'utf8')).s.panel),
    [base, h] = AC.elec.pst(R).split('#spec='),
    d = JSON.parse(Buffer.from(h, 'base64url').toString('utf8'));
  eq(base, 'https://abdulazizbejsen971-dotcom.github.io/pst/');
  eq(/^[\w-]+$/.test(h), true);
  eq(
    d.rows.filter((r) => r.length === 3),
    R.spec.map((x) => [x.name, x.unit, x.qty]),
  );
  eq(d.rows.filter((r) => r.length === 1).length, 3);
});
T('большой чертёж быстро', () => {
  const t = Date.now(),
    d = D('FOR i = 0 TO 99\nFOR j = 0 TO 99\nLINE i*5,j*5 i*5+3,j*5+2\nEND\nEND');
  if (Date.now() - t > 3000) throw Error('медленно ' + (Date.now() - t));
  eq(d.ents.length, 10000);
});
const NW = 'NEW\nSET m=100 dh=2.5 tick=1\n';
const mk = (c) => {
  const d = new AC.Doc(),
    r = d.run(c);
  if (!r.ok) throw Error(r.error);
  return d;
};
const geo = (d) => d.ents.map((e) => ({ ...e, id: 0 }));
T('m=100: настоящие мм дают то же, что мм листа', () => {
  const a = mk(
    NW +
      'WALL 0,0 6000,0 6000,4000 0,4000 C t=200\nDOOR 3000,0 w=900\nCIRCLE 1000,1000 300\nOFFSET LAST 100 out'.replace(
        '\nOFFSET LAST 100 out',
        '',
      ),
  );
  const b = mk('NEW\nSET lf=100 dh=2.5 tick=1\nWALL 0,0 60,0 60,40 0,40 C t=2\nDOOR 30,0 w=9\nCIRCLE 10,10 3');
  eq(geo(a), geo(b));
});
T('SET m туда и обратно ничего не портит', () => {
  const d = mk(NW + 'WALL 0,0 6000,0 6000,4000 0,4000 C t=200\nLINE 100,100 777,900'),
    w = JSON.stringify(geo(d));
  d.run('SET m=50');
  d.run('SET m=100');
  eq(JSON.stringify(geo(d)), w);
});
T('смена масштаба: провод держится за светильник, щит за стену', () => {
  const d = mk(
    NW +
      'WALL 0,0 6000,0 6000,4000 0,4000 C t=200\nINSERT LAMP 3000,2000\nINSERT PANEL 5650,2000 rot=90\nPLINE 5650,2000 3000,2000 layer=Провода\nSET m=25',
  );
  eq(
    d.check().filter((x) => /висит/.test(x.msg)),
    [],
  );
  near(d.ents.find((e) => e.b === 'PANEL').p[0] + 2.5, 236);
});
T('площадь комнаты не зависит от двери и светильника', () => {
  const d = mk(
    NW + 'WALL 0,0 5000,0 5000,4000 0,4000 C t=200\nDOOR 2500,0 w=900\nWINDOW 2500,4000 w=1500\nINSERT LAMP 2500,2000',
  );
  eq(d.preview('AREA AT 1000,1000').log, ['Площадь 18240000 (18,24 м²)']);
});
T('надпись по центру: видимая часть буквы стоит посередине круга', () => {
  const d = mk('NEW\nTEXT 0,0 "7" h=3 al=mc'),
    l = AC.textLines(d.ents[0])[0];
  let a = 1e9,
    b = -1e9;
  for (const c of AC.glyphLoops('7')) for (const q of c) ((a = Math.min(a, q[0])), (b = Math.max(b, q[0])));
  near(l.p[0] + ((a + b) / 2 / AC.FONT.cap) * 3, 0, 1e-3);
});
T('DXF: надпись по центру не уползает при повторном сохранении', () => {
  let d = mk(NW + 'TEXT 500,500 "23,4 м²" h=3 al=mc\nTEXT 900,500 "7" h=3 al=bc rot=90');
  const w = d.ents.map((e) => e.p);
  for (let i = 0; i < 3; i++) d = AC.fromDXF(Buffer.from(AC.toDXF(d)));
  d.ents.forEach((e, i) => near(e.p, w[i], 2e-3));
});
T('DXF в настоящих мм: масштаб возвращается', () => {
  const d = AC.fromDXF(Buffer.from(AC.toDXF(mk(NW + 'WALL 0,0 6000,0 t=200'))));
  eq(d.s.set.m, 100);
});
T('все блоки электрики ставятся', () => {
  for (const n of [
    'SOCKET',
    'SOCKET2',
    'SOCKET44',
    'SWITCH',
    'SWITCH2',
    'SWITCH3',
    'SWITCH44',
    'SWITCHP',
    'LAMP',
    'LAMPL',
    'PANEL',
    'JBOX',
  ])
    eq(mk(NW + 'INSERT ' + n + ' 0,0').ents.length, 1, n);
});
T('площадь комнаты не зависит от надписи внутри', () => {
  const d = mk(NW + 'WALL 0,0 5000,0 5000,4000 0,4000 C t=200\nTEXT 2500,2000 "Кухня" h=3.5 al=mc');
  eq(d.preview('AREA AT 1000,1000').log, ['Площадь 18240000 (18,24 м²)']);
});
T('частые ошибки нейронок понимаются', () => {
  eq(mk('1. LINE 0, 0 10, 0\n- CIRCLE (5,5) r=3\n* POLYLINE 0,0 5,5 9,0').ents.length, 3);
  eq(mk('LINE 0,0 9,0 color=red').ents[0].col, 1);
  eq(mk('SET m=1:50').s.set.m, 50);
  eq(mk('TEXT 0,0 "а, б" h=5').ents[0].s, 'а, б');
});
T('размеры в метрах не проходят молча', () => {
  const d = new AC.Doc();
  if (d.run(NW + 'WALL 0,0 6000,0 t=0.2').ok) throw Error('стена 0,2 мм прошла');
  if (d.run(NW + 'WALL 0,0 6000,0 t=200\nDOOR 3000,0 w=0.9').ok) throw Error('дверь 0,9 мм прошла');
  if (
    !mk('NEW\nWALL 0,0 6000,0 t=200')
      .check()
      .some((x) => x.code === 'scale')
  )
    throw Error('забытый масштаб не найден');
});
T('wall=1 прижимает блок к стене с любой стороны', () => {
  const d = mk(
    NW +
      'WALL 0,0 6000,0 6000,4000 0,4000 C t=200\nINSERT SOCKET 1000,300 300,2000 1000,3700 5700,2000 wall=1\nINSERT PANEL 5000,400 wall=1',
  );
  eq(
    d.ents.filter((e) => e.t === 'insert').map((e) => [e.p, e.rot]),
    [
      [[10, 1], 0],
      [[1, 20], 270],
      [[10, 39], 180],
      [[59, 20], 90],
      [[50, 3.5], 0],
    ],
  );
});
const RM = NW + 'WALL 0,0 6000,0 6000,4000 0,4000 C t=200\n';
T('ROOM сам пишет площадь', () => {
  eq(
    mk(RM + 'ROOM 3000,2000 "Кухня" num=1')
      .ents.filter((e) => e.t === 'text')
      .map((e) => e.s),
    ['1. Кухня', '22,04 м²'],
  );
});
T('DIMCH: цепочка и общий размер', () => {
  const d = mk(RM + 'DIMCH 6000,0 0,0 2500,0 0,-1000 total=1');
  eq(
    d
      .describe()
      .match(/размер \[Размеры\] \d+/g)
      .map((s) => +s.split(' ').pop())
      .sort((a, b) => a - b),
    [2500, 3500, 6000],
  );
});
T('WIRE: ровные углы, край значка, слой по сечению, метры', () => {
  const d = mk(RM + 'a = INSERT LAMP 3000,2000\nb = INSERT SOCKET 1000,300 wall=1\nWIRE b a cable="3x1.5"'),
    w = d.ents.find((e) => /^Провода/.test(e.layer));
  eq(w.layer, 'Провода 3×1,5');
  eq(w.p, [
    [10, 6],
    [10, 20],
    [27, 20],
  ]);
  eq(
    d.preview('SPEC k=1').log.find((x) => /Кабель ВВГ/.test(x)),
    'Кабель ВВГнг(А)-LS 3×1,5: 4 м',
  );
  eq(
    d.check().filter((x) => x.code === 'open' || x.code === 'gap'),
    [],
  );
});
T('WIRE между розетками одной стены не идёт внутри стены', () => {
  const d = mk(RM + 'INSERT SOCKET 1000,300 3000,300 wall=1\nWIRE BLOCK:SOCKET');
  if (!d.ents.some((e) => e.layer === 'Провода' && e.p.length === 4 && e.p[1][1] > 5)) throw Error('провод в стене');
});
T('слой кабеля переживает DXF, ведомость та же', () => {
  const d = mk(RM + 'a = INSERT LAMP 3000,2000\nb = INSERT SOCKET 1000,300 wall=1\nWIRE b a cable="3x1.5"'),
    e = AC.fromDXF(Buffer.from(AC.toDXF(d)));
  eq(AC.plan.list(e, { k: 1 }).spec, AC.plan.list(d, { k: 1 }).spec);
});
T('розетка на двери находится проверкой', () => {
  if (
    !mk(RM + 'DOOR 3000,0 w=900\nINSERT SOCKET 2400,300 wall=1')
      .check()
      .some((x) => x.code === 'door')
  )
    throw Error('не нашёл');
});
T('старый скрипт со своим DEF room работает', () => eq(mk('DEF room x\nCIRCLE x,0 1\nEND\nroom 5').ents.length, 1));
T('ссылка в PST несёт строки плана', () => {
  const u = AC.elec.pst(AC.plan.list(mk(RM + 'INSERT LAMP 3000,2000'))),
    j = JSON.parse(Buffer.from(u.split('#spec=')[1], 'base64url').toString());
  eq(j.rows, [['Электроустановочные изделия и светильники'], ['Светильник потолочный', 'шт.', 1]]);
});
console.log(`Тестов прошло ${ok}, упало ${bad}`);
process.exit(bad ? 1 : 0);
