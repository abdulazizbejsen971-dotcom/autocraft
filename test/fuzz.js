/* Проверка случайностью: node test/fuzz.js [сколько серий] [с какой начать]
   1. случайные команды: ошибка не должна менять чертёж, отмена обязана вернуть всё как было, DXF не должен терять объекты
   2. мусор вместо команд: движок обязан ответить понятной ошибкой
   3. испорченные DXF: программа не должна падать */
'use strict';
const { AC } = require('../autocraft.js');
const fs = require('fs');
const path = require('path');
const SEEDS = +process.argv[2] || 10;
const START = +process.argv[3] || 1;
const bugs = {};

function commands() {
  for (let s = START; s < START + SEEDS; s++) {
    let seed = s * 7919;
    const R = () => (seed = (seed * 16807) % 2147483647) / 2147483647,
      n = () => (R() * 100 - 20).toFixed(R() < 0.6 ? 0 : 2),
      p = () => `${n()},${n()}`,
      d = new AC.Doc(),
      id = () => (d.ents.length ? '#' + d.ents[Math.floor(R() * d.ents.length)].id : '#1');
    const wp = () => {
      const w = d.ents.filter((e) => e.layer === 'Стены' && e.t === 'pline');
      if (!w.length) return p();
      const q = w[Math.floor(R() * w.length)].p;
      const i = Math.floor(R() * q.length),
        a = q[i],
        b = q[(i + 1) % q.length];
      return `${((a[0] + b[0]) / 2).toFixed(3)},${((a[1] + b[1]) / 2).toFixed(3)}`;
    };
    const G = [
      () => `WALL ${p()} ${p()} t=${1 + Math.floor(R() * 4)}`,
      () => `WALL ${n()},0 ${n()},0 t=2`,
      () => `WALL 0,0 60,0 60,40 0,40 C t=2`,
      () => `DOOR ${wp()} w=${3 + Math.floor(R() * 8)} two=${R() < 0.5 ? 1 : 0}`,
      () => `WINDOW ${wp()} w=5`,
      () => `GATE ${wp()} w=9 flip=1`,
      () => `RECT ${p()} ${p()}`,
      () => `CIRCLE ${p()} ${1 + R() * 15}`,
      () => `UNION ${id()} ${id()}`,
      () => `SUBTRACT ${id()} MINUS ${id()}`,
      () => `HATCH ${id()} pat=${['SOLID', 'ANSI31', 'NET', 'LINE'][Math.floor(R() * 4)]}`,
      () => `HATCH AT ${p()}`,
      () => `MIRROR ${id()} ${p()} ${p()}`,
      () => `ROTATE ${id()} ${p()} ${n()}`,
      () => `SCALE ${id()} ${p()} ${0.5 + R()}`,
      () => `EXPLODE ${id()}`,
      () => `ELLIPSE ${p()} ${1 + R() * 9} ${1 + R() * 9} rot=${n()}`,
      () => `SPLINE ${p()} ${p()} ${p()}`,
      () => `POLYGON ${p()} 5 8`,
      () => `BLOCK Б${Math.floor(R() * 4)} ${p()} ${id()} ${id()}`,
      () => `SET m=${[1, 50, 100][Math.floor(R() * 3)]}`,
      () => `INSERT ${['SOCKET', 'LAMP', 'PANEL', 'SWITCH2'][Math.floor(R() * 4)]} ${p()} ${R() < 0.5 ? 'wall=1' : ''}`,
      () => `WIRE BLOCK:LAMP BLOCK:SOCKET ${R() < 0.5 ? 'cable="3x1.5"' : p()}`,
      () => `WIRE ${p()} ${p()} ${p()} first=v`,
      () => `ROOM ${p()} "Комната"`,
      () => `DIMCH ${p()} ${p()} ${p()} ${p()} total=1`,
      () => `SPEC ${R() < 0.5 ? p() : ''} drop=${Math.abs(n())}`,
      () => `INSERT Б${Math.floor(R() * 4)} ${p()} rot=${n()} s=${0.5 + R()}`,
      () => `LEADER ${p()} ${p()} "а\\nб"`,
      () => `DIMRAD ${id()} ${p()}`,
      () => `DIMDIA AT ${p()} ${p()}`,
      () => `PROP ${id()} color=3 lw=0.5 layer=Осевая`,
      () => `GRIP ${id()} ${Math.floor(R() * 5)} ${p()}`,
      () => `ARRAY ${id()} 2 2 9 9`,
      () => `POLAR ${id()} 4 ${p()}`,
      () => `JOIN ALL`,
      () => `BREAK ${id()} ${p()} ${p()}`,
      () => `OFFSET 2 ${id()} ${p()}`,
      () => `TRIM AT ${p()}`,
      () => `EXTEND AT ${p()}`,
      () => `FILLET 3 ${id()} ${id()}`,
      () => `FILLET 2 ${id()}`,
      () => `AREA ALL`,
      () => `CHECK`,
      () => `ERASE ${id()}`,
      () => `MATCH ${id()} ${id()}`,
      () => `ORDER ${id()} BACK`,
      () => `TABLE ${p()} cols=[9,20] data=[["а","б"],["длинный текст который не влезет",1.5]]`,
    ];
    for (let i = 0; i < 700; i++) {
      const k = Math.floor(R() * G.length),
        c = G[k](),
        was = JSON.stringify(d.s.ents),
        u = d.undoS.length;
      const r = d.run(c);
      const B = (t) => {
        const key = c.split(' ')[0] + ': ' + t;
        (bugs[key] = bugs[key] || []).push(c);
      };
      if (!r.ok) {
        if (/Внутренняя|undefined|null|NaN/.test(r.error)) B(r.error);
        if (JSON.stringify(d.s.ents) !== was) B('после ошибки чертёж изменился');
      } else {
        if (/NaN|Infinity|null/.test(JSON.stringify(d.ents))) B('NaN в объектах');
        if (new Set(d.ents.map((e) => e.id)).size !== d.ents.length) B('повтор номера');
        if (d.undoS.length > u) {
          const now = JSON.stringify(d.s.ents);
          d.undo();
          if (JSON.stringify(d.s.ents) !== was) B('отмена не вернула как было');
          d.redo();
          if (JSON.stringify(d.s.ents) !== now) B('возврат не вернул');
        }
      }
      if (d.ents.length > 90) d.run('NEW');
      if (i % 140 === 139) {
        try {
          const q = AC.fromDXF(AC.toDXF(d));
          if (q.ents.length < d.ents.filter((e) => e.t !== 'leader').length)
            B('DXF потерял объекты ' + q.ents.length + '/' + d.ents.length);
          const m = new Map();
          d.ents.forEach((e) => {
            if (e.t !== 'leader' && e.t !== 'dim' && e.t !== 'text') m.set(e, 1);
          });
          let bad = 0;
          for (const e of m.keys()) {
            const b = d.bbox(e);
            if (!q.ents.some((o) => q.bbox(o).every((v, i) => Math.abs(v - b[i]) < 0.05))) {
              bad++;
              if (bad === 1)
                B('габарит после DXF: ' + e.t + (e.b ? ' ' + e.b : '') + ' ' + JSON.stringify(e).slice(0, 160));
            }
          }
          AC.toPDF(d);
          AC.toSVG(d);
          AC.raster(d, { width: 300 });
        } catch (e) {
          B('экспорт упал: ' + e.stack.split('\n').slice(0, 2).join(' '));
        }
      }
    }
  }
}

