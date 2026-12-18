#!/usr/bin/env node
// Copyright (c) 2023-present Plane Software, Inc. and contributors
// SPDX-License-Identifier: AGPL-3.0-only
// See the LICENSE file for details.
/**
 * Copy Plaza's UI package and its contracts package from the Plaza repo into
 * this repo, as the Plaza README ("Getting the UI into Space") specifies.
 *
 * Usage:  pnpm plaza:sync <git ref>      (branch, tag or commit SHA)
 * Result: each package in PAKET replaced by the listed entries at that commit,
 *         `devDependencies` and `scripts` dropped from its package.json (then
 *         Space's own entries from TAMBAH added), and a PLAZA_REF file holding
 *         the full commit SHA.
 *
 * Space builds the copies like any workspace package, so CI and Docker builds
 * never need access to the Plaza repo. Only the developer running this does,
 * through their `gh` login. PLAZA_REPO overrides the source (a URL or a local
 * path), which is how the test in plaza-sync.test.mjs runs offline.
 *
 * Refuses to run when a target folder has uncommitted or untracked changes,
 * so a sync never overwrites local edits. Commit or stash them first.
 */

import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

const REPO_BAWAAN = "https://github.com/CMMhero/paradise-plaza.git";
// Plaza folder -> Space folder, and the entries copied from it.
const PAKET = [
  { dari: "packages/plaza-ui", ke: "packages/plaza-ui", isi: ["package.json", "tsconfig.json", "src"] },
  { dari: "packages/contracts", ke: "packages/plaza-contracts", isi: ["package.json", "src"] },
];
const BUANG = ["devDependencies", "scripts"];
// Space's own additions, written after BUANG so they survive every sync. Space
// type-checks the UI source from apps/web, and the copy needs React's types
// next to it: TypeScript looks for @types/react from the file, not from apps/web.
const TAMBAH = {
  "packages/plaza-ui": {
    devDependencies: { "@types/node": "catalog:", "@types/react": "catalog:", "@types/react-dom": "catalog:" },
  },
};

class Gagal extends Error {}

function git(args) {
  return execFileSync("git", args, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
}

function adaGh() {
  try {
    execFileSync("gh", ["--version"], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
}

function klon(sumber, tujuan) {
  // `gh auth git-credential` hands git the developer's gh token for github.com,
  // the same thing `gh auth setup-git` would install globally.
  const kredensial =
    sumber.startsWith("https://github.com/") && adaGh()
      ? ["-c", "credential.helper=", "-c", "credential.helper=!gh auth git-credential"]
      : [];
  try {
    git([...kredensial, "clone", "--quiet", "--no-checkout", sumber, tujuan]);
  } catch (e) {
    throw new Gagal(`Could not clone ${sumber}. Is \`gh auth status\` logged in?\n${e.stderr ?? e.message}`);
  }
}

function resolusi(repo, ref) {
  for (const kandidat of [ref, `origin/${ref}`]) {
    try {
      return git(["-C", repo, "rev-parse", "--verify", "--quiet", `${kandidat}^{commit}`]);
    } catch {
      // next candidate
    }
  }
  throw new Gagal(`Ref "${ref}" does not exist in the Plaza repo.`);
}

/**
 * Swap every staged package in by rename. Copies are written next to their
 * targets first, so a failed copy never leaves half a package, and a failed
 * rename puts back whatever was already moved.
 */
function gantiSemua(pasangan) {
  const langkah = [];
  try {
    for (const { sumber, target } of pasangan) {
      mkdirSync(dirname(target), { recursive: true });
      const baru = mkdtempSync(join(dirname(target), ".plaza-sync-"));
      langkah.push({ target, baru, lama: `${baru}.old`, adaLama: existsSync(target), dipindah: false });
      cpSync(sumber, baru, { recursive: true });
    }
    for (const l of langkah) {
      if (l.adaLama) renameSync(l.target, l.lama);
      l.dipindah = true;
      renameSync(l.baru, l.target);
    }
  } catch (e) {
    for (const l of langkah.toReversed()) {
      if (!l.dipindah) continue;
      if (existsSync(l.target) && !existsSync(l.baru)) renameSync(l.target, l.baru);
      if (l.adaLama) renameSync(l.lama, l.target);
    }
    throw e;
  } finally {
    for (const l of langkah) {
      rmSync(l.baru, { recursive: true, force: true });
      rmSync(l.lama, { recursive: true, force: true });
    }
  }
}

function pastikanAda(repo, sha, ref, path) {
  try {
    git(["-C", repo, "cat-file", "-e", `${sha}:${path}`]);
  } catch {
    throw new Gagal(`The Plaza repo has no ${path} at ${ref} (${sha.slice(0, 12)}). Nothing was changed.`);
  }
}

function sinkron(ref, sumber, akar) {
  for (const { ke } of PAKET) {
    const kotor = git(["-C", akar, "status", "--porcelain", "--untracked-files=all", "--", ke]);
    if (kotor) throw new Gagal(`${ke} has uncommitted changes. Commit or stash them before syncing:\n${kotor}`);
  }

  const kerja = mkdtempSync(join(tmpdir(), "plaza-sync-"));
  try {
    const repo = join(kerja, "plaza");
    klon(sumber, repo);
    const sha = resolusi(repo, ref);
    const jalur = PAKET.flatMap(({ dari, isi }) => isi.map((nama) => `${dari}/${nama}`));
    for (const path of jalur) pastikanAda(repo, sha, ref, path);

    // Symlinks could point outside the package; submodules would arrive empty.
    const tautan = git(["-C", repo, "ls-tree", "-r", sha, "--", ...jalur])
      .split("\n")
      .filter((baris) => /^(120000|160000) /.test(baris));
    if (tautan.length > 0) {
      throw new Gagal(
        `The packages at ${ref} contain symlinks or submodules. Nothing was changed:\n${tautan.join("\n")}`
      );
    }

    const salinan = join(kerja, "salinan");
    mkdirSync(salinan);
    git(["-C", repo, `--work-tree=${salinan}`, "checkout", sha, "--", ...jalur]);
    for (const { dari, ke } of PAKET) {
      const manifes = join(salinan, dari, "package.json");
      const isi = JSON.parse(readFileSync(manifes, "utf8"));
      for (const kunci of BUANG) delete isi[kunci];
      Object.assign(isi, TAMBAH[ke]);
      writeFileSync(manifes, `${JSON.stringify(isi, null, 2)}\n`);
      writeFileSync(join(salinan, dari, "PLAZA_REF"), `${sha}\n`);
    }
    gantiSemua(PAKET.map(({ dari, ke }) => ({ sumber: join(salinan, dari), target: join(akar, ke) })));
    return sha;
  } finally {
    rmSync(kerja, { recursive: true, force: true });
  }
}

const ref = process.argv[2];
try {
  if (!ref) throw new Gagal("Usage: pnpm plaza:sync <git ref>");
  if (ref.startsWith("-")) throw new Gagal(`Ref "${ref}" starts with "-". Pass a branch, tag or commit SHA.`);
  const akar = git(["rev-parse", "--show-toplevel"]);
  const sumber = process.env.PLAZA_REPO || REPO_BAWAAN;
  const sha = sinkron(ref, sumber, akar);
  const folder = PAKET.map(({ ke }) => ke).join(" and ");
  console.log(`${folder} <- ${sumber} ${ref} (${sha})`);
  console.log(`Next: pnpm install, check the diff, then commit ${folder}.`);
} catch (e) {
  console.error(e instanceof Gagal ? e.message : e);
  process.exit(1);
}
