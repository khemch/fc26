// The rules of the FC27 tournament, with no screen and no network: everything the page shows or refuses is worked out here,
// and test/ checks it. A "league" is { teams, draft, matches, transfers } exactly as stored on the server.
export const RULES = {
  budget: 40, maxGames: 5, minGames: 2, maxIdle: 2, maxJokers: 1, maxTransfers: 2, slots: 6, target: 7, draftSize: 10,
  players: [{ id: 'hayk', name: 'Hayk' }, { id: 'tigran', name: 'Tigran' }],
};
const SNAKE = [0, 1, 1, 0], BOTH = [0, 1];
export const picker = (n) => SNAKE[(n - 1) % 4];
export const pad = (n) => String(n).padStart(2, '0');
export const fs = (n) => String(Math.round(n * 2) / 2);
export const slugify = (n) => String(n).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);
export const playerIndex = (id) => RULES.players.findIndex((p) => p.id === id);

/** The club list with the changes made during the season (new clubs, new prices) on top. */
export function buildTeams(catalog, clubs) {
  const o = {};
  for (const [slug, name, stars, ovr, att] of catalog) o[slug] = { name, stars, ovr, att };
  for (const [slug, c] of Object.entries(clubs)) o[slug] = { ovr: 0, att: 0, ...o[slug], ...c };
  return o;
}

export function derive({ teams, draft, matches, transfers }, c = RULES) {
  const P = c.players, slots = c.slots;
  const starsNow = (s) => +teams[s]?.stars || 0;
  const priceOf = (t) => (t.price != null ? +t.price : starsNow(t.inn));
  const ms = matches.filter((m) => m?.md != null).map((m) => ({ ...m })).sort((a, b) => a.md - b.md || a.slot - b.slot);
  const trs = transfers.slice().sort((a, b) => a.window - b.window || (a.at || 0) - (b.at || 0) || a.seq - b.seq);
  const picks = draft.filter((p) => p?.n && playerIndex(p.player) >= 0).sort((a, b) => a.n - b.n);
  const dsq = BOTH.map((i) => picks.filter((p) => playerIndex(p.player) === i));
  const paid = {};
  for (const p of picks) paid[`${playerIndex(p.player)}|${p.team}`] = +p.price;
  for (const t of trs) paid[`${playerIndex(t.player)}|${t.inn}`] = priceOf(t);

  /** The squad of player i for matchday md: a Set of clubs, with the price paid for each in .price. */
  function ownedAt(i, md) {
    const s = new Set(), pr = {};
    for (const p of dsq[i]) { s.add(p.team); pr[p.team] = +p.price; }
    for (const t of trs) if (playerIndex(t.player) === i && t.window <= md) { s.delete(t.out); delete pr[t.out]; s.add(t.inn); pr[t.inn] = priceOf(t); }
    s.price = pr;
    return s;
  }

  const ts = {}, st = BOTH.map(() => ({ P: 0, W: 0, D: 0, L: 0, GF: 0, GA: 0 })), scoredGames = [], mdMap = {};
  const team = (pi, slug) => (ts[`${pi}|${slug}`] ??= { pi, slug, P: 0, W: 0, D: 0, L: 0, GF: 0, GA: 0, form: [], games: [] });
  for (const m of ms) {
    m.f = BOTH.map((i) => m.j?.[i] || m.s?.[i] || null); // who really played: the joker, or else the starter
    m.scored = m.g?.[0] != null && m.g?.[1] != null;
    const g = (mdMap[m.md] ??= { md: m.md, rows: [], scored: 0, w: [0, 0], d: 0, gf: [0, 0], pts: [0, 0] });
    g.rows.push(m);
    if (!m.scored) continue;
    m.r = BOTH.map((i) => (m.g[i] > m.g[1 - i] ? 'W' : m.g[i] < m.g[1 - i] ? 'L' : 'D'));
    scoredGames.push(m); g.scored++;
    if (m.r[0] === 'D') g.d++;
    for (const i of BOTH) {
      const r = m.r[i], gf = m.g[i], ga = m.g[1 - i], x = team(i, m.f[i]);
      for (const y of [x, st[i]]) { y.P++; y[r]++; y.GF += gf; y.GA += ga; }
      x.form.push(r); x.games.push({ md: m.md, slot: m.slot, opp: m.f[1 - i], gf, ga, r });
      g.gf[i] += gf; g.pts[i] += r === 'W' ? 3 : r === 'D' ? 1 : 0; if (r === 'W') g.w[i]++;
    }
  }
  const mds = Object.values(mdMap).sort((a, b) => a.md - b.md), mdw = [0, 0];
  let lastComplete = 0, mdt = 0, champ = null, champMd = null;
  for (const g of mds) {
    g.complete = g.scored >= slots; g.gd = g.gf[0] - g.gf[1];
    g.winner = !g.complete ? null : g.w[0] > g.w[1] ? 0 : g.w[1] > g.w[0] ? 1 : g.gd > 0 ? 0 : g.gd < 0 ? 1 : -1;
    if (!g.complete) continue;
    lastComplete = g.md;
    if (g.winner < 0) mdt++;
    else if (++mdw[g.winner] >= c.target && champ == null) { champ = g.winner; champMd = g.md; }
  }
  const window = lastComplete + 1; // the matchday now being prepared or played
  return { c, P, slots, teams, ms, trs, ownedAt, ts, st, mds, mdw, mdt, lastComplete, window, started: (mdMap[window]?.scored ?? 0) > 0, scoredGames, mdMap,
    picks, dsq, draftDone: picks.length >= 2 * c.draftSize, paid, champ, champMd, league: { teams, draft, matches, transfers } };
}

