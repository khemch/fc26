// FC27 tracker server: Cloudflare Worker + D1. The page itself comes from public/; everything under /api needs a sign-in
// with the shared passcode (secret PASSCODE). The rules of the game are checked in the page (public/rules.js); what matters
// here is that a save is all-or-nothing and only goes through if nothing changed since the phone last looked.
import fc26 from './fc26.json';

const PLAYERS = ['hayk', 'tigran'], HOUR = 3_600_000, SESSION = 180 * 24 * HOUR;
const json = (o, status = 200, headers = {}) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...headers } });
const enc = new TextEncoder();

/* ---------- sign-in: a signed cookie. A new passcode signs everyone out. ---------- */
const keyOf = (passcode) => crypto.subtle.importKey('raw', enc.encode(`fc27-session:${passcode}`), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64 = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
async function samePasscode(a, b) {
  const [x, y] = (await Promise.all([a, b].map((s) => crypto.subtle.digest('SHA-256', enc.encode(s))))).map((h) => new Uint8Array(h));
  return x.reduce((d, v, i) => d | (v ^ y[i]), 0) === 0;
}
const cookie = (value, seconds) => `fc27=${value}; Path=/api; Max-Age=${seconds}; HttpOnly; Secure; SameSite=Strict`;
async function whoIs(req, env) {
  const [, who, exp, sig] = /(?:^|;\s*)fc27=(\w+)\.(\d+)\.([\w-]+)/.exec(req.headers.get('cookie') ?? '') ?? [];
  if (!PLAYERS.includes(who) || +exp < Date.now()) return null;
  try { return (await crypto.subtle.verify('HMAC', await keyOf(env.PASSCODE), unb64(sig), enc.encode(`${who}.${exp}`))) ? who : null; } catch { return null; }
}
async function login(req, env) {
  const { who, passcode } = await body(req), now = Date.now(), ip = req.headers.get('cf-connecting-ip') ?? 'local';
  if (!PLAYERS.includes(who) || typeof passcode !== 'string' || passcode.length > 200) throw new Refused(400, 'bad request');
  const t = await env.DB.prepare('SELECT COUNT(*) AS everyone, COALESCE(SUM(ip = ?1), 0) AS here FROM tries WHERE at > ?2').bind(ip, now - HOUR).first();
  if (t.here >= 10 || t.everyone >= 100) throw new Refused(429, 'too many tries');
  if (!(await samePasscode(passcode.trim(), env.PASSCODE))) {
    await env.DB.batch([env.DB.prepare('DELETE FROM tries WHERE at <= ?1').bind(now - HOUR), env.DB.prepare('INSERT INTO tries (at, ip) VALUES (?1, ?2)').bind(now, ip)]);
    throw new Refused(403, 'wrong passcode');
  }
  const head = `${who}.${now + SESSION}`, sig = await crypto.subtle.sign('HMAC', await keyOf(env.PASSCODE), enc.encode(head));
  return json({ who }, 200, { 'set-cookie': cookie(`${head}.${b64(sig)}`, SESSION / 1000) });
}

/* ---------- what may be stored ---------- */
const PATH = /^(?:(clubs)\/[a-z0-9][a-z0-9-]{0,59}|(draft)\/p(?:0[1-9]|1\d|20)|(matches)\/md\d\d-s[1-6]|(transfers)\/w\d\d-(?:hayk|tigran)-[1-4])$/;
const int = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
const club = (v) => typeof v === 'string' && /^[a-z0-9][a-z0-9-]{0,59}$/.test(v);
const stars = (v) => typeof v === 'number' && v >= 0.5 && v <= 5 && Number.isInteger(v * 2);
const text = (v, max) => typeof v === 'string' && v.length <= max;
const pair = (v, ok) => Array.isArray(v) && v.length === 2 && v.every(ok);
const two = (n) => String(n).padStart(2, '0');
// Each gives back only the known fields, or false. `path` must say the same as the fields.
const SHAPE = {
  clubs: (d) => stars(d.stars) && (d.name === undefined || (text(d.name, 60) && d.name.trim() !== '')) && { ...(d.name === undefined ? {} : { name: d.name }), stars: d.stars },
  draft: (d, path, at) => int(d.n, 1, 20) && PLAYERS.includes(d.player) && club(d.team) && stars(d.price) && path === `draft/p${two(d.n)}` && { n: d.n, player: d.player, team: d.team, price: d.price, at },
  matches: (d, path) => int(d.md, 1, 99) && int(d.slot, 1, 6) && pair(d.s, club) && pair(d.j, (v) => v === null || club(v)) && (d.g === null || pair(d.g, (v) => int(v, 0, 99)))
    && path === `matches/md${two(d.md)}-s${d.slot}` && { md: d.md, slot: d.slot, s: d.s, j: d.j, g: d.g },
  transfers: (d, path, at) => int(d.window, 1, 99) && PLAYERS.includes(d.player) && club(d.out) && club(d.inn) && stars(d.price) && int(d.seq, 1, 4) && text(d.note, 200)
    && path === `transfers/w${two(d.window)}-${d.player}-${d.seq}` && { window: d.window, player: d.player, out: d.out, inn: d.inn, price: d.price, seq: d.seq, note: d.note, at },
};

class Refused extends Error { constructor(status, message) { super(message); this.status = status; } }
async function body(req) {
  if (!req.headers.get('content-type')?.startsWith('application/json')) throw new Refused(415, 'json only');
  const t = await req.text();
  if (t.length > 20_000) throw new Refused(413, 'too large');
  try { const o = JSON.parse(t); if (o && typeof o === 'object') return o; } catch { /* below */ }
  throw new Refused(400, 'bad json');
}
const rev = async (env) => (await env.DB.prepare("SELECT v FROM meta WHERE k = 'rev'").first()).v;

async function save(req, env, who) {
  const { rev: seen, writes } = await body(req), at = Date.now(), docs = {};
  if (!int(seen, 1, 1e9) || !Array.isArray(writes) || !writes.length || writes.length > 12) throw new Refused(400, 'bad request');
  const steps = [env.DB.prepare("UPDATE meta SET v = CASE WHEN v = ?1 THEN v + 1 END WHERE k = 'rev'").bind(seen)];
  for (const w of writes) {
    const kind = PATH.exec(w?.path ?? '')?.slice(1).find(Boolean);
    const data = kind && (w.data === null ? null : typeof w.data === 'object' && SHAPE[kind](w.data, w.path, at));
    if (!kind || data === false || data === undefined || w.path in docs) throw new Refused(400, 'bad request');
    docs[w.path] = data;
    const after = data && JSON.stringify(data);
    steps.push(env.DB.prepare('INSERT INTO log (at, who, rev, path, before, after) VALUES (?1, ?2, ?3, ?4, (SELECT data FROM docs WHERE path = ?4), ?5)').bind(at, who, seen + 1, w.path, after));
    steps.push(data ? env.DB.prepare('INSERT INTO docs (path, data) VALUES (?1, ?2) ON CONFLICT(path) DO UPDATE SET data = ?2').bind(w.path, after) : env.DB.prepare('DELETE FROM docs WHERE path = ?1').bind(w.path));
  }
  try { await env.DB.batch(steps); } catch (e) {
    if (/NOT NULL constraint failed: meta\.v/.test(String(e))) throw new Refused(409, 'changed meanwhile');
    throw e;
  }
  return json({ rev: seen + 1, docs });
}

async function api(req, env, route) {
  if (!env.PASSCODE || env.PASSCODE.length < 8) throw new Refused(503, 'the passcode is not set up');
  if (route === 'POST /api/login') return login(req, env);
  if (route === 'POST /api/logout') return json({}, 200, { 'set-cookie': cookie('', 0) });
  const who = await whoIs(req, env);
  if (!who) throw new Refused(401, 'sign in');
  switch (route) {
    case 'GET /api/rev': return json({ rev: await rev(env) });
    case 'GET /api/all': {
      const [r, rows] = await env.DB.batch([env.DB.prepare("SELECT v FROM meta WHERE k = 'rev'"), env.DB.prepare('SELECT path, data FROM docs')]);
      return json({ who, rev: r.results[0].v, docs: Object.fromEntries(rows.results.map((d) => [d.path, JSON.parse(d.data)])) });
    }
    case 'GET /api/log': {
      const rows = await env.DB.prepare('SELECT at, who, rev, path, before, after FROM log ORDER BY id DESC LIMIT 60').all();
      return json({ log: rows.results.map((l) => ({ ...l, before: JSON.parse(l.before), after: JSON.parse(l.after) })) });
    }
    case 'GET /api/fc26': return json(fc26);
    case 'POST /api/save': return save(req, env, who);
    default: throw new Refused(404, 'not found');
  }
}

export default {
  async fetch(req, env) {
    const { pathname } = new URL(req.url);
    if (!pathname.startsWith('/api/')) return env.ASSETS.fetch(req);
    try { return await api(req, env, `${req.method} ${pathname}`); } catch (e) {
      if (e instanceof Refused) return json({ error: e.message }, e.status);
      console.error(e);
      return json({ error: 'server error' }, 500);
    }
  },
};
