// The real server on a real (in-memory) D1 database, and the page's own api.js talking to it as two phones.
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { getPlatformProxy } from 'wrangler';
import { Api } from '../public/api.js';

const PASSCODE = 'made-up-passcode';
let env, dispose, worker;
before(async () => {
  worker = (await import('./worker.js')).default;
  const p = await getPlatformProxy({ persist: false }); dispose = p.dispose;
  env = { ...p.env, PASSCODE };
  for (const f of readdirSync(new URL('../migrations/', import.meta.url)).sort()) {
    const sql = readFileSync(new URL(`../migrations/${f}`, import.meta.url), 'utf8').replace(/--.*$/gm, '');
    for (const s of sql.split(';').map((x) => x.trim()).filter(Boolean)) await env.DB.prepare(s).run();
  }
});
after(() => dispose());
beforeEach(() => env.DB.batch(['DELETE FROM docs', 'DELETE FROM log', 'DELETE FROM tries', 'UPDATE meta SET v = 1'].map((s) => env.DB.prepare(s))));

/** A phone: the page's Api with its own cookie. cut() loses the next answer after the server has done its work. */
function phone(ip = '1.1.1.1') {
  let jar = '', lose = false;
  const send = async (path, o = {}) => {
    const r = await worker.fetch(new Request(`https://fc27.test${path}`, { ...o, headers: { ...o.headers, cookie: jar, 'cf-connecting-ip': ip } }), env);
    const c = r.headers.get('set-cookie'); if (c) jar = c.split(';')[0];
    if (lose) { lose = false; throw new TypeError('network'); }
    return r;
  };
  const api = new Api(() => {});
  return { api, send, cut: () => { lose = true; }, jar: (v) => (v === undefined ? jar : (jar = v)), async do(fn) { const f = globalThis.fetch; globalThis.fetch = send; try { return await fn(api); } finally { globalThis.fetch = f; } } };
}
const code = async (p) => { try { await p; return 'ok'; } catch (e) { return e.code ?? e; } };
const signedIn = async (who, ip) => { const p = phone(ip); await p.do((a) => a.login(who, PASSCODE)); return p; };
const pick = (n, team, player = 'hayk') => ({ path: `draft/p0${n}`, data: { n, player, team, price: 4 } });
const game = (slot, g) => ({ path: `matches/md01-s${slot}`, data: { md: 1, slot, s: ['lens', 'ajax'], j: [null, null], g } });