export const name = (D, s) => D.teams[s]?.name ?? (s || '—');
export const starsNow = (D, s) => +D.teams[s]?.stars || 0;
export const price = (D, set, s) => (set.price[s] != null ? set.price[s] : starsNow(D, s));
export const squadStars = (D, set) => [...set].reduce((t, s) => t + price(D, set, s), 0);
export const gamesBefore = (D, pi, slug, md) => D.scoredGames.filter((m) => m.md < md && m.f[pi] === slug).length;

/** How many matchdays in a row, ending just before md, the club was in the squad and didn't play. */
function idleBefore(D, pi, slug, md) {
  let n = 0;
  for (let k = md - 1; k >= 1; k--) {
    if (!D.ownedAt(pi, k).has(slug) || D.mdMap[k]?.rows.some((m) => m.f[pi] === slug)) break;
    n++;
  }
  return n;
}
/** Clubs that have to play in matchday md because they missed the last ones. */
export const mustPlay = (D, pi, md) => [...D.ownedAt(pi, md)].filter((s) => gamesBefore(D, pi, s, md) < D.c.maxGames && idleBefore(D, pi, s, md) >= D.c.maxIdle);
export const mustSell = (D, pi) => [...D.ownedAt(pi, Infinity)].filter((s) => gamesBefore(D, pi, s, Infinity) >= D.c.maxGames);

/** Whose draft pick it is and the most it may cost, keeping enough stars for the clubs still to come. Null when the draft is over. */
export function draftNow(D) {
  const c = D.c, n = D.picks.length + 1;
  if (n > 2 * c.draftSize) return null;
  const pi = picker(n), used = D.dsq[pi].reduce((t, p) => t + (+p.price || 0), 0), taken = new Set(D.picks.map((p) => p.team));
  const free = Object.keys(D.teams).filter((s) => !taken.has(s) && starsNow(D, s) > 0).map((s) => starsNow(D, s));
  const minP = free.length ? Math.min(...free) : 0, left = c.draftSize - D.dsq[pi].length;
  return { n, pi, used, left, minP, max: c.budget - used - minP * (left - 1) };
}

