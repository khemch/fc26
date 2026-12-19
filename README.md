# FC27 Tournament

The tracker for Hayk and Tigran's EA SPORTS FC 27 league: draft, lineups, scores, transfers, squads and stats, live on both
phones. The finished FC26 season is kept at `/fc26/`.

It is a plain web page (`public/`, no build step) with a small Cloudflare Worker (`src/worker.js`) and a D1 database. Both
are within Cloudflare's free plan. One shared passcode protects everything that is stored.

## Put it online (once)

1. Make a free account at cloudflare.com. Open **Workers & Pages** once and choose your `workers.dev` name. Copy the **Account ID**.
2. Cloudflare → My Profile → API Tokens → Create Token → template **Edit Cloudflare Workers**. If the list of permissions has
   no **Account · D1 · Edit**, add it. Create the token and copy it.
3. In this repository: Settings → Secrets and variables → Actions → New repository secret, three times:
   - `CLOUDFLARE_API_TOKEN`: the token
   - `CLOUDFLARE_ACCOUNT_ID`: the account ID
   - `PASSCODE`: the passcode you two will share, at least 8 characters
4. Actions → **Test and deploy** → Run workflow. Its summary shows the address. On each phone, open it, choose who you are,
   enter the passcode, and use "Add to Home Screen".

After that every change on `main` is tested and goes online by itself. To change the passcode, change the secret and run the
workflow again; everyone has to sign in again.

## On a computer

Node 22 or newer.

```bash
npm install
echo "PASSCODE=made-up-passcode" > .dev.vars
npm run dev     # http://localhost:8791
npm test
```

## How it works

- `public/rules.js`: all rules and calculations, no screen and no network. `audit()` lists every broken rule in a season.
- `public/app.js`: draws the page. `public/api.js`: sends and receives. `public/clubs.js`: the club list.
- What is stored: `clubs/<club>` (new clubs and new prices only), `draft/pNN`, `matches/mdNN-sK`, `transfers/wNN-<player>-K`.
- Every save names the version it was based on and is all or nothing. If the other phone saved first, the page takes in that
  change, checks the rules again and only then saves; two scores for the same game are pointed out, never silently replaced.
- Every change is kept in the `log` table with who made it and the value before and after ("Recent changes" in the page).

## Backup and repair

```bash
npx wrangler d1 export fc27 --remote --output=backup.sql   # a full copy
npx wrangler d1 time-travel info fc27                      # go back to an earlier moment (Cloudflare keeps some days)
```

Club crests belong to their clubs. Font: Geist (SIL Open Font License, `public/fonts/LICENSE.txt`).
