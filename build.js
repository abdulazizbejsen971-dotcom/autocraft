/* Сборка: node build.js
   app/examples.js     примеры для окна (из папки examples)
   dist/site/          окно одной папкой, для любого хостинга
   dist/autocraft.skill скилл для Claude (обычный zip) */
'use strict';
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const ROOT = __dirname;
const DIST = path.join(ROOT, 'dist');
const ENGINE = ['font.js', 'core.js', 'cmds.js', 'lib.js', 'elec.js', 'plan.js', 'dxfbase.js', 'io.js', 'help.js'];
const EXAMPLES = {
  shop: ['Цех 48×24 м, план', 'workshop.acs'],
  flat: ['Квартира, розетки и свет', 'kvartira.acs'],
  shield: ['Щит дома с расчётом', 'shield.acs'],
  ktp: ['Подстанция 2КТП-630/10/0,4', 'ktp-630.acs'],
  flange: ['Фланец', 'flange.acs'],
};
const read = (...p) => fs.readFileSync(path.join(ROOT, ...p), 'utf8');

function examplesJs() {
  const data = {};
  for (const [key, [name, file]] of Object.entries(EXAMPLES)) data[key] = { name, code: read('examples', file) };
  return `/* Собрано из папки examples командой node build.js */\nself.ACExamples = ${JSON.stringify(data, null, 1)};\n`;
}

/* Окно: те же файлы, но в одной папке */
function site() {
  const files = {};
  files['index.html'] = read('app', 'index.html').replaceAll('src="../src/', 'src="');
  files['app.js'] = read('app', 'app.js');
  files['examples.js'] = examplesJs();
  for (const f of ENGINE) files[f] = read('src', f);
  return files;
}

/* Скилл: инструкция, движок и примеры */
function skill() {
  const files = {};
  files['SKILL.md'] = read('skill', 'SKILL.md');
  files['LICENSE'] = read('LICENSE');
  files['THIRD-PARTY.md'] = read('THIRD-PARTY.md');
  files['scripts/autocraft.js'] = read('autocraft.js');
  for (const f of ENGINE) files[`scripts/src/${f}`] = read('src', f);
  for (const [, file] of Object.values(EXAMPLES)) files[`examples/${file}`] = read('examples', file);
  files['reference/albom.md'] = read('skill', 'albom.md');
  files['scripts/album.py'] = read('skill', 'album.py');
  for (const dir of ['dom', 'ceh'])
    for (const f of fs
      .readdirSync(path.join(ROOT, 'examples', dir))
      .filter((f) => f.endsWith('.js'))
      .sort())
      files[`examples/${dir}/${f}`] = read('examples', dir, f);
  return files;
}

function crc32(buf) {
  let c = ~0;
  for (const b of buf) {
    c ^= b;
    for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1;
  }
  return ~c >>> 0;
}

function zip(files) {
  const body = [];
  const index = [];
  let offset = 0;
  for (const [name, text] of Object.entries(files)) {
    const nm = Buffer.from(name);
    const raw = Buffer.from(text);
    const data = zlib.deflateRawSync(raw, { level: 9 });
    const h = Buffer.alloc(26); // общая часть двух заголовков
    h.writeUInt16LE(20, 0);
    h.writeUInt16LE(0x800, 2); // имена в UTF-8
    h.writeUInt16LE(8, 4);
    h.writeUInt16LE(0x21, 8); // дата 1980-01-01: одинаковый код даёт одинаковый архив
    h.writeUInt32LE(crc32(raw), 10);
    h.writeUInt32LE(data.length, 14);
    h.writeUInt32LE(raw.length, 18);
    h.writeUInt16LE(nm.length, 22);
    body.push(Buffer.from('PK\x03\x04'), h, nm, data);
    const tail = Buffer.alloc(14);
    tail.writeUInt32LE(offset, 10);
    index.push(Buffer.from('PK\x01\x02\x14\x00'), h, tail, nm);
    offset += 30 + nm.length + data.length;
  }
  const dir = Buffer.concat(index);
  const end = Buffer.alloc(22);
  const n = Object.keys(files).length;
  end.write('PK\x05\x06', 0, 'latin1');
  end.writeUInt16LE(n, 8);
  end.writeUInt16LE(n, 10);
  end.writeUInt32LE(dir.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...body, dir, end]);
}

function write(dir, files) {
  for (const [name, text] of Object.entries(files)) {
    const f = path.join(dir, name);
    fs.mkdirSync(path.dirname(f), { recursive: true });
    fs.writeFileSync(f, text);
  }
}

module.exports = { examplesJs, site, skill, zip };

if (require.main === module) {
  fs.rmSync(DIST, { recursive: true, force: true });
  fs.writeFileSync(path.join(ROOT, 'app', 'examples.js'), examplesJs());
  write(path.join(DIST, 'site'), site());
  fs.writeFileSync(path.join(DIST, 'autocraft.skill'), zip(skill()));
  console.log('Готово: app/examples.js, dist/site, dist/autocraft.skill');
}
