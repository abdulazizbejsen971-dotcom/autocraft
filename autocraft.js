#!/usr/bin/env node
/* AutoCraft: консоль и MCP сервер. Нужен только Node 18+.
   node autocraft.js run чертёж.acs -o чертёж.dxf,чертёж.pdf,чертёж.png
   node autocraft.js run план.acs -o кухня.png --box 0,0,5000,4000   приблизить кусок
   node autocraft.js panel щит.acs -o папка/щит   схема, спецификация и CSV сразу
   node autocraft.js help [команда|блоки|штамп]
   node autocraft.js mcp [--root папка] */
'use strict';
const fs = require('fs'),
  path = require('path'),
  AC = require('./src/help.js');
const LV = { err: 'ОШИБКА', warn: 'ВНИМАНИЕ', info: 'заметка' },
  issues = (d) => {
    const r = d.check();
    if (!r.length) return 'Проверка чистая: замечаний нет';
    // одинаковых замечаний показываем не больше шести, остальные считаем
    const n = {},
      o = [];
    for (const x of r) if ((n[x.code] = (n[x.code] || 0) + 1) <= 6) o.push(`${LV[x.lv]}: ${x.msg}`);
    for (const c in n) if (n[c] > 6) o.push(`... и ещё ${n[c] - 6} таких же замечаний (${c})`);
    return o.join('\n');
  };
function save(d, f, o = {}) {
  const x = path.extname(f).toLowerCase();
  const b =
    x === '.dxf'
      ? AC.toDXF(d)
      : x === '.pdf'
        ? AC.toPDF(d, o)
        : x === '.svg'
          ? AC.toSVG(d, o)
          : x === '.png'
            ? AC.toPNG(d, { dpi: 200, ...o })
            : x === '.json'
              ? JSON.stringify(d)
              : x === '.csv'
                ? AC.elec.csv(AC.plan.list(d))
                : null;
  if (!b) throw new AC.Err(`Не знаю формат «${x}». Есть: .dxf .pdf .png .svg .json .csv`);
  fs.mkdirSync(path.dirname(path.resolve(f)), { recursive: true });
  fs.writeFileSync(f, b);
  return `${f} (${Math.round(b.length / 1024) || 1} КБ)`;
}
function open(f) {
  const b = fs.readFileSync(f);
  if (/\.json$/i.test(f)) {
    const d = new AC.Doc();
    d.load(JSON.parse(b));
    d.undoS = [];
    return d;
  }
  if (/\.dxf$/i.test(f)) return AC.fromDXF(b);
  if (/\.dwg$/i.test(f)) throw new AC.Err('DWG напрямую не читаю. Сохрани в AutoCAD как DXF');
  const d = new AC.Doc(),
    r = d.run(b.toString('utf8'));
  if (!r.ok) throw new AC.Err(`строка ${r.line}: ${r.error}`);
  d.log = r.log;
  return d;
}
/* область в тех же мм, что и в командах */
const boxOf = (d, b) => {
  if (b.length !== 4 || !b.every(isFinite)) throw new AC.Err('Область это четыре числа: x1,y1,x2,y2');
  const M = AC.mOf(d);
  return [Math.min(b[0], b[2]), Math.min(b[1], b[3]), Math.max(b[0], b[2]), Math.max(b[1], b[3])].map((v) => v / M);
};
module.exports = { AC, save, open, issues };
if (require.main !== module) return;
const [, , cmd, ...rest] = process.argv,
  opt = (n) => {
    const i = rest.indexOf(n);
    return i < 0 ? undefined : rest.splice(i, 2)[1];
  };
