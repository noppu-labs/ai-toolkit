import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { describe, expect, it } from "vitest";
import {
  type Chunk,
  commit,
  type Files,
  findExecutable,
  getChunks,
  getSize,
  git,
  gitWithInput,
  makeExecutable,
  makeLines,
  makeRepo,
  registerSandbox,
  run,
  write,
} from "./helpers.ts";

registerSandbox();

const REF_PREFIX = "refs/pr-review-chunks";
const SIGNER: readonly string[] = [
  "-c",
  "user.name=t",
  "-c",
  "user.email=t@example.com",
];
const sshKeygen: string | null = findExecutable("ssh-keygen");

// 4400 changed lines: 2200 under app/ and 2200 under tests/.
const LARGE_CHANGE: Files = {
  "app/Billing.php": makeLines(1200, "billing"),
  "app/Invoice.php": makeLines(1000, "invoice"),
  "tests/BillingTest.php": makeLines(1300, "billing test"),
  "tests/InvoiceTest.php": makeLines(900, "invoice test"),
};

type Fixture = { cwd: string; base: string; head: string };

function makeFixture(base: Files, change: Files): Fixture {
  const cwd = makeRepo(base);
  const baseSha = git(cwd, "rev-parse", "HEAD");

  git(cwd, "switch", "-q", "-c", "feature");

  const head = commit(cwd, change);

  git(cwd, "switch", "-q", "main");

  return { cwd, base: baseSha, head };
}

function listRefs(cwd: string): string[] {
  const out = git(cwd, "for-each-ref", "--format=%(refname)", REF_PREFIX);

  return out === "" ? [] : out.split("\n");
}

function listChanged(cwd: string, chunk: Chunk): string[] {
  const out = git(
    cwd,
    "diff",
    "--name-only",
    "--no-renames",
    "-z",
    chunk.base ?? "",
    chunk.head ?? "",
  );

  return out.split("\0").filter((path) => path !== "");
}

describe("pr-chunks.mjs plan", () => {
  it("does not split a change at or under the cutoff, and counts as pr-size.sh does", () => {
    const { cwd, base, head } = makeFixture(
      {},
      {
        "app/Thing.php": makeLines(300),
        "package-lock.json": makeLines(5000, "lock"),
      },
    );
    const { status, json } = run(cwd, "plan", base, head);

    expect(status).toBe(0);
    expect(json).toEqual({
      ok: true,
      lines: 300,
      base,
      head,
      split: false,
      chunks: [],
    });
    expect(json.lines).toBe(getSize(cwd, base, head));
  });

  it("lists the chunks of a larger change without writing anything", () => {
    const { cwd, base, head } = makeFixture({}, LARGE_CHANGE);
    const { status, json } = run(cwd, "plan", base, head);

    expect(status).toBe(0);
    expect(json).toEqual({
      ok: true,
      lines: 4400,
      base,
      head,
      split: true,
      chunks: [
        {
          index: 1,
          lines: 2200,
          files: ["app/Billing.php", "app/Invoice.php"],
        },
        {
          index: 2,
          lines: 2200,
          files: ["tests/BillingTest.php", "tests/InvoiceTest.php"],
        },
      ],
    });
    expect(listRefs(cwd)).toEqual([]);
  });

  it("measures from the merge base when the base has moved on", () => {
    const { cwd, base, head } = makeFixture({}, LARGE_CHANGE);
    const moved = commit(cwd, { "docs/later.md": makeLines(4000, "later") });
    const { json } = run(cwd, "plan", moved, head);

    expect(json.base).toBe(base);
    expect(json.lines).toBe(4400);
    expect(json.lines).toBe(getSize(cwd, moved, head));
  });

  it("counts a file renamed to a lockfile name as pr-size.sh does", () => {
    const cwd = makeRepo({ "data.txt": makeLines(1500, "data") });
    const base = git(cwd, "rev-parse", "HEAD");

    git(cwd, "switch", "-q", "-c", "feature");
    git(cwd, "mv", "data.txt", "data.lock");

    const head = commit(cwd, { "app.txt": makeLines(2300, "app") });

    git(cwd, "switch", "-q", "main");

    const { json } = run(cwd, "plan", base, head);

    expect(json.lines).toBe(3800);
    expect(json.lines).toBe(getSize(cwd, base, head));
  });

  it("refuses to split a change with a path that is not valid UTF-8", () => {
    const cwd = makeRepo();
    const base = git(cwd, "rev-parse", "HEAD");
    const first = gitWithInput(
      cwd,
      makeLines(2200, "a"),
      "hash-object",
      "-w",
      "--stdin",
    );
    const second = gitWithInput(
      cwd,
      makeLines(2300, "b"),
      "hash-object",
      "-w",
      "--stdin",
    );

    gitWithInput(
      cwd,
      Buffer.concat([
        Buffer.from(`100644 ${first}\tapp/bad`),
        Buffer.from([0xff]),
        Buffer.from(`name.txt\x00100644 ${second}\ttests/b.txt\0`),
      ]),
      "update-index",
      "-z",
      "--index-info",
    );

    const tree = git(cwd, "write-tree");
    const head = git(
      cwd,
      ...SIGNER,
      "commit-tree",
      tree,
      "-p",
      base,
      "-m",
      "odd name",
    );

    git(cwd, "read-tree", "HEAD");

    const { status, json } = run(cwd, "build", base, head);

    expect(status).toBe(1);
    expect(json.reason).toBe("unreadable-path");
    expect(listRefs(cwd)).toEqual([]);
  });

  it("does not split a change whose lines are all in one file", () => {
    const { cwd, base, head } = makeFixture(
      {},
      { "app/Huge.php": makeLines(5000), "logo.png": "\0\u0001\0" },
    );
    const { json } = run(cwd, "plan", base, head);

    expect(json.lines).toBe(5000);
    expect(json.split).toBe(false);
    expect(json.chunks).toEqual([]);
  });
});

