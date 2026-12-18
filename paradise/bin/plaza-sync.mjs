#!/usr/bin/env node
// Copyright (c) 2023-present Plane Software, Inc. and contributors
// SPDX-License-Identifier: AGPL-3.0-only
// See the LICENSE file for details.
/**
 * Copy the Plaza UI package from the Plaza repo into this repo.
 *
 * Usage:  pnpm plaza:sync <git ref>      (branch, tag or commit SHA)
 * Result: packages/plaza-ui replaced by the package at that commit, plus
 *         packages/plaza-ui/PLAZA_REF holding the full commit SHA.
 *
 * Space builds the copy like any workspace package, so CI and Docker builds
 * never need access to the Plaza repo. Only the developer running this does,
 * through their `gh` login. PLAZA_REPO overrides the source (a URL or a local
 * path), which is how the test in plaza-sync.test.mjs runs offline.
 *
 * Refuses to run when packages/plaza-ui has uncommitted or untracked changes,
 * so a sync never overwrites local edits. Commit or stash them first.
 */

import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

const REPO_BAWAAN = "https://github.com/CMMhero/paradise-plaza.git";
const FOLDER = "packages/plaza-ui";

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

/** Copy next to the target first, then swap by rename, so a failed copy never leaves half a package. */
function ganti(sumber, target) {
  const induk = dirname(target);
  mkdirSync(induk, { recursive: true });
  const baru = mkdtempSync(join(induk, ".plaza-ui.sync-"));
  const lama = `${baru}.old`;
  try {
    cpSync(sumber, baru, { recursive: true });
    const adaLama = existsSync(target);
    if (adaLama) renameSync(target, lama);
    try {
      renameSync(baru, target);
    } catch (e) {
      if (adaLama) renameSync(lama, target);
      throw e;
    }
  } finally {
    rmSync(baru, { recursive: true, force: true });
    rmSync(lama, { recursive: true, force: true });
  }
}

function sinkron(ref, sumber, akar) {
  const kotor = git(["-C", akar, "status", "--porcelain", "--untracked-files=all", "--", FOLDER]);
  if (kotor) {
    throw new Gagal(`${FOLDER} has uncommitted changes. Commit or stash them before syncing:\n${kotor}`);
  }

  const kerja = mkdtempSync(join(tmpdir(), "plaza-sync-"));
  try {
    const repo = join(kerja, "plaza");
    klon(sumber, repo);
    const sha = resolusi(repo, ref);
    try {
      git(["-C", repo, "cat-file", "-e", `${sha}:${FOLDER}`]);
    } catch {
      throw new Gagal(`The Plaza repo has no ${FOLDER} at ${ref} (${sha.slice(0, 12)}). Nothing was changed.`);
    }

    // Symlinks could point outside the package; submodules would arrive empty.
    const tautan = git(["-C", repo, "ls-tree", "-r", sha, "--", FOLDER])
      .split("\n")
      .filter((baris) => /^(120000|160000) /.test(baris));
    if (tautan.length > 0) {
      throw new Gagal(
        `${FOLDER} at ${ref} contains symlinks or submodules. Nothing was changed:\n${tautan.join("\n")}`
      );
    }

    const salinan = join(kerja, "salinan");
    mkdirSync(salinan);
    git(["-C", repo, `--work-tree=${salinan}`, "checkout", sha, "--", FOLDER]);
    writeFileSync(join(salinan, FOLDER, "PLAZA_REF"), `${sha}\n`);
    ganti(join(salinan, FOLDER), join(akar, FOLDER));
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
  console.log(`${FOLDER} <- ${sumber} ${ref} (${sha})`);
  console.log(`Next: pnpm install, check the diff, then commit ${FOLDER}.`);
} catch (e) {
  console.error(e instanceof Gagal ? e.message : e);
  process.exit(1);
}
