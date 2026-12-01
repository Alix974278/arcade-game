// Starfall Defender — entrypoint for the make.fun "best arcade game" bounty.
//
// What this program does, in order:
//   1. copies game/ and screenshots/ from beside this file into the output
//      directory (MAKEFUN_OUTPUT_DIR, or /output inside the grader);
//   2. asks the vendored make.fun library to build the dossier for that
//      directory and writes it as dossier.json;
//   3. if the library refuses the entry, prints every reason it can find
//      by walking the output tree itself, and exits with code 1.
//
// Node 22, standard library only. The game itself is plain static files
// under game/ (index.html at its root); nothing here fetches anything.

import { closeSync, cpSync, existsSync, lstatSync, mkdirSync, openSync, readSync, readdirSync, writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';
import type { DossierCaps } from './vendor/makefun-game.ts';

// The scorer's caps for this bounty: only text_max_bytes shapes the
// dossier's bytes; the rest refuse an entry the scorer would refuse.
const CAPS: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

const INDEX_MAX_BYTES = 1024 * 1024;
const PNG_SIG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const JPEG_SIG = [0xff, 0xd8, 0xff];
const SHOT_NAME = /^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/;

main();

function main(): void {
  const repoRoot = fileURLToPath(new URL('.', import.meta.url));
  const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

  // Never stage the entry inside itself: an output directory under the
  // repo would make cpSync copy game/ into its own destination (or, when
  // it sits under game/, recurse without end) and would leak the staged
  // copy back into the next run's game tree.
  if (isInside(repoRoot, outDir)) {
    console.error(
      `main.ts: MAKEFUN_OUTPUT_DIR ${outDir} is inside the repository ${repoRoot}; ` +
        'point it somewhere outside the repo (for a local run, /tmp/...).',
    );
    process.exitCode = 1;
    return;
  }

  // Check the screenshots before anything is copied: a file that is not
  // a PNG or JPEG would be refused by buildDossier anyway, so fail here
  // with the names instead of staging a broken entry first.
  const badShots = badScreenshots(join(repoRoot, 'screenshots'));
  if (badShots.length > 0) {
    console.error(
      'main.ts: screenshots/ holds files that are neither PNG nor JPEG:\n' +
        badShots.map((name) => `  screenshots/${name}`).join('\n'),
    );
    process.exitCode = 1;
    return;
  }

  // Stage the entry: the game tree, then the screenshots beside it.
  mkdirSync(outDir, { recursive: true });
  cpSync(join(repoRoot, 'game'), join(outDir, 'game'), { recursive: true });
  mkdirSync(join(outDir, 'screenshots'), { recursive: true });
  if (existsSync(join(repoRoot, 'screenshots'))) {
    cpSync(join(repoRoot, 'screenshots'), join(outDir, 'screenshots'), { recursive: true });
  }

  try {
    writeFileSync(join(outDir, 'dossier.json'), buildDossier(outDir, CAPS));
  } catch (err) {
    if (!(err instanceof DossierError)) throw err;
    // buildDossier stops at the first thing it refuses; walk the tree
    // ourselves so the operator sees all of them at once.
    console.error(allRefusals(outDir, CAPS, err));
    process.exitCode = 1;
  }
}

/** English thousands separators, for the refusal lines. */
function commas(n: number): string {
  return n.toLocaleString('en-US');
}

/** True when `p` exists and is a directory; false for anything else. */
function isDir(p: string): boolean {
  try {
    return lstatSync(p).isDirectory();
  } catch {
    return false;
  }
}

/** A directory's entries, or [] (recording the failure) when it cannot be read. */
function entriesOf(p: string, shown: string, problems: string[]): import('node:fs').Dirent[] {
  try {
    return readdirSync(p, { withFileTypes: true });
  } catch {
    problems.push(`dossier: ${shown} cannot be read`);
    return [];
  }
}

/** True when `target` is `base` itself or lives somewhere under it. */
function isInside(base: string, target: string): boolean {
  const rel = relative(base, target);
  return rel === '' || (!rel.startsWith(`..${sep}`) && rel !== '..' && !rel.startsWith(sep));
}

/** The names in `shotsDir` whose first bytes are neither a PNG nor a JPEG signature. */
function badScreenshots(shotsDir: string): string[] {
  if (!isDir(shotsDir)) return [];
  const bad: string[] = [];
  for (const entry of readdirSync(shotsDir, { withFileTypes: true })) {
    if (!entry.isFile() || entry.name.startsWith('.')) continue;
    const head = Buffer.alloc(8);
    const fd = openSync(join(shotsDir, entry.name), 'r');
    try {
      readSync(fd, head, 0, 8, 0);
    } finally {
      closeSync(fd);
    }
    const isPng = PNG_SIG.every((b, i) => head[i] === b);
    const isJpeg = JPEG_SIG.every((b, i) => head[i] === b);
    if (!isPng && !isJpeg) bad.push(entry.name);
  }
  return bad;
}

/**
 * Every reason buildDossier would refuse `outDir` under `caps`, one line
 * each. It reads only directory listings, file sizes and each screenshot's
 * first 8 bytes — never a file's contents.
 */
function collectProblems(outDir: string, caps: DossierCaps): string[] {
  const problems: string[] = [];

  // ---- game/ ----
  const gameDir = join(outDir, 'game');
  if (!isDir(gameDir)) {
    problems.push('dossier: game/ is missing or not a directory (it is a directory of static files, its index.html at its root)');
  } else {
    const gameFiles: { rel: string; bytes: number }[] = [];
    let sawIndexDir = false;
    let totalEntries = 0;
    let totalBytes = 0;
    const tooLong: string[] = [];
    const perTop = new Map<string, number>();
    // Breadth-first walk; a queue instead of a stack keeps the listing
    // order stable and the code easy to follow.
    const queue: string[] = [''];
    while (queue.length > 0) {
      const rel = queue.shift()!;
      const shown = rel === '' ? 'game/' : `game/${rel}/`;
      for (const entry of entriesOf(rel === '' ? gameDir : join(gameDir, rel), shown, problems)) {
        const relPath = rel === '' ? entry.name : `${rel}/${entry.name}`;
        if (Buffer.byteLength(relPath) > (caps.game_path_max_bytes ?? 1000)) {
          tooLong.push(`dossier cap: game/${relPath} is a path of ${commas(Buffer.byteLength(relPath))} bytes (max ${commas(caps.game_path_max_bytes ?? 1000)})`);
        }
        totalEntries++;
        const top = relPath.split('/')[0]!;
        if (rel !== '') perTop.set(top, (perTop.get(top) ?? 0) + 1);
        const stat = lstatSync(join(gameDir, relPath));
        if (stat.isDirectory()) {
          if (relPath === 'index.html') sawIndexDir = true;
          queue.push(relPath);
        } else if (stat.isFile()) {
          gameFiles.push({ rel: relPath, bytes: stat.size });
          totalBytes += stat.size;
        } else {
          problems.push(`dossier: game/${relPath} is a symbolic link or special file (game/ holds plain files and directories only)`);
        }
      }
    }
    problems.push(...tooLong.slice(0, 5));
    if (tooLong.length > 5) {
      problems.push(`dossier cap: ... and ${commas(tooLong.length - 5)} more paths under game/ over ${commas(caps.game_path_max_bytes ?? 1000)} bytes`);
    }
    const maxFiles = caps.game_max_files ?? Infinity;
    if (totalEntries > maxFiles) {
      const biggest = [...perTop.entries()]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 3)
        .map(([top, count]) => `game/${top}/ (${commas(count)})`);
      problems.push(`dossier cap: game/ has ${commas(totalEntries)} files and directories (max ${commas(maxFiles)})${biggest.length > 0 ? `; the most in ${biggest.join(', ')}` : ''}`);
    }
    const maxGameBytes = caps.game_max_bytes ?? Infinity;
    if (totalBytes > maxGameBytes) {
      const largest = [...gameFiles]
        .sort((a, b) => b.bytes - a.bytes)
        .slice(0, 3)
        .map((f) => `game/${f.rel} (${commas(f.bytes)} bytes)`);
      problems.push(`dossier cap: game/'s files come to ${commas(totalBytes)} bytes (max ${commas(maxGameBytes)}); the largest: ${largest.join(', ')}`);
    }
    const index = gameFiles.find((f) => f.rel === 'index.html');
    if (sawIndexDir) {
      problems.push('dossier: game/index.html is a directory, not the page');
    } else if (index === undefined) {
      problems.push(`dossier: game/index.html is missing (the page a browser opens, at game/'s root)`);
    } else if (index.bytes > INDEX_MAX_BYTES) {
      problems.push(`dossier cap: game/index.html is ${commas(index.bytes)} bytes (max ${commas(INDEX_MAX_BYTES)})`);
    }
  }

  // ---- screenshots/ ----
  const shotsDir = join(outDir, 'screenshots');
  const maxShots = Math.min(caps.screenshots?.max ?? 8, 8);
  const maxShotBytes = Math.min(caps.screenshots?.max_bytes ?? 4 * 1024 * 1024, 4 * 1024 * 1024);
  if (!isDir(shotsDir)) {
    problems.push('dossier: screenshots/ is missing or not a directory (it holds your PNG or JPEG screenshots, the first by name the cover)');
  } else {
    const shots = entriesOf(shotsDir, 'screenshots/', problems)
      .filter((e) => e.isFile() && !e.name.startsWith('.'))
      .map((e) => e.name)
      .sort();
    if (shots.length === 0) {
      problems.push('dossier: screenshots/ holds no image (the first by name is the cover)');
    }
    if (shots.length > maxShots) {
      problems.push(`dossier cap: screenshots/ has ${commas(shots.length)} files (max ${commas(maxShots)}): ${shots.join(', ')}`);
    }
    for (const name of shots) {
      const shotPath = join(shotsDir, name);
      if (!SHOT_NAME.test(name)) {
        problems.push(`dossier: screenshots/${name}: a name is letters, digits and . _ -, 1 to 128 characters, not starting with . or -`);
      }
      const size = lstatSync(shotPath).size;
      if (size > maxShotBytes) {
        problems.push(`dossier cap: screenshots/${name} is ${commas(size)} bytes (max ${commas(maxShotBytes)})`);
      }
      const head = Buffer.alloc(8);
      const fd = openSync(shotPath, 'r');
      try {
        readSync(fd, head, 0, 8, 0);
      } finally {
        closeSync(fd);
      }
      const isPng = PNG_SIG.every((b, i) => head[i] === b);
      const isJpeg = JPEG_SIG.every((b, i) => head[i] === b);
      if (!isPng && !isJpeg) {
        problems.push(`dossier: screenshots/${name} is neither a PNG nor a JPEG (screenshots/ holds only the images: keep a file such as shots.json beside it)`);
      }
    }
  }

  return problems;
}

/** What main.ts prints on stderr when buildDossier refuses: every refusal found, then buildDossier's own words. */
function allRefusals(outDir: string, caps: DossierCaps, err: Error): string {
  let found: string[] = [];
  try {
    found = collectProblems(outDir, caps);
  } catch {
    // A file that went away mid-walk: buildDossier's own words below still name what it refused.
  }
  if (found.length === 0) return `main.ts: no dossier.json written: ${err.message}`;
  return [
    `main.ts: no dossier.json written: buildDossier refuses this entry (${found.length === 1 ? '1 reason' : `${found.length} reasons`}):`,
    ...found.map((line) => `  ${line}`),
    `(buildDossier stopped at the first it met: ${err.message})`,
  ].join('\n');
}
