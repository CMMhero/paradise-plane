// Copyright (c) 2023-present Plane Software, Inc. and contributors
// SPDX-License-Identifier: AGPL-3.0-only
// See the LICENSE file for details.
// Run: node --test paradise/bin/plaza-sync.test.mjs

import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";

const SKRIP = resolve(dirname(fileURLToPath(import.meta.url)), "plaza-sync.mjs");
const akar = mkdtempSync(join(tmpdir(), "plaza-sync-test-"));
const plaza = join(akar, "plaza");
const space = join(akar, "space");
const shas = {};

const git = (cwd, ...args) =>
  execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@t", "-c", "commit.gpgsign=false", ...args], {
    cwd,
    encoding: "utf8",
  }).trim();

function tulis(repo, path, isi) {
  mkdirSync(dirname(join(repo, path)), { recursive: true });
  writeFileSync(join(repo, path), isi);
}

function commit(repo, pesan) {
  git(repo, "add", "-A");
  git(repo, "commit", "-q", "-m", pesan);
  return git(repo, "rev-parse", "HEAD");
}

function sync(ref, sumber = plaza) {
  return spawnSync("node", [SKRIP, ...(ref ? [ref] : [])], {
    cwd: space,
    encoding: "utf8",
    env: { ...process.env, PLAZA_REPO: sumber },
  });
}

const baca = (path) => readFileSync(join(space, "packages/plaza-ui", path), "utf8");
const sisaSementara = () => readdirSync(join(space, "packages")).filter((nama) => nama.startsWith(".plaza-ui"));

before(() => {
  for (const repo of [plaza, space]) {
    mkdirSync(repo);
    git(repo, "init", "-q", "-b", "main");
  }
  tulis(plaza, "README.md", "plaza\n");
  shas.tanpaPaket = commit(plaza, "no package yet");
  tulis(plaza, "packages/plaza-ui/package.json", '{"name":"@paradise/plaza-ui"}\n');
  tulis(plaza, "packages/plaza-ui/src/index.ts", "export const v = 1;\n");
  tulis(plaza, "packages/plaza-ui/src/lama.ts", "export {};\n");
  tulis(plaza, "apps/server/index.ts", "server\n");
  shas.v1 = commit(plaza, "plaza-ui v1");
  git(plaza, "tag", "v1");
  tulis(plaza, "packages/plaza-ui/src/index.ts", "export const v = 2;\n");
  rmSync(join(plaza, "packages/plaza-ui/src/lama.ts"));
  shas.v2 = commit(plaza, "plaza-ui v2");
  git(plaza, "checkout", "-q", "-b", "symlink");
  symlinkSync("/etc/passwd", join(plaza, "packages/plaza-ui/src/passwd"));
  commit(plaza, "symlink out of the package");
  git(plaza, "checkout", "-q", "main");

  tulis(space, "package.json", "{}\n");
  commit(space, "space");
});

after(() => rmSync(akar, { recursive: true, force: true }));

test("no ref prints usage", () => {
  const r = sync();
  assert.equal(r.status, 1);
  assert.match(r.stderr, /Usage: pnpm plaza:sync <git ref>/);
});

test("a ref starting with a dash is refused before git sees it", () => {
  const r = sync("--upload-pack=touch /tmp/pwned");
  assert.equal(r.status, 1);
  assert.match(r.stderr, /starts with "-"/);
});

test("missing package folder fails clearly and changes nothing", () => {
  const r = sync(shas.tanpaPaket);
  assert.equal(r.status, 1);
  assert.match(r.stderr, /has no packages\/plaza-ui/);
  assert.equal(existsSync(join(space, "packages/plaza-ui")), false);
});

test("unknown ref fails clearly", () => {
  const r = sync("does-not-exist");
  assert.equal(r.status, 1);
  assert.match(r.stderr, /Ref "does-not-exist" does not exist/);
});

test("a tag copies only the package and records its commit", () => {
  const r = sync("v1");
  assert.equal(r.status, 0, r.stderr);
  assert.equal(baca("src/index.ts"), "export const v = 1;\n");
  assert.equal(baca("PLAZA_REF"), `${shas.v1}\n`);
  assert.equal(existsSync(join(space, "apps/server")), false);
});

test("a dirty target is refused and left as it was", () => {
  const r = sync("main");
  assert.equal(r.status, 1);
  assert.match(r.stderr, /uncommitted changes/);
  assert.equal(baca("PLAZA_REF"), `${shas.v1}\n`);
});

test("a branch after commit replaces the package, dropping deleted files", () => {
  commit(space, "sync plaza-ui v1");
  const r = sync("main");
  assert.equal(r.status, 0, r.stderr);
  assert.equal(baca("src/index.ts"), "export const v = 2;\n");
  assert.equal(baca("PLAZA_REF"), `${shas.v2}\n`);
  assert.equal(existsSync(join(space, "packages/plaza-ui/src/lama.ts")), false);
  assert.deepEqual(sisaSementara(), []);
});

test("a full SHA works and resyncing the same commit is a no-op", () => {
  commit(space, "sync plaza-ui v2");
  const r = sync(shas.v2);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(git(space, "status", "--porcelain"), "");
});

test("symlinks in the source package are refused and the copy is left alone", () => {
  const r = sync("symlink");
  assert.equal(r.status, 1);
  assert.match(r.stderr, /symlinks or submodules/);
  assert.equal(baca("PLAZA_REF"), `${shas.v2}\n`);
  assert.equal(existsSync(join(space, "packages/plaza-ui/src/passwd")), false);
  assert.deepEqual(sisaSementara(), []);
  assert.equal(git(space, "status", "--porcelain"), "");
});
