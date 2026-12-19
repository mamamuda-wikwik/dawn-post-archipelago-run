// Dawn Post — Archipelago Run: entrypoint for the make.fun dossier.
// Copies the playable game and its screenshots into the output directory,
// then writes dossier.json through the vendored makefun-game helper.
import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const here = dirname(fileURLToPath(import.meta.url));

// The grader may run us from a read-only cwd with no environment set, so the
// fallback chain must always land somewhere writable — never the cwd itself.
function pickOutputDir(): string {
  const fromEnv = process.env.MAKEFUN_OUTPUT_DIR;
  if (fromEnv && fromEnv.trim().length > 0) return fromEnv;
  if (existsSync('/output')) return '/output';
  return join(tmpdir(), 'dawn-post-output');
}

const out = pickOutputDir();
mkdirSync(out, { recursive: true });

for (const part of ['game', 'screenshots']) {
  const src = join(here, part);
  if (!existsSync(src)) {
    console.error(`main.ts: missing ${part}/ next to main.ts`);
    process.exit(1);
  }
  cpSync(src, join(out, part), { recursive: true });
}

// The competition's dossier caps: bounded text, at most four screenshots of
// at most 256 KiB each, and generous ceilings for the static game tree.
const caps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  // buildDossier returns the dossier as canonical JSON text, ready to write.
  const dossier = buildDossier(out, caps);
  writeFileSync(join(out, 'dossier.json'), dossier);
  console.log(`dawn-post: dossier.json written to ${out}`);
} catch (err) {
  console.error(`main.ts: no dossier.json written: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
}
