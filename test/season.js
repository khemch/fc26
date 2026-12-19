// Plays made-up seasons for the tests, always within the rules.
import { CLUBS } from '../public/clubs.js';
import { buildTeams, derive, draftNow, starsNow, mustPlay, gamesBefore, checkTransfer, checkMatchday, rowsOf, rowDoc, pad } from '../public/rules.js';

export function random(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const teams = buildTeams(CLUBS, {});
export class Season {
  constructor(seed = 1) { this.rnd = random(seed); this.clock = 1; this.l = { teams, draft: [], matches: [], transfers: [] }; }
  get D() { return derive(this.l); }
  pick(list) { return list[Math.floor(this.rnd() * list.length)]; }
  draft(n = 20) {
    while (this.l.draft.length < n) {
      const D = this.D, cur = draftNow(D), taken = new Set(D.picks.map((p) => p.team));
      const team = this.pick(Object.keys(teams).filter((s) => !taken.has(s) && starsNow(D, s) <= cur.max));
      this.l.draft.push({ id: `p${pad(cur.n)}`, n: cur.n, player: D.P[cur.pi].id, team, price: starsNow(D, team), at: this.clock++ });
    }
    return this;
  }
  /** An editor with a correct lineup for the next matchday, and scores in the first `scored` games. */
  lineup(scored = 6, md = this.D.window) {
    const D = this.D, rows = rowsOf(D, md);
    for (const i of [0, 1]) {
      const must = mustPlay(D, i, md), rest = [...D.ownedAt(i, md)].filter((s) => !must.includes(s) && gamesBefore(D, i, s, md) < 5).sort(() => this.rnd() - 0.5);
      [...must, ...rest].slice(0, 6).forEach((s, k) => { rows[k].s[i] = s; });
    }
    rows.forEach((r, k) => { if (k < scored) r.g = [0, 1].map(() => String(Math.floor(this.rnd() * 5))); });
    return { md, rows, base: rowsOf(D, md), clash: [] };
  }
  save(d) { this.l = { ...this.l, matches: [...this.l.matches.filter((m) => m.md !== d.md), ...d.rows.map((r) => rowDoc(d.md, r)).filter(Boolean).map((m) => ({ ...m, id: `md${pad(m.md)}-s${m.slot}` }))] }; return this; }
  play(scored = 6) { const d = this.lineup(scored), { errs } = checkMatchday(this.D, d); if (errs.length) throw new Error(errs.join(' ')); return this.save(d); }
  /** One transfer that the form allows, if there is any. */
  transfer(pi = this.pick([0, 1])) {
    const D = this.D, own = [...D.ownedAt(pi, D.window)].sort((a, b) => gamesBefore(D, pi, b, 99) - gamesBefore(D, pi, a, 99));
    for (const out of own) for (let k = 0; k < 8; k++) {
      const inn = this.pick(Object.keys(teams)), r = checkTransfer(D, { pi, out, inn });
      if (r.ok) { const seq = r.cnt + 1, player = D.P[pi].id; this.l = { ...this.l, transfers: [...this.l.transfers, { id: `w${pad(D.window)}-${player}-${seq}`, window: D.window, player, out, inn, price: r.price, seq, note: '', at: this.clock++ }] }; return true; }
    }
    return false;
  }
}