if (cmd === 'mcp') mcp();
else
  try {
    if (cmd === 'help' || !cmd) console.log(AC.help(rest.join(' ')));
    else if (cmd === 'run' || cmd === 'check' || cmd === 'convert') {
      const out = opt('-o'),
        src = opt('--open'),
        bx = opt('--box'),
        color = rest.includes('--color');
      if (color) rest.splice(rest.indexOf('--color'), 1);
      let d;
      const f = rest[0];
      if (!f) throw new AC.Err('Какой файл? node autocraft.js run чертёж.acs -o чертёж.dxf');
      if (src) {
        d = open(src);
        const r = d.run(fs.readFileSync(f, 'utf8'));
        if (!r.ok) throw new AC.Err(`строка ${r.line}: ${r.error}`);
        d.log = r.log;
      } else if (f === '-') {
        d = new AC.Doc();
        const r = d.run(fs.readFileSync(0, 'utf8'));
        if (!r.ok) throw new AC.Err(`строка ${r.line}: ${r.error}`);
        d.log = r.log;
      } else d = open(f);
      if (d.log && d.log.length) console.log(d.log.join('\n'));
      if (d.skipped && Object.keys(d.skipped).length) console.log('Не понял и пропустил:', d.skipped);
      console.log(d.summary());
      if (!(d.log || []).some((l) => /Проверка чистая|^(ОШИБКА|ВНИМАНИЕ)/.test(l))) console.log(issues(d));
      if (out)
        for (const o of out.split(','))
          console.log('Сохранено:', save(d, o, { color, ...(bx ? { box: boxOf(d, bx.split(',').map(Number)) } : {}) }));
    } else if (cmd === 'panel') {
      const out = opt('-o') || 'щит',
        f = rest[0];
      if (!f) throw new AC.Err('Какой файл? node autocraft.js panel щит.acs -o щит');
      const ls = fs.readFileSync(f, 'utf8').split(/\r?\n/),
        dr = ls.find((l) => /^\s*(PANELDRAW|ЩИТСХЕМА)(\s|$)/iu.test(l)) || 'PANELDRAW',
        src = ls.filter((l) => !/^\s*(PANELDRAW|ЩИТСХЕМА|CHECK)(\s|$)/iu.test(l)).join('\n');
      for (const [what, nm] of [
        ['scheme', 'схема'],
        ['spec', 'спецификация'],
      ]) {
        const d = new AC.Doc(),
          r = d.run(`${src}\n${dr.replace(/\s+what=\S+/i, '')} what=${what}`);
        if (!r.ok) throw new AC.Err(`строка ${r.line}: ${r.error}`);
        if (what === 'scheme') console.log(r.log.join('\n'));
        console.log(issues(d));
        for (const x of ['dxf', 'pdf']) console.log('Сохранено:', save(d, `${out}-${nm}.${x}`));
        if (what === 'spec') {
          fs.writeFileSync(`${out}-спецификация.csv`, AC.elec.csv(AC.elec.calc(d.s.panel)));
          console.log('Сохранено:', `${out}-спецификация.csv`);
        }
      }
    } else throw new AC.Err(`Нет команды «${cmd}». Есть: run, panel, check, convert, help, mcp`);
  } catch (e) {
    console.error('ОШИБКА:', e instanceof AC.Err ? e.message : e.code === 'ENOENT' ? `нет файла ${e.path}` : e.stack);
    process.exit(3);
  }

