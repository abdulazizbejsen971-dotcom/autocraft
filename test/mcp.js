/* Проверка сервера для нейронки: каждый инструмент, ошибки в запросах, выход за рабочую папку */
'use strict';
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'autocraft-'));
const root = path.join(tmp, 'root');
const outside = path.join(tmp, 'outside');
fs.mkdirSync(outside);
fs.writeFileSync(path.join(outside, 'secret.acs'), 'секрет');
fs.mkdirSync(root);
let links = true;
try {
  fs.symlinkSync(outside, path.join(root, 'link'), 'junction');
} catch {
  links = false; // система не даёт делать ссылки
}

const p = spawn(process.execPath, [path.join(__dirname, '../autocraft.js'), 'mcp', '--root', root]);
const wait = {};
let id = 0;
let buf = '';
let ok = 0;
let bad = 0;
p.stdout.on('data', (d) => {
  buf += d;
  for (let i; (i = buf.indexOf('\n')) >= 0; buf = buf.slice(i + 1)) {
    const m = JSON.parse(buf.slice(0, i));
    if (wait[m.id]) wait[m.id](m);
  }
});
const ask = (method, params) =>
  new Promise((done) => {
    wait[++id] = done;
    p.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n');
  });
async function call(name, args) {
  const r = await ask('tools/call', { name, arguments: args });
  if (r.error) return 'ОШИБКА: ' + r.error.message;
  return r.result.content.map((c) => (c.type === 'text' ? c.text : `[${c.mimeType}]`)).join('\n');
}
function check(what, got, want) {
  if (want.test(got)) return ok++;
  bad++;
  console.log(`✗ ${what}: ${String(got).slice(0, 200)}`);
}

(async () => {
  check('запуск', JSON.stringify(await ask('initialize', { protocolVersion: '2025-06-18' })), /autocraft/);
  check('список', JSON.stringify(await ask('tools/list', {})), /"run".*"view".*"files"/);
  check('черчение', await call('run', { code: 'SHEET A4\nRECT 40,100 90,150' }), /добавлено 2/);
  check('картинка', await call('view', {}), /image\/png/);
  check('перечень', await call('list', {}), /полилиния/);
  check('сохранение', await call('files', { save: ['a.dxf', 'b.pdf'] }), /a\.dxf[\s\S]*b\.pdf/);
  check('открытие', await call('files', { open: 'a.dxf' }), /Объектов: 2/);
  check('отмена', await call('undo', {}), /./);
  check('ошибка в команде', await call('run', { code: 'LINE 0,0' }), /ОШИБКА: строка 1/);
  check('пустой запуск', await call('run', {}), /Нужен параметр code/);
  check('чужой инструмент', await call('нет', {}), /Нет инструмента/);
  check('справка', await call('help', { topic: 'WALL' }), /стена/);
  for (const f of ['../x.dxf', path.join(outside, 'x.dxf')])
    check('выход ' + f, await call('files', { save: [f] }), /вне рабочей папки/);
  if (links) {
    check('запись через ссылку', await call('files', { save: ['link/x.dxf'] }), /вне рабочей папки/);
    check('чтение через ссылку', await call('files', { open: 'link/secret.acs' }), /вне рабочей папки/);
  }
  check('за папкой пусто', fs.readdirSync(outside).join(), /^secret\.acs$/);
  p.stdin.write('{битый запрос\n');
  check('жив после мусора', JSON.stringify(await ask('ping', {})), /result/);
  p.kill();
  fs.rmSync(tmp, { recursive: true, force: true });
  console.log(`Сервер: прошло ${ok}, упало ${bad}`);
  process.exit(bad ? 1 : 0);
})();
setTimeout(() => {
  console.log('✗ сервер не ответил за 30 секунд');
  p.kill();
  process.exit(1);
}, 30000).unref();