/** Every broken rule in the whole season, oldest first. Empty for a correct league. */
export function audit(D) {
  const c = D.c, out = [], sq = BOTH.map((i) => new Map(D.dsq[i].map((p) => [p.team, +p.price])));
  const sum = (m) => [...m.values()].reduce((a, b) => a + b, 0), nm = (s) => name(D, s);
  D.picks.forEach((p, k) => { if (p.n !== k + 1 || playerIndex(p.player) !== picker(p.n)) out.push(`Draft pick ${p.n} is out of order.`); });
  if (new Set(D.picks.map((p) => p.team)).size < D.picks.length) out.push('A club was drafted twice.');
  for (const i of BOTH) if (sum(sq[i]) > c.budget) out.push(`${D.P[i].name}’s draft is over ${c.budget} stars.`);
  const last = Math.max(0, ...D.mds.map((g) => g.md), ...D.trs.map((t) => t.window));
  for (let md = 1; md <= last; md++) {
    const g = D.mdMap[md], count = [0, 0], moves = D.trs.filter((t) => t.window === md);
    if (md > 1 && !D.mdMap[md - 1]?.complete) out.push(`Matchday ${md - 1} has to be finished: there are ${moves.length ? 'transfers' : 'games'} after it.`);
    for (const t of moves) {
      const i = playerIndex(t.player), who = `${D.P[i].name}, before matchday ${md}`;
      if (!sq[i].has(t.out)) out.push(`${who}: ${nm(t.out)} was sold but was not in the squad.`);
      else if (gamesBefore(D, i, t.out, md) < c.minGames) out.push(`${who}: ${nm(t.out)} was sold after fewer than ${c.minGames} games.`);
      if (gamesBefore(D, i, t.inn, md) >= c.maxGames) out.push(`${who}: ${nm(t.inn)} was signed but has no games left.`);
      sq[i].delete(t.out);
      if (sq[0].has(t.inn) || sq[1].has(t.inn)) out.push(`${who}: ${nm(t.inn)} was signed but already had an owner.`);
      sq[i].set(t.inn, t.price != null ? +t.price : starsNow(D, t.inn));
      if (sum(sq[i]) > c.budget) out.push(`${who}: the squad is over ${c.budget} stars.`);
      if (++count[i] > c.maxTransfers) out.push(`${who}: more than ${c.maxTransfers} transfers.`);
    }
    if (!g) continue;
    for (const i of BOTH) {
      const who = `${D.P[i].name}, matchday ${md}`, seen = new Set(), played = g.rows.map((m) => m.f[i]);
      for (const m of g.rows) {
        for (const s of new Set([m.s?.[i], m.j?.[i]])) if (s && !sq[i].has(s)) out.push(`${who}: ${nm(s)} is not in the squad.`);
        if (seen.has(m.f[i])) out.push(`${who}: ${nm(m.f[i])} plays twice.`);
        seen.add(m.f[i]);
        if (m.scored && gamesBefore(D, i, m.f[i], md) >= c.maxGames) out.push(`${who}: ${nm(m.f[i])} plays more than ${c.maxGames} games.`);
      }
      if (g.complete) for (const s of mustPlay(D, i, md)) if (!played.includes(s)) out.push(`${who}: ${nm(s)} had to play after missing ${c.maxIdle} matchdays.`);
    }
  }
  return out;
}
/** The rules a change would break that were fine before it. */
export function newProblems(D, change) {
  const before = new Set(audit(D));
  return audit(derive({ ...D.league, ...change }, D.c)).filter((e) => !before.has(e));
}

/* ---------- matchdays ---------- */
/** The matchday as rows of text, the way the editor holds it. */
export function rowsOf(D, md) {
  return Array.from({ length: D.slots }, (_, k) => {
    const m = D.mdMap[md]?.rows.find((r) => r.slot === k + 1);
    return { slot: k + 1, s: BOTH.map((i) => m?.s?.[i] || ''), j: BOTH.map((i) => m?.j?.[i] || ''), g: BOTH.map((i) => (m?.g?.[i] != null ? String(m.g[i]) : '')) };
  });
}
export const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
/** What the server should hold for one row, or null for an empty one. */
export const rowDoc = (md, r) => (r.s[0] && r.s[1]
  ? { md, slot: r.slot, s: [r.s[0], r.s[1]], j: [r.j[0] || null, r.j[1] || null], g: r.g[0] !== '' && r.g[1] !== '' ? [+r.g[0], +r.g[1]] : null } : null);