function garbage() {
  let seed = 77 * START;
  const R = () => (seed = (seed * 16807) % 2147483647) / 2147483647,
    pk = (a) => a[Math.floor(R() * a.length)];
  const B = (k, c) => {
    (bugs[k] = bugs[k] || []).push(c);
  };
  const names = Object.keys(AC.CMD),
    toks = [
      '0,0',
      '10,5',
      '@3',
      '@',
      '<',
      '5<',
      '#1',
      '#99-1',
      'ALL',
      'LAST',
      'WIN:0,0,1,1',
      'WIN:',
      'LAYER:',
      '"',
      '"a',
      '{',
      '}',
      '(',
      ')',
      '((1)',
      '1/0',
      '0/0',
      '-1',
      '1e999',
      '1e-12',
      'C',
      'AT',
      'AXIS',
      'h=',
      'h=0',
      'h=-3',
      'sp=0',
      'n=0',
      'n=1e9',
      'k=x',
      'pat=НЕТ',
      'lw=abc',
      'color=999',
      'layer=""',
      'x=1',
      '=',
      '==',
      'LET',
      'FOR',
      'END',
      'IF',
      'ELSE',
      'DEF',
      'й',
      'А',
      '\\',
      '//',
      '/*',
      ';',
      '\t',
      '[1,2]',
      '[[',
      'cols=[1]',
      'data=[[1]]',
      'sqrt(-1)',
      'sin()',
      'foo(1)',
      'a.b',
      '__proto__',
      'constructor',
      'toString',
      '99999999999,1',
      'r=0',
      's=0',
      'w=0',
      't=0',
    ];

  for (let i = 0; i < SEEDS * 1500; i++) {
    const d = new AC.Doc();
    if (R() < 0.5) d.run('LINE 0,0 10,0\nCIRCLE 5,5 3\nRECT 0,0 9,9');
    const ls = [];
    for (let k = 0; k < 1 + R() * 3; k++)
      ls.push(
        [
          pk(names.concat(['FOR i 1 3', 'IF 1', 'DEF q a', 'LET', 'a =', 'END'])),
          ...Array.from({ length: Math.floor(R() * 5) }, () => pk(toks)),
        ].join(' '),
      );
    const c = ls.join('\n'),
      t = Date.now();
    let r;
    try {
      r = d.run(c);
    } catch (e) {
      B('ВЫЛЕТ ' + e.stack.split('\n').slice(0, 2).join(' '), c);
      continue;
    }
    const dt = Date.now() - t;
    if (dt > 1500) {
      B('МЕДЛЕННО', dt + 'мс ' + c);
    }
    if (!r.ok && /Внутренняя|undefined|is not|Cannot|NaN/.test(r.error)) B(r.error.slice(0, 140), c);
    if (r.ok && /NaN|Infinity|:null/.test(JSON.stringify(d.ents))) B('NaN/null в объектах ' + c.split(' ')[0], c);
  }
}

