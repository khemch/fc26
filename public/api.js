// Talks to the server and keeps a copy of everything stored. One number, rev, says whether the copy is current.
const strip = (d) => { if (!d) return null; const { at, ...rest } = d; return rest; }; // the server sets the time
const alike = (a, b) => { const c = (v) => JSON.stringify(v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, v[k]])) : v); return c(strip(a)) === c(strip(b)); };
export class ApiError extends Error { constructor(code) { super(code); this.code = code; } }

export class Api {
  who = null; rev = 0; docs = {}; online = true;
  /** onChange() after every change of who, docs or online. */
  constructor(onChange) { this.onChange = onChange; }

  async call(path, data) {
    let res;
    try { res = await fetch(`/api/${path}`, data === undefined ? {} : { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(data) }); } catch { this.setOnline(false); throw new ApiError('offline'); }
    this.setOnline(res.status < 500 || res.status === 503);
    if (res.status === 401 && path !== 'login') { this.who = null; this.onChange(); }
    if (!res.ok) throw new ApiError({ 401: 'signed-out', 403: 'wrong', 409: 'changed', 429: 'wait', 503: 'setup' }[res.status] ?? (res.status < 500 ? 'refused' : 'offline'));
    return res.json();
  }
  setOnline(v) { if (v !== this.online) { this.online = v; this.onChange(); } }

  async pull() { const r = await this.call('all'); Object.assign(this, { who: r.who, rev: r.rev, docs: r.docs }); this.onChange(); }
  async login(who, passcode) { await this.call('login', { who, passcode }); await this.pull(); }
  async logout() { await this.call('logout', {}); this.who = null; this.docs = {}; this.rev = 0; this.onChange(); }

  /** Saves all of writes ({ path, data }, data null to remove) or none. Throws 'changed' if the other phone saved first. */
  async save(writes) {
    const done = () => writes.every((w) => alike(this.docs[w.path] ?? null, w.data));
    try {
      const r = await this.call('save', { rev: this.rev, writes });
      if (r.rev > this.rev) { this.rev = r.rev; this.docs = { ...this.docs, ...r.docs }; for (const p in r.docs) if (!r.docs[p]) delete this.docs[p]; }
    } catch (e) {
      if (e.code !== 'changed' && e.code !== 'offline') throw e;
      // Either the other phone was first, or our save arrived and only its answer was lost. The current state tells.
      try { await this.pull(); } catch { throw e; }
      if (!done()) throw e;
    }
    this.onChange();
  }

  /** Looks for news every few seconds while the page is on screen. */
  watch(ms = 4000) {
    const look = async () => { if (document.hidden || !this.who) return; try { if ((await this.call('rev')).rev !== this.rev) await this.pull(); } catch { /* shown as offline */ } };
    setInterval(look, ms);
    document.addEventListener('visibilitychange', look);
    window.addEventListener('online', look);
  }
}
