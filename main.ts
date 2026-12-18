// Emberfall Duel — make.fun entry hand-in program (Node 22, stdlib only).
//
// The game itself is the static site under game/ (index.html + style.css +
// ES modules in game/src/, no build step, no network). This program copies
// game/ and screenshots/ beside it into the output directory
// (MAKEFUN_OUTPUT_DIR locally, /output in the grader) and writes
// dossier.json there using buildDossier from the vendored make.fun library,
// under the scorer's caps. Run locally with:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR || '/output';

// Preflight: name screenshot problems in plain words before the dossier
// builder refuses, so a bad capture is obvious from one local run.
const shotsDir = join(here, 'screenshots');
if (existsSync(shotsDir)) {
  const shots = readdirSync(shotsDir).filter((n) => !n.startsWith('.')).sort();
  if (shots.length < 3 || shots.length > 4) {
    console.error(`main.ts: screenshots/ holds ${shots.length} files; the entry needs 3 or 4.`);
  }
  for (const name of shots) {
    const bytes = statSync(join(shotsDir, name)).size;
    if (bytes > 262144) console.error(`main.ts: screenshots/${name} is ${bytes} bytes (max 262144).`);
  }
}

// Copy the deliverables. cpSync with recursive keeps the tree byte-for-byte,
// which is what makes repeated runs produce an identical dossier.
mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

// The scorer's caps: dossier text budget, at most 4 screenshots of at most
// 256 KiB each, and the game/ tree limits (file count, total bytes, path
// length). Passing them here means a local run refuses exactly what the
// grader would refuse, before anything is submitted.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
  console.log(`main.ts: game/, screenshots/ and dossier.json written to ${out}`);
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(`main.ts: no dossier.json written: ${err.message}`);
  console.error('Fix the entry above the cap, then run again locally before submitting.');
  process.exitCode = 1;
}