test('nothing without the passcode', async () => {
  const p = phone();
  for (const path of ['rev', 'all', 'log', 'fc26']) assert.equal((await p.send(`/api/${path}`)).status, 401);
  assert.equal((await p.send('/api/save', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' })).status, 401);
  assert.equal(await p.do((a) => code(a.login('hayk', 'wrong'))), 'wrong');
  assert.equal(await p.do((a) => code(a.login('someone', PASSCODE))), 'refused');
  assert.equal(await p.do((a) => code(a.login('tigran', ` ${PASSCODE} `))), 'ok');
  assert.equal(p.api.who, 'tigran');
  const good = p.jar();
  for (const bad of [good.replace('tigran', 'hayk'), good.replace(/\.\d+\./, '.9999999999999.'), `${good.slice(0, -4)}AAAA`, 'fc27=tigran.9999999999999.x']) { p.jar(bad); assert.equal((await p.send('/api/rev')).status, 401); }
  p.jar(good); assert.equal((await p.send('/api/rev')).status, 200);
  env.PASSCODE = 'another-passcode'; assert.equal((await p.send('/api/rev')).status, 401, 'a new passcode signs everyone out'); env.PASSCODE = PASSCODE;
  env.PASSCODE = ''; assert.equal((await p.send('/api/rev')).status, 503); env.PASSCODE = PASSCODE;
  await p.do((a) => a.logout()); assert.equal((await p.send('/api/rev')).status, 401);
});

test('ten wrong passcodes an hour, then even the right one has to wait; signed-in phones are not affected', async () => {
  const ok = await signedIn('hayk', '9.9.9.9'), p = phone('6.6.6.6');
  for (let i = 0; i < 10; i++) assert.equal(await p.do((a) => code(a.login('hayk', `guess ${i}`))), 'wrong');
  assert.equal(await p.do((a) => code(a.login('hayk', PASSCODE))), 'wait');
  assert.equal((await ok.send('/api/rev')).status, 200);
  assert.equal(await phone('7.7.7.7').do((a) => code(a.login('hayk', PASSCODE))), 'ok');
  await env.DB.prepare('UPDATE tries SET at = at - 3700000').run();
  assert.equal(await p.do((a) => code(a.login('hayk', PASSCODE))), 'ok');
});

test('two phones drafting at the same moment: one pick is stored, the other phone is told and sees it', async () => {
  const a = await signedIn('hayk', '1'), b = await signedIn('tigran', '2');
  await a.do((x) => x.save([pick(1, 'lens')]));
  assert.equal(await b.do((x) => code(x.save([pick(1, 'ajax')]))), 'changed');
  assert.equal(b.api.docs['draft/p01'].team, 'lens');
  assert.equal(await b.do((x) => code(x.save([pick(2, 'ajax', 'tigran')]))), 'ok');
  await a.do((x) => x.pull());
  assert.deepEqual(Object.keys(a.api.docs), ['draft/p01', 'draft/p02']);
  assert.equal(a.api.rev, 3);
});

test('a save is all or nothing', async () => {
  const a = await signedIn('hayk', '1'), b = await signedIn('tigran', '2');
  await a.do((x) => x.save([game(1, [1, 0])]));
  assert.equal(await b.do((x) => code(x.save([game(2, null), game(1, [5, 5])]))), 'changed');
  assert.deepEqual(Object.keys(b.api.docs), ['matches/md01-s1']);
  assert.equal(await b.do((x) => code(x.save([game(2, null), { path: 'matches/md01-s3', data: { md: 2 } }]))), 'refused');
  await b.do((x) => x.pull());
  assert.deepEqual(Object.keys(b.api.docs), ['matches/md01-s1']);
});

test('the save arrived but its answer was lost: counted as saved, and stored once', async () => {
  const a = await signedIn('hayk', '1');
  a.cut();
  assert.equal(await a.do((x) => code(x.save([pick(1, 'lens')]))), 'ok');
  assert.equal(a.api.rev, 2);
  a.cut();
  assert.equal(await a.do((x) => code(x.save([{ path: 'draft/p01', data: null }]))), 'ok');
  assert.deepEqual(a.api.docs, {});
});

test('changes are kept with who made them and what was there before', async () => {
  const a = await signedIn('hayk', '1');
  await a.do((x) => x.save([game(1, [1, 0])])); await a.do((x) => x.save([game(1, [1, 1])])); await a.do((x) => x.save([{ path: 'matches/md01-s1', data: null }]));
  const { log } = await a.do((x) => x.call('log'));
  assert.deepEqual(log.map((l) => [l.who, l.rev, l.before?.g ?? null, l.after?.g ?? null]), [['hayk', 4, [1, 1], null], ['hayk', 3, [1, 0], [1, 1]], ['hayk', 2, null, [1, 0]]]);
});

test('only well-formed things are stored', async () => {
  const a = await signedIn('hayk', '1'), t = { window: 3, player: 'hayk', out: 'lens', inn: 'ajax', price: 4, seq: 1, note: '' };
  const bad = [
    ['draft/p21', { n: 21, player: 'hayk', team: 'lens', price: 4 }], ['draft/p02', pick(1, 'lens').data], ['draft/p01', { ...pick(1, 'lens').data, team: '<b>' }], ['draft/p01', { ...pick(1, 'lens').data, price: 4.2 }],
    ['matches/md01-s1', { ...game(1).data, g: [1, -1] }], ['matches/md01-s1', { ...game(1).data, g: ['1', 1] }], ['matches/md01-s7', { ...game(1).data, slot: 7 }], ['matches/md01-s1', { ...game(1).data, s: ['lens'] }],
    ['transfers/w03-tigran-1', t], ['transfers/w03-hayk-1', { ...t, note: 'x'.repeat(201) }], ['clubs/paok', { name: '', stars: 4 }], ['clubs/paok', {}], ['clubs/paok', 'x'], ['config/main', {}], ['__proto__', {}], ['meta', null],
  ];
  for (const [path, data] of bad) assert.equal(await a.do((x) => code(x.save([{ path, data }]))), 'refused', path);
  assert.equal(await a.do((x) => code(x.save([{ path: 'transfers/w03-hayk-1', data: { ...t, extra: 1 } }, { path: 'clubs/paok', data: { name: 'PAOK', stars: 3.5 } }]))), 'ok');
  const { at, ...rest } = a.api.docs['transfers/w03-hayk-1'];
  assert.deepEqual(rest, t); assert.ok(Math.abs(at - Date.now()) < 60_000);
  assert.equal((await a.send('/api/save', { method: 'POST', headers: { 'content-type': 'text/plain' }, body: '{}' })).status, 415, 'another site cannot post a form');
});
