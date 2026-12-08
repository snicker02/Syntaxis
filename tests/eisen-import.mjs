// EisenScript import: scripts that run in Structure Synth must import. Run: node tests/eisen-import.mjs
import { importEisen } from '../engine/eisen-import.js';
const cases = {
  'lower case': [`r1\nrule r1 { { x 1 s .9 } r1 box }`],
  'mixed-case names': [`R1\nrule r1 { { x 1 s .9 } R1 box }`],
  'Rule keyword': [`r1\nRule r1 { { x 1 s .9 } r1 Box }`],
  'RULE keyword': [`r1\nRULE r1 { { x 1 s .9 } r1 BOX }`],
  'no spaces': [`r1\nrule r1{{x 1 s .9}r1 box}`],
  'weights + retirement': [`r1\nrule r1 maxdepth 10 > r2 { { x 1 s .9 } r1 box }\nrule r2 w 2 { sphere }`],
  'comments': [`/* rule r9 { } */\n# a comment\nr1 // start\nrule r1 { // body\n { x 1 s .9 } r1 box }`],
  '#define with GUI hint': [`#define angle 20 (float:0-90)\n#define sc 0.95\nR1\nRule R1 { { x 1 rz angle s sc } R1 Box }`, s => s.rules[0].maps[0].rz === 20 && s.rules[0].maps[0].sx === 0.95],
  'nested #define': [`#define a b\n#define b 0.9\nr1\nrule r1 { { x 1 s a } r1 box }`, s => s.rules[0].maps[0].sx === 0.9],
  'random[a,b]': [`r1\nrule r1 { { x random[0.5,1.5] s .9 } r1 box }`, s => s.rules[0].maps[0].tx >= 0.5 && s.rules[0].maps[0].tx <= 1.5],
  'hex colour line': [`{ color #FF8800 } R1\nRULE R1 { { x 1 s .9 } R1 Box }`],
  'CRLF + BOM': [`﻿r1\r\nrule r1 {\r\n { x 1 s .9 } r1 box\r\n}\r\n`],
  'unknown # command': [`#javascript foo\nr1\nrule r1 { { x 1 s .9 } r1 box }`],
};
let bad = 0;
for (const [name, [src, check]] of Object.entries(cases)) {
  try { const r = importEisen(src); if (check && !check(r.state)) throw new Error('wrong values'); console.log('ok  ', name); }
  catch (e) { bad++; console.log('FAIL', name, '—', e.message); }
}
console.log(bad ? `${bad} failed` : 'all passed'); process.exit(bad ? 1 : 0);
