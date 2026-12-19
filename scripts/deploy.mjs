// Puts the site online, or updates it. Run by .github/workflows/deploy.yml; also works on a computer with these set:
//   CLOUDFLARE_API_TOKEN, CLOUDFLARE_ACCOUNT_ID   who to deploy as
//   PASSCODE                                      the passcode the two players share (8 characters or more)
// Safe to run again at any time: it creates only what is missing and never touches the stored results.
import { execFileSync } from 'node:child_process';
import { appendFileSync, readFileSync, rmSync, writeFileSync } from 'node:fs';

const DB = 'fc27', CONFIG = 'wrangler.deploy.toml';
const fail = (msg) => { console.error(`\n${msg}`); process.exit(1); };
for (const v of ['CLOUDFLARE_API_TOKEN', 'CLOUDFLARE_ACCOUNT_ID', 'PASSCODE']) if (!process.env[v]?.trim()) fail(`${v} is not set.`);
if (process.env.PASSCODE.trim().length < 8) fail('The passcode must have at least 8 characters.');

// The passcode goes to Cloudflare through standard input only; wrangler doesn't need it in its environment.
const { PASSCODE, ...env } = process.env;
const [cmd, ...pre] = (process.env.WRANGLER ?? 'npx --no-install wrangler').split(' ');
class Stop extends Error {}
const wrangler = (args, input = '') => {
  try { return execFileSync(cmd, [...pre, ...args], { encoding: 'utf8', env, input, stdio: ['pipe', 'pipe', 'inherit'] }); } catch (e) {
    if (e.stdout) console.error(e.stdout);
    throw new Stop(`This step failed: wrangler ${args.join(' ')}`);
  }
};
const parse = (text) => JSON.parse(text.slice(text.search(/^[[{]/m)));

try {
  console.log('• Database');
  const find = () => parse(wrangler(['d1', 'list', '--json'])).find((d) => d.name === DB)?.uuid;
  let id = find();
  if (!id) { wrangler(['d1', 'create', DB]); id = find(); }
  if (!/^[0-9a-f-]{36}$/.test(id ?? '')) throw new Stop('The database could not be found or created.');
  const toml = readFileSync('wrangler.toml', 'utf8').replace(/database_id = "[^"]*"/, `database_id = "${id}"`);
  if (!toml.includes(id)) throw new Stop('wrangler.toml has no database section.');
  writeFileSync(CONFIG, toml);
  wrangler(['d1', 'migrations', 'apply', DB, '--remote', '--config', CONFIG]);

  console.log('• Site');
  const url = wrangler(['deploy', '--config', CONFIG]).match(/https:\/\/[\w.-]+\.workers\.dev/)?.[0];
  wrangler(['secret', 'put', 'PASSCODE', '--config', CONFIG], PASSCODE.trim());
  if (!url) throw new Stop('Deployed, but Cloudflare gave no workers.dev address. Open Workers & Pages in the Cloudflare dashboard once to choose your workers.dev name, then run this again.');

  console.log('• Checking the site');
  let ok = false;
  for (let i = 0; i < 12 && !ok; i++) { // a new address or secret takes a moment
    ok = await fetch(`${url}/api/rev`).then((r) => r.status === 401, () => false);
    if (!ok) await new Promise((r) => setTimeout(r, 5000));
  }
  if (!ok) throw new Stop(`Deployed to ${url}, but it doesn't answer as expected yet. Try it in a few minutes, or run this again.`);
  console.log(`\nOnline: ${url}`);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### FC27 Tournament is online\n\n${url}\n\nOpen it on both phones, choose who you are and enter the passcode.\n`);
} catch (e) {
  if (!(e instanceof Stop)) throw e;
  console.error(`\n${e.message}`); process.exitCode = 1;
} finally { rmSync(CONFIG, { force: true }); }
