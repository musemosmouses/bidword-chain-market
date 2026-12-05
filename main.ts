// main.ts — hand-in program for BIDWORD v2 (Chain Market).
// Copies game/ and screenshots/ into the output directory and writes the
// dossier from the house library. Deterministic, stdlib only, no network.
// The output directory is never deleted: the grader owns it, and removing
// it fails on the read-only grading filesystem.
import { mkdirSync, cpSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { buildDossier } from './vendor/makefun-game.ts';

// Files whose name starts with a dot never reach the output tree: the
// grader rejects dotfiles in the output, while the repo still needs its
// .gitkeep placeholders to keep empty folders on GitHub.
function skipDotfiles(src: string): boolean {
  const base = src.split('/').pop() ?? '';
  return !base.startsWith('.');
}

// The repo root is the directory holding this file: `new URL('.', ...)`
// already resolves to it, so no dirname call — dirname would climb one
// level too high and the game/ copy would fail with ENOENT.
const repoRoot = fileURLToPath(new URL('.', import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';

// Caps from the bounty gate (competition.yaml / RULES.txt): source text
// 163840 bytes, at most 4 screenshots of 256 KiB each, game under 993
// files / 48 MiB / 1000-byte paths. buildDossier enforces them and throws
// DossierError when the entry breaks one.
const caps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 48 * 1024 * 1024,
  game_path_max_bytes: 1000
};

mkdirSync(outDir, { recursive: true });
cpSync(join(repoRoot, 'game'), join(outDir, 'game'), {
  recursive: true,
  filter: skipDotfiles
});
cpSync(join(repoRoot, 'screenshots'), join(outDir, 'screenshots'), {
  recursive: true,
  filter: skipDotfiles
});
const dossier = buildDossier(outDir, caps);
writeFileSync(join(outDir, 'dossier.json'), dossier);
console.log('wrote ' + join(outDir, 'dossier.json') + ' (' + dossier.length + ' bytes)');
