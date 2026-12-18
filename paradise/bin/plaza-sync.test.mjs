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

const baca = (path, paket = "plaza-ui") => readFileSync(join(space, "packages", paket, path), "utf8");
const ada = (path) => existsSync(join(space, "packages", path));
const sisaSementara = () => readdirSync(join(space, "packages")).filter((nama) => nama.startsWith(".plaza-sync"));

const manifes = (name, dependencies) =>
  `${JSON.stringify({ name, scripts: { test: "vp test" }, dependencies, devDependencies: { "vite-plus": "catalog:" } })}\n`;

before(() => {
  for (const repo of [plaza, space]) {
    mkdirSync(repo);
    git(repo, "init", "-q", "-b", "main");
  }
  tulis(plaza, "README.md", "plaza\n");
  shas.tanpaPaket = commit(plaza, "no package yet");
  tulis(plaza, "packages/plaza-ui/package.json", manifes("@plaza/ui", { "@plaza/contracts": "workspace:*" }));
  tulis(plaza, "packages/plaza-ui/tsconfig.json", "{}\n");
  tulis(plaza, "packages/plaza-ui/src/index.ts", "export const v = 1;\n");
  tulis(plaza, "packages/plaza-ui/src/lama.ts", "export {};\n");
  shas.tanpaContracts = commit(plaza, "plaza-ui without contracts");
  tulis(plaza, "packages/plaza-ui/vite.config.ts", "export default {};\n");
  tulis(plaza, "packages/plaza-ui/scripts/space-dialect.ts", "script\n");
  tulis(plaza, "packages/contracts/package.json", manifes("@plaza/contracts", { zod: "^4.6.7" }));
  tulis(plaza, "packages/contracts/tsconfig.json", "{}\n");
  tulis(plaza, "packages/contracts/src/index.ts", "export const kontrak = 1;\n");
  tulis(plaza, "packages/contracts/tests/index.test.ts", "test\n");
  tulis(plaza, "apps/server/index.ts", "server\n");
  shas.v1 = commit(plaza, "plaza-ui v1");
  git(plaza, "tag", "v1");
  tulis(plaza, "packages/plaza-ui/src/index.ts", "export const v = 2;\n");
  rmSync(join(plaza, "packages/plaza-ui/src/lama.ts"));
  shas.v2 = commit(plaza, "plaza-ui v2");
  git(plaza, "checkout", "-q", "-b", "symlink");
  symlinkSync("/etc/passwd", join(plaza, "packages/contracts/src/passwd"));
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
  assert.match(r.stderr, /has no packages\/plaza-ui\/package.json/);
  assert.equal(ada("plaza-ui"), false);
});

test("missing contracts package fails clearly and changes nothing", () => {
  const r = sync(shas.tanpaContracts);
  assert.equal(r.status, 1);
  assert.match(r.stderr, /has no packages\/contracts\/package.json/);
  assert.equal(ada("plaza-ui"), false);
  assert.equal(ada("plaza-contracts"), false);
});

test("unknown ref fails clearly", () => {
  const r = sync("does-not-exist");
  assert.equal(r.status, 1);
  assert.match(r.stderr, /Ref "does-not-exist" does not exist/);
});

test("a tag copies only the listed package entries and records the commit in both", () => {
  const r = sync("v1");
  assert.equal(r.status, 0, r.stderr);
  assert.equal(baca("src/index.ts"), "export const v = 1;\n");
  assert.equal(baca("PLAZA_REF"), `${shas.v1}\n`);
  assert.equal(baca("src/index.ts", "plaza-contracts"), "export const kontrak = 1;\n");
  assert.equal(baca("PLAZA_REF", "plaza-contracts"), `${shas.v1}\n`);
  assert.equal(existsSync(join(space, "apps/server")), false);
  for (const path of [
    "plaza-ui/vite.config.ts",
    "plaza-ui/scripts",
    "plaza-contracts/tests",
    "plaza-contracts/tsconfig.json",
  ]) {
    assert.equal(ada(path), false, `${path} is not copied`);
  }
  assert.equal(ada("plaza-ui/tsconfig.json"), true);
});

test("package.json keeps dependencies and loses devDependencies and scripts", () => {
  assert.deepEqual(JSON.parse(baca("package.json")), {
    name: "@plaza/ui",
    dependencies: { "@plaza/contracts": "workspace:*" },
    // Space's own type packages replace Plaza's devDependencies.
    devDependencies: { "@types/node": "catalog:", "@types/react": "catalog:", "@types/react-dom": "catalog:" },
  });
  assert.deepEqual(JSON.parse(baca("package.json", "plaza-contracts")), {
    name: "@plaza/contracts",
    dependencies: { zod: "^4.6.7" },
  });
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

test("a dirty contracts copy is refused too", () => {
  tulis(space, "packages/plaza-contracts/src/local.ts", "edit\n");
  const r = sync("v1");
  assert.equal(r.status, 1);
  assert.match(r.stderr, /packages\/plaza-contracts has uncommitted changes/);
  assert.equal(baca("PLAZA_REF"), `${shas.v2}\n`);
  rmSync(join(space, "packages/plaza-contracts/src/local.ts"));
});

test("symlinks in the source package are refused and the copy is left alone", () => {
  const r = sync("symlink");
  assert.equal(r.status, 1);
  assert.match(r.stderr, /symlinks or submodules/);
  assert.equal(baca("PLAZA_REF"), `${shas.v2}\n`);
  assert.equal(ada("plaza-contracts/src/passwd"), false);
  assert.deepEqual(sisaSementara(), []);
  assert.equal(git(space, "status", "--porcelain"), "");
});