function brokenDxf() {
  let seed = 99 * START;
  const R = () => (seed = (seed * 16807) % 2147483647) / 2147483647,
    pk = (a) => a[Math.floor(R() * a.length)];
  const F = ['ktp-630', 'flange', 'workshop'].map((n) => {
    const d = new AC.Doc();
    d.run(fs.readFileSync(path.join(__dirname, '../examples', n + '.acs'), 'utf8'));
    return AC.toDXF(d);
  });
  for (let i = 0; i < SEEDS * 10; i++) {
    let b = Buffer.from(pk(F));
    if (R() < 0.4) b = b.subarray(0, Math.floor(R() * b.length));
    else for (let k = 0; k < 30; k++) b[Math.floor(R() * b.length)] = Math.floor(R() * 256);
    let bad = '';
    try {
      const d = AC.fromDXF(b);
      AC.toSVG(d);
      AC.toDXF(d);
      if (/NaN|:null|Infinity/.test(JSON.stringify(d.ents))) bad = 'NaN в объектах';
    } catch (e) {
      if (!(e instanceof AC.Err)) bad = e.stack.split('\n').slice(0, 2).join(' ');
    }
    if (bad) (bugs['битый DXF: ' + bad] = bugs['битый DXF: ' + bad] || []).push('серия ' + i);
  }
}

commands();
garbage();
brokenDxf();
for (const k in bugs)
  console.log(
    `${bugs[k].length} раз: ${k.slice(0, 330)}\n    ${JSON.stringify(bugs[k].sort((a, b) => a.length - b.length)[0]).slice(0, 200)}`,
  );
console.log('Видов ошибок:', Object.keys(bugs).length);
process.exit(Object.keys(bugs).length ? 1 : 0);
