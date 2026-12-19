// Node needs an import attribute for JSON that the Worker build doesn't; this loads the server with it added.
import { readFileSync } from 'node:fs';
const src = readFileSync(new URL('../src/worker.js', import.meta.url), 'utf8'), data = readFileSync(new URL('../src/fc26.json', import.meta.url), 'utf8');
const code = src.replace("import fc26 from './fc26.json';", `const fc26 = ${data};`);
if (code === src) throw new Error('src/worker.js no longer imports fc26.json the way this file expects');
export default (await import(`data:text/javascript;base64,${Buffer.from(code).toString('base64')}`)).default;