AC.insideRoot = (root, f) => {
  // путь только внутри папки: ни «..», ни ссылка наружу не проходят
  const no = () => {
      throw new AC.Err(`Файл вне рабочей папки ${root}`);
    },
    out = (p) => {
      const r = path.relative(root, p);
      return r === '..' || r.startsWith('..' + path.sep) || path.isAbsolute(r);
    };
  if (typeof f !== 'string' || !f) throw new AC.Err('Нужно имя файла');
  const p = path.resolve(root, f);
  if (out(p)) no();
  let q = p;
  for (;;) {
    let st = null;
    try {
      st = fs.lstatSync(q);
    } catch {}
    if (st) {
      let real;
      try {
        real = fs.realpathSync(q);
      } catch {
        no();
      }
      if (out(real)) no();
      return p;
    }
    q = path.dirname(q);
  }
};
function workDir(dir) {
  const p = path.resolve(dir || '.');
  fs.mkdirSync(p, { recursive: true }); // нет папки: создаём
  return fs.realpathSync(p);
}
function mcp() {
  const rt = opt('--root'),
    root = workDir(rt);
  let d = new AC.Doc();
  const inR = (f) => AC.insideRoot(root, f);
  const S = (p, r) => ({ type: 'object', properties: p, required: r || [] }),
    str = (d) => ({ type: 'string', description: d }),
    T = {
      run: {
        d: 'Выполнить команды AutoCraft (черчение, правка, размеры, штамп). Выполняется целиком или откатывается целиком. Перед первым вызовом прочитай help. Возвращает, что изменилось, и замечания проверки.',
        s: S(
          { code: str('команды, одна на строку'), fresh: { type: 'boolean', description: 'начать с пустого чертежа' } },
          ['code'],
        ),
        f: (a) => {
          const k = d;
          if (a.fresh) d = new AC.Doc();
          if (typeof a.code !== 'string' || !a.code.trim()) throw new AC.Err('Нужен параметр code: строка с командами');
          const r = d.run(a.code);
          if (!r.ok) {
            d = k;
            throw new AC.Err(`строка ${r.line}: ${r.error}. Чертёж не изменился.`);
          }
          return `Готово: добавлено ${r.added.length}, изменено ${r.changed.length}, удалено ${r.removed.length}.\n${r.log.join('\n')}\n${d.summary()}\n${issues(d)}`;
        },
      },
      view: {
        d: 'Посмотреть чертёж картинкой, чтобы проверить себя. Можно приблизить область.',
        s: S({
          box: { type: 'array', items: { type: 'number' }, description: 'x1,y1,x2,y2 в тех же мм, что в командах' },
          width: { type: 'number', description: 'ширина в пикселях, до 2400' },
          color: { type: 'boolean' },
        }),
        f: (a) => [
          {
            type: 'image',
            mimeType: 'image/png',
            data: AC.toPNG(d, {
              width: Math.min(2400, a.width || 1600),
              color: a.color,
              ...(a.box && a.box.length === 4 ? { box: boxOf(d, a.box) } : {}),
            }).toString('base64'),
          },
        ],
      },
      list: {
        d: 'Объекты с номерами и координатами. filter это выбор, например LAYER:Провода или CROSS:0,0,100,100.',
        s: S({ filter: str('что показать, по умолчанию всё') }),
        f: (a) => {
          const r = d.run('LIST ' + (a.filter || ''), { undo: false });
          if (!r.ok) throw new AC.Err(r.error);
          return d.summary() + '\n' + r.log.join('\n');
        },
      },
      files: {
        d: 'Сохранить или открыть файл. Форматы сохранения: .dxf (AutoCAD), .pdf, .png, .svg, .json (проект), .csv (ведомость с плана для PST). Открывает .dxf, .json, .acs.',
        s: S({ save: { type: 'array', items: { type: 'string' } }, open: str('путь к файлу') }),
        f: (a) => {
          const o = [];
          if (a.open) {
            if (!/\.(dxf|json|acs)$/i.test(a.open)) throw new AC.Err('Открываю только .dxf, .json и .acs');
            d = open(inR(a.open));
            o.push('Открыто. ' + d.summary());
          }
          for (const f of a.save || []) o.push('Сохранено: ' + save(d, inR(f)));
          return o.join('\n') || 'Укажи save или open';
        },
      },
      undo: {
        d: 'Отменить последний run (redo=true вернуть).',
        s: S({ redo: { type: 'boolean' } }),
        f: (a) => ((a.redo ? d.redo() : d.undo()) ? 'Готово. ' : 'Нечего отменять. ') + d.summary(),
      },
      help: {
        d: 'Справка по языку: без темы всё сразу, или имя команды, «блоки», «штамп».',
        s: S({ topic: str('тема') }),
        f: (a) => AC.help(a.topic),
      },
    };
  const send = (o) => process.stdout.write(JSON.stringify({ jsonrpc: '2.0', ...o }) + '\n');
  let buf = '';
  process.stdin.setEncoding('utf8').on('data', (c) => {
    buf += c;
    let i;
    while ((i = buf.indexOf('\n')) >= 0) {
      const l = buf.slice(0, i).trim();
      buf = buf.slice(i + 1);
      if (l) one(l);
    }
  });
  function one(l) {
    let m;
    try {
      m = JSON.parse(l);
    } catch {
      return send({ id: null, error: { code: -32700, message: 'Parse error' } });
    }
    const { id, method, params = {} } = m;
    if (id === undefined) return;
    if (method === 'initialize')
      return send({
        id,
        result: {
          protocolVersion: params.protocolVersion || '2025-06-18',
          capabilities: { tools: {} },
          serverInfo: { name: 'autocraft', version: AC.version },
          instructions:
            'AutoCraft чертит 2D по ГОСТ. Сначала help, потом run, потом view и исправить замечания, в конце files.save с .dxf и .pdf.',
        },
      });
    if (method === 'ping') return send({ id, result: {} });
    if (method === 'tools/list')
      return send({
        id,
        result: { tools: Object.entries(T).map(([name, t]) => ({ name, description: t.d, inputSchema: t.s })) },
      });
    if (method === 'tools/call') {
      const t = T[params.name];
      if (!t) return send({ id, error: { code: -32602, message: 'Нет инструмента ' + params.name } });
      try {
        const r = t.f(params.arguments || {});
        send({ id, result: { content: typeof r === 'string' ? [{ type: 'text', text: r }] : r } });
      } catch (e) {
        send({ id, result: { isError: true, content: [{ type: 'text', text: 'ОШИБКА: ' + e.message }] } });
      }
      return;
    }
    send({ id, error: { code: -32601, message: 'Method not found' } });
  }
}
