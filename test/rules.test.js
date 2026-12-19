import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CLUBS, CRESTS } from '../public/clubs.js';
import { RULES, buildTeams, derive, audit, squadStars, checkMatchday, checkTransfer, transfersClosed, undoTransferProblem, canUndoPick, mustPlay, mustSell, gamesBefore, rebase, rowsOf, slugify, draftNow } from '../public/rules.js';
import { Season } from './season.js';

const has = (msgs, re) => assert.ok(msgs.some((m) => re.test(Array.isArray(m) ? m[1] : m)), `${re} not in:\n${msgs.join('\n')}`);

test('club list: ids are unique and usable, stars are half steps, every crest has a file', () => {
  assert.equal(new Set(CLUBS.map((c) => c[0])).size, CLUBS.length);
  for (const [id, , stars] of CLUBS) { assert.match(id, /^[a-z0-9][a-z0-9-]{0,59}$/); assert.ok(stars >= 0.5 && stars <= 5 && Number.isInteger(stars * 2)); }
  for (const id of CRESTS) { assert.ok(CLUBS.some((c) => c[0] === id), id); assert.ok(readFileSync(new URL(`../public/crests/${id}.png`, import.meta.url)).length > 500); }
  assert.equal(slugify('Beşiktaş JK'), 'besiktas-jk');
});

test('the finished FC26 season adds up to its known result', () => {
  const s = JSON.parse(readFileSync(new URL('../src/fc26.json', import.meta.url)));
  const D = derive({ teams: s.teams, draft: [], matches: Object.values(s.matches), transfers: Object.values(s.transfers) });
  assert.deepEqual(D.st.map((x) => [x.W, x.D, x.L, x.GF, x.GA]), [[22, 9, 35, 249, 276], [35, 9, 22, 276, 249]]);
  assert.deepEqual(D.mdw, [5, 6]);
});

test('hundreds of made-up seasons: everything the page allows is within the rules, up to a champion', () => {
  for (let seed = 1; seed <= 150; seed++) {
    const s = new Season(seed).draft();
    for (let md = 1; md <= 20 && s.D.champ == null; md++) {
      for (let k = 0; k < 4; k++) s.transfer(k % 2);
      s.play(3); s.save({ ...s.lineup(6), rows: rowsOf(s.D, md).map((r) => ({ ...r, g: r.g[0] === '' ? ['2', '1'] : r.g })) });
    }
    const D = s.D;
    assert.deepEqual(audit(D), [], `seed ${seed}`);
    assert.ok(D.champ != null || D.mdt > 5 || D.mds.length === 20, `seed ${seed}`);
    for (const i of [0, 1]) assert.ok(squadStars(D, D.ownedAt(i, Infinity)) <= RULES.budget && D.ownedAt(i, Infinity).size === 10);
  }
});

test('draft: snake order, and enough stars always stay for the clubs to come', () => {
  const s = new Season(5).draft(19);
  assert.equal(s.l.draft.map((p) => p.player[0]).join(''), 'htthhtthhtthhtthhtt');
  const cur = draftNow(s.D);
  assert.deepEqual([cur.n, cur.pi, cur.left], [20, 0, 1]);
  assert.ok(cur.max >= 3.5);
  s.draft();
  assert.equal(draftNow(s.D), null);
  assert.ok(canUndoPick(s.D), 'the last pick can still be undone before the first game');
  assert.ok(!canUndoPick(s.play(0).D));
});

test('transfers close with the first score of a matchday and open again after the last one', () => {
  const s = new Season(7).draft().play().play();
  assert.equal(transfersClosed(s.D), '');
  assert.ok(s.transfer(0));
  const t = s.l.transfers[0];
  assert.equal(undoTransferProblem(s.D, t), '');
  s.play(1);
  assert.match(transfersClosed(s.D), /Matchday 3 is being played/);
  has(checkTransfer(s.D, { pi: 1, out: '', inn: '' }).msgs, /Matchday 3 is being played/);
  assert.match(undoTransferProblem(s.D, t), /being played/);
  s.save({ md: 3, rows: rowsOf(s.D, 3).map((r) => ({ ...r, g: ['1', '0'] })) });
  assert.equal(transfersClosed(s.D), '');
  assert.match(undoTransferProblem(s.D, t), /closed/);
});

test('a club in the saved lineup of the next matchday cannot be sold until it is taken out', () => {
  const s = new Season(9).draft().play().play();
  s.play(0);
  const D = s.D, out = D.mdMap[3].rows.map((m) => m.s[0]).find((x) => gamesBefore(D, 0, x, 3) >= 2);
  has(checkTransfer(D, { pi: 0, out, inn: '' }).msgs, /saved lineup for matchday 3/);
});

test('after five games a club cannot play, must be sold and cannot come back to the same player', () => {
  const s = new Season(11).draft(), club = [...s.D.ownedAt(0, 1)][0];
  while (gamesBefore(s.D, 0, club, 99) < 5) {
    const d = s.lineup();
    if (!d.rows.some((r) => r.s[0] === club)) { const must = mustPlay(s.D, 0, d.md); d.rows.find((r) => !must.includes(r.s[0])).s[0] = club; }
    assert.deepEqual(checkMatchday(s.D, d).errs, []);
    s.save(d);
  }
  let D = s.D;
  assert.ok(mustSell(D, 0).includes(club));
  const d = s.lineup(); d.rows[0].s[0] = club;
  has(checkMatchday(D, d).errs, /already played 5 games/);
  const cheap = CLUBS.filter((c) => c[2] === 3.5 && !D.ownedAt(0, 99).has(c[0]) && !D.ownedAt(1, 99).has(c[0]));
  assert.ok(checkTransfer(D, { pi: 0, out: club, inn: cheap[0][0] }).ok);
  s.l.transfers = [{ id: 'a', window: D.window, player: 'hayk', out: club, inn: cheap[0][0], price: 3.5, seq: 1, at: 1 }];
  D = s.D;
  const other = [...D.ownedAt(0, 99)].find((x) => gamesBefore(D, 0, x, 99) >= 2);
  has(checkTransfer(D, { pi: 0, out: other, inn: club }).msgs, /already played its 5 games/);
  const sold = [...D.ownedAt(1, 99)].find((x) => gamesBefore(D, 1, x, 99) >= 2);
  assert.ok(!checkTransfer(D, { pi: 1, out: sold, inn: club }).msgs.some((m) => /5 games/.test(m[1])), 'the other player may sign it');
});