describe("pr-chunks.mjs build", () => {
  it("gives every chunk the head's tree and a base that lacks only its own files", () => {
    const { cwd, base, head } = makeFixture({}, LARGE_CHANGE);
    const outcome = run(cwd, "build", base, head);
    const chunks = getChunks(outcome);
    const headTree = git(cwd, "rev-parse", `${head}^{tree}`);
    const keys = Object.keys(outcome.json);

    expect(chunks.map((chunk) => chunk.lines)).toEqual([2200, 2200]);
    expect(outcome.json.ranges).toEqual(
      chunks.map((chunk) => `${chunk.base}...${chunk.head}`),
    );
    expect(keys.indexOf("ranges")).toBeLessThan(keys.indexOf("chunks"));

    for (const chunk of chunks) {
      expect(git(cwd, "rev-parse", `${chunk.head}^{tree}`)).toBe(headTree);
      expect(git(cwd, "rev-parse", `${chunk.head}^`)).toBe(chunk.base);
      expect(git(cwd, "rev-parse", `${chunk.base}^`)).toBe(base);
      expect(listChanged(cwd, chunk)).toEqual(chunk.files);
      expect(getSize(cwd, chunk.base ?? "", chunk.head ?? "")).toBe(
        chunk.lines,
      );
    }
  });

  it("keeps the other chunks' files in a chunk's base as they are at the head", () => {
    const { cwd, base, head } = makeFixture({}, LARGE_CHANGE);
    const [first] = getChunks(run(cwd, "build", base, head));

    expect(git(cwd, "rev-parse", `${first?.base}:tests/BillingTest.php`)).toBe(
      git(cwd, "rev-parse", `${head}:tests/BillingTest.php`),
    );
    expect(git(cwd, "ls-tree", "--name-only", first?.base ?? "", "app/")).toBe(
      "",
    );
  });

  it("holds each chunk under a ref named after the head", () => {
    const { cwd, base, head } = makeFixture({}, LARGE_CHANGE);
    const chunks = getChunks(run(cwd, "build", base, head));

    expect(chunks.map((chunk) => chunk.ref)).toEqual([
      `${REF_PREFIX}/${head}/1`,
      `${REF_PREFIX}/${head}/2`,
    ]);
    expect(listRefs(cwd)).toEqual(chunks.map((chunk) => chunk.ref));

    for (const chunk of chunks) {
      expect(git(cwd, "rev-parse", chunk.ref ?? "")).toBe(chunk.head);
    }
  });

  it("leaves the branch, the index and the working tree as they were", () => {
    const { cwd, base, head } = makeFixture({}, LARGE_CHANGE);

    write(cwd, "notes.txt", "edited and staged\n");
    git(cwd, "add", "notes.txt");
    write(cwd, "untracked.txt", "left alone\n");

    const before = {
      head: git(cwd, "rev-parse", "HEAD"),
      branch: git(cwd, "branch", "--show-current"),
      status: git(cwd, "status", "--porcelain"),
      branches: git(cwd, "branch", "--list"),
    };

    getChunks(run(cwd, "build", base, head));

    expect({
      head: git(cwd, "rev-parse", "HEAD"),
      branch: git(cwd, "branch", "--show-current"),
      status: git(cwd, "status", "--porcelain"),
      branches: git(cwd, "branch", "--list"),
    }).toEqual(before);
  });

  it("runs no git hook when it builds its trees or writes and removes its refs", () => {
    const { cwd, base, head } = makeFixture({}, LARGE_CHANGE);

    for (const hook of ["reference-transaction", "post-index-change"]) {
      write(
        cwd,
        `.git/hooks/${hook}`,
        `#!/bin/sh\necho ${hook} >> "${cwd}/.git/hook-ran"\n`,
      );
      makeExecutable(cwd, `.git/hooks/${hook}`);
    }

    expect(getChunks(run(cwd, "build", base, head))).toHaveLength(2);
    expect(run(cwd, "drop", head).json.dropped).toHaveLength(2);
    expect(existsSync(join(cwd, ".git", "hook-ran"))).toBe(false);
  });

  it("fetches no blob the change does not touch in a partial clone", () => {
    const { cwd, base, head } = makeFixture({}, LARGE_CHANGE);
    const clone = `${cwd}-partial`;
    const untouched = git(cwd, "rev-parse", `${base}:notes.txt`);

    git(cwd, "config", "uploadpack.allowFilter", "true");
    git(
      cwd,
      "clone",
      "-q",
      "--filter=blob:none",
      "--no-checkout",
      pathToFileURL(cwd).href,
      clone,
    );

    expect(getChunks(run(clone, "build", base, head))).toHaveLength(2);
    expect(
      git(clone, "rev-list", "--objects", "--missing=print", head),
    ).toContain(`?${untouched}`);
  });

  it("reads the head's date when git shows signatures in its log", ({
    skip,
  }) => {
    skip(sshKeygen === null, "ssh-keygen is not installed");

    const cwd = makeRepo();
    const base = git(cwd, "rev-parse", "HEAD");
    const keys = `${cwd}-keys`;

    mkdirSync(keys);
    spawnSync(sshKeygen ?? "", [
      "-q",
      "-t",
      "ed25519",
      "-N",
      "",
      "-C",
      "t@example.com",
      "-f",
      join(keys, "key"),
    ]);
    writeFileSync(
      join(keys, "allowed"),
      `t@example.com ${readFileSync(join(keys, "key.pub"), "utf8")}`,
    );
    git(cwd, "config", "gpg.format", "ssh");
    git(cwd, "config", "user.signingkey", join(keys, "key.pub"));
    git(cwd, "config", "gpg.ssh.allowedSignersFile", join(keys, "allowed"));
    git(cwd, "config", "log.showSignature", "true");
    git(cwd, "switch", "-q", "-c", "feature");

    for (const [path, content] of Object.entries(LARGE_CHANGE)) {
      write(cwd, path, content);
    }

    git(cwd, "add", "-A");
    git(cwd, ...SIGNER, "commit", "-q", "-S", "-m", "signed");

    const head = git(cwd, "rev-parse", "HEAD");

    git(cwd, "switch", "-q", "main");

    expect(git(cwd, "show", "-s", "--format=%ct", head)).toContain("Good");
    expect(getChunks(run(cwd, "build", base, head))).toHaveLength(2);
  });

  it("builds the same commits when it runs again", () => {
    const { cwd, base, head } = makeFixture({}, LARGE_CHANGE);
    const first = getChunks(run(cwd, "build", base, head));
    const second = getChunks(run(cwd, "build", base, head));

    expect(second).toEqual(first);
    expect(listRefs(cwd)).toHaveLength(2);
  });

  it("carries deletions, renames, mode changes and files that count no lines", () => {
    const cwd = makeRepo({
      "app/Old.php": makeLines(400, "old"),
      "app/Moved.php": makeLines(300, "moved"),
      "bin/run.sh": "#!/bin/sh\necho run\n",
      "tests/-dash name.php": makeLines(10, "dash"),
    });
    const base = git(cwd, "rev-parse", "HEAD");

    git(cwd, "switch", "-q", "-c", "feature");
    git(cwd, "rm", "-q", "app/Old.php");
    git(cwd, "mv", "app/Moved.php", "app/Renamed.php");
    makeExecutable(cwd, "bin/run.sh");
    write(cwd, "tests/-dash name.php", makeLines(900, "dash changed"));

    const head = commit(cwd, {
      "app/New.php": makeLines(2200, "new"),
      "composer.lock": makeLines(2000, "lock"),
      "tests/Ünï.php": makeLines(700, "unicode"),
    });

    git(cwd, "switch", "-q", "main");

    const outcome = run(cwd, "build", base, head);
    const chunks = getChunks(outcome);

    expect(outcome.json.lines).toBe(getSize(cwd, base, head));
    expect(chunks.length).toBeGreaterThan(1);

    for (const chunk of chunks) {
      expect(git(cwd, "rev-parse", `${chunk.head}^{tree}`)).toBe(
        git(cwd, "rev-parse", `${head}^{tree}`),
      );
    }

    expect(chunks.flatMap((chunk) => chunk.files).sort()).toEqual(
      [
        "app/Moved.php",
        "app/New.php",
        "app/Old.php",
        "app/Renamed.php",
        "bin/run.sh",
        "composer.lock",
        "tests/-dash name.php",
        "tests/Ünï.php",
      ].sort(),
    );

    const renamed = chunks.find((chunk) =>
      chunk.files.includes("app/Renamed.php"),
    );

    expect(renamed?.files).toContain("app/Moved.php");
    expect(
      chunks.reduce(
        (sum, chunk) => sum + getSize(cwd, chunk.base ?? "", chunk.head ?? ""),
        0,
      ),
    ).toBe(outcome.json.lines);
  });

  it("says in each commit message which chunk it is and what the others hold", () => {
    const { cwd, base, head } = makeFixture({}, LARGE_CHANGE);
    const chunks = getChunks(run(cwd, "build", base, head));
    const message = git(
      cwd,
      "show",
      "-s",
      "--format=%B",
      chunks[0]?.head ?? "",
    );

    expect(message).toContain("chunk 1 of 2");
    expect(message).toContain("already in this tree");
    expect(message).toContain("tests/BillingTest.php");
    expect(message).not.toContain("app/Billing.php");
  });

  it("names at most twenty files of each other chunk in a commit message", () => {
    const change: Files = {};

    for (let index = 0; index < 120; index++) {
      const name = `${String(index).padStart(3, "0")}.txt`;

      change[`${index < 60 ? "app" : "tests"}/${name}`] = makeLines(40);
    }

    const { cwd, base, head } = makeFixture({}, change);
    const chunks = getChunks(run(cwd, "build", base, head));
    const message = git(
      cwd,
      "show",
      "-s",
      "--format=%B",
      chunks[0]?.head ?? "",
    );

    expect(chunks.map((chunk) => chunk.files.length)).toEqual([60, 60]);
    expect(message.match(/^ {2}"tests\//gm)).toHaveLength(20);
    expect(message).toContain("and 40 more");
  });

  it("builds nothing for a change that is not split", () => {
    const { cwd, base, head } = makeFixture(
      {},
      { "app/Thing.php": makeLines(300) },
    );
    const { status, json } = run(cwd, "build", base, head);

    expect(status).toBe(0);
    expect(json.split).toBe(false);
    expect(json.chunks).toEqual([]);
    expect(listRefs(cwd)).toEqual([]);
  });
});

describe("pr-chunks.mjs drop", () => {
  it("removes the refs of one head and leaves another head's alone", () => {
    const { cwd, base, head } = makeFixture({}, LARGE_CHANGE);

    git(cwd, "switch", "-q", "-c", "other", base);

    commit(cwd, {
      "lib/More.php": makeLines(1100, "more"),
      "lib/Other.php": makeLines(3100, "other"),
    });
    git(cwd, "switch", "-q", "main");
    getChunks(run(cwd, "build", base, head));

    const kept = getChunks(run(cwd, "build", base, "other")).map(
      (chunk) => chunk.ref,
    );
    const { status, json } = run(cwd, "drop", head);

    expect(kept).toHaveLength(2);
    expect(status).toBe(0);
    expect(json).toEqual({
      ok: true,
      dropped: [`${REF_PREFIX}/${head}/1`, `${REF_PREFIX}/${head}/2`],
    });
    expect(listRefs(cwd)).toEqual(kept);
  });

  it("reports nothing dropped when the head has no chunks", () => {
    const { cwd, head } = makeFixture({}, LARGE_CHANGE);

    expect(run(cwd, "drop", head).json).toEqual({ ok: true, dropped: [] });
  });
});

describe("pr-chunks.mjs", () => {
  it("refuses an unknown command with the usage", () => {
    const { cwd } = makeFixture({}, {});
    const { status, json } = run(cwd, "split");

    expect(status).toBe(1);
    expect(json.ok).toBe(false);
    expect(json.reason).toBe("usage");
    expect(json.detail).toContain("pr-chunks.mjs plan <BASE> <HEAD>");
  });

  it("refuses a wrong number of arguments", () => {
    const { cwd, base } = makeFixture({}, {});

    expect(run(cwd, "plan", base).json.reason).toBe("usage");
    expect(run(cwd, "drop").json.reason).toBe("usage");
  });

  it("refuses a ref that is not a commit, and one that reads as an option", () => {
    const { cwd, base } = makeFixture({}, {});
    const missing = run(cwd, "plan", base, "no-such-branch");
    const option = run(cwd, "plan", base, "--output=/tmp/x");

    expect(missing.status).toBe(1);
    expect(missing.json.reason).toBe("bad-ref");
    expect(missing.json.detail).toContain("no-such-branch");
    expect(option.json.reason).toBe("bad-ref");
  });

  it("refuses two commits that share no history", () => {
    const { cwd, base } = makeFixture({}, {});

    git(cwd, "switch", "-q", "--orphan", "island");

    const island = commit(cwd, { "island.txt": "alone\n" });
    const { status, json } = run(cwd, "plan", base, island);

    expect(status).toBe(1);
    expect(json.reason).toBe("no-merge-base");
  });
});
