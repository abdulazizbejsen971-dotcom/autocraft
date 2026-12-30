/* AutoCraft: окно. Любое действие мышью превращается в ту же команду, что пишет нейронка. */
'use strict';
{
  const $ = (id) => document.getElementById(id),
    AC = self.AutoCraft,
    G = AC.G,
    { dist, sub, add } = G;
  const el = (t, p = {}, ...k) => {
    const e = document.createElement(t);
    for (const [a, v] of Object.entries(p)) a in e && a !== 'list' ? (e[a] = v) : e.setAttribute(a, v);
    e.append(...k);
    return e;
  };
  let doc = new AC.Doc(),
    view = { x: 0, y: 0, s: 2 },
    sel = new Set(),
    tool = null,
    args = [],
    last = null,
    cur = [0, 0],
    raw = [0, 0],
    snap = null,
    hover = null,
    prev = null,
    box = null,
    lastTool = null,
    hist = [],
    mark = null,
    W = 1,
    H = 1,
    title = 'Чертёж',
    cloudId = null,
    dl = null,
    sample = null,
    db = null,
    uid = null;
  const opt = { grid: true, snap: true, ortho: false, lw: true, step: 1 },
    mem = { r: 5, off: 5, h: 3.5, n: 6, ch: 2, sp: 3, pat: 'ANSI31', ang: 90, k: 2 };
  const F = (p) =>
      p
        .slice(0, 2)
        .map((v) => +v.toFixed(4))
        .join(','),
    N = (v) => +(+v).toFixed(4),
    ids = (a) => a.map((i) => '#' + i).join(' '),
    Q = (s) =>
      '"' +
      String(s)
        .replace(/\\/g, '\\\\')
        .replace(/"/g, '\\"')
        .replace(/\n/g, '\\n')
        .replace(/\{/g, '{{')
        .replace(/\}/g, '}}') +
      '"';

  /* ───────── Инструменты ───────── */
  const p = (t, x) => ({ k: 'p', t, ...x }),
    S = { k: 's', t: 'Выбери объекты и нажми Готово' },
    E = (t) => ({ k: 'e', t }),
    num = (t, m, x) => ({ k: 'n', t, m, ...x }),
    seq =
      (...s) =>
      (a) =>
        s[a.length];
  const I = {
    line: 'M4 20 20 4',
    pl: 'M3 19l6-10 5 6 7-11',
    rect: 'M4 6h16v12H4z',
    circ: 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16',
    arc: 'M4 18A14 14 0 0 1 20 7',
    el: 'M12 7c5 0 9 2.200 9 5s-4 5-9 5-9-2.200-9-5 4-5 9-5',
    poly: 'M12 3l8 6-3 10H7L4 9z',
    text: 'M5 6h14M12 6v13',
    hatch: 'M4 4h16v16H4zM4 12l8-8M4 20 20 4M12 20l8-8',
    lead: 'M4 20l7-9h9M4 20l1.500-5M4 20l5-1.500',
    dim: 'M4 5v14M20 5v14M4 12h16M7 9l-3 3 3 3M17 9l3 3-3 3',
    dal: 'M4 14 14 4M10 20 20 10M7 17l10-10',
    rad: 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16M12 12l6-5',
    dia: 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16M6 18 18 6',
    ang: 'M4 19h16M4 19 16 6M12 19a8 8 0 0 0-2.500-6',
    move: 'M12 3v18M3 12h18M9 6l3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3M18 9l3 3-3 3',
    copy: 'M8 8h12v12H8zM16 8V4H4v12h4',
    rot: 'M19 12a7 7 0 1 1-2-5M17 3v4h-4',
    sc: 'M4 20V10h10v10zM14 4h6v6M20 4l-7 7',
    mir: 'M12 3v18M9 7 4 17h5zM15 7l5 10h-5z',
    off: 'M4 18V6h12M9 18v-7h11',
    trim: 'M4 12h6M16 12h4M12 4v16M14 9l4-4',
    ext: 'M4 12h12M20 4v16M12 8l4 4-4 4',
    fil: 'M4 20v-6A10 10 0 0 1 14 4h6',
    cha: 'M4 20v-8l8-8h8',
    arr: 'M4 4h5v5H4zM15 4h5v5h-5zM4 15h5v5H4zM15 15h5v5h-5z',
    pol: 'M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2',
    str: 'M4 7h8v10H4zM12 7h8M12 17h8M17 12h4',
    exp: 'M5 5l4 4M19 5l-4 4M5 19l4-4M19 19l-4-4M10 10h4v4h-4z',
    join: 'M3 12h7M14 12h7M10 9v6M14 9v6',
    brk: 'M3 12h6M15 12h6M9 8v8M15 8v8',
    del: 'M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13',
    ptr: 'M5 3l14 8-6 2-3 6z',
    ins: 'M12 4v16M4 12h16',
    rul: 'M3 15 15 3l6 6L9 21zM8 10l2 2M11 7l2 2M14 4l2 2',
    area: 'M4 19 8 6l9-2 3 13zM9 14h5',
    win: 'M4 4h16v16H4zM8 8h8v8H8z',
    wall: 'M3 8h18v8H3zM9 8v4M15 12v4M3 12h18',
    door: 'M4 20V5M4 5a15 15 0 0 1 15 15M2 20h3M19 20h3',
    wnd: 'M4 4h16v16H4zM12 4v16M4 12h16',
    gate: 'M3 20V6l9-3 9 3v14M6 20v-9h12v9M6 14h12M6 17h12',
    uni: 'M4 4h10v6h6v10H10v-6H4z',
  };
  const T = {
    sel: { n: 'Выбор', i: 'ptr' },
    win: {
      n: 'Рамкой',
      i: 'win',
      s: seq(p('Первый угол рамки'), p('Второй угол: влево захватит всё задетое', { box: 1 })),
      run: (a) => {
        const b = [
          Math.min(a[0][0], a[1][0]),
          Math.min(a[0][1], a[1][1]),
          Math.max(a[0][0], a[1][0]),
          Math.max(a[0][1], a[1][1]),
        ];
        doc.inBox(b, a[1][0] < a[0][0]).forEach((i) => sel.add(i));
        setTool(null, 1);
      },
    },
    g1: 'Черчение',
    line: {
      n: 'Отрезок',
      i: 'line',
      a: 'L LINE О ОТРЕЗОК',
      chain: 1,
      s: (a) => p(a.length ? 'Следующая точка' : 'Первая точка', { fin: a.length > 0, close: a.length > 2 }),
      cmd: (a) => a.length > 1 && `LINE ${F(a[a.length - 2])} ${F(a[a.length - 1])}`,
      close: (a) => `LINE ${F(a[a.length - 1])} ${F(a[0])}`,
    },
    pline: {
      n: 'Полилиния',
      i: 'pl',
      a: 'PL PLINE ПЛ ПЛИНИЯ ПОЛИЛИНИЯ',
      s: (a) => p(a.length ? 'Следующая вершина' : 'Первая точка', { fin: a.length > 1, close: a.length > 2 }),
      many: (a) => a.length > 1 && 'PLINE ' + a.map(F).join(' '),
      close: (a) => 'PLINE ' + a.map(F).join(' ') + ' C',
    },
    rect: {
      n: 'Прямоугольник',
      i: 'rect',
      a: 'REC RECT RECTANGLE ПР ПРЯМОУГ ПРЯМОУГОЛЬНИК',
      s: seq(p('Первый угол'), p('Второй угол, можно @100,50')),
      cmd: (a) => `RECT ${F(a[0])} ${F(a[1])}`,
    },
    circle: {
      n: 'Круг',
      i: 'circ',
      a: 'CI CIRCLE К КРУГ',
      s: seq(p('Центр'), p('Точка на круге или радиус числом', { num: 1 })),
      cmd: (a) => `CIRCLE ${F(a[0])} ${a[1].length ? F(a[1]) : N(a[1])}`,
    },
    arc: {
      n: 'Дуга',
      i: 'arc',
      a: 'A ARC Д ДУГА',
      s: seq(p('Начало дуги'), p('Точка на дуге'), p('Конец дуги')),
      cmd: (a) => (a.length > 2 ? `ARC ${a.map(F).join(' ')}` : `LINE ${a.map(F).join(' ')}`),
    },
    ellipse: {
      n: 'Эллипс',
      i: 'el',
      a: 'EL ELLIPSE ЭЛЛИПС',
      s: seq(p('Центр'), p('Угол габарита')),
      cmd: (a) => `ELLIPSE ${F(a[0])} ${N(Math.abs(a[1][0] - a[0][0]))} ${N(Math.abs(a[1][1] - a[0][1]))}`,
    },
    polygon: {
      n: 'Многоугольник',
      i: 'poly',
      a: 'POL POLYGON МНОГОУГ МНОГОУГОЛЬНИК',
      s: seq(num('Число сторон', 'n'), p('Центр'), p('Вершина или радиус числом', { num: 1 })),
      cmd: (a) => `POLYGON ${F(a[1])} ${a[0]} ${a[2].length ? F(a[2]) : N(a[2])}`,
    },
    text: {
      n: 'Текст',
      i: 'text',
      a: 'T DT TEXT ТЕКСТ ТЕ',
      s: seq(num('Высота букв', 'h'), p('Где поставить'), { k: 't', t: 'Набери текст' }),
      cmd: (a) => (a[2] ? `TEXT ${F(a[1])} ${Q(a[2])} h=${a[0]}` : null),
    },
    hatch: {
      n: 'Штриховка',
      i: 'hatch',
      a: 'H HATCH ШТ ШТРИХ ШТРИХОВКА',
      s: seq(p('Точка внутри контура', { nosnap: 1 })),
      cmd: (a) => `HATCH AT ${F(a[0])} pat=${mem.pat} sp=${mem.sp}`,
      nopv: 1,
      opts: () => [
        sl('pat', { ANSI31: 'Металл', ANSI37: 'Неметалл', LINE: 'Горизонтальная', SOLID: 'Заливка' }),
        sl('sp', { 1.5: 'шаг 1,5', 2: 'шаг 2', 3: 'шаг 3', 5: 'шаг 5' }),
      ],
    },
    leader: {
      n: 'Выноска',
      i: 'lead',
      a: 'LE LEADER ВЫН ВЫНОСКА',
      s: seq(p('Куда указывает стрелка'), p('Где будет полка'), { k: 't', t: 'Текст выноски' }),
      cmd: (a) => `LEADER ${F(a[0])} ${F(a[1])} ${Q(a[2] || ' ')}`,
    },
    g2: 'Размеры',
    dim: {
      n: 'Линейный',
      i: 'dim',
      a: 'DLI DIM РЗ РАЗМЕР',
      s: seq(p('Первая точка'), p('Вторая точка'), p('Где провести размерную линию')),
      cmd: (a) => (a.length > 2 ? `DIM ${a.map(F).join(' ')}` : null),
    },
    dimali: {
      n: 'Наклонный',
      i: 'dal',
      a: 'DAL DIMALI РЗП',
      s: seq(p('Первая точка'), p('Вторая точка'), p('Где провести размерную линию')),
      cmd: (a) => (a.length > 2 ? `DIMALI ${a.map(F).join(' ')}` : null),
    },
    dimrad: {
      n: 'Радиус',
      i: 'rad',
      a: 'DRA DIMRAD РЗР РАДИУС',
      s: seq(E('Круг или дуга'), p('Где поставить')),
      cmd: (a) => a[1] && `DIMRAD AT ${F(a[0].p)} ${F(a[1])}`,
    },
    dimdia: {
      n: 'Диаметр',
      i: 'dia',
      a: 'DDI DIMDIA РЗД ДИАМЕТР',
      s: seq(E('Круг или дуга'), p('Где поставить')),
      cmd: (a) => a[1] && `DIMDIA AT ${F(a[0].p)} ${F(a[1])}`,
    },
    dimang: {
      n: 'Угол',
      i: 'ang',
      a: 'DAN DIMANG РЗУ УГОЛ',
      s: seq(p('Вершина угла'), p('Точка на первой стороне'), p('Точка на второй стороне'), p('Где поставить')),
      cmd: (a) => (a.length > 3 ? `DIMANG ${a.map(F).join(' ')}` : null),
    },
    g5: 'Здание',
    wall: {
      n: 'Стена',
      i: 'wall',
      a: 'WALL СТЕНА',
      s: (a) =>
        a.length
          ? p(a.length > 1 ? 'Следующая точка' : 'Первая точка по оси стены', {
              fin: a.length > 2,
              close: a.length > 3,
            })
          : num('Толщина на листе (1:100: 200 мм это 2)', 'wt', { d: 2 }),
      many: (a) => a.length > 2 && `WALL ${a.slice(1).map(F).join(' ')} t=${a[0]}`,
      close: (a) => `WALL ${a.slice(1).map(F).join(' ')} C t=${a[0]}`,
    },
    door: {
      n: 'Дверь',
      i: 'door',
      a: 'DOOR ДВЕРЬ',
      s: seq(num('Ширина на листе (1:100: 900 мм это 9)', 'dw', { d: 9 }), p('Ткни в стену, где будет середина двери')),
      rep: 1,
      cmd: (a) =>
        a[1] &&
        `DOOR ${F(a[1])} w=${a[0]}${mem.dt ? ' two=1' : ''}${mem.dm ? ' mirror=1' : ''}${mem.df ? ' flip=1' : ''}`,
      opts: () =>
        [
          ['dt', 'Двойная'],
          ['dm', 'Петли'],
          ['df', 'Сторона'],
        ].map(([k, t]) => {
          const b = mini(t, () => {
            mem[k] = !mem[k];
            b.setAttribute('aria-pressed', String(!!mem[k]));
            b.classList.toggle('go', !!mem[k]);
            pv();
            paint();
          });
          b.classList.toggle('go', !!mem[k]);
          return b;
        }),
    },
    window: {
      n: 'Окно',
      i: 'wnd',
      a: 'WINDOW ОКНО',
      s: seq(
        num('Ширина на листе (1:100: 1500 мм это 15)', 'ww', { d: 15 }),
        p('Ткни в стену, где будет середина окна'),
      ),
      rep: 1,
      cmd: (a) => a[1] && `WINDOW ${F(a[1])} w=${a[0]}`,
    },
    gate: {
      n: 'Ворота',
      i: 'gate',
      a: 'GATE ВОРОТА',
      s: seq(
        num('Ширина на листе (1:100: 4000 мм это 40)', 'gw', { d: 40 }),
        p('Ткни в стену, где будет середина ворот'),
      ),
      rep: 1,
      cmd: (a) => a[1] && `GATE ${F(a[1])} w=${a[0]}${mem.df ? ' flip=1' : ''}`,
      opts: () => {
        const b = mini('Сторона', () => {
          mem.df = !mem.df;
          b.classList.toggle('go', !!mem.df);
          pv();
          paint();
        });
        b.classList.toggle('go', !!mem.df);
        return [b];
      },
    },
    g3: 'Правка',
    move: {
      n: 'Перенести',
      i: 'move',
      a: 'M MOVE ПЕ ПЕРЕНЕСТИ',
      s: seq(S, p('Откуда'), p('Куда')),
      cmd: (a) => a[2] && `MOVE ${ids(a[0])} ${F(a[1])} ${F(a[2])}`,
      one: 1,
    },
    copy: {
      n: 'Копировать',
      i: 'copy',
      a: 'CO CP COPY КП КОПИЯ КОПИРОВАТЬ',
      s: (a) => (a.length < 2 ? [S, p('Откуда')][a.length] : p('Куда', { fin: a.length > 2 })),
      rep: 2,
      cmd: (a) => a[2] && `COPY ${ids(a[0])} ${F(a[1])} ${F(a[2])}`,
    },
    rotate: {
      n: 'Повернуть',
      i: 'rot',
      a: 'RO ROTATE ПОВ ПОВЕРНУТЬ',
      s: seq(S, p('Центр поворота'), p('Угол числом или точкой', { num: 1 })),
      cmd: (a) => a[2] !== undefined && `ROTATE ${ids(a[0])} ${F(a[1])} ${a[2].length ? F(a[2]) : N(a[2])}`,
      one: 1,
    },
    scale: {
      n: 'Масштаб',
      i: 'sc',
      a: 'SC SCALE МАСШ МАСШТАБ',
      s: seq(S, p('Неподвижная точка'), num('Во сколько раз', 'k')),
      cmd: (a) => a[2] && `SCALE ${ids(a[0])} ${F(a[1])} ${a[2]}`,
      one: 1,
    },
    mirror: {
      n: 'Зеркало',
      i: 'mir',
      a: 'MI MIRROR ЗЕ ЗЕРКАЛО',
      s: seq(S, p('Первая точка оси'), p('Вторая точка оси')),
      cmd: (a) => a[2] && `MIRROR ${ids(a[0])} ${F(a[1])} ${F(a[2])}`,
      one: 1,
    },
    offset: {
      n: 'Подобие',
      i: 'off',
      a: 'OF OFFSET ПОД ПОДОБИЕ',
      s: seq(num('Расстояние', 'off'), E('Что сместить'), p('В какую сторону', { nosnap: 1 })),
      rep: 1,
      cmd: (a) => a[2] && `OFFSET ${a[0]} #${a[1].id} ${F(a[2])}`,
    },
    union: {
      n: 'Объединить',
      i: 'uni',
      a: 'UNI UNION ОБЪЕД ОБЪЕДИНИТЬ',
      s: seq(S),
      cmd: (a) => `UNION ${ids(a[0])}`,
      one: 1,
    },
    trim: {
      n: 'Обрезать',
      i: 'trim',
      a: 'TR TRIM ОБ ОБРЕЗАТЬ',
      s: seq(p('Ткни в лишний кусок', { nosnap: 1 })),
      cmd: (a) => `TRIM AT ${F(a[0])}`,
    },
    extend: {
      n: 'Удлинить',
      i: 'ext',
      a: 'EX EXTEND УД УДЛИНИТЬ',
      s: seq(p('Ткни рядом с концом, который надо дотянуть', { nosnap: 1 })),
      cmd: (a) => `EXTEND AT ${F(a[0])}`,
    },
    fillet: {
      n: 'Скруглить',
      i: 'fil',
      a: 'F FILLET СК СКРУГЛИТЬ СКРУГЛЕНИЕ',
      s: seq(num('Радиус', 'r'), p('Первая сторона угла', { nosnap: 1 }), p('Вторая сторона угла', { nosnap: 1 })),
      rep: 1,
      cmd: (a) => a[2] && `FILLET ${a[0]} AT ${F(a[1])} ${F(a[2])}`,
    },
    chamfer: {
      n: 'Фаска',
      i: 'cha',
      a: 'CHA CHAMFER ФА ФАСКА',
      s: seq(num('Катет', 'ch'), p('Первая сторона угла', { nosnap: 1 }), p('Вторая сторона угла', { nosnap: 1 })),
      rep: 1,
      cmd: (a) => a[2] && `CHAMFER ${a[0]} AT ${F(a[1])} ${F(a[2])}`,
    },
    array: {
      n: 'Массив',
      i: 'arr',
      a: 'AR ARRAY МАССИВ',
      s: seq(
        S,
        num('Сколько в ряд', 'an', { d: 3 }),
        num('Сколько рядов', 'am', { d: 1 }),
        num('Шаг по горизонтали', 'adx', { d: 20 }),
        num('Шаг по вертикали', 'ady', { d: 20 }),
      ),
      cmd: (a) => a.length > 4 && `ARRAY ${ids(a[0])} ${a.slice(1).join(' ')}`,
      one: 1,
    },
    polar: {
      n: 'По кругу',
      i: 'pol',
      a: 'POLAR КМАССИВ КРУГМАССИВ',
      s: seq(S, num('Сколько всего', 'n'), p('Центр')),
      cmd: (a) => a[2] && `POLAR ${ids(a[0])} ${a[1]} ${F(a[2])}`,
      one: 1,
    },
    stretch: {
      n: 'Растянуть',
      i: 'str',
      a: 'S STRETCH РАСТ РАСТЯНУТЬ',
      s: seq(p('Первый угол рамки'), p('Второй угол рамки', { box: 1 }), p('Откуда'), p('Куда')),
      cmd: (a) => a[3] && `STRETCH ${a.map(F).join(' ')}`,
    },
    break: {
      n: 'Разорвать',
      i: 'brk',
      a: 'BR BREAK РАЗРЫВ РАЗОРВАТЬ',
      s: seq(E('Что разорвать'), p('Первая точка разрыва'), p('Вторая точка разрыва')),
      cmd: (a) => a[2] && `BREAK #${a[0].id} ${F(a[1])} ${F(a[2])}`,
    },
    join: { n: 'Соединить', i: 'join', a: 'J JOIN СОЕД СОЕДИНИТЬ', s: seq(S), cmd: (a) => `JOIN ${ids(a[0])}`, one: 1 },
    explode: {
      n: 'Расчленить',
      i: 'exp',
      a: 'X EXPLODE РАСЧ РАСЧЛЕНИТЬ',
      s: seq(S),
      cmd: (a) => `EXPLODE ${ids(a[0])}`,
      one: 1,
    },
    erase: {
      n: 'Удалить',
      i: 'del',
      a: 'E ERASE СТЕРЕТЬ УДАЛИТЬ',
      s: seq(S),
      cmd: (a) => `ERASE ${ids(a[0])}`,
      one: 1,
    },
    g4: 'Измерить',
    dist: {
      n: 'Расстояние',
      i: 'rul',
      a: 'DI DIST РАССТОЯНИЕ ДИ',
      s: seq(p('Первая точка'), p('Вторая точка')),
      cmd: (a) => `DIST ${F(a[0])} ${F(a[1])}`,
      say: 1,
    },
    area: {
      n: 'Площадь',
      i: 'area',
      a: 'AA AREA ПЛОЩАДЬ',
      s: seq(p('Точка внутри контура', { nosnap: 1 })),
      cmd: (a) => `AREA AT ${F(a[0])}`,
      nopv: 1,
      say: 1,
    },
  };
  T.insert = {
    n: 'Блок',
    i: 'ins',
    hide: 1,
    s: seq(p('Куда поставить блок')),
    cmd: (a) =>
      `INSERT ${T.insert.b} ${F(a[0])}${T.insert.r ? ` rot=${T.insert.r}` : ''}${T.insert.m ? ' mirror=1' : ''}${autoNo(T.insert.b)}`,
    opts: () => [
      mini('Повернуть', () => {
        T.insert.r = ((T.insert.r || 0) + 90) % 360;
        paint();
      }),
      mini('Отразить', () => {
        T.insert.m = !T.insert.m;
        paint();
      }),
    ],
  };
  const NUM = /^(QF|QFD|QS|QW|Q|KM|SA|FU|KK|FV|T|TA|TV|M|G|PA|PV|PW|PI|HL|R|C|L|LR|VD|KL)$/;
  function autoNo(b) {
    if (!NUM.test(b)) return '';
    const re = new RegExp('^' + b + '(\\d+)$');
    let m = 0;
    for (const e of doc.ents) {
      const k = e.t === 'insert' && e.at && re.exec(e.at.ОБОЗН || '');
      if (k) m = Math.max(m, +k[1]);
    }
    return ` обозн="${b}${m + 1}"`;
  }
  const sl = (k, o) => {
      const s = el('select', {
        className: 'btn',
        onchange: () => {
          mem[k] = isNaN(+s.value) ? s.value : +s.value;
        },
      });
      for (const [v, t] of Object.entries(o))
        s.append(el('option', { value: v, textContent: t, selected: String(mem[k]) === v }));
      s.setAttribute('aria-label', k === 'pat' ? 'Узор' : 'Шаг');
      return s;
    },
    mini = (t, f) => el('button', { type: 'button', textContent: t, onclick: f });
  const icon = (i) => `<svg class="i"><path d="${I[i]}"/></svg>`,
    ALI = {};
  for (const [k, t] of Object.entries(T)) {
    if (typeof t === 'string') {
      $('tools').append(el('h2', { textContent: t }));
      continue;
    }
    (t.a || '').split(' ').forEach((a) => a && (ALI[a] = k));
    if (t.hide) continue;
    const b = el('button', {
      type: 'button',
      onclick: () => (k === 'sel' ? setTool(null) : setTool(k)),
      innerHTML: icon(t.i),
    });
    b.append(el('span', { textContent: t.n }));
    b.dataset.t = k;
    $('tools').append(b);
  }
  for (const c of AC.LIST)
    $('cmds').append(el('option', { value: c.names.find((n) => /[А-Я]/.test(n) && n.length > 2) || c.names[0] }));

  /* ───────── Выполнение ───────── */
  const log = (t, bad) => {
    const l = $('log');
    l.append(el('div', { textContent: t, className: bad ? 'e' : '' }));
    while (l.children.length > 80) l.firstChild.remove();
    l.scrollTop = 1e6;
  };
  let tt;
  const toast = (t, ms = 2600) => {
    $('toast').textContent = t;
    $('toast').hidden = false;
    clearTimeout(tt);
    tt = setTimeout(() => ($('toast').hidden = true), ms);
  };
  function exec(c, o = {}) {
    const r = doc.run(c);
    if (r.ok) {
      hist.push(c);
      if (!o.quiet) log(c.length > 160 ? c.slice(0, 160) + '…' : c);
      r.log.forEach((x) => log(x));
      if (r.view) fit(r.view);
      changed();
      if (o.say && r.log.length) toast(r.log[r.log.length - 1], 6000);
    } else {
      log(r.error, 1);
      if (!o.quiet) toast(r.error, 4200);
    }
    return r;
  }
  let sv;
  function changed() {
    for (const i of [...sel]) if (!doc.byId(i)) sel.delete(i);
    mark = null;
    $('bUndo').disabled = !doc.undoS.length;
    $('bRedo').disabled = !doc.redoS.length;
    panels();
    draw();
    clearTimeout(sv);
    sv = setTimeout(save, 500);
  }
  const state = () => ({ v: 1, title, cloudId, doc: JSON.parse(JSON.stringify(doc)), hist: hist.slice(-400) }),
    LS = 'autocraft.v1';
  function save() {
    try {
      localStorage.setItem(LS, JSON.stringify(state()));
    } catch {}
  }
  function setTool(k, keep) {
    if (k) lastTool = k;
    tool = k ? T[k] : null;
    args = [];
    last = null;
    prev = null;
    if (tool) tool.key = k;
    document
      .querySelectorAll('#tools button')
      .forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.t === (k || 'sel'))));
    if (!k && !keep && !box) {
      sel.clear();
      panels();
    }
    next();
    if (k && innerWidth <= 860) panel(false);
    draw();
  }
  function step() {
    return tool && tool.s ? tool.s(args) : null;
  }
  function next() {
    // показать подсказку очередного шага
    const s = step();
    if (s && s.k === 's' && sel.size) {
      args.push([...sel]);
      return step() ? next() : run();
    }
    const P = $('pill');
    P.hidden = !tool;
    P.textContent = '';
    if (!tool) {
      $('cmd').placeholder = 'Команда: отрезок, круг, или LINE 0,0 100,0';
      if (sel.size) selPill();
      paint();
      return;
    }
    P.append(
      el('b', { textContent: tool.n }),
      el('span', { textContent: s.t + (s.k === 'n' ? ` (сейчас ${String(def(s)).replace('.', ',')})` : '') }),
    );
    if (tool.opts) P.append(...tool.opts());
    if (s.k === 's' || s.k === 'n' || s.fin)
      P.append(el('button', { className: 'go', textContent: 'Готово', onclick: () => enter() }));
    if (s.close) P.append(mini('Замкнуть', close));
    P.append(mini('Выйти', () => setTool(null)));
    $('cmd').placeholder = s.t;
    if (((s.k === 'n' || s.k === 't') && matchMedia('(pointer:fine)').matches) || s.k === 't') $('cmd').focus();
    paint();
  }
  function selPill() {
    const P = $('pill');
    P.hidden = false;
    P.textContent = '';
    P.append(el('span', { textContent: `Выбрано: ${sel.size}` }));
    for (const k of ['move', 'copy', 'erase']) P.append(mini(T[k].n, () => setTool(k)));
    P.append(
      mini('Снять', () => {
        sel.clear();
        refreshSel();
      }),
    );
  }
  const def = (s) => mem[s.m] ?? s.d ?? 1;
  function refreshSel() {
    $('pill').hidden = true;
    if (sel.size && !tool) selPill();
    panels();
    paint();
  }
  function push(v) {
    const s = step();
    if (!s) return;
    if (s.k === 'n') mem[s.m] = v;
    args.push(v);
    if (s.k === 'p' && v.length) last = v;
    if (s.k === 'e') last = null;
    if (tool.chain) {
      if (args.length > 1 && !exec(tool.cmd(args)).ok) args.pop();
      return next();
    }
    if (tool.many) return next();
    const n = tool.s(args);
    if (n && !(tool.rep === 2 && args.length === 3)) return next();
    run();
  }
  function run() {
    const t = tool;
    if (t.run) return t.run(args);
    const c = t.cmd(args),
      r = c ? exec(c, { say: t.say }) : { ok: false };
    if (t.one) {
      if (r.ok) {
        sel.clear();
        return setTool(null);
      }
      args = args.slice(0, 1);
      last = null;
      return step() ? next() : setTool(null, 1);
    }
    if (t.rep) args = args.slice(0, t.rep);
    else args = [];
    if (t.key === 'text') args = [mem.h];
    last = t.rep === 2 ? args[1] : null;
    next();
  }
  function enter() {
    if (!tool) {
      if (lastTool) setTool(lastTool);
      return;
    }
    const s = step();
    if (!s) return setTool(null);
    if (s.k === 's') {
      if (!sel.size) return toast('Сначала выбери объекты');
      return next();
    }
    if (s.k === 'n') return push(def(s));
    if (tool.many && args.length > 1) {
      exec(tool.many(args));
      args = [];
      last = null;
      return next();
    }
    if ((tool.chain && args.length) || (tool.rep === 2 && args.length > 1)) {
      args = [];
      last = null;
      sel.clear();
      return tool.rep ? setTool(null) : next();
    }
    setTool(null);
  }
  function close() {
    if (!step().close) return;
    exec(tool.close(args));
    args = [];
    last = null;
    next();
  }
  function ptIn(t) {
    // точка, набранная руками
    const ev = (x) => {
      const v = AC.evalExpr(x, doc.scope);
      if (typeof v !== 'number') throw 0;
      return v;
    };
    let r = t[0] === '@',
      b = r ? t.slice(1) : t,
      m;
    try {
      if ((m = /^([^<,]+)<([^<,]+)$/.exec(b))) {
        const a = ev(m[2]) * AC.D2R,
          d = ev(m[1]);
        return add(last || [0, 0], [d * Math.cos(a), d * Math.sin(a)]);
      }
      if ((m = /^([^,;]+)[,;]([^,;]+)$/.exec(b))) {
        const q = [ev(m[1]), ev(m[2])];
        return r ? add(last || [0, 0], q) : q;
      }
    } catch {}
    return null;
  }
  function submit(t) {
    const v = t.trim(),
      s = step();
    if (tool && s) {
      if (s.k === 't') {
        if (v) push(t.replace(/\\n/g, '\n'));
        return;
      }
      if (!v) return enter();
      if (/^(C|С|З|CLOSE|ЗАМКНУТЬ)$/i.test(v) && s.close) return close();
      const nv = +v.replace(',', '.');
      if (s.k === 'n' && isFinite(nv)) return push(nv);
      if (s.k === 'p') {
        const q = ptIn(v);
        if (q) return push(q);
        if (isFinite(nv)) {
          if (s.num) return push(nv);
          if (last) {
            const u = G.unit(sub(cur, last));
            return push(add(last, G.mul(u, nv)));
          }
        }
      }
    }
    if (!v) return enter();
    const w = v.split(/\s+/),
      k = ALI[w[0].toUpperCase()];
    if (w.length === 1 && k) return setTool(k);
    if (tool) setTool(null);
    if (/^(U|UNDO|ОТМЕНА|ОТМЕНИТЬ)$/i.test(v)) return undo();
    if (/^(REDO|ВЕРНУТЬ)$/i.test(v)) return redo();
    if (/^(HELP|СПРАВКА|\?)$/i.test(v)) return help();
    if (/^(CHECK|ПРОВЕРКА|ПРОВЕРИТЬ)$/i.test(v)) return tab('chk');
    if (/^(SHEET|ЛИСТ|РАМКА)$/i.test(v)) return sheet();
    exec(v);
  }
  const undo = () => {
      if (doc.undo()) {
        log('Отменено');
        changed();
        refreshSel();
      }
    },
    redo = () => {
      if (doc.redo()) {
        log('Возвращено');
        changed();
        refreshSel();
      }
    };

  /* ───────── Рисование ───────── */
  const cv = $('cv'),
    ov = $('ov'),
    cx = cv.getContext('2d'),
    ox = ov.getContext('2d');
  let dpr = 1,
    col = {},
    dark = false;
  const X = (x) => (x - view.x) * view.s,
    Y = (y) => H - (y - view.y) * view.s,
    U = (x, y) => [x / view.s + view.x, (H - y) / view.s + view.y];
  function theme() {
    const s = getComputedStyle(document.documentElement),
      pr = el('span');
    document.body.append(pr);
    for (const k of ['desk', 'paper', 'ink', 'acc', 'grid', 'dim', 'bg', 'line', 'bar']) {
      pr.style.color = `var(--${k})`;
      col[k] = getComputedStyle(pr).color;
    }
    pr.remove();
    const m = /(\d+)[, ]+(\d+)[, ]+(\d+)/.exec(col.paper);
    dark = m && +m[1] + +m[2] + +m[3] < 380;
    draw();
  }
  const DK = {
      1: '#ff7b72',
      2: '#e8d36a',
      3: '#66d49a',
      4: '#62d3dc',
      5: '#8fb4ff',
      6: '#e79bf0',
      7: '#e9f1ef',
      8: '#92a3a0',
      9: '#b9c6c4',
    },
    ink = (c) =>
      dark
        ? DK[c] || ((a) => `rgb(${a.map((v) => Math.round(90 + v * 0.64))})`)(AC.aci(c))
        : `rgb(${AC.paperColor(c)})`;
  let rq = 0,
    pq = 0;
  const draw = () => {
      if (!rq)
        rq = requestAnimationFrame(() => {
          rq = 0;
          drawNow();
          paintNow();
        });
    },
    paint = () => {
      if (!pq)
        pq = requestAnimationFrame(() => {
          pq = 0;
          paintNow();
        });
    };
  function size() {
    const r = $('stage').getBoundingClientRect();
    if (!r.width) return;
    const c = U(W / 2, H / 2);
    dpr = Math.min(3, devicePixelRatio || 1);
    const first = W === 1;
    W = r.width;
    H = r.height;
    for (const c of [cv, ov]) {
      c.width = Math.round(W * dpr);
      c.height = Math.round(H * dpr);
    }
    if (first) fit();
    else {
      view.x = c[0] - W / 2 / view.s;
      view.y = c[1] - H / 2 / view.s;
      draw();
    }
  }
  function fit(b) {
    b = b || doc.extents();
    const w = b[2] - b[0] || 100,
      h = b[3] - b[1] || 100,
      m = W < 600 ? 10 : 22,
      bt = 52;
    view.s = Math.max(0.02, Math.min((W - 2 * m) / w, (H - m - bt) / h, 200));
    view.x = (b[0] + b[2]) / 2 - W / 2 / view.s;
    view.y = (b[1] + b[3]) / 2 - (bt + (H - m - bt) / 2) / view.s;
    draw();
  }
  const P2 = new Map(),
    gp = (ch) => {
      if (!P2.has(ch)) P2.set(ch, new Path2D(AC.glyph(ch)[1]));
      return P2.get(ch);
    };
  function prim(c, q, color, lwf, o = {}) {
    c.strokeStyle = c.fillStyle = color;
    if (q.k === 's') {
      const st = doc.style(q);
      c.beginPath();
      q.pts.forEach((p, i) => (i ? c.lineTo(X(p[0]), Y(p[1])) : c.moveTo(X(p[0]), Y(p[1]))));
      if (q.closed) c.closePath();
      c.lineWidth =
        (opt.lw ? Math.max(0.9, st.lw * view.s) : q.lw && q.lw > 1 ? Math.max(2, q.lw * view.s) : 1) + (lwf || 0);
      const lt = AC.LT[st.lt] || [];
      if (o.dash) c.setLineDash(o.dash);
      else c.setLineDash(lt.length ? lt.map((v) => Math.max(1, Math.abs(v) * view.s)) : []);
      c.stroke();
    } else if (q.k === 'f') {
      c.beginPath();
      for (const l of q.loops) {
        l.forEach((p, i) => (i ? c.lineTo(X(p[0]), Y(p[1])) : c.moveTo(X(p[0]), Y(p[1]))));
        c.closePath();
      }
      c.fill('evenodd');
    } else {
      const k = (q.h / AC.FONT.cap) * view.s,
        r = q.rot * AC.D2R,
        cs = Math.cos(r),
        sn = Math.sin(r);
      if (q.h * view.s < 3.2) {
        c.globalAlpha *= 0.45;
        const b = AC.lineBox(q);
        c.beginPath();
        b.forEach((p, i) => (i ? c.lineTo(X(p[0]), Y(p[1])) : c.moveTo(X(p[0]), Y(p[1]))));
        c.fill();
        c.globalAlpha /= 0.45;
        return;
      }
      let x = 0;
      for (const ch of q.s) {
        const g = AC.glyph(ch);
        if (g[1]) {
          c.setTransform(
            dpr * cs * k * q.wf,
            -dpr * sn * k * q.wf,
            -dpr * sn * k,
            -dpr * cs * k,
            dpr * (X(q.p[0]) + cs * x),
            dpr * (Y(q.p[1]) - sn * x),
          );
          c.fill(gp(ch));
        }
        x += g[0] * k * q.wf;
      }
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
  }
  function drawNow() {
    const c = cx,
      sh = doc.s.sheet;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.fillStyle = sh ? col.desk : col.paper;
    c.fillRect(0, 0, W, H);
    c.lineCap = c.lineJoin = 'round';
    if (sh) {
      c.save();
      c.shadowColor = '#0004';
      c.shadowBlur = 14;
      c.shadowOffsetY = 3;
      c.fillStyle = col.paper;
      c.fillRect(X(0), Y(sh.H), sh.W * view.s, sh.H * view.s);
      c.restore();
    }
    if (opt.grid) {
      let g = 1;
      while (g * view.s < 7) g *= g === 2 ? 2.5 : 2;
      const A = U(0, H),
        B = U(W, 0);
      c.save();
      if (sh) {
        c.beginPath();
        c.rect(X(0), Y(sh.H), sh.W * view.s, sh.H * view.s);
        c.clip();
      }
      c.setLineDash([]);
      c.strokeStyle = col.grid;
      for (const [st, al, w] of [
        [g, 0.3, 0.5],
        [g * 5, 0.5, 0.7],
        [g * 10, 0.8, 0.9],
      ]) {
        c.globalAlpha = al * (dark ? 0.8 : 0.62);
        c.lineWidth = w;
        c.beginPath();
        for (let x = Math.ceil(A[0] / st) * st; x < B[0]; x += st) {
          c.moveTo(X(x), 0);
          c.lineTo(X(x), H);
        }
        for (let y = Math.ceil(A[1] / st) * st; y < B[1]; y += st) {
          c.moveTo(0, Y(y));
          c.lineTo(W, Y(y));
        }
        c.stroke();
      }
      c.restore();
    }
    const vb = [...U(0, H), ...U(W, 0)],
      vc = new Map(),
      cc = (n) => {
        if (!vc.has(n)) vc.set(n, ink(n));
        return vc.get(n);
      };
    let key = '';
    const flush = () => {
      if (key) c.stroke();
      key = '';
    }; // одинаковые линии подряд рисуем одним махом
    for (const e of doc.ents) {
      if (!doc.style(e).on || !G.boxHit(doc.bbox(e), vb, 2)) continue;
      for (const q of doc.prims(e)) {
        const s = doc.style(q);
        if (!s.on) continue;
        if (q.k !== 's' || s.lt !== 'CONTINUOUS') {
          flush();
          prim(c, q, cc(s.color));
          continue;
        }
        const w = opt.lw ? Math.max(0.9, s.lw * view.s) : q.lw && q.lw > 1 ? Math.max(2, q.lw * view.s) : 1,
          k = s.color + '|' + w;
        if (k !== key) {
          flush();
          key = k;
          c.setLineDash([]);
          c.strokeStyle = cc(s.color);
          c.lineWidth = w;
          c.beginPath();
        }
        q.pts.forEach((p, i) => (i ? c.lineTo(X(p[0]), Y(p[1])) : c.moveTo(X(p[0]), Y(p[1]))));
        if (q.closed) c.closePath();
      }
    }
    flush();
    c.setLineDash([]);
  }
  function paintNow() {
    const c = ox,
      s = step();
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, W, H);
    c.lineCap = c.lineJoin = 'round';
    const show = (e, w, a) => {
      c.globalAlpha = a;
      for (const q of doc.prims(e)) prim(c, q, col.acc, w);
      c.globalAlpha = 1;
    };
    if (mark)
      for (const i of mark.ids) {
        const e = doc.byId(i);
        if (e) show(e, 3, 0.75);
      }
    for (const i of sel) {
      const e = doc.byId(i);
      if (e) show(e, 1.6, 0.9);
    }
    if (hover && !sel.has(hover)) {
      const e = doc.byId(hover);
      if (e) show(e, 1.4, 0.45);
    }
    if (tool && prev && prev.length) {
      c.globalAlpha = 0.95;
      for (const e of prev) for (const q of doc.prims(e)) prim(c, q, col.acc, 0.4);
      c.globalAlpha = 1;
    }
    c.setLineDash([]);
    if (tool && last && s && s.k === 'p') {
      c.strokeStyle = col.acc;
      c.lineWidth = 1;
      c.setLineDash([4, 4]);
      c.beginPath();
      c.moveTo(X(last[0]), Y(last[1]));
      c.lineTo(X(cur[0]), Y(cur[1]));
      c.stroke();
      c.setLineDash([]);
      const d = dist(last, cur);
      if (d > 0)
        tag(
          c,
          `${AC.fnum(+d.toFixed(2))}  ${AC.fnum(+(G.norm(G.ang(sub(cur, last))) / AC.D2R).toFixed(1))}°`,
          X(cur[0]) + 16,
          Y(cur[1]) + 26,
        );
    }
    if (!tool && sel.size && sel.size < 40)
      for (const i of sel) {
        const e = doc.byId(i);
        if (!e || e.sys) continue;
        for (const g of AC.grips(doc, e)) {
          c.fillStyle = col.acc;
          c.strokeStyle = col.bg;
          c.lineWidth = 1.5;
          c.beginPath();
          c.rect(X(g[0]) - 4.5, Y(g[1]) - 4.5, 9, 9);
          c.fill();
          c.stroke();
        }
      }
    const bx = box || (s && s.box && args.length ? { a: args[args.length - 1], b: cur } : null);
    if (bx) {
      const cr = bx.b[0] < bx.a[0];
      c.setLineDash(cr ? [6, 4] : []);
      c.strokeStyle = col.acc;
      c.fillStyle = col.acc;
      c.lineWidth = 1.2;
      const r = [
        X(Math.min(bx.a[0], bx.b[0])),
        Y(Math.max(bx.a[1], bx.b[1])),
        Math.abs(bx.a[0] - bx.b[0]) * view.s,
        Math.abs(bx.a[1] - bx.b[1]) * view.s,
      ];
      c.globalAlpha = 0.1;
      c.fillRect(...r);
      c.globalAlpha = 1;
      c.strokeRect(...r);
      c.setLineDash([]);
    }
    if (snap && s && s.k === 'p') {
      const x = X(snap.p[0]),
        y = Y(snap.p[1]),
        r = 7;
      c.strokeStyle = col.acc;
      c.lineWidth = 2.4;
      c.beginPath();
      ({
        end: () => c.rect(x - r, y - r, 2 * r, 2 * r),
        mid: () => {
          c.moveTo(x, y - r);
          c.lineTo(x + r, y + r);
          c.lineTo(x - r, y + r);
          c.closePath();
        },
        cen: () => c.arc(x, y, r, 0, 7),
        quad: () => {
          c.moveTo(x, y - r);
          c.lineTo(x + r, y);
          c.lineTo(x, y + r);
          c.lineTo(x - r, y);
          c.closePath();
        },
        int: () => {
          c.moveTo(x - r, y - r);
          c.lineTo(x + r, y + r);
          c.moveTo(x + r, y - r);
          c.lineTo(x - r, y + r);
        },
        perp: () => {
          c.moveTo(x - r, y - r);
          c.lineTo(x - r, y + r);
          c.lineTo(x + r, y + r);
        },
        pin: () => {
          c.arc(x, y, r, 0, 7);
          c.moveTo(x + 2, y);
          c.arc(x, y, 2, 0, 7);
        },
        near: () => {
          c.moveTo(x - r, y - r);
          c.lineTo(x + r, y - r);
          c.lineTo(x - r, y + r);
          c.lineTo(x + r, y + r);
          c.closePath();
        },
      })[snap.t]();
      c.stroke();
      tag(
        c,
        {
          end: 'конец',
          mid: 'середина',
          cen: 'центр',
          quad: 'квадрант',
          int: 'пересечение',
          perp: 'перпендикуляр',
          pin: 'вывод',
          near: 'ближайшая',
        }[snap.t],
        x + 14,
        y - 14,
      );
    }
    if (inside) {
      const q = s && s.k === 'p' ? cur : raw,
        x = Math.round(X(q[0])) + 0.5,
        y = Math.round(Y(q[1])) + 0.5,
        k = s && s.k === 'p' ? 4e3 : 13;
      c.strokeStyle = col.ink;
      c.globalAlpha = k > 99 ? 0.42 : 0.9;
      c.lineWidth = 1;
      c.beginPath();
      c.moveTo(x - k, y);
      c.lineTo(x + k, y);
      c.moveTo(x, y - k);
      c.lineTo(x, y + k);
      c.stroke();
      c.globalAlpha = 0.95;
      c.strokeRect(x - 4, y - 4, 8, 8);
      c.globalAlpha = 1;
    }
  }
  function tag(c, t, x, y) {
    c.font = '500 13px "Golos Text",sans-serif';
    const w = c.measureText(t).width;
    x = Math.min(x, W - w - 14);
    y = Math.max(16, y);
    c.fillStyle = col.bar;
    c.beginPath();
    c.roundRect ? c.roundRect(x - 6, y - 14, w + 12, 20, 5) : c.rect(x - 6, y - 14, w + 12, 20);
    c.fill();
    c.fillStyle = '#f1f7f5';
    c.fillText(t, x, y);
  }

  /* ───────── Привязки и указатель ───────── */
  let inside = false,
    touch = false;
  function findSnap(q, R) {
    let best = null;
    const rk = { pin: 0, end: 0, int: 0, cen: 0.5, mid: 1, quad: 1.5, perp: 2, near: 9 },
      put = (t, pt) => {
        const d = dist(pt, q);
        if (d > R) return;
        const w = d / R + rk[t];
        if (!best || w < best.w) best = { t, p: pt, w };
      },
      nr = [];
    for (const e of doc.ents) {
      if (!doc.style(e).on || e.t === 'hatch') continue;
      const b = doc.bbox(e);
      const cc = e.t === 'circle' || e.t === 'arc';
      if (!(q[0] >= b[0] - R && q[0] <= b[2] + R && q[1] >= b[1] - R && q[1] <= b[3] + R)) continue;
      if (e.t === 'insert' && !e.sys) {
        doc.pins(e).forEach((z) => put('pin', z));
        put('end', e.p);
      }
      if (e.t === 'text' || e.t === 'point') put('end', e.p);
      const sg = doc.segs(e);
      for (const s of sg) {
        if (s.k === 'l' && e.t !== 'ellipse') {
          put('end', s.a);
          put('end', s.b);
          put('mid', G.mid(s.a, s.b));
        } else if (s.k === 'a') {
          put('cen', s.c);
          if (Math.abs(s.w) < 6.28) {
            put('end', G.sPt(s, 0));
            put('end', G.sPt(s, 1));
          }
          for (let k = 0; k < 4; k++) {
            const z = G.pol(s.c, s.r, (k * Math.PI) / 2),
              t = G.sPar(s, z);
            if (t >= 0 && t <= 1) put('quad', z);
          }
        }
        const n = G.sNear(s, q);
        if (n.d < R && nr.length < 40) {
          nr.push(s);
          if (last) {
            const t = G.sPar(s, last);
            if (t > 0 && t < 1) put('perp', G.sPt(s, t));
          }
          put('near', n.p);
        }
      }
    }
    for (let i = 0; i < nr.length; i++)
      for (let j = i + 1; j < nr.length; j++) for (const x of G.inter(nr[i], nr[j])) put('int', x.p);
    return best;
  }
  function aim(x, y, tl) {
    raw = U(x, y);
    const s = step();
    snap = null;
    let q = raw;
    if (s && s.k === 'p') {
      if (opt.snap && !s.nosnap) snap = findSnap(raw, (tl || 12) / view.s);
      if (snap) q = snap.p;
      else {
        if (opt.ortho && last)
          q = Math.abs(raw[0] - last[0]) > Math.abs(raw[1] - last[1]) ? [raw[0], last[1]] : [last[0], raw[1]];
        if (opt.step && !s.nosnap)
          q = q.map((v, i) => (opt.ortho && last && v === last[i] ? v : Math.round(v / opt.step) * opt.step));
      }
    }
    cur = [N(q[0]), N(q[1])];
    $('xy').textContent = `${AC.fnum(+cur[0].toFixed(2))}; ${AC.fnum(+cur[1].toFixed(2))}`;
    hover = null;
    if (!s || s.k === 's' || s.k === 'e' || s.nosnap) {
      const h = doc.pick(raw, (tl || 7) / view.s, (e) => !e.sys);
      hover = h ? h.e.id : null;
    }
    pv();
    paint();
  }
  function pv() {
    prev = null;
    const s = step();
    if (!tool || !tool.cmd || tool.nopv || !s) return;
    let a = args;
    if (s.k === 'p') a = [...args, cur];
    else if (s.k !== 't') return;
    try {
      const c = tool.many ? tool.many(a) : tool.cmd(a);
      if (c && doc.ents.length < 6000) {
        const r = doc.preview(c);
        prev = r.ok ? r.ents : null;
      }
    } catch {}
  }
  function click(x, y, add_, tl) {
    aim(x, y, tl);
    const s = step();
    if (s && s.k === 'p') return push(cur.slice());
    if (s && s.k === 'e') {
      if (!hover) return toast('Здесь ничего нет');
      return push({ id: hover, p: raw.slice() });
    }
    if (s && (s.k === 'n' || s.k === 't')) return $('cmd').focus();
    if (hover) {
      if (sel.has(hover)) sel.delete(hover);
      else {
        if (!add_ && !s && !touch) sel.clear();
        sel.add(hover);
      }
    } else if (!add_ && !s) sel.clear();
    s ? paint() : refreshSel();
  }
  const pts = new Map();
  let dn = null,
    pin = null;
  const st = $('stage'),
    loc = (e) => {
      const r = cv.getBoundingClientRect();
      return [e.clientX - r.left, e.clientY - r.top];
    };
  ov.addEventListener('pointerdown', (e) => {
    ov.setPointerCapture(e.pointerId);
    const q = loc(e);
    pts.set(e.pointerId, q);
    touch = e.pointerType !== 'mouse';
    inside = true;
    if (document.activeElement === $('cmd') && touch && !(step() && step().k === 't')) $('cmd').blur();
    if (pts.size === 2) {
      const [a, b] = [...pts.values()];
      pin = { d: dist(a, b), m: G.mid(a, b), s: view.s, w: U(...G.mid(a, b)) };
      dn = null;
      box = null;
      return;
    }
    if (e.button === 2) return enter();
    dn = { q, b: e.button, m: false, v: { ...view }, sh: e.shiftKey };
    if (e.button === 1 || (touch && !tool)) dn.pan = true;
    if (e.button === 0 && !tool && sel.size) {
      const R = (touch ? 16 : 8) / view.s,
        w = U(...q);
      for (const i of sel) {
        const en = doc.byId(i);
        if (!en || en.sys) continue;
        const k = AC.grips(doc, en).findIndex((g) => dist(g, w) < R);
        if (k >= 0) {
          dn.grip = { i, k };
          dn.pan = false;
          break;
        }
      }
    }
    e.preventDefault();
  });
  ov.addEventListener('pointermove', (e) => {
    const q = loc(e);
    inside = true;
    if (pts.has(e.pointerId)) pts.set(e.pointerId, q);
    if (pin && pts.size > 1) {
      const [a, b] = [...pts.values()],
        m = G.mid(a, b);
      view.s = Math.max(0.02, Math.min(400, (pin.s * dist(a, b)) / pin.d));
      view.x = pin.w[0] - m[0] / view.s;
      view.y = pin.w[1] - (H - m[1]) / view.s;
      return draw();
    }
    if (pin) return;
    if (dn && dist(q, dn.q) > (touch ? 9 : 4)) dn.m = true;
    if (dn && dn.m) {
      if (dn.grip) {
        const o = tool;
        tool = { s: () => p(''), nopv: 1 };
        aim(q[0], touch ? q[1] - 54 : q[1], touch ? 20 : 12);
        tool = o;
        const r = doc.preview(`GRIP #${dn.grip.i} ${dn.grip.k} ${F(cur)}`);
        if (r.ok) {
          paintNow();
          ox.globalAlpha = 0.9;
          for (const en of r.ents) for (const z of doc.prims(en)) prim(ox, z, col.acc, 0.5);
          ox.globalAlpha = 1;
        }
        cancelAnimationFrame(pq);
        pq = 0;
        return;
      }
      if (dn.pan) {
        st.classList.add('pan');
        view.x = dn.v.x - (q[0] - dn.q[0]) / view.s;
        view.y = dn.v.y + (q[1] - dn.q[1]) / view.s;
        return draw();
      }
      const s = step();
      if (!touch && (!s || s.k === 's')) {
        box = { a: U(...dn.q), b: U(...q) };
        raw = box.b;
        return paint();
      }
    }
    aim(q[0], touch && dn && dn.m ? q[1] - 54 : q[1], touch ? 20 : 12);
  });
  const up = (e) => {
    const q = loc(e);
    pts.delete(e.pointerId);
    st.classList.remove('pan');
    if (pin) {
      if (!pts.size) pin = null;
      dn = null;
      return;
    }
    if (!dn || e.type === 'pointercancel') {
      dn = null;
      box = null;
      return paint();
    }
    const d = dn;
    dn = null;
    if (d.m && d.grip) {
      exec(`GRIP #${d.grip.i} ${d.grip.k} ${F(cur)}`);
      refreshSel();
    } else if (box) {
      const b = [
          Math.min(box.a[0], box.b[0]),
          Math.min(box.a[1], box.b[1]),
          Math.max(box.a[0], box.b[0]),
          Math.max(box.a[1], box.b[1]),
        ],
        f = doc.inBox(b, box.b[0] < box.a[0]).filter((i) => !doc.byId(i).sys);
      box = null;
      if (!d.sh && !step()) sel.clear();
      f.forEach((i) => sel.add(i));
      step() ? paint() : refreshSel();
    } else if (d.b === 0 && !(d.m && d.pan)) click(q[0], touch && d.m ? q[1] - 54 : q[1], d.sh, touch ? 20 : 12);
    if (touch) {
      inside = !!(tool && step() && step().k === 'p');
      paint();
    }
  };
  ov.addEventListener('pointerup', up);
  ov.addEventListener('pointercancel', up);
  ov.addEventListener('pointerleave', () => {
    inside = false;
    paint();
  });
  ov.addEventListener('contextmenu', (e) => e.preventDefault());
  ov.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      const q = loc(e),
        w = U(...q),
        k = Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0016));
      view.s = Math.max(0.02, Math.min(400, view.s * k));
      view.x = w[0] - q[0] / view.s;
      view.y = w[1] - (H - q[1]) / view.s;
      draw();
      aim(...q);
    },
    { passive: false },
  );
  ov.addEventListener('dblclick', (e) => {
    if (e.button === 1) fit();
  });
  addEventListener('keydown', (e) => {
    const inp = /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName),
      mine = document.activeElement === $('cmd'),
      empty = !$('cmd').value;
    if (document.querySelector('dialog[open]')) return;
    const c = e.ctrlKey || e.metaKey,
      k = e.key.toLowerCase(),
      cd = e.code;
    if (e.key === 'Escape') {
      $('mFile').hidden = true;
      if (box) box = null;
      if ($('cmd').value) $('cmd').value = '';
      setTool(null);
      if (inp) document.activeElement.blur();
      return;
    }
    if (inp && !(mine && empty)) return;
    if (c && cd === 'KeyZ') {
      e.preventDefault();
      return e.shiftKey ? redo() : undo();
    }
    if (c && cd === 'KeyY') {
      e.preventDefault();
      return redo();
    }
    if (c && cd === 'KeyA') {
      e.preventDefault();
      doc.ents.forEach((x) => {
        if (!x.sys) sel.add(x.id);
      });
      return refreshSel();
    }
    if (c && cd === 'KeyS') {
      e.preventDefault();
      return fileMenu();
    }
    if (c || e.altKey) return;
    if (e.key === 'Delete' && sel.size) return (exec(`ERASE ${ids([...sel])}`), refreshSel());
    if (e.key === 'F3') {
      e.preventDefault();
      return $('tSnap').click();
    }
    if (e.key === 'F7') {
      e.preventDefault();
      return $('tGrid').click();
    }
    if (e.key === 'F8') {
      e.preventDefault();
      return $('tOrtho').click();
    }
    if ((e.key === ' ' && !(step() && step().k === 't')) || (e.key === 'Enter' && !inp)) {
      e.preventDefault();
      return enter();
    }
    if (e.key.length === 1 && !inp) $('cmd').focus();
  });
  $('cform').addEventListener('submit', (e) => {
    e.preventDefault();
    const v = $('cmd').value;
    $('cmd').value = '';
    submit(v);
  });
  for (const [b, k] of [
    ['tGrid', 'grid'],
    ['tSnap', 'snap'],
    ['tOrtho', 'ortho'],
    ['tLw', 'lw'],
  ])
    $(b).onclick = () => {
      opt[k] = !opt[k];
      $(b).setAttribute('aria-pressed', String(opt[k]));
      draw();
    };
  $('step').onchange = () => (opt.step = +$('step').value);

  /* ───────── Панели ───────── */
  const TABS = { ai: 'Нейронка', prop: 'Свойства', lay: 'Слои', blk: 'Блоки', chk: 'Проверка', code: 'Скрипт' };
  let tb = 'ai';
  for (const [k, n] of Object.entries(TABS))
    $('tabs').append(
      el('button', { type: 'button', role: 'tab', textContent: n, id: 't-' + k, onclick: () => tab(k) }),
    );
  function tab(k) {
    tb = k;
    for (const q in TABS) {
      $('p-' + q).hidden = q !== k;
      $('t-' + q).setAttribute('aria-selected', String(q === k));
    }
    $('t-' + k).scrollIntoView({ block: 'nearest', inline: 'nearest' });
    panel(true);
    panels();
  }
  function panel(on) {
    $('main').classList.toggle('nop', !on);
    size();
  }
  const fld = (n, c) => {
      const l = el('label', { className: 'f' });
      l.append(el('span', { textContent: n }), c);
      return l;
    },
    inp = (v, f, x = {}) => el('input', { value: v ?? '', ...x, onchange: (e) => f(e.target.value) }),
    pick = (o, v, f) => {
      const s = el('select', { onchange: (e) => f(e.target.value) });
      for (const [a, t] of o) s.append(el('option', { value: a, textContent: t, selected: String(a) === String(v) }));
      return s;
    };
  const COL = [
      [7, 'чёрный / белый'],
      [1, 'красный'],
      [2, 'жёлтый'],
      [3, 'зелёный'],
      [4, 'голубой'],
      [5, 'синий'],
      [6, 'фиолетовый'],
      [8, 'серый'],
    ],
    LTS = [
      ['CONTINUOUS', 'сплошная'],
      ['DASHED', 'штриховая'],
      ['CENTER', 'осевая'],
      ['PHANTOM', 'с двумя точками'],
      ['DOT', 'точечная'],
    ],
    LWT = [0.18, 0.25, 0.35, 0.4, 0.5, 0.6, 0.7, 1, 1.2, 1.4, 2].map((v) => [v, AC.fnum(v) + ' мм']);
  function panels() {
    if ($('main').classList.contains('nop')) return;
    (({ prop: pProp, lay: pLay, blk: pBlk, chk: pChk })[tb] || (() => {}))();
  }
  function pProp() {
    const P = $('p-prop'),
      es = [...sel].map((i) => doc.byId(i)).filter(Boolean);
    if (P.contains(document.activeElement) && document.activeElement.matches('input')) document.activeElement.blur();
    P.textContent = '';
    const set = (s) => exec(`PROP ${ids([...sel])} ${s}`);
    if (!es.length) {
      P.append(
        el('p', { textContent: 'Выбери объект на чертеже, здесь появятся его свойства.' }),
        el('h3', { textContent: 'Новые объекты' }),
        fld(
          'Слой',
          pick(
            Object.keys(doc.s.layers).map((n) => [n, n]),
            doc.s.cur,
            (v) => exec(`LAYER ${Q(v)}`),
          ),
        ),
        fld(
          'Высота текста',
          pick(
            [2.5, 3.5, 5, 7, 10].map((v) => [v, AC.fnum(v)]),
            doc.s.set.h,
            (v) => {
              mem.h = +v;
              exec(`SET h=${v}`);
            },
          ),
        ),
        fld(
          'Цифры размеров',
          pick(
            [2.5, 3.5, 5, 7].map((v) => [v, AC.fnum(v)]),
            doc.s.set.dh,
            (v) => exec(`SET dh=${v}`),
          ),
        ),
        fld(
          'Концы размеров',
          pick(
            [
              [0, 'стрелки'],
              [1, 'засечки (здания)'],
            ],
            doc.s.set.tick || 0,
            (v) => exec(`SET tick=${v}`),
          ),
        ),
        fld(
          'Масштаб вида',
          pick(
            [
              [0.2, '5:1'],
              [0.5, '2:1'],
              [1, '1:1'],
              [2, '1:2'],
              [2.5, '1:2,5'],
              [5, '1:5'],
              [10, '1:10'],
              [20, '1:20'],
              [50, '1:50'],
              [100, '1:100'],
            ],
            doc.s.set.lf,
            (v) => exec(`SET lf=${v}`),
          ),
        ),
        el('p', { textContent: 'Масштаб вида умножает числа в новых размерах. Сам вид черти уменьшенным.' }),
      );
      return;
    }
    const e = es[0],
      same = (k) => es.every((x) => x[k] === e[k]);
    P.append(
      el('h3', {
        textContent:
          es.length === 1 ? `${AC.TN[e.t][0].toUpperCase() + AC.TN[e.t].slice(1)} № ${e.id}` : `Объектов: ${es.length}`,
      }),
    );
    if (es.length === 1) P.append(el('p', { textContent: AC.descr(doc, e).replace(/^#\d+ \S+ \[.*?\] /, '') }));
    P.append(
      fld(
        'Слой',
        pick(
          [...(same('layer') ? [] : [['', 'разные']]), ...Object.keys(doc.s.layers).map((n) => [n, n])],
          same('layer') ? e.layer : '',
          (v) => v && set(`layer=${Q(v)}`),
        ),
      ),
      fld(
        'Цвет',
        pick([['', 'по слою'], ...COL], same('col') ? (e.col ?? '') : '', (v) => v && set(`color=${v}`)),
      ),
      fld(
        'Толщина',
        pick([['', 'по слою'], ...LWT], same('lw') ? (e.lw ?? '') : '', (v) => v && set(`lw=${v}`)),
      ),
      fld(
        'Тип линии',
        pick([['', 'по слою'], ...LTS], same('lt') ? (e.lt ?? '') : '', (v) => v && set(`lt=${v}`)),
      ),
    );
    if (es.length === 1) {
      if (e.t === 'text' || e.t === 'leader') {
        const t = el('textarea', { value: e.s, rows: 3, onchange: () => t.value.trim() && set(`text=${Q(t.value)}`) });
        P.append(fld('Текст', t));
      }
      if (e.t === 'dim')
        P.append(
          fld(
            'Надпись',
            inp(e.txt || '<>', (v) => set(`text=${Q(v || '<>')}`)),
          ),
          el('p', { textContent: 'Знак <> это настоящее число размера. Например: Ø<>H7' }),
        );
      if (e.h)
        P.append(
          fld(
            'Высота',
            pick(
              [2.5, 3.5, 5, 7, 10].map((v) => [v, AC.fnum(v)]),
              e.h,
              (v) => set(`h=${v}`),
            ),
          ),
        );
      if (e.r && e.t !== 'dim')
        P.append(
          fld(
            'Радиус',
            inp(AC.fnum(e.r), (v) => +v.replace(',', '.') > 0 && set(`r=${+v.replace(',', '.')}`), {
              inputMode: 'decimal',
            }),
          ),
        );
      if (e.t === 'insert' && !e.sys) {
        P.append(
          fld(
            'Поворот',
            inp(AC.fnum(e.rot || 0), (v) => isFinite(+v.replace(',', '.')) && set(`rot=${+v.replace(',', '.')}`)),
          ),
        );
        for (const a of (doc.s.blocks[e.b] || {}).atts || [])
          P.append(
            fld(
              { ОБОЗН: 'Обозначение', ТИП: 'Тип', ПАРАМ: 'Параметры' }[a.tag] || a.tag,
              inp((e.at || {})[a.tag] || '', (v) => set(`${a.tag.toLowerCase()}=${Q(v)}`)),
            ),
          );
      }
      if (e.sys) P.append(el('button', { className: 'btn go', textContent: 'Изменить штамп', onclick: sheet }));
    }
    const r = el('div', { className: 'row' });
    for (const k of ['move', 'copy', 'rotate', 'mirror', 'erase'])
      r.append(el('button', { className: 'btn', textContent: T[k].n, onclick: () => setTool(k) }));
    P.append(r);
  }
  function pLay() {
    const P = $('p-lay');
    P.textContent = '';
    for (const [n, l] of Object.entries(doc.s.layers)) {
      const c = el('i');
      c.style.background = ink(l.color);
      const r = el(
        'div',
        { className: 'lay' + (n === doc.s.cur ? ' cur' : '') },
        c,
        el('button', { textContent: n, title: 'Сделать текущим', onclick: () => exec(`LAYER ${Q(n)}`) }),
        el('button', {
          className: 'ic' + (l.on ? '' : ' off'),
          innerHTML:
            '<svg class="i"><path d="M2 12s4-6 10-6 10 6 10 6-4 6-10 6S2 12 2 12M12 9.500a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5"/></svg>',
          onclick: () => exec(`LAYER ${Q(n)} on=${l.on ? 0 : 1}`),
        }),
        el('button', {
          className: 'ic' + (l.lock ? '' : ' off'),
          innerHTML: '<svg class="i"><path d="M6 11h12v9H6zM8 11V8a4 4 0 0 1 8 0v3"/></svg>',
          onclick: () => exec(`LAYER ${Q(n)} lock=${l.lock ? 0 : 1}`),
        }),
      );
      r.children[2].setAttribute('aria-label', 'Видимость слоя ' + n);
      r.children[3].setAttribute('aria-label', 'Блокировка слоя ' + n);
      P.append(r);
    }
    const n = el('input', { className: 'inp', placeholder: 'Имя нового слоя', id: 'newLayer' });
    P.append(
      el(
        'div',
        { className: 'row' },
        n,
        el('button', {
          className: 'btn',
          textContent: 'Добавить слой',
          onclick: () => n.value.trim() && exec(`LAYER ${Q(n.value.trim())}`),
        }),
      ),
    );
    const L = doc.s.layers[doc.s.cur];
    P.append(
      el('h3', { textContent: 'Слой «' + doc.s.cur + '»' }),
      fld(
        'Цвет',
        pick(COL, L.color, (v) => exec(`LAYER ${Q(doc.s.cur)} color=${v}`)),
      ),
      fld(
        'Толщина',
        pick(LWT, L.lw, (v) => exec(`LAYER ${Q(doc.s.cur)} lw=${v}`)),
      ),
      fld(
        'Тип линии',
        pick(LTS, L.lt, (v) => exec(`LAYER ${Q(doc.s.cur)} lt=${v}`)),
      ),
    );
  }
  const thumb = (n) => {
    const d = new AC.Doc();
    d.run(`INSERT ${n} 0,0`);
    const e = d.ents[0],
      b = d.bbox(e),
      m = Math.max(b[2] - b[0], (b[3] - b[1]) * 1.1, 8),
      cxx = (b[0] + b[2]) / 2,
      cy = (b[1] + b[3]) / 2,
      z = (v) => v.toFixed(2);
    return `<svg viewBox="${z(cxx - m * 0.6)} ${z(-cy - m * 0.55)} ${z(m * 1.2)} ${z(m * 1.1)}" fill="none" stroke="currentColor" stroke-width="${z(m / 38)}" stroke-linejoin="round">${d
      .prims(e)
      .map((q) =>
        q.k === 's'
          ? `<path d="M${q.pts.map((p) => z(p[0]) + ' ' + z(-p[1])).join('L')}${q.closed ? 'Z' : ''}"/>`
          : q.k === 'f'
            ? `<path fill="currentColor" stroke="none" d="${q.loops.map((l) => 'M' + l.map((p) => z(p[0]) + ' ' + z(-p[1])).join('L') + 'Z').join('')}"/>`
            : '',
      )
      .join('')}</svg>`;
  };
  let blkHtml = null;
  function pBlk() {
    const P = $('p-blk');
    if (!blkHtml) {
      blkHtml = {};
      for (const n in AC.LIB) blkHtml[n] = thumb(n);
    }
    P.textContent = '';
    const own = Object.keys(doc.s.blocks).filter((n) => !AC.LIB[n] && !doc.s.blocks[n].sys && n[0] !== '*'),
      gr = {};
    for (const b of Object.values(AC.LIB)) (gr[b.group] = gr[b.group] || []).push(b.name);
    if (own.length) gr['Свои блоки'] = own;
    if (sel.size)
      P.append(
        el('button', {
          className: 'btn',
          textContent: 'Сделать блок из выбранного',
          onclick: () => {
            const b = doc.bbox(doc.byId([...sel][0]));
            let k = 1;
            while (doc.s.blocks['БЛОК' + k]) k++;
            exec(`BLOCK БЛОК${k} ${F([b[0], b[1]])} ${ids([...sel])}`);
            refreshSel();
          },
        }),
      );
    for (const [g, ns] of Object.entries(gr)) {
      P.append(el('h3', { textContent: g }));
      const d = el('div', { className: 'bl' });
      for (const n of ns) {
        const b = el('button', {
          type: 'button',
          innerHTML: blkHtml[n] || icon('rect'),
          title: (AC.LIB[n] || {}).desc || n,
          onclick: () => {
            T.insert.b = n;
            T.insert.r = 0;
            T.insert.m = false;
            if (doc.s.layers['Аппараты'] && AC.LIB[n] && AC.LIB[n].group !== 'План' && doc.s.cur !== 'Аппараты')
              exec('LAYER Аппараты', { quiet: 1 });
            setTool('insert');
            if (innerWidth <= 860) panel(false);
          },
        });
        b.append(
          el('span', {
            textContent:
              {
                NODE: 'Узел',
                CABLE: 'Кабель',
                INPUT: 'Ввод',
                GND: 'Земля',
                SOCKET: 'Розетка',
                SWITCH: 'Выключатель',
                LAMP: 'Светильник',
                PANEL: 'Щит',
                COLUMN: 'Ось',
              }[n] || n,
          }),
        );
        d.append(b);
      }
      P.append(d);
    }
  }
  function pChk() {
    const P = $('p-chk'),
      r = doc.check();
    P.textContent = '';
    const e = r.filter((x) => x.lv === 'err').length,
      w = r.filter((x) => x.lv === 'warn').length;
    P.append(
      el('h3', { textContent: r.length ? `Ошибок ${e}, предупреждений ${w}` : 'Замечаний нет' }),
      el('p', {
        textContent: r.length
          ? 'Нажми на замечание, покажу место.'
          : 'Дублей, обрывов проводов, наложенного текста и вылезших за рамку линий не нашёл. Правильность самих расчётов и решений проверяешь ты.',
      }),
    );
    for (const x of r.slice(0, 150)) {
      const b = el('button', {
        className: 'iss ' + x.lv,
        type: 'button',
        onclick: () => {
          const es = x.ids.map((i) => doc.byId(i)).filter(Boolean);
          if (!es.length) return;
          let q = es.map((z) => doc.bbox(z)).reduce(G.boxU);
          if (x.at) q = [x.at[0] - 25, x.at[1] - 20, x.at[0] + 25, x.at[1] + 20];
          else q = [q[0] - 15, q[1] - 15, q[2] + 15, q[3] + 15];
          fit(q);
          mark = x;
          paint();
          if (innerWidth <= 860) panel(false);
        },
      });
      b.append(el('b', { textContent: { err: 'Ошибка', warn: 'Внимание', info: 'Заметка' }[x.lv] }), x.msg);
      P.append(b);
    }
    if (r.length && sample)
      P.append(
        el('button', {
          className: 'btn go',
          textContent: 'Пусть нейронка исправит',
          onclick: () => {
            tab('ai');
            ask(
              'Исправь замечания проверки, не меняя остального:\n' +
                r
                  .slice(0, 40)
                  .map((x) => x.msg)
                  .join('\n'),
              'Исправь замечания проверки',
            );
          },
        }),
      );
  }
  $('runCode').onclick = () => {
    const r = exec(AC.bare($('code').value), { quiet: 1 });
    $('codeOut').textContent = r.ok
      ? `Готово: добавлено ${r.added.length}, изменено ${r.changed.length}, удалено ${r.removed.length}\n${r.log.join('\n')}`
      : `Строка ${r.line}: ${r.error}\nЧертёж не изменился.`;
    if (r.ok) fit();
  };
  const clip = async (t, ok) => {
    try {
      await navigator.clipboard.writeText(t);
      toast(ok);
    } catch {
      $('help').textContent = t;
      $('dHelp').showModal();
      toast('Скопируй текст вручную');
    }
  };
  $('copyLog').onclick = () => clip(hist.join('\n'), 'История скопирована');
  $('copyHelp').onclick = () =>
    clip(
      `Ты чертишь в программе AutoCraft. Ответь только командами этого языка, без пояснений.\n\n${AC.help()}\n\nЗадание: `,
      'Инструкция скопирована. Вставь её в нейронку, допиши задание, ответ вставь на вкладке «Скрипт»',
    );
  const help = () => {
    $('help').textContent = AC.help();
    $('dHelp').showModal();
  };
  $('showHelp').onclick = help;

  /* ───────── Расчёт щита ───────── */
  const PTYPES = [
      ['свет', 'Свет'],
      ['розетки', 'Розетки'],
      ['нагрев', 'Плита, бойлер'],
      ['кондиционер', 'Кондиционер'],
      ['двигатель', 'Двигатель, насос'],
      ['прочее', 'Прочее'],
    ],
    PTOP = [
      ['name', 'Имя щита', 'ЩР-1', 1],
      ['ph', 'Фаз', 3, 0, [[3, '3 фазы, 380 В'], [1, '1 фаза, 220 В']]],
      ['len', 'Кабель до щита, м', 18],
      ['lay', 'Где проложен', 'air', 1, [['air', 'по зданию'], ['earth', 'в земле']]],
      ['ks', 'Коэф. спроса Kс', 0.6],
      ['lim', 'Разрешено, кВт', ''],
      ['ik1', 'Iк1 в начале кабеля, А', ''],
      ['ik3', 'Наиб. ток КЗ, кА', ''],
      ['from', 'Откуда питание', 'ввод', 1],
    ],
    PLS = 'autocraft.panel';
  const pDef = () => ({
    ...Object.fromEntries(PTOP.map((f) => [f[0], f[2]])),
    loads: [
      { name: 'Освещение', type: 'свет', p: 0.6, len: 25, ph: 1 },
      { name: 'Розетки', type: 'розетки', p: 2.2, len: 20, ph: 1 },
      { name: 'Электроплита', type: 'нагрев', p: 7, len: 12, ph: 3 },
    ],
  });
  let pn = null,
    pR = null;
  const pInput = () => {
    const o = {},
      num = (v) => (v === '' || v === undefined || v === null ? undefined : String(v).replace(',', '.'));
    for (const [k, , , str] of PTOP) o[k] = str ? pn[k] : num(pn[k]);
    o.loads = pn.loads.map((l, i) => ({ ...l, name: l.name || 'Линия ' + (i + 1), p: num(l.p), len: num(l.len), ph: num(l.ph) }));
    return o;
  };
  function pCalc() {
    try {
      localStorage.setItem(PLS, JSON.stringify(pn));
    } catch {}
    const S = $('pSum'),
      rows = [...$('pRows').children],
      n = (x, k = 1) => (Math.round(x * 10 ** k) / 10 ** k).toFixed(k).replace('.', ',');
    S.textContent = '';
    rows.forEach((r) => {
      r.classList.remove('bad');
      r.querySelector('output').textContent = '';
    });
    pR = null;
    try {
      pR = AC.elec.calc(pInput());
    } catch (e) {
      S.append(el('div', { className: 'no', textContent: e.message }));
      pn.loads.forEach((l, i) => rows[i] && e.message.startsWith(`«${l.name || 'Линия ' + (i + 1)}»`) && rows[i].classList.add('bad'));
    }
    for (const b of ['pDraw', 'pSpec', 'pCsv']) $(b).disabled = !pR;
    if (pR) $('pPst').href = AC.elec.pst(pR);
    else $('pPst').removeAttribute('href');
    if (!pR) return;
    pR.loads.forEach((x, i) =>
      rows[i].querySelector('output').append(
        el('b', { textContent: `${x.rcd ? 'АВДТ ' : ''}${x.curve}${x.in}, кабель ${x.ph === 3 ? 5 : 3}×${String(x.s).replace('.', ',')}` }),
        el('br'),
        `${n(x.i)} А, ΔU ${n(x.duS, 2)} %, Iк1 ${Math.round(x.ik)} А`,
      ),
    );
    const M = pR.main;
    S.append(
      el('b', { textContent: `Ввод ${M.curve}${M.in}, кабель ${M.cable}, корпус на ${M.box} модулей` }),
      el('div', { textContent: `Pу ${n(M.pu, 2)} кВт, Pр ${n(M.pr, 2)} кВт, ток ${n(M.i)} А${pR.ph === 3 ? `, перекос фаз ${Math.round(M.skew)} %` : ''}` }),
    );
    if (pR.warn.length) S.append(el('ul', {}, ...pR.warn.map((w) => el('li', { textContent: w }))));
  }
  const pField = (cls, label, val, set, opts, dec) => {
    const i = opts ? el('select') : el('input', { value: val ?? '', ...(dec ? { inputMode: 'decimal' } : {}) });
    if (opts) for (const [v, t] of opts) i.append(el('option', { value: v, textContent: t, selected: String(v) === String(val) }));
    i.addEventListener(opts ? 'change' : 'input', () => {
      set(i.value);
      pCalc();
    });
    return el('label', { className: 'pf ' + cls }, label, i);
  };
  function pRows() {
    const R = $('pRows');
    R.textContent = '';
    pn.loads.forEach((l, i) => {
      const f = (cls, t, k, o, d) => pField(cls, t, l[k], (v) => (l[k] = v), o, d);
      R.append(
        el(
          'div',
          { className: 'pl' },
          f('pn', 'Название', 'name'),
          f('pt', 'Что это', 'type', PTYPES),
          f('', 'кВт', 'p', null, 1),
          f('', 'Длина, м', 'len', null, 1),
          f('ph', 'Фаз', 'ph', [[1, '1'], [3, '3']]),
          el('output'),
          el('button', {
            type: 'button',
            className: 'del',
            textContent: '×',
            ariaLabel: 'Убрать линию ' + (l.name || i + 1),
            onclick: () => {
              pn.loads.splice(i, 1);
              pRows();
              pCalc();
            },
          }),
        ),
      );
    });
  }
  function panelDlg() {
    const s = doc.s.panel;
    if (s && s.loads.length) {
      pn = { ...Object.fromEntries(PTOP.map((f) => [f[0], ''])), name: 'ЩР', ph: 3, lay: 'air', from: 'ввод', ...s, loads: s.loads.map((l) => ({ ph: 1, ...l })) };
      pn.lay = /earth|земля/i.test(pn.lay) ? 'earth' : 'air';
      for (const l of pn.loads) l.type = PTYPES[Object.keys(AC.elec.TYPES).findIndex((k) => AC.elec.TYPES[k].w.split(' ').includes(String(l.type || 'other').toLowerCase()))]?.[0] || 'прочее';
    } else if (!pn) {
      try {
        pn = JSON.parse(localStorage.getItem(PLS));
      } catch {}
      if (!pn || !Array.isArray(pn.loads)) pn = pDef();
    }
    const T = $('pTop');
    T.textContent = '';
    for (const [k, t, , str, opts] of PTOP) T.append(pField('', t, pn[k], (v) => (pn[k] = v), opts, !str));
    pRows();
    pCalc();
    if (!$('dPanel').open) $('dPanel').showModal();
  }
  const pScript = (what) => {
    const kv = (o, ks) => ks.filter((k) => o[k] !== undefined && o[k] !== '' && o[k] !== null).map((k) => `${k}=${typeof o[k] === 'string' && isNaN(+o[k]) ? Q(o[k]) : o[k]}`).join(' '),
      o = pInput();
    return [
      'NEW',
      `PANEL ${Q(o.name || 'ЩР')} ${kv(o, ['ph', 'len', 'ks', 'ik1', 'ik3', 'lim', 'lay', 'from', 'u', 'kg', 'mark', 'fmark'].filter((k) => k in o))}`,
      ...o.loads.map((l) => `LOAD ${Q(l.name)} ${kv(l, ['type', 'p', 'len', 'ph', 'cos', 'eta', 'kp', 'rcd', 'phase', 's'])}`),
      `PANELDRAW what=${what}`,
    ].join('\n');
  };
  const pGo = (what) => {
    const c = pScript(what),
      r = exec(c, { quiet: 1 });
    if (!r.ok) return toast(r.error, 5000);
    $('code').value = c.replace(/^NEW\n/, '');
    title = `Щит ${pn.name || 'ЩР'}${what === 'spec' ? ' спецификация' : ' схема'}`;
    cloudId = null;
    $('dPanel').close();
    fit();
    toast(what === 'spec' ? 'Спецификация готова. Прежний чертёж вернёт отмена' : 'Схема готова. Прежний чертёж вернёт отмена', 4000);
  };
  $('pAdd').onclick = () => {
    pn.loads.push({ name: '', type: 'розетки', p: 1, len: 15, ph: 1 });
    pRows();
    pCalc();
    $('pRows').lastChild.querySelector('input').focus();
  };
  $('pDraw').onclick = () => pGo('scheme');
  $('pSpec').onclick = () => pGo('spec');
  $('pCsv').onclick = () => {
    const n = `Щит ${pn.name || 'ЩР'} спецификация`.replace(/[^\p{L}\p{N} ._-]/gu, '');
    const c = new TextEncoder().encode(AC.elec.csv(pR));
    give(n + '.csv', c);
  };
  $('pClose').onclick = () => $('dPanel').close();
  {
    const b = el('button', { type: 'button', onclick: panelDlg, innerHTML: '<svg class="i"><path d="M4 3h16v18H4zM8 7v4M12 7v4M16 7v4M8 15h8"/></svg>' }, el('span', { textContent: 'Щит' })),
      after = $('tools').querySelector('[data-t="sel"]');
    if (after) after.after(b);
    else $('tools').prepend(b);
  }

  /* ───────── Штамп ───────── */
  function sheet() {
    const s = doc.s.sheet,
      v = (s && s.fields) || {},
      g = $('gSheet');
    g.textContent = '';
    const fm = pick(
        Object.keys(AC.SIZES).map((k) => [k, `${k}, ${AC.SIZES[k].join('×')}`]),
        s ? s.fmt : 'A3',
        (v) => {
          if (v === 'A4') or.value = 'P';
        },
      ),
      or = pick(
        [
          ['L', 'альбомный'],
          ['P', 'книжный'],
        ],
        s && s.H > s.W ? 'P' : 'L',
        () => {},
      ),
      fr = pick(
        [
          [3, 'проектный, ГОСТ 21.101'],
          [1, 'деталь, ГОСТ 2.104'],
        ],
        s ? s.form : 3,
        () => draws(),
      );
    fm.id = 'sf-fmt';
    or.id = 'sf-or';
    fr.id = 'sf-form';
    g.append(fld('Формат', fm), fld('Лист', or), fld('Штамп', fr));
    const bx = {};
    for (const [k, t] of Object.entries(AC.FIELDS)) {
      const i = el('input', { value: v[k] || '', id: 'sf-' + k });
      bx[k] = fld(t[0].toUpperCase() + t.slice(1), i);
      g.append(bx[k]);
    }
    const draws = () => {
      for (const k of ['material', 'mass', 'scale']) bx[k].hidden = fr.value === '3';
      for (const k of ['object', 'building']) bx[k].hidden = fr.value === '1';
    };
    draws();
    $('dSheet').returnValue = '';
    $('dSheet').showModal();
    $('dSheet').onclose = () => {
      if ($('dSheet').returnValue !== 'ok') return;
      const o = Object.keys(AC.FIELDS)
        .map((k) => `${k}=${Q($('sf-' + k).value)}`)
        .join(' ');
      const nw = !doc.s.sheet;
      if (exec(`SHEET ${fm.value}${or.value === 'P' ? ' PORTRAIT' : ' LANDSCAPE'} form=${fr.value} ${o}`).ok) {
        if ($('sf-title').value.trim()) title = $('sf-title').value.trim();
        fit();
      }
    };
  }

  /* ───────── Файлы ───────── */
  const fname = () =>
    ((doc.s.sheet && doc.s.sheet.fields && (doc.s.sheet.fields.code || doc.s.sheet.fields.title)) || title || 'Чертёж')
      .replace(/[^\p{L}\p{N}. _-]/gu, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 60) || 'Чертёж';
  function zip(name, data) {
    const T_ = [];
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      T_[n] = c >>> 0;
    }
    let c = 0xffffffff;
    for (const b of data) c = T_[(c ^ b) & 255] ^ (c >>> 8);
    c = (c ^ 0xffffffff) >>> 0;
    const nm = new TextEncoder().encode(name),
      d = new Date(),
      tm = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1),
      dt = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate(),
      w = (n, f) => {
        const b = new DataView(new ArrayBuffer(n));
        f(b);
        return new Uint8Array(b.buffer);
      };
    const h = (b, o) => {
      b.setUint16(o, 20, 1);
      b.setUint16(o + 2, 0x800, 1);
      b.setUint16(o + 4, 0, 1);
      b.setUint16(o + 6, tm, 1);
      b.setUint16(o + 8, dt, 1);
      b.setUint32(o + 10, c, 1);
      b.setUint32(o + 14, data.length, 1);
      b.setUint32(o + 18, data.length, 1);
      b.setUint16(o + 22, nm.length, 1);
    };
    const a = w(30, (b) => {
        b.setUint32(0, 0x04034b50, 1);
        h(b, 4);
      }),
      e = w(46, (b) => {
        b.setUint32(0, 0x02014b50, 1);
        b.setUint16(4, 20, 1);
        h(b, 6);
      }),
      z = w(22, (b) => {
        b.setUint32(0, 0x06054b50, 1);
        b.setUint16(8, 1, 1);
        b.setUint16(10, 1, 1);
        b.setUint32(12, 46 + nm.length, 1);
        b.setUint32(16, 30 + nm.length + data.length, 1);
      });
    return new Blob([a, nm, data, e, nm, z]);
  }
  async function give(name, data) {
    if (dl) {
      try {
        await dl.save({ filename: name, data });
        toast('Сохранено: ' + name);
      } catch (e) {
        toast(
          {
            declined: 'Сохранение отменено',
            rate_limited: 'Окно сохранения уже открыто',
            host_unavailable:
              'Здесь приложение не умеет сохранять файлы. Открой AutoCraft в браузере или на компьютере',
          }[e.code] || 'Не получилось сохранить: ' + (e.message || e.code),
          5000,
        );
      }
      return;
    }
    if (self.claude) return toast('Сохранение файлов здесь недоступно', 4000);
    const u = URL.createObjectURL(data instanceof Blob ? data : new Blob([data])),
      a = el('a', { href: u, download: name });
    a.click();
    setTimeout(() => URL.revokeObjectURL(u), 5e3);
    toast('Сохранено: ' + name);
  }
  const png = (w) =>
    new Promise((r) => {
      const q = AC.raster(doc, { width: w }),
        c = el('canvas', { width: q.w, height: q.h }),
        x = c.getContext('2d'),
        d = x.createImageData(q.w, q.h);
      for (let i = 0, j = 0; i < q.px.length; i += 3, j += 4) {
        d.data[j] = q.px[i];
        d.data[j + 1] = q.px[i + 1];
        d.data[j + 2] = q.px[i + 2];
        d.data[j + 3] = 255;
      }
      x.putImageData(d, 0, 0);
      c.toBlob(r, 'image/png');
    });
  const saveAs = {
    dxf: () => {
      const b = AC.toDXF(doc),
        n = fname() + '.dxf';
      return self.claude ? give(fname() + ' DXF.zip', zip(n, b)) : give(n, b);
    },
    pdf: () => give(fname() + '.pdf', AC.toPDF(doc)),
    png: async () => give(fname() + '.png', await png(3300)),
    json: () => give(fname() + '.json', JSON.stringify(doc)),
  };
  function load(d, t, id) {
    doc = d;
    title = t || 'Чертёж';
    cloudId = id || null;
    sel.clear();
    hist = [];
    setTool(null);
    changed();
    fit();
  }
  async function openFile(f) {
    try {
      const b = await f.arrayBuffer();
      let d;
      if (/\.json$/i.test(f.name)) {
        d = new AC.Doc();
        d.load(JSON.parse(new TextDecoder().decode(b)));
        d.undoS = [];
      } else if (/\.(acs|txt)$/i.test(f.name)) {
        d = new AC.Doc();
        const r = d.run(new TextDecoder().decode(b));
        if (!r.ok) throw new AC.Err(`Строка ${r.line}: ${r.error}`);
      } else d = AC.fromDXF(b);
      load(d, f.name.replace(/\.\w+$/, ''));
      const k = Object.entries(d.skipped || {});
      toast(
        k.length ? 'Открыто. Пропустил незнакомое: ' + k.map((x) => x.join(' ')).join(', ') : 'Открыто: ' + f.name,
        k.length ? 6000 : 2500,
      );
    } catch (e) {
      toast(e instanceof AC.Err ? e.message : 'Не смог открыть файл: ' + e.message, 6000);
    }
  }
  $('fOpen').onchange = (e) => {
    if (e.target.files[0]) openFile(e.target.files[0]);
    e.target.value = '';
  };
  st.addEventListener('dragover', (e) => e.preventDefault());
  st.addEventListener('drop', (e) => {
    e.preventDefault();
    if (e.dataTransfer.files[0]) openFile(e.dataTransfer.files[0]);
  });
  const example = (k) => {
    const d = new AC.Doc(),
      r = d.run(self.ACExamples[k].code);
    if (!r.ok) return toast(r.error);
    load(d, self.ACExamples[k].name);
    $('code').value = self.ACExamples[k].code;
  };
  function fileMenu() {
    const m = $('mFile');
    m.textContent = '';
    const b = (t, s, f) =>
      m.append(
        el(
          'button',
          {
            type: 'button',
            onclick: () => {
              m.hidden = true;
              f();
            },
          },
          t,
          ...(s ? [el('small', { textContent: s })] : []),
        ),
      );
    b('Новый чертёж', 'Текущий можно вернуть кнопкой отмены', () => {
      exec('NEW');
      title = 'Чертёж';
      cloudId = null;
      sheet();
    });
    b('Расчёт щита', 'Автоматы, кабели, схема и спецификация', panelDlg);
    b('Открыть файл', 'DXF из AutoCAD, проект JSON или скрипт', () => $('fOpen').click());
    m.append(el('hr'));
    b('Сохранить для AutoCAD', self.claude ? 'DXF внутри архива ZIP' : 'DXF', saveAs.dxf);
    b('Сохранить PDF', 'Для печати, точно 1:1', saveAs.pdf);
    b('Сохранить картинку', 'PNG', saveAs.png);
    b('Сохранить проект', 'JSON, открывается только здесь', saveAs.json);
    if (db && uid) {
      m.append(el('hr'));
      b('Сохранить в мои чертежи', 'Откроется и на телефоне, и на компьютере', cloudSave);
      b('Мои чертежи', '', cloudList);
    }
    m.append(el('hr'));
    for (const k in self.ACExamples) b('Пример: ' + self.ACExamples[k].name, '', () => example(k));
    show(m, $('bFile'));
  }
  const show = (m, at) => {
    m.hidden = false;
    const r = at.getBoundingClientRect();
    m.style.left = Math.max(6, Math.min(r.left, innerWidth - m.offsetWidth - 6)) + 'px';
    m.style.top = r.bottom + 6 + 'px';
  };
  async function cloudSave() {
    const n = Date.now();
    if (!cloudId) cloudId = 'd' + n.toString(36);
    try {
      await db.doc(`data/users/${uid}/${cloudId}`).set({ title: fname(), at: n, body: JSON.stringify(doc) });
      toast('Сохранено в мои чертежи');
      save();
    } catch (e) {
      toast('Не сохранилось: ' + (e.message || e.code || 'ошибка') + '. Сохрани проект файлом', 6000);
    }
  }
  async function cloudList() {
    const m = $('mFile');
    m.textContent = '';
    m.append(el('p', { textContent: 'Загружаю…', style: 'margin:10px' }));
    show(m, $('bFile'));
    try {
      const s = await Promise.race([
          db.collection(`data/users/${uid}`).get(),
          new Promise((_, r) => setTimeout(() => r(new Error('нет ответа')), 10000)),
        ]),
        a = s.docs.map((d) => ({ id: d.id, ...d.data() })).sort((x, y) => y.at - x.at);
      m.textContent = '';
      if (!a.length)
        m.append(el('p', { textContent: 'Пока пусто. Сохрани чертёж, и он появится здесь.', style: 'margin:10px' }));
      for (const d of a) {
        const r = el('div', { className: 'row', style: 'flex-wrap:nowrap' }),
          o = el(
            'button',
            {
              type: 'button',
              style: 'flex:1',
              onclick: () => {
                m.hidden = true;
                const q = new AC.Doc();
                try {
                  q.load(JSON.parse(d.body));
                  q.undoS = [];
                  load(q, d.title, d.id);
                } catch {
                  toast('Чертёж повреждён');
                }
              },
            },
            String(d.title || 'Без имени'),
            el('small', { textContent: new Date(+d.at || 0).toLocaleString('ru') }),
          ),
          x = el('button', { type: 'button', style: 'width:auto', textContent: 'Удалить' });
        x.onclick = async () => {
          if (x.dataset.y) {
            try {
              await db.doc(`data/users/${uid}/${d.id}`).delete();
              r.remove();
            } catch {
              toast('Не удалилось');
            }
          } else {
            x.dataset.y = 1;
            x.textContent = 'Точно?';
          }
        };
        r.append(o, x);
        m.append(r);
      }
    } catch (e) {
      m.textContent = '';
      m.append(el('p', { textContent: 'Не загрузилось: ' + (e.message || e.code), style: 'margin:10px' }));
    }
  }

  /* ───────── Нейронка ───────── */
  let turns = [],
    ctl = null,
    img = null;
  const say = (t, c) => {
    const m = el('div', { className: 'm ' + c, textContent: t });
    $('chat').append(m);
    $('chat').scrollTop = 1e6;
    return m;
  };
  const RULE =
    () => `Ты чертёжник внутри программы AutoCraft. Человек просит, ты чертишь через инструмент run, который выполняет команды языка AutoCraft прямо на его чертеже.
Правила: черти сразу, целиком, одним или двумя вызовами run, а не по одной линии. Размеры и токи считай в самом скрипте через LET. Если данных не хватает, возьми типовые и в конце честно перечисли, что взял сам. После run читай замечания проверки и исправляй их вторым вызовом. Не трогай чужие объекты без просьбы; если лист пустой, начни с SHEET. Отвечай по-русски, просто, 1-4 предложения, без команд в тексте. Не выдумывай, что проверил то, чего не проверял.\n\n${AC.help()}`;
  async function ask(text, shown, images) {
    if (!sample) {
      say(
        'Здесь нейронка недоступна. Нажми «Скопировать инструкцию», отдай её любой нейронке вместе с заданием, а ответ вставь на вкладке «Скрипт».',
        'e',
      );
      return;
    }
    if (ctl) return;
    $('ideas').hidden = true;
    say(shown || text, 'u');
    turns.push({ role: 'user', content: text });
    if (turns.length > 12) turns = turns.slice(-11);
    while (turns.length && turns[0].role !== 'user') turns.shift();
    const u0 = doc.undoS.length,
      w = say('Думаю…', 's'),
      t0 = Date.now(),
      tk = setInterval(() => {
        if (/^Думаю/.test(w.textContent)) w.textContent = `Думаю… ${Math.round((Date.now() - t0) / 1000)} с`;
      }, 1000);
    ctl = new AbortController();
    $('send').disabled = $('look').disabled = $('photo').disabled = true;
    $('stop').hidden = false;
    let out = null,
      n = 0;
    const tools = [
      {
        name: 'run',
        description:
          'Выполнить команды AutoCraft на чертеже человека. Выполняется целиком или откатывается. Возвращает итог и замечания проверки, при ошибке номер строки и причину.',
        inputSchema: {
          type: 'object',
          properties: { code: { type: 'string', description: 'Команды, одна на строку' } },
          required: ['code'],
        },
        execute: ({ code }, x) => {
          if (x && x.signal && x.signal.aborted) throw new Error('Остановлено');
          const r = doc.run(String(code || ''));
          if (!r.ok) {
            say(`Ошибка в строке ${r.line}, исправляет: ${r.error}`, 's');
            throw new Error(`строка ${r.line}: ${r.error}. Чертёж не изменился.`);
          }
          n++;
          hist.push(String(code));
          changed();
          fit();
          say(`Начерчено: добавлено ${r.added.length}, изменено ${r.changed.length}, удалено ${r.removed.length}`, 's');
          const c = doc.check();
          return `Готово. ${r.log.join('\n').slice(0, 3000)}\n${doc.summary()}\nПроверка: ${
            c.length
              ? c
                  .slice(0, 25)
                  .map((q) => q.msg)
                  .join('\n')
              : 'замечаний нет'
          }`;
        },
      },
      {
        name: 'list',
        description:
          'Показать объекты чертежа с номерами и координатами. filter это выбор языка AutoCraft, например LAYER:Провода или CROSS:0,0,100,100, пусто значит всё.',
        inputSchema: { type: 'object', properties: { filter: { type: 'string' } } },
        execute: ({ filter }) => {
          const r = doc.preview('LIST ' + String(filter || ''));
          if (!r.ok) throw new Error(r.error);
          return (doc.summary() + '\n' + r.log.join('\n')).slice(0, 24000);
        },
      },
    ];
    try {
      const s = sel.size ? `\nСейчас выбраны: ${doc.describe([...sel].slice(0, 30))}` : '';
      const tn = turns
        .slice(0, -1)
        .concat({ role: 'user', content: `${text}\n\n[Состояние чертежа: ${doc.summary()}${s}]` });
      const r = await sample([{ role: 'user', content: RULE() }, ...tn], {
        signal: ctl.signal,
        tools,
        cache: false,
        modelTier: $('deep').checked ? 'complex' : 'default',
        ...(images ? { images } : {}),
        onText: ({ text }) => {
          if (!out) out = say('', 'a');
          out.textContent = text;
          $('chat').scrollTop = 1e6;
        },
      });
      turns.push({ role: 'assistant', content: r.text });
      if (r.truncated) say('Ответ оборвался. Попроси продолжить.', 's');
      if (n && doc.undoS.length > u0 + 1) doc.undoS.splice(u0 + 1);
      if (n) say('Не понравилось? Кнопка отмены вернёт всё одним нажатием.', 's');
    } catch (e) {
      turns.pop();
      if (n && doc.undoS.length > u0 + 1) doc.undoS.splice(u0 + 1);
      if (e.code !== 'cancelled')
        say(
          {
            not_granted: 'Ты не разрешил странице звать Claude. Обнови страницу и нажми «Разрешить».',
            rate_limited: 'Лимит запросов. Подожди и попробуй позже.',
            session_expired: 'Войди в Claude заново.',
            tools_unavailable: 'В этом приложении нейронка не может чертить сама. Открой AutoCraft в браузере.',
            images_unavailable: 'Здесь нельзя отправить картинку.',
            image_rejected: 'Картинка не подошла, попробуй JPG или PNG.',
            sampling_disabled: 'Claude недоступен для этого аккаунта.',
            refused: 'Нейронка отказалась от этого задания.',
          }[e.code] || 'Не получилось: ' + (e.message || e.code),
          'e',
        );
      else say('Остановлено', 's');
    } finally {
      clearInterval(tk);
      w.remove();
      ctl = null;
      $('send').disabled = $('look').disabled = $('photo').disabled = false;
      $('stop').hidden = true;
      changed();
    }
  }
  $('send').onclick = () => {
    const v = $('ask').value.trim();
    if (!v && !img) return $('ask').focus();
    $('ask').value = '';
    const i = img;
    img = null;
    $('photo').textContent = 'Фото эскиза';
    ask(v || 'Начерти то, что на фото. Размеры, которых не видно, перечисли.', v || 'Начерти по фото', i ? [i] : null);
  };
  $('ask').addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
      e.preventDefault();
      $('send').click();
    }
  });
  $('stop').onclick = () => ctl && ctl.abort();
  $('photo').onclick = () => $('fPhoto').click();
  $('fPhoto').onchange = (e) => {
    img = e.target.files[0] || null;
    e.target.value = '';
    if (img) {
      $('photo').textContent = 'Фото добавлено';
      $('ask').focus();
    }
  };
  $('look').onclick = async () => {
    if (!doc.ents.length) return toast('Чертёж пустой');
    ask(
      'На картинке текущий чертёж. Посмотри как придирчивый нормоконтролёр: наложения, пустоты, кривые размеры, ошибки оформления. Явные ошибки исправь через run, об остальном скажи.',
      'Проверь чертёж глазами',
      [await png(1500)],
    );
  };
  for (const t of [
    'Щит на 6 автоматов с расчётом токов',
    'Вал со шпоночным пазом и размерами',
    'План комнаты 4×5 м с розетками и светом',
  ])
    $('ideas').append(
      el('button', {
        className: 'btn',
        textContent: t,
        onclick: () => {
          $('ask').value = t;
          $('ask').focus();
        },
      }),
    );

  /* ───────── Запуск ───────── */
  $('bFile').onclick = (e) => {
    e.stopPropagation();
    $('mFile').hidden ? fileMenu() : ($('mFile').hidden = true);
  };
  addEventListener('pointerdown', (e) => {
    if (!$('mFile').hidden && !$('mFile').contains(e.target) && !$('bFile').contains(e.target))
      $('mFile').hidden = true;
  });
  $('bSheet').onclick = sheet;
  $('bUndo').onclick = undo;
  $('bRedo').onclick = redo;
  $('bFit').onclick = () => fit();
  $('bAI').onclick = () => ($('main').classList.contains('nop') || tb !== 'ai' ? tab('ai') : panel(false));
  $('xSide').onclick = () => panel(false);
  $('bPanel').onclick = () => ($('main').classList.contains('nop') ? tab(tb === 'ai' ? 'prop' : tb) : panel(false));
  const roS = new ResizeObserver(size);
  roS.observe(st);
  const moT = new MutationObserver(theme);
  moT.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  matchMedia('(prefers-color-scheme:dark)').addEventListener('change', theme);
  function start(d) {
    let ex = 0,
      s = d && d.doc ? d : null;
    if (!s)
      try {
        s = JSON.parse(localStorage.getItem(LS));
      } catch {}
    tab('ai');
    if (innerWidth <= 860) panel(false);
    theme();
    if (s && s.doc && s.doc.ents && s.doc.ents.length) {
      try {
        const q = new AC.Doc();
        q.load(s.doc);
        q.undoS = [];
        load(q, s.title, s.cloudId);
        hist = s.hist || [];
      } catch {
        example('ktp');
        ex = 1;
      }
    } else {
      example('ktp');
      ex = 1;
    }
    size();
    fit();
    log('Готово. Набери команду или выбери инструмент. Справка: ?');
    const ai = !!(self.claude && self.claude.use); // вне Claude своей нейронки у страницы нет
    for (const el_ of [$('ideas'), $('ask'), $('send').parentElement, $('deep').parentElement]) el_.hidden = !ai;
    say(
      (ai
        ? 'Опиши чертёж словами, и я начерчу его прямо здесь. Можно приложить фото эскиза.'
        : 'Своей нейронки у этой страницы нет, но чертить словами можно через любую другую. 1) Нажми «Скопировать инструкцию» и вставь её в ChatGPT, Claude, DeepSeek или другую. 2) Допиши, что начертить. 3) Ответ вставь на вкладке «Скрипт» и нажми «Выполнить».') +
        (ex ? ' Сейчас открыт пример, другие лежат в меню «Файл».' : ''),
      'a',
    );
  }
  const hot = self.claude && self.claude.hot;
  if (hot && hot.snapshot) hot.snapshot(state);
  if (hot && hot.ready) hot.ready(start);
  else start(hot && hot.data);
  if (self.claude && self.claude.use) {
    self.claude.use('downloads').then((x) => (dl = x));
    self.claude.use('sample').then((x) => {
      sample = x;
    });
    Promise.all([self.claude.use('db'), self.claude.use('user')])
      .then(async ([d, u]) => {
        if (d && u) {
          uid = await u.id();
          if (uid) db = d;
        }
      })
      .catch(() => {});
  }
  self.ACApp = {
    get doc() {
      return doc;
    },
    get view() {
      return view;
    },
    exec,
    X,
    Y,
    get sel() {
      return sel;
    },
    get tool() {
      return tool;
    },
  };
}