/** The other phone saved something while this matchday was open in the editor: take its rows, except the ones changed here too. */
export function rebase(D, d) {
  const now = rowsOf(D, d.md), clash = new Set(d.clash);
  const rows = d.rows.map((r, k) => {
    if (same(now[k], d.base[k]) || same(now[k], r)) return r;
    if (same(r, d.base[k])) return now[k];
    clash.add(r.slot);
    return r;
  });
  return { ...d, rows, base: now, clash: [...clash].filter((s) => !same(rows[s - 1], now[s - 1])) };
}

/** Problems with the matchday in the editor: { errs, warns }. It can be saved when errs is empty. */
export function checkMatchday(D, d) {
  const errs = [], warns = [], c = D.c, nm = (s) => name(D, s);
  for (const i of BOTH) {
    const own = D.ownedAt(i, d.md), seen = {}, who = D.P[i].name;
    let jokers = 0;
    for (const r of d.rows) {
      const f = r.j[i] || r.s[i];
      if (r.j[i]) jokers++;
      if (r.j[i] && !r.s[i]) errs.push(`${who}, slot ${r.slot}: pick the starter the joker replaces.`);
      for (const x of [r.s[i], r.j[i]]) {
        if (x && !own.has(x)) errs.push(`${who}, slot ${r.slot}: ${nm(x)} is not in the squad for matchday ${d.md}.`);
        if (x && gamesBefore(D, i, x, d.md) >= c.maxGames) errs.push(`${who}, slot ${r.slot}: ${nm(x)} has already played ${c.maxGames} games and cannot play again.`);
      }
      if (f && seen[f]) errs.push(`${who} plays ${nm(f)} twice (slots ${seen[f]} and ${r.slot}).`);
      else if (f) seen[f] = r.slot;
    }
    const full = d.rows.every((r) => r.s[i]);
    for (const s of mustPlay(D, i, d.md)) if (!seen[s]) (full ? errs : warns).push(`${who}: ${nm(s)} must play this matchday (missed the last ${c.maxIdle}).`);
    if (jokers > c.maxJokers) warns.push(`${who} uses ${jokers} jokers; so far the limit has been ${c.maxJokers} per matchday.`);
  }
  for (const r of d.rows) {
    const both = r.s[0] && r.s[1], g0 = r.g[0] !== '', g1 = r.g[1] !== '';
    if ((r.s[0] || r.s[1]) && !both) errs.push(`Slot ${r.slot}: both players need a starter.`);
    if (g0 !== g1) errs.push(`Slot ${r.slot}: enter both scores or neither.`);
    if ((g0 || g1) && !both) errs.push(`Slot ${r.slot}: add the teams before the score.`);
    if (r.g.some((v) => v !== '' && !/^\d{1,2}$/.test(v))) errs.push(`Slot ${r.slot}: goals must be a whole number from 0 to 99.`);
  }
  for (const s of d.clash ?? []) {
    const g = D.mdMap[d.md]?.rows.find((m) => m.slot === s);
    warns.push(`Slot ${s} was also changed on the other phone${g ? ` (${nm(g.f[0])} ${g.scored ? `${g.g[0]}–${g.g[1]}` : 'v'} ${nm(g.f[1])})` : ' (emptied)'}. Saving keeps what you see here.`);
  }
  // Changing an old matchday can break a later one: a sixth game for a club, a sale it was no longer allowed to make.
  if (!errs.length) errs.push(...newProblems(D, { matches: [...D.league.matches.filter((m) => m.md !== d.md), ...d.rows.map((r) => rowDoc(d.md, r)).filter(Boolean)] }));
  return { errs: [...new Set(errs)], warns };
}