test('undoing a sale is refused when the other player already signed that club', () => {
  const s = new Season(13).draft().play().play(), D = s.D;
  const pick = (i) => [...D.ownedAt(i, 3)].filter((x) => gamesBefore(D, i, x, 3) >= 2).sort((a, b) => D.ownedAt(i, 3).price[a] - D.ownedAt(i, 3).price[b]);
  const a = pick(0)[0], b = pick(1).at(-1), free = CLUBS.filter((c) => c[2] === 3.5 && !D.ownedAt(0, 9).has(c[0]) && !D.ownedAt(1, 9).has(c[0]))[0][0];
  s.l.transfers = [{ id: 'x', window: 3, player: 'hayk', out: a, inn: free, price: 3.5, seq: 1, at: 1 }, { id: 'y', window: 3, player: 'tigran', out: b, inn: a, price: 3.5, seq: 1, at: 2 }];
  assert.deepEqual(audit(s.D), []);
  assert.match(undoTransferProblem(s.D, s.l.transfers[0]), /owner|not in the squad/);
  assert.equal(undoTransferProblem(s.D, s.l.transfers[1]), '');
});

test('changing an old matchday is refused when it breaks a later one', () => {
  const s = new Season(15).draft().play().play();
  s.transfer(0); const sold = s.l.transfers[0].out;
  s.play();
  const rows = rowsOf(s.D, 1), row = rows.find((r) => r.s[0] === sold), bench = [...s.D.ownedAt(0, 1)].find((x) => !rows.some((r) => r.s[0] === x));
  const d = { md: 1, rows, base: rowsOf(s.D, 1), clash: [] };
  assert.deepEqual(checkMatchday(s.D, d).errs, []);
  const g = row.g; row.g = ['', ''];
  has(checkMatchday(s.D, d).errs, /Matchday 1 has to be finished/);
  row.g = g; row.s[0] = bench;
  assert.ok(gamesBefore(s.D, 0, sold, 3) === 2 && checkMatchday(s.D, d).errs.length, 'the sold club would be left with one game');
});

test('lineups: what is missing or wrong is named', () => {
  const s = new Season(17).draft(), d = s.lineup(0);
  d.rows[0].g = ['2', '']; d.rows[1].g = ['x', '1']; d.rows[2].s[1] = ''; d.rows[3].s[0] = d.rows[4].s[0]; d.rows[5].s[0] = 'psg-not-mine';
  const { errs } = checkMatchday(s.D, d);
  for (const re of [/enter both scores/, /whole number/, /both players need a starter/, /twice/, /not in the squad/]) has(errs, re);
});

test('two phones in one matchday: different games come together, the same game is pointed out', () => {
  const s = new Season(19).draft().play(0), mine = { md: 1, rows: rowsOf(s.D, 1), base: rowsOf(s.D, 1), clash: [] };
  mine.rows[0].g = ['3', '1'];
  const theirs = { md: 1, rows: rowsOf(s.D, 1) }; theirs.rows[1].g = ['0', '2'];
  s.save(theirs);
  let d = rebase(s.D, mine);
  assert.deepEqual([d.rows[0].g, d.rows[1].g, d.clash], [['3', '1'], ['0', '2'], []]);
  theirs.rows[0].g = ['3', '2']; s.save(theirs);
  d = rebase(s.D, d);
  assert.deepEqual([d.rows[0].g, d.clash], [['3', '1'], [1]]);
  const r = checkMatchday(s.D, d);
  assert.deepEqual(r.errs, []);
  has(r.warns, /Slot 1 was also changed on the other phone.*3–2/);
  d.rows[0].g = ['3', '2'];
  assert.deepEqual(rebase(s.D, d).clash, []);
});

test('season: seven matchdays make a champion and close transfers', () => {
  const s = new Season(21).draft();
  for (let k = 0; k < 7; k++) { for (const i of [0, 1, 0, 1]) s.transfer(i); const d = s.lineup(); d.rows.forEach((r) => { r.g = ['1', '0']; }); s.save(d); }
  assert.deepEqual([s.D.champ, s.D.champMd, transfersClosed(s.D)], [0, 7, 'The season is over.']);
});

test('a new price counts for the next buyer, not for the owner', () => {
  const s = new Season(23).draft(), club = [...s.D.ownedAt(0, 1)][0], was = s.D.ownedAt(0, 1).price[club];
  s.l = { ...s.l, teams: buildTeams(CLUBS, { [club]: { stars: 0.5 }, paok: { name: 'PAOK', stars: 3 } }) };
  assert.equal(s.D.ownedAt(0, 1).price[club], was);
  assert.equal(s.D.teams[club].name, CLUBS.find((c) => c[0] === club)[1]);
  assert.deepEqual(s.D.teams.paok, { ovr: 0, att: 0, name: 'PAOK', stars: 3 });
});
