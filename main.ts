// Aurora House — Curling Club: entry builder for make.fun.
// Copies game/ and screenshots/ into the output directory and writes
// dossier.json with the vendored buildDossier. Node 22, stdlib only.
import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';

const here = dirname(fileURLToPath(import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';

function copyTree(name: string): void {
  const from = join(here, name);
  const to = join(outputDir, name);
  if (!existsSync(from)) throw new Error(`missing ${name}/ next to main.ts`);
  rmSync(to, { recursive: true, force: true });
  cpSync(from, to, { recursive: true });
}

function main(): void {
  mkdirSync(outputDir, { recursive: true });
  copyTree('game');
  copyTree('screenshots');
  try {
    const dossier = buildDossier(outputDir, {
      text_max_bytes: 163840,
      screenshots: { max: 4, max_bytes: 262144 },
      game_max_files: 993,
      game_max_bytes: 48 * 1024 * 1024,
      game_path_max_bytes: 1000,
    });
    writeFileSync(join(outputDir, 'dossier.json'), dossier);
    console.log(`Aurora House built into ${outputDir} (game/, screenshots/, dossier.json)`);
  } catch (err) {
    if (err instanceof DossierError) {
      console.error(`dossier refused${err.limit ? ` (${err.limit})` : ''}: ${err.message}`);
      process.exitCode = 1;
      return;
    }
    throw err;
  }
}

main();