/* ---------- transfers ---------- */
/** Why transfers are closed for now, or ''. They open when a matchday ends and close with the first score of the next one. */
export const transfersClosed = (D) => (D.champ != null ? 'The season is over.' : D.started ? `Matchday ${D.window} is being played. Transfers open again when all ${D.slots} scores are in.` : '');

/** tf = { pi, out, inn, nu, ns } from the form; inn is '__new__' for a club called nu that costs ns stars. */
export function checkTransfer(D, tf) {
  const pi = tf.pi, c = D.c, id = D.P[pi].id, own = D.ownedAt(pi, D.window), oth = D.ownedAt(1 - pi, D.window), used = squadStars(D, own), nm = (s) => name(D, s);
  const cnt = D.trs.filter((t) => t.window === D.window && t.player === id).length, closed = transfersClosed(D);
  const r = { own, oth, used, cnt, msgs: [], ok: true, after: used, price: null };
  const no = (m) => { r.ok = false; if (m) r.msgs.push(['err', m]); }, yes = (m) => r.msgs.push(['ok', m]);
  if (closed) no(closed);
  if (cnt >= c.maxTransfers) no(`${D.P[pi].name} has used ${cnt} of ${c.maxTransfers} transfers for this window.`);
  if (!tf.out || !own.has(tf.out)) no();
  else {
    const g = gamesBefore(D, pi, tf.out, D.window);
    if (g < c.minGames) no(`${nm(tf.out)} has played ${g} of ${c.minGames} games needed before it can be sold.`);
    else yes(`${nm(tf.out)} has played ${g} games, so it can be sold. It frees ${fs(price(D, own, tf.out))} stars.`);
    if (D.mdMap[D.window]?.rows.some((m) => m.s?.[pi] === tf.out || m.j?.[pi] === tf.out)) no(`${nm(tf.out)} is in the saved lineup for matchday ${D.window}. Take it out of the lineup first.`);
  }
  if (!tf.inn) no();
  else if (tf.inn === '__new__') {
    const sl = slugify(tf.nu.trim()), ns = parseFloat(tf.ns);
    if (!sl) no(); else if (D.teams[sl]) no(`${tf.nu.trim()} is already in the list. Pick it from the list instead.`);
    if (ns >= 0.5 && ns <= 5) r.price = ns; else no('Stars must be between 0.5 and 5.');
  } else {
    if (own.has(tf.inn)) no(`${nm(tf.inn)} is already in this squad.`);
    if (oth.has(tf.inn)) no(`${nm(tf.inn)} belongs to ${D.P[1 - pi].name}. It can be signed once they sell it.`);
    const g = gamesBefore(D, pi, tf.inn, D.window);
    if (g >= c.maxGames) no(`${nm(tf.inn)} has already played its ${c.maxGames} games for ${D.P[pi].name}.`);
    else if (g) yes(`${nm(tf.inn)} played ${g} of its ${c.maxGames} games for ${D.P[pi].name} before, so ${c.maxGames - g} ${c.maxGames - g === 1 ? 'is' : 'are'} left.`);
    r.price = starsNow(D, tf.inn);
  }
  if (tf.out && r.price != null) {
    r.after = used - price(D, own, tf.out) + r.price;
    if (r.after > c.budget) no(`Squad would be ${fs(r.after)} stars, over the ${c.budget} stars limit.`);
    else yes(`Squad goes from ${fs(used)} to ${fs(r.after)} of ${c.budget} stars. The new club costs ${fs(r.price)} stars, fixed while you own it.`);
  }
  return r;
}
/** Why this transfer can't be undone, or ''. */
export function undoTransferProblem(D, t) {
  if (t.window < D.window || D.champ != null) return 'That window is closed.';
  if (D.started) return transfersClosed(D);
  return newProblems(D, { transfers: D.league.transfers.filter((x) => x.id !== t.id) })[0] ?? '';
}
export const canUndoPick = (D) => D.picks.length > 0 && !D.ms.length && !D.trs.length;
